#!/usr/bin/env python3
"""Voice lines for the cinematics: reads story/scenes.js, asks our gemini-proxy /edge-tts, shapes pitch and pace per character.
Usage (from gem-arena/): python3 tools/voice.py 1-1.pre 1-1.post   -> voice/<scene>-<shot>.mp3 + voice/lines.js"""
import base64, json, os, subprocess, sys, tempfile, urllib.request
URL = 'https://gemini-proxy-668755364170.asia-southeast1.run.app/edge-tts'
# who: (voice, pitch, pace, extra ffmpeg filter)
CAST = {
    'kael':   ('en-US-AndrewNeural',      1.12, 1.10, ''),                                  # young, loud, can't wait
    'wren':   ('en-GB-SoniaNeural',       1.00, 1.00, ''),                                  # dry, precise
    'hollow': ('en-US-ChristopherNeural', 0.82, 0.90, ',aecho=0.8:0.7:60|110:0.35|0.25'),   # low, hollow room
}
scenes = json.loads(subprocess.check_output(['node', '-e', "eval(require('fs').readFileSync('story/scenes.js','utf8')+';process.stdout.write(JSON.stringify(SCENES))')"]))
os.makedirs('voice', exist_ok=True)
try: durs = json.loads(open('voice/lines.js').read().split('=', 1)[1].rstrip().rstrip(';'))
except FileNotFoundError: durs = {}
for sid in sys.argv[1:]:
    for i, shot in enumerate(scenes[sid]):
        if 's' not in shot: continue
        who, text = shot['s']
        voice, pitch, pace, fx = CAST[who]
        req = urllib.request.Request(URL, json.dumps({'text': text, 'voice': voice}).encode(), {'content-type': 'application/json'})
        raw = tempfile.NamedTemporaryFile(suffix='.mp3', delete=False)
        raw.write(base64.b64decode(json.load(urllib.request.urlopen(req, timeout=60))['audioBase64'])); raw.close()
        out = f'voice/{sid}-{i}.mp3'
        trim = 'silenceremove=start_periods=1:start_threshold=-50dB,areverse,silenceremove=start_periods=1:start_threshold=-50dB,areverse'
        af = f'{trim},asetrate=24000*{pitch},aresample=24000,atempo={pace / pitch:.4f}{fx},loudnorm=I=-16:TP=-1.5'
        subprocess.run(['ffmpeg', '-y', '-v', 'error', '-i', raw.name, '-af', af, '-ar', '24000', '-b:a', '64k', out], check=True)
        os.unlink(raw.name)
        durs[f'{sid}#{i}'] = round(float(subprocess.check_output(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', out])), 2)
        print(out, who, durs[f'{sid}#{i}'], text)
open('voice/lines.js', 'w').write("'use strict';\n/* made by tools/voice.py: seconds per recorded line */\nconst VOICE=" + json.dumps(durs) + ';\n')

"""Voice lines for the cinematics, made on this Mac with Orpheus (mlx-audio), takes judged by earshot.
Usage (from gem-arena/): ~/.local/share/orpheus-venv/bin/python tools/voice.py 1-1.pre 1-1.post
-> voice/<scene>-<shot>.mp3 + voice/lines.js. A line's third entry in story/scenes.js is what is spoken (may hold <gasp> <sigh> <chuckle>)."""
import json, os, re, subprocess, sys, tempfile
import numpy as np, soundfile as sf
import mlx.core as mx
from mlx_audio.tts.utils import load_model
TAKES = 4
# who: (orpheus voice, pitch, extra ffmpeg filter, how it should sound)
CAST = {
    'kael':   ('zac',  1.00, '', 'a young man speaking with feeling and determination'),
    'wren':   ('tara', 1.00, '', 'a young woman speaking quietly and seriously'),
    'gild':   ('leo',  0.93, '', 'an older man making a formal announcement'),
    'hollow': ('dan',  0.82, ',aecho=0.8:0.7:60|110:0.3|0.2', 'a slow menacing deep male voice'),
}
scenes = json.loads(subprocess.check_output(['node', '-e', "eval(require('fs').readFileSync('story/scenes.js','utf8')+';process.stdout.write(JSON.stringify(SCENES))')"]))
model = load_model('mlx-community/orpheus-3b-0.1-ft-4bit')
os.makedirs('voice', exist_ok=True)
try: durs = json.loads(open('voice/lines.js').read().split('const VOICE=', 1)[1].strip().rstrip(';'))
except (FileNotFoundError, IndexError): durs = {}
tmp = tempfile.mkdtemp()
trim = 'silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse'
for sid in sys.argv[1:]:
    for i, shot in enumerate(scenes[sid]):
        if 's' not in shot: continue
        who, text = shot['s'][0], shot['s'][-1]
        voice, pitch, fx, mood = CAST[who]
        words = len(re.sub(r'<\w+>|\.\.\.', ' ', text).split())
        lo, hi = .22 * words, .62 * words + 2.2  # a take outside this dropped words or rambled
        takes = []
        for n in range(TAKES):
            mx.random.seed(i * 100 + n)
            parts = list(model.generate(text=text, voice=voice, temperature=.7, verbose=False))
            raw, out = f'{tmp}/raw.wav', f'{tmp}/{sid}-{i}-{n}.wav'
            sf.write(raw, np.concatenate([np.array(p.audio) for p in parts]), parts[0].sample_rate)
            af = f'{trim},asetrate=24000*{pitch},aresample=24000,atempo={1 / pitch:.4f}'
            subprocess.run(['ffmpeg', '-y', '-v', 'error', '-i', raw, '-af', af, out], check=True)
            d = sf.info(out).duration
            takes.append((0 if lo <= d <= hi else abs(d - (lo + hi) / 2), d, out))
        ok = [t[2] for t in takes if t[0] == 0]
        if ok:
            r = json.loads(subprocess.check_output(['earshot', 'rank', mood, *ok, '--json'], stderr=subprocess.DEVNULL))
            rows = r if isinstance(r, list) else next(v for v in r.values() if isinstance(v, list))
            best = next(str(v) for v in rows[0].values() if str(v).endswith('.wav'))
        else: best = min(takes)[2]
        mp3 = f'voice/{sid}-{i}.mp3'
        subprocess.run(['ffmpeg', '-y', '-v', 'error', '-i', best, '-af', f'anull{fx},loudnorm=I=-16:TP=-1.5', '-ar', '24000', '-b:a', '64k', mp3], check=True)
        durs[f'{sid}#{i}'] = round(float(subprocess.check_output(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', mp3])), 2)
        print(f'{mp3} {who} {durs[f"{sid}#{i}"]}s ({len(ok)}/{TAKES} usable) {text}', flush=True)
open('voice/lines.js', 'w').write("'use strict';\n/* made by tools/voice.py: seconds per recorded line */\nconst VOICE=" + json.dumps(durs) + ';\n')

/* Web Audio 16 kHz PCM capture + client VAD + Whisper Turbo bridge client for gulo.
 * Captures raw mic audio off-thread (AudioWorklet with ScriptProcessor fallback),
 * slices short utterances cleanly on pauses OR continuous-chatter sliding windows,
 * and gates capture automatically when the game is not in active play (echo/SFX guard).
 */

const LOCAL_BRIDGE = 'http://127.0.0.1:8188';
const TARGET_RATE = 16000;
const PREROLL_SAMPLES = Math.round(TARGET_RATE * 0.25);     // 250 ms pre-roll
const MIN_SPEECH_SAMPLES = Math.round(TARGET_RATE * 0.28);  // 280 ms min utterance
const MAX_UTT_SAMPLES = Math.round(TARGET_RATE * 3.4);      // 3.4 s max clip
const PEEK_WINDOW_SAMPLES = Math.round(TARGET_RATE * 2.2);  // 2.2 s sliding peek
const PAUSE_MS = 340;
const PEEK_FIRST_MS = 1150;
const PEEK_EVERY_MS = 850;
const WORD_ARM_DELAY_MS = 180;                              // SFX decay guard after reveal

// Categories heavy on Filipino / Taglish terms use Tagalog ('tl'), which handles Taglish
// cleanly and runs ~300 ms faster than 'auto' language detection on whisper-server.
// Pure English categories lock to 'en'.
const TL_LANG_CATS = new Set([
  'Pinoy food', 'Philippines', 'Pinoy brands', 'Batang 90s',
  'Pinoy actors', 'TV shows', 'Singers and bands', 'At home', 'Landmarks',
]);

const WORKLET_SRC = `
class GuloCapture extends AudioWorkletProcessor {
  process(inputs) {
    const ch = inputs[0] && inputs[0][0];
    if (ch && ch.length) {
      this.port.postMessage(new Float32Array(ch));
    }
    return true;
  }
}
registerProcessor('gulo-capture', GuloCapture);
`;

function resampleTo16k(input, inRate) {
  if (inRate === TARGET_RATE) return input;
  const ratio = inRate / TARGET_RATE;
  const outLen = Math.max(1, Math.round(input.length / ratio));
  const out = new Float32Array(outLen);
  for (let i = 0; i < outLen; i++) {
    const pos = i * ratio;
    const i0 = Math.floor(pos);
    const i1 = Math.min(i0 + 1, input.length - 1);
    const frac = pos - i0;
    out[i] = input[i0] + (input[i1] - input[i0]) * frac;
  }
  return out;
}

function concatSamples(chunks, maxSamples) {
  let total = 0;
  for (const c of chunks) total += c.length;
  const skip = maxSamples && total > maxSamples ? total - maxSamples : 0;
  const out = new Float32Array(total - skip);
  let pos = 0;
  let dropped = 0;
  for (const c of chunks) {
    if (dropped + c.length <= skip) {
      dropped += c.length;
      continue;
    }
    const start = Math.max(0, skip - dropped);
    out.set(c.subarray(start), pos);
    pos += c.length - start;
    dropped = skip;
  }
  return out;
}

function encodeWav16k(samples) {
  const n = samples.length;
  const buf = new ArrayBuffer(44 + n * 2);
  const v = new DataView(buf);
  const writeStr = (off, s) => { for (let i = 0; i < s.length; i++) v.setUint8(off + i, s.charCodeAt(i)); };
  writeStr(0, 'RIFF');
  v.setUint32(4, 36 + n * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);               // PCM
  v.setUint16(22, 1, true);               // mono
  v.setUint32(24, TARGET_RATE, true);
  v.setUint32(28, TARGET_RATE * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  writeStr(36, 'data');
  v.setUint32(40, n * 2, true);
  let off = 44;
  for (let i = 0; i < n; i++) {
    const x = Math.max(-1, Math.min(1, samples[i]));
    v.setInt16(off, x < 0 ? x * 0x8000 : x * 0x7fff, true);
    off += 2;
  }
  return new Blob([buf], { type: 'audio/wav' });
}

function parseTunnelHash() {
  const h = location.hash || '';
  const m = h.match(/(?:^|[#&])wt=([^&]+)/);
  if (m) {
    const decoded = decodeURIComponent(m[1]);
    const sep = decoded.indexOf('|');
    const url = (sep >= 0 ? decoded.slice(0, sep) : decoded).replace(/\/+$/, '');
    const token = sep >= 0 ? decoded.slice(sep + 1) : '';
    // Scrub bearer token from URL bar/history
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
    if (/^https?:\/\//.test(url)) return { url, token };
  }
  const qp = new URLSearchParams(location.search).get('whisper');
  if (qp && /^https?:\/\//.test(qp)) return { url: qp.replace(/\/+$/, ''), token: '' };
  return null;
}

export function createVoice({ onResult, onState, onLevel } = {}) {
  const custom = parseTunnelHash();
  let endpoint = custom ? custom.url : LOCAL_BRIDGE;
  let token = custom ? custom.token : '';

  let state = {
    available: false,
    enabled: false,
    warm: false,
    busy: false,
    error: '',
    tunnelUrl: '',
    tunnelToken: '',
  };

  // Game context synced from tick()
  let game = { play: false, roundId: '', wordIndex: -1, cat: '' };
  let armAt = 0;

  // Audio pipeline state
  let stream = null;
  let ctx = null;
  let source = null;
  let node = null;
  let workletUrl = '';

  // VAD state
  let noiseFloor = 0.008;
  let preRoll = [];
  let preRollSamples = 0;
  let inSpeech = false;
  let speechChunks = [];
  let speechSamples = 0;
  let speechStartAt = 0;
  let lastLoudAt = 0;
  let lastPeekAt = 0;

  // Network queue (max 1 in-flight + 1 latest pending)
  let inFlight = false;
  let pendingClip = null;
  let abortCtrl = null;
  let levelLastSent = 0;

  function emit() {
    onState && onState({ ...state });
  }

  function resetBuffers(delayMs = 0) {
    preRoll = [];
    preRollSamples = 0;
    inSpeech = false;
    speechChunks = [];
    speechSamples = 0;
    speechStartAt = 0;
    lastLoudAt = 0;
    lastPeekAt = 0;
    pendingClip = null;
    if (abortCtrl) {
      try { abortCtrl.abort(); } catch (e) {}
      abortCtrl = null;
    }
    if (delayMs > 0) armAt = performance.now() + delayMs;
  }

  async function probe() {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 700);
    try {
      const headers = token ? { Authorization: `Bearer ${token}` } : {};
      const res = await fetch(`${endpoint}/health`, { signal: ctrl.signal, headers });
      if (!res.ok) throw new Error('health ' + res.status);
      const h = await res.json();
      const ok = !!(h.ok && h.modelExists !== false && h.whisperBin !== false);
      state.available = ok;
      state.warm = !!h.warm;
      state.tunnelUrl = h.tunnel || '';
      state.tunnelToken = h.token || '';
      if (ok && state.error === 'bridge offline') state.error = '';
    } catch (e) {
      state.available = false;
    } finally {
      clearTimeout(timer);
      emit();
    }
    return state.available;
  }

  async function warmUp() {
    if (!state.available) return;
    try {
      const headers = token ? { Authorization: `Bearer ${token}` } : {};
      const res = await fetch(`${endpoint}/warm`, { method: 'POST', headers });
      if (res.ok) {
        const j = await res.json();
        state.warm = !!j.warm;
        emit();
      }
    } catch (e) {}
  }

  async function startAudio() {
    if (ctx) {
      if (ctx.state === 'suspended') await ctx.resume();
      return;
    }
    stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
        channelCount: 1,
      },
    });
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    ctx = new AudioCtx();
    source = ctx.createMediaStreamSource(stream);
    const inRate = ctx.sampleRate;

    if (ctx.audioWorklet) {
      workletUrl = URL.createObjectURL(new Blob([WORKLET_SRC], { type: 'application/javascript' }));
      await ctx.audioWorklet.addModule(workletUrl);
      node = new AudioWorkletNode(ctx, 'gulo-capture');
      node.port.onmessage = e => onAudioFrame(resampleTo16k(e.data, inRate));
      source.connect(node);
      // Connect through zero-gain sink so Chrome keeps the worklet graph ticking
      const sink = ctx.createGain();
      sink.gain.value = 0;
      node.connect(sink);
      sink.connect(ctx.destination);
    } else {
      node = ctx.createScriptProcessor(2048, 1, 1);
      node.onaudioprocess = e => onAudioFrame(resampleTo16k(new Float32Array(e.inputBuffer.getChannelData(0)), inRate));
      const sink = ctx.createGain();
      sink.gain.value = 0;
      source.connect(node);
      node.connect(sink);
      sink.connect(ctx.destination);
    }
  }

  function stopAudio() {
    resetBuffers();
    if (node) { try { node.disconnect(); } catch (e) {} node = null; }
    if (source) { try { source.disconnect(); } catch (e) {} source = null; }
    if (ctx) { try { ctx.close(); } catch (e) {} ctx = null; }
    if (stream) { for (const t of stream.getTracks()) t.stop(); stream = null; }
    if (workletUrl) { URL.revokeObjectURL(workletUrl); workletUrl = ''; }
    onLevel && onLevel(0);
  }

  function onAudioFrame(pcm16k) {
    if (!state.enabled || !game.play) return;
    const t = performance.now();
    if (t < armAt) return;

    let sum = 0;
    for (let i = 0; i < pcm16k.length; i++) sum += pcm16k[i] * pcm16k[i];
    const rms = Math.sqrt(sum / pcm16k.length);

    if (onLevel && t - levelLastSent > 50) {
      levelLastSent = t;
      onLevel(Math.min(1, rms / 0.12));
    }

    const startTh = Math.max(0.015, noiseFloor * 2.7);
    const stayTh = Math.max(0.011, noiseFloor * 1.9);

    if (!inSpeech) {
      // Maintain 250 ms pre-roll ring buffer
      preRoll.push(pcm16k);
      preRollSamples += pcm16k.length;
      while (preRollSamples > PREROLL_SAMPLES && preRoll.length > 1) {
        preRollSamples -= preRoll.shift().length;
      }
      if (rms >= startTh) {
        inSpeech = true;
        speechChunks = preRoll.slice();
        speechSamples = preRollSamples;
        preRoll = [];
        preRollSamples = 0;
        speechStartAt = t;
        lastLoudAt = t;
        lastPeekAt = t;
      } else {
        // Slowly adapt noise floor while silent
        noiseFloor = Math.max(0.004, Math.min(0.055, noiseFloor * 0.96 + rms * 0.04));
      }
      return;
    }

    // Currently inside a speech segment
    speechChunks.push(pcm16k);
    speechSamples += pcm16k.length;
    if (rms >= stayTh) lastLoudAt = t;

    const silentFor = t - lastLoudAt;
    const speakingFor = t - speechStartAt;

    // Trigger 1: Pause ended the utterance (or hit max utterance length)
    if (silentFor >= PAUSE_MS || speechSamples >= MAX_UTT_SAMPLES) {
      const clip = speechSamples >= MIN_SPEECH_SAMPLES
        ? concatSamples(speechChunks, MAX_UTT_SAMPLES)
        : null;
      inSpeech = false;
      speechChunks = [];
      speechSamples = 0;
      if (clip) enqueue(clip);
      return;
    }

    // Trigger 2: Continuous chatter sliding peek (fires even without pauses in loud rooms)
    if (speakingFor >= PEEK_FIRST_MS && t - lastPeekAt >= PEEK_EVERY_MS) {
      lastPeekAt = t;
      const clip = concatSamples(speechChunks, PEEK_WINDOW_SAMPLES);
      if (clip.length >= MIN_SPEECH_SAMPLES) enqueue(clip);
    }
  }

  function enqueue(samples) {
    if (!game.play) return;
    const lang = TL_LANG_CATS.has(game.cat) ? 'tl' : 'en';
    const job = {
      wav: encodeWav16k(samples),
      roundId: game.roundId,
      wordIndex: game.wordIndex,
      lang,
    };
    if (inFlight) {
      pendingClip = job; // Keep only the freshest window
      return;
    }
    sendJob(job);
  }

  async function sendJob(job) {
    inFlight = true;
    state.busy = true;
    emit();
    const ctrl = new AbortController();
    abortCtrl = ctrl;
    try {
      const headers = {
        'Content-Type': 'audio/wav',
        'X-Gulo-Lang': job.lang,
      };
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetch(`${endpoint}/transcribe`, {
        method: 'POST',
        headers,
        body: job.wav,
        signal: ctrl.signal,
      });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = await res.json();
      if (!state.warm) {
        state.warm = true;
      }
      if (game.play && game.roundId === job.roundId && game.wordIndex === job.wordIndex) {
        onResult && onResult({
          text: data.text || '',
          lang: data.lang || job.lang,
          ms: data.ms || 0,
          roundId: job.roundId,
          wordIndex: job.wordIndex,
        });
      }
    } catch (e) {
      if (e.name !== 'AbortError') {
        state.error = 'bridge offline';
      }
    } finally {
      if (abortCtrl === ctrl) abortCtrl = null;
      inFlight = false;
      const next = pendingClip;
      pendingClip = null;
      if (next && state.enabled && game.play && next.roundId === game.roundId && next.wordIndex === game.wordIndex) {
        sendJob(next);
      } else {
        state.busy = false;
        emit();
      }
    }
  }

  async function toggle() {
    if (state.enabled) {
      state.enabled = false;
      state.error = '';
      stopAudio();
      emit();
      return false;
    }
    if (!state.available) {
      const ok = await probe();
      if (!ok) {
        state.error = 'whisper bridge offline';
        emit();
        return false;
      }
    }
    try {
      state.error = '';
      await startAudio();
      state.enabled = true;
      emit();
      warmUp();
      return true;
    } catch (e) {
      state.enabled = false;
      state.error = e.name === 'NotAllowedError' ? 'mic blocked' : 'mic unavailable';
      stopAudio();
      emit();
      return false;
    }
  }

  function sync(v) {
    const playNow = v && v.p === 'play';
    const roundId = playNow ? v.s.id : '';
    const wordIndex = playNow ? v.i : -1;
    const cat = playNow ? v.s.words[v.i].c : '';
    const changed = playNow !== game.play || roundId !== game.roundId || wordIndex !== game.wordIndex;
    game = { play: playNow, roundId, wordIndex, cat };
    if (changed) {
      resetBuffers(playNow ? WORD_ARM_DELAY_MS : 0);
      if (!playNow) onLevel && onLevel(0);
    }
  }

  function phoneLink() {
    if (!state.tunnelUrl || !state.tunnelToken) return '';
    const base = 'https://chaelri.github.io/gulo/?phone';
    return `${base}#wt=${encodeURIComponent(`${state.tunnelUrl}|${state.tunnelToken}`)}`;
  }

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && !state.available) probe();
  });

  probe();

  return {
    toggle,
    sync,
    probe,
    phoneLink,
    getState: () => ({ ...state }),
  };
}

// Turns engine events into sound and haptics. Samples are Kenney (CC0), see assets/sfx.
import { createAudioPlayer, setAudioModeAsync } from 'expo-audio';
import * as Haptics from 'expo-haptics';

const SRC = {
  kill: [require('../assets/sfx/kill.wav'), 4, 0.35, 60],
  gem: [require('../assets/sfx/gem.wav'), 4, 0.3, 45],
  level: [require('../assets/sfx/level.wav'), 1, 0.8, 0],
  hurt: [require('../assets/sfx/hurt.wav'), 1, 0.7, 200],
  boom: [require('../assets/sfx/boom.wav'), 1, 0.8, 0],
  titan: [require('../assets/sfx/titan.wav'), 1, 0.7, 0],
  nova: [require('../assets/sfx/nova.wav'), 1, 0.4, 300],
  die: [require('../assets/sfx/die.wav'), 1, 0.8, 0],
};

let pools = null, gemStep = 0, lastGem = 0, lastTap = 0;

export function initFeedback() {
  if (pools) return;
  setAudioModeAsync({ playsInSilentMode: true, interruptionMode: 'mixWithOthers' }).catch(() => {});
  pools = {};
  for (const [name, [src, n, volume, gap]] of Object.entries(SRC)) {
    const players = Array.from({ length: n }, () => {
      const p = createAudioPlayer(src);
      p.volume = volume;
      p.shouldCorrectPitch = false;
      return p;
    });
    pools[name] = { players, i: 0, gap, last: 0 };
  }
}

function sound(name, rate = 1) {
  const s = pools && pools[name], now = Date.now();
  if (!s || now - s.last < s.gap) return;
  s.last = now;
  const p = s.players[s.i++ % s.players.length];
  p.setPlaybackRate(rate);
  p.seekTo(0).then(() => p.play()).catch(() => {});
}

const tap = (style) => Haptics.impactAsync(Haptics.ImpactFeedbackStyle[style]).catch(() => {});

export function feedback(events) {
  const seen = new Set(events), now = Date.now();
  if (seen.has('gem')) {
    gemStep = now - lastGem > 700 ? 0 : Math.min(gemStep + 1, 14); // pickups climb in pitch
    lastGem = now;
    sound('gem', 0.9 + gemStep * 0.06);
  }
  if (seen.has('kill')) {
    sound('kill', 0.9 + Math.random() * 0.35);
    if (now - lastTap > 110) {
      lastTap = now;
      tap('Light');
    }
  }
  for (const k of ['nova', 'boom', 'titan', 'level', 'hurt', 'die']) if (seen.has(k)) sound(k);
  if (seen.has('hurt')) tap('Heavy');
  if (seen.has('boom') || seen.has('titan')) tap('Heavy');
  if (seen.has('level')) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  if (seen.has('die')) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
}

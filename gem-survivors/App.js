import AsyncStorage from '@react-native-async-storage/async-storage';
import { Canvas, Picture, Skia } from '@shopify/react-native-skia';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState } from 'react';
import { AppState, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSharedValue } from 'react-native-reanimated';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';

import { UPGRADES, choices, createGame, pick, step } from './game/engine';
import { feedback, initFeedback } from './game/feedback';
import { BG, drawFrame } from './game/render';

const BEST = 'gemSurvivorsBest';
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

function blank() {
  const rec = Skia.PictureRecorder();
  rec.beginRecording(Skia.XYWHRect(0, 0, 1, 1));
  return rec.finishRecordingAsPicture();
}

function Game() {
  const { width, height } = useWindowDimensions();
  const inset = useSafeAreaInsets();
  const picture = useSharedValue(blank());
  const game = useRef(createGame());
  const stick = useRef(null);
  const screenRef = useRef('title');
  const [screen, setScreenState] = useState('title'); // title | play | level | pause | over
  const [hud, setHud] = useState({ t: 0, kills: 0, lv: 1, xp: 0, hp: 1, combo: 0 });
  const [cards, setCards] = useState([]);
  const [best, setBest] = useState(null);
  const [record, setRecord] = useState(false);

  const setScreen = (s) => {
    screenRef.current = s;
    setScreenState(s);
  };

  useEffect(() => {
    AsyncStorage.getItem(BEST).then((v) => v && setBest(JSON.parse(v))).catch(() => {});
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active' && screenRef.current === 'play') {
        stick.current = null;
        setScreen('pause');
      }
    });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    let raf, last = null, hudAt = 0, deadFor = 0;
    const view = Math.hypot(width, height) / 2 + 30;
    const loop = (now) => {
      const g = game.current;
      const dt = last === null ? 0 : Math.min(0.034, (now - last) / 1000);
      last = now;
      const s = screenRef.current;
      if (s === 'play') {
        const input = stick.current ? { x: stick.current.dx, y: stick.current.dy } : { x: 0, y: 0 };
        step(g, dt, input, view);
        if (g.events.length) {
          feedback(g.events);
          g.events.length = 0;
        }
        if (g.pending > 0 && !g.over) {
          const next = choices(g);
          if (next.length) {
            stick.current = null;
            setCards(next);
            setScreen('level');
          } else pick(g, null);
        }
        if (g.over) {
          // let the shatter play before the results cover it
          deadFor += dt;
          for (const q of g.parts) {
            q.t += dt;
            q.x += q.vx * dt;
            q.y += q.vy * dt;
          }
          g.parts = g.parts.filter((q) => q.t < q.life);
          g.shake = Math.max(0, g.shake - dt * 20);
          if (deadFor > 0.9) {
            deadFor = 0;
            finish(g);
          }
        }
        if (now - hudAt > 100) {
          hudAt = now;
          setHud({ t: g.t, kills: g.kills, lv: g.lv, xp: g.xp / g.need, hp: g.p.hp / g.p.max, combo: g.combo });
        }
      }
      picture.value = drawFrame(g, width, height, s === 'play' ? stick.current : null);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [width, height]);

  function finish(g) {
    const run = { t: g.t, kills: g.kills, score: g.score, lv: g.lv, combo: g.bestCombo };
    stick.current = null;
    setBest((prev) => {
      const beat = !prev || run.score > prev.score;
      setRecord(beat);
      if (beat) AsyncStorage.setItem(BEST, JSON.stringify(run)).catch(() => {});
      return beat ? run : prev;
    });
    setScreen('over');
  }

  function start() {
    initFeedback();
    game.current = createGame();
    stick.current = null;
    setHud({ t: 0, kills: 0, lv: 1, xp: 0, hp: 1, combo: 0 });
    setScreen('play');
  }

  function choose(key) {
    pick(game.current, key);
    if (game.current.pending > 0) setCards(choices(game.current));
    else setScreen('play');
  }

  // Floating joystick: it appears wherever the thumb lands, and drags along if pushed too far.
  const grab = (e) => {
    const { pageX, pageY } = e.nativeEvent;
    stick.current = { x: pageX, y: pageY, dx: 0, dy: 0 };
  };
  const drag = (e) => {
    const s = stick.current;
    if (!s) return grab(e);
    const { pageX, pageY } = e.nativeEvent;
    let dx = pageX - s.x, dy = pageY - s.y;
    const d = Math.hypot(dx, dy), R = 44;
    if (d > R) {
      s.x += dx * (1 - R / d);
      s.y += dy * (1 - R / d);
      dx *= R / d;
      dy *= R / d;
    }
    s.dx = dx / R;
    s.dy = dy / R;
  };
  const release = () => {
    stick.current = null;
  };

  const playing = screen !== 'title';

  return (
    <View style={styles.root}>
      <StatusBar style="light" />
      <Canvas style={StyleSheet.absoluteFill}>
        <Picture picture={picture} />
      </Canvas>
      <View
        style={StyleSheet.absoluteFill}
        onStartShouldSetResponder={() => screenRef.current === 'play'}
        onResponderGrant={grab}
        onResponderMove={drag}
        onResponderRelease={release}
        onResponderTerminate={release}
      />

      {playing && (
        <View style={[styles.hud, { paddingTop: inset.top + 8 }]} pointerEvents="box-none">
          <View style={styles.track} pointerEvents="none">
            <View style={[styles.fill, { width: `${Math.min(100, hud.xp * 100)}%`, backgroundColor: '#7FE3FF' }]} />
          </View>
          <View style={styles.row} pointerEvents="box-none">
            <Text style={[styles.stat, styles.side]}>Lv {hud.lv}</Text>
            <Text style={styles.time}>{clock(hud.t)}</Text>
            <Text style={[styles.stat, styles.side, styles.right]}>{hud.kills} kills</Text>
          </View>
          <View style={styles.row} pointerEvents="box-none">
            <View style={styles.side} />
            <View style={styles.hpTrack}>
              <View style={[styles.fill, { width: `${hud.hp * 100}%`, backgroundColor: '#FF6F91' }]} />
            </View>
            <View style={[styles.side, styles.pauseSlot]}>
              {screen === 'play' && (
                <Pressable style={styles.pause} onPress={() => { release(); setScreen('pause'); }} accessibilityLabel="Pause">
                  <View style={styles.pauseBar} />
                  <View style={styles.pauseBar} />
                </Pressable>
              )}
            </View>
          </View>
          {hud.combo >= 5 && screen === 'play' && <Text style={styles.combo}>{hud.combo} combo</Text>}
        </View>
      )}

      {screen === 'title' && (
        <View style={[styles.sheet, { paddingBottom: inset.bottom + 32, justifyContent: 'flex-end' }]}>
          <Text style={styles.title}>gem{'\n'}survivors</Text>
          <Text style={styles.body}>Drag anywhere to move. You attack on your own.</Text>
          {best && <Text style={styles.body}>Best {best.score} · {clock(best.t)} · {best.kills} kills</Text>}
          <Button label="Play" onPress={start} />
        </View>
      )}

      {screen === 'level' && (
        <View style={[styles.sheet, styles.dim]}>
          <Text style={styles.heading}>Level {game.current.lv}</Text>
          {cards.map((k) => (
            <Pressable key={k} style={({ pressed }) => [styles.card, pressed && styles.pressed]} onPress={() => choose(k)}>
              <View style={styles.cardTop}>
                <Text style={styles.cardName}>{UPGRADES[k].name}</Text>
                <Text style={styles.cardLv}>{game.current.up[k] ? `Lv ${game.current.up[k] + 1}` : 'New'}</Text>
              </View>
              <Text style={styles.cardText}>{UPGRADES[k].text}</Text>
            </Pressable>
          ))}
        </View>
      )}

      {screen === 'pause' && (
        <View style={[styles.sheet, styles.dim]}>
          <Text style={styles.heading}>Paused</Text>
          <Button label="Resume" onPress={() => setScreen('play')} />
          <Button label="Restart" quiet onPress={start} />
        </View>
      )}

      {screen === 'over' && (
        <View style={[styles.sheet, styles.dim]}>
          <Text style={styles.heading}>{record ? 'New best!' : 'Shattered'}</Text>
          <Text style={styles.score}>{game.current.score}</Text>
          <Text style={styles.body}>
            {clock(game.current.t)} · {game.current.kills} kills · Lv {game.current.lv} · {game.current.bestCombo} combo
          </Text>
          {!record && best && <Text style={styles.body}>Best {best.score}</Text>}
          <Button label="Play again" onPress={start} />
        </View>
      )}
    </View>
  );
}

function Button({ label, onPress, quiet }) {
  return (
    <Pressable style={({ pressed }) => [quiet ? styles.quiet : styles.button, pressed && styles.pressed]} onPress={onPress}>
      <Text style={quiet ? styles.quietText : styles.buttonText}>{label}</Text>
    </Pressable>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <Game />
    </SafeAreaProvider>
  );
}

const font = { fontFamily: 'ui-rounded', color: '#F4EFFB' };
const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: BG },
  hud: { position: 'absolute', top: 0, left: 0, right: 0, paddingHorizontal: 16, gap: 8 },
  track: { height: 8, borderRadius: 8, backgroundColor: '#2A2D48', overflow: 'hidden' },
  fill: { height: '100%' },
  row: { flexDirection: 'row', alignItems: 'center' },
  side: { flex: 1 },
  right: { textAlign: 'right' },
  stat: { ...font, fontSize: 15, fontWeight: '700' },
  time: { ...font, fontSize: 24, fontWeight: '800', fontVariant: ['tabular-nums'] },
  hpTrack: { width: 128, height: 8, borderRadius: 8, backgroundColor: '#2A2D48', overflow: 'hidden' },
  pauseSlot: { height: 44, alignItems: 'flex-end' },
  pause: { width: 44, height: 44, flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center' },
  pauseBar: { width: 5, height: 18, borderRadius: 2, backgroundColor: '#F4EFFB' },
  combo: { ...font, color: '#FFE39A', fontSize: 24, fontWeight: '800', textAlign: 'center' },
  sheet: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24, gap: 16 },
  dim: { backgroundColor: 'rgba(10,10,20,0.86)' },
  title: { ...font, fontSize: 62, lineHeight: 62, fontWeight: '900', textAlign: 'center' },
  heading: { ...font, fontSize: 38, fontWeight: '900' },
  score: { ...font, color: '#FFE39A', fontSize: 62, fontWeight: '900', fontVariant: ['tabular-nums'] },
  body: { ...font, color: '#C9C4E0', fontSize: 15, textAlign: 'center' },
  card: { width: '100%', maxWidth: 360, minHeight: 88, padding: 16, gap: 8, borderRadius: 21, backgroundColor: '#232640', justifyContent: 'center' },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  cardName: { ...font, fontSize: 24, fontWeight: '800' },
  cardLv: { ...font, color: '#FFE39A', fontSize: 15, fontWeight: '700' },
  cardText: { ...font, color: '#C9C4E0', fontSize: 15 },
  button: { minWidth: 216, height: 56, paddingHorizontal: 24, borderRadius: 34, backgroundColor: '#FFD45E', alignItems: 'center', justifyContent: 'center' },
  buttonText: { ...font, color: '#1B1426', fontSize: 24, fontWeight: '800' },
  quiet: { height: 44, paddingHorizontal: 24, justifyContent: 'center' },
  quietText: { ...font, fontSize: 15, fontWeight: '700' },
  pressed: { opacity: 0.7, transform: [{ scale: 0.97 }] },
});

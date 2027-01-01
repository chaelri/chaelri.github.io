import { WORDS, MIX } from '../../gulo/words.js';
import { esc, makeDeck, uid } from '../core.js';

const CLASSIC_MS = 120000, BLITZ_MS = 60000, COUNT = 3000, SHOW = 1000, CUE_MS = 1100, STALE = 30 * 60000;
const deck = makeDeck(WORDS, MIX, 'partyHenyoUsed', 60);

const CUE_LABEL = { oo: 'OO!', hindi: 'HINDI!', pwede: 'PWEDE!' };

function fmtClock(ms, tenths = false) {
  const s = Math.max(0, ms) / 1000;
  const m = Math.floor(s / 60);
  const rem = s % 60;
  if (tenths) return m ? `${m}:${rem.toFixed(1).padStart(4, '0')}` : `${rem.toFixed(1)}s`;
  const whole = Math.ceil(s);
  const wm = Math.floor(whole / 60);
  const ws = whole % 60;
  return wm ? `${wm}:${String(ws).padStart(2, '0')}` : String(ws);
}

let modePref = 'classic'; // 'classic' (2:00 single word) | 'blitz' (60s rapid)
const bestTimes = []; // session local TV leaderboard for classic mode

export default {
  id: 'henyo',
  name: 'Pinoy Henyo',
  desc: 'Guesser faces away while the room answers Oo, Hindi, or Pwede',
  palette: {
    paper: '#1145B5',
    ink: '#FFFDF5',
    shape: '#0B3185',
    accent: '#FFD60A',
    hitBg: '#0F7A43',
    hitInk: '#FFFDF5',
    badBg: '#B82323',
    badInk: '#FFFDF5',
  },

  view(s, now) {
    if (!s || s.g !== 'henyo' || now - (s.endAt || 0) > STALE) return { p: 'lobby', mode: modePref };
    const marks = s.marks || '';
    const i = marks.length;
    const isClassic = s.mode === 'classic';
    const cueActive = s.cue && now - s.cueAt < CUE_MS ? s.cue : '';
    const got = [...marks].filter((m) => m === '1').length;

    if (s.done) {
      return { p: 'result', s, got, won: !!s.won, elapsed: s.elapsed || 0, isClassic };
    }
    const left = Math.max(0, s.endAt - Math.max(now, s.showAt));
    const v = { s, i, left, got, cueActive, isClassic };
    if (now < s.showAt && !i) return { ...v, p: 'count', n: Math.ceil((s.showAt - now) / 1000) };
    if (now < s.showAt) return { ...v, p: 'shown', i: i - 1, ok: marks[i - 1] === '1' };
    if (i < s.words.length && now < s.endAt) return { ...v, p: 'play' };
    return { p: 'result', s, got, won: false, elapsed: isClassic ? CLASSIC_MS : BLITZ_MS, isClassic };
  },

  key(v, mate, isPhone) {
    return [v.p, v.mode, v.s?.id, v.i, v.n, v.cueActive, v.s?.banked, mate, isPhone].join();
  },

  drawTv(v, h) {
    if (v.p === 'lobby') {
      h.mount('henyo-lobby-' + h.mate, h.tvLobbyHtml('Pinoy Henyo', 'Guesser sits with back to the screen'));
      return;
    }
    if (v.p === 'result') {
      if (v.isClassic && v.won && !bestTimes.some((b) => b.id === v.s.id)) {
        bestTimes.push({ id: v.s.id, ms: v.elapsed, w: v.s.words[v.s.winIdx || 0].w });
        bestTimes.sort((a, b) => a.ms - b.ms);
      }
      if (v.isClassic) {
        const w = v.s.words[v.s.winIdx ?? (v.s.marks || '').length] || v.s.words[0];
        const board = bestTimes.slice(0, 5).map((b, idx) => `<p class="num">${idx + 1}. ${fmtClock(b.ms, true)} — ${esc(b.w.toLowerCase())}</p>`).join('');
        h.mount('henyo-res-c-' + v.s.id, `
          <div class="result">
            <div class="rise">
              <p class="big num">${v.won ? fmtClock(v.elapsed, true) : "Time's up"}</p>
              <p class="sub">${esc(w.w)}<br>${esc(w.c)}</p>
            </div>
            <div class="lists single rise" style="animation-delay:.12s">
              ${board ? `<div class="list-col"><b>Fastest tonight</b>${board}</div>` : `<div class="list-col"><b>Category</b><p>${esc(v.s.cat)}</p></div>`}
            </div>
          </div>
          ${h.tvTeamStrip()}`);
      } else {
        const w = v.s.words, m = v.s.marks || '';
        const gotItems = w.filter((_, idx) => m[idx] === '1');
        const missItems = w.slice(0, m.length + (m.length < w.length ? 1 : 0)).filter((_, idx) => m[idx] !== '1');
        h.mount('henyo-res-b-' + v.s.id, `
          <div class="result">
            <div class="rise">
              <p class="big num">${v.got}</p>
              <p class="sub">guessed in<br>${esc(v.s.cat)}</p>
            </div>
            <div class="lists rise" style="animation-delay:.12s">
              ${gotItems.length ? `<div class="list-col"><b>guessed</b>${gotItems.slice(0, 10).map((x) => `<p>${esc(x.w.toLowerCase())}</p>`).join('')}</div>` : ''}
              ${missItems.length ? `<div class="list-col"><b>missed</b>${missItems.slice(0, 10).map((x) => `<p>${esc(x.w.toLowerCase())}</p>`).join('')}</div>` : ''}
            </div>
          </div>
          ${h.tvTeamStrip()}`);
      }
      return;
    }
    h.mount('henyo-round', `
      <header class="tv-head"><span id="cat"></span><b id="sec" class="num"></b><span id="score" class="num"></span></header>
      <div class="word"></div>
      <div id="cue" class="cue-bar"></div>
      <i id="bar"></i>`);
    const cur = v.s.words[v.i];
    h.$('#cat').textContent = v.p === 'count' ? v.s.cat : cur.c;
    h.$('#score').textContent = v.isClassic ? '2:00 classic' : `${v.got} guessed`;
    const cueEl = h.$('#cue');
    if (v.p === 'shown') {
      cueEl.textContent = v.ok ? 'CORRECT!' : 'PASSED';
      cueEl.className = 'cue-bar ' + (v.ok ? 'cue-oo' : 'cue-pwede');
    } else if (v.cueActive) {
      cueEl.textContent = CUE_LABEL[v.cueActive] || '';
      cueEl.className = 'cue-bar cue-' + v.cueActive;
    } else {
      cueEl.textContent = '';
      cueEl.className = 'cue-bar';
    }
    if (v.p === 'count') h.word.set(String(v.n), v.s.id, true);
    else h.word.set(cur.w, v.s.id, true);
  },

  drawPhone(v, h) {
    if (v.p === 'lobby') {
      h.mount('henyo-plobby-' + modePref, `
        ${h.phoneTopBar('Pinoy Henyo')}
        <div class="seg">
          <button class="${modePref === 'classic' ? 'solid' : 'soft'}" data-act="mode" data-val="classic">2:00 Classic</button>
          <button class="${modePref === 'blitz' ? 'solid' : 'soft'}" data-act="mode" data-val="blitz">60s Blitz</button>
        </div>
        <nav class="cats">${Object.keys(WORDS).map((c) => `<button data-act="start" data-cat="${esc(c)}">${esc(c)}</button>`).join('')}</nav>
        <button class="solid" data-act="start" data-cat="${esc(MIX)}">${esc(MIX)}</button>`);
      return;
    }
    if (v.p === 'result') {
      const awardPts = v.isClassic ? (v.won ? 1 : 0) : v.got;
      const w = v.s.words[v.s.winIdx ?? (v.s.marks || '').length] || v.s.words[0];
      h.mount('henyo-pres-' + v.s.id + '-' + (v.s.banked || ''), `
        <div class="p-result rise">
          <p class="big num">${v.isClassic ? (v.won ? fmtClock(v.elapsed, true) : "Time's up") : v.got}</p>
          <p class="sub">${v.isClassic ? esc(w.w) : `guessed in<br>${esc(v.s.cat)}`}</p>
          ${h.phoneAwardRow(awardPts, v.s.banked)}
        </div>
        <div class="stack">
          <button class="solid" data-act="start" data-cat="${esc(v.s.cat)}">Play again</button>
          <button class="soft" data-act="lobby">Categories</button>
        </div>`);
      return;
    }
    h.mount('henyo-pround', `
      <header class="p-head"><span id="score" class="num"></span><b id="sec" class="num"></b></header>
      <div class="word"></div>
      <p id="cap"></p>
      <div class="cue-pad">
        <button class="btn-oo" data-act="cue" data-val="oo">Oo</button>
        <button class="btn-hindi" data-act="cue" data-val="hindi">Hindi</button>
        <button class="btn-pwede" data-act="cue" data-val="pwede">Pwede</button>
      </div>
      <div class="pad">
        <button class="soft" data-act="mark" data-val="0">Pass</button>
        <button class="solid" data-act="mark" data-val="1">Got it</button>
      </div>
      <button class="link end" data-act="end">end round</button>`);
    const cur = v.s.words[v.i];
    h.$('#score').textContent = v.isClassic ? '2:00 classic' : `${v.got} guessed`;
    h.$('#cap').textContent = cur.c;
    if (v.p === 'count') h.word.set(String(v.n), v.s.id, true);
    else h.word.set(cur.w, v.s.id, true);
    h.$('.pad')?.classList.toggle('hidden-pad', v.p !== 'play');
    h.$('.cue-pad')?.classList.toggle('hidden-pad', v.p !== 'play');
  },

  tickTv(v, h) {
    const sec = h.$('#sec');
    if (!sec || v.p === 'result' || v.p === 'lobby') return;
    const n = Math.ceil(v.left / 1000);
    sec.textContent = fmtClock(v.left);
    sec.classList.toggle('low', v.p === 'play' && n <= 10);
    const total = v.isClassic ? CLASSIC_MS : BLITZ_MS;
    const bar = h.$('#bar');
    if (bar) bar.style.transform = `scaleX(${v.left / total})`;
    if (v.p === 'play' && n <= 5 && n > 0 && n !== h.beep) h.play('tick');
    h.beep = n;
  },

  tickPhone(v, h) {
    const sec = h.$('#sec');
    if (sec && v.p !== 'result' && v.p !== 'lobby') sec.textContent = fmtClock(v.left);
  },

  onStateChange(v, hadPrev, h) {
    if (v.p === 'result' && v.isClassic && v.won) h.setFlash('hit');
    else if (v.p === 'shown' && v.ok) h.setFlash('hit');
    else h.setFlash('');
    if (!hadPrev) return;
    if (v.p === 'result') h.play(v.won ? 'hit' : 'time');
    else if (v.p === 'shown') h.play(v.ok ? 'hit' : 'pass');
    else if (v.p === 'count') h.play('tick');
    else if (v.cueActive) h.play(v.cueActive === 'hindi' ? 'pass' : 'cue');
  },

  onAction(act, el, h) {
    if (act === 'mode') {
      modePref = el.dataset.val;
      h.redraw();
    } else if (act === 'start') {
      const cat = el.dataset.cat;
      const t = h.ctx.now() + COUNT;
      const dur = modePref === 'classic' ? CLASSIC_MS : BLITZ_MS;
      const words = deck.draw(cat).map(({ item, cat: c }) => ({ w: item, c }));
      h.ctx.set('s', { g: 'henyo', id: uid(), mode: modePref, cat, words, marks: '', startAt: t, showAt: t, endAt: t + dur });
    } else if (act === 'cue') {
      const v = this.view(h.ctx.data?.s, h.ctx.now());
      if (v.p !== 'play') return;
      h.ctx.update('s', { cue: el.dataset.val, cueAt: h.ctx.now() });
    } else if (act === 'mark') {
      const v = this.view(h.ctx.data?.s, h.ctx.now());
      if (v.p !== 'play') return;
      deck.markSeen(v.s.words[v.i].w);
      const t = h.ctx.now();
      const m = el.dataset.val;
      h.ctx.tx('s', (s) => {
        if (!s || s.id !== v.s.id || (s.marks || '').length !== v.i) return;
        if (s.mode === 'classic' && m === '1') {
          return { ...s, marks: (s.marks || '') + '1', done: true, won: true, winIdx: v.i, elapsed: Math.max(100, t - s.startAt), endAt: t };
        }
        return { ...s, marks: (s.marks || '') + m, cue: '', showAt: t + SHOW, endAt: s.endAt + SHOW };
      });
    } else if (act === 'end') {
      const v = this.view(h.ctx.data?.s, h.ctx.now());
      if (!v.s) return;
      if (v.p === 'play') deck.markSeen(v.s.words[v.i].w);
      const t = h.ctx.now();
      h.ctx.update('s', { done: true, won: false, endAt: t });
    } else if (act === 'lobby') {
      h.ctx.remove('s');
    }
  },
};

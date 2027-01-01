import { WORDS, MIX } from '../../gulo/words.js';
import { esc, makeDeck, uid } from '../core.js';

const ROUND = 60000, COUNT = 3000, SHOW = 1000, LAST = 2600, AGAIN = 1500, STALE = 30 * 60000;
const deck = makeDeck(WORDS, MIX, 'partyGuloUsed', 60);
const CAP = { play: () => '', count: () => '', shown: (v) => (v.ok ? 'correct' : 'passed'), time: () => "time's up" };

function wordList(label, items) {
  if (!items.length) return '';
  return `<div class="list-col"><b>${label}</b>${items.slice(0, 10).map((x) => `<p>${esc(x.w.toLowerCase())}</p>`).join('')}${items.length > 10 ? `<p>+${items.length - 10}</p>` : ''}</div>`;
}

export default {
  id: 'gulo',
  name: 'Gulo',
  desc: 'Unscramble shifting letters in 60 seconds',
  palette: {
    paper: '#FFD60A',
    ink: '#17150A',
    shape: '#EBC200',
    accent: '#17150A',
    hitBg: '#17150A',
    hitInk: '#FFD60A',
    badBg: '#17150A',
    badInk: '#FFD60A',
  },

  view(s, now) {
    if (!s || s.g !== 'gulo' || now - s.endAt > STALE) return { p: 'lobby' };
    const marks = s.marks || '';
    const i = marks.length;
    const left = Math.max(0, s.endAt - Math.max(now, s.showAt));
    const got = [...marks].filter((m) => m === '1').length;
    const v = { s, i, left, got };
    if (now < s.showAt && !i) return { ...v, p: 'count', n: Math.ceil((s.showAt - now) / 1000) };
    if (now < s.showAt) return { ...v, p: 'shown', i: i - 1, ok: marks[i - 1] === '1' };
    if (i < s.words.length && now < s.endAt) return { ...v, p: 'play', r: Math.floor((now - s.showAt) / AGAIN) };
    if (i < s.words.length && now < s.endAt + LAST) return { ...v, p: 'time' };
    return { ...v, p: 'result' };
  },

  key(v, mate, isPhone) {
    return [v.p, v.s?.id, v.i, v.n, v.r, v.s?.banked, mate, v.p === 'lobby' && !isPhone ? Math.floor(Date.now() / 2400) : 0].join();
  },

  drawTv(v, h) {
    if (v.p === 'lobby') {
      h.mount('gulo-lobby-' + h.mate, h.tvLobbyHtml('gulo', 'Pick a category on your phone', true));
      h.word.set('GULO', '', Math.floor(Date.now() / 2400) % 2 === 0);
      return;
    }
    if (v.p === 'result') {
      const w = v.s.words, m = v.s.marks || '';
      const miss = w.slice(0, m.length + (m.length < w.length ? 1 : 0)).filter((_, idx) => m[idx] !== '1');
      h.mount('gulo-res-' + v.s.id, `
        <div class="result">
          <div class="rise">
            <p class="big num">${v.got}</p>
            <p class="sub">correct in<br>${esc(v.s.cat)}</p>
          </div>
          <div class="lists rise" style="animation-delay:.12s">
            ${wordList('correct', w.filter((_, idx) => m[idx] === '1'))}
            ${wordList('missed', miss)}
          </div>
        </div>
        ${h.tvTeamStrip()}`);
      return;
    }
    h.mount('gulo-round', `
      <header class="tv-head"><span id="cat"></span><b id="sec" class="num"></b><span id="score" class="num"></span></header>
      <div class="word"></div>
      <p id="cap"></p>
      <i id="bar"></i>`);
    const cur = v.s.words[v.i];
    h.$('#cat').textContent = v.p === 'count' ? v.s.cat : cur.c;
    h.$('#score').textContent = `${v.got} correct`;
    h.$('#cap').textContent = CAP[v.p](v);
    if (v.p === 'count') h.word.set(String(v.n), v.s.id, true);
    else h.word.set(cur.w, v.s.id, v.p !== 'play', v.r || 0);
  },

  drawPhone(v, h) {
    if (v.p === 'lobby') {
      h.mount('gulo-plobby', `
        ${h.phoneTopBar('Gulo')}
        <nav class="cats">${Object.keys(WORDS).map((c) => `<button data-act="start" data-cat="${esc(c)}">${esc(c)}</button>`).join('')}</nav>
        <button class="solid" data-act="start" data-cat="${esc(MIX)}">${esc(MIX)}</button>`);
      return;
    }
    if (v.p === 'result') {
      h.mount('gulo-pres-' + v.s.id + '-' + (v.s.banked || ''), `
        <div class="p-result rise">
          <p class="big num">${v.got}</p>
          <p class="sub">correct in<br>${esc(v.s.cat)}</p>
          ${h.phoneAwardRow(v.got, v.s.banked)}
        </div>
        <div class="stack">
          <button class="solid" data-act="start" data-cat="${esc(v.s.cat)}">Play again</button>
          <button class="soft" data-act="lobby">Categories</button>
        </div>`);
      return;
    }
    h.mount('gulo-pround', `
      <header class="p-head"><span id="score" class="num"></span><b id="sec" class="num"></b></header>
      <div class="word"></div>
      <p id="cap"></p>
      <div class="pad">
        <button class="soft" data-act="mark" data-val="0">Pass</button>
        <button class="solid" data-act="mark" data-val="1">Check</button>
      </div>
      <button class="link end" data-act="end">end round</button>`);
    const cur = v.s.words[v.i];
    h.$('#score').textContent = `${v.got} correct`;
    h.$('#cap').textContent = CAP[v.p](v) || cur.c;
    if (v.p === 'count') h.word.set(String(v.n), v.s.id, true);
    else h.word.set(cur.w, v.s.id, true);
    h.$('.pad')?.classList.toggle('hidden-pad', v.p !== 'play');
  },

  tickTv(v, h) {
    const sec = h.$('#sec');
    if (!sec) return;
    const n = Math.ceil(v.left / 1000);
    if (sec.textContent !== String(n)) sec.textContent = n;
    sec.classList.toggle('low', v.p === 'play' && n <= 10);
    const bar = h.$('#bar');
    if (bar) bar.style.transform = `scaleX(${v.left / ROUND})`;
    if (v.p === 'play' && n <= 5 && n > 0 && n !== h.beep) h.play('tick');
    h.beep = n;
  },

  tickPhone(v, h) {
    const sec = h.$('#sec');
    if (sec) sec.textContent = Math.ceil(v.left / 1000);
  },

  onStateChange(v, hadPrev, h) {
    h.setFlash(v.p === 'shown' && v.ok ? 'hit' : '');
    if (!hadPrev) return;
    if (v.p === 'shown') h.play(v.ok ? 'hit' : 'pass');
    else if (v.p === 'time') h.play('time');
    else if (v.p === 'count') h.play('tick');
  },

  onAction(act, el, h) {
    if (act === 'start') {
      const cat = el.dataset.cat;
      const t = h.ctx.now() + COUNT;
      const words = deck.draw(cat).map(({ item, cat: c }) => ({ w: item, c }));
      h.ctx.set('s', { g: 'gulo', id: uid(), cat, words, marks: '', showAt: t, endAt: t + ROUND });
    } else if (act === 'mark') {
      const v = this.view(h.ctx.data?.s, h.ctx.now());
      if (v.p !== 'play') return;
      deck.markSeen(v.s.words[v.i].w);
      const t = h.ctx.now();
      const m = el.dataset.val;
      h.ctx.tx('s', (s) => {
        if (!s || s.id !== v.s.id || (s.marks || '').length !== v.i) return;
        return { ...s, marks: (s.marks || '') + m, showAt: t + SHOW, endAt: s.endAt + SHOW };
      });
    } else if (act === 'end') {
      const v = this.view(h.ctx.data?.s, h.ctx.now());
      if (!v.s) return;
      if (v.p === 'play') deck.markSeen(v.s.words[v.i].w);
      const t = h.ctx.now();
      h.ctx.update('s', { showAt: Math.min(v.s.showAt, t - LAST), endAt: t - LAST });
    } else if (act === 'lobby') {
      h.ctx.remove('s');
    }
  },
};

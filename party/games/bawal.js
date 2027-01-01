import { BAWAL_CARDS, BAWAL_MIX } from '../data/bawal-cards.js';
import { esc, makeDeck, uid } from '../core.js';

const ROUND = 60000, COUNT = 3000, SHOW = 1000, LAST = 2400, STALE = 30 * 60000;
const deck = makeDeck(BAWAL_CARDS, BAWAL_MIX, 'partyBawalUsed', 50, (c) => c.w);

let tvMode = 'tvcard'; // 'tvcard' (clue-giver & opponents see TV) | 'phoneonly' (TV hides word)

function tally(marks = '') {
  let got = 0, bad = 0, pass = 0;
  for (const ch of marks) {
    if (ch === '1') got++;
    else if (ch === 'x') bad++;
    else pass++;
  }
  return { got, bad, pass, net: Math.max(0, got - bad) };
}

export default {
  id: 'bawal',
  name: 'Bawal Sabihin',
  desc: 'Describe the word without saying any of the 5 forbidden words',
  palette: {
    paper: '#FF8257',
    ink: '#190B07',
    shape: '#F06D40',
    accent: '#190B07',
    hitBg: '#190B07',
    hitInk: '#FF8257',
    badBg: '#A81C14',
    badInk: '#FFF8EE',
  },

  view(s, now) {
    if (!s || s.g !== 'bawal' || now - s.endAt > STALE) return { p: 'lobby', tvMode };
    const marks = s.marks || '';
    const i = marks.length;
    const left = Math.max(0, s.endAt - Math.max(now, s.showAt));
    const stats = tally(marks);
    const v = { s, i, left, ...stats };
    if (now < s.showAt && !i) return { ...v, p: 'count', n: Math.ceil((s.showAt - now) / 1000) };
    if (now < s.showAt) return { ...v, p: 'shown', i: i - 1, res: marks[i - 1] };
    if (i < s.cards.length && now < s.endAt) return { ...v, p: 'play' };
    if (i < s.cards.length && now < s.endAt + LAST) return { ...v, p: 'time' };
    return { ...v, p: 'result' };
  },

  key(v, mate, isPhone) {
    return [v.p, v.tvMode, v.s?.id, v.i, v.n, v.s?.banked, mate, isPhone].join();
  },

  drawTv(v, h) {
    if (v.p === 'lobby') {
      h.mount('bawal-lobby-' + h.mate, h.tvLobbyHtml('Bawal Sabihin', 'Guessers face away; clue-giver and opponents watch the screen'));
      return;
    }
    if (v.p === 'result') {
      const m = v.s.marks || '';
      const gotList = v.s.cards.filter((_, idx) => m[idx] === '1');
      const badList = v.s.cards.filter((_, idx) => m[idx] === 'x');
      h.mount('bawal-res-' + v.s.id, `
        <div class="result">
          <div class="rise">
            <p class="big num">${v.net}</p>
            <p class="sub">${v.got} got · ${v.bad} bawal · ${v.pass} pass</p>
          </div>
          <div class="lists rise" style="animation-delay:.12s">
            ${gotList.length ? `<div class="list-col"><b>got it</b>${gotList.slice(0, 10).map((c) => `<p>${esc(c.w.toLowerCase())}</p>`).join('')}</div>` : ''}
            ${badList.length ? `<div class="list-col"><b>bawal!</b>${badList.slice(0, 10).map((c) => `<p>${esc(c.w.toLowerCase())}</p>`).join('')}</div>` : ''}
          </div>
        </div>
        ${h.tvTeamStrip()}`);
      return;
    }
    if (v.p === 'count') {
      h.mount('bawal-count', `
        <header class="tv-head"><span>${esc(v.s.cat)}</span><b id="sec" class="num"></b><span class="num">${v.net} pts</span></header>
        <div class="center-stage"><p class="giant num">${v.n}</p></div>
        <i id="bar"></i>`);
      return;
    }
    const card = v.s.cards[v.i];
    if (v.p === 'shown' || v.p === 'time') {
      const banner = v.p === 'time' ? "TIME'S UP" : v.res === '1' ? 'GOT IT! +1' : v.res === 'x' ? 'BAWAL! -1' : 'PASSED';
      h.mount('bawal-flash-' + v.p + '-' + v.i, `
        <header class="tv-head"><span>${esc(card.c)}</span><b id="sec" class="num"></b><span class="num">${v.net} pts</span></header>
        <div class="center-stage">
          <p class="giant">${banner}</p>
          <p class="sub">${esc(card.w)}</p>
        </div>
        <i id="bar"></i>`);
      return;
    }
    if (v.s.tvMode === 'phoneonly') {
      h.mount('bawal-tv-hidden', `
        <header class="tv-head"><span id="cat"></span><b id="sec" class="num"></b><span id="score" class="num"></span></header>
        <div class="center-stage">
          <p class="giant num" id="big-sec"></p>
          <p class="sub">Clue-giver is reading from the phone</p>
        </div>
        <i id="bar"></i>`);
      h.$('#cat').textContent = card.c;
      h.$('#score').textContent = `${v.net} pts`;
      return;
    }
    h.mount('bawal-tv-card-' + v.i, `
      <header class="tv-head"><span>${esc(card.c)}</span><b id="sec" class="num"></b><span class="num">${v.net} pts</span></header>
      <div class="bawal-board">
        <div class="bawal-target">
          <p class="bawal-word ${card.w.length <= 9 ? 'short' : ''}">${esc(card.w)}</p>
        </div>
        <div class="bawal-no">
          <b>Do not say</b>
          <ul>${card.no.map((w) => `<li>${esc(w)}</li>`).join('')}</ul>
        </div>
      </div>
      <i id="bar"></i>`);
  },

  drawPhone(v, h) {
    if (v.p === 'lobby') {
      h.mount('bawal-plobby-' + tvMode, `
        ${h.phoneTopBar('Bawal Sabihin')}
        <div class="seg">
          <button class="${tvMode === 'tvcard' ? 'solid' : 'soft'}" data-act="mode" data-val="tvcard">Show card on TV</button>
          <button class="${tvMode === 'phoneonly' ? 'solid' : 'soft'}" data-act="mode" data-val="phoneonly">Phone only</button>
        </div>
        <nav class="cats">${Object.keys(BAWAL_CARDS).map((c) => `<button data-act="start" data-cat="${esc(c)}">${esc(c)}</button>`).join('')}</nav>
        <button class="solid" data-act="start" data-cat="${esc(BAWAL_MIX)}">${esc(BAWAL_MIX)}</button>`);
      return;
    }
    if (v.p === 'result') {
      h.mount('bawal-pres-' + v.s.id + '-' + (v.s.banked || ''), `
        <div class="p-result rise">
          <p class="big num">${v.net}</p>
          <p class="sub">${v.got} got · ${v.bad} bawal · ${v.pass} pass</p>
          ${h.phoneAwardRow(v.net, v.s.banked)}
        </div>
        <div class="stack">
          <button class="solid" data-act="start" data-cat="${esc(v.s.cat)}">Play again</button>
          <button class="soft" data-act="lobby">Categories</button>
        </div>`);
      return;
    }
    const card = v.s.cards[v.i];
    h.mount('bawal-pround-' + v.i + '-' + v.p, `
      <header class="p-head"><span class="num">${v.net} pts</span><b id="sec" class="num"></b></header>
      <div class="p-bawal">
        ${v.p === 'count'
          ? `<p class="big num">${v.n}</p>`
          : `<p class="p-target">${esc(card.w)}</p><div class="p-forbidden">${card.no.map((w) => `<span>${esc(w)}</span>`).join('')}</div>`}
      </div>
      <div class="pad3 ${v.p !== 'play' ? 'hidden-pad' : ''}">
        <button class="soft" data-act="mark" data-val="0">Pass</button>
        <button class="btn-bad" data-act="mark" data-val="x">Bawal -1</button>
        <button class="solid" data-act="mark" data-val="1">Got it</button>
      </div>
      <button class="link end" data-act="end">end round</button>`);
  },

  tickTv(v, h) {
    const sec = h.$('#sec');
    if (!sec) return;
    const n = Math.ceil(v.left / 1000);
    sec.textContent = n;
    sec.classList.toggle('low', v.p === 'play' && n <= 10);
    const bigSec = h.$('#big-sec');
    if (bigSec) bigSec.textContent = n;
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
    if (v.p === 'shown' && v.res === '1') h.setFlash('hit');
    else if (v.p === 'shown' && v.res === 'x') h.setFlash('bad');
    else h.setFlash('');
    if (!hadPrev) return;
    if (v.p === 'shown') h.play(v.res === '1' ? 'hit' : v.res === 'x' ? 'buzz' : 'pass');
    else if (v.p === 'time') h.play('time');
    else if (v.p === 'count') h.play('tick');
  },

  onAction(act, el, h) {
    if (act === 'mode') {
      tvMode = el.dataset.val;
      h.redraw();
    } else if (act === 'start') {
      const cat = el.dataset.cat;
      const t = h.ctx.now() + COUNT;
      const cards = deck.draw(cat).map(({ item, cat: c }) => ({ w: item.w, no: item.no, c }));
      h.ctx.set('s', { g: 'bawal', id: uid(), cat, tvMode, cards, marks: '', showAt: t, endAt: t + ROUND });
    } else if (act === 'mark') {
      const v = this.view(h.ctx.data?.s, h.ctx.now());
      if (v.p !== 'play') return;
      deck.markSeen(v.s.cards[v.i]);
      const t = h.ctx.now();
      const m = el.dataset.val;
      h.ctx.tx('s', (s) => {
        if (!s || s.id !== v.s.id || (s.marks || '').length !== v.i) return;
        return { ...s, marks: (s.marks || '') + m, showAt: t + SHOW, endAt: s.endAt + SHOW };
      });
    } else if (act === 'end') {
      const v = this.view(h.ctx.data?.s, h.ctx.now());
      if (!v.s) return;
      if (v.p === 'play') deck.markSeen(v.s.cards[v.i]);
      const t = h.ctx.now();
      h.ctx.update('s', { showAt: Math.min(v.s.showAt, t - LAST), endAt: t - LAST });
    } else if (act === 'lobby') {
      h.ctx.remove('s');
    }
  },
};

import { TOP5_BOARDS, TOP5_MIX } from '../data/top5-boards.js';
import { esc, makeDeck, uid } from '../core.js';

const STRIKE_MS = 1100, STALE = 30 * 60000;
const deck = makeDeck(TOP5_BOARDS, TOP5_MIX, 'partyTop5Used', 50, (b) => b.q);

function sumBank(answers, openMask = '') {
  let total = 0;
  answers.forEach((row, idx) => {
    if (openMask[idx] === '1') total += row[1];
  });
  return total;
}

export default {
  id: 'top5',
  name: 'Top 5 Survey',
  desc: 'Family Feud style board with flipped tiles and 3 strikes',
  palette: {
    paper: '#0F1D40',
    ink: '#F8F5EC',
    shape: '#1B2F63',
    accent: '#FFD13B',
    hitBg: '#0F1D40',
    hitInk: '#F8F5EC',
    badBg: '#B81D18',
    badInk: '#FFF8EE',
  },

  view(s, now) {
    if (!s || s.g !== 'top5' || now - (s.at || 0) > STALE) return { p: 'lobby' };
    const i = s.i || 0;
    const board = s.boards[i];
    if (!board) return { p: 'done', s };
    const open = s.open || '00000';
    const peek = s.peek || '00000';
    const strikes = s.strikes || 0;
    const strikeFlash = !!(s.strikeAt && now - s.strikeAt < STRIKE_MS);
    const bank = sumBank(board.a, open);
    return { p: 'board', s, i, board, open, peek, strikes, strikeFlash, bank, awarded: s.awarded || '' };
  },

  key(v, mate, isPhone) {
    return [v.p, v.s?.id, v.i, v.open, v.peek, v.strikes, v.strikeFlash, v.awarded, mate, isPhone].join();
  },

  drawTv(v, h) {
    if (v.p === 'lobby') {
      h.mount('top5-lobby-' + h.mate, h.tvLobbyHtml('Top 5 Survey', 'Pick a survey pack on your phone'));
      return;
    }
    if (v.p === 'done') {
      const t = h.teams();
      h.mount('top5-done-' + v.s.id, `
        <div class="result">
          <div class="rise">
            <p class="big num">${t.a} – ${t.b}</p>
            <p class="sub">${esc(t.na)} vs ${esc(t.nb)}</p>
          </div>
          <div class="lists single rise" style="animation-delay:.12s">
            <div class="list-col"><b>All boards finished</b><p>Pick another pack on your phone</p></div>
          </div>
        </div>`);
      return;
    }
    const t = h.teams();
    const tiles = v.board.a.map((row, idx) => {
      const isOpen = v.open[idx] === '1';
      const isPeek = !isOpen && v.peek[idx] === '1';
      if (isOpen) {
        return `<div class="f-tile open"><span class="f-rank num">${idx + 1}</span><span class="f-ans">${esc(row[0])}</span><b class="f-pts num">${row[1]}</b></div>`;
      }
      if (isPeek) {
        return `<div class="f-tile peek"><span class="f-rank num">${idx + 1}</span><span class="f-ans">${esc(row[0])}</span><b class="f-pts num">${row[1]}</b></div>`;
      }
      return `<div class="f-tile closed"><span class="f-num num">${idx + 1}</span></div>`;
    }).join('');
    const xs = [1, 2, 3].map((n) => `<span class="x-slot ${v.strikes >= n ? 'on' : ''}">X</span>`).join('');
    h.mount('top5-board-' + v.i + '-' + v.open + '-' + v.peek + '-' + v.strikes + '-' + v.strikeFlash + '-' + t.a + '-' + t.b, `
      <header class="feud-head">
        <div class="feud-team"><span>${esc(t.na)}</span><b class="num">${t.a}</b></div>
        <div class="feud-bank"><b class="num">${v.bank}</b></div>
        <div class="feud-team right"><span>${esc(t.nb)}</span><b class="num">${t.b}</b></div>
      </header>
      <p class="feud-q">${esc(v.board.q)}</p>
      <div class="feud-grid">${tiles}</div>
      <div class="feud-strikes">${xs}</div>
      ${v.strikeFlash ? `<div class="strike-slam"><p>${'X'.repeat(Math.max(1, v.strikes))}</p></div>` : ''}`);
  },

  drawPhone(v, h) {
    if (v.p === 'lobby') {
      h.mount('top5-plobby', `
        ${h.phoneTopBar('Top 5 Survey')}
        <nav class="cats">${Object.keys(TOP5_BOARDS).map((c) => `<button data-act="start" data-cat="${esc(c)}">${esc(c)}</button>`).join('')}</nav>
        <button class="solid" data-act="start" data-cat="${esc(TOP5_MIX)}">${esc(TOP5_MIX)}</button>`);
      return;
    }
    if (v.p === 'done') {
      h.mount('top5-pdone', `
        <div class="p-result rise">
          <p class="big">Done</p>
          <p class="sub">All boards in ${esc(v.s.cat)} played</p>
        </div>
        <div class="stack">
          <button class="solid" data-act="start" data-cat="${esc(v.s.cat)}">Play again</button>
          <button class="soft" data-act="lobby">Categories</button>
        </div>`);
      return;
    }
    const t = h.teams();
    const btns = v.board.a.map((row, idx) => {
      const isOpen = v.open[idx] === '1';
      return `<button class="p-ans ${isOpen ? 'is-open' : 'soft'}" data-act="flip" data-idx="${idx}">
        <span class="num">${idx + 1}. ${esc(row[0])}</span>
        <b class="num">${row[1]}</b>
      </button>`;
    }).join('');
    h.mount('top5-pboard-' + v.i + '-' + v.open + '-' + v.peek + '-' + v.strikes + '-' + v.awarded + '-' + t.a + '-' + t.b, `
      <header class="p-head">
        <span>${esc(v.board.c)} · #${v.i + 1}</span>
        <b class="num">Bank ${v.bank}</b>
      </header>
      <p class="p-feud-q">${esc(v.board.q)}</p>
      <div class="p-answers">${btns}</div>
      <div class="pad-rev">
        <button class="btn-bad" data-act="strike">Strike X (${v.strikes}/3)</button>
        <button class="soft" data-act="clearx">Clear X</button>
      </div>
      ${v.awarded
        ? `<p id="cap">Awarded +${v.bank} to ${esc(v.awarded === 'a' ? t.na : t.nb)}</p>`
        : v.bank > 0
          ? `<div class="pad-eq">
               <button class="solid" data-act="award" data-team="a">+${v.bank} ${esc(t.na)}</button>
               <button class="solid" data-act="award" data-team="b">+${v.bank} ${esc(t.nb)}</button>
             </div>`
          : ''}
      <div class="row-actions">
        <button class="link" data-act="reveal">Reveal all</button>
        <button class="link" data-act="next">Next board</button>
        <button class="link" data-act="lobby">Categories</button>
      </div>`);
  },

  tickTv() {},
  tickPhone() {},

  onStateChange(v, hadPrev, h) {
    h.setFlash('');
    if (!hadPrev || v.p !== 'board') return;
    if (v.strikeFlash && h.lastStrikeAt !== v.s.strikeAt) {
      h.lastStrikeAt = v.s.strikeAt;
      h.play('buzz');
    } else if (v.open !== h.lastOpen) {
      const prevCount = (h.lastOpen || '').split('1').length - 1;
      const nextCount = v.open.split('1').length - 1;
      if (nextCount > prevCount) h.play('flip');
      h.lastOpen = v.open;
    } else if (v.awarded && v.awarded !== h.lastAwarded) {
      h.lastAwarded = v.awarded;
      h.play('hit');
    }
  },

  onAction(act, el, h) {
    const cur = h.ctx.data?.s;
    const t = h.ctx.now();
    if (act === 'start') {
      const cat = el.dataset.cat;
      const boards = deck.draw(cat).map(({ item, cat: c }) => ({ q: item.q, a: item.a, c }));
      h.ctx.set('s', { g: 'top5', id: uid(), cat, boards, i: 0, open: '00000', peek: '00000', strikes: 0, strikeAt: 0, awarded: '', at: t });
    } else if (act === 'flip' && cur) {
      const idx = Number(el.dataset.idx);
      const arr = [...(cur.open || '00000')];
      arr[idx] = arr[idx] === '1' ? '0' : '1';
      h.ctx.update('s', { open: arr.join(''), at: t });
    } else if (act === 'strike' && cur) {
      const next = Math.min(3, (cur.strikes || 0) + 1);
      h.ctx.update('s', { strikes: next, strikeAt: t, at: t });
    } else if (act === 'clearx' && cur) {
      h.ctx.update('s', { strikes: 0, strikeAt: 0, at: t });
    } else if (act === 'award' && cur && !cur.awarded) {
      const board = cur.boards?.[cur.i];
      if (!board) return;
      const pts = sumBank(board.a, cur.open);
      if (!pts) return;
      const team = el.dataset.team;
      h.addTeamScore(team, pts);
      h.ctx.update('s', { awarded: team, at: t });
    } else if (act === 'reveal' && cur) {
      h.ctx.update('s', { peek: '11111', at: t });
    } else if (act === 'next' && cur) {
      const board = cur.boards?.[cur.i];
      if (board) deck.markSeen(board);
      h.ctx.update('s', { i: (cur.i || 0) + 1, open: '00000', peek: '00000', strikes: 0, strikeAt: 0, awarded: '', at: t });
    } else if (act === 'lobby') {
      h.ctx.remove('s');
    }
  },
};

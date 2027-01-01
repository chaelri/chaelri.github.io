import { LIMA_PROMPTS, LIMA_MIX } from '../data/lima-prompts.js';
import { esc, makeDeck, uid } from '../core.js';

const FIVE = 5000, FLASH = 900, STALE = 30 * 60000;
const deck = makeDeck(LIMA_PROMPTS, LIMA_MIX, 'partyLimaUsed', 60);

export default {
  id: 'lima',
  name: '5-Second Rule',
  desc: 'Name 3 things before the 5-second clock runs out',
  palette: {
    paper: '#4CE09B',
    ink: '#072317',
    shape: '#33CC85',
    accent: '#072317',
    hitBg: '#072317',
    hitInk: '#4CE09B',
    badBg: '#072317',
    badInk: '#4CE09B',
  },

  view(s, now) {
    if (!s || s.g !== 'lima' || now - (s.at || 0) > STALE) return { p: 'lobby' };
    const i = s.i || 0;
    const prompt = s.prompts[i];
    if (!prompt) return { p: 'result', s, got: s.got || 0, total: s.prompts.length };
    if (s.flashUntil && now < s.flashUntil) {
      return { p: 'flash', s, i, prompt, ok: !!s.flashOk, got: s.got || 0, potato: s.potato || 0 };
    }
    if (s.endAt) {
      const left = Math.max(0, s.endAt - now);
      return { p: left > 0 ? 'run' : 'out', s, i, prompt, left, got: s.got || 0, potato: s.potato || 0 };
    }
    return { p: 'ready', s, i, prompt, left: FIVE, got: s.got || 0, potato: s.potato || 0 };
  },

  key(v, mate, isPhone) {
    return [v.p, v.s?.id, v.i, v.potato, v.got, v.s?.banked, mate, isPhone].join();
  },

  drawTv(v, h) {
    if (v.p === 'lobby') {
      h.mount('lima-lobby-' + h.mate, h.tvLobbyHtml('5-Second Rule', 'Read the prompt aloud, then start the 5-second clock'));
      return;
    }
    if (v.p === 'result') {
      h.mount('lima-res-' + v.s.id, `
        <div class="result">
          <div class="rise">
            <p class="big num">${v.got}</p>
            <p class="sub">cleared in<br>${esc(v.s.cat)}</p>
          </div>
          <div class="lists single rise" style="animation-delay:.12s">
            <div class="list-col"><b>Prompts played</b><p class="num">${v.total}</p></div>
          </div>
        </div>
        ${h.tvTeamStrip()}`);
      return;
    }
    if (v.p === 'flash') {
      h.mount('lima-flash-' + v.i + '-' + v.ok, `
        <header class="tv-head"><span>${esc(v.prompt.c)}</span><b></b><span class="num">${v.got} cleared</span></header>
        <div class="center-stage rise">
          <p class="giant">${v.ok ? 'GOT 3!' : 'NEXT!'}</p>
        </div>
        ${h.tvTeamStrip()}`);
      return;
    }
    h.mount('lima-card-' + v.i + '-' + v.potato, `
      <header class="tv-head">
        <span>${esc(v.prompt.c)}</span>
        <span class="num">${v.potato ? `Hot potato #${v.potato + 1}` : `#${v.i + 1}`}</span>
        <span class="num">${v.got} cleared</span>
      </header>
      <div class="lima-stage">
        <p class="lima-prompt">${esc(v.prompt.t)}</p>
        <p id="lima-sec" class="lima-clock num"></p>
      </div>
      <i id="bar"></i>`);
    const secEl = h.$('#lima-sec');
    if (secEl) {
      secEl.textContent = v.p === 'out' ? "TIME'S UP" : v.p === 'ready' ? '5.0' : (v.left / 1000).toFixed(1);
      secEl.classList.toggle('low', v.p === 'run' && Math.ceil(v.left / 1000) <= 2);
    }
  },

  drawPhone(v, h) {
    if (v.p === 'lobby') {
      h.mount('lima-plobby', `
        ${h.phoneTopBar('5-Second Rule')}
        <nav class="cats">${Object.keys(LIMA_PROMPTS).map((c) => `<button data-act="start" data-cat="${esc(c)}">${esc(c)}</button>`).join('')}</nav>
        <button class="solid" data-act="start" data-cat="${esc(LIMA_MIX)}">${esc(LIMA_MIX)}</button>`);
      return;
    }
    if (v.p === 'result') {
      h.mount('lima-pres-' + v.s.id + '-' + (v.s.banked || ''), `
        <div class="p-result rise">
          <p class="big num">${v.got}</p>
          <p class="sub">cleared in<br>${esc(v.s.cat)}</p>
          ${h.phoneAwardRow(v.got, v.s.banked)}
        </div>
        <div class="stack">
          <button class="solid" data-act="start" data-cat="${esc(v.s.cat)}">Play again</button>
          <button class="soft" data-act="lobby">Categories</button>
        </div>`);
      return;
    }
    const isReady = v.p === 'ready';
    const isRun = v.p === 'run';
    h.mount('lima-pcard-' + v.i + '-' + v.p + '-' + v.potato, `
      <header class="p-head">
        <span class="num">${v.got} cleared</span>
        <b id="sec" class="num">${v.p === 'out' ? '0.0' : isReady ? '5.0' : (v.left / 1000).toFixed(1)}</b>
      </header>
      <div class="p-lima">
        <p class="p-meta">${esc(v.prompt.c)}${v.potato ? ` · Hot potato #${v.potato + 1}` : ''}</p>
        <p class="p-prompt">${esc(v.prompt.t)}</p>
      </div>
      ${isReady
        ? `<div class="stack">
             <button class="solid big-go" data-act="go">Start 5s</button>
             <button class="soft" data-act="skip">Skip prompt</button>
           </div>`
        : `<div class="pad">
             <button class="soft" data-act="potato">Hot potato</button>
             <button class="solid" data-act="got">Got 3!</button>
           </div>
           <div class="row-actions">
             ${h.teamsOn() ? `<button class="link" data-act="got-a">+1 ${esc(h.teamName('a'))}</button><button class="link" data-act="got-b">+1 ${esc(h.teamName('b'))}</button>` : ''}
             <button class="link" data-act="skip">${isRun ? 'Skip' : 'Failed · Next'}</button>
           </div>`}
      <button class="link end" data-act="lobby">categories</button>`);
  },

  tickTv(v, h) {
    const sec = h.$('#lima-sec');
    const bar = h.$('#bar');
    if (v.p === 'run') {
      const n = Math.ceil(v.left / 1000);
      if (sec) {
        sec.textContent = (v.left / 1000).toFixed(1);
        sec.classList.toggle('low', n <= 2);
      }
      if (bar) bar.style.transform = `scaleX(${v.left / FIVE})`;
      if (n > 0 && n !== h.beep) h.play('tick');
      h.beep = n;
    } else if (v.p === 'ready') {
      if (bar) bar.style.transform = 'scaleX(1)';
      h.beep = 0;
    } else if (v.p === 'out') {
      if (bar) bar.style.transform = 'scaleX(0)';
    }
  },

  tickPhone(v, h) {
    const sec = h.$('#sec');
    if (sec && v.p === 'run') sec.textContent = (v.left / 1000).toFixed(1);
  },

  onStateChange(v, hadPrev, h) {
    if (v.p === 'out' || (v.p === 'flash' && v.ok)) h.setFlash('hit');
    else h.setFlash('');
    if (!hadPrev) return;
    if (v.p === 'run') h.play('cue');
    else if (v.p === 'out') h.play('time');
    else if (v.p === 'flash') h.play(v.ok ? 'hit' : 'pass');
  },

  onAction(act, el, h) {
    const cur = h.ctx.data?.s;
    const t = h.ctx.now();
    if (act === 'start') {
      const cat = el.dataset.cat;
      const prompts = deck.draw(cat).map(({ item, cat: c }) => ({ t: item, c }));
      h.ctx.set('s', { g: 'lima', id: uid(), cat, prompts, i: 0, got: 0, potato: 0, endAt: 0, at: t });
    } else if (act === 'go' && cur) {
      h.ctx.update('s', { endAt: t + FIVE, at: t });
    } else if ((act === 'got' || act === 'got-a' || act === 'got-b') && cur) {
      const item = cur.prompts?.[cur.i];
      if (item) deck.markSeen(item.t);
      if (act === 'got-a') h.addTeamScore('a', 1);
      if (act === 'got-b') h.addTeamScore('b', 1);
      h.ctx.update('s', { i: (cur.i || 0) + 1, got: (cur.got || 0) + 1, potato: 0, endAt: 0, flashOk: true, flashUntil: t + FLASH, at: t });
    } else if (act === 'potato' && cur) {
      h.ctx.update('s', { potato: (cur.potato || 0) + 1, endAt: 0, at: t });
    } else if (act === 'skip' && cur) {
      const item = cur.prompts?.[cur.i];
      if (item) deck.markSeen(item.t);
      h.ctx.update('s', { i: (cur.i || 0) + 1, potato: 0, endAt: 0, flashOk: false, flashUntil: t + 500, at: t });
    } else if (act === 'lobby') {
      h.ctx.remove('s');
    }
  },
};

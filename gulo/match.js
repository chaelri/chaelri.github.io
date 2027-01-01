/* Strict answer & "pass" speech matcher for gulo.
 * Zero DOM deps so it can run both in browser and in Node tests.
 * Design priority: never check a wrong guess ("if mali hindi maccheck"),
 * while accepting natural Whisper formatting and Pinoy/English spelling quirks.
 */

const NUM_WORDS = {
  '0': 'zero', '1': 'one', '2': 'two', '3': 'three', '4': 'four',
  '5': 'five', '6': 'six', '7': 'seven', '8': 'eight', '9': 'nine', '10': 'ten',
};

const WORD_ALIASES = {
  mister: 'mr',
  mt: 'mount',
  nalang: 'na lang',
  going: 'goin',
};

// Known Whisper transcription quirks for specific entries in words.js.
// Keys are normalized target answers; values are additional normalized forms to accept.
const TARGET_ALIASES = {
  'kwek kwek': ['quek quek', 'quack quack', 'quick quick', 'kwekwek'],
  'hunter x hunter': ['hunter hunter', 'hunter times hunter'],
  'voltes v': ['voltes five', 'voltes vee'],
  'gloc nine': ['glock nine'],
  'michael v': ['michael vee'],
  'andrew e': ['andrew ee'],
  'phnom penh': ['nom pen', 'pnom penh', 'phnom pen'],
  'zacchaeus': ['zacheus', 'zakaeus', 'zakeus'],
  'gethsemane': ['gethsemani', 'getsemane', 'getsemani'],
  'siquijor': ['sikihor', 'siquhor', 'sikijor'],
  'banaue': ['banawe'],
  'malacanang': ['malakanyang', 'malacanyang'],
  'pagsanjan falls': ['pagsanghan falls'],
  'taguig': ['tagig'],
  'legazpi': ['legaspi'],
  'carabao': ['kalabaw'],
  'ratatouille': ['ratatoui', 'ratatui'],
  'timothee chalamet': ['timothy chalamet'],
  'edinburgh': ['edinboro', 'edinburg'],
  'bini': ['beanie', 'binny'],
  'teks': ['tex'],
  'taho': ['tajo'],
  'balut': ['balot'],
  'pancit': ['pansit'],
  'kare kare': ['kari kari'],
  'caldereta': ['kaldereta'],
  'champorado': ['tsamporado'],
  'ensaymada': ['ensaimada'],
  'chicharon': ['chicharron', 'tsitsaron'],
  'polvoron': ['pulboron'],
  'puto bumbong': ['puto bombong'],
  'trumpo': ['trompo'],
  'jack en poy': ['jack and poy', 'jack n poy', 'jak en poy', 'jakenpoy'],
  'iskrambol': ['eskrambol', 'iscramble'],
  'mik mik': ['mic mic', 'mick mick'],
  'choc nut': ['choco nut', 'chock nut'],
  'ben and ben': ['ben n ben'],
  'orange and lemons': ['orange n lemons'],
  'tom and jerry': ['tom n jerry'],
  'phineas and ferb': ['fineas and ferb', 'phineas n ferb'],
  'donut': ['doughnut'],
  'omelette': ['omelet'],
  'yogurt': ['yoghurt'],
  'shawarma': ['shwarma'],
  'taekwondo': ['taekwando'],
  'kamikazee': ['kamikaze'],
  'ogie alcasid': ['oggi alcasid', 'oggie alcasid'],
  'doraemon': ['doraymon'],
  'pikachu': ['picachu'],
  'goin bulilit': ['going bulilit'],
  'its showtime': ['it is showtime'],
};

const SILENCE_HALLUCINATIONS = new Set([
  'thank you', 'thanks', 'thanks for watching', 'thank you for watching',
  'thank you so much', 'you', 'bye', 'bye bye', 'goodbye', 'see you',
  'subscribe', 'like and subscribe', 'thanks for listening',
  'thank you for listening', 'subtitles', 'amara org', 'mbc',
]);

const FILLER_WORDS = new Set([
  'the', 'of', 'and', 'ni', 'ng', 'sa', 'en', 'de', 'mo', 'on', 'in',
]);

const PASS_NEGATORS = new Set([
  'no', 'not', 'dont', 'do', 'never', 'wag', 'huwag', 'hwag',
  'cant', 'wont', 'didnt', 'to', 'will', 'would', 'can', 'a', 'the', 'my', 'his', 'her',
]);

export function cleanTranscript(raw) {
  if (!raw) return '';
  let s = String(raw)
    .replace(/\[[^\]]*\]|\([^)]*\)|\*[^*]*\*|♪[^♪]*♪/g, ' ')
    .replace(/\bwww\.\S+|\bhttps?:\/\/\S+/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const bare = s.toLowerCase().replace(/[^a-z0-9\s]/g, '').replace(/\s+/g, ' ').trim();
  if (!bare || SILENCE_HALLUCINATIONS.has(bare)) return '';
  return s;
}

export function normalize(str) {
  if (!str) return '';
  let s = String(str)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[&+]/g, ' and ')
    .replace(/['’`]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  if (!s) return '';
  const out = [];
  for (const tok of s.split(' ')) {
    const mapped = NUM_WORDS[tok] ?? WORD_ALIASES[tok] ?? tok;
    for (const part of mapped.split(' ')) out.push(part);
  }
  return out.join(' ');
}

// Conservative phonetic key used ONLY for >= 6-char words (never short words).
function phoneticKey(s) {
  return s
    .replace(/ph/g, 'f')
    .replace(/ck/g, 'k')
    .replace(/qu([ei])/g, 'k$1')
    .replace(/c([eiy])/g, 's$1')
    .replace(/c/g, 'k')
    .replace(/z/g, 's')
    .replace(/([a-z])\1+/g, '$1');
}

function initialGroup(s) {
  const c = s[0] || '';
  if (s.startsWith('ce') || s.startsWith('ci') || s.startsWith('cy')) return 's';
  if (c === 'c' || c === 'k' || c === 'q') return 'k';
  if (c === 'f' || s.startsWith('ph')) return 'f';
  if (c === 's' || c === 'z') return 's';
  if (c === 'j' || c === 'g') return 'j';
  return c;
}

// Standard Levenshtein distance (transposing two adjacent letters costs 2,
// which naturally rejects scrambled anagram wrong guesses).
export function levenshtein(a, b) {
  if (a === b) return 0;
  const m = a.length, n = b.length;
  if (!m) return n;
  if (!n) return m;
  let prev = new Array(n + 1);
  let curr = new Array(n + 1);
  for (let j = 0; j <= n; j++) prev[j] = j;
  for (let i = 1; i <= m; i++) {
    curr[0] = i;
    const ai = a.charCodeAt(i - 1);
    for (let j = 1; j <= n; j++) {
      const cost = ai === b.charCodeAt(j - 1) ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    [prev, curr] = [curr, prev];
  }
  return prev[n];
}

function tokenMatches(cand, target) {
  if (cand === target) return true;
  const len = target.length;
  if (len <= 4) return false; // Short words MUST be exact (no fuzzy false positives)
  if (Math.abs(cand.length - len) > (len >= 11 ? 2 : 1)) return false;
  // For 5+ char words, accept conservative phonetic spelling equivalents (ph/f, c/k/s, z/s, double letters like presso/preso)
  if (phoneticKey(cand) === phoneticKey(target)) return true;
  // Arbitrary edit distance only for longer words (>= 8 chars) to prevent collisions like Iceland/Ireland, Baker/Banker, Waiter/Writer
  if (len < 8) return false;
  if (initialGroup(cand) !== initialGroup(target)) return false;
  const pc = phoneticKey(cand), pt = phoneticKey(target);
  const dist = Math.min(levenshtein(cand, target), levenshtein(pc, pt));
  if (len <= 10) return dist <= 1;
  const maxEdits = len >= 14 ? 3 : 2;
  const sim = 1 - dist / Math.max(cand.length, len);
  return dist <= maxEdits && sim >= 0.85;
}

function phraseMatches(windowTokens, targetNorm) {
  const winStr = windowTokens.join(' ');
  if (winStr === targetNorm) return true;

  const targetTokens = targetNorm.split(' ');
  const winCollapsed = windowTokens.join('');
  const targetCollapsed = targetTokens.join('');
  if (winCollapsed === targetCollapsed) return true;

  // Single-word target
  if (targetTokens.length === 1) {
    // If Whisper split one word into multiple tokens (e.g. "pan de sal" -> "pandesal", "sini gang" -> "sinigang"),
    // allow exact or conservative phonetic match only (never arbitrary edit distance across a space like "electric fan" -> "electrician").
    if (windowTokens.length > 1) {
      return targetCollapsed.length >= 5 && phoneticKey(winCollapsed) === phoneticKey(targetCollapsed);
    }
    return tokenMatches(winCollapsed, targetCollapsed);
  }

  // Multi-word target: every non-filler word (including short identifiers like V, E, A, O) must match in order.
  const targetContent = targetTokens.filter(t => !FILLER_WORDS.has(t));
  const required = targetContent.length ? targetContent : targetTokens;

  // Check aligned 1-to-1 when token counts match
  if (windowTokens.length === targetTokens.length) {
    let allOk = true;
    for (let i = 0; i < targetTokens.length; i++) {
      const tt = targetTokens[i];
      if (FILLER_WORDS.has(tt)) continue;
      if (!tokenMatches(windowTokens[i], tt)) { allOk = false; break; }
    }
    if (allOk) {
      const sim = 1 - levenshtein(winCollapsed, targetCollapsed) / Math.max(winCollapsed.length, targetCollapsed.length);
      if (sim >= 0.84) return true;
    }
  }

  // Ordered subsequence match for content words (handles minor filler omission or split/joined compounds)
  if (required.length >= 2) {
    let ri = 0;
    for (let wi = 0; wi < windowTokens.length && ri < required.length; wi++) {
      if (tokenMatches(windowTokens[wi], required[ri])) {
        ri++;
      } else if (wi + 1 < windowTokens.length && phoneticKey(windowTokens[wi] + windowTokens[wi + 1]) === phoneticKey(required[ri])) {
        ri++;
        wi++;
      }
    }
    if (ri === required.length) {
      const sim = 1 - levenshtein(winCollapsed, targetCollapsed) / Math.max(winCollapsed.length, targetCollapsed.length);
      if (sim >= 0.80) return true;
    }
  }

  // Space-collapsed phonetic check for joined multi-word compounds (e.g. "halohalo", "karekare", "pandesal")
  if (windowTokens.length === 1 && targetCollapsed.length >= 6) {
    return phoneticKey(winCollapsed) === phoneticKey(targetCollapsed);
  }

  return false;
}

export function matchesAnswer(spokenNorm, targetWord) {
  if (!spokenNorm || !targetWord) return false;
  const targetNorm = normalize(targetWord);
  if (!targetNorm) return false;

  const candidates = [targetNorm, ...(TARGET_ALIASES[targetNorm] || [])];
  const tokens = spokenNorm.split(' ');

  for (const candTarget of candidates) {
    const tLen = candTarget.split(' ').length;
    const minW = 1;
    const maxW = Math.min(tokens.length, tLen + 2);
    for (let size = maxW; size >= minW; size--) {
      for (let start = 0; start + size <= tokens.length; start++) {
        const win = tokens.slice(start, start + size);
        if (phraseMatches(win, candTarget)) return true;
      }
    }
  }
  return false;
}

export function matchesPass(spokenNorm, targetWord, { allowSkip = false } = {}) {
  if (!spokenNorm) return false;
  const targetNorm = normalize(targetWord || '');
  const targetHasPas = targetNorm.includes('pas');

  const baseCmd = allowSkip ? '(?:pass|skip|next)' : 'pass';
  const suffix = '(?:\\s+(?:na|muna|po|please|pls|na\\s+lang)){0,2}';

  // 1. Exact standalone pass utterance: "pass", "pass na", "pass muna", "i pass", "pass po"
  const exactRe = new RegExp(`^(?:i\\s+)?${baseCmd}${suffix}$`);
  if (exactRe.test(spokenNorm)) return true;

  // 2. Short solo "pas" (common Whisper cutoff for "pass") ONLY if target doesn't contain "pas"
  if (!targetHasPas && spokenNorm === 'pas') return true;

  // 3. Trailing pass command in a short hesitation phrase: "hindi ko alam pass", "uh pass na"
  // Blocked if target contains "pas" (e.g. PASIG, PASSOVER, PASTILLAS, PASTOR) or negated ("dont pass", "wag pass").
  if (!targetHasPas) {
    const tokens = spokenNorm.split(' ');
    if (tokens.length <= 6) {
      const trailRe = new RegExp(`^(.*?)\\s+(?:i\\s+)?${baseCmd}${suffix}$`);
      const m = spokenNorm.match(trailRe);
      if (m) {
        const prefixTokens = m[1].split(' ');
        const lastBefore = prefixTokens[prefixTokens.length - 1];
        const hasNegator = prefixTokens.some(t => PASS_NEGATORS.has(t));
        if (!hasNegator && !PASS_NEGATORS.has(lastBefore)) return true;
      }
    }
  }
  return false;
}

export function judge(rawTranscript, targetWord, opts = {}) {
  const clean = cleanTranscript(rawTranscript);
  if (!clean) return { action: 'none', clean: '', reason: 'empty' };
  const norm = normalize(clean);
  if (!norm) return { action: 'none', clean: '', reason: 'empty' };

  // Always check correct answer BEFORE pass (prevents PASSOVER/PASIG/PASTILLAS/PASTOR collisions).
  if (matchesAnswer(norm, targetWord)) {
    return { action: 'hit', clean, reason: 'answer' };
  }
  if (matchesPass(norm, targetWord, opts)) {
    return { action: 'pass', clean, reason: 'pass' };
  }
  return { action: 'none', clean, reason: 'miss' };
}

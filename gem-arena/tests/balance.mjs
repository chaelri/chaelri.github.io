// Is every hero fair? Rivals only, full damage: free-for-alls plus every hero against every other one on one. A minute or three.
//   node tests/balance.mjs                                  everything
//   node tests/balance.mjs --hero veya,rook                 only the duels these are in (free-for-alls always have all heroes)
//   node tests/balance.mjs --js "BR_DMG.veya.venom=1.8"     try numbers without touching a file (globals: BR_DMG, BR_CDS, BR_HERO, BR_NEED, *_CFG)
//   node tests/balance.mjs --you                            also your own damage per second with each hero (tests/steps/dps.js)
//   --games 18 (free-for-alls)  --rounds 16 (per duel)      GA_ROOT=/folder/of/an/older/copy compares with that copy
// Rivals play the heroes, not people: good for "far too strong / far too weak", not for the last few percent.
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const HERE = dirname(fileURLToPath(import.meta.url)), arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1] };
const NAME = { sword: 'kael', bow: 'wren', support: 'sol' }, name = k => NAME[k] || k, id = n => Object.keys(NAME).find(k => NAME[k] === n) || n;
const KEYS = JSON.parse(readFileSync(join(HERE, '../js/royale-bots.js'), 'utf8').match(/const BR_KEYS=(\[.*?\])/)[1].replace(/'/g, '"'));
const only = arg('hero', '') ? arg('hero').split(',').map(id) : KEYS, js = arg('js', ''), games = +arg('games', 18), rounds = +arg('rounds', 16), t0 = Date.now(), bad = [];
for (const k of only) if (!KEYS.includes(k)) { console.log('no such hero:', k, '- pick from', KEYS.map(name).join(', ')); process.exit(1) }
/* a browser that failed to load a file, or a reading of 0.0, is run once more; twice wrong is reported */
const wrong = o => /ERRORS|FAILED|Error:|ZERO/.test(o), run = async (step, ...a) => { let o = await once(step, ...a); if (wrong(o)) { again++; o = await once(step, ...a) } if (wrong(o)) bad.push(step + ' ' + a.join(' ') + '\n' + o.slice(-500)); return o };
let again = 0; const once = (step, ...a) => new Promise(ok => { let o = ''; const p = spawn('node', [join(HERE, 'play.mjs'), join(HERE, 'steps', step), '--url', '?mute&dev', ...(js && step !== 'dps.js' ? ['--js', js] : []), ...a.map(String)], { stdio: ['ignore', 'pipe', 'pipe'] });
  p.stdout.on('data', d => o += d); p.stderr.on('data', d => o += d); p.on('close', () => ok(o)) });
const jsonOf = o => o.split('\n').filter(l => l.startsWith('{')).map(l => JSON.parse(l));
/* every pairing once, dealt out so each browser gets about the same number; at most 6 browsers at a time */
const pairs = []; KEYS.forEach((a, i) => KEYS.slice(i + 1).forEach(b => { if (only.includes(a) || only.includes(b)) pairs.push([a, b]) }));
const by = {}; for (const [a, b] of pairs) (by[a] ??= []).push(b); const jobs = [], res = { ffa: [], duel: [], dps: [] };
for (let i = 0; i < 3 && games; i++) jobs.push(async () => res.ffa.push(...jsonOf(await run('balance.js', '--n', Math.ceil(games / 3), '--duel', 1))));
for (const [a, list] of Object.entries(by)) for (let i = 0; i < list.length; i += 3) jobs.push(async () => res.duel.push(...jsonOf(await run('versus.js', '--cls', a, '--against', list.slice(i, i + 3).join(), '--n', rounds, '--json'))));
if (process.argv.includes('--you')) for (const k of only) jobs.push(async () => res.dps.push([k, await run('dps.js', '--cls', k)]));
await Promise.all(Array.from({ length: 6 }, async () => { while (jobs.length) await jobs.shift()() }));
const pad = (s, n) => String(s).padStart(n), pc = v => Math.round(v * 100) + '%';
if (res.ffa.length) { const S = {}; let n = 0; for (const r of res.ffa) { n += r.games; for (const [k, o] of Object.entries(r.raw)) if (o && typeof o === 'object') for (const [h, v] of Object.entries(o)) { S[k] ??= {}; S[k][h] = (S[k][h] || 0) + v } } const g = (k, h) => S[k]?.[h] || 0, kills = KEYS.reduce((a, h) => a + g('kills', h), 0) / KEYS.length;
  console.log(`\nfree for all: ${n} matches, two of each hero. fair = ${(n / KEYS.length).toFixed(1)} wins, ${Math.round(kills)} kills\n` + pad('', 8) + pad('wins', 7) + pad('kills', 7) + pad('damage/s', 10) + pad('lives', 8) + pad('ults', 6));
  for (const h of [...KEYS].sort((a, b) => g('kills', b) - g('kills', a))) console.log(name(h).padEnd(8) + pad(g('win', h), 7) + pad(g('kills', h), 7) + pad((g('dmg', h) / g('life', h)).toFixed(1), 10) + pad(Math.round(g('life', h) / n / 2) + 's', 8) + pad(g('ult', h), 6) + (g('kills', h) > kills * 1.7 ? '   strong' : g('kills', h) < kills * .4 ? '   weak' : '')) }
const W = {}; for (const { duel: [a, b], win } of res.duel) { (W[a] ??= {})[b] = win; (W[b] ??= {})[a] = 1 - win }
if (res.duel.length) { console.log(`\none on one: how often the hero on the left wins, ${rounds} rounds each\n` + pad('', 8) + KEYS.map(k => pad(name(k), 7)).join('') + pad('all', 8));
  for (const a of only) { const v = Object.values(W[a] || {}), m = v.reduce((x, y) => x + y, 0) / v.length; console.log(name(a).padEnd(8) + KEYS.map(b => pad(a === b ? '-' : W[a]?.[b] === undefined ? '' : pc(W[a][b]), 7)).join('') + pad(pc(m), 8) + (m > .7 ? '   strong' : m < .3 ? '   weak' : '')) } }
if (res.dps.length) { console.log('\nyour own damage on somebody standing still, next to the same rival\'s'); for (const k of only) for (const l of res.dps.find(d => d[0] === k)[1].split('\n').filter(l => l.includes('dmg/s'))) console.log('  ' + l.replace(k, name(k)).replace(/, full.*/, '')) }
if (bad.length) console.log('\nPROBLEMS\n' + bad.join('\n')); console.log(`\n${Math.round((Date.now() - t0) / 1000)} s${again ? ', ' + again + ' run(s) repeated' : ''}`); process.exit(bad.length ? 1 : 0);

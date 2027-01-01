/* Minimal standards-compliant QR Code (Versions 1-6, Byte mode, ECC Level L) returning a crisp inline SVG. */

const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
{
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255];
}

function gfMul(a, b) {
  return a && b ? GF_EXP[GF_LOG[a] + GF_LOG[b]] : 0;
}

function rsGen(deg) {
  let poly = [1];
  for (let i = 0; i < deg; i++) {
    const next = new Array(poly.length + 1).fill(0);
    const f = GF_EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], f);
    }
    poly = next;
  }
  return poly;
}

function rsEncode(data, ecLen) {
  const gen = rsGen(ecLen);
  const res = new Uint8Array(ecLen);
  for (let i = 0; i < data.length; i++) {
    const factor = data[i] ^ res[0];
    res.copyWithin(0, 1);
    res[ecLen - 1] = 0;
    if (factor) {
      for (let j = 0; j < ecLen; j++) res[j] ^= gfMul(gen[j + 1], factor);
    }
  }
  return res;
}

/* Version table for ECC Level L (single block for V1-V5, 2 blocks for V6) */
const VER = [
  null,
  { size: 21, cap: 17, total: 19, ec: 7, blocks: 1, align: [] },
  { size: 25, cap: 32, total: 34, ec: 10, blocks: 1, align: [6, 18] },
  { size: 29, cap: 53, total: 55, ec: 15, blocks: 1, align: [6, 22] },
  { size: 33, cap: 78, total: 80, ec: 20, blocks: 1, align: [6, 26] },
  { size: 37, cap: 106, total: 108, ec: 26, blocks: 1, align: [6, 30] },
  { size: 41, cap: 134, total: 136, ec: 18, blocks: 2, align: [6, 34] },
];

function encodeCodewords(bytes, spec) {
  const bits = [];
  const push = (val, len) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
  };
  push(0b0100, 4); // Byte mode
  push(bytes.length, 8);
  for (const b of bytes) push(b, 8);
  const maxBits = spec.total * 8;
  const term = Math.min(4, maxBits - bits.length);
  push(0, term);
  while (bits.length % 8) bits.push(0);
  const data = [];
  for (let i = 0; i < bits.length; i += 8) {
    let v = 0;
    for (let j = 0; j < 8; j++) v = (v << 1) | bits[i + j];
    data.push(v);
  }
  const pad = [0xec, 0x11];
  for (let i = 0; data.length < spec.total; i++) data.push(pad[i & 1]);

  if (spec.blocks === 1) {
    return [...data, ...rsEncode(data, spec.ec)];
  }
  const bSize = spec.total / spec.blocks;
  const dBlocks = [];
  const eBlocks = [];
  for (let b = 0; b < spec.blocks; b++) {
    const slice = data.slice(b * bSize, (b + 1) * bSize);
    dBlocks.push(slice);
    eBlocks.push(rsEncode(slice, spec.ec));
  }
  const out = [];
  for (let i = 0; i < bSize; i++) for (let b = 0; b < spec.blocks; b++) out.push(dBlocks[b][i]);
  for (let i = 0; i < spec.ec; i++) for (let b = 0; b < spec.blocks; b++) out.push(eBlocks[b][i]);
  return out;
}

function buildMatrix(spec, codewords) {
  const n = spec.size;
  const m = Array.from({ length: n }, () => new Int8Array(n).fill(-1));
  const fn = Array.from({ length: n }, () => new Uint8Array(n));
  const setFn = (r, c, v) => {
    if (r >= 0 && r < n && c >= 0 && c < n) {
      m[r][c] = v;
      fn[r][c] = 1;
    }
  };
  const finder = (r0, c0) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const inBox = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        const dark = inBox && (dr === 0 || dr === 6 || dc === 0 || dc === 6 || (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4));
        setFn(r0 + dr, c0 + dc, dark ? 1 : 0);
      }
    }
  };
  finder(0, 0);
  finder(0, n - 7);
  finder(n - 7, 0);

  for (let i = 8; i < n - 8; i++) {
    setFn(6, i, i % 2 === 0 ? 1 : 0);
    setFn(i, 6, i % 2 === 0 ? 1 : 0);
  }
  if (spec.align.length) {
    const pos = spec.align;
    for (const r0 of pos) {
      for (const c0 of pos) {
        if (fn[r0][c0]) continue;
        for (let dr = -2; dr <= 2; dr++) {
          for (let dc = -2; dc <= 2; dc++) {
            const dark = Math.max(Math.abs(dr), Math.abs(dc)) !== 1;
            setFn(r0 + dr, c0 + dc, dark ? 1 : 0);
          }
        }
      }
    }
  }

  // Reserve format info + dark module
  for (let i = 0; i <= 8; i++) {
    if (!fn[8][i]) setFn(8, i, 0);
    if (!fn[i][8]) setFn(i, 8, 0);
  }
  for (let i = n - 8; i < n; i++) {
    if (!fn[8][i]) setFn(8, i, 0);
    if (!fn[i][8]) setFn(i, 8, 0);
  }
  setFn(n - 8, 8, 1);

  // Place data bits in upward/downward 2-col zigzags
  let bitIdx = 0;
  const totalBits = codewords.length * 8;
  for (let right = n - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    const upward = ((right + 1) & 2) === 0;
    for (let step = 0; step < n; step++) {
      const r = upward ? n - 1 - step : step;
      for (let dx = 0; dx < 2; dx++) {
        const c = right - dx;
        if (fn[r][c]) continue;
        const bit = bitIdx < totalBits ? (codewords[bitIdx >> 3] >> (7 - (bitIdx & 7))) & 1 : 0;
        m[r][c] = bit;
        bitIdx++;
      }
    }
  }

  const masks = [
    (r, c) => (r + c) % 2 === 0,
    (r) => r % 2 === 0,
    (r, c) => c % 3 === 0,
    (r, c) => (r + c) % 3 === 0,
    (r, c) => ((r >> 1) + Math.floor(c / 3)) % 2 === 0,
    (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
    (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0,
    (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0,
  ];

  const writeFormat = (grid, maskId) => {
    const data5 = (0b01 << 3) | maskId; // ECC L = 01
    let rem = data5 << 10;
    for (let i = 14; i >= 10; i--) {
      if ((rem >> i) & 1) rem ^= 0b10100110111 << (i - 10);
    }
    const fmt = ((data5 << 10) | rem) ^ 0b101010000010010;
    const bit = (i) => (fmt >> i) & 1;
    for (let i = 0; i <= 5; i++) grid[8][i] = bit(14 - i);
    grid[8][7] = bit(8);
    grid[8][8] = bit(7);
    grid[7][8] = bit(6);
    for (let i = 0; i <= 5; i++) grid[5 - i][8] = bit(5 - i);
    for (let i = 0; i <= 6; i++) grid[n - 1 - i][8] = bit(14 - i);
    for (let i = 0; i <= 7; i++) grid[8][n - 8 + i] = bit(7 - i);
  };

  const penalty = (grid) => {
    let score = 0;
    for (let r = 0; r < n; r++) {
      let runR = 1, runC = 1;
      for (let i = 1; i < n; i++) {
        if (grid[r][i] === grid[r][i - 1]) runR++;
        else { if (runR >= 5) score += runR - 2; runR = 1; }
        if (grid[i][r] === grid[i - 1][r]) runC++;
        else { if (runC >= 5) score += runC - 2; runC = 1; }
      }
      if (runR >= 5) score += runR - 2;
      if (runC >= 5) score += runC - 2;
    }
    for (let r = 0; r < n - 1; r++) {
      for (let c = 0; c < n - 1; c++) {
        const v = grid[r][c];
        if (v === grid[r][c + 1] && v === grid[r + 1][c] && v === grid[r + 1][c + 1]) score += 3;
      }
    }
    let dark = 0;
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (grid[r][c]) dark++;
    score += Math.floor(Math.abs(dark * 100 / (n * n) - 50) / 5) * 10;
    return score;
  };

  let best = null;
  let bestScore = Infinity;
  for (let maskId = 0; maskId < 8; maskId++) {
    const g = m.map((row, r) => row.map((v, c) => (fn[r][c] ? v : v ^ (masks[maskId](r, c) ? 1 : 0))));
    writeFormat(g, maskId);
    const sc = penalty(g);
    if (sc < bestScore) {
      bestScore = sc;
      best = g;
    }
  }
  return best;
}

export function qrSvg(text, label = 'QR code') {
  const bytes = new TextEncoder().encode(text);
  const spec = VER.find((v) => v && bytes.length <= v.cap);
  if (!spec) throw new Error(`QR payload too long (${bytes.length} bytes)`);
  const grid = buildMatrix(spec, encodeCodewords(bytes, spec));
  const n = spec.size;
  let d = '';
  for (let r = 0; r < n; r++) {
    let c = 0;
    while (c < n) {
      if (!grid[r][c]) { c++; continue; }
      const start = c;
      while (c < n && grid[r][c]) c++;
      d += `M${start} ${r + 0.5}h${c - start}`;
    }
  }
  return `<svg viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges" role="img" aria-label="${label}"><path stroke="currentColor" stroke-width="1" d="${d}"/></svg>`;
}

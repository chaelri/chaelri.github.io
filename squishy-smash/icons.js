/* Hand-drawn style icons for squishy smash: ink outline, flat fills, one highlight. */
const wrap = d => `<svg class="ic" viewBox="0 0 32 32" aria-hidden="true"><g stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${d}</g></svg>`;
const P = (d, fill = 'none') => `<path d="${d}" fill="${fill}"${fill === 'none' ? '' : ' stroke="none"'}/>`;
const C = (x, y, r, fill) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="none"/>`;
export const ICON = {
  home: wrap(P('M7 15v12h18V15', '#FFE3A3') + P('M3 16L16 4l13 12z', '#FF6B8F') + P('M13 27v-7h6v7', '#8A5A3B')),
  sound: wrap(P('M5 12h5l8-7v22l-8-7H5z', '#FFD166') + P('M22 11q4 5 0 10M25 7q8 9 0 18')),
  mute: wrap(P('M5 12h5l8-7v22l-8-7H5z', '#E5D9E0') + P('M22 12l7 8M29 12l-7 8')),
  sponge: wrap(P('M4 13h24v12a3 3 0 01-3 3H7a3 3 0 01-3-3z', '#FFD94A') + P('M4 13h24v5H4z', '#5FD6B0') + C(11, 23, 1.6, '#E8A800') + C(20, 24, 2, '#E8A800') + C(10, 7, 3, '#BFE9FF') + C(19, 5, 2, '#BFE9FF')),
  shop: wrap(P('M6 15v13h20V15', '#FFF4D6') + P('M13 28v-7h6v7', '#8A5A3B') + P('M3 11l3-7h20l3 7z', '#FF6B8F') + P('M3 11q3 6 6.500 0q3.250 6 6.500 0q3.250 6 6.500 0q3.500 6 6.500 0z', '#FFFFFF')),
  goals: wrap(C(15, 17, 12, '#FF6B8F') + C(15, 17, 8, '#FFFFFF') + C(15, 17, 4, '#FF6B8F') + P('M15 17L27 5') + P('M23 4v5h5l2-4-3 0 0-3z', '#FFD166')),
  gift: wrap(P('M6 15h20v13H6z', '#A98BFF') + P('M4 10h24v5H4z', '#C3AEFF') + P('M14 10h4v18h-4z', '#FFD166') + P('M16 10C9 10 7 3 12 4s4 6 4 6s0-5 4-6s3 6-4 6z', '#FFD166')),
  trophy: wrap(P('M9 6H4q0 8 7 9M23 6h5q0 8-7 9') + P('M9 4h14v9a7 7 0 01-14 0z', '#FFC933') + P('M16 20v5') + P('M9 28q0-4 7-4t7 4z', '#C98F55') + P('M13 8v5', 'none')),
  play: wrap(P('M10 6l17 10-17 10z', '#FFFFFF')),
  zen: wrap(P('M16 6q7 8 0 18q-7-10 0-18z', '#FF8FB1') + P('M16 24Q4 23 4 12q10 1 12 12zM16 24q12-1 12-12q-10 1-12 12z', '#FFC1D3') + P('M5 28h22')),
  mega: wrap(P('M16 2l3 8 8-4-4 8 7 3-8 3 3 9-8-5-5 7-1-9-8 1 6-6-6-6 9 1z', '#FFD94A') + C(16, 16, 4, '#FF6B3D')),
  crown: wrap(P('M4 25V9l7 6 5-10 5 10 7-6v16z', '#FFC933') + C(16, 19, 2.500, '#E8366B')),
  lock: wrap(P('M10 15v-4a6 6 0 0112 0v4') + P('M7 15h18v13H7z', '#E5D9E0') + C(16, 21, 2, '#3A2233')),
  clock: wrap(C(16, 18, 11, '#FFFFFF') + P('M16 12v6l4 3M12 3h8M16 3v4')),
  check: wrap(P('M5 17l7 8 15-17')),
  medal: wrap(P('M9 3l5 12M23 3l-5 12', 'none') + C(16, 21, 9, '#FFC933') + P('M16 16l1.500 3.500 3.500.300-2.700 2.300.900 3.600-3.200-2-3.200 2 .900-3.600-2.700-2.300 3.500-.300z', '#FFF4D6')),
  freeze: wrap(P('M16 3v26M5 9l22 14M27 9L5 23') + C(16, 16, 5, '#9FDCFF')),
  time: wrap(C(14, 18, 11, '#FFFFFF') + P('M14 12v6l4 3') + C(25, 8, 6, '#5FD6B0') + P('M25 5v6M22 8h6')),
  zap: wrap(P('M19 2L7 18h7l-3 12 14-18h-8z', '#FFD94A')),
  speedy: wrap(P('M4 10h9M2 16h9M4 22h9') + C(21, 16, 8, '#FF9A66')),
  longer: wrap(P('M11 21a6 6 0 110-10c5 0 5 10 10 10a6 6 0 100-10c-5 0-5 10-10 10z', '#FFD166')),
  pet: wrap(C(16, 21, 8, '#FF9A66') + C(6, 14, 3.500, '#FF9A66') + C(12, 7, 3.500, '#FF9A66') + C(20, 7, 3.500, '#FF9A66') + C(26, 14, 3.500, '#FF9A66')),
  power: wrap(P('M16 3l3 9 10-3-7 8 7 8-10-3-3 9-3-9-10 3 7-8-7-8 10 3z', '#FF6B8F')),
  greed: wrap(P('M5 5h8v12a3 3 0 006 0V5h8v12a11 11 0 01-22 0z', '#FF6B8F') + P('M5 5h8v5H5zM19 5h8v5h-8z', '#FFFFFF')),
  charge: wrap(P('M18 2L6 19h8l-2 11 14-18h-8z', '#FFD94A')),
  trays: wrap(P('M3 12l13-7 13 7-13 7z', '#8FDCC2') + P('M3 12v7l13 8 13-8v-7l-13 7z', '#5FBE9F')),
  hats: wrap(P('M16 3L7 25h18z', '#A98BFF') + C(16, 4, 3, '#FFD166') + P('M5 25h22v4H5z', '#FF6B8F')),
  bursts: wrap(C(16, 16, 5, '#FF6B8F') + C(16, 5, 3, '#FFD166') + C(27, 12, 2.500, '#5FD6B0') + C(24, 26, 3, '#6FC3FF') + C(8, 26, 2.500, '#A98BFF') + C(5, 12, 3, '#FF9A66')),
};
/* the mascot: one squishy face, used on cards, trail nodes and the curtain */
export const face = (color, mood = 'happy') => `<svg class="face" viewBox="0 0 100 86" aria-hidden="true"><g stroke="#3A2233" stroke-width="4" stroke-linecap="round" stroke-linejoin="round">
<path d="M50 6C78 6 95 36 95 58S76 81 50 81S5 80 5 58S22 6 50 6Z" fill="${color}" stroke="none"/>
<ellipse cx="28" cy="27" rx="11" ry="6" transform="rotate(-38 28 27)" fill="#fff" stroke="none" opacity=".7"/>
<g stroke="none" fill="#E8366B" opacity=".45"><ellipse cx="20" cy="58" rx="9" ry="6"/><ellipse cx="80" cy="58" rx="9" ry="6"/></g>
${mood === 'sleep' ? '<path d="M27 48q8 6 16 0M57 48q8 6 16 0M44 63h12" fill="none"/>'
    : mood === 'sad' ? '<path d="M27 46l14 5M73 46l-14 5M40 67q10-9 20 0" fill="none"/>'
      : '<g fill="#3A2233" stroke="none"><ellipse cx="34" cy="48" rx="6" ry="8"/><ellipse cx="66" cy="48" rx="6" ry="8"/></g><g fill="#fff" stroke="none"><circle cx="36" cy="45" r="2.500"/><circle cx="68" cy="45" r="2.500"/></g><path d="M41 61q4.500 7 9 0q4.500 7 9 0" fill="none"/>'}
</g></svg>`;

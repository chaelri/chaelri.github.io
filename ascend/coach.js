// Mira, the in-app coach: a faceted figure that performs every move on a 480x300 stage.
// A pose is a few joint targets; elbows and knees are solved (two-bone IK) unless given.
const Coach = (() => {
  const INK = '#2a1640';
  const LEN = { torso: 66, thigh: 56, shin: 56, upper: 40, fore: 38 };
  const P = (h, c, fn, ff, hn, hf, o = {}) => ({ h, c, fn, ff, hn, hf, ...o });

  const stand = P([240,156],[242,90],[236,262],[250,262],[238,164],[252,164]);
  const kneesDown = { kn: [190,260], kf: [196,260] };
  const lie = (hip, o = {}) => P(hip,[170,249],[300,262],[308,262],[232,262],[238,262],o);
  const quad = (o = {}) => P([200,206],[266,204],[138,260],[146,260],[268,262],[276,262],{ kn:[200,262], kf:[208,262], ...o });
  const table = { kn:[248,200], kf:[256,200] };
  const bug = (o = {}) => P([245,250],[180,249],[304,202],[312,202],[182,176],[190,176],{ ...table, ...o });
  const front = (dx, up, lift = 0) => P([240,156+lift],[240,90+lift],[229-dx,262],[251+dx,262],
    up ? [184,40] : [206,160], up ? [296,40] : [274,160], { front: 1 });

  const wall = [['wall', 336]], seat = x => [['chair', x]];

  // key: variant name. f = frames, t = seconds per frame change, hold = pause on each frame
  const M = {
    'Wall push-up': { props: wall, t: 1.4, f: [
      P([228,157],[250,95],[190,262],[196,262],[328,102],[328,108]),
      P([249,167],[283,111],[190,262],[196,262],[328,102],[328,108]) ] },
    'Incline push-up': { props: seat(300), t: 1.4, f: [
      P([228,181],[272,134],[150,262],[158,262],[282,208],[292,208]),
      P([246,203],[302,168],[150,262],[158,262],[282,208],[292,208]) ] },
    'Knee push-up': { t: 1.4, f: [
      P([236,227],[289,188],[142,240],[150,240],[292,262],[300,262],kneesDown),
      P([245,247],[309,232],[142,240],[150,240],[292,262],[300,262],kneesDown) ] },
    'Chair dip': { props: seat(176), t: 1.3, f: [
      P([220,188],[210,123],[305,262],[313,262],[204,199],[212,199]),
      P([224,224],[214,159],[305,262],[313,262],[204,199],[212,199]) ] },
    'Sit-to-stand': { props: seat(196), t: 1.5, hold: .4, f: [
      P([204,207],[222,143],[248,262],[258,262],[272,170],[280,170]), stand ] },
    'Squat': { t: 1.4, hold: .3, f: [ stand,
      P([206,212],[242,156],[240,262],[252,262],[316,150],[320,156]) ] },
    'Glute bridge': { t: 1.3, hold: .3, f: [ lie([234,254]), lie([230,214]) ] },
    'Single-leg bridge': { t: 1.3, hold: .3, f: [
      lie([234,254],{ ff:[336,210] }), lie([230,214],{ ff:[338,178] }) ] },
    'Split squat': { props: seat(262), t: 1.5, f: [
      P([236,166],[238,100],[292,262],[180,256],[308,142],[252,166]),
      P([236,206],[238,140],[292,262],[180,256],[308,164],[252,204]) ] },
    'Reverse lunge': { t: 1.3, hold: .2, f: [ stand,
      P([222,208],[226,142],[266,262],[148,256],[232,206],[240,206]) ] },
    'Walking lunge': { t: 1.1, f: [ stand,
      P([240,208],[244,142],[302,262],[180,256],[244,206],[252,206]), stand,
      P([240,208],[244,142],[180,256],[302,262],[244,206],[252,206]) ] },
    'Heel taps': { t: 1.1, f: [
      bug({ hn:[232,262], hf:[238,262] }),
      bug({ hn:[232,262], hf:[238,262], fn:[292,262], kn:[262,210] }),
      bug({ hn:[232,262], hf:[238,262] }),
      bug({ hn:[232,262], hf:[238,262], ff:[300,262], kf:[270,210] }) ] },
    'Dead bug': { t: 1.3, f: [ bug(),
      bug({ hn:[104,246], ff:[356,240], kf:[300,242] }), bug(),
      bug({ hf:[112,246], fn:[350,240], kn:[294,242] }) ] },
    'Incline plank': { props: seat(300), t: 1.6, f: [
      P([228,181],[272,134],[150,262],[158,262],[282,208],[292,208]),
      P([228,184],[272,137],[150,262],[158,262],[282,208],[292,208]) ] },
    'Knee plank': { t: 1.6, f: [0,3].map(d =>
      P([240,237+d],[288,218+d],[142,240],[150,240],[328,262],[336,262],{ ...kneesDown, en:[290,258], ef:[298,258] })) },
    'Full plank': { t: 1.6, f: [0,3].map(d =>
      P([233,231+d],[298,218+d],[124,250],[132,250],[334,262],[342,262],{ en:[298,258], ef:[306,258], toe:80 })) },
    'Bird dog': { t: 1.4, hold: .5, f: [ quad(),
      quad({ hn:[343,196], ff:[92,204], kf:[145,206] }), quad(),
      quad({ hf:[349,196], fn:[86,204], kn:[140,206] }) ] },
    'Bird dog crunch': { t: 1.2, hold: .2, f: [
      quad({ hn:[343,196], ff:[92,204], kf:[145,206] }),
      quad({ hn:[236,240], ff:[190,236], kf:[244,242] }) ] },
    'March in place': { t: .5, f: [
      P([240,156],[242,90],[264,214],[240,262],[212,150],[286,130]), stand,
      P([240,156],[242,90],[240,262],[264,214],[286,130],[212,150]), stand ] },
    'Step jacks': { front: 1, t: .5, f: [ front(0,0), front(38,1), front(0,0), front(38,1) ] },
    'Jumping jacks': { front: 1, t: .4, f: [ front(0,0), front(42,1,-6) ] },
    'Full-body stretch': { t: 1.6, hold: 1.6, f: [
      P([240,156],[238,90],[236,262],[250,262],[232,14],[246,14]),
      P([222,160],[272,196],[240,262],[252,262],[276,254],[286,254]),
      P([240,156],[232,92],[236,262],[250,262],[180,150],[190,154]) ] },
    'Walk': { t: .45, f: [
      P([240,158],[244,92],[276,260],[204,256],[214,160],[272,156]),
      P([240,154],[244,88],[240,262],[232,236],[240,164],[248,164]),
      P([240,158],[244,92],[204,256],[276,260],[272,156],[214,160]),
      P([240,154],[244,88],[232,236],[240,262],[248,164],[240,164]) ] }
  };
  // Tier names that share a figure
  const ALIAS = {
    'Chair dip, feet close': ['Chair dip', { feet: -22 }], 'Chair dip, legs long': ['Chair dip', { feet: 22 }],
    'Bodyweight squat': ['Squat'], 'Pause squat': ['Squat', { hold: 1.5 }],
    'Glute bridge, 2s hold': ['Glute bridge', { hold: 2 }], 'Single-leg bridge, each side': ['Single-leg bridge'],
    'Sit-to-stand from a chair': ['Sit-to-stand'], 'Supported split squat, each side': ['Split squat'],
    'Reverse lunge, each side': ['Reverse lunge'], 'Walking lunge, each side': ['Walking lunge'],
    'Heel taps, each side': ['Heel taps'], 'Dead bug, each side': ['Dead bug'], 'Slow dead bug, each side': ['Dead bug', { t: 2.4 }],
    'Bird dog, each side': ['Bird dog'], 'Bird dog, 2s hold, each side': ['Bird dog', { hold: 2 }],
    'Bird dog crunch, each side': ['Bird dog crunch'], 'Easy walk': ['Walk', { t: .6 }], 'Brisk walk': ['Walk']
  };
  function move(name){
    const [key, o = {}] = ALIAS[name] || [name];
    const m = { ...(M[key] || { t: 1, f: [stand] }), ...o };
    if(o.feet) m.f = m.f.map(p => ({ ...p, fn: [p.fn[0]+o.feet, p.fn[1]], ff: [p.ff[0]+o.feet, p.ff[1]] }));
    return m;
  }

  const mix = (a, b, k) => [a[0]+(b[0]-a[0])*k, a[1]+(b[1]-a[1])*k];
  // middle joint of a two-bone limb; s picks which side it bends to
  function ik(r, t, a, b, s){
    const dx = t[0]-r[0], dy = t[1]-r[1], raw = Math.hypot(dx, dy) || 1;
    const d = Math.max(Math.abs(a-b)+1, Math.min(a+b-.5, raw));
    const ang = Math.atan2(dy, dx) + s*Math.acos(Math.max(-1, Math.min(1, (a*a+d*d-b*b)/(2*a*d))));
    return [r[0]+a*Math.cos(ang), r[1]+a*Math.sin(ang)];
  }
  function solve(p){
    const h = p.h, dx = p.c[0]-h[0], dy = p.c[1]-h[1], l = Math.hypot(dx, dy) || 1;
    const u = [dx/l, dy/l], c = [h[0]+u[0]*LEN.torso, h[1]+u[1]*LEN.torso];
    const side = (v, x) => p.front ? [v[0]+x, v[1]] : v;
    const hipN = side(h,-11), hipF = side(h,11), shN = side(c,-19), shF = side(c,19);
    return {
      h, c, u, front: p.front, toe: p.toe || 0, hipN, hipF, shN, shF,
      head: [c[0]+u[0]*29, c[1]+u[1]*29],
      kn: p.kn || ik(hipN, p.fn, LEN.thigh, LEN.shin, p.front ? 1 : -1),
      kf: p.kf || ik(hipF, p.ff, LEN.thigh, LEN.shin, -1),
      en: p.en || ik(shN, p.hn, LEN.upper, LEN.fore, p.front && p.hn[1] < shN[1] ? -1 : 1),
      ef: p.ef || ik(shF, p.hf, LEN.upper, LEN.fore, p.front && p.hf[1] >= shF[1] ? -1 : 1),
      fn: p.fn, ff: p.ff, hn: p.hn, hf: p.hf
    };
  }
  const tween = (a, b, k) => {
    const o = {};
    for(const x in a) o[x] = Array.isArray(a[x]) ? mix(a[x], b[x] || a[x], k) : a[x];
    return o;
  };
  function poseAt(m, sec){
    const n = m.f.length, step = m.t + (m.hold || 0), x = ((sec % (step*n)) + step*n) % (step*n);
    const i = Math.floor(x/step), k = Math.max(0, Math.min(1, (x - i*step - (m.hold || 0))/m.t));
    const e = k*k*(3-2*k);
    return tween(solve(m.f[i]), solve(m.f[(i+1)%n]), e);
  }

  function poly(g, pts, fill, line = 0){
    g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath();
    if(line){ g.lineWidth = line; g.strokeStyle = INK; g.stroke(); }
    if(fill){ g.fillStyle = fill; g.fill(); }
  }
  // a tapered, two-tone limb segment with cut ends
  function seg(g, a, b, wa, wb, light, dark){
    const dx = b[0]-a[0], dy = b[1]-a[1], l = Math.hypot(dx, dy) || 1, ux = dx/l, uy = dy/l, nx = -uy, ny = ux;
    const A = [a[0]-ux*wa*.6, a[1]-uy*wa*.6], B = [b[0]+ux*wb*.6, b[1]+uy*wb*.6];
    const l1 = [a[0]+nx*wa, a[1]+ny*wa], l2 = [b[0]+nx*wb, b[1]+ny*wb], r1 = [a[0]-nx*wa, a[1]-ny*wa], r2 = [b[0]-nx*wb, b[1]-ny*wb];
    poly(g, [A, l1, l2, B, r2, r1], light, 6);
    poly(g, [A, l1, l2, B], nx + ny*1.4 > 0 ? dark : light);
    poly(g, [A, r1, r2, B], nx + ny*1.4 > 0 ? light : dark);
  }
  function gem(g, x, y, r, light, dark, n = 8, turn = 0){
    const pts = [...Array(n)].map((_, i) => [x+r*Math.cos(turn+i*2*Math.PI/n), y+r*Math.sin(turn+i*2*Math.PI/n)]);
    poly(g, pts, dark, 6);
    pts.forEach((p, i) => {
      const q = pts[(i+1)%n], mx = (p[0]+q[0])/2 - x, my = (p[1]+q[1])/2 - y;
      poly(g, [[x-r*.2, y-r*.25], p, q], (mx+my*1.6) < 0 ? light : dark);
      if(my < -r*.6) poly(g, [[x-r*.2, y-r*.25], p, q], '#ffffff33');
    });
  }
  const SKIN = ['#ffc9a3','#e99f7e'], SKIN2 = ['#e8a886','#c47f68'];
  const LEG = ['#7a4ab8','#54307f'], LEG2 = ['#5d378f','#3f2363'];
  const TOP = ['#35c9ba','#1d8c8a'], HAIR = ['#ff5fa8','#c92f7c'], SHOE = ['#ffd978','#e8a63a'];

  function shoe(g, f, deg){
    const a = deg*Math.PI/180, tip = [f[0]+Math.cos(a)*17, f[1]+Math.sin(a)*17];
    seg(g, f, tip, 7, 5, SHOE[0], SHOE[1]);
  }
  function figure(g, s){
    const leg = (hip, k, f, col, skin) => {
      seg(g, hip, k, 13, 9, ...col); seg(g, k, f, 9, 6, ...col);
      shoe(g, f, s.front ? 90 : s.toe);
    };
    const arm = (sh, e, hand, skin) => {
      seg(g, sh, e, 8, 6.5, ...skin); seg(g, e, hand, 6.5, 5, ...skin);
      gem(g, hand[0], hand[1], 6.5, ...skin, 6);
    };
    const far = s.front ? [LEG, SKIN] : [LEG2, SKIN2];
    arm(s.shF, s.ef, s.hf, far[1]);
    leg(s.hipF, s.kf, s.ff, ...far);
    if(s.front) leg(s.hipN, s.kn, s.fn, LEG, SKIN);
    seg(g, s.h, s.c, s.front ? 15 : 13, s.front ? 21 : 16, ...TOP);
    seg(g, s.h, mix(s.h, s.c, .2), 14, 13, ...LEG);
    const [x, y] = s.head, [ux, uy] = s.u;
    // ponytail, head, fringe
    const back = s.front ? [0, -1] : [-(-uy), -ux];
    const t1 = [x+back[0]*20+ux*8, y+back[1]*20+uy*8];
    const t2 = s.front ? [x+26, y-6] : [t1[0]+back[0]*18-ux*14, t1[1]+back[1]*18-uy*14];
    seg(g, t1, t2, 10, 3, ...HAIR);
    gem(g, x, y, 22, ...SKIN, 9, .2);
    const base = Math.atan2(uy, ux), at = (a, r) => [x+r*Math.cos(base+a), y+r*Math.sin(base+a)];
    const cap = s.front
      ? [at(-1.7,23), at(-1.1,26), at(-.4,27), at(.4,27), at(1.1,26), at(1.7,23), at(.8,13), at(0,11), at(-.8,13)]
      : [at(.95,22), at(.45,26), at(-.3,27), at(-1.1,26), at(-1.9,24), at(-2.3,19), at(-1.35,7), at(-.3,13), at(.45,12)];
    poly(g, cap, HAIR[0], 5);
    poly(g, [cap[0], cap[1], cap[2], cap[cap.length-1]], HAIR[1]);
    gem(g, t1[0], t1[1], 6, '#ffe9a8', '#f4b740', 4);
    g.fillStyle = INK; g.strokeStyle = INK;
    const eye = s.front ? [[x-8,y+2], [x+8,y+2]] : [at(1.55,11)];
    eye.forEach(e => { g.beginPath(); g.arc(e[0], e[1], 2.8, 0, 7); g.fill(); });
    const lips = s.front ? [x, y+8] : at(2.05,13), turn = s.front ? 0 : base + Math.PI/2;
    g.lineWidth = 2; g.beginPath(); g.arc(lips[0], lips[1], 4.5, turn+.5, turn+2.3); g.stroke();
    if(!s.front) leg(s.hipN, s.kn, s.fn, LEG, SKIN);
    arm(s.shN, s.en, s.hn, SKIN);
  }

  function prop(g, [kind, x]){
    if(kind === 'wall'){
      poly(g, [[x,30],[x+80,30],[x+80,270],[x,270]], '#f2c9a0', 6);
      for(let y = 30, row = 0; y < 270; y += 40, row++)
        poly(g, [[x+(row%2?40:0),y],[x+(row%2?80:40),y],[x+(row%2?80:40),y+40],[x+(row%2?40:0),y+40]], '#e6b288');
    } else {
      // seat top sits at y 214; the backrest is on the side away from the figure
      const left = x < 200, bx = left ? x-20 : x+44;
      [x-16, x+40].forEach(l => poly(g, [[l,214],[l+10,214],[l+8,268],[l+2,268]], '#a8623c', 6));
      poly(g, [[bx,138],[bx+12,142],[bx+12,214],[bx,214]], '#c97d4a', 6);
      poly(g, [[x-22,208],[x+56,208],[x+52,220],[x-18,220]], '#e39a5c', 6);
    }
  }
  function scene(g){
    const sky = g.createLinearGradient(0, 0, 0, 240);
    sky.addColorStop(0, '#6d4aa8'); sky.addColorStop(.6, '#e8789a'); sky.addColorStop(1, '#ffc58f');
    g.fillStyle = sky; g.fillRect(-400, -200, 1280, 700);
    poly(g, [[-400,240],[-20,170],[90,226],[170,190],[260,240]], '#a85a96');
    poly(g, [[180,240],[340,176],[420,216],[500,184],[880,250]], '#8d4a8c');
    [[58,70,20,'#8fe3ff','#4aa9e0'],[424,52,26,'#ffb3d9','#e0609f'],[386,112,10,'#ffe39a','#f2b23c']].forEach(([x,y,r,a,b]) => {
      poly(g, [[x,y-r*1.5],[x+r*.8,y],[x,y+r*1.5],[x-r*.8,y]], b, 4); poly(g, [[x,y-r*1.5],[x,y+r*1.5],[x-r*.8,y]], a);
    });
    g.fillStyle = '#c98a78'; g.fillRect(-400, 240, 1280, 300);
    for(let i = -6; i < 14; i++) poly(g, [[i*80,240],[i*80+78,240],[i*80+56,300],[i*80-22,300]], i%2 ? '#d99c84' : '#cf917c');
    poly(g, [[84,262],[398,262],[420,282],[62,282]], '#2fb3a6', 5);
    poly(g, [[88,265],[394,265],[404,272],[78,272]], '#55d0c2');
  }

  // draw one frame of a move; sec is the animation clock, mode 'thumb' keeps it tight
  function draw(canvas, name, sec, mode){
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if(!w || !h) return;
    const d = Math.min(2, window.devicePixelRatio || 1);
    if(canvas.width !== Math.round(w*d)){ canvas.width = Math.round(w*d); }
    if(canvas.height !== Math.round(h*d)){ canvas.height = Math.round(h*d); }
    const g = canvas.getContext('2d'), m = move(name);
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, canvas.width, canvas.height);
    const vw = mode === 'thumb' ? 320 : mode === 'hero' ? 200 : 440, vh = 300;
    const k = Math.min(canvas.width/vw, canvas.height/vh);
    g.setTransform(k, 0, 0, k, canvas.width/2 - 240*k, canvas.height - vh*k);
    g.lineJoin = g.lineCap = 'round';
    scene(g);
    (m.props || []).forEach(p => prop(g, p));
    const s = mode === 'hero'
      ? solve(P([240,156+Math.sin(sec*2)*2],[242,90+Math.sin(sec*2)*3],[228,262],[256,262],[212,150],[268,150],{ front: 1 }))
      : poseAt(m, sec);
    g.fillStyle = '#2a164033';
    g.beginPath(); g.ellipse((s.h[0]+s.fn[0])/2, 268, 70, 6, 0, 0, 7); g.fill();
    figure(g, s);
  }
  return { draw, move };
})();

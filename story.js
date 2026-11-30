// "Bakteriofag: virus pelindung" - timed to voice.mp3 (65.07 s, 30 fps = 1952 frames).
// Cues (frame): 101 melindungi | 207 bakteriofag | 289 umumnya | 343 menyerang | 373 manusia | 472 bakteri | 572 mengerikan | 660 menempel | 739 serabut kecil kaki |
// 845 tajam | 890 menembus | 996 menyuntikkan | 1020 DNA | 1094 DNA mengambil alih | 1250 pabrik | 1338 dipaksa | 1389 puluhan | 1422 ratusan | 1590 pecah | 1615 ratusan virus baru | 1693 mencari | 1900 tubuhmu
export const FPS = 30, TOTAL = 1952;
export const SHOTS = [
  { id: 'hook', a: 0, b: 37 }, { id: 'guard', a: 38, b: 166 }, { id: 'name', a: 167, b: 247 }, { id: 'diff', a: 248, b: 401 }, { id: 'target', a: 402, b: 506 },
  { id: 'scary', a: 507, b: 612 }, { id: 'attach', a: 613, b: 804 }, { id: 'pierce', a: 805, b: 948 }, { id: 'inject', a: 949, b: 1092 }, { id: 'takeover', a: 1093, b: 1308 },
  { id: 'produce', a: 1309, b: 1462 }, { id: 'burst', a: 1463, b: 1612 }, { id: 'out', a: 1613, b: 1772 }, { id: 'teaser', a: 1773, b: 1832 }, { id: 'finale', a: 1833, b: 1951 },
];
export const shotAt = (f) => { const r = Math.round(f); return SHOTS.find((s) => r >= s.a && r <= s.b) || SHOTS[SHOTS.length - 1]; };
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
export const smooth = (t) => { t = clamp(t); return t * t * t * (t * (t * 6 - 15) + 10); };
const lerp = (a, b, t) => a + (b - a) * t;
const lerp3 = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));
const ramp = (f, a, b) => clamp((f - a) / (b - a));
const q = (x, n = 2) => Math.round(x * 10 ** n) / 10 ** n;
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const mixL = (A, B, t) => { const o = {}; for (const k in A) { const a = A[k], b = B[k]; o[k] = typeof a === 'number' ? lerp(a, b, t) : (typeof a === 'string' && a[0] === '#') ? '#' + hex(a).map((v, i) => Math.round(lerp(v, hex(b)[i], t)).toString(16).padStart(2, '0')).join('') : a; } return o; };

const BAC = [9, 0.8, -15], TOP = BAC[1] + 2.2, FL = -1.4, HX = BAC[0] + 0.6;
const B_ = (x, y, z) => [BAC[0] + x, BAC[1] + y, BAC[2] + z];

// ---------- light: warm body -> blood-red danger (+ yellow-green inside the cell) ----------
export const LIGHTS = {
  warm: { az: 40, el: 58, sky: '#ffd0e0', ground: '#d85a86', hemi: 1.25, sun: '#fff1dc', sunI: 2.0, fog: '#f08aa8', fogNear: 22, fogFar: 190, skyTop: '#ff8db4', skyHor: '#ffc2b0', skyBot: '#c8527c', sat: 1.15, gain: '#ffffff', vig: 0.24, shadowExt: 22, tint: '#ffffff', rim: '#ffd0e8', rimK: 0.5, floorTint: '#ffffff' },
  danger: { az: 40, el: 50, sky: '#ff9aa8', ground: '#8a1a3a', hemi: 0.85, sun: '#ff8a6a', sunI: 1.5, fog: '#7a1432', fogNear: 14, fogFar: 120, skyTop: '#4a0d2a', skyHor: '#8a1f3e', skyBot: '#3a0a1e', sat: 1.1, gain: '#ffe9e4', vig: 0.4, shadowExt: 22, tint: '#ffd8d8', rim: '#ff6a7a', rimK: 0.8, floorTint: '#d8a0b0' },
  inside: { az: 40, el: 70, sky: '#e8ffb0', ground: '#7a9a2a', hemi: 1.1, sun: '#fff2b0', sunI: 1.4, fog: '#6f9a2e', fogNear: 4, fogFar: 26, skyTop: '#b6d84a', skyHor: '#8fb83a', skyBot: '#5a7a22', sat: 1.12, gain: '#fffbe0', vig: 0.35, shadowExt: 22, tint: '#fff6d0', rim: '#e8ff80', rimK: 0.6, floorTint: '#d8c8a0' },
};
export const lightFor = (S, f) => {
  const id = S.id;
  if (['hook', 'guard', 'name', 'diff', 'target'].includes(id)) { const L = { ...LIGHTS.warm }; if (id === 'target') return mixL(LIGHTS.warm, LIGHTS.danger, smooth(ramp(f, 455, 506))); return L; }
  if (['scary', 'attach', 'pierce', 'inject'].includes(id)) return { ...LIGHTS.danger };
  if (id === 'takeover') return mixL(LIGHTS.danger, LIGHTS.inside, smooth(ramp(f, 1093, 1130)));
  if (id === 'produce') return mixL(LIGHTS.inside, LIGHTS.danger, smooth(ramp(f, 1309, 1330)));
  if (id === 'burst') return { ...LIGHTS.danger };
  if (id === 'out') return mixL(LIGHTS.danger, LIGHTS.warm, smooth(ramp(f, 1630, 1720)));
  return { ...LIGHTS.warm };
};

// ---------- faces (params consumed by drawFace in the world) ----------
const FACES = {
  neutral: { eo: 1, mo: 0, mc: 0.4 }, grin: { eo: 0.9, bh: 0.3, mo: 0.6, mc: 1, mw: 0.22, blush: 0.6 }, smile: { eo: 1, mc: 0.85, mo: 0, mw: 0.16, blush: 0.4 },
  proud: { eo: 0.7, bh: 0.1, mc: 0.9, mw: 0.18, blush: 0.5 }, wonder: { eo: 1.15, es: 1.1, bh: 0.6, mo: 0.5, mc: 0, mw: 0.1 },
  evil: { eo: 0.55, ba: 0.95, mo: 0.35, mc: 1.3, mw: 0.27, pr: 0.8 }, worry: { eo: 1, ba: -0.8, bh: 0.3, mo: 0.1, mc: -0.7, mw: 0.14 },
  shock: { eo: 1.25, es: 1.15, bh: 0.8, mo: 0.9, mc: 0, mw: 0.12, pr: 0.5 }, panic: { eo: 1.3, es: 1.2, bh: 0.9, mo: 1, mc: -0.3, mw: 0.14, pr: 0.45, sweat: 1 },
  sick: { eo: 0.85, ba: -0.6, mo: 0.4, mc: -0.6, mw: 0.16, sweat: 1, pr: 0.7 }, dizzy: { eo: 1.1, spiral: 1, mo: 0.4, mc: -0.5, mw: 0.14, sweat: 1 },
  relief: { eo: 0.5, mc: 0.9, bh: 0.2, mw: 0.17, blush: 0.6 }, smug: { eo: 0.55, ba: 0.3, mc: 0.95, mw: 0.19 }, ouch: { eo: 0.3, ba: -0.5, mo: 0.7, mc: -0.2, mw: 0.15, sweat: 1 },
  bulge: { eo: 1.35, es: 1.2, bh: 1, mo: 0.6, mc: -0.8, mw: 0.2, pr: 0.35, sweat: 1 },
};
const face = (a, b, t, look = [0, 0], extra = {}) => {
  const A = FACES[a], B = FACES[b || a], o = {}; for (const k of new Set([...Object.keys(A), ...Object.keys(B)])) { const x = A[k] ?? (k === 'eo' || k === 'es' || k === 'pr' ? 1 : 0), y = B[k] ?? (k === 'eo' || k === 'es' || k === 'pr' ? 1 : 0); o[k] = q(typeof x === 'number' ? lerp(x, y, t) : y, 2); }
  o.px = q(look[0], 2); o.py = q(look[1], 2); return { ...o, ...extra };
};
const blinkAt = (f, seed) => { const per = 40 + (seed * 17) % 29, ph = (f + seed * 13) % per; return ph < 3 ? 0.18 : 1; };
const blinkF = (f, seed, p) => ({ ...p, eo: q(p.eo * (blinkAt(f, seed) < 1 ? 0.25 : 1), 2) });

// ---------- hero phage per frame ----------
const HP0 = [0, FL, 0];
export const heroAt = (f) => {
  const r = Math.round(f), h = { on: true, pos: HP0, ry: 0, s: 1, leg: 1, walk: 0, c: 0, ne: 0, hs: 1, face: null };
  const bl = (p) => blinkF(f, 3, p);
  if (f <= 37) { h.ry = -0.35 * (1 - smooth(ramp(f, 0, 37))); h.face = bl(face('grin', 'grin', 0, [0, 0.1])); h.pos = [0, FL, 0]; }
  else if (f <= 166) { h.ry = lerp(-0.15, 0.2, smooth(ramp(f, 38, 166))); const t = smooth(ramp(f, 86, 104)); h.face = bl(face('smile', 'proud', t, [0.4 * Math.sin(f * 0.05), 0.1])); h.walk = 0.12; h.sway = 0.07; }
  else if (f <= 247) { h.ry = (f < 190 ? 0.1 : 0.1 + 6.283 * smooth(ramp(f, 190, 240))); h.face = bl(face('grin', 'grin', 0, [Math.sin(f * 0.2), 0])); h.walk = 0.3; h.pos = [0, FL + 0.18 * Math.sin(Math.PI * smooth(ramp(f, 196, 238))), 0]; }
  else if (f <= 401) {
    const k = ramp(f, 296, 401); h.pos = [lerp(7.5, -1.4, smooth(k)), FL, lerp(2.2, 2.6, k)]; h.ry = -1.05; h.walk = f > 296 ? 0.9 : 0; h.on = f >= 290;
    h.face = bl(face('neutral', f > 343 ? 'smile' : 'smug', smooth(ramp(f, 343, 360)), [-0.7, 0]));
    if (f > 370) h.face = bl(face('smug', 'grin', smooth(ramp(f, 370, 385)), [-0.3, 0.1]));
  } else if (f <= 506) { h.pos = HP0; h.ry = lerp(1.1, 1.75, smooth(ramp(f, 402, 440))); h.face = bl(face('wonder', 'smug', smooth(ramp(f, 440, 472)), [0.8, 0.1])); h.walk = 0.1; }
  else if (f <= 612) { h.pos = HP0; h.ry = lerp(0.35, 0.1, smooth(ramp(f, 507, 612))); h.rz = 0.1 * Math.sin(f * 0.08); h.face = face('evil', 'evil', 0, [0.2 * Math.sin(f * 0.1), -0.1]); h.walk = 0.05; h.sway = 0.02; }
  else if (f <= 804) {
    const land = smooth(ramp(f, 640, 690)), y0 = TOP + 7.5, y1 = TOP;
    h.pos = [HX, lerp(y0, y1, land) + (f >= 690 ? -0.03 * Math.exp(-(f - 690) / 8) : 0), BAC[2]]; h.ry = lerp(0.0, 0.0, 1) + 0.35 * (1 - land);
    h.leg = f < 655 ? 0 : smooth(ramp(f, 655, 688)); h.walk = f > 739 && f < 790 ? 0.5 : 0; h.twitch = f > 700 && f < 739 ? 0.4 : 0; h.rz = 0.1 * (1 - land);
    h.face = bl(face('wonder', 'evil', smooth(ramp(f, 640, 700)), [0, -0.5])); if (f > 690) h.face = bl(face('evil', 'smug', smooth(ramp(f, 740, 775)), [0, -0.9]));
    h.pos = [HX, f < 690 ? h.pos[1] : TOP, BAC[2]];
  } else if (f <= 948) {
    const c = smooth(ramp(f, 893, 903)), ne = 0.22 * smooth(ramp(f, 835, 860)) + 0.78 * smooth(ramp(f, 893, 902));
    h.pos = [HX, TOP, BAC[2]]; h.c = c; h.ne = ne; h.face = bl(face('smug', 'evil', smooth(ramp(f, 830, 860)), [0, -0.6])); if (f > 890) h.face = face('evil', 'grin', smooth(ramp(f, 893, 915)), [0, -0.3]);
    h.walk = 0; h.sway = f > 893 ? 0 : 0.03; h.twitch = f > 830 && f < 893 ? 0.3 : 0;
  } else if (f <= 1092) {
    h.pos = [HX, TOP, BAC[2]]; h.c = 1; h.ne = 1; h.hs = lerp(1, 0.5, smooth(ramp(f, 1000, 1062))); h.face = face('grin', 'relief', smooth(ramp(f, 1000, 1070)), [0, -0.4]); h.sway = 0.02;
  } else if (f <= 1308) { h.on = false; }
  else if (f <= 1462) { h.on = f < 1330; h.pos = [HX, TOP, BAC[2]]; h.c = 1; h.ne = 1; h.hs = 0.5; h.face = face('relief', 'relief', 0); }
  else if (f <= 1772) { h.on = false; }
  else if (f <= 1832) { h.pos = [0, FL, 0]; h.ry = lerp(0.5, 0.0, smooth(ramp(f, 1773, 1832))); h.face = bl(face('smug', 'grin', smooth(ramp(f, 1797, 1830)), [lerp(-0.8, 0, smooth(ramp(f, 1790, 1825))), 0.1])); h.walk = 0.08; }
  else { h.pos = [1.7, FL, 0.8]; h.ry = -0.45; h.s = 1.0; h.walk = 0.2; h.face = bl(face('grin', 'grin', 0, [-0.4, 0.1])); }
  return h;
};

// ---------- cameras ----------
const CAMS = {
  hook: [{ f: 0, pos: [0.4, 0.95, 6.8], look: [0, 0.8, 0], fov: 34, roll: 3 }, { f: 37, pos: [0.1, 0.9, 4.8], look: [0, 0.8, 0], fov: 30, roll: 0 }],
  guard: [{ f: 38, pos: [0.6, 0.6, 9.2], look: [0, 0.3, 0], fov: 44 }, { f: 100, pos: [5.6, 0.4, 7.8], look: [0, 0.3, 0], fov: 42, roll: 3 }, { f: 166, pos: [-5.0, 1.0, 7.6], look: [0, 0.3, 0], fov: 40, roll: -3 }],
  name: [{ f: 167, pos: [-2.2, -0.9, 6.4], look: [0, 0.3, 0], fov: 44, roll: -3 }, { f: 207, pos: [-1.2, -0.6, 5.6], look: [0, 0.5, 0], fov: 40, roll: 0 }, { f: 247, pos: [1.2, 0.2, 6.4], look: [0, 0.5, 0], fov: 40, roll: 2 }],
  diff: [{ f: 248, pos: [-8, 0.4, 7], look: [-3.2, 0.5, -1.5], fov: 56, roll: 0 }, { f: 300, pos: [-1.5, 0.5, 6.2], look: [-3.4, 0.5, -1.5], fov: 44, roll: -3 }, { f: 345, pos: [2.2, 0.4, 7.0], look: [-1.8, 0.3, 1.2], fov: 46, roll: 2 }, { f: 401, pos: [0.4, 0.2, 7.4], look: [-1.4, 0.2, 2.6], fov: 42, roll: 0 }],
  target: [{ f: 402, pos: [-4.2, 0.6, 5.4], look: [0.6, 0.4, 0], fov: 44, roll: 2 }, { f: 450, pos: [-3.0, 1.2, 4.8], look: [4.5, 0.6, -6], fov: 48, roll: 0 }, { f: 506, pos: [-2.2, 2.4, 3.8], look: [8.2, 0.8, -15], fov: 50, roll: -2 }],
  scary: [{ f: 507, pos: [-2.4, -0.6, 4.2], look: [0, 0.95, 0], fov: 36, roll: -9 }, { f: 572, pos: [-1.5, -0.4, 3.6], look: [0, 0.95, 0], fov: 32, roll: -12 }, { f: 612, pos: [-0.9, -0.2, 3.3], look: [0, 0.95, 0], fov: 30, roll: -6 }],
  attach: [{ f: 613, pos: B_(4.2, 6.0, 9.5), look: B_(0.6, 5.0, 0), fov: 40, roll: 3 }, { f: 690, pos: B_(3.2, 4.5, 8.4), look: B_(0.6, 3.4, 0), fov: 38, roll: 0 }, { f: 739, pos: B_(2.8, 3.4, 5.8), look: B_(0.6, 2.9, 0), fov: 30, roll: -2 }, { f: 804, pos: B_(2.4, 3.0, 5.0), look: B_(0.6, 2.6, 0), fov: 26, roll: 0 }],
  pierce: [{ f: 805, pos: B_(2.8, 3.0, 5.5), look: B_(0.6, 2.7, 0), fov: 28, roll: 0 }, { f: 862, pos: B_(2.0, 2.7, 4.2), look: B_(0.6, 2.4, 0), fov: 24, roll: 2 }, { f: 896, pos: B_(1.8, 2.5, 3.8), look: B_(0.6, 2.2, 0), fov: 22, roll: 0 }, { f: 948, pos: B_(2.8, 2.8, 5.0), look: B_(0.6, 2.0, 0), fov: 28, roll: -2 }],
  inject: [{ f: 949, pos: B_(4.5, 3.4, 7.5), look: B_(0.6, 2.6, 0), fov: 34, roll: 0 }, { f: 1000, pos: B_(3.0, 2.6, 5.4), look: B_(0.6, 2.2, 0), fov: 30, roll: 3 }, { f: 1062, pos: B_(2.6, 1.2, 5.8), look: B_(0.6, 1.0, 0), fov: 34, roll: 0 }, { f: 1092, pos: B_(1.8, 0.4, 4.6), look: B_(0.4, 0.2, 0), fov: 38, roll: 0 }],
  takeover: [{ f: 1093, pos: B_(-1.4, 0.4, 3.0), look: B_(0.6, -0.1, 0), fov: 52, roll: -4 }, { f: 1170, pos: B_(-3.2, 0.7, 2.6), look: B_(-0.6, -0.2, -0.2), fov: 60, roll: 3 }, { f: 1250, pos: B_(-0.4, 0.6, 3.4), look: B_(-1.7, 0.2, -0.9), fov: 54, roll: 0 }, { f: 1308, pos: B_(1.6, 0.9, 3.6), look: B_(-0.2, -0.4, -0.2), fov: 62, roll: 3 }],
  produce: [{ f: 1309, pos: B_(1.0, 0.6, 12.5), look: B_(0, 0, 0), fov: 44, roll: 0 }, { f: 1420, pos: B_(0.8, 0.4, 10.5), look: B_(0, 0, 0), fov: 44, roll: 2 }, { f: 1462, pos: B_(0.4, 0.4, 9.5), look: B_(0, 0.2, 0), fov: 42, roll: 3 }],
  burst: [{ f: 1463, pos: B_(0.3, 0.5, 10.5), look: B_(0, 0.1, 0), fov: 40, roll: 0 }, { f: 1560, pos: B_(0.1, 0.4, 8.0), look: B_(0, 0.1, 0), fov: 36, roll: 0 }, { f: 1591, pos: B_(0.1, 0.3, 7.2), look: B_(0, 0.1, 0), fov: 34, roll: -2 }, { f: 1612, pos: B_(-0.5, 0.8, 13), look: B_(0, 0.3, 0), fov: 52, roll: 4 }],
  out: [{ f: 1613, pos: B_(-2.5, 1.5, 12.5), look: B_(0, 0.8, 0), fov: 56, roll: 4 }, { f: 1690, pos: B_(-5.5, 3.2, 8.0), look: B_(-4, 2.0, -12), fov: 62, roll: -3 }, { f: 1772, pos: [4, 3.0, -4.0], look: [-3, 3.0, -42], fov: 56, roll: 2 }],
  teaser: [{ f: 1773, pos: [-1.6, 0.1, 5.6], look: [0, 0.95, 0], fov: 34, roll: -3 }, { f: 1832, pos: [-0.4, 0.6, 4.0], look: [0, 0.95, 0], fov: 27, roll: 0 }],
  finale: [{ f: 1833, pos: [0.5, 0.4, 7.4], look: [0.3, 0.5, 0], fov: 50, roll: 3 }, { f: 1900, pos: [0.2, 0.5, 8.6], look: [0.3, 0.5, 0], fov: 54, roll: 0 }, { f: 1951, pos: [0.1, 0.5, 10.4], look: [0.3, 0.5, 0], fov: 58, roll: -1 }],
};
const KICKS = [{ f: 300, a: 0.06 }, { f: 690, a: 0.05 }, { f: 896, a: 0.1 }, { f: 1592, a: 0.14 }, { f: 1602, a: 0.05 }];
// continuous-velocity camera path: cubic Hermite through the keyframes (monotone-safe), so the camera never stops dead at a key.
const kv = (k) => [...k.pos, ...k.look, k.fov, k.roll || 0];
const camBase = (K, f) => {
  const n = K.length; if (f <= K[0].f) return kv(K[0]); if (f >= K[n - 1].f) return kv(K[n - 1]);
  let i = 0; while (f > K[i + 1].f) i++;
  const a = kv(K[i]), b = kv(K[i + 1]), dt = K[i + 1].f - K[i].f, t = (f - K[i].f) / dt, sC = a.map((v, j) => (b[j] - v) / dt);
  const m0 = i > 0 ? (() => { const p = kv(K[i - 1]), d = K[i].f - K[i - 1].f; return a.map((v, j) => { const sP = (v - p[j]) / d; return sP * sC[j] <= 0 ? 0 : 0.5 * (sP + sC[j]); }); })() : sC.map((v) => v * 0.3);
  const m1 = i + 2 < n ? (() => { const x = kv(K[i + 2]), d = K[i + 2].f - K[i + 1].f; return b.map((v, j) => { const sN = (x[j] - v) / d; return sN * sC[j] <= 0 ? 0 : 0.5 * (sC[j] + sN); }); })() : sC.map((v) => v * 0.3);
  const t2 = t * t, t3 = t2 * t, h00 = 2 * t3 - 3 * t2 + 1, h10 = t3 - 2 * t2 + t, h01 = -2 * t3 + 3 * t2, h11 = t3 - t2;
  return a.map((v, j) => h00 * v + h10 * dt * m0[j] + h01 * b[j] + h11 * dt * m1[j]);
};
export const camAt = (f) => {
  const S = shotAt(f), K = CAMS[S.id], v = camBase(K, f);
  const c = { pos: v.slice(0, 3), look: v.slice(3, 6), fov: v[6], roll: v[7] };
  // gentle handheld life (smooth, low frequency)
  const hh = (s, p) => Math.sin(f * 0.031 * s + p) + 0.6 * Math.sin(f * 0.073 * s + p * 2.1), D = dist(c.pos, c.look), am = 0.006 * Math.min(D, 12);
  c.pos = [c.pos[0] + hh(1, 0.3) * am, c.pos[1] + hh(1.3, 1.7) * am * 0.7, c.pos[2] + hh(0.8, 3.1) * am * 0.6];
  c.look = [c.look[0] + hh(0.9, 2.2) * am * 0.5, c.look[1] + hh(1.1, 0.4) * am * 0.5, c.look[2]];
  c.roll += 0.3 * hh(0.7, 2.2);
  for (const k of KICKS) { const d = f - k.f; if (d >= 0 && d < 7) { const s = (d % 2 ? -1 : 1) * k.a * (1 - d / 7); c.look = [c.look[0] + s * 1.2, c.look[1] + s * 2, c.look[2]]; c.roll += s * 18; } }
  if (f > 1500 && f < 1592) { const r = 0.012 * smooth(ramp(f, 1500, 1580)); c.look = [c.look[0] + Math.sin(f * 2.1) * r * 4, c.look[1] + Math.cos(f * 2.7) * r * 4, c.look[2]]; }
  if (f > 1380 && f < 1463) { const r = 0.006 * smooth(ramp(f, 1380, 1460)); c.look = [c.look[0] + Math.sin(f * 2.1) * r * 4, c.look[1] + Math.cos(f * 2.7) * r * 4, c.look[2]]; }
  c.flash = f >= 1592 && f < 1597 ? 0.3 * (1 - (f - 1592) / 5) : 0;
  c.shadowAt = c.look; return c;
};

// ---------- bacterium + world states ----------
const bacFace = (f) => {
  const bl = (p) => blinkF(f, 9, p);
  if (f < 402) return face('neutral', 'neutral', 0);
  if (f < 472) return bl(face('neutral', 'worry', smooth(ramp(f, 420, 450)), [-0.6, 0.1]));
  if (f < 613) return bl(face('worry', 'panic', smooth(ramp(f, 472, 540)), [-0.5, 0.1]));
  if (f < 806) return face('worry', 'panic', 1, [-0.4, -0.7], { sp: 0 });
  if (f < 890) return face('panic', 'worry', 0, [-0.2, -0.8]);
  if (f < 949) return face('shock', 'ouch', smooth(ramp(f, 893, 925)), [0, -0.6]);
  if (f < 1100) return face('ouch', 'sick', smooth(ramp(f, 1020, 1090)), [0, 0]);
  if (f < 1310) return face('sick', 'dizzy', smooth(ramp(f, 1150, 1230)), [0, 0], { sp: f * 0.2 });
  if (f < 1463) return face('dizzy', 'bulge', smooth(ramp(f, 1390, 1450)), [0, 0], { sp: f * 0.25 });
  if (f < 1592) return face('bulge', 'bulge', 0, [Math.sin(f * 0.4) * 0.3, 0], { sweat: 1 + Math.sin(f * 0.2) });
  return face('shock', 'shock', 0);
};
export const worldAt = (f) => {
  const W = {};
  W.hero = heroAt(f);
  const big = f >= 1833;
  // bacterium
  const inView = f >= 402 && f < 1613;
  const opaBase = f < 806 ? 1 : f < 949 ? lerp(1, 0.55, smooth(ramp(f, 880, 900))) : f < 1093 ? 0.5 : f < 1309 ? 0.32 : f < 1592 ? lerp(0.42, 0.62, smooth(ramp(f, 1309, 1340))) : 1;
  W.bac = { on: inView, yaw: 0, tilt: 0.03 * Math.sin(f * 0.04), face: bacFace(f), sw: f < 1338 ? 1 : lerp(1, 1.34, smooth(ramp(f, 1338, 1580))) + (f > 1500 ? 0.02 * Math.sin(f * 1.2) : 0), opa: opaBase,
    shake: f >= 893 && f < 910 ? 0.06 * (1 - (f - 893) / 17) : f > 1480 && f < 1592 ? 0.03 + 0.05 * smooth(ramp(f, 1480, 1590)) : 0, gone: f >= 1592,
    hole: f >= 896 ? smooth(ramp(f, 896, 912)) * (f < 1592 ? 1 : 0) : 0, interior: f >= 880 && f < 1592 ? 1 : (f >= 402 && f < 880 ? 0.0 : 0), hijack: ramp(f, 1110, 1235), vdna: f < 1062 ? 0 : smooth(ramp(f, 1062, 1100)), factory: smooth(ramp(f, 1244, 1292)) * (f < 1592 ? 1 : 0) };
  if (f >= 1592) W.bac.interior = 0;
  W.extras = f >= 402 && f < 1833;
  const dnaOn = f >= 990 && f < 1075; W.dna = dnaOn ? { on: true, k: smooth(ramp(f, 996, 1062)), origin: [HX, TOP, BAC[2]], headY: 0.96 + 0.78 * lerp(1, 0.5, smooth(ramp(f, 1000, 1062))) } : null;
  if (f >= 1062 && f < 1093) W.dna = { on: true, k: 1, origin: [HX, TOP, BAC[2]], headY: 1.35 };
  W.swarm = f >= 1262 && f < 1833 ? { mode: 'seek' } : (f >= 1833 ? { mode: 'orbit', n: 300, c: [0, 0.6, 0] } : null);
  W.shield = f < 167 ? { k: smooth(ramp(f, 38, 70)), pos: [0, 0.4, 0], flare: f > 98 && f < 130 ? Math.sin(Math.PI * (f - 98) / 32) : 0 } : null;
  W.bad = f >= 248 && f < 335 ? (() => { const k = smooth(ramp(f, 252, 298)); return { on: f < 330, pos: f < 300 ? [lerp(-9.5, -5.0, k), lerp(3.6, 1.0, k), lerp(-3.6, -1.6, k)] : [lerp(-5.0, -9, ramp(f, 300, 330)), lerp(1.0, 4.5, ramp(f, 300, 330)), -2], s: f < 320 ? 1 : 1 - ramp(f, 320, 330) }; })() : null;
  W.cell = f >= 248 && f < 402 ? { on: true, pos: [-3.2, 0.2, -1.5], squash: f >= 298 && f < 340 ? Math.exp(-(f - 298) / 12) : 0,
    face: f < 290 ? face('neutral', 'worry', smooth(ramp(f, 258, 288)), [-0.8, 0.2]) : f < 305 ? face('shock', 'shock', 0) : f < 345 ? face('ouch', 'worry', smooth(ramp(f, 305, 345)), [0.5, 0]) : f < 372 ? face('worry', 'relief', smooth(ramp(f, 345, 370)), [0.8, 0]) : face('relief', 'smile', smooth(ramp(f, 372, 395)), [0.8, 0]) } : null;
  W.reticle = f >= 446 && f < 507 ? { k: 1, pos: B_(0, 0, 3), s: lerp(7.5, 4.6, smooth(ramp(f, 446, 472))) * (f > 472 ? 1 - 0.06 * Math.sin(Math.PI * ramp(f, 472, 486)) : 1), spin: f < 472 ? 1 : 0 } : null;
  return W;
};

// ---------- lens ----------
export const dofAt = (f) => {
  const S = shotAt(f), C = camAt(f), H = heroAt(f);
  const hc = [H.pos[0], H.pos[1] + 2.0 * (H.s || 1), H.pos[2]];
  switch (S.id) {
    case 'hook': return { focus: dist(C.pos, [0, 0.8, 0]), cinf: lerp(9, 6, ramp(f, 0, 37)) };
    case 'guard': return { focus: dist(C.pos, [0, 0.4, 0]), cinf: 5 };
    case 'name': return { focus: dist(C.pos, [0, 0.5, 0]), cinf: 9 };
    case 'diff': return { focus: dist(C.pos, f < 300 ? [-3.2, 0.2, -1.5] : [H.pos[0], 0.4, H.pos[2]]), cinf: 6 };
    case 'target': return { focus: f < 440 ? dist(C.pos, [0, 0.5, 0]) : lerp(dist(C.pos, [0, 0.5, 0]), dist(C.pos, BAC), smooth(ramp(f, 440, 475))), cinf: 7 };
    case 'scary': return { focus: dist(C.pos, [0, 0.8, 0]), cinf: 10 };
    case 'attach': return { focus: dist(C.pos, [HX, TOP + 0.6, BAC[2]]), cinf: 8 };
    case 'pierce': return { focus: dist(C.pos, [HX, TOP + 0.1, BAC[2]]), cinf: 9 };
    case 'inject': return { focus: dist(C.pos, [HX, f < 1010 ? TOP : BAC[1] + 0.5, BAC[2]]), cinf: 6 };
    case 'takeover': return { focus: dist(C.pos, B_(-0.8, -0.2, -0.3)), cinf: 6 };
    case 'produce': return { focus: dist(C.pos, BAC), cinf: 5 };
    case 'burst': return { focus: dist(C.pos, BAC), cinf: f < 1592 ? 8 : 4 };
    case 'out': return { focus: lerp(14, 40, smooth(ramp(f, 1613, 1772))), cinf: 4 };
    case 'teaser': return { focus: dist(C.pos, [0, 0.8, 0]), cinf: 11 };
    default: return { focus: dist(C.pos, [0, 0.4, 0]), cinf: 4 };
  }
};

// ---------- 2D card: the viewer (a person) in the last shot ----------
const POSE = [[1833, 1866, { expr: 'curious', L: 'hang', R: 'hang', look: 0.6, lookY: 0 }], [1867, 1899, { expr: 'worry', L: 'hang', R: 'hang', look: 0.2, lookY: 0.3 }], [1900, 1925, { expr: 'gasp', L: 'up', R: 'up', look: 0, lookY: 0.2 }], [1926, 1951, { expr: 'awe', L: 'cheek', R: 'cheek', look: 0.3, lookY: 0.2 }]];
export const actorsAt = (f, T) => {
  if (f < 1833) return [];
  const P_ = POSE.find((p) => Math.round(f) >= p[0] && Math.round(f) <= p[1]) || POSE[POSE.length - 1], o = P_[2], L = lightFor(shotAt(f), f);
  const opts = { expr: o.expr, L: o.L, R: o.R, look: o.look, lookY: o.lookY, step: 0.01, blink: blinkAt(f, 7) < 1 ? 0.6 : 0, bob: q(0.006 * Math.sin(f * 0.11), 3), tilt: q(1.5 * Math.sin(f * 0.05), 1) };
  return [{ key: 'you' + JSON.stringify(opts), draw: (pp) => T.stickmanFront(pp, { ...opts, role: 'civA' }), x: -1.0, y: FL, z: 0, s: 1.0, tint: L.tint, blob: true, shadow: false, order: 3 }];
};
export const chars3dAt = () => [];
export const fxAt = () => [];

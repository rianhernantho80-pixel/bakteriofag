import * as THREE from './lib/three.module.js';
import * as T from './toon.js';
import * as P from './paint.js';
import { makeChar } from './char3d.js';
import * as ST from './story.js';
import { SHOTS, TOTAL, shotAt, camAt, dofAt, LIGHTS, lightFor, actorsAt, worldAt, fxAt } from './story.js';

const SC = window.SCALE || 1;
const W = Math.round(1080 * SC), H = Math.round(1920 * SC);
const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true });
renderer.setPixelRatio(1); renderer.setSize(W, H, false);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NoToneMapping;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(40, W / H, 0.08, 1500);

const rx = (a) => a * Math.PI / 180;

// ---------- materials ----------
const grad = (() => { const n = 64, d = new Uint8Array(n * 4); for (let i = 0; i < n; i++) { const u = i / (n - 1), v = Math.round(255 * (0.16 + 0.84 * Math.pow(u, 0.8))); d.set([v, v, v, 255], i * 4); } const t = new THREE.DataTexture(d, n, 1); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; })();
const toon = (opts) => new THREE.MeshToonMaterial({ gradientMap: grad, ...opts });
const texM = (c, rx_ = 1, ry_ = 1, color = '#ffffff') => toon({ map: P.tex(c, rx_, ry_), color });
const M = {
  plank: texM(P.planks(1), 1, 6), beam: texM(P.beam(2), 1, 2), beamDark: texM(P.beam(3, [28, 36, 30]), 1, 2),
  rot: texM(P.rotten(4), 1, 1), rotB: texM(P.rotten(14), 1, 1),
  stone: texM(P.stone(4), 1, 1), stoneMoss: texM(P.mossy(P.stone(4), 5, 1.2), 1, 1),
  grass: texM(P.grass(6), 40, 40), dirt: texM(P.dirt(7), 6, 30), plaster: texM(P.plaster(8), 1, 1), plaster2: texM(P.plaster(18, 28), 1, 1),
  roof: texM(P.roof(9), 2, 2), marble: texM(P.marble(10), 1, 1), marbleTop: toon({ color: '#ece2cf' }),
  trunk: toon({ color: '#6a4a32' }), cypress: toon({ color: '#3f6b36' }), pine: toon({ color: '#5c8a3c' }), bush: toon({ color: '#6c9a42' }),
  hill: toon({ color: '#7aa64c' }), hillFar: toon({ color: '#86ad60' }), mount: toon({ color: '#8fa7b8' }), snow: toon({ color: '#f4f6fa' }),
  iron: toon({ color: '#5c5a57' }), bronze: toon({ color: '#b08a4a' }), wood: toon({ color: '#7a5434' }), door: toon({ color: '#5a3a24' }),
  window: toon({ color: '#2b2430' }), red: toon({ color: '#b8282b' }),
};
M.banner = new THREE.MeshToonMaterial({ gradientMap: grad, map: P.tex(P.banner()), alphaTest: 0.5, side: THREE.DoubleSide });
// helmet
const helmetIn = P.tex(P.helmetInside()); helmetIn.wrapS = helmetIn.wrapT = THREE.ClampToEdgeWrapping;
M.helmIn = new THREE.MeshToonMaterial({ gradientMap: grad, map: helmetIn, side: THREE.BackSide });
M.helmOut = toon({ color: '#8f8a7e' });

// ---------- ink / normal-depth contract ----------
const NOINK = 'noink'; // userData flag: never outlined (cards, fx, water handled specially)
const ndMat = new THREE.ShaderMaterial({
  vertexShader: `varying vec3 vN; varying float vD; void main(){ vN = normalize(normalMatrix*normal); vec4 mv = modelViewMatrix*vec4(position,1.); vD = -mv.z; gl_Position = projectionMatrix*mv; }`,
  fragmentShader: `varying vec3 vN; varying float vD; void main(){ vec3 n = normalize(vN); if(!gl_FrontFacing) n = -n; gl_FragColor = vec4(n*.5+.5, vD); }`,
  side: THREE.DoubleSide,
});
const cardNd = (map) => new THREE.ShaderMaterial({
  uniforms: { map: { value: map } },
  vertexShader: `varying vec2 vUv; varying float vD; void main(){ vUv=uv; vec4 mv = modelViewMatrix*vec4(position,1.); vD=-mv.z; gl_Position=projectionMatrix*mv; }`,
  fragmentShader: `uniform sampler2D map; varying vec2 vUv; varying float vD; void main(){ if(texture2D(map,vUv).a<.5) discard; gl_FragColor=vec4(0.,0.,0.,vD); }`,
  side: THREE.DoubleSide,
});
const waterNd = new THREE.ShaderMaterial({
  vertexShader: `varying float vD; void main(){ vec4 mv = modelViewMatrix*vec4(position,1.); vD=-mv.z; gl_Position=projectionMatrix*mv; }`,
  fragmentShader: `varying float vD; void main(){ gl_FragColor=vec4(.5,1.,.5,vD); }`,
});

// ---------- helpers ----------
const add = (geo, mat, x = 0, y = 0, z = 0, parent = scene, opts = {}) => {
  const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = opts.cast ?? true; m.receiveShadow = true; parent.add(m); return m;
};
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const uvScale = (geo, su, sv) => { const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv); return geo; };
/** box with world-scaled UVs per face (texel density 1 tile per `t` metres) */
const tbox = (w, h, d, t = 2) => {
  const g = box(w, h, d), uv = g.attributes.uv;
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) { const i = f * 4 + k; uv.setXY(i, uv.getX(i) * dims[f][0] / t, uv.getY(i) * dims[f][1] / t); }
  return g;
};

// ---------- sky ----------
const skyU = { top: { value: new THREE.Color() }, hor: { value: new THREE.Color() }, sunDir: { value: new THREE.Vector3() }, sunCol: { value: new THREE.Color() }, sunSize: { value: 0 }, bot: { value: new THREE.Color() } };
const sky = new THREE.Mesh(new THREE.SphereGeometry(1200, 32, 16), new THREE.ShaderMaterial({
  uniforms: skyU, side: THREE.BackSide, depthWrite: false, fog: false,
  vertexShader: `varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader: `uniform vec3 top, hor, bot, sunDir, sunCol; uniform float sunSize; varying vec3 vP;
    void main(){ float h = clamp(vP.y,0.,1.); vec3 c = mix(hor, top, pow(h, .55)); if(vP.y<0.) c = mix(hor, bot, pow(clamp(-vP.y*1.6,0.,1.), .7));
      float s = dot(normalize(vP), normalize(sunDir)); c += sunCol * (smoothstep(1.-sunSize, 1.-sunSize*.6, s) + .35*pow(max(s,0.), 24.)*step(.001,sunSize));
      gl_FragColor = vec4(c,1.); }`,
}));
sky.userData.sky = true; scene.add(sky);

// ---------- lights ----------
const hemi = new THREE.HemisphereLight('#ffffff', '#ffffff', 1); scene.add(hemi);
const sun = new THREE.DirectionalLight('#ffffff', 2); sun.castShadow = true;
sun.shadow.mapSize.set(SC > 1.5 ? 4096 : 3072, SC > 1.5 ? 4096 : 3072); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03; sun.shadow.radius = 2;
scene.add(sun); scene.add(sun.target);
scene.fog = new THREE.Fog('#ffffff', 40, 600);

const DECK = -9999; // no ground blobs under characters (open water)
const clouds = [];
// ---------- world: inside the body (microscopic). y up, floor = tissue at y = -1.4 ----------
const world = new THREE.Group(); scene.add(world);
const cvs = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
const R_ = P.rng(31), rnd = (a, b) => a + (b - a) * R_();
const sm_ = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
const lerp_ = (a, b, t) => a + (b - a) * t;
const FLOOR_Y = -1.4;
const BAC_C = [9, 0.8, -15];
// instanced meshes need their own normal/depth material (the default one ignores instanceMatrix)
const ndInst = new THREE.ShaderMaterial({
  vertexShader: `varying vec3 vN; varying float vD; void main(){ mat4 im = instanceMatrix; vN = normalize(normalMatrix*mat3(im)*normal); vec4 mv = modelViewMatrix*im*vec4(position,1.); vD = -mv.z; gl_Position = projectionMatrix*mv; }`,
  fragmentShader: `varying vec3 vN; varying float vD; void main(){ vec3 n = normalize(vN); if(!gl_FrontFacing) n = -n; gl_FragColor = vec4(n*.5+.5, vD); }`, side: THREE.DoubleSide });
const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), _e = new THREE.Euler(), _c = new THREE.Color(), _up = new THREE.Vector3(0, 1, 0), _d = new THREE.Vector3();
const glowTex = (() => { const [c, g] = cvs(128, 128); const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(255,255,255,.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); return P.tex(c); })();
const halos = [];
const halo = (color, size, parent = scene) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: glowTex, color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); m.scale.setScalar(size); m.userData.ndSkip = true; m.renderOrder = 6; parent.add(m); halos.push(m); return m; };

// ---------- faces (canvas decals, redrawn when the expression changes) ----------
function drawFace(g, w, h, p) {
  g.clearRect(0, 0, w, h); g.lineCap = 'round'; g.lineJoin = 'round';
  const er = h * 0.2 * (p.es || 1), ey = h * 0.4, ex = w * 0.23, eo = Math.max(0.06, p.eo ?? 1), lw = h * 0.034;
  for (const s of [-1, 1]) {
    const cx = w / 2 + s * ex, cy = ey;
    g.fillStyle = '#fff'; g.strokeStyle = '#1a1226'; g.lineWidth = lw; g.beginPath(); g.ellipse(cx, cy, er * 0.84, er * eo, 0, 0, 7); g.fill(); g.stroke();
    if (p.spiral) { g.strokeStyle = '#1a1226'; g.lineWidth = lw * 0.6; g.beginPath(); for (let a = 0; a < 18; a += 0.3) { const rad = er * 0.05 * a; g.lineTo(cx + Math.cos(a * (s > 0 ? 1 : -1) + p.sp) * rad * 0.9, cy + Math.sin(a * (s > 0 ? 1 : -1) + p.sp) * rad * 0.9 * eo); } g.stroke(); }
    else {
      const pr = er * 0.44 * (p.pr || 1), px = cx + (p.px || 0) * er * 0.38, py = cy + (p.py || 0) * er * 0.4 * Math.min(1, eo);
      g.fillStyle = '#1a1226'; g.beginPath(); g.arc(px, py, pr, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(px - pr * 0.32, py - pr * 0.36, pr * 0.3, 0, 7); g.fill();
    }
    const by = cy - er * eo - h * 0.05 - (p.bh || 0) * h * 0.07, ba = p.ba || 0;   // ba>0 angry (inner end down), ba<0 worried
    g.strokeStyle = '#1a1226'; g.lineWidth = lw * 1.5; g.beginPath(); g.moveTo(cx - s * er * 0.8, by + ba * er * 0.55); g.lineTo(cx + s * er * 0.8, by - ba * er * 0.55); g.stroke();
    if (p.blush) { g.fillStyle = `rgba(255,90,120,${0.45 * p.blush})`; g.beginPath(); g.ellipse(cx + s * er * 0.2, cy + er * 1.15, er * 0.55, er * 0.3, 0, 0, 7); g.fill(); }
  }
  const mx = w / 2, my = h * 0.78, mw = w * (p.mw || 0.18), o = p.mo || 0, c = p.mc ?? 0.4;
  g.strokeStyle = '#1a1226'; g.fillStyle = '#4a0f2a'; g.lineWidth = lw * 1.2;
  g.beginPath(); g.moveTo(mx - mw, my); g.quadraticCurveTo(mx, my + c * h * 0.18 - o * h * 0.02, mx + mw, my);
  if (o > 0.04) { g.quadraticCurveTo(mx, my + c * h * 0.1 + o * h * 0.4, mx - mw, my); g.fill(); }
  g.stroke();
  if (p.sweat) { g.fillStyle = '#9fe4ff'; g.strokeStyle = '#1a1226'; g.lineWidth = lw * 0.6; const sx = w * 0.84, sy = h * 0.2 + p.sweat * h * 0.05; g.beginPath(); g.moveTo(sx, sy - h * 0.1); g.quadraticCurveTo(sx + h * 0.08, sy + h * 0.03, sx, sy + h * 0.06); g.quadraticCurveTo(sx - h * 0.08, sy + h * 0.03, sx, sy - h * 0.1); g.fill(); g.stroke(); }
}
function mkFace(w, h) {
  const [c, g] = cvs(w, h), tex = P.tex(c); tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping; let key = '';
  return { c, tex, set(p) { const k = JSON.stringify(p); if (k === key) return; key = k; drawFace(g, w, h, p); tex.needsUpdate = true; } };
}
const faceMat = (F) => new THREE.MeshBasicMaterial({ map: F.tex, transparent: true, depthWrite: false, fog: false });
const curvedFace = (w, h, R, F) => { const geo = new THREE.PlaneGeometry(w, h, 14, 10), pos = geo.attributes.position; for (let i = 0; i < pos.count; i++) pos.setZ(i, Math.sqrt(Math.max(0.01, R * R - pos.getY(i) ** 2)) - R); const m = new THREE.Mesh(geo, faceMat(F)); m.userData.ndSkip = true; m.renderOrder = 4; return m; };

// ---------- tissue floor, villi, red blood cells, dust ----------
const tissueTex = (() => { const [c, g] = cvs(1536, 1536), r = P.rng(8); g.scale(3, 3); g.fillStyle = '#e9768f'; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 110; i++) { g.fillStyle = `rgba(${200 + r() * 40},${90 + r() * 40},${120 + r() * 40},${0.25 + r() * 0.3})`; g.beginPath(); g.ellipse(r() * 512, r() * 512, 20 + r() * 50, 14 + r() * 36, r() * 3, 0, 7); g.fill(); }
  g.strokeStyle = 'rgba(120,30,60,.35)'; g.lineWidth = 4; g.lineCap = 'round';
  for (let i = 0; i < 18; i++) { let x = r() * 512, y = r() * 512; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 6; k++) { x += (r() - 0.5) * 90; y += (r() - 0.5) * 90; g.lineTo(x, y); } g.stroke(); }
  for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(255,200,215,${0.2 + r() * 0.3})`; g.beginPath(); g.arc(r() * 512, r() * 512, 2 + r() * 5, 0, 7); g.fill(); }
  return c; })();
const floorM = texM(tissueTex, 30, 30);
const floor = add(new THREE.PlaneGeometry(600, 600), floorM, 0, FLOOR_Y, -80, world, { cast: false }); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true;
const VIL_N = 150, villi = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 32, 16, 0, 7, 0, Math.PI / 2), toon({ color: '#ffffff' }), VIL_N); villi.userData.nd = ndInst; villi.castShadow = false; villi.receiveShadow = true; villi.frustumCulled = false; world.add(villi);
for (let i = 0; i < VIL_N; i++) {
  let x, z; do { x = rnd(-40, 46); z = rnd(-85, 14); } while ((Math.abs(x) < 6 && z > -5) || (Math.hypot(x - BAC_C[0], z - BAC_C[2]) < 9));
  const s = rnd(0.8, 3.2); _p.set(x, FLOOR_Y, z); _q.setFromEuler(_e.set(0, rnd(0, 6), 0)); _s.set(s, s * rnd(0.5, 1.1), s); _m4.compose(_p, _q, _s); villi.setMatrixAt(i, _m4);
  villi.setColorAt(i, _c.setHSL(0.96 + rnd(-0.03, 0.03), 0.55 + rnd(-0.1, 0.15), 0.62 + rnd(-0.08, 0.1)));
}
villi.instanceMatrix.needsUpdate = true; villi.instanceColor.needsUpdate = true;
const RBC_N = 48, rbcGeo = (() => { const pts = [], N = 28, yy = (x) => 0.5 * Math.sqrt(Math.max(0, 1 - x * x)) * (0.2072 + 2.0026 * x * x - 1.1228 * x ** 4) * 0.95;
  for (let i = 0; i <= N; i++) { const x = i / N; pts.push(new THREE.Vector2(Math.max(0.0001, x), -yy(x))); } for (let i = N; i >= 0; i--) { const x = i / N; pts.push(new THREE.Vector2(Math.max(0.0001, x), yy(x))); }
  const g = new THREE.LatheGeometry(pts, 48); g.computeVertexNormals(); return g; })();
const rbc = new THREE.InstancedMesh(rbcGeo, toon({ color: '#ffffff', side: THREE.DoubleSide }), RBC_N); rbc.userData.nd = ndInst; rbc.frustumCulled = false; rbc.castShadow = false; world.add(rbc);
const RB = Array.from({ length: RBC_N }, (_, i) => ({ x: rnd(-24, 30), y: rnd(-0.4, 14), z: rnd(-70, 10), s: rnd(0.5, 1.2), a: rnd(0, 6), w: rnd(0.2, 0.7), ph: rnd(0, 6) }));
RB.forEach((b, i) => rbc.setColorAt(i, _c.set('#e63550').offsetHSL(rnd(-0.02, 0.02), 0, rnd(-0.06, 0.06)))); rbc.instanceColor.needsUpdate = true;
const DUST_N = 240, dust = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshBasicMaterial({ color: '#ffe3f0', transparent: true, opacity: 0.7, fog: true }), DUST_N);
dust.userData.ndSkip = true; dust.frustumCulled = false; scene.add(dust);
const DU = Array.from({ length: DUST_N }, () => ({ x: R_(), y: R_(), z: R_(), s: rnd(0.015, 0.06), ph: rnd(0, 6) }));
function envFrame(f, cam, L) {
  for (let i = 0; i < RBC_N; i++) { const b = RB[i]; _p.set(b.x + Math.sin(f * 0.01 * b.w + b.ph) * 1.2, b.y + Math.sin(f * 0.013 + b.ph) * 0.6 + f * 0.003, b.z + f * 0.004); _q.setFromEuler(_e.set(f * 0.006 * b.w + b.a, b.a, f * 0.004 + b.ph)); _s.setScalar(b.s); _m4.compose(_p, _q, _s); rbc.setMatrixAt(i, _m4); }
  rbc.instanceMatrix.needsUpdate = true;
  const BOX = 30;
  for (let i = 0; i < DUST_N; i++) { const d = DU[i];
    const x = (((d.x * BOX + Math.sin(f * 0.02 + d.ph) * 0.6 - cam.position.x) % BOX) + BOX) % BOX - BOX / 2 + cam.position.x;
    const y = (((d.y * BOX + f * 0.012 - cam.position.y) % BOX) + BOX) % BOX - BOX / 2 + cam.position.y;
    const z = (((d.z * BOX - cam.position.z) % BOX) + BOX) % BOX - BOX / 2 + cam.position.z;
    _p.set(x, y, z); _q.identity(); _s.setScalar(d.s); _m4.compose(_p, _q, _s); dust.setMatrixAt(i, _m4); }
  dust.instanceMatrix.needsUpdate = true;
}

// ---------- the phage (hero) ----------
const PH = { head: toon({ color: '#8be04e' }), headD: toon({ color: '#5fbf3a' }), sheath: toon({ color: '#2ec4b6' }), ring: toon({ color: '#1b9a95' }), collar: toon({ color: '#ffd23a' }), base: toon({ color: '#ff7a59' }), leg: toon({ color: '#ffb02e' }), needle: toon({ color: '#e8eef5' }) };
const heroFace = mkFace(1024, 800);
// rounded icosahedral capsid: smooth soft-max of the 20 face planes, welded vertices, smooth normals
function capsidGeo(r = 0.64, ys = 1.2, detail = 14, p = 26) {
  const g0 = new THREE.IcosahedronGeometry(1, detail), P0 = g0.attributes.position, ico = new THREE.IcosahedronGeometry(1, 0).attributes.position;
  const N = []; for (let i = 0; i < ico.count; i += 3) { const a = new THREE.Vector3().fromBufferAttribute(ico, i), b = new THREE.Vector3().fromBufferAttribute(ico, i + 1), c = new THREE.Vector3().fromBufferAttribute(ico, i + 2); N.push(a.add(b).add(c).normalize()); }
  const map = new Map(), pos = [], idx = [], d = new THREE.Vector3();
  for (let i = 0; i < P0.count; i++) {
    d.fromBufferAttribute(P0, i).normalize(); const key = Math.round(d.x * 1e4) + ',' + Math.round(d.y * 1e4) + ',' + Math.round(d.z * 1e4); let id = map.get(key);
    if (id === undefined) { let sm = 0; for (const n of N) sm += Math.pow(Math.max(0, d.dot(n)), p); sm = Math.pow(sm, 1 / p); const rr = 0.88 * r / sm; pos.push(d.x * rr, d.y * rr * ys, d.z * rr); id = pos.length / 3 - 1; map.set(key, id); }
    idx.push(id);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
const PH2 = { collar2: toon({ color: '#f2a516' }), joint: toon({ color: '#e8800f' }), foot: toon({ color: '#ffc23a' }), hub: toon({ color: '#ff7a4a' }) };
const wrapFace = (w, h, R, ys, F) => { const geo = new THREE.PlaneGeometry(w, h, 40, 30), pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) { const ax = pos.getX(i) / R, ay = pos.getY(i) / (R * ys); pos.setXYZ(i, R * Math.sin(ax) * Math.cos(ay), ys * R * Math.sin(ay), R * Math.cos(ax) * Math.cos(ay)); }
  geo.computeVertexNormals(); const m = new THREE.Mesh(geo, faceMat(F)); m.userData.ndSkip = true; m.renderOrder = 4; return m; };
function makePhage() {
  const g = new THREE.Group(); world.add(g);
  const body = new THREE.Group(); g.add(body);
  const sheathG = new THREE.Group(); sheathG.position.y = 0.3; body.add(sheathG);
  add(new THREE.CylinderGeometry(0.15, 0.15, 1.1, 40), PH.sheath, 0, 0.55, 0, sheathG, { cast: false });
  for (let i = 0; i < 10; i++) add(new THREE.TorusGeometry(0.158, 0.03, 16, 48), PH.ring, 0, 0.05 + i * 0.111, 0, sheathG, { cast: false }).rotation.x = Math.PI / 2;
  const collar = add(new THREE.CylinderGeometry(0.34, 0.2, 0.2, 48), PH.collar, 0, 1.5, 0, body, { cast: false });
  add(new THREE.TorusGeometry(0.335, 0.03, 14, 64), PH2.collar2, 0, 0.1, 0, collar, { cast: false }).rotation.x = Math.PI / 2;
  const headG = new THREE.Group(); body.add(headG);
  const head = add(capsidGeo(0.64, 1.2, 14, 26), PH.head, 0, 0, 0, headG); head.rotation.y = 0.3; head.receiveShadow = false;
  const face = wrapFace(1.2, 0.96, 0.71, 1.2, heroFace); face.position.set(0, 0.02, 0); headG.add(face);
  const base = add(new THREE.CylinderGeometry(0.34, 0.3, 0.14, 6), PH.base, 0, 0.3, 0, body, { cast: false });
  for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; add(new THREE.SphereGeometry(0.065, 20, 14), PH.base, Math.cos(a) * 0.33, 0, Math.sin(a) * 0.33, base, { cast: false }); }
  add(new THREE.SphereGeometry(0.13, 24, 16), PH2.hub, 0, -0.07, 0, base, { cast: false });
  const needle = add(new THREE.CylinderGeometry(0.035, 0.012, 1.5, 20), PH.needle, 0, 0, 0, g, { cast: false });
  const legs = [];
  for (let k = 0; k < 6; k++) {
    const piv = new THREE.Group(); piv.position.y = 0.33; piv.rotation.y = k * Math.PI / 3 + 0.2; body.add(piv);
    const up = new THREE.Group(); up.position.x = 0.22; piv.add(up);
    add(new THREE.SphereGeometry(0.058, 16, 12), PH2.joint, 0, 0, 0, up, { cast: false });
    add(new THREE.CylinderGeometry(0.036, 0.046, 0.5, 18), PH.leg, 0, -0.25, 0, up, { cast: false });
    const lo = new THREE.Group(); lo.position.y = -0.5; up.add(lo);
    add(new THREE.SphereGeometry(0.058, 16, 12), PH2.joint, 0, 0, 0, lo, { cast: false });
    add(new THREE.CylinderGeometry(0.03, 0.036, 0.5, 18), PH.leg, 0, -0.25, 0, lo, { cast: false });
    const ft = add(new THREE.SphereGeometry(0.085, 24, 16), PH2.foot, 0, -0.5, 0, lo, { cast: false }); ft.scale.set(1, 0.8, 1.25);
    legs.push({ piv, up, lo, k });
  }
  g.userData = { body, sheathG, collar, headG, face, needle, legs, base };
  return g;
}

const hero = makePhage();
const clampN = (x, a, b) => Math.max(a, Math.min(b, x));
function poseHero(h, f) {
  const u = hero.userData;
  hero.visible = !!(h && h.on); if (!hero.visible) return;
  hero.position.set(...h.pos); hero.rotation.set(h.rx || 0, h.ry || 0, h.rz || 0, 'YXZ'); hero.scale.setScalar(h.s || 1);
  const c = h.c || 0, sh = lerp_(1.1, 0.46, c), hs = h.hs ?? 1;
  // ---- follow-through: sample the hero's recent past (pure function of f) -> velocity / lag / squash-stretch
  const A = ST.heroAt(f - 2), B2 = ST.heroAt(f - 5), C3 = ST.heroAt(f - 9), ok = A.on && B2.on && C3.on;
  let ox = 0, oy = 0, oz = 0, vy = 0, ay = 0;
  if (ok) {
    const fx = 0.45 * A.pos[0] + 0.3 * B2.pos[0] + 0.25 * C3.pos[0], fy = 0.45 * A.pos[1] + 0.3 * B2.pos[1] + 0.25 * C3.pos[1], fz = 0.45 * A.pos[2] + 0.3 * B2.pos[2] + 0.25 * C3.pos[2];
    ox = h.pos[0] - fx; oy = h.pos[1] - fy; oz = h.pos[2] - fz;
    if (Math.hypot(ox, oy, oz) > 2.5) ox = oy = oz = 0;
    vy = (h.pos[1] - A.pos[1]) / 2; ay = h.pos[1] - 2 * A.pos[1] + B2.pos[1] * 1 - (B2.pos[1] - A.pos[1]) * 0; ay = (h.pos[1] - 2 * A.pos[1] + C3.pos[1]) * 0.5;
    if (Math.abs(vy) > 0.5) vy = 0;
  }
  const ry = h.ry || 0, cs = Math.cos(ry), sn = Math.sin(ry), lx = ox * cs - oz * sn, lz = ox * sn + oz * cs;
  const stretch = clampN(Math.abs(vy) * 1.1, 0, 0.2), squash = clampN(ay * 5, 0, 0.24) + clampN(-ay * 2, 0, 0.08);
  const sy = 1 + stretch - squash, sxz = 1 / Math.sqrt(sy);
  const br = 1 + 0.014 * Math.sin(f * 0.11);
  u.body.scale.set(sxz, sy, sxz);
  u.sheathG.scale.set(1 + 0.5 * c, sh / 1.1, 1 + 0.5 * c); u.sheathG.position.y = 0.3;
  u.collar.position.y = 0.3 + sh + 0.1;
  const bob = (h.bob ?? 1) * 0.035 * Math.sin(f * 0.13 - 0.7), wb = (h.walk || 0) * 0.05 * Math.abs(Math.sin(f * 0.34));
  u.headG.position.set(clampN(-lx * 0.55, -0.35, 0.35), 0.3 + sh + 0.2 + 0.72 * hs + bob + wb - clampN(oy * 0.3, -0.12, 0.12), clampN(-lz * 0.55, -0.35, 0.35));
  u.headG.scale.setScalar(hs * br);
  u.headG.rotation.z = 0.05 * Math.sin(f * 0.09 - 0.9) + clampN(lx * 0.5, -0.3, 0.3) * -1;
  u.headG.rotation.x = 0.04 * Math.sin(f * 0.07 + 1) + clampN(lz * 0.4, -0.25, 0.25);
  u.headG.rotation.y = 0.06 * Math.sin(f * 0.043 + 0.5);
  u.body.rotation.z = (h.sway ?? 0.04) * Math.sin(f * 0.09) + clampN(lx * 0.25, -0.15, 0.15) * -1;
  u.body.rotation.x = clampN(lz * 0.25, -0.15, 0.15);
  const ne = h.ne || 0; u.needle.position.y = (0.3 - ne * 1.0) + 0.75; u.needle.visible = ne > 0.002;
  const leg = h.leg ?? 1, wk0 = h.walk || 0;
  for (const L_ of u.legs) {
    const k = L_.k, grp = k % 2 ? 0 : Math.PI, sp = f * 0.34 + grp + k * 0.22, s = Math.sin(sp), lift = Math.max(0, s) * wk0, swing = Math.cos(sp) * wk0;
    const tw = (h.twitch || 0) * Math.sin(f * 1.7 + k * 2.1), idle = 0.035 * Math.sin(f * 0.07 + k * 1.3) * leg;
    L_.piv.rotation.y = k * Math.PI / 3 + 0.2 + swing * 0.26;
    L_.up.rotation.z = lerp_(2.3, 1.15, leg) + lift * 0.5 + tw * 0.2 + idle;
    L_.lo.rotation.z = lerp_(-1.5, 0.32, leg) + lift * 0.6 + tw * 0.15 - idle * 0.8;
  }
  heroFace.set(h.face || { eo: 1, mc: 0.5 });
}

// ---------- instanced swarm (the hundreds of new phages; also tiny ones inside the bacterium) ----------
const SW_N = 420;
const swHeadGeo = capsidGeo(0.34, 1.2, 7, 26); swHeadGeo.translate(0, 0.62, 0);
const swTailGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.8, 14); swTailGeo.translate(0, 0.0, 0);
const swBaseGeo = new THREE.CylinderGeometry(0.17, 0.15, 0.08, 14); swBaseGeo.translate(0, -0.42, 0);
const mkInst = (geo, mat) => { const m = new THREE.InstancedMesh(geo, mat, SW_N); m.userData.nd = ndInst; m.frustumCulled = false; m.castShadow = false; world.add(m); return m; };
const swHead = mkInst(swHeadGeo, PH.head), swTail = mkInst(swTailGeo, PH.sheath), swBase = mkInst(swBaseGeo, PH.base);
const MINI_BELT = 26;
const inCaps = () => { for (;;) { const x = rnd(-3.7, 3.7), y = rnd(-1.8, 1.8), z = rnd(-1.8, 1.8), r = Math.hypot(y, z); if (r > 1.65) continue; if (Math.abs(x) > 2.5 && Math.hypot(Math.abs(x) - 2.5, r) > 1.65) continue; return [x, y, z]; } };
const SW = Array.from({ length: SW_N }, (_, i) => {
  const h = inCaps(), u = i < MINI_BELT ? 0 : (i - MINI_BELT) / (SW_N - MINI_BELT), a = rnd(0, 6.28), up = rnd(0.1, 1);
  const dir = new THREE.Vector3(h[0] * 0.6 + rnd(-1, 1), h[1] + rnd(-0.6, 1.2), h[2] + rnd(-0.4, 1.4)).normalize();
  return { h, tA: i < MINI_BELT ? 1262 + i * 6 : 1300 + 230 * Math.pow(u, 0.7), v: dir.multiplyScalar(rnd(7, 24)), k: i % 3, off: [rnd(-3.5, 3.5), rnd(-2, 3), rnd(-3.5, 3.5)], q: new THREE.Quaternion().setFromEuler(new THREE.Euler(rnd(0, 6), rnd(0, 6), rnd(0, 6))), ph: rnd(0, 6), a, r: rnd(2.4, 6.5), y: rnd(-1.2, 3.6), w: rnd(0.01, 0.026), sc: rnd(0.85, 1.25), sp: rnd(0.7, 1.3) };
});
const EXTRA_C = [[-8, 2.6, -42, 0.5], [24, 3.2, -44, -0.3], [8, 6.5, -60, 0.2]];
const swSet = (i, pos, q, s) => { _m4.compose(pos, q, _s.set(s, s, s)); swHead.setMatrixAt(i, _m4); swTail.setMatrixAt(i, _m4); swBase.setMatrixAt(i, _m4); };
const swHide = (i) => { _m4.makeScale(0.0001, 0.0001, 0.0001); swHead.setMatrixAt(i, _m4); swTail.setMatrixAt(i, _m4); swBase.setMatrixAt(i, _m4); };
const burstPos = (d, t, out) => { const g = (1 - Math.exp(-2.2 * t)) / 2.2; return out.set(BAC_C[0] + d.h[0] * 1.3 + d.v.x * g, BAC_C[1] + d.h[1] * 1.3 + d.v.y * g, BAC_C[2] + d.h[2] * 1.3 + d.v.z * g); };
const _pa = new THREE.Vector3(), _pb = new THREE.Vector3();
function swarmPos(d, f, out) {
  const t = Math.max(0, (f - 1592) / 30); burstPos(d, t, out);
  const k = sm_((f - 1640) / 150 * d.sp), T = EXTRA_C[d.k]; burstPos(d, (1640 - 1592) / 30, _pb);
  const dest = _pa.set(T[0] + d.off[0], T[1] + d.off[1], T[2] + d.off[2] + 6);
  const tt = sm_((f - 1620) / 130 * d.sp); out.lerp(_pb.copy(out).lerp(dest, k), tt);
  out.x += Math.sin(f * 0.07 * d.sp + d.ph) * 0.5 * tt; out.y += Math.cos(f * 0.06 + d.ph) * 0.5 * tt; return out;
}
function swarmFrame(f, S) {
  const sw = S.swarm; const on = !!sw; swHead.visible = swTail.visible = swBase.visible = on; if (!on) return;
  const bsw = S.bac ? S.bac.sw : 1;
  for (let i = 0; i < SW_N; i++) {
    const d = SW[i];
    if (sw.mode === 'orbit') {
      if (i >= sw.n) { swHide(i); continue; }
      const a = d.a + f * d.w, r = d.r + 0.4 * Math.sin(f * 0.03 + d.ph); _p.set(sw.c[0] + Math.cos(a) * r, sw.c[1] + d.y + Math.sin(f * 0.05 + d.ph) * 0.3, sw.c[2] + Math.sin(a) * r * 0.8 - 1);
      _d.set(-Math.sin(a), Math.sin(f * 0.05 + d.ph) * 0.2, Math.cos(a) * 0.8).normalize(); _q.setFromUnitVectors(_up, _d); swSet(i, _p, _q, 0.55 * d.sc); continue;
    }
    if (f < d.tA) { swHide(i); continue; }
    const age = f - d.tA;
    if (f < 1592) {
      const pop = sm_(age / 9) * (1 + 0.25 * Math.sin(Math.min(1, age / 14) * 3.1416)), ang = f * 0.02 + d.ph;
      let lp = d.h;
      if (i < MINI_BELT && age < 54) { const bt = age / 40, x = lerp_(-3.2, 3.0, Math.min(1, bt)); lp = age < 40 ? [x, -0.95, 0.1] : [lerp_(x, d.h[0], sm_((age - 40) / 14)), lerp_(-0.95, d.h[1], sm_((age - 40) / 14)), lerp_(0.1, d.h[2], sm_((age - 40) / 14))]; }
      _p.set(BAC_C[0] + lp[0] * (i < MINI_BELT && age < 40 ? 1 : bsw ** 0.6) + Math.sin(ang * 2) * 0.05, BAC_C[1] + lp[1] * (i < MINI_BELT && age < 40 ? 1 : bsw ** 0.6) + Math.sin(ang * 1.7) * 0.06, BAC_C[2] + lp[2] * (i < MINI_BELT && age < 40 ? 1 : bsw ** 0.6));
      _q.copy(d.q); if (i < MINI_BELT && age < 40) _q.setFromEuler(_e.set(0, 0, 0)); swSet(i, _p, _q, 0.46 * pop * d.sc);
    } else {
      swarmPos(d, f, _p); swarmPos(d, f + 1.5, _d); _d.sub(_p).normalize(); if (_d.lengthSq() < 0.1) _d.set(0, 0, -1);
      _q.setFromUnitVectors(_up, _d); swSet(i, _p, _q, lerp_(0.46, 0.7, sm_((f - 1592) / 40)) * d.sc);
    }
  }
  swHead.instanceMatrix.needsUpdate = swTail.instanceMatrix.needsUpdate = swBase.instanceMatrix.needsUpdate = true;
}

// ---------- the bacterium ----------
const skinTex = (seed, base, spot) => { const [c, g] = cvs(512, 256), r = P.rng(seed); g.fillStyle = base; g.fillRect(0, 0, 512, 256);
  for (let i = 0; i < 230; i++) { g.fillStyle = `rgba(${spot},${0.1 + r() * 0.22})`; g.beginPath(); g.ellipse(r() * 512, r() * 256, 4 + r() * 22, 3 + r() * 12, r() * 3, 0, 7); g.fill(); }
  for (let i = 0; i < 90; i++) { g.fillStyle = 'rgba(120,40,40,.28)'; g.beginPath(); g.arc(r() * 512, r() * 256, 1.5 + r() * 3.5, 0, 7); g.fill(); } return c; };
const bacFace = mkFace(1280, 850);
const rbM = toon({ color: '#ffffff' });
function makeBac(main, shellMat, idx) {
  const g = new THREE.Group(); world.add(g);
  const shellG = new THREE.Group(); g.add(shellG);
  const shell = new THREE.Mesh(new THREE.CapsuleGeometry(2.2, 5, 24, 72), shellMat); shell.rotation.z = Math.PI / 2; shell.castShadow = false; shellG.add(shell);
  const pili = []; const pm = toon({ color: '#ffb48a' });
  for (let i = 0; i < 44; i++) { const a = rnd(0, 6.28), x = rnd(-4.2, 4.2); let nx = 0, ny = Math.cos(a), nz = Math.sin(a), base = 2.2; if (Math.abs(x) > 2.5) { const ex = (x - Math.sign(x) * 2.5); const rad = Math.sqrt(Math.max(0.01, 2.2 * 2.2 - ex * ex)); base = rad; nx = ex / 2.2; ny = Math.cos(a) * rad / 2.2; nz = Math.sin(a) * rad / 2.2; }
    const m = add(new THREE.CylinderGeometry(0.03, 0.05, 0.55, 10), pm, 0, 0, 0, shellG, { cast: false }); const len = 0.55;
    const dir = new THREE.Vector3(nx, ny, nz).normalize(); const pos = new THREE.Vector3(x, Math.cos(a) * base, Math.sin(a) * base); if (Math.abs(x) > 2.5) pos.set(x, Math.cos(a) * (base), Math.sin(a) * (base));
    m.position.copy(pos).addScaledVector(dir, 0.15); m.quaternion.setFromUnitVectors(_up, dir); pili.push(m); }
  const flag = [];
  for (let k = 0; k < 3; k++) { let parent = shellG, pivot = null; const root = new THREE.Group(); root.position.set(-4.65, (k - 1) * 0.7, (k - 1) * 0.3); root.rotation.z = Math.PI / 2 + (k - 1) * 0.4; shellG.add(root); parent = root; const seg = [];
    for (let i = 0; i < 12; i++) { const s = new THREE.Group(); s.position.y = i === 0 ? 0 : 0.42; parent.add(s); add(new THREE.CylinderGeometry(0.06 - i * 0.003, 0.065 - i * 0.003, 0.44, 12), pm, 0, 0.21, 0, s, { cast: false }); seg.push(s); parent = s; } flag.push(seg); }
  const o = { g, shellG, shell, pili, flag };
  if (main) {
    const face = curvedFace(3.4, 2.1, 2.22, bacFace); face.position.set(0.3, 0.1, 0.03 + 2.2); shellG.add(face); o.face = face;
    const inner = new THREE.Group(); g.add(inner); o.inner = inner;
    const knot = add(new THREE.TorusKnotGeometry(0.85, 0.11, 240, 20, 2, 3), toon({ color: '#ffd23a' }), -1.6, 0.0, 0, inner, { cast: false }); knot.scale.set(1.1, 1, 1); o.knot = knot;
    const RIB_N = 72, rib = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 24, 16), toon({ color: '#ffffff' }), RIB_N); rib.userData.nd = ndInst; rib.frustumCulled = false; rib.castShadow = false; inner.add(rib);
    o.rib = rib; o.RIB = Array.from({ length: RIB_N }, () => { const p_ = inCaps(); return { p: p_, s: rnd(0.14, 0.27), t0: rnd(0, 1), ph: rnd(0, 6) }; });
    // viral DNA coil (glowing) + factory
    const vd = new THREE.Mesh(new THREE.TorusKnotGeometry(0.55, 0.09, 80, 8, 2, 5), new THREE.MeshBasicMaterial({ color: '#d7ff4a' })); vd.userData.ndSkip = true; inner.add(vd); o.vdna = vd; o.vhalo = halo('#d7ff4a', 3.4, inner);
    const fac = new THREE.Group(); inner.add(fac); o.fac = fac; fac.position.set(-1.7, -1.0, -0.9);
    add(new THREE.BoxGeometry(2.2, 1.3, 1.4), toon({ color: '#c9d2e0' }), 0, 0.65, 0, fac, { cast: false });
    const roof = add(new THREE.ConeGeometry(1.7, 0.8, 4), toon({ color: '#e23b4e' }), 0, 1.7, 0, fac, { cast: false }); roof.rotation.y = Math.PI / 4; roof.scale.set(1, 1, 0.85);
    add(new THREE.CylinderGeometry(0.2, 0.26, 1.2, 24), toon({ color: '#6b6f85' }), 0.7, 2.0, 0.2, fac, { cast: false });
    add(new THREE.BoxGeometry(0.5, 0.7, 0.1), toon({ color: '#3b3f5a' }), -0.5, 0.4, 0.72, fac, { cast: false });
    const smoke = []; for (let i = 0; i < 8; i++) smoke.push(halo('#ffffff', 0.9, fac)); o.smoke = smoke;
    const belt = new THREE.Group(); inner.add(belt); o.belt = belt;
    add(new THREE.BoxGeometry(7, 0.22, 1.1), toon({ color: '#3b3f5a' }), 0, -1.2, 0, belt, { cast: false });
    for (let i = 0; i < 14; i++) add(new THREE.BoxGeometry(0.2, 0.06, 1.1), toon({ color: '#ffd23a' }), -3.2 + i * 0.5, -1.07, 0, belt, { cast: false });
    o.beltStripes = belt.children.slice(1);
    o.gears = []; for (const [x, z] of [[-3.5, -1.0], [3.3, 0.9]]) { const gg = new THREE.Group(); gg.position.set(x, -0.5, z); belt.add(gg); add(new THREE.CylinderGeometry(0.7, 0.7, 0.3, 40), toon({ color: '#ffb02e' }), 0, 0, 0, gg, { cast: false }).rotation.x = Math.PI / 2; for (let i = 0; i < 8; i++) { const t = add(new THREE.BoxGeometry(0.22, 0.3, 0.3), toon({ color: '#ffb02e' }), Math.cos(i * 0.785) * 0.82, Math.sin(i * 0.785) * 0.82, 0, gg, { cast: false }); t.rotation.z = i * 0.785; } o.gears.push(gg); }
    const hole = new THREE.Mesh(new THREE.RingGeometry(0.1, 0.34, 18), new THREE.MeshBasicMaterial({ color: '#5a1426', side: THREE.DoubleSide })); hole.rotation.x = -Math.PI / 2; hole.position.set(0.6, 2.215, 0); hole.userData.ndSkip = true; shellG.add(hole); o.hole = hole;
  }
  return o;
}
const bacShellMat = toon({ map: P.tex(skinTex(3, '#ff9f73', '255,205,150'), 3, 2), transparent: true, side: THREE.DoubleSide });
const bacShellMat2 = toon({ map: P.tex(skinTex(5, '#e98f86', '255,190,160'), 3, 2) });
const BAC = makeBac(true, bacShellMat, 0);
const EXTRA = EXTRA_C.map((e, i) => { const b = makeBac(false, bacShellMat2, i + 1); b.g.position.set(e[0], e[1], e[2]); b.g.rotation.set(0.1 * i, e[3], 0.08); b.g.scale.setScalar(1.2); return b; });
const bacFlag = (b, f, amp) => b.flag.forEach((seg, k) => seg.forEach((s, i) => { s.rotation.z = Math.sin(f * 0.18 - i * 0.55 + k) * amp * (0.5 + i * 0.07); }));
const RIB_TEAL = new THREE.Color('#2fe8d4'), RIB_RED = new THREE.Color('#ff3b4e');
function bacFrame(f, b, S) {
  const B = S.bac; BAC.g.visible = !!(B && B.on); if (!BAC.g.visible) return;
  BAC.g.position.set(...BAC_C); BAC.g.rotation.set(0, B.yaw || 0, B.tilt || 0);
  const sw = B.sw || 1, shk = B.shake || 0; BAC.shellG.scale.set(sw ** 0.5, sw, sw);
  BAC.g.position.x += Math.sin(f * 2.3) * shk; BAC.g.position.y += Math.cos(f * 2.9) * shk * 0.8;
  const opa = B.opa ?? 1; bacShellMat.opacity = opa; bacShellMat.depthWrite = opa > 0.95; bacShellMat.transparent = opa < 0.999; BAC.shell.userData.ndSkip = opa < 0.8;
  BAC.shell.visible = !B.gone; BAC.face.visible = !B.gone && opa > 0.6; BAC.pili.forEach((p) => { p.visible = !B.gone; }); BAC.flag.forEach((s) => { s[0].parent.visible = !B.gone; });
  bacFace.set(B.face || { eo: 1, mc: 0.3 }); bacFlag(BAC, f, 0.35);
  BAC.hole.visible = !!B.hole; BAC.hole.scale.setScalar(0.4 + 0.6 * (B.hole || 0));
  BAC.inner.visible = !B.gone || B.innerOn; BAC.inner.scale.set(sw ** 0.5, sw, sw);
  const hij = B.hijack || 0, ik = B.interior || 0; BAC.inner.visible = !B.gone && ik > 0;
  BAC.knot.scale.setScalar(1 - 0.55 * sm_(hij * 1.2)); BAC.knot.rotation.set(f * 0.01, f * 0.013, 0); BAC.knot.position.x = -1.6 - 1.2 * sm_(hij);
  const dum = BAC.RIB; for (let i = 0; i < dum.length; i++) { const r_ = dum[i]; _p.set(r_.p[0] + Math.sin(f * 0.03 + r_.ph) * 0.1, r_.p[1] + Math.cos(f * 0.027 + r_.ph) * 0.1, r_.p[2]); _q.identity(); _s.setScalar(r_.s); _m4.compose(_p, _q, _s); BAC.rib.setMatrixAt(i, _m4); BAC.rib.setColorAt(i, _c.copy(RIB_TEAL).lerp(RIB_RED, sm_((hij - r_.t0 * 0.7) * 5))); }
  BAC.rib.instanceMatrix.needsUpdate = true; BAC.rib.instanceColor.needsUpdate = true;
  const vd = B.vdna || 0; BAC.vdna.visible = vd > 0.01; BAC.vhalo.visible = vd > 0.01; if (vd > 0.01) { const pulse = 1 + 0.08 * Math.sin(f * 0.3); BAC.vdna.position.set(lerp_(0.6, 0.5, sm_(vd)), lerp_(-0.2, -0.1, sm_(vd)), 0); BAC.vdna.scale.setScalar(vd * pulse * (0.7 + 0.6 * hij)); BAC.vdna.rotation.set(f * 0.02, f * 0.027, 0); BAC.vhalo.position.copy(BAC.vdna.position); BAC.vhalo.scale.setScalar(2.2 + 3 * vd + 0.3 * Math.sin(f * 0.2)); }
  const fk = B.factory || 0; BAC.fac.visible = fk > 0.01; BAC.belt.visible = fk > 0.01;
  if (fk > 0.01) { const pop = 1 + 0.25 * Math.sin(Math.min(1, fk * 1.6) * 3.14); BAC.fac.scale.setScalar(Math.min(1, fk * 3) * pop * 0.98); BAC.belt.scale.setScalar(Math.min(1, fk * 3));
    BAC.gears.forEach((gg, i) => { gg.rotation.z = f * 0.07 * (i ? -1 : 1); }); BAC.beltStripes.forEach((s, i) => { s.position.x = -3.2 + ((i * 0.5 + f * 0.09) % 7); });
    BAC.smoke.forEach((s, i) => { const a = ((f * 0.02 + i / 8) % 1); s.position.set(0.7 + a * 0.6 + Math.sin(a * 9 + i) * 0.1, 2.7 + a * 2.4, 0.2); s.scale.setScalar((0.5 + a * 1.6)); s.material.opacity = 0.5 * (1 - a); }); }
}

// ---------- DNA beads travelling down the needle into the cell ----------
const DNA_N = 34, dnaBeads = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 24, 16), new THREE.MeshBasicMaterial({ color: '#d7ff4a' }), DNA_N); dnaBeads.userData.ndSkip = true; dnaBeads.frustumCulled = false; scene.add(dnaBeads);
const dnaHalo = halo('#d7ff4a', 1.6);
function dnaFrame(f, S) {
  const d = S.dna, on = !!(d && d.on); dnaBeads.visible = on; dnaHalo.visible = on; if (!on) return;
  const o = d.origin; const path = (s) => { // s 0..1 : head -> tail -> needle tip -> curl inside
    if (s < 0.5) { const u = s / 0.5; return [o[0] + Math.sin(u * 9) * 0.05, o[1] + d.headY - u * (d.headY - 0), o[2] + Math.cos(u * 9) * 0.05]; }
    const u = (s - 0.5) / 0.5; return [o[0] + Math.sin(u * 3.2) * 0.9 * u, o[1] - 0.1 - u * 1.5 - Math.sin(u * 3) * 0.1, o[2] + Math.cos(u * 4) * 0.5 * u]; };
  for (let i = 0; i < DNA_N; i++) { const s = Math.min(1, Math.max(0, d.k * 1.4 - (i / DNA_N) * 0.5)), p_ = path(s), wob = Math.sin(f * 0.3 + i * 0.9) * 0.05;
    const vis = (s > 0.001 && s < 0.999) ? 1 : (s >= 0.999 ? 0.8 : 0); _p.set(p_[0] + wob, p_[1], p_[2] + wob * 0.6); _q.identity(); _s.setScalar(0.13 * vis * (0.8 + 0.4 * Math.sin(i * 1.3 + f * 0.2))); _m4.compose(_p, _q, _s); dnaBeads.setMatrixAt(i, _m4); }
  dnaBeads.instanceMatrix.needsUpdate = true; const lead = path(Math.min(1, d.k * 1.4)); dnaHalo.position.set(lead[0], lead[1], lead[2] + 0.2); dnaHalo.scale.setScalar(0.9 + 0.9 * Math.sin(f * 0.4) ** 2);
}

// ---------- burst: shards + shock ring ----------
const SH_N = 70, shards = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(1, 0), toon({ color: '#ff9f73', side: THREE.DoubleSide }), SH_N); shards.userData.nd = ndInst; shards.frustumCulled = false; shards.castShadow = false; world.add(shards);
const SHD = Array.from({ length: SH_N }, () => { const p_ = inCaps(); const d = new THREE.Vector3(p_[0] * 0.5 + rnd(-1, 1), p_[1] * 1.2 + rnd(-1, 1), p_[2] * 1.2 + rnd(-1, 1)).normalize(); return { p: p_, v: d.multiplyScalar(rnd(5, 15)), s: rnd(0.25, 0.8), q: new THREE.Euler(rnd(0, 6), rnd(0, 6), rnd(0, 6)), sp: rnd(1, 5) }; });
const shock = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), new THREE.MeshBasicMaterial({ color: '#fff0c0', transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); shock.userData.ndSkip = true; shock.renderOrder = 7; scene.add(shock);
const burstHalo = halo('#ffd88a', 10);
function burstFrame(f) {
  const t = (f - 1592) / 30; shards.visible = f >= 1592 && f < 1750; shock.visible = f >= 1592 && f < 1625; burstHalo.visible = f >= 1592 && f < 1612;
  if (shards.visible) for (let i = 0; i < SH_N; i++) { const d = SHD[i], g_ = (1 - Math.exp(-1.6 * t)) / 1.6; _p.set(BAC_C[0] + d.p[0] + d.v.x * g_, BAC_C[1] + d.p[1] + d.v.y * g_ - 0.4 * t * t, BAC_C[2] + d.p[2] + d.v.z * g_); _q.setFromEuler(_e.set(d.q.x + t * d.sp, d.q.y + t * d.sp * 0.7, d.q.z)); _s.setScalar(d.s * (1 - sm_((f - 1690) / 50))); _m4.compose(_p, _q, _s); shards.setMatrixAt(i, _m4); }
  shards.instanceMatrix.needsUpdate = true;
  if (shock.visible) { const k = (f - 1592) / 33; shock.position.set(...BAC_C); shock.scale.setScalar(1 + k * 22); shock.material.opacity = 0.35 * (1 - k) ** 2; }
  if (burstHalo.visible) { burstHalo.position.set(BAC_C[0], BAC_C[1], BAC_C[2] + 3); burstHalo.scale.setScalar(6 + (f - 1592) * 1.5); burstHalo.material.opacity = 1 - (f - 1592) / 20; }
}

// ---------- props: shield, decoy virus, human cell, target ring ----------
const shield = new THREE.Mesh(new THREE.SphereGeometry(1, 56, 36), new THREE.MeshBasicMaterial({ color: '#8fe8ff', transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); shield.userData.ndSkip = true; shield.renderOrder = 6; scene.add(shield);
const bad = new THREE.Group(); world.add(bad);
add(new THREE.SphereGeometry(0.9, 32, 24), toon({ color: '#7a3bd1' }), 0, 0, 0, bad);
for (let i = 0; i < 26; i++) { const v = new THREE.Vector3(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).normalize(); const sp = add(new THREE.ConeGeometry(0.16, 0.55, 6), toon({ color: '#ff4f6d' }), v.x * 1.05, v.y * 1.05, v.z * 1.05, bad, { cast: false }); sp.quaternion.setFromUnitVectors(_up, v); }
for (const s of [-1, 1]) { add(new THREE.SphereGeometry(0.2, 24, 16), toon({ color: '#ffffff' }), s * 0.32, 0.18, 0.84, bad, { cast: false }); add(new THREE.SphereGeometry(0.09, 24, 16), toon({ color: '#1a1226' }), s * 0.3, 0.16, 1.0, bad, { cast: false }); const br = add(new THREE.BoxGeometry(0.4, 0.07, 0.07), toon({ color: '#1a1226' }), s * 0.32, 0.46, 0.9, bad, { cast: false }); br.rotation.z = -s * 0.5; }
const cellFace = mkFace(1024, 800), cellG = new THREE.Group(); world.add(cellG);
add(new THREE.SphereGeometry(1.6, 48, 32), toon({ color: '#ffa9bd' }), 0, 0, 0, cellG);
add(new THREE.SphereGeometry(0.55, 28, 20), toon({ color: '#c75a8f' }), 0.5, 0.9, -0.8, cellG, { cast: false });
const cf = curvedFace(2.2, 1.7, 1.62, cellFace); cf.position.set(0, -0.1, 1.62); cellG.add(cf);
const reticle = new THREE.Group(); scene.add(reticle);
for (const [r_, w_] of [[1, 0.06], [0.7, 0.04]]) { const m = new THREE.Mesh(new THREE.TorusGeometry(r_, w_, 12, 96), new THREE.MeshBasicMaterial({ color: '#ff3b4e', transparent: true, opacity: 0.9, fog: false })); m.userData.ndSkip = true; reticle.add(m); }
for (let i = 0; i < 4; i++) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.5, 0.05), new THREE.MeshBasicMaterial({ color: '#ff3b4e', fog: false })); m.userData.ndSkip = true; m.position.set(Math.cos(i * 1.5708) * 1.15, Math.sin(i * 1.5708) * 1.15, 0); m.rotation.z = i * 1.5708 + 1.5708; reticle.add(m); }
reticle.renderOrder = 8;

const WORLD = {
  light(L) { floorM.color.set(L.floorTint || '#ffffff'); },
  state(S, f, L) {
    poseHero(S.hero, f); bacFrame(f, BAC, S); EXTRA.forEach((b, i) => { b.g.visible = !!S.extras; if (S.extras) { bacFlag(b, f + i * 9, 0.3); b.g.position.y = EXTRA_C[i][1] + Math.sin(f * 0.02 + i) * 0.5; b.g.rotation.y = EXTRA_C[i][3] + Math.sin(f * 0.01 + i) * 0.1; } });
    swarmFrame(f, S); dnaFrame(f, S); burstFrame(f);
    const sh = S.shield; shield.visible = !!(sh && sh.k > 0.01); if (shield.visible) { shield.position.set(...sh.pos); shield.scale.setScalar(2.9 + 0.12 * Math.sin(f * 0.2) + sh.flare * 0.8); shield.material.opacity = 0.1 + 0.16 * sh.k + 0.2 * sh.flare; }
    const b = S.bad; bad.visible = !!(b && b.on); if (bad.visible) { bad.position.set(...b.pos); bad.scale.setScalar(b.s || 1); bad.rotation.set(f * 0.03, f * 0.05, 0); }
    const c = S.cell; cellG.visible = !!(c && c.on); if (cellG.visible) { cellG.position.set(...c.pos); const sq = c.squash || 0; cellG.scale.set(1 + 0.18 * sq + 0.02 * Math.sin(f * 0.1), 1 - 0.22 * sq + 0.02 * Math.cos(f * 0.1), 1 + 0.18 * sq); cellFace.set(c.face || { eo: 1, mc: 0.5 }); }
    const r = S.reticle; reticle.visible = !!(r && r.k > 0.01); if (reticle.visible) { reticle.position.set(...r.pos); reticle.scale.setScalar(r.s); reticle.rotation.z = f * 0.04 * (r.spin ?? 1); reticle.quaternion.premultiply(camera.quaternion); }
    for (const hh of halos) if (hh.visible) hh.quaternion.copy(camera.quaternion);
  },
  frame(f, cam, L) { envFrame(f, cam, L); for (const hh of halos) hh.quaternion.copy(cam.quaternion); reticle.quaternion.copy(cam.quaternion); reticle.rotateZ(f * 0.04); },
};

// ---------- cards ----------
const CW = 1200, CH = 2000, CM = 2.25; // canvas px, card height in metres (design 600x1000 -> 2.25 m)
const cardGeo = new THREE.PlaneGeometry(CM * 0.6, CM); cardGeo.translate(0, CM / 2 - CM * 0.025, 0);
const blobTex = P.tex(P.radial('20,14,30', 0.6));
const cardG = { keyDir: { value: new THREE.Vector3(0.2, 0.9, 0.4) }, keyCol: { value: new THREE.Color(0.3, 0.3, 0.3) }, amb: { value: new THREE.Color(0.8, 0.8, 0.8) }, rimCol: { value: new THREE.Color(0.3, 0.4, 0.6) }, bounceCol: { value: new THREE.Color(0.1, 0.2, 0.3) }, volK: { value: 2.4 } };
// A card is flat art, but it is LIT: a fake bulging normal (round in the middle, leaning out at the sides) catches the scene light,
// a rim light traces the edge that faces the light, and the feet are darkened a little. That is what makes 2D art sit inside 3D light.
function makeCardMat(tex) {
  return new THREE.ShaderMaterial({
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), map: { value: tex }, tint: { value: new THREE.Color('#ffffff') }, alpha: { value: 1 }, texel: { value: new THREE.Vector2(1 / CW, 1 / CH) }, ...cardG },
    fog: true, transparent: true, side: THREE.DoubleSide,
    vertexShader: `varying vec2 vUv;
      #include <fog_pars_vertex>
      void main(){ vUv = uv; vec4 mvPosition = modelViewMatrix*vec4(position,1.); gl_Position = projectionMatrix*mvPosition;
      #include <fog_vertex>
      }`,
    fragmentShader: `uniform sampler2D map; uniform vec3 tint, keyDir, keyCol, amb, rimCol, bounceCol; uniform vec2 texel; uniform float alpha, volK; varying vec2 vUv;
      #include <fog_pars_fragment>
      float A(vec2 uv, float b){ return texture2D(map, uv, b).a; }
      void main(){
        vec4 t = texture2D(map, vUv); if (t.a < .02) discard;
        // INFLATED normal: the blurred alpha is a puffy height field, so heads read as spheres, bodies as pillows, limbs as tubes
        vec2 g = vec2(0.);
        for (int i = 0; i < 3; i++) {
          float b = 3.2 + float(i)*1.7; vec2 o = texel * pow(2., b) * .75; float w = 1. - float(i)*.22;
          g += w * vec2(A(vUv + vec2(o.x, 0.), b) - A(vUv - vec2(o.x, 0.), b), A(vUv + vec2(0., o.y), b) - A(vUv - vec2(0., o.y), b));
        }
        vec3 n = normalize(vec3(-g*volK, 1.));
        n = normalize(n + vec3((vUv.x-.5)*.35, (vUv.y-.5)*.12, 0.));   // gentle global roundness
        vec3 L = normalize(keyDir);
        float wrap = clamp(dot(n, L)*.5 + .5, 0., 1.); wrap = wrap*wrap*(3. - 2.*wrap);
        vec3 shade = mix(amb*.52*vec3(.86,.93,1.1), amb + keyCol, wrap);          // cool shadow side, warm key side
        shade += bounceCol*max(-n.y, 0.)*.35;                                       // light bounced up from the world below
        float lum = dot(t.rgb, vec3(.299,.587,.114));
        float spec = pow(max(dot(n, normalize(L + vec3(0.,0.,1.))), 0.), 38.) * .5 * smoothstep(.35, .9, lum);   // glossy highlight on pale/painted parts only
        float fres = pow(1. - clamp(n.z, 0., 1.), 2.2);
        float side = max(dot(normalize(n.xy + vec2(1e-4)), normalize(L.xy + vec2(1e-4))), 0.);
        vec3 rim = rimCol * fres * (.35 + .9*side);
        vec3 c = t.rgb*shade*tint + (rim + keyCol*spec) * smoothstep(0., .3, t.a);
        c *= mix(.78, 1., smoothstep(.0, .1, vUv.y));
        gl_FragColor = vec4(c, t.a*alpha);
      #include <fog_fragment>
      }` });
}
class Card {
  constructor(scale = 1) {
    [this.c, this.g] = (() => { const c = document.createElement('canvas'); c.width = CW; c.height = CH; return [c, c.getContext('2d')]; })();
    this.t = new THREE.CanvasTexture(this.c); this.t.colorSpace = THREE.SRGBColorSpace; this.t.anisotropy = 16;
    this.mat = makeCardMat(this.t);
    this.mesh = new THREE.Mesh(cardGeo, this.mat); this.mesh.userData.nd = cardNd(this.t); this.mesh.castShadow = true;
    this.mesh.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: this.t, alphaTest: 0.5 });
    this.blob = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false, fog: true }));
    this.blob.rotation.x = -Math.PI / 2; this.blob.userData.ndSkip = true; this.blob.renderOrder = 1;
    scene.add(this.mesh); scene.add(this.blob); this.key = ''; this.mesh.visible = this.blob.visible = false;
  }
  draw(key, fn) {
    if (key === this.key) return; this.key = key;
    const g = this.g; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, CW, CH); g.setTransform(CW / 600, 0, 0, CH / 1000, 0, 0);
    const p = new T.Pen(g); fn(p); this.t.needsUpdate = true;
  }
}
const cards = []; const getCard = (i) => cards[i] || (cards[i] = new Card());

// ---------- render targets & post ----------
const rtColor = new THREE.WebGLRenderTarget(W, H, { samples: 4, type: THREE.HalfFloatType });
const rtNd = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
const rtInk = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType });
const rtSub = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType });
const fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), fsGeo = new THREE.PlaneGeometry(2, 2);
const fs = (mat) => { const s = new THREE.Scene(); s.add(new THREE.Mesh(fsGeo, mat)); return s; };
const inkU = { col: { value: rtColor.texture }, nd: { value: rtNd.texture }, res: { value: new THREE.Vector2(W, H) }, px: { value: 1.6 }, fogCol: { value: new THREE.Color() },
  sat: { value: 1.08 }, lift: { value: new THREE.Color(0, 0, 0) }, gain: { value: new THREE.Color(1, 1, 1) }, vig: { value: 0.22 }, flash: { value: 0 }, aoK: { value: 0.55 }, aoR: { value: 26 * SC }, aces: { value: 0.55 } };
const inkScene = fs(new THREE.ShaderMaterial({ uniforms: inkU, vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`,
  fragmentShader: `uniform sampler2D col, nd; uniform vec2 res; uniform float px, sat, vig, flash, aoK, aoR, aces; uniform vec3 fogCol, lift, gain; varying vec2 vUv;
  float edgeAt(vec2 uv, float r){
    vec4 c = texture2D(nd, uv); if (dot(c.rgb,c.rgb) < .01) return 0.; float d = c.a; vec3 n = c.rgb*2.-1.;
    float e = 0.; float rr = r * clamp(7./d, .62, 1.25);
    for (int i=0;i<16;i++){ float a = float(i)*.785398 + (i>7 ? .39 : 0.); float k = i>7 ? .5 : 1.;
      vec2 o = vec2(cos(a), sin(a))*rr*k/res; vec4 s = texture2D(nd, uv+o);
      float ds = s.a; bool card = dot(s.rgb,s.rgb) < .01;
      if (card && ds > 0.) continue;            // character cards: never outlined by the world ink
      if (card) ds = 1e4;                        // sky
      vec3 ns = s.rgb*2.-1.;
      e = max(e, smoothstep(.006, .02, (ds - d)/d));                           // depth jump, near side only
      if (!card && abs(ds-d)/d < .06) e = max(e, smoothstep(.88, .72, dot(n, ns)) * .9); // crease
    }
    return e * (1. - smoothstep(140., 520., d)*.8);
  }
  float aoAt(vec2 uv, float r){
    vec4 c = texture2D(nd, uv); float d = c.a; if (d <= 0.) return 0.;
    float occ = 0.;
    for (int i=0;i<12;i++){ float fi = float(i); float a = fi*2.39996; float rr = (.25 + fract(fi*.618))*r*clamp(6./d, .5, 2.2);
      float ds = texture2D(nd, uv + vec2(cos(a), sin(a))*rr/res).a; if (ds <= 0.) continue;
      float dz = d - ds;   // > 0: the neighbour is closer to the camera than this pixel, so it shades it
      occ += smoothstep(.03, .25, dz) * (1. - smoothstep(.8, 2.6, dz)); }
    return occ/12.; }
  vec3 acesF(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14), 0., 1.); }
  void main(){
    vec3 c = texture2D(col, vUv).rgb;
    c *= 1. - aoK*aoAt(vUv, aoR);
    float e = edgeAt(vUv, px);
    c = mix(c, vec3(.008,.014,.03), e*.6);
    if (flash < -0.5) c = vec3(e);
    float l = dot(c, vec3(.299,.587,.114)); c = mix(vec3(l), c, sat);
    c = c*gain + lift; c = mix(clamp(c,0.,1.), acesF(c*1.12), aces); c = clamp(c, 0., 1.); c = mix(c, c*c*(3.-2.*c), .26);
    vec2 q = vUv-.5; c *= 1. - vig*dot(q*vec2(1.,.75), q*vec2(1.,.75))*2.2;
    c = mix(c, vec3(1.), flash);
    gl_FragColor = vec4(c,1.); }` }));
const dofU = { src: { value: rtInk.texture }, nd: { value: rtNd.texture }, res: { value: new THREE.Vector2(W, H) }, focus: { value: 5 }, cinf: { value: 0 }, near: { value: 1 }, bloomR: { value: 20 * SC } };
const dofScene = fs(new THREE.ShaderMaterial({ uniforms: dofU, vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`,
  fragmentShader: `uniform sampler2D src, nd; uniform vec2 res; uniform float focus, cinf, near, bloomR; varying vec2 vUv;
  float coc(vec2 uv){ float d = texture2D(nd, uv).a; if (d <= 0.) d = 2000.; float k = 1. - focus/d; return k > 0. ? cinf*k : min(-k*cinf*near, cinf*1.4); }
  float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)))*43758.5453); }
  void main(){
    float c0 = coc(vUv); vec3 col;
    if (cinf < .5 || c0 < .6 * (cinf/max(cinf,1.))) { col = texture2D(src, vUv).rgb; }
    else {
      vec3 acc = vec3(0.); float wsum = 0.;
      for (int i=0;i<48;i++){ float fi = float(i); float r = sqrt((fi+.5)/48.); float a = fi*2.39996;
        vec2 o = vec2(cos(a), sin(a))*r*c0/res; float cs = coc(vUv+o);
        float w = smoothstep(r*c0-1.5, r*c0+.5, cs + .5);
        acc += texture2D(src, vUv+o).rgb*w; wsum += w; }
      col = acc/max(wsum,1e-3);
    }
    // bloom: soft halo around bright things (lamp, glow creatures, sunlit surface)
    vec3 bl = vec3(0.);
    for (int i=0;i<24;i++){ float fi = float(i); float r = sqrt((fi+.5)/24.); float a = fi*2.39996 + 1.3;
      vec3 s = texture2D(src, vUv + vec2(cos(a), sin(a))*r*bloomR*(1.+fi*.12)/res).rgb; bl += max(s - vec3(.62), 0.); }
    col += bl/24.*1.15;
    gl_FragColor = vec4(col, 1.); }` }));
// final copy with sRGB handled by the renderer output (we render to screen with linear->sRGB in the shader chunk)
dofScene.children[0].material.toneMapped = false;

// ---------- per-frame state ----------
const tmpV = new THREE.Vector3();

// ---------- rain (camera-attached streaks; on when the light preset has rain > 0) ----------
const RAIN_N = 190, rainGeo = new THREE.BufferGeometry(), rainPos = new Float32Array(RAIN_N * 6 * 3);
rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
const rainMat = new THREE.MeshBasicMaterial({ color: '#cfe0ff', transparent: true, opacity: 0.3, depthWrite: false, depthTest: false, fog: false, side: THREE.DoubleSide });
const rainMesh = new THREE.Mesh(rainGeo, rainMat); rainMesh.frustumCulled = false; rainMesh.renderOrder = 999; rainMesh.visible = false;
rainMesh.userData.ndSkip = true; camera.add(rainMesh); scene.add(camera);
const rr = rng_(5), RAIN = Array.from({ length: RAIN_N }, () => ({ x: rr(), y: rr(), z: 1.2 + rr() * 5.5, sp: 0.8 + rr() * 0.6, ln: 0.35 + rr() * 0.5 }));
function rainFrame(f, k) {
  rainMesh.visible = k > 0; if (!k) return; rainMat.opacity = 0.3 * Math.min(1, k);
  let o = 0;
  for (const d of RAIN) {
    const hw = d.z * Math.tan(rx(20)) * 0.5625 * 1.15, hh = d.z * Math.tan(rx(20)) * 1.15;
    const x = (d.x * 2 - 1) * hw, y = (((d.y - f * 0.045 * d.sp) % 1 + 1) % 1 * 2 - 1) * hh, w = 0.0016 * d.z, l = d.ln, sl = 0.06 * l;
    const v = [[x, y, -d.z], [x + w, y, -d.z], [x + sl, y - l, -d.z], [x + w, y, -d.z], [x + w + sl, y - l, -d.z], [x + sl, y - l, -d.z]];
    for (const p of v) { rainPos[o++] = p[0]; rainPos[o++] = p[1]; rainPos[o++] = p[2]; }
  }
  rainGeo.attributes.position.needsUpdate = true;
}
function rng_(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
function applyLight(L, f) {
  hemi.color.set(L.sky); hemi.groundColor.set(L.ground); hemi.intensity = L.hemi;
  sun.color.set(L.sun); sun.intensity = L.sunI;
  scene.fog.color.set(L.fog); scene.fog.near = L.fogNear; scene.fog.far = L.fogFar;
  skyU.top.value.set(L.skyTop); skyU.bot.value.set(L.skyBot || L.skyHor); skyU.hor.value.set(L.skyHor); skyU.sunCol.value.set(L.sunDisc || '#000'); skyU.sunSize.value = L.sunSize || 0;
  inkU.sat.value = L.sat; inkU.gain.value.set(L.gain || '#ffffff'); inkU.lift.value.set(L.lift || '#000000');
  if (WORLD.light) WORLD.light(L);
}
function placeSun(L, focus) {
  // sun direction from azimuth/elevation in world space
  const az = rx(L.az), el = rx(L.el); tmpV.set(Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az));
  skyU.sunDir.value.copy(tmpV);
  sun.position.copy(focus).addScaledVector(tmpV, 80); sun.target.position.copy(focus);
  const ext = L.shadowExt || 30, sc = sun.shadow.camera; sc.left = -ext; sc.right = ext; sc.top = ext; sc.bottom = -ext; sc.near = 1; sc.far = 200; sc.updateProjectionMatrix();
}

// ---------- true 3D characters (story.chars3dAt(f) -> [{id, spec, ...state}]) ----------
const chars = new Map(), charCtx = { toon: (c) => toon({ color: c }), grad, drawFace: T.faceDraw };
const chars3dAt = ST.chars3dAt || (() => []);
function drawChars(list, f) {
  for (const c of chars.values()) c.group.visible = false;
  for (const a of list) {
    let c = chars.get(a.id); if (!c) { c = makeChar(charCtx, a.spec); scene.add(c.group); chars.set(a.id, c); }
    c.group.visible = true; c.apply({ ...a, f });
  }
}
function drawActors(list, cam) {
  cards.forEach((c) => { c.mesh.visible = c.blob.visible = false; });
  list.forEach((a, i) => {
    const c = getCard(i);
    c.draw(a.key, a.draw);
    c.mesh.visible = true; c.mesh.position.set(a.x, a.y, a.z);
    const s = a.s || 1; c.mesh.scale.set(s * (a.flip ? -1 : 1), s, s);
    c.mesh.rotation.set(0, Math.atan2(cam.position.x - a.x, cam.position.z - a.z) + (a.yaw || 0), a.roll || 0);
    c.mat.uniforms.tint.value.set(a.tint || '#ffffff'); c.mat.uniforms.alpha.value = a.alpha ?? 1;
    c.mesh.castShadow = a.shadow !== false;
    c.mesh.renderOrder = a.order || 2;
    if (a.blob !== false && a.y < DECK + 0.5) { c.blob.visible = true; c.blob.position.set(a.x, (a.ground ?? DECK) + 0.02, a.z); c.blob.scale.set(0.95 * s, 0.6 * s, 1); }
  });
}


const swapForNd = (on) => {
  scene.traverse((o) => {
    if (!o.isMesh) return;
    if (on) {
      o.userData.mat0 = o.material;
      if (o.userData.ndSkip) { o.userData.vis0 = o.visible; o.visible = false; return; }
      if (o === sky || o.userData.sky) { o.userData.vis0 = o.visible; o.visible = false; return; }
      o.material = o.userData.nd || ndMat;
    } else {
      o.material = o.userData.mat0; if (o.userData.vis0 !== undefined) { o.visible = o.userData.vis0; delete o.userData.vis0; }
    }
  });
};

function renderOne(f) {
  const S = shotAt(Math.round(f)), L = lightFor(S, f), C = camAt(f);
  blitU.maskR.value = C.mask || 0;   // camAt may return mask: 0.42 = binocular/porthole circle (radius in screen-height units)
  applyLight(L, f);
  camera.position.set(...C.pos); camera.up.set(0, 1, 0); camera.lookAt(...C.look); camera.rotateZ(rx(C.roll || 0));
  camera.fov = C.fov; camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  const W_ = worldAt(f); if (WORLD.state) WORLD.state(W_, f, L);
  placeSun(L, new THREE.Vector3(...(C.shadowAt || C.look)));
  { // light for the 2D cards: key = sun, ambient = sky, rim = sky/fog colour (per light preset, overridable with L.rim/L.rimK)
    const sd = skyU.sunDir.value.clone().transformDirection(camera.matrixWorldInverse); cardG.keyDir.value.copy(sd);
    const amb = 0.7 + 0.2 * Math.min(1, L.hemi); cardG.amb.value.setRGB(amb, amb, amb).lerp(new THREE.Color(L.sky), 0.18);
    cardG.keyCol.value.set(L.sun).multiplyScalar(0.12 + 0.12 * Math.min(2, L.sunI));
    cardG.rimCol.value.set(L.rim || L.sky).multiplyScalar(L.rimK ?? 0.6);
    cardG.bounceCol.value.set(L.ground).multiplyScalar(0.9); cardG.volK.value = L.vol ?? 2.4;
  }
  drawActors([...actorsAt(f, T), ...fxAt(f, T)], camera);
  drawChars(chars3dAt(f), f);
  rainFrame(f, L.rain || 0);
  if (WORLD.frame) WORLD.frame(f, camera, L);
  sky.position.copy(camera.position);
  for (const c of clouds) c.quaternion.copy(camera.quaternion);
  // pass A: colour
  renderer.setRenderTarget(rtColor); renderer.setClearColor(0x000000, 1); renderer.clear(); renderer.render(scene, camera);
  // pass B: normal + depth
  const fog = scene.fog; scene.fog = null; const sm = renderer.shadowMap.enabled; renderer.shadowMap.enabled = false; renderer.shadowMap.autoUpdate = false;
  const rv_ = rainMesh.visible; rainMesh.visible = false;
  swapForNd(true); renderer.setRenderTarget(rtNd); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.render(scene, camera); swapForNd(false); rainMesh.visible = rv_;
  scene.fog = fog; renderer.shadowMap.enabled = sm; renderer.shadowMap.autoUpdate = true;
  if (window.DEBUG_ND) { const dm = new THREE.MeshBasicMaterial({ map: rtNd.texture }); const ds = fs(dm); renderer.setRenderTarget(null); renderer.render(ds, fsCam); return true; }
  // ink + grade
  const D = dofAt(f);
  inkU.px.value = 2.0 * SC; inkU.aoK.value = L.ao ?? 0.55; inkU.aces.value = L.aces ?? 0.55; inkU.flash.value = window.DEBUG_E ? -1 : (C.flash || 0); inkU.vig.value = L.vig ?? 0.22;
  renderer.setRenderTarget(rtInk); renderer.render(inkScene, fsCam);
  // lens
  dofU.focus.value = D.focus; dofU.cinf.value = D.cinf * SC; dofU.near.value = D.near ?? 1;
  renderer.setRenderTarget(rtSub); renderer.render(dofScene, fsCam);
  return true;
}
// motion blur: render MB sub-frames spread over half a frame of time and average them (MB=1 = off). Also gives smoother edges.
const MBN = Math.max(1, Math.round(window.MB || 1)), SHUT = 0.55;
const rtAcc = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType });
const fsVert = `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`;
const accU = { src: { value: rtSub.texture }, w: { value: 1 } };
const accScene = fs(new THREE.ShaderMaterial({ uniforms: accU, vertexShader: fsVert, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, depthTest: false, depthWrite: false,
  fragmentShader: `uniform sampler2D src; uniform float w; varying vec2 vUv; void main(){ gl_FragColor = vec4(texture2D(src, vUv).rgb*w, 1.); }` }));
const blitU = { src: { value: rtSub.texture }, maskR: { value: 0 }, aspect: { value: W / H } };
const blitMat = new THREE.ShaderMaterial({ uniforms: blitU, vertexShader: fsVert, toneMapped: false,
  fragmentShader: `uniform sampler2D src; uniform float maskR, aspect; varying vec2 vUv; float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)))*43758.5453); }
    void main(){ vec3 c = texture2D(src, vUv).rgb;
      if (maskR > 0.) { float r = length((vUv - .5)*vec2(aspect, 1.)); float m = smoothstep(maskR, maskR - .006, r); float rim = smoothstep(maskR - .035, maskR - .006, r); c = c*m*(1. - rim*.6); }   // framing device: binocular / porthole circle
      vec4 o = linearToOutputTexel(vec4(c, 1.)); o.rgb += (hash(gl_FragCoord.xy) - .5) / 255.; gl_FragColor = o; }` });
const blitScene = fs(blitMat);
window.renderFrame = (f) => {
  if (MBN === 1) { renderOne(f); blitU.src.value = rtSub.texture; renderer.setRenderTarget(null); renderer.render(blitScene, fsCam); return true; }
  renderer.setRenderTarget(rtAcc); renderer.setClearColor(0x000000, 1); renderer.clear();
  for (let i = 0; i < MBN; i++) {
    renderOne(f + ((i + 0.5) / MBN - 0.5) * SHUT);
    accU.w.value = 1 / MBN; renderer.autoClear = false; renderer.setRenderTarget(rtAcc); renderer.render(accScene, fsCam); renderer.autoClear = true;
  }
  blitU.src.value = rtAcc.texture; renderer.setRenderTarget(null); renderer.render(blitScene, fsCam); return true;
};
window.TOTAL = TOTAL;
window.ready = true;

/* Bee — portfolio
   The lanyard pass on the home screen: a verlet-integrated rope and a card you can drag
   and click to flip, drawn with three.js. Card faces and the woven strap are generated
   into <canvas> at runtime, so there are no texture files to ship.
   If WebGL is unavailable the canvas hides itself and the rest of the page is unaffected. */

import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js';

const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const canvas = document.getElementById('stage');

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
} catch (e) { canvas.style.display = 'none'; }

if (renderer) {

renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
// small studio environment for reflections on the clip and the card's gloss
function studioEnv() {
  const s = new THREE.Scene();
  const room = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0x777777, side: THREE.BackSide }));
  room.scale.set(30, 20, 30); room.position.y = 4; s.add(room);
  const panel = (x, y, z, sx, sy, sz, v) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: new THREE.Color(v, v, v) }));
    m.position.set(x, y, z); m.scale.set(sx, sy, sz); s.add(m);
  };
  panel(0, 13, 0, 10, 0.2, 10, 3);
  panel(-14, 5, 0, 0.2, 6, 12, 2.2);
  panel(14, 5, 3, 0.2, 5, 8, 1.6);
  panel(0, 5, 14, 12, 6, 0.2, 2.4);
  panel(0, 5, -14, 10, 4, 0.2, 1.2);
  return pmrem.fromScene(s, 0.04).texture;
}
scene.environment = studioEnv();
scene.environmentIntensity = 0.55;

const camera = new THREE.PerspectiveCamera(22, 1, 0.1, 200);

scene.add(new THREE.AmbientLight(0xffffff, 0.35));
const sun = new THREE.DirectionalLight(0xffffff, 1.5);
sun.position.set(-3, 6, 8);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -8; sun.shadow.camera.right = 8;
sun.shadow.camera.top = 8; sun.shadow.camera.bottom = -8;
sun.shadow.camera.near = 0.5; sun.shadow.camera.far = 30;
sun.shadow.radius = 8;
sun.shadow.bias = -0.0005;
scene.add(sun, sun.target);

const shadowPlane = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.ShadowMaterial({ opacity: 0.085 }));
shadowPlane.position.z = -0.7;
shadowPlane.receiveShadow = true;
scene.add(shadowPlane);

/* ---------- Dimensions ---------- */
const CW = 1.6, CH = 1.6 * 1550 / 1024, CT = 0.022, CR = 0.07;
const HOLE_Y = CH / 2 - 0.11;          // slot centre, card-local
const CLIP_UP = 0.34;                   // strap end height above top edge
const STRAP_W = 0.3;
const HINGE = Math.hypot(CW / 2, CLIP_UP);

/* ---------- Textures ---------- */
async function fontsReady() {
  try {
    await Promise.race([
      Promise.all([
        document.fonts.load('800 100px "Schibsted Grotesk"'),
        document.fonts.load('700 100px "Schibsted Grotesk"'),
        document.fonts.load('400 40px "Courier Prime"'),
        document.fonts.load('700 40px "Courier Prime"'),
      ]),
      new Promise(r => setTimeout(r, 2500)),
    ]);
  } catch (e) {}
}
const CARD_SRC = 'assets/images/bee-card.jpg';   // published beside the page
function loadImage(src) {
  return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
}
function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function drawSlot(ctx, W, H) {
  const sw = W * 0.2, sh = W * 0.034, sx = (W - sw) / 2;
  const cy = (CH / 2 - HOLE_Y) / CH * H;
  roundRect(ctx, sx, cy - sh / 2, sw, sh, sh / 2);
  const g = ctx.createLinearGradient(0, cy - sh / 2, 0, cy + sh / 2);
  g.addColorStop(0, '#bdbbb5'); g.addColorStop(1, '#e4e2dc');
  ctx.fillStyle = g; ctx.fill();
}
function makeTex(c) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return t;
}
function clover(x, cx, cy, r, color) {
  x.fillStyle = color;
  [[0, -1], [1, 0], [0, 1], [-1, 0]].forEach(([dx, dy]) => {
    x.beginPath(); x.arc(cx + dx * r * 0.62, cy + dy * r * 0.62, r * 0.52, 0, Math.PI * 2); x.fill();
  });
}
function barcode(x, cx, y, w, h, color) {
  const seed = [3, 1, 2, 1, 1, 3, 2, 1, 1, 2, 3, 1, 2, 2, 1, 3, 1, 1, 2, 3, 1, 2, 1, 1, 3, 2];
  let total = 0; seed.forEach(s => total += s + 1);
  const unit = w / total;
  let px = cx - w / 2;
  x.fillStyle = color;
  seed.forEach((s, i) => {
    if (i % 2 === 0) x.fillRect(px, y, s * unit, h);
    px += (s + 1) * unit;
  });
}
function tracked(x, text, cx, y, spacing) {
  const chars = Array.from(text);
  let total = -spacing;
  for (const ch of chars) total += x.measureText(ch).width + spacing;
  let px = cx - total / 2;
  for (const ch of chars) { x.fillText(ch, px, y); px += x.measureText(ch).width + spacing; }
}
function frontTexture(img) {
  const W = 1024, H = 1550;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d');
  x.fillStyle = '#F2F1EC'; x.fillRect(0, 0, W, H);
  x.textBaseline = 'alphabetic';
  x.textAlign = 'center';

  // name
  x.fillStyle = '#231F1B';
  x.font = '700 98px Arial, "Helvetica Neue", Helvetica, sans-serif';
  x.fillText('Bee', W / 2, 288);

  // the whole photo, scaled to fit — nothing cropped
  if (img) {
    const box = 714;
    const sc = Math.min(box / img.width, box / img.height);
    const pw = img.width * sc, ph = img.height * sc;
    x.drawImage(img, (W - pw) / 2, 397 + (box - ph) / 2, pw, ph);
  }

  // surname, sized down if it would reach the card edge
  x.fillStyle = '#231F1B';
  let size = 112;
  do {
    x.font = '700 ' + size + 'px Arial, "Helvetica Neue", Helvetica, sans-serif';
    if (x.measureText('Surangkana').width <= W - 150) break;
    size -= 4;
  } while (size > 60);
  x.fillText('Surangkana', W / 2, 1296);

  // city
  x.fillStyle = '#4A443D';
  x.font = '400 32px "Courier Prime", Courier, monospace';
  tracked(x, 'COMPUTER SCIENCE', W / 2, 1422, 7);

  x.textAlign = 'left';
  drawSlot(x, W, H);
  return makeTex(c);
}
function backTexture() {
  const W = 1024, H = 1550;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d');
  x.fillStyle = '#FFFFFF'; x.fillRect(0, 0, W, H);
  // halftone field, echoing the plate on the front
  for (let yy = 280; yy < 960; yy += 18) {
    for (let xx = 70; xx < W - 60; xx += 18) {
      const t = (yy - 280) / 680;
      const n = Math.sin(xx * 0.012 + yy * 0.006) * 0.5 + 0.5;
      const r = Math.max(0, (1 - t) * 7.5 * (0.35 + 0.65 * n));
      if (r < 0.6) continue;
      x.beginPath(); x.arc(xx, yy, r, 0, Math.PI * 2); x.fillStyle = '#111'; x.fill();
    }
  }
  x.fillStyle = '#111';
  x.font = '400 34px "Courier Prime", monospace';
  x.textBaseline = 'alphabetic';
  x.fillText('PORTFOLIO / 2026', 80, 190);
  x.textAlign = 'right'; x.fillText('NO. 001', W - 80, 190); x.textAlign = 'left';
  x.font = '700 116px "Schibsted Grotesk", Helvetica, Arial, sans-serif';
  ['Retrieval,', 'Evals &', 'Model', 'Serving'].forEach((l, i) => {
    x.fillText(l, 76, 1080 + i * 104);
  });
  x.font = '400 30px "Courier Prime", monospace';
  x.textAlign = 'right'; x.fillText('CHIANGMAI', W - 80, H - 90); x.textAlign = 'left';
  drawSlot(x, W, H);
  return makeTex(c);
}
// Olive woven strap: twill grain + speckle, with a repeating clover printed into the weave
function strapTexture() {
  const H = 256, W = 2048;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d');
  x.fillStyle = '#E9A0BC'; x.fillRect(0, 0, W, H);

  // the weave itself: two sets of diagonal threads
  const grainC = document.createElement('canvas'); grainC.width = W; grainC.height = H;
  const g = grainC.getContext('2d');
  g.fillStyle = '#808080'; g.fillRect(0, 0, W, H);
  for (const [step, off, light, dark] of [[7, 0, '#c8c8c8', '#4a4a4a'], [11, 4, '#b0b0b0', '#5a5a5a']]) {
    for (let i = -H; i < W + H; i += step) {
      g.strokeStyle = light; g.lineWidth = 1.6;
      g.beginPath(); g.moveTo(i + off, 0); g.lineTo(i + off + H, H); g.stroke();
      g.strokeStyle = dark; g.lineWidth = 1.1;
      g.beginPath(); g.moveTo(i + off + step * 0.5, 0); g.lineTo(i + off + step * 0.5 + H, H); g.stroke();
    }
  }
  // speckle
  for (let i = 0; i < 16000; i++) {
    const px = Math.random() * W, py = Math.random() * H;
    g.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.1)';
    g.fillRect(px, py, 1.6, 1.6);
  }

  // tint the weave over the olive base so the threads read in colour
  x.globalCompositeOperation = 'overlay';
  x.globalAlpha = 0.85;
  x.drawImage(grainC, 0, 0);
  x.globalCompositeOperation = 'source-over';
  x.globalAlpha = 1;

  // printed clover, repeating along the strap, grained by the weave underneath
  const count = Math.round(W / 300), step = W / count, sz = Math.round(H * 0.56);
  const mask = document.createElement('canvas'); mask.width = W; mask.height = H;
  const mx = mask.getContext('2d');
  for (let i = 0; i < count; i++) clover(mx, i * step + step / 2, H / 2, sz / 2, '#000');
  const layer = document.createElement('canvas'); layer.width = W; layer.height = H;
  const lx = layer.getContext('2d');
  lx.fillStyle = '#9E3A63'; lx.fillRect(0, 0, W, H);
  lx.globalCompositeOperation = 'overlay';
  lx.drawImage(grainC, 0, 0);
  lx.globalCompositeOperation = 'destination-in';
  lx.drawImage(mask, 0, 0);
  x.globalAlpha = 0.88;
  x.drawImage(layer, 0, 0);
  x.globalAlpha = 1;

  // darker edges, like a woven selvedge
  const edge = x.createLinearGradient(0, 0, 0, H);
  edge.addColorStop(0, 'rgba(0,0,0,0.3)'); edge.addColorStop(0.12, 'rgba(0,0,0,0)');
  edge.addColorStop(0.88, 'rgba(0,0,0,0)'); edge.addColorStop(1, 'rgba(0,0,0,0.3)');
  x.fillStyle = edge; x.fillRect(0, 0, W, H);

  const map = makeTex(c);
  map.wrapS = THREE.RepeatWrapping;
  const bump = new THREE.CanvasTexture(grainC);
  bump.wrapS = THREE.RepeatWrapping;
  bump.anisotropy = map.anisotropy;
  return { map, bump, aspect: W / H };
}

/* ---------- Card mesh ---------- */
function cardShape() {
  const s = new THREE.Shape(), w = CW / 2, h = CH / 2, r = CR;
  s.moveTo(-w + r, -h); s.lineTo(w - r, -h); s.quadraticCurveTo(w, -h, w, -h + r);
  s.lineTo(w, h - r); s.quadraticCurveTo(w, h, w - r, h); s.lineTo(-w + r, h);
  s.quadraticCurveTo(-w, h, -w, h - r); s.lineTo(-w, -h + r); s.quadraticCurveTo(-w, -h, -w + r, -h);
  return s;
}
function faceGeo(shape) {
  const g = new THREE.ShapeGeometry(shape, 12);
  const p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) + CW / 2) / CW, (p.getY(i) + CH / 2) / CH);
  uv.needsUpdate = true;
  return g;
}
const cardGroup = new THREE.Group();
cardGroup.matrixAutoUpdate = false;
scene.add(cardGroup);

function faceMat(map) {
  return new THREE.MeshPhysicalMaterial({
    map, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.32,
    roughness: 0.42, clearcoat: 1, clearcoatRoughness: 0.12, metalness: 0,
  });
}
const shape = cardShape();
const front = new THREE.Mesh(faceGeo(shape), faceMat(null));
front.position.z = CT / 2 + 0.0005;
const back = new THREE.Mesh(faceGeo(shape), faceMat(null));
back.rotation.y = Math.PI; back.position.z = -CT / 2 - 0.0005;
const edgeGeo = new THREE.ExtrudeGeometry(shape, { depth: CT, bevelEnabled: false, curveSegments: 12 });
edgeGeo.translate(0, 0, -CT / 2);
const edge = new THREE.Mesh(edgeGeo, [new THREE.MeshBasicMaterial({ visible: false }), new THREE.MeshStandardMaterial({ color: 0xe9e7e1, roughness: 0.5 })]);
[front, back, edge].forEach(m => { m.castShadow = true; cardGroup.add(m); });
const pickables = [front, back, edge];

/* ---------- Clip ---------- */
const metal = new THREE.MeshStandardMaterial({ color: 0xcfcfcf, metalness: 1, roughness: 0.28 });
const clip = new THREE.Group();
clip.matrixAutoUpdate = false;
const ringR = 0.07;
const ring = new THREE.Mesh(new THREE.TorusGeometry(ringR, 0.016, 16, 48), metal);
const bar = new THREE.Mesh(new THREE.BoxGeometry(0.075, 1, 0.026), metal);
const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.15, 20), metal);
pin.rotation.z = Math.PI / 2;
[ring, bar, pin].forEach(m => { m.castShadow = true; clip.add(m); });
scene.add(clip);

/* ---------- Strap ribbon ---------- */
const SAMPLES = 110;
const strapGeo = new THREE.BufferGeometry();
const sPos = new Float32Array(SAMPLES * 2 * 3), sUv = new Float32Array(SAMPLES * 2 * 2);
const idx = [];
for (let i = 0; i < SAMPLES - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
strapGeo.setIndex(idx);
strapGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
strapGeo.setAttribute('uv', new THREE.BufferAttribute(sUv, 2));
const strapMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, side: THREE.DoubleSide, bumpScale: 0.8 });
const strap = new THREE.Mesh(strapGeo, strapMat);
strap.castShadow = true; strap.frustumCulled = false;
scene.add(strap);

/* ---------- Verlet physics ---------- */
const N = 16;                            // rope segments
const P = [], PREV = [], INV = [];
const add = (v, inv) => { P.push(v.clone()); PREV.push(v.clone()); INV.push(inv); return P.length - 1; };
const rope = [];
for (let i = 0; i <= N; i++) rope.push(add(new THREE.Vector3(), i === 0 ? 0 : 1));
const TL = add(new THREE.Vector3(), 0.22), TR = add(new THREE.Vector3(), 0.22),
      BR = add(new THREE.Vector3(), 0.22), BL = add(new THREE.Vector3(), 0.22);
const END = rope[N];

const cons = [];
const link = (a, b, len, k = 1) => { const c = { a, b, len, k }; cons.push(c); return c; };
const ropeCons = [], ropeBend = [];
for (let i = 0; i < N; i++) ropeCons.push(link(rope[i], rope[i + 1], 0.1));
for (let i = 0; i < N - 1; i++) ropeBend.push(link(rope[i], rope[i + 2], 0.2, 0.04));
link(END, TL, HINGE); link(END, TR, HINGE);
const diag = Math.hypot(CW, CH);
link(TL, TR, CW); link(TR, BR, CH); link(BR, BL, CW); link(BL, TL, CH); link(TL, BR, diag); link(TR, BL, diag);

const anchor = new THREE.Vector3();
let view = { w: 1, h: 1, desktop: true }, ropeLen = 3;
let initialised = false;

function layout() {
  const W = canvas.clientWidth, H = canvas.clientHeight;
  if (!W || !H) return;
  renderer.setSize(W, H, false);
  const aspect = W / H;
  const desktop = W > 760;
  let worldH = desktop ? Math.max(CH / 0.5, CW / (0.3 * aspect)) : Math.max(CH / 0.34, CW / (0.46 * aspect));
  // phones: fit the pass in the space above the headline so it never covers the text
  let mobileBottomPx = 0;
  if (!desktop) {
    const copy = document.querySelector('.copy');
    const copyTop = copy ? copy.getBoundingClientRect().top - canvas.getBoundingClientRect().top : H * 0.55;
    mobileBottomPx = Math.max(H * 0.3, copyTop - 14);
    const avail = mobileBottomPx - 70;              // room below the top buttons
    const cardPx = CH / worldH * H;
    if (cardPx > avail) worldH = CH * H / Math.max(avail, H * 0.18);
  }
  const worldW = worldH * aspect;
  const D = worldH / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  camera.aspect = aspect; camera.position.set(0, 0, D); camera.lookAt(0, 0, 0); camera.updateProjectionMatrix();
  sun.position.set(-2.2, 4.5, D * 0.7); sun.target.position.set(0, 0, 0);
  view = { w: worldW, h: worldH, desktop };
  const ax = desktop ? (Math.min(0.7, 0.5 + 0.18 * Math.min(1, aspect / 1.4)) - 0.5) * worldW : 0;
  const restCenterY = desktop ? -0.03 * worldH : (0.5 - mobileBottomPx / H) * worldH + CH / 2;
  anchor.set(ax, worldH / 2 + 0.8, 0);
  ropeLen = anchor.y - (restCenterY + CH / 2 + CLIP_UP);
  const seg = ropeLen / N;
  ropeCons.forEach(c => c.len = seg);
  ropeBend.forEach(c => c.len = seg * 2);
  if (!initialised) { placeInitial(restCenterY); initialised = true; }
}

function placeInitial(cy) {
  const theta = reduceMotion ? 0 : (view.desktop ? 0.75 : 0.32);
  const pts = [];
  const top = new THREE.Vector3(anchor.x, cy + CH / 2 + CLIP_UP, 0);
  for (let i = 0; i <= N; i++) pts[rope[i]] = new THREE.Vector3().lerpVectors(anchor, top, i / N);
  pts[TL] = new THREE.Vector3(anchor.x - CW / 2, cy + CH / 2, 0.02);
  pts[TR] = new THREE.Vector3(anchor.x + CW / 2, cy + CH / 2, -0.02);
  pts[BR] = new THREE.Vector3(anchor.x + CW / 2, cy - CH / 2, -0.02);
  pts[BL] = new THREE.Vector3(anchor.x - CW / 2, cy - CH / 2, 0.02);
  const c = Math.cos(theta), s = Math.sin(theta);
  pts.forEach((p, i) => {
    const dx = p.x - anchor.x, dy = p.y - anchor.y;
    p.set(anchor.x + dx * c - dy * s, anchor.y + dx * s + dy * c, p.z);
    P[i].copy(p); PREV[i].copy(p);
  });
}

/* card frame */
const fx = new THREE.Vector3(), fy = new THREE.Vector3(), fz = new THREE.Vector3(), fc = new THREE.Vector3();
const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3();
function cardFrame() {
  fc.copy(P[TL]).add(P[TR]).add(P[BR]).add(P[BL]).multiplyScalar(0.25);
  fx.copy(P[TR]).sub(P[TL]).add(tmp.copy(P[BR]).sub(P[BL])).normalize();
  fy.copy(P[TL]).sub(P[BL]).add(tmp.copy(P[TR]).sub(P[BR]));
  fy.addScaledVector(fx, -fx.dot(fy)).normalize();
  fz.crossVectors(fx, fy);
}

/* drag state */
const drag = { on: false, w: [0, 0, 0, 0], target: new THREE.Vector3(), z0: 0, lift: 0, downAt: 0, sx: 0, sy: 0, moved: false, id: null };
let targetYaw = 0, lastYaw = 0;
const corners = [TL, TR, BR, BL];
const G = -15, DT = 1 / 120, DAMP = 0.987, ITER = 14;

function wrap(a) { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; }

function step() {
  P[rope[0]].copy(anchor); PREV[rope[0]].copy(anchor);
  for (let i = 0; i < P.length; i++) {
    if (!INV[i]) continue;
    const p = P[i], q = PREV[i];
    const vx = (p.x - q.x) * DAMP, vy = (p.y - q.y) * DAMP, vz = (p.z - q.z) * DAMP;
    q.copy(p);
    p.x += vx; p.y += vy + G * DT * DT; p.z += vz;
  }
  // yaw spring: keeps the chosen face toward the viewer, like a real badge settling
  cardFrame();
  const yaw = Math.atan2(fz.x, fz.z);
  const rate = wrap(yaw - lastYaw) / DT; lastYaw = yaw;
  const k = drag.on ? 6 : 26, c = drag.on ? 3 : 4.2;
  const dw = (wrap(targetYaw - yaw) * k - rate * c) * DT;
  for (const i of corners) {
    const rx = P[i].x - fc.x, rz = P[i].z - fc.z;
    P[i].x += rz * dw * DT; P[i].z += -rx * dw * DT;
  }
  if (drag.on) drag.lift = Math.min(1, drag.lift + DT * 4);
  for (let it = 0; it < ITER; it++) {
    for (const cn of cons) {
      const a = P[cn.a], b = P[cn.b], wa = INV[cn.a], wb = INV[cn.b], ws = wa + wb;
      if (!ws) continue;
      tmp.subVectors(b, a);
      const d = tmp.length() || 1e-6;
      const diff = (d - cn.len) / d * cn.k / ws;
      a.addScaledVector(tmp, diff * wa);
      b.addScaledVector(tmp, -diff * wb);
    }
    if (drag.on) {
      const w = drag.w;
      tmp.set(0, 0, 0);
      for (let j = 0; j < 4; j++) tmp.addScaledVector(P[corners[j]], w[j]);
      tmp2.copy(drag.target); tmp2.z = drag.z0 + 0.35 * drag.lift;
      tmp2.sub(tmp);
      const s2 = w[0] * w[0] + w[1] * w[1] + w[2] * w[2] + w[3] * w[3];
      for (let j = 0; j < 4; j++) P[corners[j]].addScaledVector(tmp2, w[j] / s2 * 0.6);
    }
    P[rope[0]].copy(anchor);
  }
}

/* ---------- Render sync ---------- */
const ropeVecs = rope.map(() => new THREE.Vector3());
const curve = new THREE.CatmullRomCurve3(ropeVecs, false, 'centripetal');
const samples = Array.from({ length: SAMPLES }, () => new THREE.Vector3());
const hole = new THREE.Vector3(), up = new THREE.Vector3(), side = new THREE.Vector3(), T = new THREE.Vector3(), X = new THREE.Vector3();
const m4 = new THREE.Matrix4(), bx = new THREE.Vector3(), bz = new THREE.Vector3();
let TEX_LEN = STRAP_W * 16;

function sync() {
  cardFrame();
  m4.makeBasis(fx, fy, fz).setPosition(fc);
  cardGroup.matrix.copy(m4); cardGroup.matrixWorldNeedsUpdate = true;

  // clip from strap end down to the card's slot
  hole.copy(fc).addScaledVector(fy, HOLE_Y);
  up.subVectors(P[END], hole); const span = up.length(); up.normalize();
  bx.copy(fx).addScaledVector(up, -fx.dot(up)).normalize();
  bz.crossVectors(bx, up);
  const ringC = tmp.copy(P[END]).addScaledVector(up, -ringR * 0.6);
  clip.matrix.makeBasis(bx, up, bz).setPosition(ringC); clip.matrixWorldNeedsUpdate = true;
  const barLen = Math.max(0.05, span - ringR * 1.6);
  ring.position.set(0, 0, 0);
  bar.scale.set(1, barLen, 1); bar.position.set(0, -ringR - barLen / 2 + 0.01, 0);
  pin.position.set(0, -ringR - barLen + 0.01, 0);

  // strap ribbon
  rope.forEach((r, i) => ropeVecs[i].copy(P[r]));
  ropeVecs[N].copy(P[END]).addScaledVector(up, -ringR * 0.25);
  for (let i = 0; i < SAMPLES; i++) curve.getPoint(i / (SAMPLES - 1), samples[i]);
  let along = 0;
  for (let i = 0; i < SAMPLES; i++) {
    const a = samples[Math.max(0, i - 1)], b = samples[Math.min(SAMPLES - 1, i + 1)];
    T.subVectors(b, a).normalize();
    if (i > 0) along += samples[i].distanceTo(samples[i - 1]);
    const t = i / (SAMPLES - 1), e = t * t * (3 - 2 * t);
    X.set(1, 0, 0).multiplyScalar(1 - e).addScaledVector(fx, e);
    if (X.lengthSq() < 1e-4) X.set(0, 0, 1);
    side.copy(X).addScaledVector(T, -X.dot(T));
    if (side.lengthSq() < 1e-6) side.set(1, 0, 0);
    side.normalize().multiplyScalar(STRAP_W / 2);
    const s = samples[i], o = i * 6;
    sPos[o] = s.x - side.x; sPos[o + 1] = s.y - side.y; sPos[o + 2] = s.z - side.z;
    sPos[o + 3] = s.x + side.x; sPos[o + 4] = s.y + side.y; sPos[o + 5] = s.z + side.z;
    const u = -along / TEX_LEN;
    sUv[i * 4] = u; sUv[i * 4 + 1] = 1; sUv[i * 4 + 2] = u; sUv[i * 4 + 3] = 0;
  }
  strapGeo.attributes.position.needsUpdate = true;
  strapGeo.attributes.uv.needsUpdate = true;
  strapGeo.computeVertexNormals();
}

/* ---------- Pointer ---------- */
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
function setNdc(e) {
  const r = canvas.getBoundingClientRect();
  ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
}
function pick(e) { setNdc(e); cardGroup.updateMatrixWorld(true); return ray.intersectObjects(pickables, false)[0]; }
function planePoint(z, out) {
  const o = ray.ray.origin, d = ray.ray.direction;
  const t = (z - o.z) / (d.z || -1e-6);
  return out.copy(o).addScaledVector(d, t);
}
canvas.addEventListener('pointerdown', e => {
  const hit = pick(e);
  if (!hit) return;
  const local = cardGroup.worldToLocal(hit.point.clone());
  const u = THREE.MathUtils.clamp((local.x + CW / 2) / CW, 0, 1);
  const v = THREE.MathUtils.clamp((CH / 2 - local.y) / CH, 0, 1);
  drag.w = [(1 - u) * (1 - v), u * (1 - v), u * v, (1 - u) * v];
  drag.z0 = hit.point.z; drag.lift = 0;
  drag.target.copy(hit.point);
  drag.on = true; drag.id = e.pointerId; drag.downAt = performance.now(); drag.sx = e.clientX; drag.sy = e.clientY; drag.moved = false;
  canvas.setPointerCapture(e.pointerId);
  canvas.style.cursor = 'grabbing';
});
canvas.addEventListener('pointermove', e => {
  if (drag.on && e.pointerId === drag.id) {
    setNdc(e);
    planePoint(drag.z0, drag.target);
    drag.target.x = THREE.MathUtils.clamp(drag.target.x, -view.w / 2, view.w / 2);
    drag.target.y = THREE.MathUtils.clamp(drag.target.y, -view.h / 2, view.h / 2);
    if (Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 6) drag.moved = true;
  } else if (e.pointerType === 'mouse') {
    canvas.style.cursor = pick(e) ? 'grab' : 'default';
  }
});
function release(e) {
  if (!drag.on || e.pointerId !== drag.id) return;
  drag.on = false;
  if (!drag.moved && performance.now() - drag.downAt < 350) flip();
  canvas.style.cursor = e.pointerType === 'mouse' ? 'grab' : 'default';
}
canvas.addEventListener('pointerup', release);
canvas.addEventListener('pointercancel', release);
function flip() {
  targetYaw = wrap(targetYaw + Math.PI);
  // a nudge so the spin direction is decided, plus a small hop
  cardFrame();
  for (const i of corners) {
    const rx = P[i].x - fc.x;
    PREV[i].z += rx * 0.06;
    PREV[i].y -= 0.012;
  }
}
canvas.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); flip(); } });

/* ---------- Boot ---------- */
await fontsReady();
let photo = null;
try { photo = await loadImage(CARD_SRC); } catch (e) { photo = null; }
front.material.map = front.material.emissiveMap = frontTexture(photo);
back.material.map = back.material.emissiveMap = backTexture();
front.material.needsUpdate = back.material.needsUpdate = true;
try {
  const st = strapTexture();
  strapMat.map = st.map; strapMat.bumpMap = st.bump; strapMat.needsUpdate = true;
  TEX_LEN = STRAP_W * st.aspect;
} catch (e) { strapMat.color.set(0xE9A0BC); }

layout();
new ResizeObserver(() => layout()).observe(canvas);

let acc = 0, last = performance.now();
function frame(now) {
  if (!canvas.offsetParent) { last = now; requestAnimationFrame(frame); return; }
  acc += Math.min(0.05, (now - last) / 1000); last = now;
  let n = 0;
  while (acc >= DT && n < 6) { step(); acc -= DT; n++; }
  sync();
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
cardFrame(); lastYaw = Math.atan2(fz.x, fz.z);
requestAnimationFrame(frame);

}

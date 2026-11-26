import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
/* ================================================================
   NOIR / ONE — rendu « horloger » : éclairage studio HDR, matériaux
   physiques, textures procédurales (soleillé, perlage, Genève, cuir),
   mouvement mécanique animé, verre saphir à transmission réelle.
   ================================================================ */

const canvas = document.querySelector('#scene');
const stageContainer = document.querySelector('.stage');

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
} catch (e) {
  document.querySelector('#loader span').textContent = 'WebGL indisponible sur cet appareil';
  throw e;
}
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.06;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();

/* --- Environnement studio (réflexions HDR sur les métaux) --- */
const pmrem = new THREE.PMREMGenerator(renderer);
const envTex = pmrem.fromScene(new RoomEnvironment(), 0.035).texture;
scene.environment = envTex;

const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 120);
camera.position.set(0, 3.6, 12.2);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.minDistance = 3.4;
controls.maxDistance = 14;
controls.enablePan = false;
controls.rotateSpeed = 0.62;
controls.autoRotateSpeed = 0.55;
controls.target.set(0, 0, 0);

/* --- Éclairage physique --- */
scene.add(new THREE.HemisphereLight(0xcfd9ec, 0x191410, 0.5));

const keyLight = new THREE.DirectionalLight(0xfff0d8, 2.3);
keyLight.position.set(3.4, 4.8, 4.6);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(2048, 2048);
keyLight.shadow.camera.near = 1;
keyLight.shadow.camera.far = 18;
keyLight.shadow.camera.left = -4.4;
keyLight.shadow.camera.right = 4.4;
keyLight.shadow.camera.top = 4.4;
keyLight.shadow.camera.bottom = -4.4;
keyLight.shadow.bias = -0.00018;
keyLight.shadow.normalBias = 0.02;
keyLight.shadow.radius = 5;
scene.add(keyLight);

const fillLight = new THREE.DirectionalLight(0xbdd2f5, 0.85);
fillLight.position.set(-4.8, 1.5, 3.4);
scene.add(fillLight);

const backLight = new THREE.DirectionalLight(0xffffff, 1.1);
backLight.position.set(-1.6, 3.0, -5.4);
scene.add(backLight);

const rimGold = new THREE.PointLight(0xd8b779, 7, 9, 2);
rimGold.position.set(-2.6, 1.7, -2.4);
scene.add(rimGold);

/* --- Sol : capteur d'ombre + podium dégradé --- */
const GROUND_Y = -2.45;

function radialGradientTexture(inner, outer) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(128, 128, 8, 128, 128, 128);
  g.addColorStop(0, inner);
  g.addColorStop(1, outer);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(c);
}

const shadowCatcher = new THREE.Mesh(new THREE.CircleGeometry(4.6, 64), new THREE.ShadowMaterial({ opacity: 0.42 }));
shadowCatcher.rotation.x = -Math.PI / 2;
shadowCatcher.position.y = GROUND_Y;
shadowCatcher.receiveShadow = true;
scene.add(shadowCatcher);

const podium = new THREE.Mesh(
  new THREE.CircleGeometry(3.8, 64),
  new THREE.MeshBasicMaterial({ map: radialGradientTexture('#23262f', 'rgba(10,11,15,0)'), transparent: true, depthWrite: false })
);
podium.rotation.x = -Math.PI / 2;
podium.position.y = GROUND_Y - 0.004;
scene.add(podium);

/* ================================================================
   TEXTURES PROCÉDURALES (canvas)
   ================================================================ */
function canvasTex(c, srgb = false, repeat = null) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.repeat.set(repeat[0], repeat[1]);
  return t;
}

/* Métal brossé : micro-rayures (roughness map) */
function buildBrushedCanvas(base = 0.38, amp = 0.16) {
  const S = 512;
  const c = document.createElement('canvas'); c.width = c.height = S;
  const ctx = c.getContext('2d');
  const b = Math.round(base * 255);
  ctx.fillStyle = `rgb(${b},${b},${b})`;
  ctx.fillRect(0, 0, S, S);
  for (let i = 0; i < 2800; i++) {
    const v = Math.round(Math.max(0.1, Math.min(0.85, base + (Math.random() - 0.5) * amp)) * 255);
    ctx.strokeStyle = `rgba(${v},${v},${v},${(0.25 + Math.random() * 0.5).toFixed(2)})`;
    ctx.lineWidth = Math.random() < 0.88 ? 1 : 2;
    const p = Math.random() * S;
    ctx.beginPath(); ctx.moveTo(0, p); ctx.lineTo(S, p); ctx.stroke();
  }
  return c;
}

/* Cadran soleillé : dégradé radial + 260 rayons + piste minute + textes */
function buildDialCanvas(d) {
  const S = 1024, R = S / 2, cx = R, cy = R;
  const c = document.createElement('canvas'); c.width = c.height = S;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(cx, cy - R * 0.22, R * 0.05, cx, cy, R);
  g.addColorStop(0, d.hi); g.addColorStop(0.6, d.base); g.addColorStop(1, d.edge);
  ctx.fillStyle = g; ctx.fillRect(0, 0, S, S);

  const N = 260;
  for (let i = 0; i < N; i++) {
    const a0 = (i / N) * Math.PI * 2, a1 = ((i + 0.5) / N) * Math.PI * 2;
    const lum = i % 2 ? 255 : 0;
    const al = (0.016 + Math.random() * 0.03) * (i % 2 ? 1 : 0.8);
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, R, a0, a1); ctx.closePath();
    ctx.fillStyle = `rgba(${lum},${lum},${lum},${al.toFixed(3)})`;
    ctx.fill();
  }

  const v = ctx.createRadialGradient(cx, cy, R * 0.5, cx, cy, R);
  v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.45)');
  ctx.fillStyle = v; ctx.fillRect(0, 0, S, S);

  ctx.save(); ctx.translate(cx, cy);
  for (let i = 0; i < 60; i++) {
    const major = i % 5 === 0;
    ctx.save(); ctx.rotate(i * Math.PI / 30);
    ctx.strokeStyle = d.track;
    ctx.lineWidth = major ? 5.5 : 2.2;
    ctx.globalAlpha = major ? 1 : 0.62;
    ctx.beginPath(); ctx.moveTo(0, -R * 0.965); ctx.lineTo(0, -R * (major ? 0.905 : 0.935)); ctx.stroke();
    ctx.restore();
  }
  ctx.restore();

  ctx.fillStyle = d.text; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.letterSpacing = '7px';
  ctx.font = `700 ${Math.round(R * 0.074)}px Manrope, sans-serif`;
  ctx.fillText('NOIR / ONE', cx + 4, cy - R * 0.40);
  ctx.letterSpacing = '3px';
  ctx.globalAlpha = 0.85;
  ctx.font = `500 ${Math.round(R * 0.038)}px 'DM Mono', monospace`;
  ctx.fillText('A U T O M A T I Q U E', cx + 2, cy - R * 0.318);
  ctx.font = `400 ${Math.round(R * 0.034)}px 'DM Mono', monospace`;
  ctx.fillText('CAL. N-01', cx + 2, cy + R * 0.180);
  ctx.globalAlpha = 1;
  ctx.letterSpacing = '0px';
  return c;
}

/* Azurage snailé des compteurs */
function buildSnailCanvas() {
  const S = 256;
  const c = document.createElement('canvas'); c.width = c.height = S;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#131a24'; ctx.fillRect(0, 0, S, S);
  ctx.translate(S / 2, S / 2);
  for (let r = S * 0.49; r > 3; r -= 4.2) {
    ctx.strokeStyle = `rgba(190,205,225,${(0.045 + Math.random() * 0.05).toFixed(3)})`;
    ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = 'rgba(0,0,0,0.26)';
    ctx.beginPath(); ctx.arc(0, 0, r - 2.1, 0, Math.PI * 2); ctx.stroke();
  }
  return c;
}

/* Perlage de platine */
function buildPerlageCanvas() {
  const S = 512;
  const c = document.createElement('canvas'); c.width = c.height = S;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#343841'; ctx.fillRect(0, 0, S, S);
  const step = 46;
  let row = 0;
  for (let y = 0; y < S + step; y += step * 0.62, row++) {
    const off = (row % 2) * step / 2;
    for (let x = 0; x < S + step; x += step) {
      ctx.strokeStyle = 'rgba(235,240,250,0.07)';
      ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.arc(x + off, y, step * 0.6, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = 'rgba(0,0,0,0.28)';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(x + off, y, step * 0.6 - 3, 0, Math.PI * 2); ctx.stroke();
    }
  }
  return c;
}

/* Côtes de Genève */
function buildStripesCanvas() {
  const S = 512;
  const c = document.createElement('canvas'); c.width = c.height = S;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#7d848f'; ctx.fillRect(0, 0, S, S);
  const w = 64;
  for (let x = 0; x < S; x += w) {
    const g = ctx.createLinearGradient(x, 0, x + w, 0);
    g.addColorStop(0, 'rgba(255,255,255,0.16)');
    g.addColorStop(0.45, 'rgba(255,255,255,0.03)');
    g.addColorStop(0.75, 'rgba(0,0,0,0.22)');
    g.addColorStop(1, 'rgba(0,0,0,0.05)');
    ctx.fillStyle = g; ctx.fillRect(x, 0, w, S);
  }
  return c;
}

/* Cuir grainé (carte couleur + bump) */
function buildLeatherCanvases() {
  const S = 512;
  const c = document.createElement('canvas'); c.width = c.height = S;
  const ctx = c.getContext('2d');
  const cb = document.createElement('canvas'); cb.width = cb.height = S;
  const ctxb = cb.getContext('2d');
  ctx.fillStyle = '#241b16'; ctx.fillRect(0, 0, S, S);
  ctxb.fillStyle = '#808080'; ctxb.fillRect(0, 0, S, S);
  for (let i = 0; i < 15000; i++) {
    const x = Math.random() * S, y = Math.random() * S;
    const r = 0.6 + Math.random() * 2.2, a = Math.random() * Math.PI;
    const dark = Math.random() < 0.55;
    const alpha = 0.05 + Math.random() * 0.10;
    ctx.fillStyle = dark ? `rgba(8,5,3,${alpha.toFixed(3)})` : `rgba(210,170,130,${(alpha * 0.5).toFixed(3)})`;
    ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.6, a, 0, Math.PI * 2); ctx.fill();
    const gch = dark ? 88 : 168;
    ctxb.fillStyle = `rgba(${gch},${gch},${gch},${alpha.toFixed(3)})`;
    ctxb.beginPath(); ctxb.ellipse(x, y, r, r * 0.6, a, 0, Math.PI * 2); ctxb.fill();
  }
  for (let i = 0; i < 60; i++) {
    const x0 = Math.random() * S, y0 = Math.random() * S;
    ctx.strokeStyle = `rgba(5,3,2,${(0.06 + Math.random() * 0.08).toFixed(2)})`;
    ctx.lineWidth = 1 + Math.random();
    ctx.beginPath(); ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo(x0 + (Math.random() - 0.5) * 90, y0 + (Math.random() - 0.5) * 90, x0 + (Math.random() - 0.5) * 140, y0 + (Math.random() - 0.5) * 140);
    ctx.stroke();
  }
  return { map: c, bump: cb };
}

/* Caoutchouc moulé : cannelures + grain */
function buildRubberCanvas() {
  const S = 512;
  const c = document.createElement('canvas'); c.width = c.height = S;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#7a7a7a'; ctx.fillRect(0, 0, S, S);
  for (let x = 0; x < S; x += 18) {
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(x, 0, 5, S);
    ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.fillRect(x + 9, 0, 4, S);
  }
  for (let i = 0; i < 5000; i++) {
    const g = Math.random() < 0.5 ? 40 : 200;
    ctx.fillStyle = `rgba(${g},${g},${g},0.05)`;
    ctx.fillRect(Math.random() * S, Math.random() * S, 2, 2);
  }
  return c;
}

/* Guichet de date : la vraie date du jour */
function buildDateCanvas(num) {
  const c = document.createElement('canvas'); c.width = 128; c.height = 96;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 96);
  g.addColorStop(0, '#f7f4ea'); g.addColorStop(1, '#d7d2c2');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 96);
  ctx.fillStyle = '#15161a';
  ctx.font = '700 60px Manrope, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(num, 64, 52);
  return c;
}

/* ================================================================
   MATÉRIAUX PHYSIQUES
   ================================================================ */
const brushedCanvas = buildBrushedCanvas();
const texBrushed = canvasTex(brushedCanvas, false, [2, 2]);
const texBrushedSoft = canvasTex(buildBrushedCanvas(0.3, 0.1), false, [3, 3]);

const mBrushed = new THREE.MeshPhysicalMaterial({ color: 0xb8bbc0, metalness: 1.0, roughness: 1.0, roughnessMap: texBrushed, envMapIntensity: 1.0 });
const mPolished = new THREE.MeshPhysicalMaterial({ color: 0xb8bbc0, metalness: 1.0, roughness: 0.14, clearcoat: 0.35, clearcoatRoughness: 0.25, envMapIntensity: 1.25 });
const mGold = new THREE.MeshPhysicalMaterial({ color: 0xd4af6e, metalness: 1.0, roughness: 0.18, envMapIntensity: 1.15 });
const mDarkMetal = new THREE.MeshStandardMaterial({ color: 0x22262e, metalness: 0.9, roughness: 0.38 });
const mSteel2 = new THREE.MeshPhysicalMaterial({ color: 0xbfc5cd, metalness: 1.0, roughness: 0.28, envMapIntensity: 1.0 });
const mBrass = new THREE.MeshPhysicalMaterial({ color: 0xc9a55e, metalness: 1.0, roughness: 0.3, envMapIntensity: 1.0 });
const mRuby = new THREE.MeshPhysicalMaterial({ color: 0xa3122c, metalness: 0.1, roughness: 0.12, clearcoat: 1, envMapIntensity: 1.2 });
const mRehaut = new THREE.MeshStandardMaterial({ color: 0x0a0c11, metalness: 0.65, roughness: 0.4, side: THREE.DoubleSide });
const mHands = new THREE.MeshPhysicalMaterial({ color: 0xe8e9ee, metalness: 0.85, roughness: 0.16, envMapIntensity: 1.3 });
const mLume = new THREE.MeshStandardMaterial({ color: 0xd9f2de, emissive: 0x8fe0a8, emissiveIntensity: 0.55, roughness: 0.5 });

const leatherCanvases = buildLeatherCanvases();
const mLeather = new THREE.MeshPhysicalMaterial({
  map: canvasTex(leatherCanvases.map, true, [2, 1]),
  bumpMap: canvasTex(leatherCanvases.bump, false, [2, 1]),
  bumpScale: 0.35, roughness: 0.58, metalness: 0.0,
  clearcoat: 0.22, clearcoatRoughness: 0.5, envMapIntensity: 0.5
});
const mThread = new THREE.MeshStandardMaterial({ color: 0xd9c9a8, roughness: 0.85 });
const mRubber = new THREE.MeshPhysicalMaterial({
  color: 0x27405a, bumpMap: canvasTex(buildRubberCanvas(), false, [3, 1]),
  bumpScale: 0.5, roughness: 0.52, metalness: 0.05, envMapIntensity: 0.6
});

const mPlate = new THREE.MeshPhysicalMaterial({ map: canvasTex(buildPerlageCanvas(), true, [1, 1]), color: 0xffffff, metalness: 0.85, roughness: 0.42, envMapIntensity: 0.55 });
const mStripes = new THREE.MeshPhysicalMaterial({ map: canvasTex(buildStripesCanvas(), true, [1, 1]), color: 0xffffff, metalness: 1.0, roughness: 0.34, envMapIntensity: 0.8 });
const mRotor = new THREE.MeshPhysicalMaterial({ map: canvasTex(buildStripesCanvas(), true, [1, 1]), color: 0xffffff, metalness: 1.0, roughness: 0.24, envMapIntensity: 0.9 });

const mGlass = new THREE.MeshPhysicalMaterial({
  color: 0xf2f7ff, metalness: 0, roughness: 0.02,
  transmission: 1.0, thickness: 0.09, ior: 1.77,
  clearcoat: 1.0, clearcoatRoughness: 0.03,
  envMapIntensity: 1.3, specularIntensity: 1.1
});
const mGlassBack = mGlass.clone();
mGlassBack.roughness = 0.045;

const mXray = new THREE.MeshPhysicalMaterial({ color: 0x9cb7d4, metalness: 0.4, roughness: 0.22, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide });
const mGlassX = new THREE.MeshBasicMaterial({ color: 0xaac8ee, transparent: true, opacity: 0.06, depthWrite: false });

const subMat = new THREE.MeshPhysicalMaterial({ map: canvasTex(buildSnailCanvas(), true), color: 0xffffff, roughness: 0.5, metalness: 0.35, envMapIntensity: 0.4 });

/* ================================================================
   AIDES GÉOMÉTRIE
   ================================================================ */
function add(parent, geo, matr, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, matr);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function roundedBoxGeo(w, h, d, r) {
  const shape = new THREE.Shape();
  shape.moveTo(-w / 2 + r, -h / 2);
  shape.lineTo(w / 2 - r, -h / 2);
  shape.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r);
  shape.lineTo(w / 2, h / 2 - r);
  shape.quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2);
  shape.lineTo(-w / 2 + r, h / 2);
  shape.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r);
  shape.lineTo(-w / 2, -h / 2 + r);
  shape.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.01, d - r * 0.7), bevelEnabled: true, bevelSegments: 3,
    steps: 1, bevelSize: r * 0.35, bevelThickness: r * 0.35, curveSegments: 6
  });
  geo.center();
  return geo;
}

function batonGeo() {
  const s = new THREE.Shape();
  s.moveTo(-0.023, -0.068); s.lineTo(0.023, -0.068);
  s.lineTo(0.014, 0.068); s.lineTo(-0.014, 0.068);
  s.closePath();
  return new THREE.ExtrudeGeometry(s, { depth: 0.012, bevelEnabled: true, bevelThickness: 0.005, bevelSize: 0.005, bevelSegments: 2 });
}

function dauphineGeo(len, wid, depth) {
  const s = new THREE.Shape();
  s.moveTo(0, -0.09);
  s.lineTo(wid / 2, 0);
  s.lineTo(wid * 0.26, len * 0.84);
  s.lineTo(0, len);
  s.lineTo(-wid * 0.26, len * 0.84);
  s.lineTo(-wid / 2, 0);
  s.closePath();
  return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: depth * 0.5, bevelSize: wid * 0.14, bevelSegments: 2 });
}

function makeGear(r, teeth, depth, matr) {
  const g = new THREE.Group();
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(r, r, depth, 36), matr);
  disc.rotation.x = Math.PI / 2; disc.castShadow = true;
  g.add(disc);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.26, r * 0.26, depth * 1.4, 16), mDarkMetal);
  hub.rotation.x = Math.PI / 2; g.add(hub);
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2;
    const hole = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.2, r * 0.2, depth * 1.6, 12), mDarkMetal);
    hole.rotation.x = Math.PI / 2;
    hole.position.set(Math.cos(a) * r * 0.55, Math.sin(a) * r * 0.55, 0);
    g.add(hole);
  }
  const tangW = Math.min(r * 0.34, (2 * Math.PI * r * 1.1 / teeth) * 0.42);
  for (let i = 0; i < teeth; i++) {
    const a = (i / teeth) * Math.PI * 2;
    const tooth = new THREE.Mesh(new THREE.BoxGeometry(r * 0.18, tangW, depth), matr);
    tooth.position.set(Math.cos(a) * (r + r * 0.07), Math.sin(a) * (r + r * 0.07), 0);
    tooth.rotation.z = a;
    tooth.castShadow = true;
    g.add(tooth);
  }
  return g;
}

function makeScrew(r = 0.02) {
  const g = new THREE.Group();
  const head = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.014, 16), mSteel2);
  head.rotation.x = Math.PI / 2; g.add(head);
  const slot = new THREE.Mesh(new THREE.BoxGeometry(r * 1.7, r * 0.5, 0.006), mDarkMetal);
  slot.position.z = 0.008;
  slot.rotation.z = Math.random() * Math.PI;
  g.add(slot);
  return g;
}
/* ================================================================
   ASSEMBLAGE DE LA MONTRE
   ================================================================ */
const watch = new THREE.Group();
scene.add(watch);

const gStrap = new THREE.Group();
const gCase = new THREE.Group();
const gMovement = new THREE.Group();
const gBack = new THREE.Group();
const gDial = new THREE.Group();
const gHands = new THREE.Group();
const gGlass = new THREE.Group();
watch.add(gStrap, gCase, gMovement, gBack, gDial, gHands, gGlass);

const xrayTargets = [];

/* ---------- Boîtier : profil tourné (usinage) ---------- */
const v2 = arr => arr.map(p => new THREE.Vector2(p[0], p[1]));

const body = add(gCase, new THREE.LatheGeometry(v2([
  [0.60, -0.235], [0.97, -0.235], [1.10, -0.185], [1.163, -0.045],
  [1.163, 0.05], [1.09, 0.135], [1.035, 0.155], [0.985, 0.155]
]), 128), mBrushed);
body.rotation.x = Math.PI / 2;
xrayTargets.push(body);

const bezel = add(gCase, new THREE.LatheGeometry(v2([
  [0.975, 0.15], [1.128, 0.15], [1.148, 0.195], [1.115, 0.252], [1.02, 0.272], [0.975, 0.272]
]), 128), mPolished);
bezel.rotation.x = Math.PI / 2;
xrayTargets.push(bezel);

/* carenage intérieur (rehaut) + liseré or */
const rehaut = add(gCase, new THREE.CylinderGeometry(0.955, 1.005, 0.092, 96, 1, true), mRehaut, 0, 0, 0.254);
rehaut.rotation.x = Math.PI / 2;
const goldRing = add(gCase, new THREE.TorusGeometry(0.985, 0.0075, 10, 96), mGold, 0, 0, 0.283);

/* ---------- Couronne guillochée + poussoirs ---------- */
const crown = new THREE.Group();
crown.position.set(1.235, 0, 0);
gCase.add(crown);
const stem = add(crown, new THREE.CylinderGeometry(0.075, 0.09, 0.12, 24), mPolished, -0.06, 0, 0);
stem.rotation.z = Math.PI / 2;
const crownBody = add(crown, new THREE.CylinderGeometry(0.155, 0.155, 0.16, 32), mBrushed, 0.05, 0, 0);
crownBody.rotation.z = Math.PI / 2;
xrayTargets.push(crownBody);
for (let i = 0; i < 24; i++) {
  const a = (i / 24) * Math.PI * 2;
  const knurl = add(crown, new THREE.BoxGeometry(0.16, 0.03, 0.05), mPolished, 0.05, Math.cos(a) * 0.155, Math.sin(a) * 0.155);
  knurl.rotation.x = a;
}
const crownCap = add(crown, new THREE.CylinderGeometry(0.145, 0.155, 0.035, 32), mPolished, 0.148, 0, 0);
crownCap.rotation.z = Math.PI / 2;
xrayTargets.push(crownCap);
const capFace = add(crown, new THREE.CylinderGeometry(0.095, 0.095, 0.012, 32), mGold, 0.17, 0, 0);
capFace.rotation.z = Math.PI / 2;

for (const s of [-1, 1]) {
  const guard = add(gCase, roundedBoxGeo(0.3, 0.15, 0.2, 0.05), mBrushed, 1.13, s * 0.21, -0.02);
  guard.rotation.z = -s * 0.32;
  xrayTargets.push(guard);
}

function pusher(angleDeg) {
  const th = THREE.MathUtils.degToRad(angleDeg);
  const g = new THREE.Group();
  g.position.set(Math.cos(th) * 1.21, Math.sin(th) * 1.21, 0);
  g.rotation.z = th - Math.PI / 2;
  gCase.add(g);
  const shaft = add(g, new THREE.CylinderGeometry(0.072, 0.072, 0.2, 24), mPolished, 0, 0.04, 0);
  const flange = add(g, new THREE.CylinderGeometry(0.085, 0.085, 0.03, 24), mBrushed, 0, -0.06, 0);
  const pcap = add(g, new THREE.CylinderGeometry(0.062, 0.062, 0.028, 24), mPolished, 0, 0.15, 0);
  xrayTargets.push(shaft, flange, pcap);
}
pusher(32);
pusher(-32);

/* ---------- Cadran ---------- */
const dialDefs = {
  midnight: { hi: '#3c4662', base: '#0d1220', edge: '#04060c', track: 'rgba(210,220,238,0.9)', text: '#e9edf5', glow: '#8fb4ff', hands: '#eceef2', em: 0.42 },
  ice:      { hi: '#f4f8fa', base: '#c6d5dd', edge: '#7b909c', track: 'rgba(28,38,50,0.85)', text: '#23303c', glow: '#2d6480', hands: '#1a2833', em: 0.14 },
  ember:    { hi: '#8a4d33', base: '#3c221c', edge: '#150b09', track: 'rgba(242,208,172,0.9)', text: '#f2dcbc', glow: '#f2a36b', hands: '#f4e0c4', em: 0.34 }
};
const dialMaps = {};
for (const k in dialDefs) dialMaps[k] = canvasTex(buildDialCanvas(dialDefs[k]), true);

const dialMat = new THREE.MeshPhysicalMaterial({
  map: dialMaps.midnight, emissiveMap: dialMaps.midnight,
  emissive: new THREE.Color(dialDefs.midnight.glow), emissiveIntensity: dialDefs.midnight.em,
  roughness: 0.42, metalness: 0.3, clearcoat: 0.65, clearcoatRoughness: 0.22, envMapIntensity: 0.45
});
const dial = add(gDial, new THREE.CircleGeometry(0.945, 96), dialMat, 0, 0, 0.205);
dial.castShadow = false;

/* index appliqués facettés — double bâton à 12h */
const idxG = batonGeo();
for (let i = 0; i < 12; i++) {
  const a = i * Math.PI / 6;
  if (i === 0) {
    add(gDial, idxG, mGold, -0.033, 0.775, 0.212);
    add(gDial, idxG, mGold, 0.033, 0.775, 0.212);
  } else {
    const idx = add(gDial, idxG, mGold, Math.sin(a) * 0.775, Math.cos(a) * 0.775, 0.212);
    idx.rotation.z = -a;
  }
}

/* compteurs azurés */
function makeSubdial(x, y, r, handLen) {
  const g = new THREE.Group();
  g.position.set(x, y, 0);
  gDial.add(g);
  const plate = add(g, new THREE.CircleGeometry(r, 48), subMat, 0, 0, 0.2085);
  plate.castShadow = false;
  add(g, new THREE.TorusGeometry(r + 0.004, 0.007, 8, 48), mGold, 0, 0, 0.2115);
  const hand = new THREE.Group();
  hand.position.set(0, 0, 0.217);
  g.add(hand);
  add(hand, new THREE.BoxGeometry(0.011, handLen, 0.006), mHands, 0, handLen / 2 - 0.02, 0);
  const hub = add(hand, new THREE.CylinderGeometry(0.012, 0.012, 0.012, 12), mDarkMetal);
  hub.rotation.x = Math.PI / 2;
  return hand;
}
const subLeftHand = makeSubdial(-0.40, 0.20, 0.185, 0.15);
const subRightHand = makeSubdial(0.40, 0.20, 0.185, 0.15);
const subBottomHand = makeSubdial(0, -0.40, 0.15, 0.125);

/* guichet de date à 3h — vraie date du jour */
const dateNum = String(new Date().getDate()).padStart(2, '0');
const dateG = new THREE.Group();
dateG.position.set(0.63, 0, 0);
gDial.add(dateG);
const datePlate = add(dateG, new THREE.PlaneGeometry(0.155, 0.118),
  new THREE.MeshStandardMaterial({ map: canvasTex(buildDateCanvas(dateNum), true), roughness: 0.5, metalness: 0 }), 0, 0, 0.2075);
datePlate.castShadow = false;
add(dateG, new THREE.BoxGeometry(0.171, 0.009, 0.01), mGold, 0, 0.0665, 0.2105);
add(dateG, new THREE.BoxGeometry(0.171, 0.009, 0.01), mGold, 0, -0.0665, 0.2105);
add(dateG, new THREE.BoxGeometry(0.009, 0.142, 0.01), mGold, 0.081, 0, 0.2105);
add(dateG, new THREE.BoxGeometry(0.009, 0.142, 0.01), mGold, -0.081, 0, 0.2105);

/* ---------- Aiguilles dauphine facettées + lume ---------- */
const hourHand = new THREE.Group();
hourHand.position.z = 0.228;
gHands.add(hourHand);
add(hourHand, dauphineGeo(0.52, 0.08, 0.009), mHands);
add(hourHand, new THREE.BoxGeometry(0.024, 0.15, 0.007), mLume, 0, 0.30, 0.019);

const minuteHand = new THREE.Group();
minuteHand.position.z = 0.252;
gHands.add(minuteHand);
add(minuteHand, dauphineGeo(0.78, 0.062, 0.008), mHands);
add(minuteHand, new THREE.BoxGeometry(0.018, 0.2, 0.007), mLume, 0, 0.47, 0.0175);

const secondHand = new THREE.Group();
secondHand.position.z = 0.274;
gHands.add(secondHand);
add(secondHand, new THREE.BoxGeometry(0.012, 0.9, 0.007), mGold, 0, 0.33, 0);
add(secondHand, new THREE.BoxGeometry(0.022, 0.16, 0.007), mGold, 0, -0.08, 0);
add(secondHand, new THREE.TorusGeometry(0.032, 0.009, 8, 24), mGold, 0, -0.13, 0);

const centerCap = add(gHands, new THREE.CylinderGeometry(0.042, 0.048, 0.018, 24), mGold, 0, 0, 0.283);
centerCap.rotation.x = Math.PI / 2;

/* position de départ : 10 h 08 (composition classique) */
const H0 = -((10 + 8.5 / 60) / 12) * Math.PI * 2;
const M0 = -(8.5 / 60) * Math.PI * 2;
const S0 = -(31 / 60) * Math.PI * 2;
hourHand.rotation.z = H0;
minuteHand.rotation.z = M0;
secondHand.rotation.z = S0;

/* ---------- Mouvement mécanique visible ---------- */
const ring = add(gMovement, new THREE.CylinderGeometry(0.885, 0.885, 0.05, 96), mDarkMetal, 0, 0, -0.09);
ring.rotation.x = Math.PI / 2;

const plate = add(gMovement, new THREE.CylinderGeometry(0.86, 0.86, 0.06, 96), mPlate, 0, 0, -0.075);
plate.rotation.x = Math.PI / 2;

function bridge(w, h, x, y, rz) {
  const b = add(gMovement, roundedBoxGeo(w, h, 0.035, 0.05), mStripes, x, y, -0.045);
  b.rotation.z = rz;
  return b;
}
bridge(0.72, 0.34, 0.22, 0.20, -0.5);
bridge(0.6, 0.3, -0.32, 0.02, 0.45);
bridge(0.46, 0.4, -0.05, -0.55, 0.1);

const gear1 = makeGear(0.17, 20, 0.028, mBrass); gear1.position.set(0.30, 0.28, -0.028);
const gear2 = makeGear(0.12, 15, 0.024, mBrass); gear2.position.set(-0.02, 0.42, -0.024);
const gear3 = makeGear(0.09, 12, 0.022, mSteel2); gear3.position.set(-0.36, 0.34, -0.022);
gMovement.add(gear1, gear2, gear3);

const barrel = add(gMovement, new THREE.CylinderGeometry(0.21, 0.21, 0.035, 40), mBrass, 0.45, 0.32, -0.05);
barrel.rotation.x = Math.PI / 2;

const balance = new THREE.Group();
balance.position.set(0.46, -0.38, -0.02);
gMovement.add(balance);
add(balance, new THREE.TorusGeometry(0.105, 0.013, 8, 40), mGold);
add(balance, new THREE.BoxGeometry(0.21, 0.026, 0.014), mGold);
const staff = add(balance, new THREE.CylinderGeometry(0.012, 0.012, 0.05, 12), mSteel2);
staff.rotation.x = Math.PI / 2;
const jewelB = add(balance, new THREE.CylinderGeometry(0.02, 0.02, 0.018, 12), mRuby, 0, 0, -0.032);
jewelB.rotation.x = Math.PI / 2;
const cock = add(gMovement, roundedBoxGeo(0.36, 0.16, 0.025, 0.04), mStripes, 0.56, -0.44, -0.052);
cock.rotation.z = -0.6;

const escapeWheel = makeGear(0.07, 15, 0.018, mSteel2);
escapeWheel.position.set(-0.18, -0.48, -0.026);
gMovement.add(escapeWheel);

[[0.1, 0.05], [-0.5, 0.35], [0.62, -0.1], [-0.25, -0.15], [0.3, -0.62]].forEach(p => {
  const j = add(gMovement, new THREE.CylinderGeometry(0.021, 0.021, 0.02, 12), mRuby, p[0], p[1], -0.036);
  j.rotation.x = Math.PI / 2;
});
[[0.05, 0.42], [-0.42, -0.02], [0.35, 0.05]].forEach(p => {
  const s = makeScrew(0.02);
  s.position.set(p[0], p[1], -0.028);
  gMovement.add(s);
});

/* rotor or, demi-disque à échancrure */
const rotor = new THREE.Group();
rotor.position.set(0, 0, -0.14);
gMovement.add(rotor);
const rotorShape = new THREE.Shape();
rotorShape.absarc(0, 0, 0.72, THREE.MathUtils.degToRad(-18), THREE.MathUtils.degToRad(198), false);
rotorShape.absarc(0, 0, 0.17, THREE.MathUtils.degToRad(198), THREE.MathUtils.degToRad(-18), true);
const rotorGeo = new THREE.ExtrudeGeometry(rotorShape, { depth: 0.022, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.006, bevelSegments: 2, curveSegments: 48 });
rotorGeo.center();
add(rotor, rotorGeo, mRotor);
const rotorRim = add(rotor, new THREE.TorusGeometry(0.655, 0.048, 12, 64, Math.PI * 1.2), mGold);
rotorRim.rotation.z = THREE.MathUtils.degToRad(-18);
const rotorHub = add(rotor, new THREE.CylinderGeometry(0.055, 0.055, 0.05, 20), mSteel2);
rotorHub.rotation.x = Math.PI / 2;
const rotorJewel = add(rotor, new THREE.CylinderGeometry(0.018, 0.018, 0.056, 12), mRuby);
rotorJewel.rotation.x = Math.PI / 2;

/* ---------- Fond saphir + lunette arrière ---------- */
const backRim = add(gBack, new THREE.TorusGeometry(1.02, 0.06, 16, 96), mBrushed, 0, 0, -0.25);
xrayTargets.push(backRim);
for (let i = 0; i < 14; i++) {
  const a = (i / 14) * Math.PI * 2;
  const notch = add(gBack, new THREE.BoxGeometry(0.07, 0.028, 0.05), mBrushed, Math.cos(a) * 1.05, Math.sin(a) * 1.05, -0.262);
  notch.rotation.z = a;
}
const backGlass = add(gBack, new THREE.CircleGeometry(0.9, 64), mGlassBack, 0, 0, -0.258);
backGlass.rotation.y = Math.PI;
backGlass.castShadow = false;
const backGold = add(gBack, new THREE.TorusGeometry(0.94, 0.008, 8, 96), mGold, 0, 0, -0.295);

/* ---------- Verre saphir bombé (transmission réelle) ---------- */
const glass = add(gGlass, new THREE.SphereGeometry(6.31, 96, 24, 0, Math.PI * 2, 0, 0.1543), mGlass, 0, 0, 0.375 - 6.31);
glass.rotation.x = Math.PI / 2;
glass.castShadow = false;
glass.receiveShadow = false;
const retain = add(gCase, new THREE.TorusGeometry(0.972, 0.012, 10, 96), mPolished, 0, 0, 0.30);
xrayTargets.push(retain);

/* halo OLED */
const screenGlow = new THREE.PointLight(0x8fb4ff, 1.1, 3.2, 2);
screenGlow.position.set(0, 0, 0.85);
watch.add(screenGlow);

/* ================================================================
   BRACELETS — arc commun (courbure poignet)
   ================================================================ */
const ARC = { R: 2.2, zc: -1.958, phi0: 0.5028 };
const arcPos = phi => ({ y: Math.sin(phi) * ARC.R, z: ARC.zc + Math.cos(phi) * ARC.R });

/* --- 1. Acier intégré 3 rangées (maillons centraux polis, flancs brossés) --- */
const metalGroup = new THREE.Group();
gStrap.add(metalGroup);

for (const side of [-1, 1]) {
  const pE0 = arcPos(ARC.phi0 - 0.052);
  const endLink = add(metalGroup, roundedBoxGeo(0.62, 0.21, 0.165, 0.035), mPolished, 0, side * pE0.y, pE0.z);
  endLink.rotation.x = -side * (ARC.phi0 - 0.052);

  const phiClasp = ARC.phi0 + 0.06 + 9 * 0.092 + 0.085;
  for (let i = 0; i < 9; i++) {
    const phi = ARC.phi0 + 0.06 + i * 0.092;
    const p = arcPos(phi);
    const row = new THREE.Group();
    row.position.set(0, side * p.y, p.z);
    row.rotation.x = -side * phi;
    row.scale.x = 1 - i * 0.05;
    metalGroup.add(row);
    add(row, roundedBoxGeo(0.235, 0.175, 0.155, 0.03), mPolished, 0, 0, 0.012);
    add(row, roundedBoxGeo(0.165, 0.185, 0.14, 0.03), mBrushed, -0.215, 0, 0);
    add(row, roundedBoxGeo(0.165, 0.185, 0.14, 0.03), mBrushed, 0.215, 0, 0);
  }
  const pc = arcPos(phiClasp);
  const clasp = add(metalGroup, roundedBoxGeo(0.34, 0.5, 0.15, 0.03), mBrushed, 0, side * pc.y, pc.z);
  clasp.rotation.x = -side * phiClasp;
  const claspLine = add(metalGroup, new THREE.BoxGeometry(0.03, 0.5, 0.02), mPolished, 0, side * pc.y, pc.z + 0.07);
  claspLine.rotation.x = -side * phiClasp;
}

/* --- 2. Cuir obsidienne surpiqué, courbé naturellement --- */
const leatherGroup = new THREE.Group();
gStrap.add(leatherGroup);

for (const side of [-1, 1]) {
  const n = 24;
  for (let i = 0; i < n; i++) {
    const phi = ARC.phi0 + 0.02 + i * 0.052;
    const p = arcPos(phi);
    const w = 0.58 - (i / n) * 0.16;
    const seg = add(leatherGroup, roundedBoxGeo(w, 0.15, 0.15, 0.05), mLeather, 0, side * p.y, p.z);
    seg.rotation.x = -side * phi;
    for (const sx of [-1, 1]) {
      const st = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.052, 0.014), mThread);
      st.position.set(sx * (w / 2 - 0.055), 0.012, 0.077);
      st.rotation.z = Math.PI / 4;
      st.castShadow = true;
      seg.add(st);
    }
  }
}
/* boucle déployante côté +Y */
const phiBuckle = ARC.phi0 + 0.02 + 24 * 0.052 + 0.05;
const pB = arcPos(phiBuckle);
const buckle = new THREE.Group();
buckle.position.set(0, pB.y, pB.z);
buckle.rotation.x = -phiBuckle;
leatherGroup.add(buckle);
add(buckle, new THREE.BoxGeometry(0.46, 0.045, 0.05), mPolished, 0, 0.1, 0.02);
add(buckle, new THREE.BoxGeometry(0.46, 0.045, 0.05), mPolished, 0, -0.1, 0.02);
add(buckle, new THREE.BoxGeometry(0.045, 0.245, 0.05), mPolished, -0.21, 0, 0.02);
add(buckle, new THREE.BoxGeometry(0.045, 0.245, 0.05), mPolished, 0.21, 0, 0.02);
add(buckle, new THREE.CylinderGeometry(0.014, 0.014, 0.2, 10), mPolished, 0, 0.05, 0.05);

/* --- 3. Fluoroélastomère moulé (nervure centrale + cannelures) --- */
const rubberGroup = new THREE.Group();
gStrap.add(rubberGroup);

for (const side of [-1, 1]) {
  const n = 22;
  for (let i = 0; i < n; i++) {
    const phi = ARC.phi0 + 0.02 + i * 0.056;
    const p = arcPos(phi);
    const w = 0.56 - (i / n) * 0.14;
    const seg = add(rubberGroup, roundedBoxGeo(w, 0.16, 0.16, 0.055), mRubber, 0, side * p.y, p.z);
    seg.rotation.x = -side * phi;
    const ridge = new THREE.Mesh(new THREE.BoxGeometry(w * 0.4, 0.15, 0.03), mRubber);
    ridge.position.set(0, 0, 0.085);
    ridge.castShadow = true;
    seg.add(ridge);
  }
}

/* ================================================================
   HOTSPOTS
   ================================================================ */
const hotspotGroup = new THREE.Group();
watch.add(hotspotGroup);
hotspotGroup.visible = false;

const hotspotData = [
  { p: [0.42, 0.46, 0.34], title: 'Verre saphir bombé', desc: 'Saphir traité antireflet, courbure et transmission réelles.' },
  { p: [1.52, 0.06, 0.02], title: 'Couronne guillochée', desc: 'Couronne usinée à 24 crans, cap or poli gravé N.' },
  { p: [0, -0.5, -0.32], title: 'Calibre N-01', desc: 'Rotor or, balancier 21 600 A/h, rubis sertis visibles.' }
];

const hotspotElements = [];
hotspotData.forEach(d => {
  const g = new THREE.Group();
  g.position.set(...d.p);
  const sphere = new THREE.Mesh(new THREE.SphereGeometry(0.045, 16, 16), new THREE.MeshBasicMaterial({ color: 0xd8b779 }));
  g.add(sphere);
  const pulse = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.006, 8, 32), new THREE.MeshBasicMaterial({ color: 0xd8b779, transparent: true, opacity: 0.8 }));
  g.add(pulse);
  hotspotGroup.add(g);

  const label = document.createElement('div');
  label.className = 'hotspot-label';
  label.style.display = 'none';
  label.innerHTML = `<strong>${d.title}</strong><span style="color:#a1a3ad;font-size:8px">${d.desc}</span>`;
  stageContainer.appendChild(label);

  hotspotElements.push({ group: g, pulse, label, pos: new THREE.Vector3(...d.p) });
});
/* ================================================================
   POST-TRAITEMENT : bloom HDR + AA MSAA
   ================================================================ */
const composerRT = new THREE.WebGLRenderTarget(2, 2, { samples: 4, type: THREE.HalfFloatType });
const composer = new EffectComposer(renderer, composerRT);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(1024, 1024), 0.28, 0.5, 0.92);
composer.addPass(bloom);
composer.addPass(new OutputPass());

function onResize() {
  const w = stageContainer.clientWidth, h = stageContainer.clientHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
  composer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  composer.setSize(w, h);
}
window.addEventListener('resize', onResize);
onResize();

/* ================================================================
   TWEENS (transitions fluides)
   ================================================================ */
const tweens = [];
const easeInOut = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeOut = t => 1 - Math.pow(1 - t, 3);

function tweenNum(obj, prop, to, dur, ease = easeInOut, done = null) {
  tweens.push({ obj, prop, from: obj[prop], to, t0: performance.now() / 1000, dur, ease, done });
}
function tweenV3(v, to, dur, ease = easeInOut, done = null) {
  tweens.push({ v, from: v.clone(), to: to.clone(), t0: performance.now() / 1000, dur, ease, done });
}
function stepTweens(now) {
  for (let i = tweens.length - 1; i >= 0; i--) {
    const tw = tweens[i];
    const k = Math.min(1, (now - tw.t0) / tw.dur);
    const e = tw.ease(k);
    if (tw.v) tw.v.lerpVectors(tw.from, tw.to, e);
    else tw.obj[tw.prop] = tw.from + (tw.to - tw.from) * e;
    if (k >= 1) { tweens.splice(i, 1); if (tw.done) tw.done(); }
  }
}

/* ================================================================
   ÉTAT & INTERFACE
   ================================================================ */
let caseName = 'Titane brossé', caseExtra = 0,
    strapType = 'metal', strapExtra = 0, dialType = 'midnight',
    xray = false, exploded = false, screenOn = true, hotspotsOn = false,
    cartCount = 0, camBusy = false, lastInteract = performance.now() / 1000;

const VIEWS = {
  face: [0, 0.35, 9.3],
  profile: [9.1, 0.55, 1.1],
  dial: [0, 0.1, 5.3],
  back: [0, 0.45, -9.3]
};

function goView(pos, dur = 0.95) {
  camBusy = true;
  controls.enabled = false;
  controls.autoRotate = false;
  lastInteract = performance.now() / 1000;
  tweenV3(camera.position, new THREE.Vector3(...pos), dur, easeInOut, () => {
    camBusy = false;
    controls.enabled = true;
    controls.update();
  });
}

function showToast(msg) {
  const t = document.querySelector('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => t.classList.remove('show'), 2200);
}

function updatePrice() {
  const p = 1890 + caseExtra + strapExtra;
  document.querySelector('#price').textContent = '$ ' + p.toLocaleString('fr-CA');
}

function setExploded(value) {
  exploded = value;
  document.querySelector('#explodeBtn').classList.toggle('active', value);
  document.querySelector('#explodeToggle').classList.toggle('on', value);
  const T = [
    [gGlass, value ? 1.35 : 0],
    [gHands, value ? 0.95 : 0],
    [gDial, value ? 0.55 : 0],
    [gCase, value ? -0.12 : 0],
    [gMovement, value ? -0.5 : 0],
    [gBack, value ? -1.0 : 0],
    [gStrap, value ? -1.6 : 0]
  ];
  T.forEach(([g, z]) => tweenNum(g.position, 'z', z, 0.85));
  showToast(value ? 'Vue décomposée activée' : 'Vue assemblée');
}

function setXray(value) {
  xray = value;
  document.querySelector('#xrayBtn').classList.toggle('active', value);
  if (value) {
    xrayTargets.forEach(m => { m.userData._orig = m.material; m.material = mXray; });
    glass.material = mGlassX;
  } else {
    xrayTargets.forEach(m => { if (m.userData._orig) m.material = m.userData._orig; });
    glass.material = mGlass;
  }
  showToast(value ? 'Mode rayons X — mouvement apparent' : 'Matériaux normaux');
}

function setDial(key) {
  dialType = key;
  const d = dialDefs[key];
  dialMat.map = dialMaps[key];
  dialMat.emissiveMap = dialMaps[key];
  dialMat.emissive.set(d.glow);
  dialMat.emissiveIntensity = d.em;
  dialMat.needsUpdate = true;
  mHands.color.set(d.hands);
  screenGlow.color.set(d.glow);
  document.querySelectorAll('.dial').forEach(b => b.classList.toggle('active', b.dataset.dial === key));
}

function setStrap(type) {
  strapType = type;
  metalGroup.visible = type === 'metal';
  leatherGroup.visible = type === 'leather';
  rubberGroup.visible = type === 'sport';
}

/* --- Vues caméra --- */
document.querySelectorAll('.view-btn').forEach(b => b.addEventListener('click', () => {
  goView(VIEWS[b.dataset.view] || VIEWS.face);
  document.querySelectorAll('.view-btn').forEach(x => x.classList.toggle('active', x === b));
}));

/* --- Finition boîtier --- */
document.querySelectorAll('.swatch').forEach(b => b.addEventListener('click', () => {
  caseName = b.dataset.name;
  caseExtra = Number(b.dataset.price);
  mBrushed.color.set(b.dataset.color);
  mPolished.color.set(b.dataset.color);
  document.querySelectorAll('.swatch').forEach(x => x.classList.toggle('active', x === b));
  document.querySelector('#caseLabel').textContent = caseName;
  updatePrice();
}));

/* --- Bracelets --- */
document.querySelectorAll('.strap').forEach(b => b.addEventListener('click', () => {
  strapExtra = Number(b.dataset.price);
  setStrap(b.dataset.strap);
  document.querySelectorAll('.strap').forEach(x => x.classList.toggle('active', x === b));
  updatePrice();
  showToast('Bracelet : ' + b.dataset.name);
}));

/* --- Cadrans --- */
document.querySelectorAll('.dial').forEach(b => b.addEventListener('click', () => setDial(b.dataset.dial)));

/* --- Outils scène --- */
document.querySelector('#explodeBtn').addEventListener('click', () => setExploded(!exploded));
document.querySelector('#explodeToggle').addEventListener('click', () => setExploded(!exploded));
document.querySelector('#xrayBtn').addEventListener('click', () => setXray(!xray));

document.querySelector('#hotspotBtn').addEventListener('click', () => {
  hotspotsOn = !hotspotsOn;
  hotspotGroup.visible = hotspotsOn;
  document.querySelector('#hotspotBtn').classList.toggle('active', hotspotsOn);
  if (!hotspotsOn) hotspotElements.forEach(item => item.label.style.display = 'none');
  showToast(hotspotsOn ? 'Points interactifs activés' : 'Points interactifs masqués');
});

document.querySelector('#resetBtn').addEventListener('click', () => {
  setExploded(false);
  setXray(false);
  goView(VIEWS.face);
  document.querySelectorAll('.view-btn').forEach(x => x.classList.toggle('active', x.dataset.view === 'face'));
  showToast('Vue réinitialisée');
});

document.querySelector('#screenToggle').addEventListener('click', () => {
  screenOn = !screenOn;
  document.querySelector('#screenToggle').classList.toggle('on', screenOn);
  showToast(screenOn ? 'Affichage actif' : 'Affichage en veille');
});

controls.addEventListener('start', () => { lastInteract = performance.now() / 1000; });

/* --- Modales & panier --- */
function showModal(title, html, action) {
  document.querySelector('#modalTitle').textContent = title;
  document.querySelector('#modalBody').innerHTML = html;
  document.querySelector('#modalAction').textContent = action;
  document.querySelector('#modal').classList.add('show');
}

document.querySelector('#buyBtn').addEventListener('click', () => {
  cartCount++;
  document.querySelector('#cartCount').textContent = cartCount;
  const strapName = document.querySelector('.strap.active strong').textContent;
  const dialName = document.querySelector('.dial.active strong').textContent;
  showModal('Configuration ajoutée',
    `<p><strong>${caseName}</strong> · ${strapName} · Cadran ${dialName}${xray ? '' : ''}</p>
     <p>Prix de configuration : <strong style="color:var(--accent)">${document.querySelector('#price').textContent} CAD</strong></p>
     <p>Cette démonstration illustre un parcours de commerce. Aucun paiement réel n'est déclenché.</p>`,
    'Continuer à explorer');
});

document.querySelector('#cartBtn').addEventListener('click', () => {
  showModal('Votre panier',
    cartCount
      ? `<p>${cartCount} configuration(s) sauvegardée(s) dans cette session.</p><p>Prix unitaire actuel : <strong style="color:var(--accent)">${document.querySelector('#price').textContent} CAD</strong></p>`
      : '<p>Votre panier est vide pour le moment.</p><p>Composez votre NOIR / ONE puis ajoutez-la au panier.</p>',
    'Continuer à explorer');
});

document.querySelector('#specBtn').addEventListener('click', () => showModal('L\'ingénierie NOIR / ONE',
  `<p><strong>Boîtier</strong> — 42 mm, acier 316L, profil tourné à lunette polie et flancs brossés.</p>
   <p><strong>Verre</strong> — saphir bombé à transmission optique réelle, traitement antireflet.</p>
   <p><strong>Cadran</strong> — soleillé rayonnant, index appliqués facettés, compteurs azurés, guichet de date à 3 h.</p>
   <p><strong>Mouvement</strong> — calibre automatique N-01, rotor or, balancier 21 600 A/h, réserve 60 h, fond saphir.</p>
   <p><strong>Bracelets</strong> — acier intégré 3 rangées, cuir surpiqué ou fluoroélastomère moulé, attache rapide.</p>
   <p><em>NOIR / ONE est un concept de démonstration : ces caractéristiques ne représentent pas un produit commercial réellement disponible.</em></p>`,
  'Revenir au configurateur'));

document.querySelector('#closeModal').addEventListener('click', () => document.querySelector('#modal').classList.remove('show'));
document.querySelector('#modalAction').addEventListener('click', () => document.querySelector('#modal').classList.remove('show'));

/* ================================================================
   PROJECTION DES HOTSPOTS
   ================================================================ */
const tempV = new THREE.Vector3();
function updateHotspots(t) {
  if (!hotspotsOn) return;
  hotspotElements.forEach((item, i) => {
    item.pulse.scale.setScalar(1 + Math.sin(t * 3 + i) * 0.18);
    item.group.getWorldPosition(tempV);
    tempV.project(camera);
    const x = (tempV.x * 0.5 + 0.5) * stageContainer.clientWidth;
    const y = (-(tempV.y * 0.5) + 0.5) * stageContainer.clientHeight;
    if (tempV.z < 1) {
      item.label.style.display = 'block';
      item.label.style.left = `${x}px`;
      item.label.style.top = `${y}px`;
    } else {
      item.label.style.display = 'none';
    }
  });
}

/* ================================================================
   BOUCLE D'ANIMATION
   ================================================================ */
let firstFrames = 0;

function animate(nowMs) {
  requestAnimationFrame(animate);
  const t = nowMs * 0.001;

  stepTweens(t);
  controls.autoRotate = !camBusy && !exploded && (t - lastInteract > 9);
  controls.update();

  /* mécanique horaire */
  hourHand.rotation.z = H0 - ((t / 43200) % 1) * Math.PI * 2;
  minuteHand.rotation.z = M0 - ((t / 3600) % 1) * Math.PI * 2;
  secondHand.rotation.z = S0 - ((t % 60) / 60) * Math.PI * 2;
  subBottomHand.rotation.z = -((t % 60) / 60) * Math.PI * 2;
  subLeftHand.rotation.z = 0.5 - t * 0.10;
  subRightHand.rotation.z = -0.5 - t * 0.0198;

  /* organes du calibre */
  balance.rotation.z = Math.sin(t * Math.PI * 6) * 1.35;
  escapeWheel.rotation.z = -Math.floor(t * 6) * (Math.PI * 2 / 15);
  gear1.rotation.z = t * 0.35;
  gear2.rotation.z = -t * 0.5;
  gear3.rotation.z = t * 0.8;
  rotor.rotation.z = 2.2 + Math.sin(t * 0.5) * 1.2 + t * 0.1;

  /* respiration OLED */
  dialMat.emissiveIntensity = screenOn ? dialDefs[dialType].em + Math.sin(t * 1.3) * 0.08 : 0.02;
  screenGlow.intensity = screenOn ? 1.1 : 0;

  updateHotspots(t);
  composer.render();

  if (++firstFrames === 3) document.querySelector('#loader').classList.add('hide');
}

/* ================================================================
   DÉMARRAGE (attend les polices pour les textes de cadran)
   ================================================================ */
animate(0);
tweenV3(camera.position, new THREE.Vector3(2.4, 1.05, 8.9), 1.9, easeOut);

/* reconstruction des cadrans une fois Manrope / DM Mono chargées */
if (document.fonts && document.fonts.status !== 'loaded') {
  Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 1600))]).then(() => {
    for (const k in dialDefs) {
      dialMaps[k].dispose();
      dialMaps[k] = canvasTex(buildDialCanvas(dialDefs[k]), true);
    }
    dialMat.map = dialMaps[dialType];
    dialMat.emissiveMap = dialMaps[dialType];
    dialMat.needsUpdate = true;
  });
}

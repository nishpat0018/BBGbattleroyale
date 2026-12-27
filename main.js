import * as THREE from 'three';
import { Game, MAP, PLACES, WEAPONS, FRUITS, MAX_SHIELD, TARGETS, HOOK_RANGE, R, HILL, ISLAND, PICK_TIME, PICK_RANGE, groundY, insideOf, collide } from '../shared/sim.js';

const $ = id => document.getElementById(id);
const OFFLINE = !!window.OFFLINE_ONLY;
const touch = matchMedia('(pointer: coarse)').matches;

// ---------- scene ----------
const renderer = new THREE.WebGLRenderer({ canvas: $('gl'), antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x070b1f);
scene.add(new THREE.HemisphereLight(0x8fa2ff, 0x2a1a44, 1.15));
const sun = new THREE.DirectionalLight(0xa9bcff, 0.8);
sun.position.set(40, 80, 30);
scene.add(sun);
const camera = new THREE.PerspectiveCamera(45, 1, 1, 600);

const mats = new Map();
const mat = (c, extra) => {
  if (extra) return new THREE.MeshLambertMaterial({ color: c, ...extra });
  if (!mats.has(c)) mats.set(c, new THREE.MeshLambertMaterial({ color: c, flatShading: true }));
  return mats.get(c);
};
function mesh(geo, color, x, y, z, parent = scene) {
  const m = new THREE.Mesh(geo, typeof color === 'number' ? mat(color) : color);
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}
const cube = (w, h, d, c, x, y, z, parent) => mesh(new THREE.BoxGeometry(w, h, d), c, x, y, z, parent);
const cyl = (r0, r1, h, c, x, y, z, parent, seg = 8) => mesh(new THREE.CylinderGeometry(r0, r1, h, seg), c, x, y, z, parent);

function sign(text, w, h, x, y, z, bg = '#c81e3a', fg = '#fff') {
  const c = document.createElement('canvas');
  c.width = 512; c.height = Math.round(512 * h / w);
  const g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
  let size = c.height * 0.6;
  do { g.font = `900 ${size}px system-ui, sans-serif`; size -= 4; } while (g.measureText(text).width > 480);
  g.fillText(text, 256, c.height / 2);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const m = mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, side: THREE.DoubleSide }), x, y, z);
  m.rotation.x = -0.5;
  return m;
}

// glowing things ignore scene lighting; soft additive discs fake the light they throw
const glows = new Map();
const neon = c => { if (!glows.has(c)) glows.set(c, new THREE.MeshBasicMaterial({ color: c })); return glows.get(c); };
const haloTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, '#ffffffcc'); grad.addColorStop(1, '#ffffff00');
  g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
})();
function halo(color, r, x, y, z, opacity = 0.55, parent = scene) {
  const m = mesh(new THREE.PlaneGeometry(r * 2, r * 2), new THREE.MeshBasicMaterial({ map: haloTex, color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false }), x, y, z, parent);
  m.rotation.x = -Math.PI / 2;
  return m;
}

// sea, beach, land
mesh(new THREE.CircleGeometry(600, 48), 0x0b2147, 0, -0.6, 0).rotation.x = -Math.PI / 2;
cyl(ISLAND + 9, ISLAND + 13, 1, 0xf0dc9a, 0, -0.75, 0, scene, 56);
{
  const geo = new THREE.PlaneGeometry(ISLAND * 2.2, ISLAND * 2.2, 160, 160);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position, col = [], c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i), z = pos.getZ(i);
    const d = Math.hypot(x, z);
    if (d > ISLAND + 3) { x *= (ISLAND + 3) / d; z *= (ISLAND + 3) / d; pos.setX(i, x); pos.setZ(i, z); }
    const y = groundY(x, z);
    pos.setY(i, y);
    c.set(d > ISLAND - 3 ? 0xf0dc9a : 0x7cbf5a);
    if (Math.hypot(x + 45, z + 45) < 20) c.set(0xc9c4bb);
    if (Math.hypot(x - 46, z - 42) < 19) c.set(0xd9ad6a);
    if (y > 0.3) c.set(y > HILL.h - 0.4 ? 0xbcb6aa : y > HILL.h * 0.6 ? 0x6e9a50 : 0x5c9c4a);
    if (Math.hypot(x, z) < 31) c.set(0x3a3f55);
    c.offsetHSL(0, 0, ((i * 2654435761 % 97) / 97 - 0.5) * 0.035);
    col.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.computeVertexNormals();
  scene.add(new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true })));
}
// paths between locations
for (const p of PLACES.slice(0, 4)) {
  for (let i = 3; i < 26; i++) {
    const x = p.x * i / 30, z = p.z * i / 30;
    cyl(1.8, 1.8, 0.1, 0xd8c08a, x, groundY(x, z) + 0.03, z);
  }
}

// stars, moon, street lamps
{
  const pts = [];
  for (let i = 0; i < 500; i++) { const a = i * 2.39996, d = 130 + (i * 37 % 260); pts.push(Math.cos(a) * d, -2 + (i % 9), Math.sin(a) * d); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  scene.add(new THREE.Points(g, new THREE.PointsMaterial({ color: 0xbfd4ff, size: 1.2 })));
}
const lamps = [];
for (const p of PLACES.slice(0, 4)) for (let i = 8; i < 26; i += 6) lamps.push([p.x * i / 30 + 3, p.z * i / 30 - 1]);
for (let i = 0; i < 14; i++) { const a = i / 14 * 6.283; lamps.push([Math.cos(a) * 24, Math.sin(a) * 24]); }
for (let i = 0; i < 24; i++) { const a = i / 24 * 6.283; lamps.push([Math.cos(a) * 92, Math.sin(a) * 92]); }
lamps.forEach(([x, z], i) => {
  const y = groundY(x, z), c = [0xffc46b, 0x00e5ff, 0xff2bd6][i % 3];
  cube(0.18, 3.4, 0.18, 0x2b2f45, x, y + 1.7, z);
  mesh(new THREE.SphereGeometry(0.35, 8, 6), neon(c), x, y + 3.5, z);
  halo(c, 5.5, x, y + 0.14, z, 0.4);
});
for (const [x, z, c, r] of [[-45, -45, 0xff5a36, 16], [46, 38, 0xffb020, 12], [30, -44, 0xff8c3a, 9], [61, -39, 0xff8c3a, 9], [46, -44, 0xff8c3a, 12], [-48, 42, 0x7fd1ff, 16]])
  halo(c, r, x, groundY(x, z) + 0.2, z, 0.35);

// skyscrapers with lit windows; they turn see-through when they hide you
const towers = MAP.boxes.filter(b => b.kind === 'tower').map((b, n) => {
  const w = b.x1 - b.x0, d = b.z1 - b.z0, x = (b.x0 + b.x1) / 2, z = (b.z0 + b.z1) / 2;
  const c = document.createElement('canvas'); c.width = 64; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#141830'; g.fillRect(0, 0, 64, 128);
  const tint = '#' + b.color.toString(16).padStart(6, '0');
  for (let row = 0; row < 14; row++) for (let col = 0; col < 5; col++) {
    const k = (row * 7 + col * 13 + n * 5) % 11;
    g.fillStyle = k < 4 ? '#ffe7a3' : k < 6 ? tint : '#232a4a';
    g.fillRect(5 + col * 12, 5 + row * 9, 7, 5);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const side = new THREE.MeshBasicMaterial({ map: tex, transparent: true });
  const top = new THREE.MeshBasicMaterial({ color: 0x232844, transparent: true });
  const trim = new THREE.MeshBasicMaterial({ color: b.color, transparent: true });
  const group = new THREE.Group();
  scene.add(group);
  mesh(new THREE.BoxGeometry(w, b.h, d), [side, side, top, top, side, side], x, b.h / 2, z, group);
  for (const [tw, td, ox, oz] of [[w + 0.3, 0.3, 0, d / 2], [w + 0.3, 0.3, 0, -d / 2], [0.3, d + 0.3, w / 2, 0], [0.3, d + 0.3, -w / 2, 0]])
    cube(tw, 0.3, td, trim, x + ox, b.h, z + oz, group);
  halo(b.color, Math.max(w, d) * 1.5, x, 0.18, z, 0.45);
  return { x, z, w, d, h: b.h, mats: [side, top, trim] };
});

// walls
const WALL = { neon: 0x252a47, tokyo: 0xf3eee2, brick: 0xc9775a, cabin: 0x8b5a33, gujarat: 0xf4d9a0, greatwall: 0xa9a294 };
for (const b of MAP.boxes) {
  const w = b.x1 - b.x0, d = b.z1 - b.z0, x = (b.x0 + b.x1) / 2, z = (b.z0 + b.z1) / 2, y = groundY(x, z);
  if (b.kind === 'leg' || b.kind === 'counter' || b.kind === 'tower') continue;
  const thick = Math.min(w, d) > 1;
  const h = b.kind === 'greatwall' ? (thick ? 4 : 2.6) : 2.6;
  cube(w, h, d, WALL[b.kind], x, y + h / 2, z);
  if (b.kind === 'greatwall' && thick) {
    const len = Math.max(w, d), along = w > d;
    for (let o = -len / 2 + 0.8; o < len / 2; o += 2) for (const s of [-1, 1])
      cube(1, 0.8, 1, 0x8f887a, x + (along ? o : s * (w / 2 - 0.4)), y + h + 0.4, z + (along ? s * (d / 2 - 0.4) : o));
  }
}

// buildings: floors and roofs (a roof hides while you are inside)
const roofs = MAP.buildings.map(b => {
  const y = groundY(b.x, b.z);
  cube(b.w, 0.12, b.d, 0x9c8266, b.x, y + 0.06, b.z);
  cube(2.6, 0.5, 1.2, 0x6b4a2f, b.x - b.w / 4, y + 0.3, b.z + b.d / 4);
  const g = new THREE.Group();
  g.position.set(b.x, y + 2.6, b.z);
  scene.add(g);
  halo(b.style === 'neon' ? b.roof : 0xffc46b, Math.max(b.w, b.d) * 0.62, b.x, y + 0.16, b.z, 0.35);
  // lit windows beside each building's front
  if (b.style !== 'neon') for (const s of [-1, 1]) cube(1.1, 0.8, 0.1, neon(0xffd98a), b.x + s * (b.w / 2 - 1.4), y + 1.5, b.z + b.d / 2 + 0.35, g.parent).visible = !b.door.includes('s');
  if (b.style === 'neon') {
    cube(b.w + 0.6, 0.4, b.d + 0.6, 0x1c2038, 0, 0.2, 0, g);
    for (const [tw, td, ox, oz] of [[b.w + 0.8, 0.25, 0, b.d / 2 + 0.3], [b.w + 0.8, 0.25, 0, -b.d / 2 - 0.3], [0.25, b.d + 0.8, b.w / 2 + 0.3, 0], [0.25, b.d + 0.8, -b.w / 2 - 0.3, 0]])
      cube(tw, 0.25, td, neon(b.roof), ox, 0.45, oz, g);
    cube(b.w * 0.35, 0.8, b.d * 0.3, 0x333a5e, -b.w * 0.2, 0.8, -b.d * 0.2, g);
    cube(b.w * 0.5, 0.12, 0.5, neon(b.roof), b.w * 0.1, 0.5, b.d * 0.15, g);
  } else if (b.style === 'greatwall') {
    cube(b.w + 1, 0.5, b.d + 1, 0xa9a294, 0, 0.25, 0, g);
    const cone = mesh(new THREE.ConeGeometry(b.w * 0.62, 2.4, 4), b.roof, 0, 1.7, 0, g);
    cone.rotation.y = Math.PI / 4;
  } else if (b.style === 'tokyo') {
    cube(b.w + 1.8, 0.35, b.d + 1.8, b.roof, 0, 0.2, 0, g);
    cube(b.w * 0.6, 0.9, b.d * 0.6, 0xf3eee2, 0, 0.8, 0, g);
    cube(b.w * 0.8, 0.3, b.d * 0.8, b.roof, 0, 1.4, 0, g);
  } else if (b.style === 'gujarat') {
    cube(b.w + 0.8, 0.4, b.d + 0.8, b.roof, 0, 0.2, 0, g);
    for (let i = -b.w / 2; i <= b.w / 2; i += 1.6) cube(0.8, 0.5, 0.4, 0xfff3d6, i, 0.6, b.d / 2 + 0.2, g);
  } else {
    const roof = mesh(new THREE.ConeGeometry(Math.SQRT1_2, 2.6, 4), b.roof, 0, 1.3, 0, g);
    roof.geometry.rotateY(Math.PI / 4);
    roof.scale.set(b.w + 0.8, 1, b.d + 0.8);
  }
  return g;
});

for (const [text, x, y, z, bg] of [['ネオン NEON CITY', 0, 7, -16, '#7c1fd6'], ['RAMEN 24H', 14, 4.6, -15, '#d6167f'], ['CYBER CHAI', -13, 4.6, -15.5, '#0a7f99']])
  sign(text, 9, 1.8, x, y, z, bg);
// Tokyo Tower
{
  const red = 0xe8462c, white = 0xf7f4ee;
  const beam = (a, b, c, t = 0.55) => {
    const d = b.clone().sub(a);
    const m = cube(t, d.length(), t, neon(c), 0, 0, 0);
    m.position.copy(a).addScaledVector(d, 0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  };
  const levels = [[0, 6], [8, 3.6], [15, 2.2], [22, 1.2], [29, 0.5]];
  const corner = ([y, s], i) => new THREE.Vector3(-45 + (i & 1 ? s : -s), y, -45 + (i & 2 ? s : -s));
  for (let l = 0; l < levels.length - 1; l++) {
    const c = l % 2 ? white : red, a = levels[l], b = levels[l + 1];
    for (let i = 0; i < 4; i++) beam(corner(a, i), corner(b, i), c, l ? 0.5 : 1.1);
    for (const [i, j] of [[0, 1], [1, 3], [3, 2], [2, 0]]) {
      beam(corner(a, i), corner(b, j), c, 0.22);
      beam(corner(b, i), corner(b, j), c, 0.35);
    }
  }
  cube(8, 1.4, 8, white, -45, 8.4, -45);
  cube(4, 1, 4, white, -45, 22, -45);
  cyl(0.12, 0.25, 8, red, -45, 33, -45);
  sign('東京タワー', 9, 2, -45, 3.2, -36);
}
sign('长城  GREAT WALL', 10, 1.8, 46, 4.6, -41.5, '#7a2b1e', '#ffe9b0');
// Mount Oberon summit marker
cyl(0.15, 0.15, 3, 0x6b4a2f, HILL.x + 3, HILL.h + 1.5, HILL.z - 2);
sign('MT OBERON 558m', 8, 1.6, HILL.x + 3, HILL.h + 3.5, HILL.z - 2, '#2f5d3a');
// Vada pav stall
{
  cube(7, 1.4, 2, 0x1f8a83, 46, 0.7, 38);
  cube(7.4, 0.2, 2.4, 0xf4d9a0, 46, 1.5, 38);
  for (const x of [41.5, 50.5]) cyl(0.25, 0.25, 4, 0x6b4a2f, x, 2, 36);
  for (let i = 0; i < 9; i++) cube(1.05, 0.2, 3.4, i % 2 ? 0xfff3d6 : 0xe8462c, 41.8 + i * 1.05, 4.1, 36).rotation.x = 0.18;
  sign('વડાપાવ  VADA PAV', 9, 1.8, 46, 5.4, 36, '#f5a623', '#4a1500');
  cyl(1, 0.6, 0.5, 0x222222, 44, 1.8, 38);
  for (let i = 0; i < 6; i++) {
    const x = 46.3 + (i % 3) * 1, z = 37.5 + Math.floor(i / 3) * 0.9;
    mesh(new THREE.SphereGeometry(0.42, 8, 6), 0xe0a85a, x, 1.85, z).scale.y = 0.65;
    mesh(new THREE.SphereGeometry(0.25, 6, 5), 0xc7781c, x, 2.05, z);
  }
}
// trees and rocks
for (const c of MAP.circles) {
  const y = groundY(c.x, c.z);
  if (c.kind === 'rock') {
    const m = mesh(new THREE.DodecahedronGeometry(c.r * 1.1), 0x9a958c, c.x, y + c.r * 0.5, c.z);
    m.rotation.set(c.x, c.z, 0);
    m.scale.y = 0.8;
  } else if (c.kind !== 'pole') {
    cyl(0.3, 0.45, 1.8, 0x7a5230, c.x, y + 0.9, c.z);
    mesh(new THREE.IcosahedronGeometry(1.7), c.kind === 'sakura' ? 0xf4a6c0 : 0x3f8f45, c.x, y + 2.8, c.z);
  }
}

// ---------- dynamic objects ----------
const pools = { cloud: new Map(), rope: new Map(), player: new Map(), pickup: new Map(), bullet: new Map(), drop: new Map() };
function sync(kind, list, make, update) {
  const pool = pools[kind], seen = new Set();
  for (const item of list) {
    let o = pool.get(item.id);
    if (!o) { o = make(item); scene.add(o); pool.set(item.id, o); }
    seen.add(item.id);
    update(o, item);
  }
  for (const [id, o] of pool) if (!seen.has(id)) { scene.remove(o); pool.delete(id); }
}

const GUNCOL = { pistol: 0xb8bcc4, uzi: 0x8b5cf6, ak47: 0xb45f1f, scar: 0xd9b23c, shotgun: 0xe11d48, sniper: 0x22d3ee, fart: 0x84cc16, rocket: 0x4d7c0f, minigun: 0xf59e0b };
function gunModel(type) {
  const g = new THREE.Group();
  const c = GUNCOL[type], k = 0x222831;
  if (type === 'pistol') { cube(0.7, 0.22, 0.2, c, 0.1, 0, 0, g); cube(0.2, 0.4, 0.18, k, -0.15, -0.25, 0, g); }
  if (type === 'uzi') { cube(0.9, 0.32, 0.26, c, 0.1, 0, 0, g); cube(0.18, 0.65, 0.18, k, 0.05, -0.4, 0, g); cube(0.3, 0.1, 0.1, k, 0.7, 0, 0, g); }
  if (type === 'ak47') { cube(1.5, 0.22, 0.2, k, 0.3, 0, 0, g); cube(0.5, 0.34, 0.22, c, -0.6, -0.06, 0, g); cube(0.24, 0.6, 0.18, c, 0.3, -0.35, 0, g).rotation.z = 0.35; }
  if (type === 'scar') { cube(1.6, 0.34, 0.26, c, 0.25, 0, 0, g); cube(0.5, 0.3, 0.2, k, -0.75, -0.05, 0, g); cube(0.26, 0.55, 0.18, k, 0.3, -0.38, 0, g); cube(0.5, 0.16, 0.14, k, 0.3, 0.27, 0, g); }
  const tube = (r0, r1, len, col, x, y, z) => cyl(r0, r1, len, col, x, y, z, g, 10).rotation.z = -Math.PI / 2;
  if (type === 'shotgun') { for (const z of [-0.11, 0.11]) tube(0.11, 0.11, 1.1, k, 0.45, 0.04, z); cube(0.55, 0.3, 0.36, c, -0.3, -0.04, 0, g); cube(0.35, 0.2, 0.38, c, 0.4, -0.14, 0, g); }
  if (type === 'sniper') { tube(0.07, 0.07, 1.6, k, 0.75, 0.02, 0); cube(0.9, 0.24, 0.2, c, -0.4, -0.05, 0, g); tube(0.13, 0.13, 0.6, k, -0.1, 0.26, 0); }
  if (type === 'fart') { tube(0.2, 0.2, 0.6, c, 0, 0, 0); tube(0.45, 0.16, 0.5, 0xfacc15, 0.55, 0, 0); mesh(new THREE.SphereGeometry(0.34, 10, 8), 0xa3e635, -0.35, 0.22, 0, g); cube(0.18, 0.4, 0.18, k, -0.05, -0.3, 0, g); }
  if (type === 'rocket') { tube(0.3, 0.3, 1.8, c, 0.1, 0.15, 0); tube(0.02, 0.26, 0.45, 0xef4444, 1.2, 0.15, 0); tube(0.4, 0.3, 0.25, k, -0.9, 0.15, 0); cube(0.18, 0.45, 0.18, k, 0.1, -0.25, 0, g); }
  if (type === 'minigun') { for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283; tube(0.07, 0.07, 1.2, k, 0.6, Math.cos(a) * 0.2, Math.sin(a) * 0.2); } tube(0.34, 0.34, 0.7, c, -0.3, 0, 0); tube(0.27, 0.27, 0.1, c, 0.95, 0, 0); cube(0.4, 0.5, 0.3, k, -0.3, -0.4, 0, g); }
  return g;
}

function makePickup(it) {
  const g = new THREE.Group();
  const item = new THREE.Group();
  g.add(item);
  if (it.type === 'med') {
    cube(1, 0.7, 0.8, 0xffffff, 0, 0, 0, item);
    cube(0.6, 0.74, 0.2, 0xe11d48, 0, 0.02, 0, item);
    cube(0.2, 0.74, 0.6, 0xe11d48, 0, 0.02, 0, item);
  } else if (it.type === 'shield') {
    cyl(0.45, 0.45, 0.9, neon(0x3b82f6), 0, 0.1, 0, item, 6);
    cyl(0.52, 0.52, 0.18, 0xdbeafe, 0, 0.6, 0, item, 6);
    cyl(0.52, 0.52, 0.18, 0xdbeafe, 0, -0.4, 0, item, 6);
  } else if (FRUITS[it.type]) {
    const c = FRUITS[it.type].color;
    mesh(new THREE.IcosahedronGeometry(0.75, 1), neon(c), 0, 0.1, 0, item);
    cyl(0.08, 0.08, 0.5, 0x6b4a2f, 0, 0.95, 0, item);
    cube(0.6, 0.08, 0.32, neon(0x4ade80), 0.35, 1.05, 0, item);
    cyl(0.3, 0.3, 30, new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.35 }), 0, 15, 0, g);
  } else if (it.type === 'drop') {
    cube(1.8, 1.4, 1.8, 0x2563eb, 0, 0.1, 0, item);
    cube(1.9, 0.3, 1.9, 0xffd84d, 0, 0.1, 0, item);
    cyl(0.25, 0.25, 30, mat(0xffd84d, { transparent: true, opacity: 0.35 }), 0, 15, 0, g);
  } else {
    const m = gunModel(it.type);
    m.scale.setScalar(1.3);
    item.add(m);
  }
  const ring = mesh(new THREE.RingGeometry(PICK_RANGE - 0.15, PICK_RANGE, 32), new THREE.MeshBasicMaterial({ color: GUNCOL[it.type] || FRUITS[it.type]?.color || { shield: 0x3b82f6 }[it.type] || 0xffffff, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }), 0, 0.15, 0, g);
  ring.rotation.x = -Math.PI / 2;
  g.position.set(it.x, groundY(it.x, it.z), it.z);
  halo(GUNCOL[it.type] || FRUITS[it.type]?.color || (it.type === 'shield' ? 0x3b82f6 : 0xffffff), 1.8, 0, 0.1, 0, 0.5, g);
  g.userData.item = item;
  return g;
}

const SKIN = [0xf1c27d, 0xc68642, 0x8d5524, 0xffdbac];
function makePlayer(p) {
  const g = new THREE.Group();
  const body = new THREE.Group();
  g.add(body);
  const color = new THREE.Color().setHSL((p.id * 0.173) % 1, 0.8, 0.58).getHex();
  const suit = mat(color, { emissive: color, emissiveIntensity: 0.3 });
  const torso = mesh(new THREE.CapsuleGeometry(0.55, 0.35, 3, 8), suit, 0, 1.55, 0, body);
  mesh(new THREE.SphereGeometry(0.55, 10, 8), SKIN[p.id % 4], 0, 2.55, 0, body);
  // hips and shoulders are pivots so limbs can swing
  const limb = (x, y, z, build) => { const j = new THREE.Group(); j.position.set(x, y, z); body.add(j); build(j); return j; };
  const legs = [-0.3, 0.3].map(z => limb(0, 1.05, z, j => {
    cube(0.34, 0.85, 0.34, 0x3b4266, 0, -0.42, 0, j);
    cube(0.62, 0.24, 0.38, 0xf5f5f5, 0.14, -0.93, 0, j);
  }));
  const arms = [-0.72, 0.72].map(z => limb(0, 1.85, z, j => {
    cube(0.24, 0.75, 0.24, suit, 0, -0.32, 0, j);
    cube(0.26, 0.22, 0.26, SKIN[p.id % 4], 0, -0.78, 0, j);
  }));
  const aura = mesh(new THREE.SphereGeometry(2.1, 16, 12), new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.32, depthWrite: false }), 0, 1.5, 0, g);
  const flame = mesh(new THREE.ConeGeometry(0.8, 1.8, 7), new THREE.MeshBasicMaterial({ color: 0xff7a1a, transparent: true, opacity: 0.75 }), 0, 3.6, 0, g);
  const power = halo(0xffffff, 2.4, 0, 0.2, 0, 0.7, g);
  cube(0.7, 0.28, 1.0, suit, 0.05, 2.95, 0, body);
  cube(0.5, 0.8, 0.9, 0x334155, -0.65, 1.65, 0, body);
  for (const z of [-0.16, 0.16]) cube(0.1, 0.14, 0.1, 0x111111, 0.52, 2.62, z, body);
  const hand = new THREE.Group();
  hand.position.set(0.75, 1.5, 0.55);
  body.add(hand);
  const chute = new THREE.Group();
  g.add(chute);
  const dome = mesh(new THREE.SphereGeometry(2.4, 10, 5, 0, 6.3, 0, 1.2), mat(color, { side: THREE.DoubleSide }), 0, 4.2, 0, chute);
  dome.scale.y = 0.8;
  for (const [x, z] of [[1.8, 0], [-1.8, 0], [0, 1.8], [0, -1.8]]) {
    const s = cube(0.05, 3.4, 0.05, 0xffffff, x / 2, 3.9, z / 2, chute);
    s.rotation.set(Math.atan2(z, 3.4), 0, -Math.atan2(x, 3.4));
  }
  g.userData = { body, hand, chute, gun: null, legs, arms, torso, aura, flame, power, stride: 0, run: 0 };
  g.position.set(p.x, 30, p.z);
  return g;
}

const bus = new THREE.Group();
cube(9, 3.2, 4, 0xffc531, 0, 0, 0, bus);
cube(8.4, 1.2, 4.1, 0x274b6d, 0, 0.6, 0, bus);
for (const x of [-3, 3]) for (const z of [-2, 2]) cyl(0.9, 0.9, 0.5, 0x222222, x, -1.7, z, bus, 12).rotation.x = Math.PI / 2;
mesh(new THREE.SphereGeometry(3.6, 12, 9), 0xe8462c, 0, 7.5, 0, bus);
for (const x of [-2.5, 2.5]) cube(0.1, 4, 0.1, 0xffffff, x, 3.4, 0, bus);
scene.add(bus);

const stormWall = mesh(new THREE.CylinderGeometry(1, 1, 45, 72, 1, true), new THREE.MeshBasicMaterial({ color: 0x9333ea, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false }), 0, 20, 0);

// ---------- sound ----------
let actx;
function blip(freq, dur, vol, type = 'square') {
  if (!actx || vol < 0.005) return;
  const o = actx.createOscillator(), g = actx.createGain(), t = actx.currentTime;
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  o.frequency.exponentialRampToValueAtTime(freq / 3, t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(actx.destination);
  o.start(); o.stop(t + dur);
}

// ---------- state ----------
let game = null, ws = null, myId = 0, snap = null, pickups = [], playing = false, lobby = null, acc = 0, me3 = null, spectate = 0, ended = false;
const feed = [];

function say(text) { feed.unshift({ text, until: performance.now() + 4000 }); feed.length = Math.min(feed.length, 5); }

const effects = [];
function addEffect(obj, life, update) { scene.add(obj); effects.push({ obj, life, age: 0, update }); }
function onEvent(e) {
  if (e.k === 'boom') {
    const m = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), new THREE.MeshBasicMaterial({ color: 0xff7a1a, transparent: true }));
    m.position.set(e.x, groundY(e.x, e.z) + 1, e.z);
    addEffect(m, 0.45, k => { m.scale.setScalar(1 + k * ((e.r || 5) - 1)); m.material.opacity = 0.85 * (1 - k); });
    blip(110, 0.35, 0.15, 'sawtooth');
  }
  if (e.k === 'punch') {
    const g = new THREE.Group();
    g.position.set(e.x, groundY(e.x, e.z) + 1.7, e.z);
    g.rotation.y = -e.a;
    const arm = cube(1, 0.45, 0.45, neon(0xf472b6), 0, 0, 0, g);
    const fist = mesh(new THREE.SphereGeometry(0.85, 10, 8), neon(0xffb3d9), 0, 0, 0, g);
    addEffect(g, 0.3, k => { const l = Math.max(0.1, Math.sin(k * Math.PI) * e.len); arm.scale.x = l; arm.position.x = l / 2; fist.position.x = l; });
    blip(220, 0.2, 0.1, 'triangle');
  }
  if (e.k === 'fire') blip(330, 0.3, 0.08, 'sawtooth');
  if (e.k === 'storm') { say('🌀 The storm is closing in!'); blip(160, 0.8, 0.12, 'sawtooth'); }
  if (e.k === 'barrier') blip(800, 0.4, 0.07, 'sine');
  const me = snap && snap.players.find(p => p.id === myId);
  if (e.k === 'hook' && me) blip(950, 0.15, 0.06 * Math.max(0, 1 - Math.hypot(e.x - me.x, e.z - me.z) / 40), 'triangle');
  if (e.k === 'shot' && me) {
    const vol = 0.07 * Math.max(0, 1 - Math.hypot(e.x - me.x, e.z - me.z) / 50);
    if (e.w === 'fart') { blip(95, 0.5, vol * 3, 'sawtooth'); blip(70, 0.35, vol * 2, 'square'); }
    else blip({ pistol: 500, uzi: 700, ak47: 260, scar: 360, shotgun: 150, sniper: 900, rocket: 120, minigun: 480 }[e.w], e.w === 'sniper' || e.w === 'shotgun' ? 0.22 : 0.09, vol * (e.w === 'minigun' ? 0.6 : 1));
  }
  if (e.k === 'hit' && e.by === myId) blip(1200, 0.05, 0.08, 'sine');
  if (e.k === 'hit' && e.id === myId) blip(140, 0.12, 0.15, 'sawtooth');
  if (e.k === 'pick' && e.id === myId) { blip(300, 0.1, 0.1, 'sine'); blip(900, 0.18, 0.1, 'sine'); }
  if (e.k === 'airdrop') say(e.fruit ? '🍑 Power fruit airdrop!' : '📦 Weapon airdrop!');
  if (e.k === 'kill') say(`${e.byName} ✖ ${e.name}`);
}

function applySnap(s, events) {
  snap = s;
  if (s.pickups) pickups = s.pickups;
  events.forEach(onEvent);
}

function begin() {
  playing = true; ended = false; snap = null; pickups = []; me3 = null; spectate = 0; feed.length = 0;
  for (const pool of Object.values(pools)) { for (const o of pool.values()) scene.remove(o); pool.clear(); }
  $('menu').style.display = 'none';
}

function toMenu(text) {
  $('result').textContent = text || '';
  $('menu').style.display = 'flex';
  $('jump').style.display = $('heal').style.display = $('swap').style.display = $('power').style.display = $('hook').style.display = 'none';
  $('tint').style.opacity = 0; $('fire').style.display = 'none'; fireHeld = null; $('timer').textContent = ''; $('timer').style.background = 'none';
  $('s0').style.display = $('s1').style.display = 'none';
  Object.keys(sticks).forEach(k => delete sticks[k]);
}

function start(mode) {
  if (touch) goFull(false);
  try { actx ||= new AudioContext(); actx.resume(); } catch {}
  const name = $('name').value.trim() || 'You';
  if (ws) { ws.onclose = null; ws.close(); ws = null; }
  game = null; lobby = null;
  begin();
  if (mode === 'solo') {
    game = new Game();
    myId = game.addPlayer(name).id;
    game.addBots();
    return;
  }
  const url = `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`;
  ws = new WebSocket(url);
  ws.onopen = () => ws.send(JSON.stringify({ t: 'join', name, room: $('room').value.trim().toLowerCase() }));
  ws.onmessage = ev => {
    const m = JSON.parse(ev.data);
    if (m.t === 'joined') myId = m.id;
    if (m.t === 'lobby') lobby = m;
    if (m.t === 'snap') { lobby = null; applySnap(m.s, m.e); }
  };
  ws.onclose = () => { playing = false; toMenu('Connection lost. Is the server running?'); };
}
$('online').onclick = () => start('online');
$('solo').onclick = () => start('solo');
if (OFFLINE) { $('online').style.display = 'none'; $('room').style.display = 'none'; }
const q = new URLSearchParams(location.search);
if (q.get('room')) $('room').value = q.get('room');

// ---------- input ----------
const keys = {}, sticks = {}, mouse = { x: 0, y: 0, down: false };
const pressed = { jump: false, heal: false, swap: false, power: false, hook: false };
addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT') return;
  keys[e.code] = true;
  if (e.code === 'Space') { pressed.jump = true; e.preventDefault(); }
  if (e.code === 'KeyH') pressed.heal = true;
  if (e.code === 'KeyQ') pressed.swap = true;
  if (e.code === 'KeyF') pressed.power = true;
  if (e.code === 'KeyE' || e.code.startsWith('Shift')) pressed.hook = true;
});
addEventListener('keyup', e => keys[e.code] = false);
addEventListener('blur', () => { for (const k in keys) keys[k] = false; mouse.down = false; });
for (const k of ['jump', 'heal', 'swap', 'power', 'hook']) $(k).addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); pressed[k] = true; });
let fireHeld = null;
const fireBtn = $('fire');
fireBtn.addEventListener('pointerdown', e => {
  e.preventDefault(); e.stopPropagation();
  try { fireBtn.setPointerCapture(e.pointerId); } catch {}
  fireHeld = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 };
});
fireBtn.addEventListener('pointermove', e => {
  if (fireHeld?.id !== e.pointerId) return;
  fireHeld.dx = (e.clientX - fireHeld.x) / 50; fireHeld.dy = (e.clientY - fireHeld.y) / 50;
});
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'])
  fireBtn.addEventListener(type, e => { if (fireHeld?.id === e.pointerId) fireHeld = null; });
addEventListener('contextmenu', e => e.preventDefault());

// ---------- full screen ----------
const root = document.documentElement;
const enterFull = root.requestFullscreen || root.webkitRequestFullscreen;
const isFull = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
async function goFull(tellIfRefused) {
  if (isFull()) return;
  try {
    await enterFull.call(root, { navigationUI: 'hide' });
    await screen_.orientation?.lock?.('landscape').catch(() => {});
  } catch {
    if (tellIfRefused) say('This browser does not allow full screen here');
  }
}
const screen_ = window.screen;
$('full').onclick = () => goFull(true);
if (!touch) $('full').style.display = 'none';
visualViewport?.addEventListener('resize', () => resize());

const gl = $('gl');
gl.addEventListener('contextmenu', e => e.preventDefault());
gl.addEventListener('pointerdown', e => {
  if (e.pointerType === 'mouse') {
    if (e.button === 2) pressed.hook = true; else mouse.down = true;
    return;
  }
  const side = e.clientX < innerWidth / 2 ? 0 : 1;
  if (sticks[side]) return;
  sticks[side] = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0, at: performance.now(), far: 0 };
  const el = $('s' + side);
  el.style.display = 'block';
  el.style.left = e.clientX - 60 + 'px';
  el.style.top = e.clientY - 60 + 'px';
  el.firstChild.style.transform = '';
});
addEventListener('pointermove', e => {
  if (e.pointerType === 'mouse') { mouse.x = e.clientX; mouse.y = e.clientY; return; }
  for (const side in sticks) {
    const s = sticks[side];
    if (s.id !== e.pointerId) continue;
    let dx = (e.clientX - s.x) / 50, dy = (e.clientY - s.y) / 50;
    const l = Math.hypot(dx, dy);
    if (l > 1) { dx /= l; dy /= l; }
    s.dx = dx; s.dy = dy;
    s.far = Math.max(s.far, Math.hypot(e.clientX - s.x, e.clientY - s.y));
    $('s' + side).firstChild.style.transform = `translate(${dx * 40}px,${dy * 40}px)`;
  }
});
function release(e) {
  if (e.pointerType === 'mouse') { mouse.down = false; return; }
  for (const side in sticks) {
    const s = sticks[side];
    if (s.id !== e.pointerId) continue;
    // a quick tap (not a drag) on a building or tree fires the hook at it
    const me = snap?.players.find(p => p.id === myId);
    if (e.type === 'pointerup' && playing && me?.state === 'alive' && me.gcd <= 0 && s.far < 14 && performance.now() - s.at < 260)
      tapTarget = pickTarget(s.x, s.y, me);
    delete sticks[side];
    $('s' + side).style.display = 'none';
  }
}
addEventListener('pointerup', release);
addEventListener('pointercancel', release);

const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3();
// which grabbable thing is under this screen point?
function pickTarget(sx, sy, me) {
  let best = -1, score = 1;
  TARGETS.forEach((t, i) => {
    const dx = Math.max(Math.abs(me.x - t.x) - t.hw, 0), dz = Math.max(Math.abs(me.z - t.z) - t.hd, 0), d = Math.hypot(dx, dz);
    if (d < 3 || d > HOOK_RANGE) return;
    const y = groundY(t.x, t.z), a = screen(t.x, y, t.z), b = screen(t.x, y + t.h, t.z), e = screen(t.x + Math.max(t.hw, t.hd), y, t.z);
    if (!a.ok) return;
    // distance from the point to the object's vertical axis, relative to its on-screen size
    const vx = b.x - a.x, vy = b.y - a.y, k = Math.max(0, Math.min(1, ((sx - a.x) * vx + (sy - a.y) * vy) / (vx * vx + vy * vy || 1)));
    const s = Math.hypot(sx - a.x - vx * k, sy - a.y - vy * k) / (Math.abs(e.x - a.x) + 18);
    if (s < score) { score = s; best = i; }
  });
  return best;
}
let tapTarget = -1;
function readInput(me) {
  const i = { mx: 0, mz: 0, ax: 0, az: 0, fire: false, ...pressed, target: -1 };
  if (tapTarget >= 0) { i.hook = true; i.target = tapTarget; tapTarget = -1; }
  else if (!touch && i.hook) i.target = pickTarget(mouse.x, mouse.y, me);
  i.mx = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
  i.mz = (keys.KeyS || keys.ArrowDown ? 1 : 0) - (keys.KeyW || keys.ArrowUp ? 1 : 0);
  if (sticks[0]) { i.mx = sticks[0].dx; i.mz = sticks[0].dy; }
  if (touch) {
    const s = sticks[1];
    if (s && Math.hypot(s.dx, s.dy) > 0.25) {
      let a = Math.atan2(s.dy, s.dx), best = 0.22;
      // gentle aim assist for thumbs
      const stickA = a;
      for (const p of snap.players) {
        if (p.id === me.id || p.state !== 'alive' || Math.hypot(p.x - me.x, p.z - me.z) > 40) continue;
        const pa = Math.atan2(p.z - me.z, p.x - me.x);
        const diff = Math.abs(Math.atan2(Math.sin(pa - stickA), Math.cos(pa - stickA)));
        if (diff < best) { best = diff; a = pa; }
      }
      i.ax = Math.cos(a); i.az = Math.sin(a);
    }
    // phones only shoot while FIRE is held; dragging off the button aims
    i.fire = !!fireHeld;
    if (fireHeld && Math.hypot(fireHeld.dx, fireHeld.dy) > 0.3) {
      const l = Math.hypot(fireHeld.dx, fireHeld.dy);
      i.ax = fireHeld.dx / l; i.az = fireHeld.dy / l;
    }
  } else if (me.state === 'alive') {
    ray.setFromCamera(new THREE.Vector2(mouse.x / innerWidth * 2 - 1, 1 - mouse.y / innerHeight * 2), camera);
    plane.constant = -(groundY(me.x, me.z) + 1.2);
    if (ray.ray.intersectPlane(plane, hit)) {
      const dx = hit.x - me.x, dz = hit.z - me.z, l = Math.hypot(dx, dz) || 1;
      i.ax = dx / l; i.az = dz / l;
    }
    i.fire = mouse.down;
  }
  return i;
}

// ---------- draw ----------
const fx = $('fx'), g2 = fx.getContext('2d'), mapc = $('map').getContext('2d');
function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  const d = Math.min(devicePixelRatio, 2);
  fx.width = innerWidth * d; fx.height = innerHeight * d;
  g2.setTransform(d, 0, 0, d, 0, 0);
}
addEventListener('resize', resize);
resize();

const v = new THREE.Vector3();
function screen(x, y, z) {
  v.set(x, y, z).project(camera);
  return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight, ok: v.z < 1 };
}

function drawMap(me) {
  const k = 260 / (ISLAND * 2 + 16), X = x => 130 + x * k, Z = z => 130 + z * k;
  mapc.clearRect(0, 0, 260, 260);
  const dot = (x, z, r, c) => { mapc.fillStyle = c; mapc.beginPath(); mapc.arc(X(x), Z(z), r, 0, 7); mapc.fill(); };
  dot(0, 0, ISLAND * k, '#1f3a4a');
  mapc.font = 'bold 18px system-ui'; mapc.textAlign = 'center';
  for (const p of PLACES) {
    dot(p.x, p.z, 7, '#fff');
    mapc.fillStyle = '#fff';
    mapc.fillText({ 'Gujarat Vada Pav': 'Vada Pav', 'Mount Oberon': 'Oberon' }[p.name] || p.name, X(p.x), Z(p.z) - 11);
  }
  const z = snap.zone;
  // shade everything the storm has already taken
  mapc.fillStyle = '#9333ea66';
  mapc.beginPath(); mapc.rect(0, 0, 260, 260); mapc.arc(X(z.x), Z(z.z), z.r * k, 0, 7); mapc.fill('evenodd');
  mapc.strokeStyle = '#c084fc'; mapc.lineWidth = 4;
  mapc.beginPath(); mapc.arc(X(z.x), Z(z.z), z.r * k, 0, 7); mapc.stroke();
  if (z.next && z.mode !== 'final') {
    mapc.strokeStyle = '#fff'; mapc.lineWidth = 3; mapc.setLineDash([7, 5]);
    mapc.beginPath(); mapc.arc(X(z.next.x), Z(z.next.z), z.next.r * k, 0, 7); mapc.stroke();
    mapc.setLineDash([]);
  }
  if (!snap.bus.gone) {
    mapc.strokeStyle = '#ffd84d'; mapc.setLineDash([8, 6]);
    mapc.beginPath(); mapc.moveTo(X(snap.bus.x), Z(snap.bus.z)); mapc.lineTo(X(snap.bus.x1), Z(snap.bus.z1)); mapc.stroke();
    mapc.setLineDash([]);
    dot(snap.bus.x, snap.bus.z, 8, '#ffd84d');
  }
  // golden airdrop icons: a crate for weapons, a round fruit for powers
  const gold = (x, z, fruit, falling) => {
    const px = X(x), pz = Z(z), r = 14 + Math.sin(performance.now() / 180) * (falling ? 3 : 1.5);
    dot(x, z, r + 3, '#3b2500'); dot(x, z, r, '#ffc400');
    mapc.fillStyle = mapc.strokeStyle = '#4a2e00'; mapc.lineWidth = 3;
    if (fruit) {
      mapc.beginPath(); mapc.arc(px, pz + 2, 6, 0, 7); mapc.fill();
      mapc.beginPath(); mapc.moveTo(px, pz - 3); mapc.lineTo(px + 5, pz - 9); mapc.stroke();
    } else {
      mapc.strokeRect(px - 7, pz - 6, 14, 12);
      mapc.beginPath(); mapc.moveTo(px - 7, pz); mapc.lineTo(px + 7, pz); mapc.stroke();
    }
  };
  for (const it of pickups) if (it.type === 'drop' || FRUITS[it.type]) gold(it.x, it.z, !!FRUITS[it.type], false);
  for (const d of snap.drops) gold(d.x, d.z, d.item !== 'drop', true);
  if (me) { dot(me.x, me.z, 9, '#000'); dot(me.x, me.z, 6, '#fff'); }
}

function hud(me, view) {
  const alive = snap.players.filter(p => p.state !== 'dead').length;
  $('stats').textContent = `👤 ${alive} alive   ✖ ${me.kills}   ✚ ${me.meds}`;
  const z = snap.zone, secs = Math.max(0, Math.ceil(z.left)), clock = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;
  $('timer').textContent = z.mode === 'safe' ? `🟢 SAFE TIME ${clock}` : z.mode === 'storm' ? `🌀 STORM CLOSING ${clock}` : '🌀 FINAL STORM';
  $('timer').style.background = z.mode === 'safe' ? '#166534cc' : '#7e22cecc';
  const out = view.state === 'alive' && Math.hypot(view.x - z.x, view.z - z.z) > z.r;
  $('tint').style.opacity = out ? 1 : 0;
  $('hook').style.display = me.state === 'alive' ? 'block' : 'none';
  $('fire').style.display = touch && me.state === 'alive' ? 'block' : 'none';
  if (me.state !== 'alive') fireHeld = null;
  $('hook').textContent = me.gcd > 0 ? Math.ceil(me.gcd) + 's' : 'HOOK';
  $('hook').style.opacity = me.gcd > 0 ? 0.5 : 1;
  $('hp').style.width = view.hp + '%';
  $('sh').style.width = view.shield / MAX_SHIELD * 100 + '%';
  const fruit = view.fruit && FRUITS[view.fruit];
  $('fruit').textContent = fruit ? `${fruit.name}: ${fruit.power}${view.pcd > 0 ? ` (${Math.ceil(view.pcd)}s)` : ' ready'}` : '';
  $('power').style.display = me.state === 'alive' && me.fruit ? 'block' : 'none';
  if (fruit) { $('power').textContent = me.pcd > 0 ? Math.ceil(me.pcd) + 's' : fruit.power; $('power').style.opacity = me.pcd > 0 ? 0.5 : 1; }
  document.querySelectorAll('.slot').forEach((el, i) => {
    const gun = view.guns[i];
    el.textContent = gun ? `${WEAPONS[gun.type].name}  ${view.reload > 0 && i === view.slot ? '…' : gun.ammo + (gun.reserve ?? 0)}` : '—';
    el.classList.toggle('on', i === view.slot);
  });
  let msg = '';
  if (me.state === 'bus') msg = Math.hypot(me.x, me.z) < ISLAND - 8 ? (touch ? 'Tap JUMP to drop' : 'Press SPACE to jump') : 'Flying to the island…';
  else if (me.state === 'drop') msg = me.alt < 18 ? '🪂 Steer to your landing spot' : 'Freefall!';
  else if (me.state === 'dead') msg = `Watching ${view.name}`;
  else {
    if (Math.hypot(me.x - snap.zone.x, me.z - snap.zone.z) > snap.zone.r) msg = '⚠ Get inside the storm circle!';
    else if (snap.t < 26) { const p = PLACES.find(p => Math.hypot(p.x - me.x, p.z - me.z) < 22); if (p) msg = p.name; }
  }
  $('msg').textContent = view.pick ? '' : msg;
  $('jump').style.display = me.state === 'bus' && Math.hypot(me.x, me.z) < ISLAND - 8 ? 'block' : 'none';
  $('heal').style.display = me.state === 'alive' && me.meds > 0 && me.hp < 100 ? 'block' : 'none';
  $('swap').style.display = me.state === 'alive' && me.guns[0] && me.guns[1] ? 'block' : 'none';
}

let last = performance.now(), sendAt = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  g2.clearRect(0, 0, innerWidth, innerHeight);

  if (!playing || !snap) {
    if (game) { game.step(1 / 30); applySnap({ ...game.snapshot(), pickups: game.pickups }, game.events.splice(0)); }
    if (lobby) $('msg').textContent = `Lobby ${lobby.room || '(public)'}: ${lobby.count}/20 players. Bus leaves in ${lobby.in}s`;
    else $('msg').textContent = '';
    camera.position.set(Math.cos(now / 9000) * 120, 95, Math.sin(now / 9000) * 120);
    camera.lookAt(0, 0, 0);
    bus.visible = stormWall.visible = false;
    renderer.render(scene, camera);
    return;
  }

  const me = snap.players.find(p => p.id === myId);
  if (!me) return;
  const input = readInput(me);
  if (game) {
    game.setInput(myId, input);
    pressed.jump = pressed.heal = pressed.swap = pressed.power = pressed.hook = false;
    acc += dt;
    while (acc >= 1 / 60) {
      game.step(1 / 60);
      // one-shot presses have been consumed by the first step
      acc -= 1 / 60;
    }
    applySnap({ ...game.snapshot(), pickups: game.pickups }, game.events.splice(0));
  } else if (ws && ws.readyState === 1 && (now > sendAt || input.jump || input.heal || input.swap || input.power || input.hook)) {
    ws.send(JSON.stringify({ t: 'input', i: input }));
    pressed.jump = pressed.heal = pressed.swap = pressed.power = pressed.hook = false;
    sendAt = now + 40;
  }

  // who the camera follows
  const mine = snap.players.find(p => p.id === myId);
  let view = mine;
  if (mine.state === 'dead') {
    view = snap.players.find(p => p.id === spectate && p.state !== 'dead') || snap.players.find(p => p.state !== 'dead') || mine;
    spectate = view.id;
  }
  const indoors = view.state === 'alive' ? insideOf(view.x, view.z) : -1;
  roofs.forEach((r, i) => r.visible = i !== indoors);

  const lerp = 1 - Math.exp(-dt * 18);
  sync('player', snap.players.filter(p => p.state !== 'dead'), makePlayer, (o, p) => {
    const u = o.userData;
    let tx = p.x, tz = p.z;
    // predict our own movement so controls feel instant online
    if (ws && p.id === myId && p.state === 'alive' && !p.zip) {
      const pr = { x: p.x + input.mx * 9 * 0.07, z: p.z + input.mz * 9 * 0.07 };
      collide(pr);
      tx = pr.x; tz = pr.z;
    }
    const y = groundY(tx, tz) + p.alt;
    const ox = o.position.x, oz = o.position.z;
    o.position.x += (tx - o.position.x) * lerp;
    o.position.z += (tz - o.position.z) * lerp;
    // legs follow distance actually covered, so feet stop when the player stops
    const moved = Math.hypot(o.position.x - ox, o.position.z - oz), grounded = p.state === 'alive' && !p.zip;
    u.run += ((grounded && moved / Math.max(dt, 0.001) > 1.5 ? 1 : 0) - u.run) * Math.min(1, dt * 12);
    if (grounded && moved < 2) u.stride += moved * 1.35;
    const swing = Math.sin(u.stride) * u.run;
    u.legs[0].rotation.z = swing * 0.95;
    u.legs[1].rotation.z = -swing * 0.95;
    const armed = !!p.guns[p.slot];
    u.arms[0].rotation.z = armed && grounded ? 1.25 + swing * 0.15 : -swing * 0.9;
    u.arms[1].rotation.z = armed && grounded ? 1.35 : swing * 0.9;
    u.arms[0].rotation.x = u.arms[1].rotation.x = 0;
    if (p.state === 'drop') { u.arms[0].rotation.x = 2.3; u.arms[1].rotation.x = -2.3; }
    if (p.zip) { u.arms[0].rotation.z = 2.4; u.legs[0].rotation.z = -0.7; u.legs[1].rotation.z = -0.3; }
    u.body.position.y = Math.abs(Math.cos(u.stride)) * 0.22 * u.run;
    u.body.rotation.z = -0.14 * u.run;
    u.aura.visible = p.barrier > 0;
    u.flame.visible = !!p.burn;
    u.flame.scale.y = 1 + Math.sin(now / 60) * 0.25;
    u.power.visible = !!p.fruit;
    if (p.fruit) u.power.material.color.setHex(FRUITS[p.fruit].color);
    o.position.y += (y - o.position.y) * lerp;
    u.body.rotation.y = -p.aim;
    u.chute.visible = p.state === 'drop' && p.alt < 18;
    const gun = p.guns[p.slot]?.type || null;
    if (gun !== u.gun) { u.hand.clear(); if (gun) u.hand.add(gunModel(gun)); u.gun = gun; }
    const room = p.state === 'alive' && !p.zip ? insideOf(p.x, p.z) : -1;
    o.visible = p.state !== 'bus' && (room < 0 || room === indoors || p.id === view.id);
  });
  sync('rope', snap.players.filter(p => p.zip && p.state === 'alive'), () => {
    const g = new THREE.Group();
    cube(1, 0.14, 0.14, neon(0xdff6ff), 0.5, 0, 0, g);
    mesh(new THREE.OctahedronGeometry(0.5), neon(0x67e8f9), 1, 0, 0, g);
    return g;
  }, (g, p) => {
    const o = pools.player.get(p.id);
    if (!o) return;
    const from = new THREE.Vector3(o.position.x, o.position.y + 1.8, o.position.z);
    const d = new THREE.Vector3(p.zip.x, groundY(p.zip.x, p.zip.z) + 2.6, p.zip.z).sub(from);
    const len = d.length() || 1;
    g.position.copy(from);
    g.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), d.normalize());
    g.children[0].scale.x = len; g.children[0].position.x = len / 2; g.children[1].position.x = len;
  });
  sync('pickup', pickups, makePickup, o => {
    o.userData.item.position.y = 1 + Math.sin(now / 350 + o.id) * 0.2;
    o.userData.item.rotation.y = now / 900;
    const room = insideOf(o.position.x, o.position.z);
    o.visible = room < 0 || room === indoors;
  });
  sync('bullet', snap.bullets, b => {
    if (b.fire) {
      const f = new THREE.Group();
      mesh(new THREE.IcosahedronGeometry(0.9, 1), neon(0xff7a1a), 0, 0, 0, f);
      halo(0xff5a00, 3.5, 0, -1, 0, 0.9, f);
      return f;
    }
    if (b.kind === 'rocket') {
      const r = gunModel('rocket');
      halo(0xff8a00, 2.5, -1, -0.5, 0, 0.9, r);
      r.scale.set(0.8, 0.8, 0.8);
      r.rotation.y = -Math.atan2(b.vz, b.vx);
      return r;
    }
    if (b.kind === 'fart') return new THREE.Mesh(new THREE.IcosahedronGeometry(0.7, 1), new THREE.MeshBasicMaterial({ color: 0x9be22d, transparent: true, opacity: 0.8 }));
    const long = b.kind === 'sniper' ? 3 : 1.1;
    const m = new THREE.Mesh(new THREE.BoxGeometry(long, 0.16, 0.16), neon(b.kind === 'sniper' ? 0x67e8f9 : 0xfff27a));
    m.rotation.y = -Math.atan2(b.vz, b.vx);
    return m;
  }, (o, b) => o.position.set(b.x, groundY(b.x, b.z) + 1.4, b.z));
  sync('cloud', snap.clouds, c => {
    const g = new THREE.Group();
    const m = new THREE.MeshBasicMaterial({ color: 0x9be22d, transparent: true, opacity: 0.3, depthWrite: false });
    for (let i = 0; i < 8; i++) {
      const a = i * 2.4, d = i ? c.r * (0.3 + (i % 3) * 0.2) : 0;
      mesh(new THREE.IcosahedronGeometry(1.2 + (i % 3) * 0.5, 1), m, Math.cos(a) * d, 0.8 + (i % 2) * 0.6, Math.sin(a) * d, g);
    }
    g.position.set(c.x, groundY(c.x, c.z), c.z);
    return g;
  }, (g, c) => {
    g.children.forEach((s, i) => s.scale.setScalar(Math.min(1, (4.5 - c.left) * 3) * (1 + Math.sin(now / 200 + i) * 0.12) * Math.min(1, c.left)));
  });
  sync('drop', snap.drops, d => {
    const g = new THREE.Group();
    const c = FRUITS[d.item]?.color;
    cube(1.8, 1.4, 1.8, neon(c ? 0x7c3aed : 0x2563eb), 0, 1, 0, g);
    mesh(new THREE.SphereGeometry(2.2, 10, 5, 0, 6.3, 0, 1.2), mat(c || 0xffd84d, { side: THREE.DoubleSide, emissive: c || 0xffd84d, emissiveIntensity: 0.5 }), 0, 3.4, 0, g);
    halo(c || 0xffd84d, 4, 0, 0.2, 0, 0.8, g);
    return g;
  }, (o, d) => o.position.set(d.x, groundY(d.x, d.z) + d.alt, d.z));

  for (let i = effects.length - 1; i >= 0; i--) {
    const f = effects[i];
    f.age += dt;
    if (f.age >= f.life) { scene.remove(f.obj); effects.splice(i, 1); } else f.update(f.age / f.life);
  }
  for (const t of towers) {
    const hides = view.state !== 'bus' && Math.abs(view.x - t.x) < t.w / 2 + 2.5 && view.z < t.z + t.d / 2 && view.z > t.z - t.d / 2 - t.h * 0.75;
    for (const m of t.mats) m.opacity = hides ? 0.22 : 1;
  }

  bus.visible = !snap.bus.gone;
  bus.position.set(snap.bus.x, 33, snap.bus.z);
  bus.rotation.y = -Math.atan2(snap.bus.z1 - snap.bus.z, snap.bus.x1 - snap.bus.x);
  stormWall.visible = snap.zone.r < 125;
  stormWall.position.set(snap.zone.x, 20, snap.zone.z);
  stormWall.scale.set(Math.max(0.1, snap.zone.r), 1, Math.max(0.1, snap.zone.r));

  const o = pools.player.get(view.id);
  const target = o && view.state !== 'bus' ? o.position : new THREE.Vector3(view.x, 30, view.z);
  const far = (camera.aspect < 1 ? 1.45 : 1) * (view.state === 'alive' ? 1 : 1.6) * (indoors >= 0 ? 0.8 : 1);
  if (!me3) me3 = target.clone();
  me3.lerp(target, 1 - Math.exp(-dt * 8));
  camera.position.set(me3.x, me3.y + 34 * far, me3.z + 24 * far);
  camera.lookAt(me3.x, me3.y, me3.z);
  renderer.render(scene, camera);

  // names, health bars and the 2 second collect circle
  g2.textAlign = 'center'; g2.font = 'bold 12px system-ui';
  for (const p of snap.players) {
    const obj = pools.player.get(p.id);
    if (!obj || !obj.visible || p.state === 'dead') continue;
    const s = screen(obj.position.x, obj.position.y + 3.6, obj.position.z);
    if (!s.ok) continue;
    g2.fillStyle = p.id === myId ? '#ffd84d' : '#fff';
    g2.fillText(p.name, s.x, s.y - 8);
    if (p.state === 'alive') {
      g2.fillStyle = '#0008'; g2.fillRect(s.x - 22, s.y - 4, 44, 5);
      g2.fillStyle = p.id === myId ? '#4ade80' : '#f87171'; g2.fillRect(s.x - 22, s.y - 4, 44 * p.hp / 100, 5);
    }
    if (p.pick && p.id === view.id) {
      const k = Math.min(1, p.pick.t / PICK_TIME);
      const it = pickups.find(i => i.id === p.pick.id);
      const cy = s.y - 48;
      g2.lineWidth = 7; g2.strokeStyle = '#0008';
      g2.beginPath(); g2.arc(s.x, cy, 19, 0, 7); g2.stroke();
      g2.strokeStyle = '#ffd84d';
      g2.beginPath(); g2.arc(s.x, cy, 19, -Math.PI / 2, -Math.PI / 2 + k * Math.PI * 2); g2.stroke();
      if (it) { g2.fillStyle = '#fff'; g2.fillText({ med: 'MEDKIT', shield: 'SHIELD', drop: `AIRDROP: ${WEAPONS[it.gun]?.name}` }[it.type] || FRUITS[it.type]?.name || WEAPONS[it.type].name, s.x, cy - 28); }
    }
  }
  if (!touch && mine.state === 'alive' && mine.gcd <= 0) {
    const t = TARGETS[pickTarget(mouse.x, mouse.y, mine)];
    if (t) {
      const s = screen(t.x, groundY(t.x, t.z) + t.h, t.z);
      g2.strokeStyle = '#67e8f9'; g2.lineWidth = 2;
      g2.beginPath(); g2.arc(s.x, s.y, 11, 0, 7); g2.moveTo(s.x - 16, s.y); g2.lineTo(s.x + 16, s.y); g2.moveTo(s.x, s.y - 16); g2.lineTo(s.x, s.y + 16); g2.stroke();
    }
  }
  drawMap(view);
  hud(mine, view);
  while (feed.length && feed[feed.length - 1].until < now) feed.pop();
  $('feed').innerText = feed.map(f => f.text).join('\n');

  if (!ended && (mine.state === 'dead' || snap.over)) {
    ended = true;
    const g = game;
    const text = snap.winner === myId ? `🏆 #1 VICTORY! ${mine.kills} knockouts` : `You placed #${mine.place} with ${mine.kills} knockouts`;
    setTimeout(() => { if (game === g && ended) { playing = false; game = null; if (ws) { ws.onclose = null; ws.close(); ws = null; } toMenu(text); } }, 3500);
  }
}
requestAnimationFrame(frame);
window.__dbg = () => ({ snap, myId, game });

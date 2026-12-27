// Game rules. Runs on the server (online) and in the browser (practice mode).
export const MAX_PLAYERS = 20;
export const ISLAND = 100;              // island radius
export const R = 0.8;                   // player radius
export const PICK_TIME = 2;             // seconds to auto collect
export const PICK_RANGE = 2.4;
export const BUS_TIME = 14;
export const WEAPONS = {
  pistol:  { name: 'PISTOL',  tier: 1, dmg: 18, rate: 0.42, mag: 12, speed: 60,  range: 28, spread: 0.035, reload: 1.1 },
  uzi:     { name: 'UZI',     tier: 2, dmg: 10, rate: 0.10, mag: 32, speed: 58,  range: 24, spread: 0.11,  reload: 1.5 },
  shotgun: { name: 'SHOTGUN', tier: 3, dmg: 12, rate: 0.85, mag: 6,  speed: 55,  range: 13, spread: 0.26,  reload: 1.9, pellets: 8 },
  fart:    { name: 'FART GUN', tier: 3, dmg: 0, rate: 1.1,  mag: 3,  speed: 18,  range: 15, spread: 0.04,  reload: 2.4, cloud: true },
  ak47:    { name: 'AK-47',   tier: 4, dmg: 23, rate: 0.19, mag: 30, speed: 70,  range: 36, spread: 0.06,  reload: 2.0 },
  sniper:  { name: 'SNIPER',  tier: 4, dmg: 72, rate: 1.4,  mag: 5,  speed: 130, range: 60, spread: 0.004, reload: 2.6 },
  scar:    { name: 'SCAR',    tier: 5, dmg: 22, rate: 0.15, mag: 30, speed: 80,  range: 42, spread: 0.028, reload: 1.7 },
  // airdrop only: limited ammo, the gun is thrown away when it runs out
  rocket:  { name: 'ROCKET LAUNCHER', tier: 6, dmg: 0, rate: 1.1, mag: 1, reserve: 7, speed: 40, range: 50, spread: 0.01, reload: 1.3, blast: { r: 6, dmg: 75 } },
  minigun: { name: 'MINIGUN', tier: 6, dmg: 11, rate: 0.055, mag: 200, reserve: 200, speed: 75, range: 38, spread: 0.085, reload: 3, heavy: true },
};

export const FRUITS = {
  fruit_barrier: { name: 'BULWARK BERRY', power: 'BARRIER', cd: 14, color: 0x38bdf8 },
  fruit_fire:    { name: 'EMBER MANGO',   power: 'FIREBALL', cd: 7, color: 0xff6a1a },
  fruit_stretch: { name: 'STRETCH LYCHEE', power: 'LONG PUNCH', cd: 4, color: 0xf472b6 },
};
export const MAX_SHIELD = 100;
export const MAX_MEDS = 5;

// each round: a safe time, then a storm time while the circle closes to radius r
export const STORM = [
  { safe: 35, storm: 20, r: 70, dps: 2 },
  { safe: 25, storm: 18, r: 42, dps: 4 },
  { safe: 20, storm: 15, r: 22, dps: 6 },
  { safe: 15, storm: 12, r: 9,  dps: 10 },
  { safe: 8,  storm: 15, r: 0,  dps: 16 },
];
export const HOOK_RANGE = 48;
export const HOOK_CD = 3;

export const PLACES = [
  { name: 'Tokyo Tower', x: -45, z: -45 },
  { name: 'Great Wall', x: 42, z: -48 },
  { name: 'Mount Oberon', x: -48, z: 42 },
  { name: 'Gujarat Vada Pav', x: 46, z: 40 },
  { name: 'Neon City', x: 0, z: 0 },
];

export const HILL = { x: -48, z: 42, r: 30, h: 11 };
export function groundY(x, z) {
  const d = Math.hypot(x - HILL.x, z - HILL.z) / HILL.r;
  if (d >= 1) return 0;
  const t = Math.min(1, (1 - d) / 0.75);    // flat summit
  return HILL.h * t * t * (3 - 2 * t);
}

// ---------- map ----------
function makeMap() {
  const boxes = [];      // solid walls {x0,z0,x1,z1,kind}
  const circles = [];    // trees and rocks {x,z,r,kind}
  const buildings = [];  // {x,z,w,d,door,color,roof,style}
  const loot = [];       // spawn points
  const box = (x, z, w, d, kind) => boxes.push({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, kind });
  const T = 0.6, DOOR = 3.6;

  function house(x, z, w, d, door, style, roof) {
    const b = { x, z, w, d, door, style, roof };
    buildings.push(b);
    const doors = door.split('');
    for (const side of 'nsew') {
      const horiz = side === 'n' || side === 's';
      const len = horiz ? w : d;
      const cx = x + (side === 'e' ? w / 2 : side === 'w' ? -w / 2 : 0);
      const cz = z + (side === 's' ? d / 2 : side === 'n' ? -d / 2 : 0);
      const seg = (off, l) => horiz ? box(cx + off, cz, l, T, style) : box(cx, cz + off, T, l, style);
      if (doors.includes(side)) {
        const l = (len - DOOR) / 2;
        seg(-(DOOR + l) / 2, l); seg((DOOR + l) / 2, l);
      } else seg(0, len);
    }
    loot.push({ x: x - w / 4, z: z - d / 4 }, { x: x + w / 4, z: z + d / 4 });
  }

  // Tokyo: tower legs, shops
  for (const [dx, dz] of [[-6, -6], [6, -6], [-6, 6], [6, 6]]) box(-45 + dx, -45 + dz, 2, 2, 'leg');
  loot.push({ x: -45, z: -45 }, { x: -42, z: -43 });
  house(-64, -44, 10, 9, 'es', 'tokyo', 0x2f3b52);
  house(-45, -66, 12, 9, 'sw', 'tokyo', 0x2f3b52);
  house(-27, -42, 9, 11, 'wn', 'tokyo', 0x2f3b52);
  house(-58, -24, 10, 9, 'en', 'tokyo', 0x2f3b52);

  // Great Wall: stepped wall with gateways and watchtowers
  const wall = [[16, -36, 14, 2.6], [23, -40, 2.6, 8], [46, -44, 16, 2.6], [61, -48, 2.6, 8], [66, -52, 8, 2.6]];
  for (const [x, z, w, d] of wall) box(x, z, w, d, 'greatwall');
  house(30, -44, 9, 9, 'nsew', 'greatwall', 0x8a3b2e);
  house(61, -39, 9, 9, 'nswe', 'greatwall', 0x8a3b2e);
  house(40, -64, 11, 9, 'se', 'brick', 0x8a3b2e);
  loot.push({ x: 46, z: -50 }, { x: 16, z: -42 }, { x: 52, z: -58 }, { x: 46, z: -38 });

  // Mount Oberon: granite boulders, summit
  const rocks = [[-8, -6, 2.6], [7, -8, 2], [10, 5, 3], [-11, 7, 2.2], [2, 11, 1.8], [-3, -15, 2.4], [18, -4, 2], [-19, -2, 2.8], [4, 21, 2.2]];
  for (const [dx, dz, r] of rocks) circles.push({ x: HILL.x + dx, z: HILL.z + dz, r, kind: 'rock' });
  loot.push({ x: -48, z: 42 }, { x: -45, z: 39 }, { x: -52, z: 46 }, { x: -36, z: 44 }, { x: -48, z: 26 });
  house(-20, 58, 10, 9, 'nw', 'cabin', 0x3e5a3a);

  // Gujarat: vada pav stall and homes
  box(46, 38, 7, 2, 'counter');
  circles.push({ x: 41.5, z: 36, r: 0.5, kind: 'pole' }, { x: 50.5, z: 36, r: 0.5, kind: 'pole' });
  loot.push({ x: 46, z: 42 }, { x: 46, z: 34.5 }, { x: 38, z: 42 });
  house(62, 34, 10, 10, 'ws', 'gujarat', 0xc2562d);
  house(32, 56, 10, 9, 'ne', 'gujarat', 0x1f8a83);
  house(54, 58, 12, 9, 'nw', 'gujarat', 0xd99a1b);

  // Town square
  // Neon City: enterable shops plus solid skyscrapers
  house(-13, -10, 10, 9, 'se', 'neon', 0x00e5ff);
  house(14, -9, 11, 10, 'sw', 'neon', 0xff2bd6);
  house(-12, 14, 11, 9, 'ne', 'neon', 0xa855f7);
  house(15, 15, 9, 9, 'nw', 'neon', 0x39ff88);
  house(1, 55, 12, 10, 'new', 'neon', 0xff2bd6);
  house(-2, -58, 11, 9, 'sew', 'neon', 0x00e5ff);
  house(68, -3, 10, 11, 'nsw', 'neon', 0xffd000);
  house(-68, 2, 10, 11, 'nse', 'neon', 0x39ff88);
  for (const [x, z, w, d, h, c] of [[-27, -4, 6, 6, 14, 0x00e5ff], [28, 4, 7, 6, 17, 0xff2bd6], [1, -22, 6, 5, 11, 0xa855f7],
    [-3, 27, 6, 6, 13, 0xffd000], [-16, 40, 6, 6, 10, 0x00e5ff], [17, 40, 7, 7, 15, 0x39ff88], [27, -21, 6, 6, 12, 0xffd000],
    [-27, 22, 6, 6, 11, 0xff2bd6], [72, 17, 7, 7, 14, 0x00e5ff], [-72, -15, 7, 7, 13, 0xff2bd6]]) {
    box(x, z, w, d, 'tower');
    Object.assign(boxes[boxes.length - 1], { h, color: c });
  }
  loot.push({ x: 0, z: 0 }, { x: 0, z: 30 }, { x: 0, z: -30 }, { x: -34, z: 0 }, { x: 34, z: 0 }, { x: 8, z: 74 }, { x: -74, z: 6 }, { x: 76, z: 2 }, { x: -6, z: -76 });

  const supplies = [[-6, -4], [8, 4], [-20, 6], [22, -2], [0, 18], [6, -14], [-30, -20], [30, -30], [-30, 24], [30, 26],
    [-60, -10], [60, 12], [10, 66], [-10, -68], [55, -20], [-55, 14], [-38, -58], [52, 50], [-48, 34], [44, 47], [34, -55], [-62, -55]]
    .map(([x, z]) => ({ x, z }));
  // trees, seeded so every client builds the same island
  let s = 7;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 900 && circles.length < 110; i++) {
    const a = rnd() * 6.283, d = Math.sqrt(rnd()) * (ISLAND - 5);
    const x = Math.cos(a) * d, z = Math.sin(a) * d;
    if (buildings.some(b => Math.abs(x - b.x) < b.w / 2 + 4 && Math.abs(z - b.z) < b.d / 2 + 4)) continue;
    if ([...loot, ...supplies].some(l => Math.hypot(x - l.x, z - l.z) < 4)) continue;
    if (boxes.some(b => x > b.x0 - 3 && x < b.x1 + 3 && z > b.z0 - 3 && z < b.z1 + 3)) continue;
    if (circles.some(c => Math.hypot(x - c.x, z - c.z) < c.r + 4)) continue;
    if (Math.hypot(x + 45, z + 45) < 12 || Math.hypot(x - 46, z - 40) < 9) continue;
    circles.push({ x, z, r: 0.9, kind: Math.hypot(x + 45, z + 45) < 30 ? 'sakura' : 'tree' });
  }
  return { boxes, circles, buildings, loot, supplies };
}
export const MAP = makeMap();

// everything the grappling hook can grab: footprint (half sizes) and height
export const TARGETS = [
  ...MAP.buildings.map(b => ({ x: b.x, z: b.z, hw: b.w / 2, hd: b.d / 2, h: 4.5 })),
  ...MAP.boxes.filter(b => b.kind === 'tower' || b.kind === 'greatwall' || b.kind === 'counter')
    .map(b => ({ x: (b.x0 + b.x1) / 2, z: (b.z0 + b.z1) / 2, hw: (b.x1 - b.x0) / 2, hd: (b.z1 - b.z0) / 2, h: b.h || 3 })),
  { x: -45, z: -45, hw: 6, hd: 6, h: 30 },      // Tokyo Tower
  ...MAP.circles.map(c => ({ x: c.x, z: c.z, hw: c.r, hd: c.r, h: c.kind === 'rock' ? c.r * 1.5 : 3.5 })),
];

export const insideOf = (x, z) => MAP.buildings.findIndex(b => Math.abs(x - b.x) < b.w / 2 && Math.abs(z - b.z) < b.d / 2);

// push a circle out of every solid thing
export function collide(p) {
  for (const b of MAP.boxes) {
    const cx = Math.max(b.x0, Math.min(p.x, b.x1)), cz = Math.max(b.z0, Math.min(p.z, b.z1));
    const dx = p.x - cx, dz = p.z - cz, d = Math.hypot(dx, dz);
    if (d >= R) continue;
    if (d > 1e-6) { p.x = cx + dx / d * R; p.z = cz + dz / d * R; }
    else {
      const o = [p.x - b.x0, b.x1 - p.x, p.z - b.z0, b.z1 - p.z], i = o.indexOf(Math.min(...o));
      if (i === 0) p.x = b.x0 - R; else if (i === 1) p.x = b.x1 + R; else if (i === 2) p.z = b.z0 - R; else p.z = b.z1 + R;
    }
  }
  for (const c of MAP.circles) {
    const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz), m = R + c.r;
    if (d < m && d > 1e-6) { p.x = c.x + dx / d * m; p.z = c.z + dz / d * m; }
  }
  const d = Math.hypot(p.x, p.z);
  if (d > ISLAND) { p.x *= ISLAND / d; p.z *= ISLAND / d; }
}

const blocked = (x, z) =>
  MAP.boxes.some(b => x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1) ||
  MAP.circles.some(c => (x - c.x) ** 2 + (z - c.z) ** 2 < c.r * c.r);

export function lineClear(ax, az, bx, bz) {
  const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.5);
  for (let i = 1; i < n; i++) if (blocked(ax + (bx - ax) * i / n, az + (bz - az) * i / n)) return false;
  return true;
}

const BOT_NAMES = ['Aarav', 'Yuki', 'Mia', 'Chai', 'Priya', 'Kenji', 'Bluey', 'Ravi', 'Sakura', 'Jack', 'Meera', 'Ling', 'Shaz', 'Dhruv', 'Hana', 'Tex', 'Nia', 'Bao', 'Kiran', 'Momo'];
const clampNum = v => Number.isFinite(v) ? Math.max(-1, Math.min(1, v)) : 0;

export class Game {
  constructor(rand = Math.random) {
    this.rand = rand;
    this.players = [];
    this.bullets = [];
    this.pickups = [];
    this.drops = [];
    this.clouds = [];
    this.events = [];
    this.t = 0;
    this.nextId = 1;
    this.lootVersion = 1;
    this.over = false;
    this.winner = null;
    const a = rand() * 6.283;
    this.bus = { x0: -Math.cos(a) * 95, z0: -Math.sin(a) * 95, x1: Math.cos(a) * 95, z1: Math.sin(a) * 95, x: 0, z: 0, gone: false };
    this.moveBus();
    this.zone = { x: 0, z: 0, r: 130, mode: 'safe', left: STORM[0].safe, round: 0, dps: STORM[0].dps, next: null, from: null };
    this.pickNext();
    this.airTimes = [30, 65, 100];
    const guns = ['pistol', 'pistol', 'uzi', 'uzi', 'shotgun', 'shotgun', 'ak47', 'ak47', 'scar', 'sniper', 'fart', 'fart'];
    MAP.loot.forEach((l, i) => {
      this.addPickup(i % 6 === 3 ? 'med' : i % 6 === 5 ? 'shield' : guns[Math.floor(rand() * guns.length)], l.x, l.z);
    });
    MAP.supplies.forEach((l, i) => {
      const pos = { x: l.x, z: l.z };
      collide(pos);
      this.addPickup(i % 2 ? 'shield' : 'med', pos.x, pos.z);
    });
    this.fruitTimes = [18, 42, 68];
    this.airGuns = rand() < 0.5 ? ['rocket', 'minigun', 'rocket'] : ['minigun', 'rocket', 'minigun'];
    this.fruitOrder = Object.keys(FRUITS).sort(() => rand() - 0.5);
  }

  addPickup(type, x, z, extra) {
    this.pickups.push({ ...extra, id: this.nextId++, type, x, z });
    this.lootVersion++;
  }

  addPlayer(name, bot = false) {
    const p = {
      id: this.nextId++, name: String(name || '').slice(0, 12) || 'Player', bot,
      x: this.bus.x, z: this.bus.z, alt: 30, state: 'bus', hp: 100, shield: 0,
      guns: [null, null], slot: 0, meds: 0, kills: 0, place: 0,
      cd: 0, reload: 0, healing: 0, pick: null, aim: 0,
      zip: null, gcd: 0, fruit: null, pcd: 0, barrier: 0, burn: 0, burnBy: 0,
      input: { mx: 0, mz: 0, ax: 0, az: 0, fire: false, jump: false, heal: false, swap: false, power: false, hook: false, target: -1 },
      brain: bot ? this.newBrain() : null,
    };
    this.players.push(p);
    return p;
  }

  addBots() {
    const names = [...BOT_NAMES].sort(() => this.rand() - 0.5);
    let i = 0;
    while (this.players.length < MAX_PLAYERS) this.addPlayer(names[i++ % names.length], true);
  }

  makeBot(p) { p.bot = true; p.brain = this.newBrain(); }

  newBrain() {
    const l = MAP.loot[Math.floor(this.rand() * MAP.loot.length)];
    return { tx: l.x, tz: l.z, think: 0, stuck: 0, lx: 0, lz: 0, side: 1, detour: 0, da: 0, seen: 0 };
  }

  setInput(id, i) {
    const p = this.players.find(q => q.id === id);
    if (!p || p.bot || !i) return;
    const n = p.input;
    n.mx = clampNum(i.mx); n.mz = clampNum(i.mz); n.ax = clampNum(i.ax); n.az = clampNum(i.az);
    n.fire = !!i.fire;
    // one-shot buttons stay latched until the next step consumes them
    n.jump ||= !!i.jump; n.heal ||= !!i.heal; n.swap ||= !!i.swap; n.power ||= !!i.power; n.hook ||= !!i.hook;
    if (i.hook) n.target = Number.isInteger(i.target) ? i.target : -1;
  }

  alive() { return this.players.filter(p => p.state !== 'dead'); }

  moveBus() {
    const b = this.bus, k = Math.min(1, this.t / BUS_TIME);
    b.x = b.x0 + (b.x1 - b.x0) * k;
    b.z = b.z0 + (b.z1 - b.z0) * k;
    b.gone = k >= 1;
  }

  step(dt) {
    if (this.over) return;
    this.t += dt;
    this.moveBus();
    this.stepZone(dt);
    this.stepAirdrops(dt);
    for (const p of this.players) {
      if (p.state === 'dead') continue;
      if (p.bot) this.think(p, dt);
      if (p.state === 'bus') this.stepBus(p);
      else if (p.state === 'drop') this.stepDrop(p, dt);
      else this.stepAlive(p, dt);
      p.input.jump = p.input.heal = p.input.swap = p.input.power = p.input.hook = false;
    }
    this.stepBullets(dt);
    this.stepClouds(dt);
    const left = this.alive();
    if (this.players.length > 1 && left.length <= 1) {
      this.over = true;
      if (left[0]) { left[0].place = 1; this.winner = left[0].id; }
      this.events.push({ k: 'win', id: this.winner });
    }
  }

  pickNext() {
    const z = this.zone, r = STORM[z.round].r;
    // the next circle always fits inside the current one, and stays on the island
    const a = this.rand() * 6.283, d = this.rand() * Math.max(0, Math.min(z.r, ISLAND * 0.8) - r);
    let x = z.x + Math.cos(a) * d, y = z.z + Math.sin(a) * d;
    const off = Math.hypot(x, y), max = ISLAND * 0.7;
    if (off > max) { x *= max / off; y *= max / off; }
    z.next = { x, z: y, r };
  }

  stepZone(dt) {
    const z = this.zone;
    if (this.noStorm || z.mode === 'final') return;
    z.left -= dt;
    const round = STORM[z.round];
    if (z.mode === 'safe') {
      if (z.left > 0) return;
      z.mode = 'storm'; z.left = round.storm; z.from = { x: z.x, z: z.z, r: z.r };
      this.events.push({ k: 'storm' });
      return;
    }
    const k = Math.min(1, 1 - z.left / round.storm);
    for (const key of ['x', 'z', 'r']) z[key] = z.from[key] + (z.next[key] - z.from[key]) * k;
    if (z.left > 0) return;
    if (z.round === STORM.length - 1) { z.mode = 'final'; z.left = 0; return; }
    z.round++; z.mode = 'safe'; z.left = STORM[z.round].safe; z.dps = STORM[z.round].dps;
    this.pickNext();
  }

  stepAirdrops(dt) {
    const launch = item => {
      const z = this.zone;
      const a = this.rand() * 6.283, d = this.rand() * Math.min(z.r * 0.6, 55);
      const pos = { x: z.x + Math.cos(a) * d, z: z.z + Math.sin(a) * d };
      collide(pos);
      this.drops.push({ id: this.nextId++, x: pos.x, z: pos.z, alt: 40, item, gun: item === 'drop' ? this.airGuns[this.airTimes.length % 3] : undefined });
      this.events.push({ k: 'airdrop', fruit: item !== 'drop' });
    };
    if (this.airTimes.length && this.t >= this.airTimes[0]) { this.airTimes.shift(); launch('drop'); }
    if (this.fruitTimes.length && this.t >= this.fruitTimes[0]) { this.fruitTimes.shift(); launch(this.fruitOrder[this.fruitTimes.length]); }
    for (const d of this.drops) {
      d.alt -= dt * 6;
      if (d.alt <= 0) this.addPickup(d.item, d.x, d.z, d.gun && { gun: d.gun });
    }
    this.drops = this.drops.filter(d => d.alt > 0);
  }

  stepBus(p) {
    p.x = this.bus.x; p.z = this.bus.z; p.alt = 30;
    const over = Math.hypot(p.x, p.z) < ISLAND - 8;
    const late = this.t > BUS_TIME / 2 && !over;
    if ((p.input.jump && over) || late || this.bus.gone) p.state = 'drop';
  }

  stepDrop(p, dt) {
    const chute = p.alt < 18;
    const speed = chute ? 11 : 17;
    let { mx, mz } = p.input;
    const l = Math.hypot(mx, mz);
    if (l > 1) { mx /= l; mz /= l; }
    p.x += mx * speed * dt; p.z += mz * speed * dt;
    const d = Math.hypot(p.x, p.z);
    if (d > ISLAND) { p.x *= ISLAND / d; p.z *= ISLAND / d; }
    if (l > 0.1) p.aim = Math.atan2(mz, mx);
    p.alt -= (chute ? 4.5 : 12) * dt;
    if (p.alt <= 0) { p.alt = 0; p.state = 'alive'; collide(p); }
  }

  stepAlive(p, dt) {
    const inp = p.input;
    let { mx, mz } = inp;
    const l = Math.hypot(mx, mz);
    if (l > 1) { mx /= l; mz /= l; }
    const held = p.guns[p.slot];
    const speed = (p.healing > 0 ? 4.5 : 9) * (p.slow > 0 ? 0.55 : 1) * (held && WEAPONS[held.type].heavy && inp.fire ? 0.6 : 1);
    p.gcd = Math.max(0, p.gcd - dt);
    p.slow = Math.max(0, (p.slow || 0) - dt);
    if (inp.hook && !p.zip && p.gcd <= 0) this.hook(p, mx, mz);
    if (p.zip) {
      // airborne: fly over walls, settle collisions on landing
      const h = p.zip;
      h.t += dt;
      const k = Math.min(1, h.t / h.dur);
      p.x = h.x0 + (h.x1 - h.x0) * k; p.z = h.z0 + (h.z1 - h.z0) * k;
      p.alt = Math.sin(k * Math.PI) * h.h;
      if (k >= 1) { p.zip = null; p.alt = 0; collide(p); }
    } else {
      p.x += mx * speed * dt; p.z += mz * speed * dt;
      collide(p);
    }
    if (inp.ax || inp.az) p.aim = Math.atan2(inp.az, inp.ax);
    else if (l > 0.1) p.aim = Math.atan2(mz, mx);

    if (inp.swap && p.guns[1 - p.slot]) { p.slot = 1 - p.slot; p.reload = 0; p.cd = 0.25; }
    const g = p.guns[p.slot], w = g && WEAPONS[g.type];
    p.cd = Math.max(0, p.cd - dt);
    if (p.reload > 0) {
      p.reload -= dt;
      if (p.reload <= 0 && g) {
        const load = g.reserve === undefined ? w.mag : Math.min(w.mag, g.reserve);
        if (g.reserve !== undefined) g.reserve -= load;
        g.ammo = load;
      }
    }
    if (inp.heal && p.meds > 0 && p.hp < 100 && p.healing <= 0) p.healing = 1.5;
    if (p.healing > 0) {
      p.healing -= dt;
      if (p.healing <= 0) { p.meds--; p.hp = Math.min(100, p.hp + 50); }
    }
    p.pcd = Math.max(0, p.pcd - dt);
    p.barrier = Math.max(0, p.barrier - dt);
    if (inp.power && p.fruit && p.pcd <= 0) this.usePower(p);
    if (p.burn > 0) {
      p.burn -= dt;
      this.damage(p, 6 * dt, this.players.find(q => q.id === p.burnBy), true);
      if (p.state === 'dead') return;
    }
    if (g && inp.fire && p.cd <= 0 && p.reload <= 0 && p.healing <= 0) this.shoot(p, g, w);
    if (g && g.ammo <= 0 && p.reload <= 0) {
      if (g.reserve === 0) { p.guns[p.slot] = null; if (p.guns[1 - p.slot]) p.slot = 1 - p.slot; }
      else p.reload = w.reload;
    }

    if (p.zip) p.pick = null;
    else this.stepPickup(p, dt);

    const z = this.zone;
    if (Math.hypot(p.x - z.x, p.z - z.z) > z.r) this.damage(p, z.dps * dt, null);
  }

  // would collecting this do anything for this player?
  wants(p, it) {
    if (it.type === 'drop') return true;
    if (it.type === 'med') return p.meds < MAX_MEDS;
    if (it.type === 'shield') return p.shield < MAX_SHIELD;
    if (FRUITS[it.type]) return !p.fruit;
    const tier = WEAPONS[it.type].tier;
    if (p.guns.some(g => g && g.type === it.type)) return false;
    if (p.guns.some(g => !g)) return true;
    return tier > Math.min(...p.guns.map(g => WEAPONS[g.type].tier));
  }

  stepPickup(p, dt) {
    let best = null, bd = PICK_RANGE;
    for (const it of this.pickups) {
      const d = Math.hypot(it.x - p.x, it.z - p.z);
      if (d < bd && this.wants(p, it)) { best = it; bd = d; }
    }
    if (p.pick) {
      // keep loading the same item while it stays in range
      const cur = this.pickups.find(i => i.id === p.pick.id);
      if (cur && Math.hypot(cur.x - p.x, cur.z - p.z) < PICK_RANGE && this.wants(p, cur)) best = cur;
    }
    if (!best) { p.pick = null; return; }
    if (!p.pick || p.pick.id !== best.id) p.pick = { id: best.id, t: 0 };
    p.pick.t += dt;
    if (p.pick.t >= PICK_TIME - 1e-6) { this.collect(p, best); p.pick = null; }
  }

  giveGun(p, type, from) {
    const w = WEAPONS[type];
    const gun = { type, ammo: from?.ammo ?? w.mag };
    if (w.reserve !== undefined) gun.reserve = from?.reserve ?? w.reserve;
    let i = p.guns.findIndex(g => g && g.type === type);
    if (i < 0) i = p.guns.findIndex(g => !g);
    if (i < 0) {
      i = WEAPONS[p.guns[0].type].tier < WEAPONS[p.guns[1].type].tier ? 0 : 1;
      this.addPickup(p.guns[i].type, p.x, p.z, { ammo: p.guns[i].ammo, reserve: p.guns[i].reserve });
    }
    p.guns[i] = gun;
    const cur = p.guns[p.slot];
    if (!cur || WEAPONS[type].tier >= WEAPONS[cur.type].tier) { p.slot = i; p.reload = 0; }
  }

  collect(p, it) {
    this.pickups = this.pickups.filter(i => i !== it);
    this.lootVersion++;
    if (it.type === 'med') p.meds++;
    else if (it.type === 'shield') p.shield = Math.min(MAX_SHIELD, p.shield + 50);
    else if (FRUITS[it.type]) { p.fruit = it.type; p.pcd = 0; }
    else if (it.type === 'drop') { this.giveGun(p, it.gun || 'minigun'); p.meds = MAX_MEDS; p.hp = 100; p.shield = MAX_SHIELD; }
    else this.giveGun(p, it.type, it);
    this.events.push({ k: 'pick', id: p.id, type: it.type });
  }

  shoot(p, g, w) {
    g.ammo--;
    p.cd = w.rate;
    const scale = p.bot ? 0.65 : 1;
    for (let i = 0; i < (w.pellets || 1); i++) {
      const a = p.aim + (this.rand() - 0.5) * w.spread * 2;
      const b = { x: p.x, z: p.z, vx: Math.cos(a) * w.speed, vz: Math.sin(a) * w.speed, left: w.range, dmg: w.dmg * scale, owner: p.id, id: this.nextId++ };
      if (w.blast) { b.kind = 'rocket'; b.blast = { r: w.blast.r, dmg: w.blast.dmg * scale }; }
      if (w.cloud) b.kind = 'fart';
      if (g.type === 'sniper') b.kind = 'sniper';
      this.bullets.push(b);
    }
    this.events.push({ k: 'shot', w: g.type, x: p.x, z: p.z, id: p.id });
  }

  // a bullet has reached something or run out of range
  impact(b, hit) {
    if (b.blast || b.fire) return this.explode(b);
    if (b.kind === 'fart') {
      this.clouds.push({ id: this.nextId++, x: b.x, z: b.z, r: 4.5, left: 4.5, owner: b.owner });
      this.events.push({ k: 'cloud', x: b.x, z: b.z });
    } else if (hit) this.damage(hit, b.dmg, this.players.find(p => p.id === b.owner));
  }

  stepClouds(dt) {
    this.clouds = this.clouds.filter(c => {
      c.left -= dt;
      const owner = this.players.find(p => p.id === c.owner);
      for (const p of this.players) {
        if (p.state !== 'alive' || p.id === c.owner || p.barrier > 0 || p.zip || Math.hypot(p.x - c.x, p.z - c.z) > c.r) continue;
        p.slow = 0.3;
        this.damage(p, 10 * dt, owner, true);
      }
      return c.left > 0;
    });
  }

  // cable goes to the first solid thing or building along the direction
  castHook(x, z, a) {
    const dx = Math.cos(a), dz = Math.sin(a), own = insideOf(x, z);
    for (let d = 2; d <= HOOK_RANGE; d += 0.4) {
      const px = x + dx * d, pz = z + dz * d, b = insideOf(px, pz);
      if (Math.hypot(px, pz) > ISLAND) return null;
      if ((b >= 0 && b !== own) || blocked(px, pz)) return d > 5 ? { x: px, z: pz, d, building: b >= 0 } : null;
    }
    return null;
  }

  // where you would land beside a target, coming from your side of it
  landing(p, t) {
    const cx = Math.max(t.x - t.hw, Math.min(p.x, t.x + t.hw)), cz = Math.max(t.z - t.hd, Math.min(p.z, t.z + t.hd));
    const dx = p.x - cx, dz = p.z - cz, d = Math.hypot(dx, dz);
    if (d < 3 || d > HOOK_RANGE) return null;
    return { x: cx + dx / d * (R + 0.3), z: cz + dz / d * (R + 0.3), ax: cx, az: cz, d };
  }

  hook(p, mx, mz) {
    const inp = p.input;
    let land = TARGETS[inp.target] && this.landing(p, TARGETS[inp.target]);
    if (!land) {
      // no target picked: grab whatever is ahead
      const a = inp.ax || inp.az ? Math.atan2(inp.az, inp.ax) : mx || mz ? Math.atan2(mz, mx) : p.aim;
      let found = null;
      for (const off of [0, 0.1, -0.1, 0.22, -0.22, 0.35, -0.35]) {
        const t = this.castHook(p.x, p.z, a + off);
        if (t?.building) { found = t; break; }
        found ||= t;
      }
      if (!found) return;
      const k = (found.d - 1.4) / found.d;
      land = { x: p.x + (found.x - p.x) * k, z: p.z + (found.z - p.z) * k, ax: found.x, az: found.z, d: found.d };
    }
    p.zip = { x0: p.x, z0: p.z, x1: land.x, z1: land.z, ax: land.ax, az: land.az, t: 0, dur: Math.max(0.18, land.d / 36), h: Math.min(8, land.d * 0.25) };
    p.gcd = HOOK_CD;
    p.healing = 0;
    this.events.push({ k: 'hook', x: p.x, z: p.z });
  }

  usePower(p) {
    // with no aim input (thumb on the POWER button) face the nearest visible enemy
    if (!p.input.ax && !p.input.az) {
      let best = 28;
      for (const q of this.players) {
        const d = Math.hypot(q.x - p.x, q.z - p.z);
        if (q !== p && q.state === 'alive' && d < best && lineClear(p.x, p.z, q.x, q.z)) { best = d; p.aim = Math.atan2(q.z - p.z, q.x - p.x); }
      }
    }
    p.pcd = FRUITS[p.fruit].cd;
    const dx = Math.cos(p.aim), dz = Math.sin(p.aim);
    if (p.fruit === 'fruit_barrier') { p.barrier = 4; p.burn = 0; this.events.push({ k: 'barrier', id: p.id }); }
    else if (p.fruit === 'fruit_fire') {
      this.bullets.push({ x: p.x, z: p.z, vx: dx * 34, vz: dz * 34, left: 30, dmg: 0, fire: true, owner: p.id, id: this.nextId++ });
      this.events.push({ k: 'fire', x: p.x, z: p.z });
    } else {
      let reach = 0;
      while (reach < 13 && !blocked(p.x + dx * (reach + 0.5), p.z + dz * (reach + 0.5))) reach += 0.5;
      // first enemy along the arm
      let victim = null;
      for (const q of this.players) {
        if (q === p || q.state !== 'alive') continue;
        const along = (q.x - p.x) * dx + (q.z - p.z) * dz, side = Math.abs((q.x - p.x) * dz - (q.z - p.z) * dx);
        if (along > 0 && along < reach && side < 1.8) { victim = q; reach = along; }
      }
      this.events.push({ k: 'punch', id: p.id, x: p.x, z: p.z, a: p.aim, len: reach });
      if (victim && victim.barrier <= 0) {
        this.damage(victim, 35, p);
        victim.zip = null; victim.alt = 0;
        for (let i = 0; i < 12 && victim.state === 'alive'; i++) { victim.x += dx * 0.5; victim.z += dz * 0.5; collide(victim); }
      }
    }
  }

  explode(b) {
    const blast = b.blast || { r: 5, dmg: 35 };
    this.events.push({ k: 'boom', x: b.x, z: b.z, r: blast.r });
    const owner = this.players.find(p => p.id === b.owner);
    for (const p of this.players) {
      if (p.state !== 'alive' || p.id === b.owner || p.barrier > 0 || Math.hypot(p.x - b.x, p.z - b.z) > blast.r) continue;
      if (b.fire) { p.burn = 3; p.burnBy = b.owner; }
      this.damage(p, blast.dmg, owner);
    }
  }

  stepBullets(dt) {
    this.bullets = this.bullets.filter(b => {
      const dist = Math.hypot(b.vx, b.vz) * dt;
      const n = Math.ceil(dist / 0.4);
      for (let i = 0; i < n; i++) {
        b.x += b.vx * dt / n; b.z += b.vz * dt / n; b.left -= dist / n;
        if (b.left <= 0 || blocked(b.x, b.z)) {
          this.impact(b);
          return false;
        }
        const hit = this.players.find(p => p.state === 'alive' && p.id !== b.owner && (p.x - b.x) ** 2 + (p.z - b.z) ** 2 < 1);
        if (hit) {
          this.impact(b, hit);
          return false;
        }
      }
      return true;
    });
  }

  damage(p, amount, by, quiet) {
    if (p.state === 'dead' || (by && p.barrier > 0)) return;
    if (!by && this.players.length > 1 && this.alive().length === 1) return;   // the last one standing wins
    if (by) {
      const absorbed = Math.min(p.shield, amount);
      p.shield -= absorbed; amount -= absorbed;
      if (!quiet) this.events.push({ k: 'hit', id: p.id, by: by.id });
      if (p.brain) p.brain.seen = 1;
    }
    p.hp -= amount;
    if (p.hp > 0) return;
    p.hp = 0;
    p.place = this.alive().length;
    p.state = 'dead';
    p.pick = null;
    if (by) by.kills++;
    this.events.push({ k: 'kill', id: p.id, by: by ? by.id : 0, name: p.name, byName: by ? by.name : 'The storm' });
    for (const g of p.guns) if (g) this.addPickup(g.type, p.x + (this.rand() - 0.5) * 2, p.z + (this.rand() - 0.5) * 2, { ammo: g.ammo, reserve: g.reserve });
    if (p.meds) this.addPickup('med', p.x, p.z + 1.2);
    if (p.fruit) this.addPickup(p.fruit, p.x + 1.4, p.z);
  }

  // ---------- bots ----------
  think(p, dt) {
    const b = p.brain, inp = p.input;
    inp.fire = false; inp.ax = inp.az = 0;
    const toward = (x, z) => {
      const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz) || 1;
      inp.mx = dx / d; inp.mz = dz / d;
      return d;
    };
    if (p.state === 'bus') {
      const bus = this.bus, ux = (bus.x1 - bus.x0) / 190, uz = (bus.z1 - bus.z0) / 190;
      if ((b.tx - p.x) * ux + (b.tz - p.z) * uz < 12) inp.jump = true;
      return;
    }
    if (p.state === 'drop') { if (toward(b.tx, b.tz) < 1) inp.mx = inp.mz = 0; return; }

    const g = p.guns[p.slot], w = g && WEAPONS[g.type];
    if (p.hp < 60 && p.meds) inp.heal = true;

    let foe = null, fd = w ? Math.min(w.range, 30) : 0;
    for (const q of this.players) {
      if (q === p || q.state !== 'alive') continue;
      const d = Math.hypot(q.x - p.x, q.z - p.z);
      if (d < fd && lineClear(p.x, p.z, q.x, q.z)) { foe = q; fd = d; }
    }
    b.think -= dt;
    if (b.think <= 0) { b.think = 0.6 + this.rand(); b.side = this.rand() < 0.5 ? -1 : 1; }

    const z = this.zone;
    // head for the next circle once it is about to close
    const safe = z.next && (z.mode !== 'safe' || z.left < 10) ? z.next : z;
    const outside = Math.hypot(p.x - safe.x, p.z - safe.z) > safe.r * 0.85;

    if (foe && p.fruit && b.seen > 0.8 && p.pcd <= 0) {
      inp.power = p.fruit === 'fruit_barrier' ? p.hp < 70 : p.fruit === 'fruit_stretch' ? fd < 12 : fd < 26;
    }
    if (!foe && !w && p.fruit && p.fruit !== 'fruit_barrier') {
      // unarmed bots can still fight with a power
      for (const q of this.players) {
        const d = Math.hypot(q.x - p.x, q.z - p.z);
        if (q !== p && q.state === 'alive' && d < 11 && lineClear(p.x, p.z, q.x, q.z)) { inp.ax = (q.x - p.x) / d; inp.az = (q.z - p.z) / d; inp.power = true; }
      }
    }
    if (foe) {
      b.seen += dt;
      const dx = (foe.x - p.x) / fd, dz = (foe.z - p.z) / fd;
      const push = fd > w.range * 0.6 ? 0.8 : fd < 8 ? -0.6 : 0;
      inp.mx = dx * push - dz * b.side * 0.55; inp.mz = dz * push + dx * b.side * 0.55;
      // wobble and reaction delay keep bots beatable
      const a = Math.atan2(dz, dx) + Math.sin(this.t * 3 + p.id) * 0.24;
      inp.ax = Math.cos(a); inp.az = Math.sin(a);
      inp.fire = b.seen > 1 && !(w.tier === 1 && this.rand() < 0.5);
      if (outside) { inp.mx += (safe.x - p.x) / 30; inp.mz += (safe.z - p.z) / 30; }
      return;
    }
    b.seen = 0;

    let goal = null;
    if (outside) goal = { x: safe.x, z: safe.z };
    else {
      let gd = g ? 30 : 999;
      for (const it of this.pickups) {
        const d = Math.hypot(it.x - p.x, it.z - p.z);
        if (d < gd && this.wants(p, it) && Math.hypot(it.x - z.x, it.z - z.z) < z.r) { goal = it; gd = d; }
      }
    }
    if (!goal) {
      // hunt: drift toward the nearest survivor
      if (Math.hypot(b.tx - p.x, b.tz - p.z) < 3 || b.think > 1.55) {
        const others = this.players.filter(q => q !== p && q.state === 'alive');
        const q = others[Math.floor(this.rand() * others.length)];
        if (q) { b.tx = q.x; b.tz = q.z; }
      }
      goal = { x: b.tx, z: b.tz };
    }

    // go through a doorway when the goal and the bot are on different sides of walls
    let aimX = goal.x, aimZ = goal.z;
    const mine = insideOf(p.x, p.z), theirs = insideOf(goal.x, goal.z);
    if (mine !== theirs) {
      const h = MAP.buildings[mine >= 0 ? mine : theirs];
      const ref = mine >= 0 ? goal : p;
      const doors = h.door.split('').map(s => {
        const nx = s === 'e' ? 1 : s === 'w' ? -1 : 0, nz = s === 's' ? 1 : s === 'n' ? -1 : 0;
        const x = h.x + nx * h.w / 2, z2 = h.z + nz * h.d / 2;
        return { x, z: z2, nx, nz };
      }).sort((a, c) => Math.hypot(a.x - ref.x, a.z - ref.z) - Math.hypot(c.x - ref.x, c.z - ref.z));
      const d = doors[0];
      const dir = mine >= 0 ? 1 : -1;
      const lined = Math.abs((p.x - d.x) * d.nz - (p.z - d.z) * d.nx) < 0.9;
      const off = lined ? 2 * dir : -2.2 * dir;
      aimX = d.x + d.nx * off; aimZ = d.z + d.nz * off;
    }
    const dist = toward(aimX, aimZ);
    if (dist > 20 && p.gcd <= 0 && !p.zip && this.rand() < dt) inp.hook = true;
    if (dist < 0.4) inp.mx = inp.mz = 0;

    b.stuck += dt;
    if (b.stuck > 0.8) {
      const standing = p.pick !== null;
      if (!standing && Math.hypot(p.x - b.lx, p.z - b.lz) < 1.5) { b.detour = 0.9; b.da = this.rand() * 6.283; }
      b.lx = p.x; b.lz = p.z; b.stuck = 0;
    }
    if (p.pick) { const it = this.pickups.find(i => i.id === p.pick.id); if (it && toward(it.x, it.z) < 1) inp.mx = inp.mz = 0; }
    else if (b.detour > 0) { b.detour -= dt; inp.mx = Math.cos(b.da); inp.mz = Math.sin(b.da); }
  }

  // state sent to clients
  snapshot() {
    const r = v => Math.round(v * 100) / 100;
    return {
      t: r(this.t), over: this.over, winner: this.winner,
      bus: { x: r(this.bus.x), z: r(this.bus.z), x1: this.bus.x1, z1: this.bus.z1, gone: this.bus.gone },
      zone: { x: r(this.zone.x), z: r(this.zone.z), r: r(this.zone.r), mode: this.zone.mode, left: r(this.zone.left), round: this.zone.round, next: this.zone.next && { x: r(this.zone.next.x), z: r(this.zone.next.z), r: this.zone.next.r } },
      players: this.players.map(p => ({
        id: p.id, name: p.name, x: r(p.x), z: r(p.z), alt: r(p.alt), state: p.state, hp: Math.ceil(p.hp), shield: Math.ceil(p.shield),
        aim: r(p.aim), slot: p.slot, guns: p.guns.map(g => g && { type: g.type, ammo: g.ammo, reserve: g.reserve }),
        meds: p.meds, kills: p.kills, place: p.place, reload: r(p.reload), healing: r(p.healing),
        pick: p.pick && { id: p.pick.id, t: r(p.pick.t) },
        zip: p.zip && { x: r(p.zip.ax), z: r(p.zip.az) }, gcd: r(p.gcd), fruit: p.fruit, pcd: r(p.pcd), barrier: r(p.barrier), burn: p.burn > 0,
      })),
      bullets: this.bullets.map(b => ({ id: b.id, x: r(b.x), z: r(b.z), vx: r(b.vx), vz: r(b.vz), fire: b.fire, kind: b.kind })),
      clouds: this.clouds.map(c => ({ id: c.id, x: r(c.x), z: r(c.z), r: c.r, left: r(c.left) })),
      drops: this.drops.map(d => ({ id: d.id, x: r(d.x), z: r(d.z), alt: r(d.alt), item: d.item, gun: d.gun })),
    };
  }
}

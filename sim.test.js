import { Game, MAP, TARGETS, PICK_TIME, collide } from '../shared/sim.js';
import assert from 'node:assert';

let s = 1; const rand = () => (s = (s * 48271) % 2147483647) / 2147483647;
// pickup needs a full 2 seconds in range
{
  const g = new Game(rand); const p = g.addPlayer('t');
  g.pickups = []; g.addPickup('ak47', 0, 0);
  p.state = 'alive'; p.x = p.z = 0; g.noStorm = true; g.zone.r = 999;
  for (let i = 0; i < Math.floor(PICK_TIME * 30) - 2; i++) g.step(1 / 30);
  assert.equal(p.guns[0], null);
  for (let i = 0; i < 3; i++) g.step(1 / 30);
  assert.equal(p.guns[0].type, 'ak47');
}
// fruit powers and supplies
{
  const g = new Game(rand); const a = g.addPlayer('a'), b = g.addPlayer('b'); g.noStorm = true; g.zone.r = 999; g.pickups = [];
  const reset = () => { for (const p of [a, b]) Object.assign(p, { state: 'alive', hp: 100, shield: 0, pcd: 0, barrier: 0, burn: 0, x: 0, z: 0 }); b.x = 8; g.bullets = []; };
  const use = (fruit) => { a.fruit = fruit; g.setInput(a.id, { ax: 1, az: 0, power: true }); };
  reset(); use('fruit_stretch'); g.step(1/30); assert.ok(b.hp === 65 && b.x > 12, 'punch');
  reset(); use('fruit_fire'); for (let i = 0; i < 30; i++) g.step(1/30); assert.ok(b.hp < 65 && b.burn > 0, 'fire');
  reset(); b.barrier = 4; use('fruit_stretch'); g.step(1/30); assert.equal(b.hp, 100, 'barrier');
  reset(); a.x = a.z = 0; b.x = 50; g.addPickup('shield', 0, 0); for (let i = 0; i < 62; i++) g.step(1/30); assert.equal(a.shield, 50);
}
// storm has safe and closing phases and always ends the match; hook pulls toward a building
{
  const g = new Game(rand); g.addPlayer('a'); g.addPlayer('b');
  for (const p of g.players) Object.assign(p, { state: 'alive', alt: 0, x: 0, z: 0 });
  const modes = new Set(); let t = 0;
  while (!g.over && t < 30 * 300) { for (const p of g.players) p.hp = g.zone.mode === 'final' ? p.hp : 100; g.step(1 / 30); modes.add(g.zone.mode); t++; }
  assert.ok(g.over && g.winner && ['safe', 'storm', 'final'].every(m => modes.has(m)), 'storm');
}
{
  const g = new Game(rand); const a = g.addPlayer('a'); g.noStorm = true; g.zone.r = 999;
  Object.assign(a, { state: 'alive', alt: 0, x: -34, z: -10 });   // open ground east of nothing, shop to the east
  g.setInput(a.id, { ax: 1, az: 0, hook: true }); g.step(1 / 30);
  assert.ok(a.zip && a.gcd > 0, 'hook attaches');
  for (let i = 0; i < 40; i++) g.step(1 / 30);
  assert.ok(!a.zip && a.x > -26 && a.alt === 0, 'hook lands closer ' + a.x);
}
// new guns and picking a hook target
{
  const g = new Game(rand); const a = g.addPlayer('a'), b = g.addPlayer('b'); g.noStorm = true; g.zone.r = 999; g.pickups = [];
  const reset = (gap) => { for (const p of [a, b]) Object.assign(p, { state: 'alive', alt: 0, hp: 100, shield: 0, x: 0, z: 0, cd: 0, reload: 0, slow: 0 }); b.x = gap; g.bullets = []; g.clouds = []; };
  const fire = (type, gap, secs) => { reset(gap); a.guns = [null, null]; a.slot = 0; g.giveGun(a, type); g.setInput(a.id, { ax: 1, az: 0, fire: true }); g.step(1 / 30); a.input.fire = false; for (let i = 0; i < secs * 30; i++) g.step(1 / 30); return 100 - b.hp; };
  assert.ok(fire('shotgun', 4, 0.5) > 45, 'shotgun hits hard up close');
  assert.equal(fire('shotgun', 20, 1), 0, 'shotgun falls short');
  assert.ok(fire('rocket', 10, 1) >= 75, 'rocket');
  assert.ok(fire('fart', 6, 3) > 15, 'fart cloud');
  reset(30); g.giveGun(a, 'rocket'); Object.assign(a.guns[a.slot], { ammo: 0, reserve: 0 }); const slot = a.slot; g.step(1 / 30); assert.equal(a.guns[slot], null, 'empty airdrop gun is dropped');
  const t = TARGETS.findIndex(t => t.h === 30);
  reset(50); a.x = -45; a.z = -15; a.gcd = 0; g.setInput(a.id, { hook: true, target: t }); for (let i = 0; i < 60; i++) g.step(1 / 30);
  assert.ok(Math.abs(a.z + 45) < 9, 'hook to chosen target ' + a.z);
}
let total = 0;
for (let m = 0; m < 20; m++) {
  s = 100 + m;
  const g = new Game(rand); g.addBots();
  let unarmedAt40;
  for (let i = 0; i < 30 * 400 && !g.over; i++) {
    g.step(1 / 30); g.events.length = 0;
    if (i === 30 * 40) unarmedAt40 = g.alive().filter(p => !p.guns[0]).length + '/' + g.alive().length;
  }
  assert.ok(g.over, 'match ' + m + ' did not finish');
  const storm = g.players.filter(p => p.state === 'dead').length - g.players.reduce((a, p) => a + p.kills, 0);
  total += g.t;
  console.log('match', m, 'length', g.t.toFixed(0) + 's', 'unarmed@40s', unarmedAt40, 'stormDeaths', storm);
}
console.log('all passed; average', (total / 20).toFixed(0), 's');

import http from 'node:http';
import fs from 'node:fs';
import { WebSocketServer } from 'ws';
import { Game, MAX_PLAYERS } from './shared/sim.js';
import { buildPage } from './build.js';

const PORT = process.env.PORT || 3000;
const LOBBY_SECONDS = Number(process.env.LOBBY_SECONDS ?? 15);
const page = (await buildPage(false)).replace('</title>', '</title>\n<link rel="manifest" href="/manifest.json">');
const manifest = JSON.stringify({ name: 'Postcard Royale', short_name: 'Royale', start_url: '/', display: 'fullscreen', orientation: 'landscape', background_color: '#070b1f', theme_color: '#070b1f' });
const rooms = new Map();   // room code -> room that is still in its lobby
const live = new Set();

const server = http.createServer((req, res) => {
  const path = req.url.split('?')[0];
  if (path === '/' || path === '/index.html') res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(page);
  else if (path === '/manifest.json') res.writeHead(200, { 'content-type': 'application/manifest+json' }).end(manifest);
  else res.writeHead(404).end();
});
const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 1024 });
const send = (ws, data) => { if (ws.readyState === 1 && ws.bufferedAmount < 1e6) ws.send(data); };

wss.on('connection', ws => {
  let room = null, player = null;
  ws.on('error', () => {});
  ws.on('message', raw => {
    let m;
    try { m = JSON.parse(raw); } catch { return; }
    if (m?.t === 'join' && !room) {
      const code = String(m.room || '').slice(0, 12);
      room = rooms.get(code);
      if (!room) {
        room = { code, game: new Game(), clients: new Map(), wait: LOBBY_SECONDS, started: false, ticks: 0, sentLoot: 0 };
        rooms.set(code, room);
        live.add(room);
      }
      player = room.game.addPlayer(m.name);
      room.clients.set(ws, player);
      send(ws, JSON.stringify({ t: 'joined', id: player.id }));
      if (room.game.players.length >= MAX_PLAYERS) room.wait = 0;
    } else if (m?.t === 'input' && room?.started) {
      room.game.setInput(player.id, m.i);
    }
  });
  ws.on('close', () => {
    if (!room) return;
    room.clients.delete(ws);
    if (room.started) room.game.makeBot(player);
    else room.game.players = room.game.players.filter(p => p !== player);
  });
});

const DT = 1 / 30;
function tick(room) {
  const { game, clients } = room;
  room.ticks++;
  if (!clients.size) return drop(room);
  if (!room.started) {
    room.wait -= DT;
    if (room.wait <= 0) {
      room.started = true;
      rooms.delete(room.code);
      game.addBots();
    } else if (room.ticks % 10 === 0) {
      const msg = JSON.stringify({ t: 'lobby', room: room.code, count: game.players.length, in: Math.ceil(room.wait) });
      for (const ws of clients.keys()) send(ws, msg);
    }
    return;
  }
  game.step(DT);
  if (room.ticks % 2 && !game.over) return;
  const s = game.snapshot();
  // loot only travels when it changes
  if (game.lootVersion !== room.sentLoot) { s.pickups = game.pickups; room.sentLoot = game.lootVersion; }
  const msg = JSON.stringify({ t: 'snap', s, e: game.events.splice(0) });
  for (const ws of clients.keys()) send(ws, msg);
  if (game.over) drop(room);
}
function drop(room) {
  live.delete(room);
  if (rooms.get(room.code) === room) rooms.delete(room.code);
}

// fixed-step loop that catches up if the timer drifts
let prev = performance.now(), acc = 0;
setInterval(() => {
  const now = performance.now();
  acc = Math.min(0.25, acc + (now - prev) / 1000);
  prev = now;
  for (; acc >= DT; acc -= DT) for (const room of live) tick(room);
}, 10);

server.listen(PORT, () => console.log(`Postcard Royale running at http://localhost:${PORT}`));

// LP3D server — one shared forest, with live player positions over WebSocket.
import { WebSocketServer } from 'ws';
import crypto from 'node:crypto';

const PORT = Number(process.env.PORT || 25566);
const players = new Map(); // id -> { ws, name, id, pos }

function cleanName(value) {
  return String(value || '').replace(/[\r\n\t]/g, ' ').trim().slice(0, 20) || 'Walker';
}
function cleanPos(msg) {
  const n = (v) => (typeof v === 'number' && isFinite(v)) ? v : 0;
  const pos = { x: n(msg.x), y: n(msg.y), z: n(msg.z), yaw: n(msg.yaw) };
  if (Math.abs(pos.x) > 1000 || Math.abs(pos.y) > 1000 || Math.abs(pos.z) > 1000) return null;
  return pos;
}
function publicPlayer(p) {
  return { id: p.id, name: p.name, x: p.pos.x, y: p.pos.y, z: p.pos.z, yaw: p.pos.yaw };
}
function broadcast(msg, exceptWs) {
  const data = JSON.stringify(msg);
  for (const p of players.values())
    if (p.ws !== exceptWs && p.ws.readyState === 1) p.ws.send(data);
}

const wss = new WebSocketServer({ port: PORT });
console.log(`lp3d server listening on :${PORT}`);

wss.on('connection', (ws) => {
  ws.isAlive = true;
  ws.on('pong', () => { ws.isAlive = true; });

  let joined = false, playerId = null;
  const send = (obj) => { if (ws.readyState === 1) ws.send(JSON.stringify(obj)); };

  ws.on('message', (raw) => {
    let msg;
    try { msg = JSON.parse(raw.toString()); } catch { return; }
    if (!msg || typeof msg !== 'object') return;

    if (msg.t === 'join' && !joined) {
      joined = true;
      const id = crypto.randomBytes(4).toString('hex');
      const name = cleanName(msg.name);
      const pos = cleanPos(msg) || { x: 0, y: 0, z: 0, yaw: 0 };
      const p = { ws, name, id, pos };
      players.set(id, p);
      playerId = id;
      send({ t: 'init', id, players: [...players.values()].map(publicPlayer) });
      broadcast({ t: 'join', ...publicPlayer(p) }, ws);
      console.log(`[forest] ${name} joined (${players.size} online)`);
      return;
    }
    if (!joined) return;

    if (msg.t === 'pos') {
      const pos = cleanPos(msg);
      if (!pos) return;
      players.get(playerId).pos = pos;
      broadcast({ t: 'pos', id: playerId, ...pos }, ws);
    }
  });

  ws.on('close', () => {
    if (!joined) return;
    players.delete(playerId);
    broadcast({ t: 'leave', id: playerId });
    console.log(`[forest] player left (${players.size} online)`);
  });
  ws.on('error', () => {});
});

setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.isAlive) { ws.terminate(); continue; }
    ws.isAlive = false;
    ws.ping();
  }
}, 30000);

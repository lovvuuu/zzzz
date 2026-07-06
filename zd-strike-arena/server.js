'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = process.env.PORT || 3000;
const PUBLIC_DIR = path.join(__dirname, 'public');

const MAP = [
  '111111111111111111111111',
  '100000000010000000000001',
  '101111011010111101111101',
  '100001010000100001000001',
  '111101010111101101011111',
  '100000010100000001000001',
  '101111110101111101111101',
  '100000000100000100000001',
  '101101111111010111101101',
  '100100000000010000001001',
  '100111101111111101111001',
  '100000100000000100000001',
  '101110101111110101011101',
  '100010100000000101000001',
  '101010111101111101011101',
  '100000000001000000000001',
  '111111111111111111111111'
];

const SPAWNS = [
  {x: 2.5, y: 2.5, yaw: 0.2},
  {x: 21.5, y: 2.5, yaw: Math.PI},
  {x: 2.5, y: 14.5, yaw: -0.2},
  {x: 21.5, y: 14.5, yaw: Math.PI},
  {x: 12.5, y: 7.5, yaw: 1.57},
  {x: 12.5, y: 14.5, yaw: -1.57}
];

const COLORS = ['#d8b56d', '#8ef2ff', '#ff7a90', '#a7ff83', '#c19cff', '#ffce7a', '#7ca9ff', '#ffffff'];
const rooms = new Map();
const sockets = new Map();
let nextId = 1;

function mimeType(file) {
  const ext = path.extname(file).toLowerCase();
  return {
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.png': 'image/png',
    '.svg': 'image/svg+xml; charset=utf-8',
    '.ico': 'image/x-icon'
  }[ext] || 'application/octet-stream';
}

const server = http.createServer((req, res) => {
  let reqPath = decodeURIComponent((req.url || '/').split('?')[0]);
  if (reqPath === '/') reqPath = '/index.html';
  const safePath = path.normalize(reqPath).replace(/^\.+[\\/]/, '');
  const filePath = path.join(PUBLIC_DIR, safePath);
  if (!filePath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403); res.end('Forbidden'); return;
  }
  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404, {'content-type': 'text/plain; charset=utf-8'});
      res.end('Not found');
      return;
    }
    res.writeHead(200, {'content-type': mimeType(filePath), 'cache-control': 'no-cache'});
    res.end(data);
  });
});

server.on('upgrade', (req, socket) => {
  const key = req.headers['sec-websocket-key'];
  if (!key) return socket.destroy();
  const accept = crypto.createHash('sha1')
    .update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11')
    .digest('base64');
  socket.write([
    'HTTP/1.1 101 Switching Protocols',
    'Upgrade: websocket',
    'Connection: Upgrade',
    `Sec-WebSocket-Accept: ${accept}`,
    '', ''
  ].join('\r\n'));
  setupSocket(socket);
});

function setupSocket(socket) {
  socket.id = String(nextId++);
  socket.alive = true;
  socket.player = null;
  sockets.set(socket.id, socket);

  socket.on('data', chunk => {
    const messages = decodeFrames(chunk);
    for (const msg of messages) {
      try { handleMessage(socket, JSON.parse(msg)); }
      catch (_) { /* ignore malformed packets */ }
    }
  });
  socket.on('close', () => removeSocket(socket));
  socket.on('error', () => removeSocket(socket));
}

function decodeFrames(buffer) {
  const messages = [];
  let offset = 0;
  while (offset + 2 <= buffer.length) {
    const byte1 = buffer[offset++];
    const opcode = byte1 & 0x0f;
    const byte2 = buffer[offset++];
    const masked = (byte2 & 0x80) !== 0;
    let len = byte2 & 0x7f;
    if (len === 126) {
      if (offset + 2 > buffer.length) break;
      len = buffer.readUInt16BE(offset); offset += 2;
    } else if (len === 127) {
      if (offset + 8 > buffer.length) break;
      const high = buffer.readUInt32BE(offset); offset += 4;
      const low = buffer.readUInt32BE(offset); offset += 4;
      len = high * 2 ** 32 + low;
    }
    let mask;
    if (masked) {
      if (offset + 4 > buffer.length) break;
      mask = buffer.slice(offset, offset + 4); offset += 4;
    }
    if (offset + len > buffer.length) break;
    let payload = buffer.slice(offset, offset + len); offset += len;
    if (masked) {
      const out = Buffer.alloc(len);
      for (let i = 0; i < len; i++) out[i] = payload[i] ^ mask[i % 4];
      payload = out;
    }
    if (opcode === 8) break;
    if (opcode === 1) messages.push(payload.toString('utf8'));
  }
  return messages;
}

function send(socket, obj) {
  if (!socket || socket.destroyed) return;
  const data = Buffer.from(JSON.stringify(obj));
  let header;
  if (data.length < 126) {
    header = Buffer.from([0x81, data.length]);
  } else if (data.length < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x81; header[1] = 126; header.writeUInt16BE(data.length, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x81; header[1] = 127; header.writeUInt32BE(0, 2); header.writeUInt32BE(data.length, 6);
  }
  socket.write(Buffer.concat([header, data]));
}

function getRoom(code) {
  const clean = String(code || 'ZD').trim().slice(0, 16).toUpperCase().replace(/[^A-Z0-9_-]/g, '') || 'ZD';
  if (!rooms.has(clean)) rooms.set(clean, { code: clean, players: new Map(), lastShot: new Map() });
  return rooms.get(clean);
}

function handleMessage(socket, msg) {
  if (msg.type === 'join') {
    const room = getRoom(msg.room);
    const spawn = SPAWNS[room.players.size % SPAWNS.length];
    const player = {
      id: socket.id,
      name: String(msg.name || 'Player').slice(0, 16),
      room: room.code,
      x: spawn.x,
      y: spawn.y,
      yaw: spawn.yaw,
      hp: 100,
      kills: 0,
      deaths: 0,
      color: COLORS[(nextId - 2) % COLORS.length],
      alive: true,
      lastSeen: Date.now(),
      respawnAt: 0,
      scoreEvent: ''
    };
    socket.player = player;
    room.players.set(player.id, player);
    send(socket, {type: 'welcome', id: player.id, map: MAP, room: room.code});
    broadcast(room, {type: 'notice', text: `${player.name} joined ${room.code}`});
    return;
  }

  const p = socket.player;
  if (!p) return;
  const room = rooms.get(p.room);
  if (!room) return;

  if (msg.type === 'update') {
    const x = Number(msg.x), y = Number(msg.y), yaw = Number(msg.yaw);
    if (Number.isFinite(x) && Number.isFinite(y) && canStand(x, y)) {
      const dist = Math.hypot(x - p.x, y - p.y);
      if (dist < 1.2) { p.x = x; p.y = y; }
    }
    if (Number.isFinite(yaw)) p.yaw = normalizeAngle(yaw);
    p.lastSeen = Date.now();
  }

  if (msg.type === 'shoot') {
    const now = Date.now();
    const last = room.lastShot.get(p.id) || 0;
    if (now - last < 145 || !p.alive) return;
    room.lastShot.set(p.id, now);
    p.yaw = Number.isFinite(Number(msg.yaw)) ? normalizeAngle(Number(msg.yaw)) : p.yaw;
    const result = findHit(room, p);
    if (result) {
      const target = result.target;
      target.hp -= 34;
      target.scoreEvent = 'hit';
      if (target.hp <= 0) {
        target.alive = false;
        target.deaths += 1;
        target.hp = 0;
        target.respawnAt = now + 1500;
        p.kills += 1;
        p.scoreEvent = 'kill';
        broadcast(room, {type:'feed', text:`${p.name} eliminated ${target.name}`});
      }
      send(socket, {type:'hitmarker', killed: !target.alive});
    }
    broadcast(room, {type: 'shot', id: p.id, x: p.x, y: p.y, yaw: p.yaw, hit: !!result});
  }

  if (msg.type === 'chat') {
    const text = String(msg.text || '').trim().slice(0, 80);
    if (text) broadcast(room, {type:'chat', name:p.name, text});
  }
}

function broadcast(room, obj) {
  for (const player of room.players.values()) {
    const sock = sockets.get(player.id);
    send(sock, obj);
  }
}

function removeSocket(socket) {
  sockets.delete(socket.id);
  if (socket.player) {
    const room = rooms.get(socket.player.room);
    if (room) {
      room.players.delete(socket.player.id);
      broadcast(room, {type: 'notice', text: `${socket.player.name} left`});
      if (room.players.size === 0) rooms.delete(room.code);
    }
  }
}

function wallAt(x, y) {
  const mx = Math.floor(x), my = Math.floor(y);
  if (my < 0 || my >= MAP.length || mx < 0 || mx >= MAP[0].length) return true;
  return MAP[my][mx] === '1';
}
function canStand(x, y) {
  const r = 0.24;
  return !wallAt(x-r,y-r) && !wallAt(x+r,y-r) && !wallAt(x-r,y+r) && !wallAt(x+r,y+r);
}
function normalizeAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}
function angleDiff(a, b) { return Math.abs(normalizeAngle(a - b)); }

function rayBlocked(x, y, yaw, maxDist) {
  const step = 0.055;
  for (let d = 0; d < maxDist; d += step) {
    if (wallAt(x + Math.cos(yaw) * d, y + Math.sin(yaw) * d)) return true;
  }
  return false;
}

function findHit(room, shooter) {
  let best = null;
  for (const target of room.players.values()) {
    if (target.id === shooter.id || !target.alive) continue;
    const dx = target.x - shooter.x;
    const dy = target.y - shooter.y;
    const dist = Math.hypot(dx, dy);
    if (dist > 15 || dist < 0.2) continue;
    const a = Math.atan2(dy, dx);
    const diff = angleDiff(a, shooter.yaw);
    const allowed = Math.max(0.028, 0.22 / dist);
    if (diff < allowed && !rayBlocked(shooter.x, shooter.y, a, dist)) {
      if (!best || dist < best.dist) best = { target, dist };
    }
  }
  return best;
}

setInterval(() => {
  const now = Date.now();
  for (const room of rooms.values()) {
    for (const p of room.players.values()) {
      if (!p.alive && p.respawnAt && now >= p.respawnAt) {
        const spawn = SPAWNS[Math.floor(Math.random() * SPAWNS.length)];
        p.x = spawn.x; p.y = spawn.y; p.yaw = spawn.yaw; p.hp = 100; p.alive = true; p.respawnAt = 0;
      }
      if (now - p.lastSeen > 45000) {
        const sock = sockets.get(p.id);
        if (sock) sock.destroy();
      }
    }
    const state = [...room.players.values()].map(p => ({
      id: p.id, name: p.name, x: p.x, y: p.y, yaw: p.yaw, hp: p.hp,
      kills: p.kills, deaths: p.deaths, color: p.color, alive: p.alive
    }));
    broadcast(room, {type:'state', t: now, players: state});
  }
}, 50);

server.listen(PORT, () => {
  console.log(`ZD Strike Arena running on http://localhost:${PORT}`);
});

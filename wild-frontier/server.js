// ============================================================================
// WILD FRONTIER: ZOMBIE APOCALYPSE — Authoritative multiplayer server
// npm install ws && node server.js          (PORT env var, default 8080)
// ----------------------------------------------------------------------------
// Architecture
//  * Rooms are created by a host, shared with a 4-letter code, joined by friends.
//  * The SERVER owns zombie spawns, zombie movement, zombie attacks, player HP,
//    wave progression and scoring. Clients only send input/position + shots.
//  * Snapshots broadcast at 12 Hz; clients interpolate.
//  * No bots. No fake players. A room with one player is one real player.
// ============================================================================
const { WebSocketServer } = require('ws');
const PORT = process.env.PORT || 8080;
const TICK_MS = 50;          // simulation step (20 Hz)
const SNAP_MS = 80;          // snapshot rate (12.5 Hz)

const ZT = {
  normal:    { hp: 60,  speed: 2.2, dmg: 10, r: 0.55 },
  fast:      { hp: 40,  speed: 4.5, dmg: 8,  r: 0.5  },
  heavy:     { hp: 180, speed: 1.6, dmg: 25, r: 0.8  },
  armored:   { hp: 150, speed: 2.0, dmg: 18, r: 0.7  },
  exploding: { hp: 50,  speed: 3.2, dmg: 40, r: 0.55 },
  mutated:   { hp: 120, speed: 3.0, dmg: 20, r: 0.7  },
  boss:      { hp: 2500, speed: 2.1, dmg: 35, r: 1.6 },
};
const WEAPON_DMG_CAP = { pistol: 60, rifle: 40, shotgun: 140, sniper: 260, mg: 40, melee: 90 };

function levelConfig(n) {
  // MUST mirror the client campaign table in game.js
  const tier = n <= 5 ? 0 : n <= 10 ? 1 : n <= 15 ? 2 : 3;
  const waves = n === 20 ? 3 : 3 + tier + (n >= 16 ? 1 : 0);
  const count = Math.min(5 + tier * 4 + Math.floor(n / 2), 24);
  const pool = ['normal'];
  if (n >= 3) pool.push('fast');
  if (n >= 7) pool.push('exploding');
  if (n >= 11) pool.push('heavy', 'armored');
  if (n >= 13) pool.push('mutated');
  if (n >= 16) pool.push('fast', 'heavy', 'mutated');
  return { n, tier, waves, count, pool, boss: n === 20, reward: 250 + n * 120 };
}

const rooms = new Map();
let nextId = 1;
const now = () => Date.now();

function newCode() {
  let c;
  do { c = Math.random().toString(36).slice(2, 6).toUpperCase(); } while (rooms.has(c));
  return c;
}
function send(ws, msg) { if (ws.readyState === 1) ws.send(JSON.stringify(msg)); }
function broadcast(room, msg, except) {
  const data = JSON.stringify(msg);
  for (const p of room.players.values()) {
    if (p.ws !== except && p.ws.readyState === 1) p.ws.send(data);
  }
}
function publicPlayers(room) {
  return [...room.players.values()].map(p => ({
    id: p.id, name: p.name, hp: Math.round(p.hp), lives: p.lives, score: p.score, alive: p.alive,
  }));
}
function lobbyState(room) {
  return {
    type: 'lobby',
    code: room.code,
    hostId: room.hostId,
    level: room.level.n,
    started: room.running,
    players: publicPlayers(room),
  };
}
function pushLobby(room) { broadcast(room, lobbyState(room)); }

/* ------------------------------ room sim --------------------------------- */
function spawnZombie(room, type) {
  const cfg = ZT[type];
  const a = Math.random() * Math.PI * 2;
  const d = 26 + Math.random() * 16;
  const z = {
    id: room.zid++,
    type,
    x: Math.cos(a) * d,
    z: Math.sin(a) * d,
    hp: cfg.hp * (1 + room.tier * 0.22),
    maxHp: cfg.hp * (1 + room.tier * 0.22),
    attackCd: 0,
    boss: type === 'boss',
    phase: 1,
  };
  room.zombies.set(z.id, z);
  return z;
}
function beginWave(room) {
  room.wave++;
  if (room.level.boss && room.wave === room.level.waves + 1) {
    const boss = spawnZombie(room, 'boss');
    room.bossId = boss.id;
    for (let i = 0; i < 6; i++) spawnZombie(room, 'fast');
    room.toSpawn = 0;
    broadcast(room, { type: 'wave', wave: room.wave, boss: true });
    return true;
  }
  if (room.wave > room.level.waves && !room.level.boss) return false;
  room.toSpawn = room.level.count + (room.wave - 1) * 2;
  room.spawnAcc = 0;
  broadcast(room, { type: 'wave', wave: room.wave });
  return true;
}
function nearestAlivePlayer(room, z) {
  let best = null, bd = Infinity;
  for (const p of room.players.values()) {
    if (!p.alive) continue;
    const d = Math.hypot(p.x - z.x, p.z - z.z);
    if (d < bd) { bd = d; best = p; }
  }
  return best ? { p: best, d: bd } : null;
}
function stepRoom(room, dt) {
  if (!room.running) return;
  // ---- spawn queue
  if (room.toSpawn > 0) {
    room.spawnAcc += dt;
    while (room.spawnAcc > 0.55 && room.toSpawn > 0 && room.zombies.size < 45) {
      room.spawnAcc -= 0.55;
      room.toSpawn--;
      const pool = room.level.pool;
      spawnZombie(room, pool[Math.floor(Math.random() * pool.length)]);
    }
  }
  // ---- zombie AI
  for (const z of [...room.zombies.values()]) {
    const near = nearestAlivePlayer(room, z);
    if (!near) continue;
    const cfg = ZT[z.type];
    const speed = cfg.speed * (z.boss && z.phase === 2 ? 1.45 : 1);
    const dx = near.p.x - z.x, dz = near.p.z - z.z;
    const dist = Math.hypot(dx, dz) || 1;
    if (dist > cfg.r + 0.9) {
      z.x += (dx / dist) * speed * dt;
      z.z += (dz / dist) * speed * dt;
    }
    z.attackCd -= dt;
    if (dist < cfg.r + 1.5 && z.attackCd <= 0) {
      z.attackCd = 1.0;
      const dmg = cfg.dmg * (z.boss && z.phase === 2 ? 1.5 : 1);
      damagePlayer(room, near.p, dmg, z.type);
      if (z.type === 'exploding') killZombie(room, z, null);
    }
    if (z.boss && z.phase === 1 && z.hp < z.maxHp * 0.5) {
      z.phase = 2;
      for (let i = 0; i < 4; i++) spawnZombie(room, 'fast');
      broadcast(room, { type: 'bossEnraged' });
    }
    // keep in bounds
    z.x = Math.max(-72, Math.min(72, z.x));
    z.z = Math.max(-72, Math.min(72, z.z));
  }
  // ---- wave / mission progression
  if (room.zombies.size === 0 && room.toSpawn === 0) {
    const more = beginWave(room);
    if (!more) {
      room.running = false;
      room.result = 'victory';
      broadcast(room, { type: 'missionComplete', wave: room.wave - 1, players: publicPlayers(room) });
    }
  }
}
function damagePlayer(room, p, dmg, source) {
  let arm = Math.min(p.armor, dmg * 0.55);
  p.armor -= arm;
  p.hp -= dmg - arm;
  if (p.hp <= 0) {
    p.hp = 0;
    p.lives--;
    if (p.lives <= 0) {
      p.alive = false;
      broadcast(room, { type: 'playerDown', id: p.id, name: p.name });
    } else {
      p.hp = 100; p.armor = 30;
      p.x = 0; p.z = 8;
      broadcast(room, { type: 'playerRespawn', id: p.id, hp: p.hp });
    }
  }
  send(p.ws, { type: 'you', hp: Math.round(p.hp), armor: Math.round(p.armor), lives: p.lives, alive: p.alive });
  if ([...room.players.values()].every(q => !q.alive)) {
    room.running = false;
    room.result = 'defeat';
    broadcast(room, { type: 'missionFailed', wave: room.wave });
  }
}
function killZombie(room, z, byPlayer) {
  room.zombies.delete(z.id);
  if (byPlayer) {
    byPlayer.score += z.boss ? 1000 : 20;
    send(byPlayer.ws, { type: 'killConfirm', zombieId: z.id, score: byPlayer.score, boss: !!z.boss });
    broadcast(room, { type: 'zombieKilled', zombieId: z.id, by: byPlayer.id, name: byPlayer.name, score: byPlayer.score }, byPlayer.ws);
  } else {
    broadcast(room, { type: 'zombieKilled', zombieId: z.id, by: null });
  }
  if (z.boss) {
    // boss death ends the room as a win
    room.running = false;
    broadcast(room, { type: 'missionComplete', wave: room.wave, boss: true, players: publicPlayers(room) });
  }
}

/* ------------------------------ networking ------------------------------- */
const wss = new WebSocketServer({ port: PORT });
console.log(`[wild-frontier] authoritative server listening on :${PORT}`);

wss.on('connection', (ws, req) => {
  const player = {
    id: nextId++, ws, name: 'Hunter', room: null,
    x: 0, z: 8, yaw: 0, hp: 100, armor: 50, lives: 3, score: 0, alive: true, lastSeen: now(),
  };
  ws.isAlive = true;
  ws.on('pong', () => { ws.isAlive = true; });

  send(ws, { type: 'welcome', id: player.id });

  ws.on('message', raw => {
    let m; try { m = JSON.parse(raw); } catch { return; }
    player.lastSeen = now();

    if (m.type === 'create') {
      if (player.room) leaveRoom(player);
      player.name = cleanName(m.name);
      const room = {
        code: newCode(), hostId: player.id, players: new Map(), zombies: new Map(),
        zid: 1, level: levelConfig(clampInt(m.level, 1, 20, 1)), wave: 0, toSpawn: 0, spawnAcc: 0,
        running: false, result: null, tier: 0, bossId: null, createdAt: now(),
      };
      room.players.set(player.id, player);
      player.room = room;
      rooms.set(room.code, room);
      send(ws, { type: 'created', code: room.code, id: player.id });
      pushLobby(room);
      console.log(`[room ${room.code}] created by ${player.name}`);
      return;
    }

    if (m.type === 'join') {
      const code = String(m.code || '').toUpperCase().trim();
      const room = rooms.get(code);
      if (!room) return send(ws, { type: 'error', message: `No room with code "${code}"` });
      if (room.players.size >= 4) return send(ws, { type: 'error', message: 'Room is full (4 players max)' });
      if (room.running) return send(ws, { type: 'error', message: 'Mission already in progress' });
      if (player.room) leaveRoom(player);
      player.name = cleanName(m.name);
      player.hp = 100; player.armor = 50; player.lives = 3; player.alive = true; player.score = 0;
      room.players.set(player.id, player);
      player.room = room;
      send(ws, { type: 'joined', code: room.code, id: player.id, hostId: room.hostId });
      broadcast(room, { type: 'toast', message: `${player.name} joined` });
      pushLobby(room);
      console.log(`[room ${room.code}] ${player.name} joined (${room.players.size})`);
      return;
    }

    const room = player.room;
    if (!room) return;

    if (m.type === 'setLevel' && player.id === room.hostId && !room.running) {
      room.level = levelConfig(clampInt(m.level, 1, 20, room.level.n));
      pushLobby(room);
    } else if (m.type === 'start' && player.id === room.hostId && !room.running) {
      room.zombies.clear(); room.wave = 0; room.toSpawn = 0; room.result = null; room.bossId = null;
      room.tier = room.level.n <= 5 ? 0 : room.level.n <= 10 ? 1 : room.level.n <= 15 ? 2 : 3;
      for (const p of room.players.values()) {
        p.hp = 100; p.armor = 50; p.lives = 3; p.alive = true; p.score = 0; p.x = 0; p.z = 8;
      }
      room.running = true;
      const cfg = room.level;
      broadcast(room, {
        type: 'start', level: cfg.n, waves: cfg.waves + (cfg.boss ? 1 : 0), boss: cfg.boss,
        players: publicPlayers(room), hostId: room.hostId,
      });
      beginWave(room);
      // spawn an opening batch immediately so players never stare at an empty arena
      const opening = Math.min(5, room.toSpawn);
      for (let i = 0; i < opening; i++) spawnZombie(room, pick(room.level.pool));
      room.toSpawn = Math.max(0, room.toSpawn - opening);
      console.log(`[room ${room.code}] mission started — level ${cfg.n}`);
    } else if (m.type === 'pos') {
      player.x = clampNum(m.x, -74, 74); player.z = clampNum(m.z, -74, 74); player.yaw = clampNum(m.yaw, -10, 10);
    } else if (m.type === 'hit' && room.running) {
      const z = room.zombies.get(Number(m.zid));
      if (!z) return;
      const weapon = WEAPON_DMG_CAP[m.weapon] ? m.weapon : 'pistol';
      const dmg = Math.min(Math.max(1, Number(m.dmg) || 0), WEAPON_DMG_CAP[weapon]);
      const dist = Math.hypot(z.x - player.x, z.z - player.z);
      if (dist > 60) return; // blatant reach cheat — ignore
      z.hp -= dmg;
      if (z.hp <= 0) killZombie(room, z, player);
    } else if (m.type === 'leave') {
      leaveRoom(player);
    }
  });

  ws.on('close', () => { leaveRoom(player); });
  ws.on('error', () => { leaveRoom(player); });
});

function leaveRoom(player) {
  const room = player.room;
  if (!room) return;
  room.players.delete(player.id);
  player.room = null;
  if (room.players.size === 0) {
    rooms.delete(room.code);
    console.log(`[room ${room.code}] closed`);
    return;
  }
  if (room.hostId === player.id) {
    room.hostId = room.players.keys().next().value;
    broadcast(room, { type: 'toast', message: 'Host left — new host assigned' });
  }
  broadcast(room, { type: 'playerLeft', id: player.id, name: player.name });
  pushLobby(room);
}

/* ------------------------------ main loops ------------------------------- */
setInterval(() => {
  const dt = TICK_MS / 1000;
  for (const room of rooms.values()) {
    if (!room.running) continue;
    stepRoom(room, dt);
    if (!room.running) pushLobby(room);
  }
}, TICK_MS);

setInterval(() => {
  for (const room of rooms.values()) {
    if (!room.running) continue;
    broadcast(room, {
      type: 'snap',
      t: now(),
      wave: room.wave,
      toSpawn: room.toSpawn,
      players: [...room.players.values()].map(p => ({
        id: p.id, name: p.name, x: +p.x.toFixed(2), z: +p.z.toFixed(2), yaw: +p.yaw.toFixed(2),
        hp: Math.round(p.hp), alive: p.alive, score: p.score,
      })),
      zombies: [...room.zombies.values()].map(z => ({
        id: z.id, type: z.type, x: +z.x.toFixed(2), z: +z.z.toFixed(2),
        hp: Math.round(z.hp), maxHp: Math.round(z.maxHp), boss: !!z.boss, phase: z.phase,
      })),
    });
  }
}, SNAP_MS);

// drop dead sockets
setInterval(() => {
  wss.clients.forEach(ws => {
    if (ws.isAlive === false) return ws.terminate();
    ws.isAlive = false;
    try { ws.ping(); } catch {}
  });
}, 30000);

// housekeeping: delete idle empty rooms
setInterval(() => {
  for (const [code, room] of rooms) {
    if (room.players.size === 0) rooms.delete(code);
  }
}, 60000);

function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
function cleanName(n) {
  const s = String(n || '').replace(/[^\w \-\.]/g, '').trim().slice(0, 16);
  return s || 'Hunter';
}
function clampNum(v, a, b) { const n = Number(v); return Number.isFinite(n) ? Math.max(a, Math.min(b, n)) : 0; }
function clampInt(v, a, b, d) { const n = parseInt(v, 10); return Number.isFinite(n) ? Math.max(a, Math.min(b, n)) : d; }

process.on('SIGTERM', () => { wss.close(); process.exit(0); });

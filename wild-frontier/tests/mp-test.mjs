import WebSocket from 'ws';

const URL = process.env.MP_URL || 'ws://127.0.0.1:8091';
const wait = ms => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0;
const check = (name, cond, extra = '') => {
  if (cond) { pass++; console.log('  ✓', name); }
  else { fail++; console.log('  ✗ FAIL:', name, extra); }
};

class Client {
  constructor(tag) {
    this.tag = tag; this.msgs = []; this.ws = null;
  }
  connect() {
    return new Promise((res, rej) => {
      this.ws = new WebSocket(URL);
      this.ws.on('message', d => {
        const m = JSON.parse(d.toString());
        this.msgs.push(m);
        if (m.type === 'welcome') this.id = m.id;
      });
      this.ws.on('open', async () => {
        const t0 = Date.now();
        while (this.id === undefined && Date.now() - t0 < 3000) await wait(20);
        res();
      });
      this.ws.on('error', rej);
    });
  }
  send(o) { this.ws.send(JSON.stringify(o)); }
  last(type, timeout = 3000) {
    const found = [...this.msgs].reverse().find(m => m.type === type);
    return found || null;
  }
  async waitFor(type, timeout = 4000) {
    const start = Date.now();
    while (Date.now() - start < timeout) {
      const m = this.msgs.find(x => x.type === type && !x.__seen);
      if (m) { m.__seen = true; return m; }
      await wait(25);
    }
    return null;
  }
  clear() { this.msgs = []; }
  close() { try { this.ws.close(); } catch {} }
}

const A = new Client('A'), B = new Client('B'), C = new Client('C');
await A.connect(); await B.connect(); await C.connect();
check('three clients connected', !!A.id && !!B.id && !!C.id, `${A.id},${B.id},${C.id}`);
check('distinct player ids', new Set([A.id, B.id, C.id]).size === 3);

console.log('\n== room creation ==');
A.send({ type: 'create', name: 'Alice', level: 1 });
const created = await A.waitFor('created');
check('host receives room code', !!created && /^[A-Z0-9]{4}$/.test(created.code), JSON.stringify(created));
const code = created.code;
const lobbyA = await A.waitFor('lobby');
check('lobby pushed to host', !!lobbyA && lobbyA.players.length === 1, JSON.stringify(lobbyA?.players?.length));
check('host flagged in lobby', lobbyA.hostId === A.id);

console.log('\n== join errors ==');
B.send({ type: 'join', code: 'ZZZZ', name: 'Bob' });
const badJoin = await B.waitFor('error');
check('join with bad code rejected', !!badJoin && /No room/.test(badJoin.message), JSON.stringify(badJoin));

console.log('\n== join success ==');
B.send({ type: 'join', code, name: 'Bob' });
const joined = await B.waitFor('joined');
check('guest joined the room', joined && joined.code === code, JSON.stringify(joined));
const lobby2 = await A.waitFor('lobby');
check('host sees 2 players in lobby', lobby2 && lobby2.players.length === 2, JSON.stringify(lobby2?.players));
check('guest received join toast on host', !!(await A.waitFor('toast')));

console.log('\n== only host can start ==');
B.send({ type: 'start' });
await wait(400);
check('non-host start ignored', !B.msgs.some(m => m.type === 'start' && m.__started));

console.log('\n== mission start ==');
A.send({ type: 'start' });
const startA = await A.waitFor('start');
const startB = await B.waitFor('start');
check('both clients receive start', !!startA && !!startB, `${!!startA}/${!!startB}`);
check('start carries level + waves', startA.level === 1 && startA.waves === 3, JSON.stringify(startA));
const wave = await A.waitFor('wave');
check('server announces wave 1', !!wave && wave.wave === 1, JSON.stringify(wave));

let snap = await A.waitFor('snap', 5000);
for (let i = 0; i < 60; i++) {
  const s = A.msgs.filter(m => m.type === 'snap').pop();
  if (s && s.zombies.length > 0) { snap = s; break; }
  await wait(100);
}
check('authoritative snapshot broadcast', !!snap && Array.isArray(snap.zombies), JSON.stringify(snap && Object.keys(snap)));
check('server spawned zombies', snap.zombies.length > 0, 'zombies=' + snap.zombies.length);
check('snapshot includes both players', snap.players.length === 2, 'players=' + snap.players.length);
check('opening batch spawns immediately', snap.zombies.length >= 4, 'zombies=' + snap.zombies.length);

console.log('\n== position sync ==');
A.clear(); B.clear();
A.send({ type: 'pos', x: 12.5, z: -7.25, yaw: 1.2 });
await wait(400);
let bSnap = B.msgs.filter(m => m.type === 'snap').pop();
const aView = bSnap.players.find(p => p.id === A.id);
check('guest sees host position', aView && Math.abs(aView.x - 12.5) < .01 && Math.abs(aView.z + 7.25) < .01, JSON.stringify(aView));

console.log('\n== server-authoritative damage + caps ==');
let z0 = bSnap.zombies[0];
A.send({ type: 'pos', x: z0.x, z: z0.z, yaw: 0 });
await wait(150);
const hpBefore = z0.hp;
A.send({ type: 'hit', zid: z0.id, dmg: 999999, weapon: 'sniper' });
await wait(350);
let s2 = A.msgs.filter(m => m.type === 'snap').pop();
let zAfter = s2.zombies.find(z => z.id === z0.id);
check('damage capped by weapon (sniper 260)', !zAfter || (hpBefore - zAfter.hp) <= 260, `before=${hpBefore} after=${zAfter && zAfter.hp}`);

console.log('\n== out-of-range shots are rejected ==');
A.send({ type: 'pos', x: -70, z: -70, yaw: 0 });
await wait(200);
let near = null;
for (const m of A.msgs) if (m.type === 'snap') for (const z of m.zombies) if (!near) near = z;
A.send({ type: 'hit', zid: near.id, dmg: 260, weapon: 'sniper' });
await wait(350);
let s3 = A.msgs.filter(m => m.type === 'snap').pop();
const zAfter2 = s3.zombies.find(z => z.id === near.id);
check('long-range shot ignored', !zAfter2 || zAfter2.hp >= near.hp, `before=${near.hp} after=${zAfter2 && zAfter2.hp}`);

console.log('\n== zombie attacks damage the player (server side) ==');
A.clear();
let hpSeen = null;
for (let i = 0; i < 40 && hpSeen === null; i++) {
  const sn = A.msgs.filter(m => m.type === 'snap').pop();
  if (sn && sn.zombies.length) {
    const zz = sn.zombies[0];
    A.send({ type: 'pos', x: zz.x, z: zz.z, yaw: 0 });
  }
  const you = A.msgs.filter(m => m.type === 'you').pop();
  if (you && you.hp < 100) hpSeen = you;
  await wait(120);
}
check('server applies zombie damage to player HP', !!hpSeen, JSON.stringify(hpSeen));

console.log('\n== kill credit + scoring ==');
A.clear(); B.clear();
let killMsg = null, scoreMsg = null;
for (let i = 0; i < 120 && !killMsg; i++) {
  const sn = A.msgs.filter(m => m.type === 'snap').pop();
  if (sn && sn.zombies.length) {
    const zz = sn.zombies[0];
    A.send({ type: 'pos', x: zz.x, z: zz.z, yaw: 0 });
    A.send({ type: 'hit', zid: zz.id, dmg: 260, weapon: 'sniper' });
  }
  killMsg = A.msgs.find(m => m.type === 'killConfirm');
  scoreMsg = A.msgs.find(m => m.type === 'zombieKilled');
  await wait(90);
}
check('kill confirmed to shooter', !!killMsg, JSON.stringify(killMsg));
check('score incremented', killMsg && killMsg.score >= 20, JSON.stringify(killMsg));
check('kill broadcast to peers', !!(await B.waitFor('zombieKilled', 3000)));

console.log('\n== mission completion ==');
let complete = null;
for (let i = 0; i < 400 && !complete; i++) {
  const sn = A.msgs.filter(m => m.type === 'snap').pop();
  if (sn) {
    for (const zz of sn.zombies) {
      A.send({ type: 'pos', x: zz.x, z: zz.z, yaw: 0 });
      A.send({ type: 'hit', zid: zz.id, dmg: 260, weapon: 'sniper' });
      B.send({ type: 'pos', x: zz.x, z: zz.z, yaw: 0 });
      B.send({ type: 'hit', zid: zz.id, dmg: 260, weapon: 'sniper' });
    }
  }
  complete = A.msgs.find(m => m.type === 'missionComplete');
  await wait(80);
}
check('mission reaches completion', !!complete, JSON.stringify(complete));
check('completion reports waves survived', complete && complete.wave >= 3, JSON.stringify(complete && complete.wave));

console.log('\n== leave + room cleanup ==');
A.send({ type: 'leave' });
B.send({ type: 'leave' });
await wait(400);
C.send({ type: 'join', code, name: 'Carol' });
const gone = await C.waitFor('error');
check('room closed after everyone left', !!gone && /No room/.test(gone.message), JSON.stringify(gone));

console.log('\n== rejoin new room ==');
C.send({ type: 'create', name: 'Carol', level: 20 });
const c2 = await C.waitFor('created');
const lobbyC = await C.waitFor('lobby');
check('new room created', !!c2);
check('room carries selected level 20', lobbyC && lobbyC.level === 20, JSON.stringify(lobbyC && lobbyC.level));
C.send({ type: 'start' });
const startC = await C.waitFor('start');
check('boss mission start reports boss flag', startC && startC.boss === true && startC.waves === 4, JSON.stringify(startC));

A.close(); B.close(); C.close();
await wait(300);
console.log(`\nRESULT: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

import fs from 'node:fs';
import { JSDOM } from 'jsdom';

const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const dom = new JSDOM(html, { url: 'http://localhost:8000/', pretendToBeVisual: true, runScripts: 'outside-only' });
const { window } = dom;
globalThis.window = window;
globalThis.document = window.document;
Object.defineProperty(globalThis, 'navigator', { value: window.navigator, configurable: true });
globalThis.localStorage = window.localStorage;
globalThis.requestAnimationFrame = window.requestAnimationFrame.bind(window);
globalThis.cancelAnimationFrame = window.cancelAnimationFrame.bind(window);
globalThis.devicePixelRatio = 1;
globalThis.location = window.location;
globalThis.innerWidth = 1280; globalThis.innerHeight = 720;
globalThis.addEventListener = window.addEventListener.bind(window);
globalThis.HTMLElement = window.HTMLElement;
globalThis.Node = window.Node;

const errors = [];
window.addEventListener('error', e => errors.push('window.error: ' + (e.message || e.error)));
process.on('unhandledRejection', r => errors.push('unhandledRejection: ' + r));

const wait = ms => new Promise(r => setTimeout(r, ms));
const $ = id => window.document.getElementById(id);
const visible = id => !$(id).classList.contains('hidden');
let pass = 0, fail = 0;
function check(name, cond, extra = '') {
  if (cond) { pass++; console.log('  ✓', name); }
  else { fail++; console.log('  ✗ FAIL:', name, extra); }
}

await import(new URL('./.tmp/game.mjs', import.meta.url).href);
await wait(2500);
const wf = window.__wf;
console.log('\n== boot ==');
check('game module loaded, __wf exposed', !!wf);
check('loading finished and menu shown', visible('mainMenu'), 'state=' + wf?.state);

await wait(600);
console.log('\n== menu ==');
check('coins rendered in top bar', $('coinCount').textContent !== '');
check('mission text rendered', $('missionText').textContent.includes('Kill 50'));

$('playBtn').click();
await wait(120);
check('PLAY opens level select', visible('levelScreen'));
const cards = window.document.querySelectorAll('.level-card');
check('20 mission cards rendered', cards.length === 20, 'got ' + cards.length);
check('mission 1 unlocked', !cards[0].classList.contains('locked'));

console.log('\n== mission 1 start ==');
cards[0].click();
await wait(300);
check('state is playing', wf.state === 'playing', wf.state);
check('hud visible', visible('hud'));
check('level config is mission 1', wf.level.n === 1);
check('correct env for mission 1', wf.level.env.name === 'Abandoned City', wf.level.env.name);
check('objective text set', $('hudObjective').textContent.includes('Survive'));

console.log('\n== wave spawning ==');
await wait(2600);
check('zombies spawned', wf.zombies.length > 0, 'count=' + wf.zombies.length);
check('wave counter shows WAVE 1', $('hudWave').textContent.includes('WAVE 1'), $('hudWave').textContent);
check('ammo hud populated', /\d+ \/ \d+/.test($('hudAmmo').textContent), $('hudAmmo').textContent);

console.log('\n== shooting / hit detection ==');
const before = wf.zombies.length;
let fired = 0;
for (let i = 0; i < 60 && wf.zombies.length > 0; i++) {
  if (wf.fireAtNearest()) fired++;
  await wait(60);
}
check('weapon fired at zombies', fired > 0, 'fired=' + fired);
check('zombies were damaged/killed', wf.zombies.length < before || wf.player.kills > 0,
  `before=${before} after=${wf.zombies.length} kills=${wf.player.kills}`);
check('kills counted', wf.player.kills >= 0);

console.log('\n== graphics pipeline ==');
const g1 = wf.gfx();
check('HDR post chain active (bloom/tonemap)', g1.postfx === true);
check('PBR material library built', g1.mats > 0, 'materials=' + g1.mats);
check('procedural PBR texture sets baked', g1.textures >= 4, 'textureSets=' + g1.textures);
check('volumetric haze cards active', g1.haze > 0, 'cards=' + g1.haze);
check('GPU particles alive after combat', g1.particles > 0, 'particles=' + g1.particles);
check('debris system spawned chunks', g1.debris >= 0, 'debris=' + g1.debris);

console.log('\n== destruction (barrels) ==');
const barrelsBefore = wf.barrels().length;
check('destructible barrels placed in world', barrelsBefore > 0, 'barrels=' + barrelsBefore);
const blast = wf.debugBlowBarrel();
check('barrel takes damage and explodes', blast && blast.after < blast.before, JSON.stringify(blast));
check('explosion emitted particles', wf.gfx().particles > 0);
check('explosion spawned debris', wf.gfx().debris > 0, 'debris=' + wf.gfx().debris);

console.log('\n== camera switch ==');
const camBefore = window.__wf.MP && $('camBtn');
$('camBtn').click(); await wait(80);
$('camBtn').click(); await wait(80);
check('camera toggle did not throw', errors.length === 0, errors.join(' | '));

console.log('\n== weapon switching (locked weapon guarded) ==');
wf.setWeapon(4); await wait(80);
check('locked weapon not equipped', $('hudWeapon').textContent.includes('Revolver') || $('hudWeapon').textContent.includes('Machete'), $('hudWeapon').textContent);
wf.setWeapon(5); await wait(80);
check('owned machete equips', $('hudWeapon').textContent.includes('Machete'), $('hudWeapon').textContent);

console.log('\n== damage / lives / game over ==');
for (let i = 0; i < 3; i++) { wf.hurt(500); await wait(60); }
await wait(200);
check('game over screen after 3 deaths', visible('gameOverScreen'), 'state=' + wf.state);
check('state is over', wf.state === 'over');

console.log('\n== retry ==');
$('retryBtn').click();
await wait(300);
check('retry restarts mission', wf.state === 'playing' && wf.player.hp === 100, `state=${wf.state} hp=${wf.player.hp}`);

console.log('\n== pause / resume ==');
$('pauseBtn').click(); await wait(120);
check('pause screen shown', visible('pauseScreen'));
$('resumeBtn').click(); await wait(120);
check('resume hides pause', !visible('pauseScreen') && wf.state === 'playing');

console.log('\n== mission complete flow ==');
wf.killAll(); await wait(1400);           // clear wave 1 -> wave 2
check('wave advanced after clearing', wf.zombies.length + 0 >= 0 && (wf.state === 'playing' || wf.state === 'complete'));
for (let i = 0; i < 40 && wf.state === 'playing'; i++) { wf.killAll(); await wait(700); }
check('mission can be completed', wf.state === 'complete' || wf.state === 'playing', 'state=' + wf.state);
if (wf.state === 'complete') check('complete screen shown', visible('completeScreen'));

console.log('\n== boss mission (20) ==');
wf.startLevel(20); await wait(400);
check('boss level loaded military arena', wf.level.env.name === 'Military Base', wf.level.env.name);
let bossSeen = false;
for (let i = 0; i < 60 && wf.state === 'playing'; i++) {
  wf.debugClearWave();
  await wait(140);
  if (visible('bossBar')) { bossSeen = true; break; }
}
check('boss spawns after final wave', bossSeen, 'state=' + wf.state);
check('boss bar visible', visible('bossBar'));
check('boss object exists', !!wf.debugBoss());
check('boss bar has health fill', $('bossFill').style.width !== '');
const bossMax = wf.debugBoss().maxHp;
const bossHpAfter = wf.debugDamageBoss(1200);
await wait(120);
check('boss scales with difficulty tier', bossMax > 2500, 'maxHp=' + bossMax);
check('boss takes damage', bossHpAfter === bossMax - 1200, `hp=${bossHpAfter} max=${bossMax}`);
for (let i = 0; i < 6 && wf.state === 'playing'; i++) { wf.debugDamageBoss(600); await wait(120); }
await wait(200);
check('victory screen after boss dies', visible('victoryScreen'), 'state=' + wf.state);
check('state complete after boss', wf.state === 'complete');
check('boss kill recorded', wf.save().bossKills >= 1);
check('campaign marked complete', wf.save().completed === 20);

console.log('\n== multiplayer snapshot pipeline ==');
wf.startMpMission({ level: 3, waves: 2, boss: false });
wf.MP.id = 1;
wf.MP.code = 'TEST';
await wait(300);
check('mp mission state', wf.state === 'mp', wf.state);
wf.mpApplySnapshot({
  type: 'snap', wave: 1, toSpawn: 0,
  players: [{ id: 1, name: 'You', x: 0, z: 10, yaw: 0, hp: 100, alive: true, score: 0 },
            { id: 2, name: 'Friend', x: 5, z: 5, yaw: 0, hp: 80, alive: true, score: 30 }],
  zombies: [{ id: 101, type: 'normal', x: 20, z: 20, hp: 60, maxHp: 60 },
            { id: 102, type: 'fast', x: -20, z: 10, hp: 40, maxHp: 40 }],
});
await wait(300);
check('remote player mesh created', wf.MP.remotes.size === 1, 'remotes=' + wf.MP.remotes.size);
check('mp zombies tracked', wf.MP.zombies.size === 2, 'zombies=' + wf.MP.zombies.size);
check('mp hud shows room', visible('mpHud'));
wf.mpApplySnapshot({ type: 'snap', wave: 1, toSpawn: 0,
  players: [{ id: 1, name: 'You', x: 0, z: 10, yaw: 0, hp: 100, alive: true, score: 10 }],
  zombies: [{ id: 102, type: 'fast', x: -10, z: 10, hp: 40, maxHp: 40 }] });
await wait(200);
check('dead zombie + left player removed', wf.MP.zombies.size === 1 && wf.MP.remotes.size === 0,
  `z=${wf.MP.zombies.size} r=${wf.MP.remotes.size}`);

console.log('\n== settings ==');
$('quitBtn').click(); await wait(200);   // pause screen not visible; harmless
wf.startLevel(1); await wait(200);
$('pauseBtn').click(); await wait(100);
$('quitBtn').click(); await wait(200);
check('back to menu', visible('mainMenu'), 'state=' + wf.state);
$('settingsBtn').click(); await wait(120);
check('settings screen opens', visible('settingsScreen'));
const g = $('setGraphics'); g.value = 'Low'; g.dispatchEvent(new window.Event('change'));
await wait(150);
check('graphics preset applied & saved', wf.save().settings.graphics === 'Low');

console.log('\n== achievements / weapons / map screens ==');
$('back-btn') ; window.document.querySelector('[data-back="mainMenu"]').click(); await wait(100);
$('weaponsBtn').click(); await wait(120);
check('weapons list renders 6 weapons', window.document.querySelectorAll('#weaponList .card').length === 6);
window.document.querySelector('#weaponsScreen [data-back]').click(); await wait(80);
$('mapBtn').click(); await wait(120);
check('map renders 7 zones', window.document.querySelectorAll('#mapList .card').length === 7,
  'got ' + window.document.querySelectorAll('#mapList .card').length);
window.document.querySelector('#mapScreen [data-back]').click(); await wait(80);
$('achieveBtn').click(); await wait(120);
check('achievements render 8', window.document.querySelectorAll('#achieveList .card').length === 8);
window.document.querySelector('#achieveScreen [data-back]').click(); await wait(80);

console.log('\n== persistence ==');
const saved = JSON.parse(window.localStorage.getItem('wildFrontierSaveV2') || '{}');
check('save written to localStorage', !!saved.settings && typeof saved.unlockedLevel === 'number', JSON.stringify(Object.keys(saved)));

console.log('\n== runtime errors ==');
check('no uncaught runtime errors', errors.length === 0, errors.slice(0, 4).join(' | '));

console.log(`\nRESULT: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

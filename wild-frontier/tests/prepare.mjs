// Builds a runnable copy of game.js with the WebGL renderer stubbed out,
// so gameplay logic can be exercised in Node + jsdom (no GPU needed).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const src = fs.readFileSync(path.join(here, '..', 'game.js'), 'utf8');
const patched = src.replace("from './vendor/three.module.min.js'", "from './three-stub.mjs'");
fs.mkdirSync(path.join(here, '.tmp'), { recursive: true });
fs.copyFileSync(path.join(here, 'three-stub.mjs'), path.join(here, '.tmp', 'three-stub.mjs'));
fs.copyFileSync(path.join(here, '..', 'vendor', 'three.module.min.js'), path.join(here, '.tmp', 'three.module.min.js'));
fs.writeFileSync(path.join(here, '.tmp', 'game.mjs'), patched);
console.log('prepared tests/.tmp/game.mjs');

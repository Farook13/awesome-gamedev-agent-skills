// Assembles the Capacitor web bundle into ./www
// Only runtime assets — no tests, no server, no android/ recursion.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'www');

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });

const files = ['index.html', 'style.css', 'game.js'];
const dirs = ['vendor', 'assets', 'src'];

for (const f of files) fs.copyFileSync(path.join(root, f), path.join(out, f));
for (const d of dirs) fs.cpSync(path.join(root, d), path.join(out, d), { recursive: true });

const total = fs.readdirSync(out).map(f => `${f}`).join(', ');
console.log('www/ built →', total);

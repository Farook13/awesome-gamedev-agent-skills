// Builds a headless-runnable copy of the game in tests/.tmp:
//   • real three.js + real post-processing passes
//   • only WebGLRenderer replaced by a headless stub
//   • vendored addon imports rewritten to share ONE three instance
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..');
const tmp = path.join(here, '.tmp');

fs.rmSync(tmp, { recursive: true, force: true });
fs.mkdirSync(tmp, { recursive: true });

const copy = (from, to) => fs.cpSync(path.join(root, from), path.join(tmp, to), { recursive: true });
copy('vendor', 'vendor');
copy('src', 'src');
fs.copyFileSync(path.join(root, 'game.js'), path.join(tmp, 'game.mjs'));
fs.copyFileSync(path.join(here, 'three-stub.mjs'), path.join(tmp, 'three-stub.mjs'));

const STUB = path.join(tmp, 'three-stub.mjs');
let rewritten = 0;
function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) { walk(full); continue; }
    if (!/\.(m?js)$/.test(entry.name)) continue;
    if (entry.name === 'three.module.min.js' || full === STUB) continue;
    let src = fs.readFileSync(full, 'utf8');
    const before = src;
    src = src.replace(/from\s+'([^']*three\.module\.min\.js)'/g, () => {
      let rel = path.relative(path.dirname(full), STUB).replace(/\\/g, '/');
      if (!rel.startsWith('.')) rel = './' + rel;
      return `from '${rel}'`;
    });
    if (src !== before) { fs.writeFileSync(full, src); rewritten++; }
  }
}
walk(tmp);
console.log(`prepared tests/.tmp (${rewritten} modules rewired to the headless renderer)`);

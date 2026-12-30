// Everything in this repository is public and children play here, so nothing explicit belongs in it.
// The words to keep out are kept as fingerprints, so this list doesn't hold them either. Ben and Shay's own jokes live on the game server (src/shared/extras.ts).
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';

const OUT = new Set(`
  0033728f0fbc 0508a634445d 066e6872d931 13a465fc6616 175f3c4fdddb 28f2b8821f7e 29ffb6a37c6e 31506a8448a7
  4140197ec795 490c4c3fad5b 522788b65f01 575a0729d04f 594810adcbee 6556c1a58444 665cb762e3bc 6ac3c336e409
  701d6943ae04 71ace2cfa542 737dd1bca21d 7710e1b184cb 784ba7f84648 78d0a823a860 7902e27065cf 796e43a5a8cd
  7e85c676fd97 7f5a9ba14cb8 85fc17f7069a 8c5c04391361 94a2b576a9f5 98d44e13f455 99e367bcad7a 9ae315a94e42
  ad505b0be8a4 b05788904b6c b690cdbe59f1 be179b77dd7e c2c3b68b4883 c6bc5577a486 c7b6ea529bd7 d31f9b0cc1fd
  d75a838dc758 d84f691fc498 d8b33bdb33e2 e95d5eb0f756 e98559ccf4b2 ed0d93b266e6 eff26b18165e f6952d6eef55
`.split(/\s+/).filter(Boolean));
const seen = new Map<string, boolean>();
const bad = (w: string) => { let b = seen.get(w); if (b === undefined) seen.set(w, b = OUT.has(createHash('sha256').update(w).digest('hex').slice(0, 12))); return b; };

let files = 0, fails = 0;
for (const top of ['src', 'home', 'app', 'public', 'server', 'scripts', 'lists-sync', 'finance-sync', 'finance-rules', 'README.md', 'AGENTS.md', 'CREDITS.md', 'index.html']) {
  const list = /\.(md|html)$/.test(top) ? [top] : readdirSync(top, { recursive: true, withFileTypes: true }).filter((f) => f.isFile() && !/node_modules/.test(f.parentPath)).map((f) => path.join(f.parentPath, f.name));
  for (const f of list.filter((f) => /\.(tsx?|m?js|cjs|html|md|css|gs|json|webmanifest|txt|svg)$/.test(f))) {
    files++;
    readFileSync(f, 'utf8').split('\n').forEach((line, i) => {
      // camelCase and snake_case names count as separate words
      for (const w of line.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase().match(/[a-z]+|[\u05d0-\u05ea]+/g) ?? []) if (bad(w)) { fails++; console.error(`${f}:${i + 1} has a word that doesn't belong in the public site`); }
    });
  }
}
console.log(`clean: ${files} files, ${fails ? `${fails} words to take out` : 'all fine'}`);
if (fails) process.exit(1);

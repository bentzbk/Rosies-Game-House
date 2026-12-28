// Puts the page's own checks and the sync in one file for Apps Script: node finance-sync/build.mjs
import { mkdir, readFile, writeFile } from 'node:fs/promises';
const at = (p) => new URL(p, import.meta.url), logic = (await readFile(at('../public/dashboards/finance/logic.js'), 'utf8')).replace(/^export /gm, '');
await mkdir(at('./dist/'), { recursive: true });
const code = `// Built from the repository by finance-sync/build.mjs. Change it there, not here.\nif (!Object.hasOwn) Object.hasOwn = (o, k) => Object.prototype.hasOwnProperty.call(o, k);\n${logic}\n${await readFile(at('./sync.gs'), 'utf8')}`;
await writeFile(at('./dist/Code.gs'), code);
await writeFile(at('./dist/appsscript.json'), JSON.stringify({ timeZone: 'Asia/Jerusalem', runtimeVersion: 'V8', exceptionLogging: 'STACKDRIVER',
  oauthScopes: ['https://www.googleapis.com/auth/datastore', 'https://www.googleapis.com/auth/drive', 'https://www.googleapis.com/auth/script.external_request', 'https://www.googleapis.com/auth/script.scriptapp'] }, null, 2));
console.log(`Sync script ready: finance-sync/dist (${Math.round(code.length / 1024)} KB)`);

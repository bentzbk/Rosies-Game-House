import { access, writeFile } from 'node:fs/promises';

// This is browser configuration, not private data. Never copy OAuth client secrets,
// access tokens, workbook IDs, or other project metadata into the Pages artifact.
const raw=process.env.DASHBOARD_GOOGLE_CONFIG;
if (!raw) {
  process.exitCode=0;
} else {
  let parsed;
  try { parsed=JSON.parse(raw); }
  catch { throw new Error('Dashboard Google config must be valid JSON.'); }
  if (!parsed || Object.getPrototypeOf(parsed)!==Object.prototype ||
      Object.keys(parsed).sort().join(',')!=='browserKey,clientId,projectNumber' ||
      typeof parsed.clientId!=='string' || !/^[A-Za-z0-9.-]+\.apps\.googleusercontent\.com$/.test(parsed.clientId) ||
      typeof parsed.browserKey!=='string' || !/^AIza[A-Za-z0-9_-]{28,45}$/.test(parsed.browserKey) ||
      typeof parsed.projectNumber!=='string' || !/^\d{6,20}$/.test(parsed.projectNumber)) {
    throw new Error('Dashboard Google config needs only a client ID, a restricted browser key, and the project number.');
  }
  const dir=new URL('../dist/dashboards/shared/', import.meta.url);
  await access(dir);
  await writeFile(new URL('google-config.json', dir),JSON.stringify(parsed)+'\n',{flag:'wx'});
}

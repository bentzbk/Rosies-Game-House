const SCOPE = 'https://www.googleapis.com/auth/drive.file';
const SHEETS = 'https://sheets.googleapis.com/v4/spreadsheets/';
const ID = /^[A-Za-z0-9_-]{12,200}$/;
const scripts = new Map();

function loadScript(url) {
  if (!scripts.has(url)) scripts.set(url, new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = url;
    script.async = true;
    const timer = setTimeout(() => reject(new Error('Google took too long to respond.')), 15000);
    script.onload = () => { clearTimeout(timer); resolve(); };
    script.onerror = () => { clearTimeout(timer); reject(new Error('Google could not be loaded.')); };
    document.head.append(script);
  }).catch(error => { scripts.delete(url); throw error; }));
  return scripts.get(url);
}

export async function readConfiguration() {
  const response = await fetch(new URL('./google-config.json', import.meta.url), {cache:'no-store', credentials:'omit', redirect:'error'});
  if (!response.ok) throw new Error('Google Drive connection has not been configured.');
  const cfg = await response.json();
  if (!/^[A-Za-z0-9.-]+\.apps\.googleusercontent\.com$/.test(cfg.clientId ?? '') ||
      !/^[A-Za-z0-9_-]{20,100}$/.test(cfg.browserKey ?? '') || !/^\d{6,20}$/.test(cfg.projectNumber ?? '')) {
    throw new Error('Google Drive connection has not been configured.');
  }
  return cfg;
}

export async function prepareGoogle() {
  await Promise.all([
    loadScript('https://accounts.google.com/gsi/client'),
    loadScript('https://apis.google.com/js/api.js'),
  ]);
  if (!globalThis.google?.picker) await new Promise((resolve, reject) => {
    globalThis.gapi.load('picker', {callback:resolve, onerror:reject, timeout:12000, ontimeout:reject});
  });
}

export function requestToken(cfg, prompt = 'select_account') {
  return new Promise((resolve, reject) => {
    const fail = () => reject(new Error('Google access was cancelled or declined.'));
    const oauth = globalThis.google.accounts.oauth2;
    const client = oauth.initTokenClient({client_id:cfg.clientId, scope:SCOPE, include_granted_scopes:false, error_callback:fail, callback: response => {
      if (response.error || !response.access_token || !oauth.hasGrantedAllScopes(response, SCOPE)) return fail();
      const ttl = Number(response.expires_in);
      if (!Number.isFinite(ttl) || ttl <= 0) return fail();
      resolve({token:response.access_token, expires:Date.now()+Math.min(ttl,3600)*1000});
    }});
    client.requestAccessToken({prompt});
  });
}

export function chooseSpreadsheet(cfg, token, signal) {
  return new Promise((resolve, reject) => {
    const picker = globalThis.google.picker;
    const view = new picker.DocsView(picker.ViewId.SPREADSHEETS).setMode(picker.DocsViewMode.LIST);
    let modal, finished=false;
    const end=(error,id)=>{
      if (finished) return;
      finished=true;
      signal?.removeEventListener('abort',abort);
      if(error) reject(error); else resolve(id);
    };
    const abort=()=>{
      end(new DOMException('File selection cancelled.','AbortError'));
      modal?.setVisible(false);
    };
    if(signal?.aborted) {abort();return;}
    const callback = data => {
      if (data[picker.Response.ACTION] === picker.Action.CANCEL) return end(new Error('No file selected.'));
      if (data[picker.Response.ACTION] !== picker.Action.PICKED) return;
      const item = data[picker.Response.DOCUMENTS]?.[0];
      const id = item?.[picker.Document.ID];
      if (typeof id !== 'string' || !ID.test(id)) return end(new Error('Choose a Google spreadsheet.'));
      end(undefined,id);
    };
    modal=new picker.PickerBuilder().addView(view).setOAuthToken(token).setDeveloperKey(cfg.browserKey)
      .setAppId(cfg.projectNumber).setOrigin(location.origin).setCallback(callback).build();
    signal?.addEventListener('abort',abort,{once:true});
    modal.setVisible(true);
  });
}

async function getSheets(id, suffix, params, session, signal) {
  if (!ID.test(id) || session.expires <= Date.now()) throw new Error('Google access expired. Reconnect to continue.');
  const query = new URLSearchParams(params);
  const response = await fetch(`${SHEETS}${encodeURIComponent(id)}${suffix}?${query}`, {
    method:'GET', headers:{Authorization:`Bearer ${session.token}`},
    cache:'no-store', credentials:'omit', redirect:'error', signal,
  });
  if (response.status===401) throw Object.assign(new Error('Google access ended. Reconnect to continue.'),{code:'SIGN_IN'});
  if ([403,404].includes(response.status)) throw Object.assign(new Error('This Google account cannot open the selected spreadsheet.'),{code:'NO_ACCESS'});
  if (!response.ok) throw new Error('Google Sheets did not load. Try again.');
  return response.json();
}

export function metadata(id, session, signal) {
  return getSheets(id, '', {fields:'properties(title),sheets(properties(title,hidden)' + ')'}, session, signal);
}

export function readSection(id, tab, session, signal, last='T250') {
  if (!/^[A-Z]{1,3}[1-9][0-9]{0,3}$/.test(last)) throw new Error('Invalid workbook range.');
  const range = `'${tab.replaceAll("'", "''")}'!A1:${last}`;
  return getSheets(id, `/values/${encodeURIComponent(range)}`, {valueRenderOption:'FORMATTED_VALUE'}, session, signal);
}

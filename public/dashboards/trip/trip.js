import {readConfiguration,prepareGoogle,requestToken,chooseSpreadsheet,metadata,readSection} from '../shared/drive-client.js';
import {shareSummary,SHEET as shareSheet} from './share.js';

const get = id => document.getElementById(id);
const ui = Object.fromEntries(['dashboard','gate','connect','status','workbook','source','tabs','content','lock'].map(id => [id,get(id)]));
const tabsFirst = ['Overview','Bookings & deadlines','Flights','Budget'];
let config, state, expireTimer;
let generation = 0;

function node(tag, text, cls) {
  const el = document.createElement(tag);
  if (text !== undefined) el.textContent = String(text);
  if (cls) el.className = cls;
  return el;
}

function reset(message='') {
  generation++;
  state?.controller?.abort();
  state = undefined;
  clearTimeout(expireTimer);
  ui.dashboard.hidden = true;
  ui.workbook.textContent = '';
  ui.source.removeAttribute('href');
  ui.tabs.replaceChildren();
  ui.content.replaceChildren();
  ui.gate.hidden = false;
  ui.connect.disabled = !config;
  ui.status.textContent = message;
}

function valueNode(value) {
  const text=String(value ?? '').trim();
  try {
    if (/^https:\/\/\S+$/i.test(text)) {
      const url=new URL(text);
      if (url.protocol === 'https:' && !url.username && !url.password) {
        const link=node('a', 'Open link');
        link.href=url.href; link.target='_blank'; link.rel='noopener noreferrer';
        return link;
      }
    }
  } catch { /* render as plain text */ }
  return node('span', text);
}

function renderSection(title, values) {
  const frag = document.createDocumentFragment();
  frag.append(node('h2',title,'section-title'));
  const content=Array.isArray(values) ? values.filter(r => Array.isArray(r) && r.some(v => String(v ?? '').trim())) : [];
  if (!content.length) {
    frag.append(node('p','No entries in this tab yet.','muted'));
    return frag;
  }
  const columns = ['Bookings & deadlines','Budget'].includes(title)
    ? content.findIndex(r => r.filter(v=>String(v??'').trim()).length>=3 && r.every(v=>typeof v==='string' && v.length<48))
    : -1;
  const headers = columns >= 0 ? content[columns] : [];
  const cards=node('div',undefined,'cards');
  const overviewPriority = r => /^packing$/i.test(String(r[0]??'').trim()) ? 0 : /^open\s*\|/i.test(String(r[0]??'').trim()) ? 1 : 2;
  const ordered = title === 'Overview' ? [...content].sort((a,b)=>overviewPriority(a)-overviewPriority(b)) : content;
  for (const [index,row] of ordered.entries()) {
    if (index===columns) continue;
    const fields=row.map((v,i)=>[i,v]).filter(pair=>String(pair[1]??'').trim());
    if (!fields.length) continue;
    const card=node('article',undefined,title==='Overview' && overviewPriority(row)<2?'item priority':'item');
    card.append(node('h3',fields[0][1]));
    for (const [i,val] of fields.slice(1)) {
      const line=node('div',undefined,'field');
      if (index>columns && headers[i]) line.append(node('div',headers[i],'field-label'));
      line.append(valueNode(val));
      card.append(line);
    }
    cards.append(card);
  }
  if (cards.childElementCount) frag.append(cards);
  else frag.append(node('p','No entries in this tab yet.','muted'));
  return frag;
}

async function show(tab) {
  if (!state) return;
  const target=state;
  target.controller?.abort();
  const controller=new AbortController();
  target.controller=controller;
  ui.tabs.querySelectorAll('button').forEach(button=>button.setAttribute('aria-pressed',String(button.textContent===tab)));
  ui.content.replaceChildren(node('p','Loading this section…','muted'));
  try {
    const flagged = tab==='Share summary';
    const data = flagged && !target.shareReady ? {} : await readSection(target.id,flagged?shareSheet:tab,target.session,controller.signal);
    if (state===target && !controller.signal.aborted) ui.content.replaceChildren(flagged ? shareSummary(data.values) : renderSection(tab,data.values));
  } catch(error) {
    if (state===target && !controller.signal.aborted) ui.content.replaceChildren(node('p',error.message,'status'));
  }
}

async function connect() {
  if (!config || ui.connect.disabled) return;
  const attempt=++generation;
  ui.connect.disabled=true;
  ui.status.textContent='Choose your Google account, then select the trip tracker.';
  try {
    const session=await requestToken(config);
    if (attempt!==generation) return;
    const id=await chooseSpreadsheet(config,session.token);
    if (attempt!==generation) return;
    const book=await metadata(id,session);
    if (attempt!==generation) return;
    const tabs=(book.sheets??[]).filter(s=>!s.properties?.hidden).map(s=>s.properties?.title);
    const fromGoogle=tabs.filter(t=>typeof t==='string' && t!==shareSheet && !/^archive(?:\b|\s)/i.test(t));
    if (!fromGoogle.includes('Overview') || !fromGoogle.includes('Bookings & deadlines')) throw new Error('That does not look like the trip tracker. Choose the trip tracker in Google Drive.');
    const labels=[...tabsFirst.filter(t=>fromGoogle.includes(t)),'Share summary',...fromGoogle.filter(t=>!tabsFirst.includes(t))];
    state={id,session,shareReady:tabs.includes(shareSheet)};
    expireTimer=setTimeout(()=>reset('Google access expired. Reconnect to continue.'),Math.max(0, session.expires-Date.now()));
    ui.workbook.textContent=book.properties?.title || 'Trip tracker';
    ui.source.href=`https://docs.google.com/spreadsheets/d/${id}/edit`;
    ui.tabs.replaceChildren(...labels.map(t=>{
      const button=node('button',t); button.type='button'; button.setAttribute('aria-pressed','false'); button.addEventListener('click',()=>void show(t)); return button;
    }));
    ui.gate.hidden=true;
    ui.dashboard.hidden=false;
    await show(labels[0]);
  } catch(error) {
    if (attempt===generation) reset(error.message || 'Could not open the tracker.');
  }
}

ui.connect.disabled=true;
ui.connect.addEventListener('click',()=>void connect());
ui.lock.addEventListener('click',()=>reset('Dashboard locked.'));
window.addEventListener('pagehide',()=>reset());
ui.status.textContent='Checking whether Google Drive is configured…';
try {
  config=await readConfiguration();
  await prepareGoogle();
  ui.status.textContent='';
  ui.connect.disabled=false;
} catch(error) {
  config=undefined;
  ui.status.textContent=error.message || 'Google Drive connection is unavailable.';
}

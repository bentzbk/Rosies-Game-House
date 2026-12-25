import {readConfiguration,prepareGoogle,requestToken,chooseSpreadsheet,metadata,readSection} from './drive-client.js';
import {trip} from '../trip/trip.js';

const boards=new Map([['trip',trip]]);
const root=new URL('../',import.meta.url);
const key='private-dashboards.workbook-choices.v1';
const validId=/^[A-Za-z0-9_-]{12,200}$/;
const ui=id=>document.getElementById(id);
const choices=new Map();
let remember=false, wasConnected=false, route='', config, googleError='', session, workbook, expiry, operation;
let epoch=0;

function savedChoices() {
  try {
    const saved=JSON.parse(localStorage.getItem(key)??'null');
    if (saved?.enabled!==true) return;
    remember=true;
    for (const name of boards.keys()) {
      const id=saved.files?.[name];
      if (typeof id==='string' && validId.test(id)) choices.set(name,id);
    }
  } catch { /* browser storage is optional */ }
}
function saveChoices() {
  try {
    if (remember) localStorage.setItem(key,JSON.stringify({enabled:true,files:Object.fromEntries(choices)}));
    else localStorage.removeItem(key);
    return true;
  } catch {return false;}
}
const active=()=>!!session && Date.now()<session.expires;
const board=()=>boards.get(route);
const status=(message='')=>{ui('status').textContent=message;};
const p=message=>Object.assign(document.createElement('p'),{textContent:message,className:'muted'});
function gate() {
  const target=board(), connected=active();
  ui('home-link').hidden=!target;
  ui('directory').hidden=!!target;
  ui('gate').hidden=!!workbook;
  ui('lock').hidden=!connected && !operation;
  ui('page-title').textContent=target?.title??'Dashboards';
  ui('page-description').textContent=target?.description??'Connect once, then move between available dashboards in this tab.';
  document.title=target?.title??'Dashboard Directory';
  ui('gate-kicker').textContent=connected?'GOOGLE DRIVE CONNECTED':'SIGN-IN REQUIRED';
  ui('gate-title').textContent=target?(connected?`Choose ${target.fileLabel}`:target.gateTitle):(connected?'Workspace connected':'Connect your workspace');
  ui('gate-description').textContent=target?'Only Google accounts with access to a spreadsheet can open it here.':'Your spreadsheet contents stay in Google Drive and are read into this browser when you open a dashboard.';
  ui('connect').textContent=connected?'Choose spreadsheet':wasConnected?'Reconnect Google Drive':'Connect Google Drive';
  ui('connect').hidden=connected && !target;
  ui('connect').disabled=!config || !!operation;
  ui('switch-account').hidden=!!operation || (!wasConnected && !connected);
  ui('switch-account').disabled=!config || !!operation;
  ui('remember').checked=remember;
}
function clear() {
  epoch++;
  operation?.abort(); workbook?.controller?.abort();
  operation=undefined; workbook=undefined;
  ui('dashboard').hidden=true;
  ui('workbook').textContent=''; ui('source').removeAttribute('href');
  ui('tabs').replaceChildren(); ui('content').replaceChildren();
}
function lock(message, focus=false) {
  clear(); clearTimeout(expiry); session=undefined;
  if (!remember) choices.clear();
  gate(); status(message);
  if (focus) ui('connect').focus();
}
function expire() {
  if (session && !active()) lock('Google access expired. Reconnect to continue.');
}
function begin() { operation=new AbortController(); gate(); return operation; }
function end(marker) { if (operation===marker) { operation=undefined; gate(); } }
async function section(label, choice) {
  const target=workbook;
  if (!target || !active()) { expire(); return; }
  target.controller?.abort();
  const controller=new AbortController(); target.controller=controller;
  ui('tabs').querySelectorAll('button').forEach(button=>button.setAttribute('aria-pressed',String(button.textContent===label)));
  ui('content').replaceChildren(p('Loading this section…'));
  const current=()=>target===workbook && !controller.signal.aborted && active();
  try {
    const read=async(tab,last='T250')=>{
      if (!target.tabs.includes(tab)) throw new Error('This section is not available.');
      return (await readSection(target.id,tab,target.session,controller.signal,last)).values??[];
    };
    const fragment=await target.board.render({label,choice,tabs:target.tabs,read,onChoose:value=>void section(label,value)});
    if (current()) ui('content').replaceChildren(fragment);
  } catch(error) {
    if (!current()) return;
    if (error.code==='SIGN_IN') lock('Google access ended. Reconnect to continue.');
    else if (error.code==='NO_ACCESS') {
      choices.delete(route); saveChoices(); clear(); gate(); status('This account cannot open the selected spreadsheet. Choose another.');
    } else ui('content').replaceChildren(p(error.message || 'Google Sheets did not load.'));
  }
}
async function openFile(pick=false) {
  const target=board(), address=route, auth=session;
  if (!target || !active() || operation) return;
  let id=pick?undefined:choices.get(address);
  if (!id && !pick) return;
  clear();
  const marker=begin(); const at=epoch;
  const current=()=>epoch===at && operation===marker && session===auth && active();
  try {
    if (pick) {status(`Choose ${target.fileLabel} in Google Drive.`); id=await chooseSpreadsheet(config,auth.token,marker.signal);}
    if (!current()) return;
    status('Opening the selected spreadsheet…');
    const book=await metadata(id,auth,marker.signal);
    if (!current()) return;
    const tabs=(book.sheets??[]).filter(row=>!row.properties?.hidden).map(row=>row.properties?.title).filter(t=>typeof t==='string');
    const labels=target.sections(tabs,book.properties?.title);
    if (!labels?.length) throw new Error(`That does not look like ${target.fileLabel}. Choose its spreadsheet in Google Drive.`);
    choices.set(address,id); saveChoices();
    workbook={id,session:auth,tabs,board:target};
    ui('workbook').textContent=book.properties?.title??'Private spreadsheet';
    ui('source').href=`https://docs.google.com/spreadsheets/d/${id}/edit`;
    ui('source').textContent=target.sourceLabel??'Open spreadsheet';
    ui('tabs').replaceChildren(...labels.map(label=>{
      const button=Object.assign(document.createElement('button'),{type:'button',textContent:label});
      button.addEventListener('click',()=>void section(label)); return button;
    }));
    ui('dashboard').hidden=false; status();
    void section(labels[0]);
  } catch(error) {
    if (!current()) return;
    if (error.code==='SIGN_IN') {lock('Google access ended. Reconnect to continue.');return;}
    if (error.code==='NO_ACCESS' && !pick) {choices.delete(address);saveChoices();}
    status(error.message||'Could not open the spreadsheet.');
  } finally {end(marker);}
}
async function connect(switching=false) {
  expire();
  if (!config || operation) return;
  if (switching) lock();
  else if (active()) {void openFile(true);return;}
  const marker=begin();
  status('Continue in the Google window.');
  try {
    const token=await requestToken(config,switching?'select_account':'');
    if (operation!==marker) return;
    session=token; wasConnected=true; status();
    expiry=setTimeout(expire,Math.max(1,session.expires-Date.now()+1));
    end(marker);
    if (board()) void openFile(!choices.has(route));
  } catch(error) {
    if (operation===marker) {wasConnected=true; status(error.message||'Google could not connect.');}
  } finally {end(marker);}
}
function navigate(destination,{push=false,focus=false}={}) {
  clear(); expire(); route=boards.has(destination)?destination:'';
  if (push) history.pushState(null,'',new URL(route?`${route}/`:'./',root));
  gate(); status(googleError);
  if (focus) ui('page-title').focus();
  if (board() && active() && choices.has(route)) void openFile();
}
function pathRoute() {return location.pathname.startsWith(root.pathname)?location.pathname.slice(root.pathname.length).split('/')[0]:'';}
function intercept(event,to) {
  if (event.button!==0||event.ctrlKey||event.altKey||event.metaKey||event.shiftKey) return;
  event.preventDefault(); if (route!==to) navigate(to,{push:true,focus:true});
}
savedChoices(); wasConnected=remember;
ui('home-link').href=root;
ui('trip-link').href=new URL('trip/',root);
ui('privacy-link').href=new URL('privacy/',root);
ui('home-link').addEventListener('click',event=>intercept(event,''));
ui('trip-link').addEventListener('click',event=>intercept(event,'trip'));
ui('connect').addEventListener('click',()=>void connect());
ui('switch-account').addEventListener('click',()=>void connect(true));
ui('change-file').addEventListener('click',()=>void openFile(true));
ui('lock').addEventListener('click',()=>lock('Workspace locked.',true));
ui('remember').addEventListener('change',()=>{
  remember=ui('remember').checked;
  if (!saveChoices()) {remember=false;ui('remember').checked=false;status('This browser did not let the workspace save file choices.');}
  else status(remember?'This browser will remember selected files.':'This browser will not remember file choices after you close this tab.');
});
window.addEventListener('popstate',()=>navigate(pathRoute(),{focus:true}));
window.addEventListener('pagehide',()=>lock());
window.addEventListener('pageshow',expire);
window.addEventListener('focus',expire);
document.addEventListener('visibilitychange',expire);
navigate(pathRoute());
status('Checking whether Google Drive is configured…');
try {const settings=await readConfiguration();await prepareGoogle();config=settings;gate();status();}
catch(error) {googleError=error.message||'Google Drive connection is unavailable.';gate();status(googleError);}

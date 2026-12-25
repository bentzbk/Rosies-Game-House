const HEADER=['Kind','Start date','End date','Place','From airport','To airport','Flight number','Public link'];
const SHEET='Share summary';
const dateFmt=new Intl.DateTimeFormat('en-GB',{weekday:'short',day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
const clean=v=>String(v??'').trim();
const make=(tag,text,cls)=>{const el=document.createElement(tag);if(text!==undefined)el.textContent=text;if(cls)el.className=cls;return el;};
const dateValue=value=>{
  if(!/^20\d\d-\d\d-\d\d$/.test(value)) return null;
  const result=new Date(`${value}T00:00:00Z`);
  return Number.isFinite(+result) && result.toISOString().slice(0,10)===value?result:null;
};
const airport=value=>/^[A-Z]{3}$/.test(value);
const flightNum=value=>/^[A-Z0-9]{2}\s?[0-9]{1,4}[A-Z]?$/.test(value)&&/[A-Z]/.test(value.slice(0,2));
const city=value=>/^[\p{L}\p{M}][\p{L}\p{M} .,'’()-]{1,57}$/u.test(value)&&!/\b(?:street|st\.|avenue|ave\.|suite|unit|apt\.|boulevard|highway|road|drive|court|lane|postcode|email)\b/i.test(value);

function publicLink(input,kind,flight){
  if(!input) return '';
  try {
    const u=new URL(input);
    if(u.protocol!=='https:'||u.username||u.password||u.port) return '';
    const host=u.hostname.toLowerCase();
    const path=u.pathname.replace(/\/$/,'');
    if(kind==='stay'&&['airbnb.com','www.airbnb.com'].includes(host)&&/^\/rooms\/[0-9]{4,20}$/.test(path)) return `https://www.airbnb.com${path}`;
    if(kind==='hotel'&&/^(?:[a-z0-9-]+\.)+[a-z]{2,20}$/.test(host)&&/^\/hotel-[a-z-]{3,90}$/.test(path)) return `https://${host}${path}/`;
    if(kind==='flight'&&['flightradar24.com','www.flightradar24.com'].includes(host)) {
      const number=flight.match(/^([A-Z0-9]{2})\s?0*([0-9]+[A-Z]?)$/);
      const allowedPaths=number?[`/data/flights/${flight.replaceAll(' ','').toLowerCase()}`,`/data/flights/${(number[1]+number[2]).toLowerCase()}`]:[];
      if(allowedPaths.includes(path.toLowerCase())) return `https://www.flightradar24.com${path.toLowerCase()}`;
    }
    if(kind==='flight'&&['flightaware.com','www.flightaware.com'].includes(host)) {
      const source=path.match(/^\/live\/flight\/([A-Z]{3})0*([0-9]{1,4}[A-Z]?)$/i);
      const expected=flight.match(/^[A-Z0-9]{2}\s?0*([0-9]{1,4}[A-Z]?)$/);
      if(source&&expected&&source[2].toUpperCase()===expected[1]) return `https://www.flightaware.com/live/flight/${source[1].toUpperCase()}${source[2].toUpperCase()}`;
    }
  } catch { /* invalid addresses stay out of the export */ }
  return '';
}

export function exportRows(values) {
  if(!Array.isArray(values)||!HEADER.every((h,i)=>h===clean(values[0]?.[i]))) return {entries:[],skipped:0,ready:false};
  let skipped=0;
  const entries=[];
  for(const row of values.slice(1)){
    const [type,startDate,endDate,place,origin,destination,flight,url]=HEADER.map((_,i)=>clean(row[i]));
    if(![type,startDate,endDate,place,origin,destination,flight,url].some(Boolean)) continue;
    const kind=type.toLowerCase();
    const start=dateValue(startDate);const end=endDate?dateValue(endDate):null;
    if(!start||(endDate&&(!end||end<start))||!['flight','stay','hotel','place'].includes(kind)){skipped++;continue;}
    if(kind==='flight'&&(!airport(origin)||!airport(destination)||!flightNum(flight))){skipped++;continue;}
    if(kind!=='flight'&&!city(place)){skipped++;continue;}
    const title=kind==='flight'?`${flight} · ${origin} → ${destination}`:['stay','hotel'].includes(kind)?`Stay · ${place}`:place;
    entries.push({key:entries.length,sort:+start,title,date:dateFmt.format(start)+(end&&+end!==+start?` – ${dateFmt.format(end)}`:''),url:publicLink(url,kind,flight),kind});
  }
  return {entries:entries.sort((a,b)=>a.sort-b.sort),skipped,ready:true};
}

export function shareSummary(values) {
  const frag=document.createDocumentFragment();
  frag.append(make('h2','Share trip summary','section-title'));
  const {entries,ready,skipped}=exportRows(values);
  if(!ready||!entries.length){frag.append(make('p','No shareable itinerary entries are ready yet. Your private tracker is not exported.','muted'));return frag;}
  frag.append(make('p','Choose what to include and review the exact text. Sharing uses your phone’s share menu and does not publish the itinerary.','muted blurb'));
  if(skipped) frag.append(make('p','Some entries were left out because they were incomplete or did not match the share format.','muted'));
  const list=make('div',undefined,'share-list');
  const status=make('p',undefined,'status'); status.setAttribute('role','status');
  const preview=make('textarea',undefined,'share-preview'); preview.readOnly=true;preview.rows=6;preview.setAttribute('aria-label','Share text preview');
  const toggle=make('button','Select all');const copy=make('button','Copy text');const share=make('button','Share…');const save=make('button','Download text');
  const controls=make('div',undefined,'share-actions');
  const checkboxes=new Map();
  for(const entry of entries){
    const label=make('label',undefined,'share-row');const input=make('input');input.type='checkbox';
    const text=make('span'); text.append(make('strong',entry.title),make('small',entry.date+(entry.url?' · Public link included':'')));
    label.append(input,text);list.append(label);checkboxes.set(entry.key,input);input.addEventListener('change',update);
  }
  function update(){
    const selected=entries.filter(entry=>checkboxes.get(entry.key).checked);
    preview.value=selected.length?`Trip summary\n\n${selected.map(r=>`${r.date} · ${r.title}${r.url?`\n${r.url}`:''}`).join('\n\n')}`:'';
    for(const button of [copy,share,save]) button.disabled=!selected.length;
    toggle.textContent=selected.length===entries.length?'Clear selection':'Select all';
    status.textContent='';
  }
  for(const button of [toggle,copy,share,save]) button.type='button';
  toggle.addEventListener('click',()=>{const next=toggle.textContent==='Select all'; for(const input of checkboxes.values())input.checked=next;update();});
  copy.addEventListener('click',async()=>{
    try {await navigator.clipboard.writeText(preview.value);status.textContent='Copied.';}
    catch {preview.focus();preview.select();status.textContent='Use your device’s Copy command to copy the selected text.';}
  });
  share.hidden=typeof navigator.share!=='function';
  share.addEventListener('click',async()=>{
    try {await navigator.share({text:preview.value});}
    catch(error){if(error.name!=='AbortError')status.textContent='Sharing was unavailable. Use Copy text or Download text.';}
  });
  save.addEventListener('click',()=>{
    const blob=new Blob([preview.value],{type:'text/plain;charset=utf-8'});
    const url=URL.createObjectURL(blob);const link=make('a');link.href=url;link.download='trip-summary.txt';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  });
  controls.append(copy,share,save);
  frag.append(toggle,list,make('h3','Share preview','group-title'),preview,controls,status);
  update();return frag;
}
export {SHEET};

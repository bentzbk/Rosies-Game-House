// Ben's own job search. This file is loaded only for Ben's two accounts and is deliberately kept out of the
// offline copy (app/build.mjs), so it is never fetched or kept on anyone else's device. The data itself lives
// in Firestore behind the jobsAccess allowlist; the database rules, not this page, decide who may read it.
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const LABEL={ready:"Ready",applied:"Applied",replied:"Replied",interview:"Interview",offer:"Offer",closed:"Closed",hold:"On hold"};
const ORDER=["interview","offer","replied","applied","ready","hold","closed"];
const link=u=>/^https:\/\/[^\s]+$/.test(String(u||""))?u:"";
function row(r){
  const packet=link(r.packet);
  return `<div class=row><b dir=auto>${esc(r.company)}</b><span class=t dir=auto>${esc(r.role)}${r.next?`<br><small>${esc(r.next)}</small>`:""}${r.note?`<br><small>${esc(r.note)}</small>`:""}${r.applied?`<br><small>Applied ${esc(r.applied)}</small>`:""}</span><span class=pill>${esc(LABEL[r.status]||r.status||"")}</span>${packet?`<a class=b href="${esc(packet)}" target=_blank rel=noopener>Packet</a>`:""}</div>`;
}
/** Fills el with the jobs list and returns a function that stops listening. */
export function mount(el,{db,F}){
  const {collection,onSnapshot,query}=F;
  el.innerHTML='<div class=card><p class=mu>Opening your jobs…</p></div>';
  return onSnapshot(query(collection(db,"jobs","home","rows")),s=>{
    const rows=s.docs.map(d=>({id:d.id,...d.data()}));
    rows.sort((a,b)=>ORDER.indexOf(a.status)-ORDER.indexOf(b.status)||String(b.updated||"").localeCompare(String(a.updated||"")));
    const open=rows.filter(r=>r.status!=="closed").length;
    const line=rows.length?`${rows.length} ${rows.length===1?"application":"applications"}${open!==rows.length?`, ${open} still open`:""}`:"Nothing here yet.";
    el.innerHTML=`<div class=cards><div class="card wide"><h2>Applications</h2><p class=mu>${esc(line)}</p>${rows.map(row).join("")}</div></div>`;
  },e=>{
    el.innerHTML=e.code==="permission-denied"?'<div class=card><p class=mu>Nothing here.</p></div>':'<div class=card><p class=err>Jobs could not be opened right now.</p></div>';
  });
}

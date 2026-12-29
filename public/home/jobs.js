// Ben's own job search. This file is loaded only for Ben's two accounts and is deliberately kept out of the
// offline copy (app/build.mjs), so it is never fetched or kept on anyone else's device. The data itself lives
// in Firestore behind the jobsAccess allowlist; the database rules, not this page, decide who may read it.
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const LABEL={ready:"Not applied",applied:"Applied",replied:"Replied",interview:"Interview",offer:"Offer",closed:"Closed",hold:"On hold"};
// A row that is not applied yet says where it stands, so "Ready" never stands in for "needs review" or "near miss".
const QUAL=["Needs review","Near miss","Reached out","Found, not reviewed","Shortlisted","Ready to apply"];
const ORDER=["interview","offer","replied","applied","ready","hold","closed"];
const CSS=`#jobs-slot .row{display:block;padding:10px 0}#jobs-slot .row .jhead{display:flex;align-items:baseline;gap:10px;justify-content:space-between}#jobs-slot .row .jhead b{font-size:17px;min-width:0}#jobs-slot .row .t{display:block;padding:2px 0 6px}#jobs-slot .row .b{align-self:flex-start}`;
const link=u=>/^https:\/\/[^\s]+$/.test(String(u||""))?u:"";
function row(r){
  const packet=link(r.packet);
  const qual=r.status==="ready"&&QUAL.includes(String(r.next||"").trim())?String(r.next).trim():"";
  const pill=qual||LABEL[r.status]||r.status||"";
  const next=qual?"":r.next;
  return `<div class=row><div class=jhead><b dir=auto>${esc(r.company)}</b><span class=pill>${esc(pill)}</span></div><span class=t dir=auto>${esc(r.role)}${next?`<br><small>${esc(next)}</small>`:""}${r.note?`<br><small>${esc(r.note)}</small>`:""}${r.applied?`<br><small>Applied ${esc(r.applied)}</small>`:""}</span>${packet?`<a class=b href="${esc(packet)}" target=_blank rel=noopener>Packet</a>`:""}</div>`;
}
/** Fills el with the jobs list and returns a function that stops listening. */
export function mount(el,{db,F}){
  if(!document.getElementById("jobs-css")){const st=document.createElement("style");st.id="jobs-css";st.textContent=CSS;document.head.append(st)}
  const {collection,onSnapshot,query}=F;
  el.innerHTML='<div class=card><p class=mu>Opening your jobs…</p></div>';
  return onSnapshot(query(collection(db,"jobs","home","rows")),s=>{
    const rows=s.docs.map(d=>({id:d.id,...d.data()}));
    rows.sort((a,b)=>ORDER.indexOf(a.status)-ORDER.indexOf(b.status)||String(b.updated||"").localeCompare(String(a.updated||"")));
    const open=rows.filter(r=>r.status!=="closed").length;
    // A row is an application only once it has an applied date, so the count never claims more than was really sent.
    const sent=rows.filter(r=>r.applied).length;
    const line=rows.length?`${rows.length} ${rows.length===1?"tracked role":"tracked roles"}${open!==rows.length?`, ${open} not closed`:""}${sent?` · ${sent} ${sent===1?"application":"applications"} sent`:""}`:"Nothing here yet.";
    el.innerHTML=`<div class=cards><div class="card wide"><h2>Roles</h2><p class=mu>${esc(line)}</p>${rows.map(row).join("")}</div></div>`;
  },e=>{
    el.innerHTML=e.code==="permission-denied"?'<div class=card><p class=mu>Nothing here.</p></div>':'<div class=card><p class=err>Jobs could not be opened right now.</p></div>';
  });
}

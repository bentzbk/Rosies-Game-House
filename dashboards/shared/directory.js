const approved = new Map([['finance','Finance Dashboard'],['jobs','Jobs Dashboard']]);
for(const card of document.querySelectorAll('[data-await]')){
  const kind=card.dataset.await;
  const link=card.querySelector('a.open-label');
  if(!approved.has(kind)||!link) continue;
  try {
    const response=await fetch(new URL(`./${kind}/`,document.baseURI),{method:'GET',cache:'no-store',credentials:'omit',redirect:'error'});
    if(!response.ok||!response.headers.get('content-type')?.includes('text/html'))continue;
    const html=await response.text();
    if(!html.includes(`<title>${approved.get(kind)}</title>`))continue;
    card.querySelector('.availability').hidden=true;
    link.hidden=false;
  } catch { /* An unreleased page should not have a broken link. */ }
}

// The language of the dashboards' first page: the house's choice (gh-lang), else the browser's. The page is written in English, with the Hebrew beside it in data-he.
// A file of its own because the page's security policy allows no script inside the page. The finance page doesn't use it and stays in English.
(()=>{
  const pick=()=>{let l=null;try{l=localStorage.getItem('gh-lang')}catch{/* no storage */}return l==='he'||l==='en'?l:/^(he|iw)\b/i.test(navigator.language||'')?'he':'en'};
  const now=pick(),html=document.documentElement;
  html.lang=now;html.dir=now==='he'?'rtl':'ltr';
  addEventListener('storage',e=>{if((e.key==='gh-lang'||e.key===null)&&pick()!==now)location.reload()});
  if(now==='he')document.addEventListener('DOMContentLoaded',()=>{
    document.title='דשבורדים';
    for(const el of document.querySelectorAll('[data-he]'))el.textContent=el.dataset.he;
    for(const el of document.querySelectorAll('[data-he-label]'))el.setAttribute('aria-label',el.dataset.heLabel);
  });
})();

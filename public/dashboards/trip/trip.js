import {shareSummary,SHEET as shareSheet} from './share.js';

const tabsFirst = ['Overview','Bookings & deadlines','Flights','Budget'];

function node(tag, text, cls) {
  const el = document.createElement(tag);
  if (text !== undefined) el.textContent = String(text);
  if (cls) el.className = cls;
  return el;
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

export const trip = {
  title: 'Trip Dashboard', description: 'Plans, bookings, tasks and budget in one place.',
  gateTitle: 'Open your private tracker', fileLabel: 'your trip tracker', sourceLabel: 'Open tracker',
  sections(tabs) {
    const fromGoogle=tabs.filter(t=>t!==shareSheet && !/^archive(?:\b|\s)/i.test(t));
    if (!fromGoogle.includes('Overview') || !fromGoogle.includes('Bookings & deadlines')) return null;
    return [...tabsFirst.filter(t=>fromGoogle.includes(t)), 'Share summary', ...fromGoogle.filter(t=>!tabsFirst.includes(t))];
  },
  async render({label,tabs,read}) {
    if (label==='Share summary') return shareSummary(tabs.includes(shareSheet)?await read(shareSheet):undefined);
    return renderSection(label,await read(label));
  },
};

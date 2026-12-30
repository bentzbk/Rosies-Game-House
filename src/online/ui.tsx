import React, { useState } from 'react';
import { t } from '../shared/kidsMode';
import { linkTo } from './api';

/** The look of the online pages: the map's own panels and buttons, with text that is easy to read on a phone. */
export function Page({ title, onBack, back = t('MAP', 'מפה'), plain = false, children }: { title: string; onBack?: () => void; back?: string; /** Without the bar at the bottom: nobody is in the house yet. */ plain?: boolean; children: React.ReactNode }) {
  return (
    <div {...(plain || !onBack ? {} : { 'data-gh-bar': '' })} className="gb-screen fixed inset-0 overflow-y-auto font-pixel text-[17px] leading-snug select-text">
      <div className="w-full max-w-[460px] mx-auto px-3 pt-2 pb-28 flex flex-col gap-3">
        {title && (
          <header className="flex items-center gap-3">
            {onBack && <button onClick={onBack} className={`font-arcade ${t('text-[9px]', 'text-[14px]')} px-2 min-h-11 shrink-0 bg-[#2a3570] text-[#faf6e6] border-2 border-[#faf6e6]`}>{t('◀', '▶')} {back}</button>}
            <h1 className={`font-arcade ${t('text-[12px]', 'text-[18px]')} leading-relaxed`}>{title}</h1>
          </header>
        )}
        {children}
      </div>
    </div>
  );
}
export const Panel = ({ children, className = '' }: { children: React.ReactNode; className?: string }) => <section className={`gb-panel p-3 flex flex-col gap-3 ${className}`}>{children}</section>;

export function Btn({ on = false, main = false, className = '', ...p }: React.ButtonHTMLAttributes<HTMLButtonElement> & { on?: boolean; main?: boolean }) {
  return <button type="button" {...p} className={`gb-btn min-h-11 px-3 py-2 font-pixel text-[17px] disabled:opacity-50 ${className}`} style={on ? { background: '#2a3570', color: '#faf6e6' } : main ? { background: '#f0c040' } : undefined} />;
}
/** One of a few choices. */
export function Pick<T extends string | number>({ label, value, options, onPick }: { label: string; value: T; options: [T, string][]; onPick: (v: T) => void }) {
  return (
    <div role="group" aria-label={label}>
      <div className="mb-1 opacity-80 text-[15px]">{label}</div>
      <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${options.length > 3 ? 2 : options.length}, minmax(0, 1fr))` }}>
        {options.map(([v, text]) => <Btn key={v} on={v === value} aria-pressed={v === value} onClick={() => onPick(v)} className="text-[15px]">{text}</Btn>)}
      </div>
    </div>
  );
}
/** The small heading of a panel. */
export const Head = ({ children }: { children: React.ReactNode }) => <h2 className={`font-arcade ${t('text-[10px]', 'text-[15px]')}`}>{children}</h2>;
export const Oops = ({ children }: { children?: React.ReactNode }) => (children ? <p role="alert" className="text-[#b02a4a] text-[16px]">{children}</p> : null);

export const WhatsApp = ({ text, link, label }: { text: string; link: string; label: string }) => (
  <a href={`https://wa.me/?text=${encodeURIComponent(`${text} ${link}`)}`} target="_blank" rel="noopener noreferrer" className="gb-btn min-h-11 px-3 py-2 text-center font-pixel text-[17px]" style={{ background: '#7ee787', color: '#1c1a30' }}>{label}</a>
);

/** Ways to get a game's link to someone. */
export function ShareLink({ id, hash = `#/t/${id}`, text, label = t('Send on WhatsApp', 'שליחה בוואטסאפ') }: { id?: string; hash?: string; text: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  const link = linkTo(hash);
  const copy = async () => {
    try { await navigator.clipboard.writeText(link); setCopied(true); window.setTimeout(() => setCopied(false), 2500); } catch { window.prompt(t('Copy this link:', 'אפשר להעתיק את הקישור:'), link); }
  };
  const more = typeof navigator !== 'undefined' && typeof navigator.share === 'function';
  return (
    <div className="flex flex-col gap-2">
      <WhatsApp text={text} link={link} label={label} />
      <div className="flex gap-2">
        <Btn className="flex-1" onClick={() => void copy()}>{copied ? t('Copied', 'הועתק') : t('Copy link', 'העתקת קישור')}</Btn>
        {more && <Btn className="flex-1" onClick={() => void navigator.share({ text, url: link }).catch(() => {})}>{t('Other apps', 'אפליקציות אחרות')}</Btn>}
      </div>
    </div>
  );
}

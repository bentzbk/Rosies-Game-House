import React from 'react';
import { t } from './kidsMode';

/**
 * Standard "back to the map" button. Every game renders one somewhere always reachable
 * (usually top-left). Restyle via className to fit the game's look, but keep the label.
 */
export function ExitButton({ onExit, className = '', label }: { onExit: () => void; className?: string; label?: string }) {
  return (
    <button
      onClick={onExit}
      aria-label={label ?? t('Back to the map', 'חזרה למפה')}
      className={`font-arcade ${t('text-[9px]', 'text-[11px]')} px-2 py-1.5 bg-[#2a3570] text-[#faf6e6] border-2 border-[#faf6e6] active:translate-y-[1px] ${className}`}
    >
      {t('◀', '▶')} {label ?? t('MAP', 'מפה')}
    </button>
  );
}
'use client';

import { useEffect, useState } from 'react';
import { PolarField, type Hemisphere } from './PolarField';
import { useElegant } from '../lib/elegant';
import { useI18n } from '../i18n/I18n';
import { INTL_TAG } from '../i18n/config';

const HEMI_KEY = 'pl.elegant.hemi';

/**
 * The polar oval with its controls (Elegant Mode): hemisphere, how the oval is drawn, and where the numbers
 * come from (model, observation and forecast times, and how long the forecast holds).
 */
export function PolarPanel({ grid, observed, forecast, marker, max }: {
  grid: Uint8Array | null; observed: number | null; forecast: number | null;
  marker?: { name: string; lat: number; lon: number } | null; max?: number;
}) {
  const { t, locale } = useI18n();
  const { ovalMode, setOvalMode } = useElegant();
  const [hemi, setHemi] = useState<Hemisphere>('north');
  useEffect(() => {
    try {
      const v = localStorage.getItem(HEMI_KEY);
      if (v === 'north' || v === 'south') { setHemi(v); return; }
    } catch { /* storage unavailable */ }
    if (marker && marker.lat < 0) setHemi('south');
  }, [marker]);
  const choose = (h: Hemisphere) => { setHemi(h); try { localStorage.setItem(HEMI_KEY, h); } catch { /* storage unavailable */ } };
  const utc = (ms: number) => new Date(ms).toLocaleTimeString(INTL_TAG[locale], { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'UTC' });
  return (
    <div className="polar-panel">
      <div className="polar-controls">
        <div className="seg" role="radiogroup" aria-label={t('elegant.hemisphere')}>
          {(['north', 'south'] as const).map(h => (
            <button key={h} type="button" className="btn" role="radio" aria-checked={hemi === h} onClick={() => choose(h)}>{t(h === 'north' ? 'elegant.north' : 'elegant.south')}</button>
          ))}
        </div>
        <div className="seg" role="radiogroup" aria-label={t('elegant.display')}>
          {(['field', 'contours', 'points'] as const).map(m => (
            <button key={m} type="button" className="btn" role="radio" aria-checked={ovalMode === m} onClick={() => setOvalMode(m)}>{t(`elegant.mode.${m}`)}</button>
          ))}
        </div>
      </div>
      <PolarField grid={grid} hemisphere={hemi} mode={ovalMode} time={forecast ?? Date.now()} marker={marker} max={max} />
      <p className="polar-provenance mono">
        {t('elegant.provenance', { observed: observed ? utc(observed) : '—', forecast: forecast ? utc(forecast) : '—' })}
        <br />{t('elegant.validity')}
      </p>
    </div>
  );
}

/** The polar panel on the live forecast (the Now page): fetches the current OVATION grid itself. */
export function LivePolarPanel({ marker, max }: { marker?: { name: string; lat: number; lon: number } | null; max?: number }) {
  const [g, setG] = useState<{ grid: Uint8Array; observed: number | null; forecast: number | null } | null>(null);
  useEffect(() => {
    let live = true;
    fetch('/api/oval').then(r => (r.ok ? r.json() : null)).then((j: { data: string; observed: number | null; forecast: number | null } | null) => {
      if (live && j) setG({ grid: Uint8Array.from(atob(j.data), ch => ch.charCodeAt(0)), observed: j.observed, forecast: j.forecast });
    }).catch(() => {});
    return () => { live = false; };
  }, []);
  return <PolarPanel grid={g?.grid ?? null} observed={g?.observed ?? null} forecast={g?.forecast ?? null} marker={marker} max={max} />;
}

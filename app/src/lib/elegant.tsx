'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { CE, ENTITLEMENTS, PALETTE, type Palette } from '../data';
import { useStore } from '../store';
import { useAuth } from './auth';

/**
 * Elegant Mode (an experiment, Chaser only): a restrained, instrument-like look for the data — an emerald
 * aurora scale with fine contours, a polar view of the oval, compact telemetry and quieter cards
 * (html.elegant). Switched on under You › Settings and remembered on this device; it only takes effect
 * while the member is on Chaser.
 */
export type OvalMode = 'field' | 'contours' | 'points';
export const ELEGANT_KEY = 'pl.elegant';
const MODE_KEY = 'pl.elegant.oval';
/** Earlier switch on the map's layer list (#311), read once so nobody loses their choice. */
const OLD_KEY = 'pl.map.elegant';
export const ELEGANT_CLASS = 'elegant';
/** Run before the page paints (see layout), so a saved "on" doesn't flash the standard look first. */
export const ELEGANT_BOOT = `try{if(localStorage.getItem('${ELEGANT_KEY}')==='1')document.documentElement.classList.add('${ELEGANT_CLASS}')}catch(e){}`;

interface Ctx {
  /** The member's plan includes it. */
  available: boolean;
  /** The saved choice (whatever the plan). */
  setting: boolean;
  /** In effect now: chosen and available. */
  on: boolean;
  set: (on: boolean) => void;
  ovalMode: OvalMode;
  setOvalMode: (m: OvalMode) => void;
}
const ElegantCtx = createContext<Ctx | null>(null);

export function ElegantModeProvider({ children }: { children: ReactNode }) {
  const { planIndex } = useStore();
  const auth = useAuth();
  const available = planIndex >= ENTITLEMENTS.elegantMap;
  const [setting, setSetting] = useState(false);
  const [ovalMode, setMode] = useState<OvalMode>('field');
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    try {
      let v = localStorage.getItem(ELEGANT_KEY);
      if (v === null && localStorage.getItem(OLD_KEY) === '1') { v = '1'; localStorage.setItem(ELEGANT_KEY, '1'); }
      setSetting(v === '1');
      const m = localStorage.getItem(MODE_KEY);
      if (m === 'contours' || m === 'points') setMode(m);
    } catch { /* storage unavailable */ }
    setLoaded(true);
  }, []);
  const on = setting && available;
  // Wait for the plan to be known before taking the boot script's class away, so Chaser members don't flicker.
  const settled = loaded && (!auth.configured || auth.ready) && (!auth.user || !!auth.profile);
  useEffect(() => { if (settled) document.documentElement.classList.toggle(ELEGANT_CLASS, on); }, [on, settled]);
  const set = useCallback((v: boolean) => {
    setSetting(v);
    try { localStorage.setItem(ELEGANT_KEY, v ? '1' : '0'); } catch { /* storage unavailable */ }
  }, []);
  const setOvalMode = useCallback((m: OvalMode) => {
    setMode(m);
    try { localStorage.setItem(MODE_KEY, m); } catch { /* storage unavailable */ }
  }, []);
  const value = useMemo<Ctx>(() => ({ available, setting, on, set, ovalMode, setOvalMode }), [available, setting, on, set, ovalMode, setOvalMode]);
  return <ElegantCtx.Provider value={value}>{children}</ElegantCtx.Provider>;
}

export function useElegant(): Ctx {
  const v = useContext(ElegantCtx);
  if (!v) throw new Error('useElegant must be used inside ElegantModeProvider');
  return v;
}

/** The chart and card colours for the current mode (standard, or Elegant Mode's quieter set). */
export function usePalette(): Palette {
  const v = useContext(ElegantCtx);
  return v?.on ? CE : PALETTE;
}

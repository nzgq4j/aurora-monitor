'use client';

import { useEffect } from 'react';

/** How long the loading screen stays at least (ms from the start of the page load), so it never just flickers. */
const MIN_MS = 1400;
/** And at least this long once the page is up: in the app the native launch screen covers it until then. */
const AFTER_MS = 1500;

/**
 * Fades the loading screen (LaunchScreen) out once the page is ready, and remembers for this app session
 * that it has been shown. Nothing to do when it isn't showing (the website, or later pages in the app).
 */
export function LaunchDone() {
  useEffect(() => {
    const html = document.documentElement;
    if (!html.classList.contains('launching')) return;
    try { sessionStorage.setItem('pl.launched', '1'); } catch { /* storage unavailable */ }
    // ?launch=hold keeps it on screen (a preview for checking the design).
    if (/[?&]launch=hold\b/.test(window.location.search)) return;
    const wait = Math.max(AFTER_MS, MIN_MS - performance.now());
    let t2: ReturnType<typeof setTimeout>;
    const t1 = setTimeout(() => {
      html.classList.add('launch-out');
      t2 = setTimeout(() => html.classList.remove('launching', 'launch-out'), 500);
    }, wait);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, []);
  return null;
}

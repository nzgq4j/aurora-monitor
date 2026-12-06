'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';

export type Preview = { kind: string; title: string; text: string; cta: string };

const OPEN_DELAY = 220, CLOSE_DELAY = 180;

/**
 * Preview cards for the cross-links in a Learn article (other articles, glossary terms, app views): on hover
 * or keyboard focus a card shows the destination's title and a summary with a link; on touch screens the first
 * tap opens the card and the link in it (or a second tap) goes there. Escape or a tap elsewhere closes it.
 */
export function LinkPreviews({ previews }: { previews: Record<string, Preview> }) {
  const [open, setOpen] = useState<{ href: string; x: number; y: number; above: boolean } | null>(null);
  const card = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const current = useRef<HTMLAnchorElement | null>(null);

  useEffect(() => {
    const root = document.querySelector('.learn-body');
    if (!root) return;
    const linkOf = (t: EventTarget | null) => {
      const a = (t as Element | null)?.closest?.('a') as HTMLAnchorElement | null;
      return a && root.contains(a) && previews[a.getAttribute('href') ?? ''] ? a : null;
    };
    const show = (a: HTMLAnchorElement) => {
      const r = a.getBoundingClientRect();
      const above = r.bottom + 220 > window.innerHeight && r.top > 240;
      current.current = a;
      setOpen({ href: a.getAttribute('href')!, x: Math.min(Math.max(r.left + r.width / 2, 170), window.innerWidth - 170), y: above ? r.top : r.bottom, above });
    };
    const clear = () => { if (timer.current) clearTimeout(timer.current); timer.current = null; };
    const later = (fn: () => void, ms: number) => { clear(); timer.current = setTimeout(fn, ms); };
    const over = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      const a = linkOf(e.target);
      if (a) later(() => show(a), OPEN_DELAY);
    };
    const out = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' || !linkOf(e.target)) return;
      if (card.current?.contains(e.relatedTarget as Node)) return;
      later(() => setOpen(null), CLOSE_DELAY);
    };
    const focus = (e: FocusEvent) => { const a = linkOf(e.target); if (a && (a as Element).matches(':focus-visible')) show(a); };
    const blur = (e: FocusEvent) => { if (!card.current?.contains(e.relatedTarget as Node)) later(() => setOpen(null), CLOSE_DELAY); };
    // Touch: first tap on a link opens its card instead of navigating.
    const click = (e: MouseEvent) => {
      const a = linkOf(e.target);
      const touch = (e as PointerEvent).pointerType === 'touch' || window.matchMedia('(hover: none)').matches;
      if (!a || !touch) return;
      if (current.current === a && card.current) return; // second tap: follow the link
      e.preventDefault();
      show(a);
    };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(null); };
    const away = (e: PointerEvent) => {
      if (card.current?.contains(e.target as Node) || linkOf(e.target)) return;
      current.current = null; setOpen(null);
    };
    const scroll = () => { current.current = null; setOpen(null); };
    root.addEventListener('pointerover', over as EventListener);
    root.addEventListener('pointerout', out as EventListener);
    root.addEventListener('focusin', focus as EventListener);
    root.addEventListener('focusout', blur as EventListener);
    root.addEventListener('click', click as EventListener);
    document.addEventListener('keydown', key);
    document.addEventListener('pointerdown', away);
    window.addEventListener('scroll', scroll, { passive: true });
    return () => {
      clear();
      root.removeEventListener('pointerover', over as EventListener);
      root.removeEventListener('pointerout', out as EventListener);
      root.removeEventListener('focusin', focus as EventListener);
      root.removeEventListener('focusout', blur as EventListener);
      root.removeEventListener('click', click as EventListener);
      document.removeEventListener('keydown', key);
      document.removeEventListener('pointerdown', away);
      window.removeEventListener('scroll', scroll);
    };
  }, [previews]);

  if (!open) return null;
  const p = previews[open.href];
  return (
    <div ref={card} className={'learn-pop' + (open.above ? ' above' : '')} role="dialog" aria-label={p.title}
      style={{ left: open.x, top: open.above ? undefined : open.y + 10, bottom: open.above ? window.innerHeight - open.y + 10 : undefined }}
      onPointerEnter={() => { if (timer.current) clearTimeout(timer.current); }}
      onPointerLeave={e => { if (e.pointerType === 'mouse') timer.current = setTimeout(() => setOpen(null), CLOSE_DELAY); }}>
      <span className="learn-pop-kind mono">{p.kind}</span>
      <b className="learn-pop-title">{p.title}</b>
      <p className="learn-pop-text">{p.text}</p>
      <Link href={open.href} className="learn-pop-cta" onClick={() => setOpen(null)}>{p.cta} →</Link>
    </div>
  );
}

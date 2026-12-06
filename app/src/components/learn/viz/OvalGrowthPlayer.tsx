'use client';

import { useEffect, useState } from 'react';
import { gScale } from './geomag';
import s from './OvalGrowth.module.css';

export interface OvalLabel { name: string; x: number; y: number; anchor: 'start' | 'end' }

const NOTE: Record<number, string> = {
  1: 'A narrow, faint ring around the magnetic pole. Its night side crosses Iceland, where aurora can still appear on quiet nights.',
  2: 'Still quiet: a slightly larger, faint ring, its night side over Iceland and the Norwegian Sea.',
  3: 'The ring brightens and widens; its night side covers Iceland and northern Scandinavia.',
  4: 'Active conditions: a broader, brighter band over northern Scandinavia, reaching toward the Faroes.',
  5: 'Minor storm (G1): the night side reaches the Faroes, southern Norway and northern Scotland.',
  6: 'Moderate storm (G2): the oval expands over Scotland and southern Scandinavia and brightens.',
  7: 'Strong storm (G3): a wide, bright band over the British Isles and southern Scandinavia, approaching northern Germany.',
  8: 'Severe storm (G4): the oval covers the British Isles and the Baltic and reaches toward northern Germany and southern Canada.',
  9: 'Extreme storm (G5): the widest, brightest oval, reaching central Europe and southern Canada; real storms this strong often push aurora further still.',
};

/** V5.3 (client part): step or play through the pre-rendered Kp 1–9 oval layers. */
export function OvalGrowthPlayer({ base, layers, kps, side, labels }: { base: string; layers: string[]; kps: number[]; side: number; labels: OvalLabel[] }) {
  const [i, setI] = useState(4); // Kp 5 by default (the server-rendered state)
  const [playing, setPlaying] = useState(false);
  const kp = kps[i];

  useEffect(() => {
    if (!playing) return;
    const id = setTimeout(() => {
      if (i >= kps.length - 1) setPlaying(false);
      else setI(i + 1);
    }, 900);
    return () => clearTimeout(id);
  }, [playing, i, kps.length]);

  const go = (n: number) => { setPlaying(false); setI(Math.max(0, Math.min(kps.length - 1, n))); };
  const play = () => {
    if (playing) { setPlaying(false); return; }
    if (i >= kps.length - 1) setI(0);
    setPlaying(true);
  };

  return (
    <div className={`lv ${s.root}`}>
      <div className={s.stage}>
        <div className={s.base} dangerouslySetInnerHTML={{ __html: base }} />
        <svg className={s.over} viewBox={`0 0 ${side} ${side}`} role="img" aria-label={`Modelled auroral oval at Kp ${kp}, seen from above the Arctic`}>
          {layers.map((href, j) => (
            <image key={j} href={href} x={0} y={0} width={side} height={side} preserveAspectRatio="none" className={s.layer} style={{ opacity: j === i ? 1 : 0 }} />
          ))}
          {labels.map(l => (
            <g key={l.name}>
              <circle cx={l.x} cy={l.y} r={4} className={s.dot} />
              <text x={l.x + (l.anchor === 'start' ? 9 : -9)} y={l.y + 5} textAnchor={l.anchor} className={s.place}>{l.name}</text>
            </g>
          ))}
          <text x={side - 18} y={side - 20} textAnchor="end" className={s.stamp}>00:00 UT · 21 Dec</text>
          <text x={18} y={side - 20} className={s.stamp}>Modelled</text>
        </svg>
        <div className={s.badge} aria-hidden="true"><b>Kp {kp}</b><span>{gScale(kp)}</span></div>
      </div>

      <div className={s.controls}>
        <button type="button" className={s.btn} onClick={play} aria-pressed={playing} aria-label={playing ? 'Pause' : 'Play from Kp 1 to Kp 9'}>
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
            {playing ? <path d="M7 5h3v14H7zM14 5h3v14h-3z" fill="currentColor" /> : <path d="M7 4.5v15l12-7.5-12-7.5Z" fill="currentColor" />}
          </svg>
        </button>
        <button type="button" className={s.btn} onClick={() => go(i - 1)} disabled={i === 0} aria-label="Lower Kp">−</button>
        <label className={s.slider}>
          <span className={s.sr}>Kp level</span>
          <input type="range" min={0} max={kps.length - 1} step={1} value={i} aria-valuetext={`Kp ${kp}, ${gScale(kp)}`}
            onChange={e => go(+e.target.value)} />
          <span className={s.ticks} aria-hidden="true">{kps.map(k => <span key={k} className={k === kp ? s.on : undefined}>{k}</span>)}</span>
        </label>
        <button type="button" className={s.btn} onClick={() => go(i + 1)} disabled={i === kps.length - 1} aria-label="Higher Kp">+</button>
      </div>

      <p className={s.note} aria-live="polite"><b>Kp {kp}:</b> {NOTE[kp]}</p>
      <p className={s.fine}>Modelled oval (Feldstein–Starkov statistical model) as used on Polar Lights share cards; real displays vary. Colours show the modelled chance of aurora, from green (low) through yellow to red (high).</p>
    </div>
  );
}

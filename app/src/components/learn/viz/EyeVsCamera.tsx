'use client';

import { useId, useState } from 'react';
import s from './EyeVsCamera.module.css';

/**
 * V14.3: eye versus camera. One illustrated scene (an auroral arc with rays over hills and trees), drawn twice:
 * as the eye typically sees a moderate display (faint, grey-white to pale green, low contrast, few stars) and as
 * a long exposure records it (vivid green with red and purple tops, many stars). A comparison slider reveals
 * one over the other. Illustration only.
 */
const W = 800, H = 450, HORIZON = 352;

// Deterministic pseudo-random numbers, so the server and client draw the same scene.
function rng(seed: number) {
  let x = seed;
  return () => { x = (x * 1664525 + 1013904223) % 4294967296; return x / 4294967296; };
}
const r = rng(7);
const q = (n: number) => Math.round(n * 100) / 100; // fixed precision: trig results can differ in the last bits between engines
const STARS = Array.from({ length: 170 }, () => ({ x: q(r() * W), y: q(r() * (HORIZON - 20)), s: q(r()) }));
const arcY = (x: number) => 292 - 112 * Math.sin((Math.PI * (x + 60)) / (W + 120));
const RAYS = Array.from({ length: 120 }, (_, i) => {
  const x = 6 + (i / 119) * (W - 12) + (r() - 0.5) * 8;
  return { x: q(x), y: q(arcY(x)), h: q(70 + r() * 120 + (r() > 0.85 ? 60 : 0)), w: q(8 + r() * 12), o: q(0.3 + r() * 0.5) };
});
const ARC = Array.from({ length: 41 }, (_, i) => { const x = (i / 40) * W; return `${i ? 'L' : 'M'}${x.toFixed(1)} ${q(arcY(x) + 4)}`; }).join('');
const HILLS = `M0 ${HORIZON} L0 330 C60 316 110 300 170 312 C230 324 270 296 330 300 C400 305 430 326 500 322 C570 318 610 296 680 304 C730 310 770 322 800 318 L800 ${HORIZON} Z`;
const TREES = Array.from({ length: 26 }, (_, i) => {
  const x = i * 32 + (r() - 0.5) * 14, h = 28 + r() * 46, w = h * 0.36, b = H - 52 + r() * 8;
  return `M${x.toFixed(1)} ${(b - h).toFixed(1)}L${(x - w).toFixed(1)} ${b.toFixed(1)}L${(x + w).toFixed(1)} ${b.toFixed(1)}Z`;
}).join('');

function Scene({ cam, gid }: { cam: boolean; gid: string }) {
  const p = `${gid}${cam ? 'c' : 'e'}`;
  return (
    <g>
      <defs>
        <linearGradient id={`${p}sky`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={cam ? '#050a1c' : '#07080a'} />
          <stop offset="100%" stopColor={cam ? '#0c1d2a' : '#121416'} />
        </linearGradient>
        <linearGradient id={`${p}ray`} x1="0" y1="1" x2="0" y2="0">
          {cam ? <>
            <stop offset="0%" stopColor="#7dff5a" stopOpacity="0" />
            <stop offset="6%" stopColor="#7dff5a" stopOpacity="1" />
            <stop offset="45%" stopColor="#3dff6e" stopOpacity="0.85" />
            <stop offset="72%" stopColor="#c05cff" stopOpacity="0.55" />
            <stop offset="100%" stopColor="#ff4f7a" stopOpacity="0" />
          </> : <>
            <stop offset="0%" stopColor="#d8e6da" stopOpacity="0" />
            <stop offset="8%" stopColor="#d8e6da" stopOpacity="0.34" />
            <stop offset="55%" stopColor="#c9d3cc" stopOpacity="0.14" />
            <stop offset="100%" stopColor="#c9d3cc" stopOpacity="0" />
          </>}
        </linearGradient>
        <radialGradient id={`${p}glow`} cx="50%" cy="100%" r="80%">
          <stop offset="0%" stopColor={cam ? '#3dff6e' : '#cfdcd2'} stopOpacity={cam ? 0.32 : 0.08} />
          <stop offset="100%" stopColor={cam ? '#3dff6e' : '#cfdcd2'} stopOpacity="0" />
        </radialGradient>
        <filter id={`${p}blur`} x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation={cam ? 3.2 : 4.5} /></filter>
      </defs>
      <rect width={W} height={H} fill={`url(#${p}sky)`} />
      {STARS.filter((_, i) => cam || i % 4 === 0).map((st, i) => (
        <circle key={i} cx={st.x} cy={st.y} r={cam ? 0.6 + st.s * 1.1 : 0.7 + st.s * 0.6} fill="#fff" opacity={cam ? 0.45 + st.s * 0.55 : 0.25 + st.s * 0.35} />
      ))}
      <ellipse cx={W / 2} cy={HORIZON} rx={W * 0.62} ry={170} fill={`url(#${p}glow)`} />
      <g filter={`url(#${p}blur)`}>
        <path d={ARC} fill="none" stroke={cam ? '#6dff4f' : '#dfe8e1'} strokeWidth={18} strokeOpacity={cam ? 0.75 : 0.22} />
        {RAYS.map((ray, i) => (
          <rect key={i} x={ray.x - ray.w / 2} y={ray.y - ray.h} width={ray.w} height={ray.h + 14} fill={`url(#${p}ray)`} opacity={cam ? ray.o : ray.o * 0.8} />
        ))}
      </g>
      <path d={HILLS} fill={cam ? '#0d1a14' : '#0a0b0b'} />
      <rect x={0} y={HORIZON} width={W} height={H - HORIZON} fill={cam ? '#08110c' : '#060707'} />
      {cam && <rect x={0} y={HORIZON} width={W} height={26} fill="#3dff6e" opacity={0.06} />}
      <path d={TREES} fill={cam ? '#030806' : '#020303'} />
      <rect x={0} y={H - 48} width={W} height={48} fill={cam ? '#030806' : '#020303'} />
    </g>
  );
}

export function EyeVsCamera() {
  const [pos, setPos] = useState(50);
  const id = useId();
  const gid = `evc${id.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const x = (pos / 100) * W;
  const status = pos >= 85 ? 'Mostly the eye’s view: a faint, grey-white to pale green arc with little contrast.'
    : pos <= 15 ? 'Mostly the camera’s view: vivid green rays with red and purple tops, and many more stars.'
      : `Split view: ${Math.round(pos)}% shows the eye’s view (left), the rest the camera’s (right).`;

  return (
    <div className={`lv ${s.root}`}>
      <div className={s.stage}>
        <svg viewBox={`0 0 ${W} ${H}`} className={s.svg} role="img"
          aria-label="The same aurora scene as the eye sees it (faint, grey-white) and as a camera records it (vivid green with red and purple tops)">
          <Scene cam gid={gid} />
          <clipPath id={`${gid}clip`}><rect x={0} y={0} width={x} height={H} /></clipPath>
          <g clipPath={`url(#${gid}clip)`}><Scene cam={false} gid={gid} /></g>
          <line x1={x} x2={x} y1={0} y2={H} className={s.divider} />
          <g transform={`translate(${x} ${H / 2})`} className={s.handle}>
            <circle r={20} />
            <path d="M-6 -7 L-12 0 L-6 7 M6 -7 L12 0 L6 7" />
          </g>
        </svg>
        <span className={`${s.tag} ${s.left}`} style={{ opacity: pos < 12 ? 0 : 1 }}>As your eyes see it</span>
        <span className={`${s.tag} ${s.right}`} style={{ opacity: pos > 88 ? 0 : 1 }}>As a camera records it</span>
        <input type="range" min={0} max={100} step={1} value={pos} onChange={e => setPos(+e.target.value)} className={s.range}
          aria-label="Comparison: move left to show more of the camera view, right to show more of the eye view"
          aria-valuetext={`${pos}% eye view`} />
      </div>
      <p className={s.note} aria-live="polite">{status}</p>
      <p className={s.fine}>Illustration: the eye’s colour vision fades in low light, while a long exposure collects more light. Bright displays can look clearly green, and sometimes red or purple, to the eye as well.</p>
    </div>
  );
}

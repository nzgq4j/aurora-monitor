'use client';

import { useId, useState } from 'react';
import s from './PhotoSettings.module.css';

/**
 * V15.2: starting camera or phone settings from the display's brightness and speed. Compiled from the guidance in
 * the article photograph-northern-lights (widest aperture, ISO 1600–6400, about 1–15 s; 10–15 s for a slow,
 * faint arc; 1–4 s with a higher ISO for fast, bright substorm displays). Starting points, not rules.
 */
type Bright = 'faint' | 'moderate' | 'bright';
type Speed = 'slow' | 'moderate' | 'fast';
type Device = 'camera' | 'phone';

/** Camera: [ISO range, exposure range, first shot]. */
const CAMERA: Record<Bright, Record<Speed, [string, string, string]>> = {
  faint: {
    slow: ['3200–6400', '10–15 s', 'ISO 3200, 12 s'],
    moderate: ['3200–6400', '6–10 s', 'ISO 4000, 8 s'],
    fast: ['6400', '3–5 s', 'ISO 6400, 4 s'],
  },
  moderate: {
    slow: ['1600–3200', '8–12 s', 'ISO 3200, 10 s'],
    moderate: ['1600–3200', '5–8 s', 'ISO 3200, 6 s'],
    fast: ['3200–6400', '2–4 s', 'ISO 3200, 3 s'],
  },
  bright: {
    slow: ['1600', '4–8 s', 'ISO 1600, 6 s'],
    moderate: ['1600–3200', '2–5 s', 'ISO 1600, 4 s'],
    fast: ['1600–3200', '1–4 s', 'ISO 3200, 2 s'],
  },
};

/** Phone: [night mode advice, pro mode ISO, pro mode exposure]. */
const PHONE: Record<Bright, Record<Speed, [string, string, string]>> = {
  faint: {
    slow: ['Night mode on a tripod, longest capture offered (often 10 s or more)', '3200', '8–10 s'],
    moderate: ['Night mode on a tripod, about 5–10 s', '3200', '5–8 s'],
    fast: ['Night mode, about 3–5 s; expect some blur and noise', '3200', '3–4 s'],
  },
  moderate: {
    slow: ['Night mode on a tripod, about 5–10 s', '1600–3200', '5–8 s'],
    moderate: ['Night mode, about 3–5 s', '1600–3200', '3–5 s'],
    fast: ['Pro mode is often sharper than night mode here', '3200', '2–3 s'],
  },
  bright: {
    slow: ['Night mode, about 3 s', '1600', '3–5 s'],
    moderate: ['Night mode, short capture (about 3 s)', '1600', '2–3 s'],
    fast: ['Pro mode is often sharper than night mode here', '1600–3200', '1–2 s'],
  },
};

function Choice<T extends string>({ legend, name, value, options, onChange }: { legend: string; name: string; value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <fieldset className={s.group}>
      <legend>{legend}</legend>
      <div className={s.opts}>
        {options.map(([v, label]) => (
          <label key={v} className={s.opt}>
            <input type="radio" name={name} value={v} checked={value === v} onChange={() => onChange(v)} />
            <span>{label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function PhotoSettings() {
  const [bright, setBright] = useState<Bright>('moderate');
  const [speed, setSpeed] = useState<Speed>('moderate');
  const [device, setDevice] = useState<Device>('camera');
  const id = useId();
  const cam = CAMERA[bright][speed], ph = PHONE[bright][speed];

  return (
    <div className={`lv ${s.root}`}>
      <div className={s.inputs}>
        <Choice legend="Aurora brightness" name={`${id}-b`} value={bright} onChange={setBright}
          options={[['faint', 'Faint'], ['moderate', 'Moderate'], ['bright', 'Bright']]} />
        <Choice legend="Movement" name={`${id}-s`} value={speed} onChange={setSpeed}
          options={[['slow', 'Slow'], ['moderate', 'Moderate'], ['fast', 'Fast']]} />
        <Choice legend="Device" name={`${id}-d`} value={device} onChange={setDevice}
          options={[['camera', 'Camera'], ['phone', 'Phone']]} />
      </div>

      {device === 'camera' ? (
        <div className={`${s.out} ${s.cam}`}>
          <div className={s.cell}><span>ISO</span><b>{cam[0]}</b></div>
          <div className={s.cell}><span>Exposure</span><b>{cam[1]}</b></div>
          <div className={s.cell}><span>Aperture</span><b>f/1.4–f/2.8</b><small>widest your lens allows</small></div>
        </div>
      ) : (
        <div className={s.out}>
          <div className={`${s.cell} ${s.wide}`}><span>Night mode</span><b className={s.txt}>{ph[0]}</b></div>
          <div className={s.cell}><span>Pro mode ISO</span><b>{ph[1]}</b></div>
          <div className={s.cell}><span>Pro mode exposure</span><b>{ph[2]}</b></div>
        </div>
      )}

      <p className={s.note} aria-live="polite">
        {device === 'camera'
          ? <>First shot to try: <b>{cam[2]}</b> at the widest aperture. Then check the screen: if bright areas look washed out, shorten the exposure or lower the ISO; if the aurora looks smeared, shorten the exposure and raise the ISO.</>
          : <>Start with: <b>{ph[0].replace(/;.*/, '')}</b>. In a manual or pro mode, try ISO {ph[1]} for {ph[2]}, with focus set to infinity.</>}
      </p>
      <ul className={s.tips}>
        {device === 'camera' ? <>
          <li>Tripod, manual focus on a bright star or distant light, image stabilization off.</li>
          <li>Use the 2-second timer or a remote. Shoot RAW if you can.</li>
          <li>With a wide lens, exposures longer than about 15–20 s start to trail the stars.</li>
        </> : <>
          <li>Rest the phone on a tripod or something solid: many phones allow longer night-mode captures when they sense they are still.</li>
          <li>Flash off, and tap to focus on a distant light or set focus to infinity.</li>
          <li>Fast aurora blurs in night mode; a shorter manual exposure often looks better.</li>
        </>}
      </ul>
      <p className={s.fine}>Simplified starting points, compiled from common practice. Lenses, sensors and phones differ; adjust after the first shot.</p>
    </div>
  );
}

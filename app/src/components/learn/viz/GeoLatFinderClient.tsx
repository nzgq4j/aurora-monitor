'use client';

import { useId, useMemo, useState, type FormEvent, type MouseEvent } from 'react';
import { K, contourPath, fmtLat, fmtLon, geomagContour, kpForHorizon, kpForOverhead, kpText, magLat, px, py } from './geomag';
import { PLACES, PLACE_GROUPS } from './places';
import { useWidth } from './useWidth';
import s from './GeoLatFinder.module.css';

interface Spot { name: string; lat: number; lon: number }
const LINES = [-70, -60, -50, -40, 40, 50, 60, 70];
const CONTOURS = LINES.map(m => ({ m, pts: geomagContour(m, 1) }));
const DEFAULT = PLACES.find(p => p.name === 'Edinburgh')!;

/** What a geomagnetic latitude means for seeing aurora (rules of thumb in geomag.ts, as on the V6.1 map). */
function verdict(m: number) {
  const a = Math.abs(m), sky = m >= 0 ? 'northern' : 'southern';
  if (a >= 75) return { over: 'Often, Kp 0–3', low: 'Often, Kp 0–3', note: 'This place is poleward of the usual auroral oval. Aurora is common in the dark season, often toward the equator-facing horizon; during big storms the oval can move away from you.' };
  if (a >= 66) return { over: kpText(0), low: kpText(0), note: 'This place sits under the usual auroral zone: aurora is frequent on dark, clear nights, even when Kp is low. In big storms the brightest aurora may shift toward the equator-facing horizon.' };
  const ko = kpForOverhead(a), kh = kpForHorizon(a);
  const over = kpText(ko), low = kh > 9 ? 'Beyond Kp 9 (rare)' : kpText(kh);
  let note: string;
  if (a < 30) note = 'Aurora is almost never seen from here; only the most extreme storms on record have reached such low geomagnetic latitudes.';
  else if (kh > 9) note = `Aurora is rare here: only exceptional storms bring it into view, low in the ${sky} sky, and often only on camera.`;
  else if (ko > 9) note = `Aurora appears here during strong storms, usually as a glow low in the ${sky} sky; overhead displays need exceptional storms.`;
  else {
    const ph = (k: number) => (k <= 1 ? 'even on quiet nights' : `from about Kp ${k}`);
    note = `Aurora may show low toward the ${sky} horizon ${ph(kh)}, and may reach overhead ${ph(ko)}.`;
  }
  return { over, low, note };
}

/** V11.1 (client part): pick a place and see its approximate geomagnetic latitude and the Kp typically needed. */
export function GeoLatFinderClient({ land }: { land: string }) {
  const [spot, setSpot] = useState<Spot>({ name: `${DEFAULT.name}, ${DEFAULT.country}`, lat: DEFAULT.lat, lon: DEFAULT.lon });
  const [zoom, setZoom] = useState(false);
  const [status, setStatus] = useState('');
  const [latIn, setLatIn] = useState('');
  const [lonIn, setLonIn] = useState('');
  const [wrapRef, cw] = useWidth<HTMLDivElement>(728);
  const ids = useId();
  const m = magLat(spot.lat, spot.lon);
  const v = verdict(m);
  const selValue = PLACES.findIndex(p => `${p.name}, ${p.country}` === spot.name);

  // View: the whole world, or a 120° × 60° window around the place.
  const vb = useMemo(() => {
    if (!zoom) return { x: 0, y: py(84), w: 360 * K, h: (84 + 68) * K };
    const w = 120, h = 60;
    const lon0 = Math.max(-180, Math.min(180 - w, spot.lon - w / 2)), lat0 = Math.max(-90 + h, Math.min(90, spot.lat + h / 2));
    return { x: px(lon0), y: py(lat0), w: w * K, h: h * K };
  }, [zoom, spot.lat, spot.lon]);
  const u = vb.w / cw;
  // Label the lines over open ocean on the world view (Atlantic, Indian Ocean), at the left edge when zoomed.
  const labelLon = (m: number) => (zoom ? vb.x / K - 180 + 3 : m > 0 ? -40 : 60);

  const pick = (i: number) => { const p = PLACES[i]; if (p) { setSpot({ name: `${p.name}, ${p.country}`, lat: p.lat, lon: p.lon }); setStatus(''); } };
  const locate = () => {
    if (!('geolocation' in navigator)) { setStatus('Location is not available in this browser.'); return; }
    setStatus('Finding your location…');
    navigator.geolocation.getCurrentPosition(
      pos => { setSpot({ name: 'Your location', lat: pos.coords.latitude, lon: pos.coords.longitude }); setStatus('Using your location (it stays in your browser).'); },
      () => setStatus('Could not get your location. Choose a place or click the map instead.'),
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 600000 },
    );
  };
  const onMap = (e: MouseEvent<SVGSVGElement>) => {
    const svg = e.currentTarget, ctm = svg.getScreenCTM();
    if (!ctm) return;
    const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(ctm.inverse());
    const lon = pt.x / K - 180, lat = 90 - pt.y / K;
    if (lat > 90 || lat < -90 || lon < -180 || lon > 180) return;
    setSpot({ name: 'Map point', lat: Math.round(lat * 100) / 100, lon: Math.round(lon * 100) / 100 });
    setStatus('');
  };
  const onCoords = (e: FormEvent) => {
    e.preventDefault();
    const lat = parseFloat(latIn), lon = parseFloat(lonIn);
    if (!(lat >= -90 && lat <= 90 && lon >= -180 && lon <= 180)) { setStatus('Enter a latitude from −90 to 90 and a longitude from −180 to 180 (west and south negative).'); return; }
    setSpot({ name: 'Entered coordinates', lat, lon });
    setStatus('');
  };

  return (
    <div className={`lv ${s.root}`}>
      <div className={s.pickers}>
        <label className={s.field} htmlFor={`${ids}-sel`}>
          <span className={s.k}>Place</span>
          <select id={`${ids}-sel`} value={selValue} onChange={e => pick(+e.target.value)}>
            {selValue < 0 && <option value={-1}>{spot.name}</option>}
            {PLACE_GROUPS.map(g => (
              <optgroup key={g} label={g}>
                {PLACES.map((p, i) => (p.group === g ? <option key={i} value={i}>{p.name}, {p.country}</option> : null))}
              </optgroup>
            ))}
          </select>
        </label>
        <button type="button" className={s.btn} onClick={locate}>Use my location</button>
      </div>
      <form className={s.coords} onSubmit={onCoords}>
        <label htmlFor={`${ids}-lat`}><span className={s.k}>Lat</span>
          <input id={`${ids}-lat`} type="number" inputMode="decimal" step="any" min={-90} max={90} placeholder="e.g. 55.95" value={latIn} onChange={e => setLatIn(e.target.value)} />
        </label>
        <label htmlFor={`${ids}-lon`}><span className={s.k}>Lon</span>
          <input id={`${ids}-lon`} type="number" inputMode="decimal" step="any" min={-180} max={180} placeholder="e.g. -3.19" value={lonIn} onChange={e => setLonIn(e.target.value)} />
        </label>
        <button type="submit" className={s.btn}>Show</button>
      </form>
      {status && <p className={s.status} role="status">{status}</p>}

      <div className={s.layout}>
        <div className={s.results}>
          <p className={s.where}>{spot.name}</p>
          <dl>
            <div><dt>Geographic</dt><dd>{fmtLat(spot.lat)}, {fmtLon(spot.lon)}</dd></div>
            <div className={s.hl}><dt>Geomagnetic latitude</dt><dd>≈ {Math.abs(Math.round(m))}°{m >= 0 ? 'N' : 'S'}</dd></div>
            <div><dt>Aurora low on the horizon</dt><dd>{v.low}</dd></div>
            <div><dt>Aurora overhead</dt><dd>{v.over}</dd></div>
          </dl>
        </div>
        <div className={s.mapCol}>
          <div ref={wrapRef} className={s.mapWrap}>
            <svg viewBox={`${vb.x} ${vb.y} ${vb.w} ${vb.h}`} className={s.map} onClick={onMap} role="img"
              aria-label={`Map with lines of geomagnetic latitude every 10 degrees and the chosen place marked at ${fmtLat(spot.lat)}, ${fmtLon(spot.lon)}. Click to choose a point.`}>
              <rect x={0} y={0} width={1440} height={720} className={s.sea} />
              <path d={land} className={s.land} vectorEffect="non-scaling-stroke" />
              <line x1={0} x2={1440} y1={py(0)} y2={py(0)} className={s.equator} vectorEffect="non-scaling-stroke" />
              {CONTOURS.map(c => {
                const lon = labelLon(c.m), at = c.pts.reduce((b, p) => (Math.abs(p[0] - lon) < Math.abs(b[0] - lon) ? p : b));
                return (
                  <g key={c.m}>
                    <path d={contourPath(c.pts)} className={Math.abs(c.m) === 60 ? s.line60 : s.line} vectorEffect="non-scaling-stroke" />
                    {(zoom || Math.abs(c.m) % 20 === 0) && <text x={px(at[0])} y={Math.round(py(at[1]) - 3 * u)} fontSize={11 * u} strokeWidth={3 * u} className={s.lineLbl}>{Math.abs(c.m)}°{c.m > 0 ? 'N' : 'S'}</text>}
                  </g>
                );
              })}
              <circle cx={px(spot.lon)} cy={py(spot.lat)} r={9 * u} className={s.ring} strokeWidth={2.5 * u} />
              <circle cx={px(spot.lon)} cy={py(spot.lat)} r={3.5 * u} className={s.pin} strokeWidth={1.2 * u} />
            </svg>
          </div>
          <div className={s.mapBar}>
            <span>Dashed: geomagnetic latitude (approx.)</span>
            <button type="button" className={s.link} aria-pressed={zoom} onClick={() => setZoom(!zoom)}>{zoom ? 'Show world' : 'Zoom to place'}</button>
          </div>
        </div>
      </div>

      <p className={s.note} aria-live="polite">
        {spot.name}: geomagnetic latitude about {Math.abs(Math.round(m))}°{m >= 0 ? ' north' : ' south'}. {v.note}
      </p>
      <p className={s.fine}>
        Approximate. Corrected geomagnetic latitude (AACGM-v2, IGRF field, 2025) at aurora height, about 110 km. Kp levels follow NOAA SWPC rules of thumb for the night side and assume a dark, clear sky.
      </p>
    </div>
  );
}

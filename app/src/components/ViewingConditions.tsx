'use client';

import { useEffect, useMemo, useState } from 'react';
import { DARK_ALT, moon, sunAltitude } from '../lib/astro';
import { useLocations } from '../lib/locations';
import { useConditions } from '../lib/useConditions';
import { useI18n } from '../i18n/I18n';
import { INTL_TAG } from '../i18n/config';
import { headLead, headText } from '../i18n/core';
import { InfoButton } from './InfoSheet';
import { PlacePicker } from './PlacePicker';
import { skyInfo } from '../lib/cardInfo';
import type { ViewingWeather } from '../lib/weather';
import { MoonDisc } from './MoonDisc';
import { BottomSheet } from './BottomSheet';
import { SunDayChart, sunDay } from './SunDay';
import { CloudDayChart, bestWindow, darkHours } from './CloudDay';
import { MoonDayChart, MoonWeek, moonDay, nextPhases } from './MoonDay';
import { DetailSheet, type Kind } from './DetailSheets';
import s from './ViewingConditions.module.css';
import { usePalette } from '../lib/elegant';

/**
 * "Viewing conditions" on Now: tiles for the current place (the one the Tonight card and Your sky show) on
 * everything besides the aurora itself that decides a night out: cloud, darkness, the Moon, temperature,
 * wind, precipitation, visibility and dew on lenses. Cloud and darkness come from /api/conditions and the
 * app's own Sun and Moon calculations; the rest from /api/weather (Open-Meteo). Times are local to the place.
 */

const SYNODIC = 29.530589;
const SUNRISE_ALT = -0.833;

/** The next time within `hours` that the Sun crosses `alt` going down (or up), in 5-minute steps. */
function crossing(lat: number, lon: number, from: number, alt: number, down: boolean, hours = 30): number | null {
  let prev = sunAltitude(from, lat, lon);
  for (let x = from + 6e4; x <= from + hours * 36e5; x += 6e4) {
    const a = sunAltitude(x, lat, lon);
    if (down ? prev > alt && a <= alt : prev < alt && a >= alt) return x;
    prev = a;
  }
  return null;
}

const Icon = ({ d }: { d: string }) => (
  <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path d={d} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
);
const I = {
  aurora: 'M3 18c3-7 6-10 9-10s6 3 9 10M7 18c1.6-3.5 3.3-5.5 5-5.5s3.4 2 5 5.5',
  gauge: 'M4 17a8 8 0 0 1 16 0M12 17l4-5',
  cloud: 'M7 18h10a4 4 0 0 0 .6-7.96A6 6 0 0 0 6.1 11 3.5 3.5 0 0 0 7 18Z',
  dark: 'M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5Z',
  temp: 'M14 14.8V5a2 2 0 1 0-4 0v9.8a4 4 0 1 0 4 0Z',
  wind: 'M3 9h11a3 3 0 1 0-3-3M3 15h15a3 3 0 1 1-3 3M3 12h8',
  rain: 'M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11Z',
  eye: 'M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Zm10-3a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z',
  dew: 'M12 3v4M5.6 5.6l2.8 2.8M3 12h4M18.4 5.6l-2.8 2.8M21 12h-4M7 18h10M9 21h6',
};

function Tile({ icon, label, wide, extra, onOpen, openLabel, children }: { icon: string; label: string; wide?: boolean; extra?: string; onOpen?: () => void; openLabel?: string; children: React.ReactNode }) {
  const cls = s.tile + (wide ? ` ${s.wide}` : '') + (extra ? ` ${extra}` : '') + (onOpen ? ` ${s.button}` : '');
  const head = (
    <span className={s.label}><Icon d={icon} />{label}
      {onOpen && <svg className={s.more} viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M9 6l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>}
    </span>
  );
  return onOpen
    ? <button type="button" className={`btn ${cls}`} onClick={onOpen} aria-label={openLabel}>{head}{children}</button>
    : <div className={cls}>{head}{children}</div>;
}

export function ViewingConditions({ kp }: { kp: number | null }) {
  const C = usePalette();
  const i18n = useI18n();
  const { t, num, tn } = i18n;
  const { locations, load, viewPlace, setViewPlace, shownPlace } = useLocations();
  const [picking, setPicking] = useState(false);
  const [sunOpen, setSunOpen] = useState(false);
  const [cloudOpen, setCloudOpen] = useState(false);
  const [moonOpen, setMoonOpen] = useState(false);
  const [detail, setDetail] = useState<Kind | null>(null);
  useEffect(() => { load(); }, [load]);
  const home = locations.find(l => l.isHome) ?? null;
  const { data: cond, loading: condLoading } = useConditions(shownPlace?.lat, shownPlace?.lon);
  const [wx, setWx] = useState<ViewingWeather | null | undefined>(undefined);
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    setNow(Date.now()); // eslint-disable-line react-hooks/set-state-in-effect -- the clock starts in the browser
    const id = setInterval(() => setNow(Date.now()), 5 * 6e4);
    return () => clearInterval(id);
  }, []);
  useEffect(() => {
    if (!shownPlace) return;
    let live = true;
    setWx(undefined); // eslint-disable-line react-hooks/set-state-in-effect -- a new place: drop the old one's weather
    fetch(`/api/weather?lat=${shownPlace.lat.toFixed(3)}&lon=${shownPlace.lon.toFixed(3)}`)
      .then(r => (r.ok ? r.json() : null)).then((w: ViewingWeather | null) => { if (live) setWx(w); }).catch(() => { if (live) setWx(null); });
    return () => { live = false; };
  }, [shownPlace?.lat, shownPlace?.lon]); // eslint-disable-line react-hooks/exhaustive-deps -- the place's coordinates

  const tz = wx?.timeZone ?? cond?.cloud?.timeZone ?? undefined;
  const clock = (x: number) => new Date(x).toLocaleTimeString(INTL_TAG[i18n.locale], { hour: '2-digit', minute: '2-digit', ...(tz ? { timeZone: tz } : {}) });

  // Sun: darkness window and the altitude curve over the next 24 hours.
  const sun = useMemo(() => {
    if (!shownPlace || now === null) return null;
    const { lat, lon } = shownPlace;
    const alt = sunAltitude(now, lat, lon);
    const dark = alt <= DARK_ALT;
    const darkStart = dark ? null : crossing(lat, lon, now, DARK_ALT, true);
    const darkEnd = crossing(lat, lon, darkStart ?? now, DARK_ALT, false);
    const sunset = crossing(lat, lon, now, SUNRISE_ALT, true);
    const sunrise = crossing(lat, lon, now, SUNRISE_ALT, false);
    return { alt, dark, darkStart, darkEnd, sunset, sunrise };
  }, [shownPlace, now]);

  const m = shownPlace && now !== null ? moon(now, shownPlace.lat, shownPlace.lon) : null;
  // Today, midnight to midnight at the place, for the Darkness tile's graph and its detail sheet.
  const day = useMemo(() => (shownPlace && now !== null ? sunDay(shownPlace.lat, shownPlace.lon, now, tz) : null), [shownPlace, now, tz]);
  // No sunrise or sunset all day: the Sun stays below (polar night) or above (midnight sun) the horizon.
  const polar = !day ? '—' : Math.max(...day.curve) < -0.833 ? t('vc.sun.polarNight') : Math.min(...day.curve) > -0.833 ? t('vc.sun.midnightSun') : '—';
  const hm = (min: number) => t('vc.sun.hm', { h: Math.floor(min / 60), m: min % 60 });

  const pill = { fontSize: 14, padding: '11px 18px', whiteSpace: 'nowrap' as const };
  const header = (
    <div className={s.head}>
      <div className={s.headText}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <h2 id="viewing-conditions" className="display" style={{ fontSize: 'var(--h-section)', lineHeight: 1, margin: 0 }}>{headLead(t('vc.h2a'), t('vc.h2b'))}<span className="hl">{t('vc.h2b')}</span></h2>
          <InfoButton title={headText(t('vc.h2a'), t('vc.h2b'))} content={skyInfo(t)} />
        </div>
        {shownPlace && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <span style={{ fontWeight: 700, fontSize: 18 }}>{shownPlace.name}</span>
            <span className={s.tag} style={{ borderColor: shownPlace.isHome ? C.green : C.line2, color: shownPlace.isHome ? C.green : C.muted }}>
              {shownPlace.isHome ? t('sky.tag.home') : t('sky.tag.notSaved')}
            </span>
          </div>
        )}
      </div>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        {viewPlace && home && <button type="button" className="btn pill pill-ghost" style={pill} onClick={() => setViewPlace(null)}>{t('sky.backHome')}</button>}
        <button type="button" className="btn pill pill-primary" style={pill} onClick={() => setPicking(true)}>{shownPlace ? t('sky.change') : t('sky.set')}</button>
      </div>
    </div>
  );

  if (!shownPlace) return (
    <section className={s.root} aria-labelledby="viewing-conditions">
      {header}
      {picking && <PlacePicker onClose={() => setPicking(false)} />}
      <span style={{ fontSize: 16, color: 'var(--soft)' }}>{t('sky.empty')}</span>
    </section>
  );

  // Verdict: current Kp against what this place needs, then darkness, cloud, the oval model and the Moon.
  const need = cond?.kpNeeded ?? null;
  const darkNow = cond?.sun.dark ?? null;
  const cloudPct = cond?.cloud?.aurora ?? null;
  const look = shownPlace.lat < 0 ? 'south' : 'north';
  const aur = cond?.aurora?.nearby ?? null;
  const sat = cond?.satellite?.pct ?? null;
  let verdict = '', vcol: string = C.muted;
  if (kp !== null && need !== null) {
    const v = { kp: num(kp, 1), need };
    if (kp >= need) {
      const marginal = kp < need + 1 || kp < 2;
      const lead = t(kp < need + 1 ? 'sky.v.marginal' : kp < 2 ? 'sky.v.low' : 'sky.v.enough', v);
      const mode = marginal ? 'and' : 'but';
      if (darkNow === false) { verdict = t(`sky.v.${mode}.notDark`, { lead }); vcol = C.amber; }
      else if (cloudPct !== null && cloudPct >= 60) { verdict = t(`sky.v.${mode}.cloud`, { lead, cloud: cloudPct }); vcol = C.amber; }
      else if (aur !== null && aur < 10) { verdict = t('sky.v.ovationLow', { lead, pct: aur }); vcol = C.amber; }
      else if (m && m.up && m.illumination >= 0.6) { verdict = t(`sky.v.${mode}.moon.${look}`, { lead, pct: Math.round(m.illumination * 100) }); vcol = C.amber; }
      else if (marginal) { verdict = t(`sky.v.faint.${look}`, { lead }); vcol = C.amber; }
      else { verdict = t(`sky.v.good.${look}`, { lead }); vcol = C.green; }
    } else verdict = t('sky.v.below', v);
  }

  // Cloud
  const cloud = cond?.cloud ?? null;
  const cloudWord = cloud === null ? '' : t(cloud.aurora < 20 ? 'vc.cloud.clear' : cloud.aurora < 50 ? 'vc.cloud.partly' : cloud.aurora < 80 ? 'vc.cloud.mostly' : 'vc.cloud.overcast');
  const best = cloud?.next12h.length ? cloud.next12h.reduce((a, b) => (b.pct < a.pct ? b : a)) : null;


  // Moon: days to the next new and full moon from the phase (0 new, 0.5 full).
  const toNew = m ? Math.round(((1 - m.phase) % 1) * SYNODIC) : null;
  const toFull = m ? Math.round((((0.5 - m.phase) % 1 + 1) % 1) * SYNODIC) : null;

  // Weather
  const f = (c: number) => Math.round(c * 9 / 5 + 32);
  const mph = (k: number) => Math.round(k * 0.621371);
  const visKm = wx?.visibility != null ? wx.visibility / 1000 : null;
  const dewSpread = wx ? wx.temp - wx.dewPoint : null;
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as const;
  const loading = wx === undefined;
  const dash = <span className={s.big}>—</span>;

  return (
    <section className={s.root} aria-labelledby="viewing-conditions">
      {header}
      {picking && <PlacePicker onClose={() => setPicking(false)} />}
      {verdict && <p className={s.verdict} style={{ borderColor: vcol }}><span style={{ color: vcol }}>●</span> {verdict}</p>}
      <div className={s.grid}>
        <Tile icon={I.aurora} label={t('info.sky.m.aurora')} onOpen={() => setDetail('aurora')} openLabel={t('vc.d.open', { what: t('info.sky.m.aurora') })}>
          {aur !== null ? <><span className={s.big}>{aur}<small>%</small></span><span className={s.word}>{t('vc.aurora.word')}</span></> : dash}
          <p className={s.note} style={{ color: aur !== null && aur >= 10 ? C.green : undefined }}>{aur === null ? (condLoading ? t('sky.checking') : t('common.noData')) : t(`sky.auroraNote.${look}`)}</p>
        </Tile>

        <Tile icon={I.gauge} label={t('info.sky.m.needs')} onOpen={() => setDetail('kp')} openLabel={t('vc.d.open', { what: t('vc.d.kp.title') })}>
          {need !== null ? <><span className={s.big}>Kp {need}</span><span className={s.word}>{t('vc.kp.now', { kp: kp === null ? '—' : num(kp, 1) })}</span></> : dash}
          <p className={s.note}>{cond ? t('sky.magLat', { lat: num(cond.magLat, 1) }) : t('sky.approx')}</p>
        </Tile>

        <Tile icon={I.cloud} label={t('vc.cloud')} onOpen={() => setCloudOpen(true)} openLabel={t('vc.cloudSheet.open')}>
          {cloud ? <><span className={s.big}>{cloud.aurora}<small>%</small></span><span className={s.word}>{cloudWord}</span></> : dash}
          {cloud && (
            <div className={s.layers} aria-label={t('sky.cloud.layers', { ...cloud.layers })}>
              {(['low', 'mid', 'high'] as const).map(k => (
                <span key={k} className={s.layer}><span>{t(`vc.cloud.${k}`)}</span><i><b style={{ width: `${cloud.layers[k]}%` }} /></i><em>{cloud.layers[k]}%</em></span>
              ))}
            </div>
          )}
          <p className={s.note}>{best && cloud && best.pct + 10 < cloud.aurora ? t('vc.cloud.best', { time: clock(best.t), pct: best.pct }) : cloud ? t('vc.cloud.steady') : t('common.noData')}
            {sat !== null && <><br /><span className={s.sub}>{t(sat < 20 ? 'sky.sat.clear' : sat < 60 ? 'sky.sat.some' : 'sky.sat.cloudy', { pct: sat })}</span></>}</p>
        </Tile>

        <Tile icon={I.dark} label={t('vc.dark')} onOpen={() => setSunOpen(true)} openLabel={t('vc.sun.open')}>
          {sun ? <span className={s.big}>{sun.dark ? t('vc.dark.now') : sun.darkStart ? t('vc.dark.at', { time: clock(sun.darkStart) }) : t('vc.dark.none')}</span> : dash}
          {day && now !== null && <SunDayChart d={day} now={now} />}
          <p className={s.note}>
            {!sun ? '' : sun.dark ? (sun.darkEnd ? t('vc.dark.until', { time: clock(sun.darkEnd) }) : t('vc.dark.allDay'))
              : sun.darkStart ? (sun.darkEnd ? t('vc.dark.window', { from: clock(sun.darkStart), to: clock(sun.darkEnd) }) : t('vc.dark.from', { time: clock(sun.darkStart) }))
              : t('vc.dark.noneNote')}
            {day && (day.sunrise || day.sunset) ? <><br /><span className={s.sub}>{day.sunrise ? t('vc.sunrise', { time: clock(day.sunrise) }) : ''}{day.sunrise && day.sunset ? ' · ' : ''}{day.sunset ? t('vc.sunset', { time: clock(day.sunset) }) : ''}</span></> : null}
          </p>
        </Tile>

        <Tile icon={I.dark} label={m ? t(`moon.${m.name}`) : t('moon.label')} wide onOpen={() => setMoonOpen(true)} openLabel={t('vc.moonSheet.open')}>
          {m ? (
            <div className={s.moon}>
              <dl className={s.rows}>
                <div><dt>{t('vc.moon.illumination')}</dt><dd>{Math.round(m.illumination * 100)}%</dd></div>
                <div><dt>{m.up ? t('vc.moon.set') : t('vc.moon.rise')}</dt><dd>{m.next ? clock(m.next.t) : t('vc.moon.notToday')}</dd></div>
                <div><dt>{t('vc.moon.new')}</dt><dd>{toNew === 0 ? t('vc.moon.today') : tn('vc.days', toNew ?? 0)}</dd></div>
                <div><dt>{t('vc.moon.full')}</dt><dd>{toFull === 0 ? t('vc.moon.today') : tn('vc.days', toFull ?? 0)}</dd></div>
              </dl>
              <MoonDisc m={m} south={shownPlace.lat < 0} size={96} />
            </div>
          ) : dash}
          {m && <p className={s.note}>{!m.up ? t('moon.effect.none') : m.illumination < 0.25 ? t('moon.effect.faint') : m.illumination < 0.6 ? t('moon.effect.hides') : t('moon.effect.bright')}</p>}
        </Tile>

        <Tile icon={I.temp} label={t('vc.temp')} onOpen={() => setDetail('temp')} openLabel={t('vc.d.open', { what: t('vc.temp') })}>
          {wx ? <><span className={s.big}>{num(Math.round(wx.temp))}°<small>C</small></span><span className={s.word}>{num(f(wx.temp))}°F · {t('vc.feels', { c: num(Math.round(wx.feelsLike)), f: num(f(wx.feelsLike)) })}</span></> : dash}
          <p className={s.note}>{wx ? t(wx.feelsLike <= -25 ? 'vc.temp.severe' : wx.feelsLike <= -10 ? 'vc.temp.cold' : wx.feelsLike <= 0 ? 'vc.temp.cool' : 'vc.temp.mild') : loading ? t('sky.checking') : t('common.noData')}</p>
        </Tile>

        <Tile icon={I.wind} label={t('vc.wind')} onOpen={() => setDetail('wind')} openLabel={t('vc.d.open', { what: t('vc.wind') })}>
          {wx ? (
            <>
              <span className={s.big}>{num(Math.round(wx.wind))}<small>km/h</small>
                <svg viewBox="0 0 24 24" width="22" height="22" className={s.arrow} style={{ transform: `rotate(${wx.windDir + 180}deg)` }} aria-label={t('vc.wind.from', { dir: t(`sky.dir.${dirs[Math.round(wx.windDir / 45) % 8]}`) })}><path d="M12 4v16M6 10l6-6 6 6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
              </span>
              <span className={s.word}>{num(mph(wx.wind))} mph · {t('vc.gusts', { kmh: num(Math.round(wx.gusts)), mph: num(mph(wx.gusts)) })}</span>
            </>
          ) : dash}
          <p className={s.note}>{wx ? t(wx.gusts >= 50 ? 'vc.wind.strong' : wx.wind >= 20 ? 'vc.wind.breezy' : 'vc.wind.calm') : ''}</p>
        </Tile>

        <Tile icon={I.rain} label={t('vc.precip')} onOpen={() => setDetail('precip')} openLabel={t('vc.d.open', { what: t('vc.precip') })}>
          {wx ? <><span className={s.big}>{wx.precipProbMax ?? 0}<small>%</small></span><span className={s.word}>{t('vc.precip.chance')}</span></> : dash}
          <p className={s.note}>{wx ? (wx.precipNext12h >= 0.2 ? t(wx.snow ? 'vc.precip.snow' : 'vc.precip.rain', { mm: num(wx.precipNext12h, 1) }) : t('vc.precip.dry')) : ''}</p>
        </Tile>

        <Tile icon={I.eye} label={t('vc.visibility')} onOpen={() => setDetail('vis')} openLabel={t('vc.d.open', { what: t('vc.visibility') })}>
          {visKm !== null ? <><span className={s.big}>{num(visKm >= 10 ? Math.round(visKm) : visKm, visKm >= 10 ? 0 : 1)}<small>km</small></span><span className={s.word}>{num(Math.round(visKm * 0.621371))} mi</span></> : dash}
          <p className={s.note}>{visKm === null ? (loading ? '' : t('common.noData')) : t(visKm >= 20 ? 'vc.vis.excellent' : visKm >= 10 ? 'vc.vis.good' : visKm >= 4 ? 'vc.vis.haze' : visKm >= 1 ? 'vc.vis.mist' : 'vc.vis.fog')}</p>
        </Tile>

        <Tile icon={I.dew} label={t('vc.dew')} wide onOpen={() => setDetail('dew')} openLabel={t('vc.d.open', { what: t('vc.dew') })}>
          {dewSpread !== null && wx ? <><span className={s.big}>{t(dewSpread < 2 ? 'vc.dew.high' : dewSpread < 4 ? 'vc.dew.some' : 'vc.dew.low')}</span><span className={s.word}>{t('vc.dew.detail', { rh: wx.humidity, dp: num(Math.round(wx.dewPoint)) })}</span></> : dash}
          <p className={s.note}>{dewSpread !== null ? t(dewSpread < 2 ? 'vc.dew.highNote' : dewSpread < 4 ? 'vc.dew.someNote' : 'vc.dew.lowNote') : ''}</p>
        </Tile>
      </div>
      <p className={s.source}>{t('vc.source')}</p>
      {detail && (() => {
        const hours = wx?.hours ?? [];
        const hourLabel = (x: number) => new Date(x).toLocaleTimeString(INTL_TAG[i18n.locale], { hour: 'numeric', ...(tz ? { timeZone: tz } : {}) });
        return <DetailSheet kind={detail} onClose={() => setDetail(null)} hours={hours} dark={darkHours(hours, shownPlace.lat, shownPlace.lon)}
          cond={cond ?? null} kp={kp} clock={clock} hourLabel={hourLabel} look={look} />;
      })()}
      {moonOpen && m && now !== null && (() => {
        const md = moonDay(shownPlace.lat, shownPlace.lon, now, m.illumination, tz);
        const dateOf = (x: number) => new Date(x).toLocaleDateString(INTL_TAG[i18n.locale], { weekday: 'short', day: 'numeric', month: 'short', ...(tz ? { timeZone: tz } : {}) });
        const allDay = Math.min(...md.curve) > 0 ? t('moon.up.allDay') : Math.max(...md.curve) < 0 ? t('moon.down.allDay') : '—';
        return (
          <BottomSheet title={t('moon.label')} onClose={() => setMoonOpen(false)}>
            <div className={s.sheet}>
              <div className={s.moonHead}>
                <div>
                  <span className={s.sheetBig}>{t(`moon.${m.name}`)}</span>
                  <span className={s.sheetSub}>{t('moon.lit', { pct: Math.round(m.illumination * 100) })} · {!m.up ? t('moon.effect.none') : m.illumination < 0.25 ? t('moon.effect.faint') : m.illumination < 0.6 ? t('moon.effect.hides') : t('moon.effect.bright')}</span>
                </div>
                <MoonDisc m={m} south={shownPlace.lat < 0} size={88} />
              </div>
              <span className={s.legendTitle}>{t('vc.moonSheet.today')}</span>
              <MoonDayChart d={md} now={now} />
              <span className={s.legend}><i className={s.lgHorizon} />{t('vc.sun.horizon')}<i className={s.lgDarkBox} />{t('vc.cloudSheet.legendDark')}</span>
              <dl className={s.rows}>
                <div><dt>{t('vc.moon.rise')}</dt><dd>{md.rise ? clock(md.rise) : allDay}</dd></div>
                <div><dt>{t('vc.moon.set')}</dt><dd>{md.set ? clock(md.set) : allDay}</dd></div>
                <div><dt>{t('vc.moonSheet.moonFree')}</dt><dd>{hm(md.moonFree)}</dd></div>
                {nextPhases(now, m.phase).map(p => <div key={p.name}><dt>{t(`moon.${p.name}`)}</dt><dd>{dateOf(p.t)}</dd></div>)}
              </dl>
              <span className={s.legendTitle}>{t('vc.moonSheet.week')}</span>
              <MoonWeek lat={shownPlace.lat} lon={shownPlace.lon} from={now} tz={tz} />
              <p className={s.note}>{t('vc.moonSheet.explain')}</p>
            </div>
          </BottomSheet>
        );
      })()}
      {cloudOpen && (() => {
        const hours = wx?.cloudHours ?? [];
        const dk = darkHours(hours, shownPlace.lat, shownPlace.lon);
        const win = bestWindow(hours, dk);
        const clearest = hours.length ? hours.reduce((a, b) => (b.aurora < a.aurora ? b : a)) : null;
        const hourLabel = (x: number) => new Date(x).toLocaleTimeString(INTL_TAG[i18n.locale], { hour: 'numeric', ...(tz ? { timeZone: tz } : {}) });
        return (
          <BottomSheet title={t('vc.cloud')} onClose={() => setCloudOpen(false)}>
            <div className={s.sheet}>
              <div>
                <span className={s.sheetBig}>{cloud ? `${cloud.aurora}%` : '—'}</span>
                <span className={s.sheetSub}>{cloud ? `${cloudWord} · ${t('vc.cloudSheet.now')}` : t('common.noData')}</span>
              </div>
              {hours.length ? (
                <>
                  <span className={s.legendTitle}>{t('vc.cloudSheet.next24')}</span>
                  <CloudDayChart hours={hours} dark={dk} label={hourLabel} />
                </>
              ) : <p className={s.note}>{wx === undefined ? t('sky.checking') : t('common.noData')}</p>}
              <dl className={s.rows}>
                <div><dt>{t('vc.cloudSheet.window')}</dt><dd>{win ? t('vc.cloudSheet.range', { from: clock(win.from), to: clock(win.to) }) : t('vc.cloudSheet.noWindow')}</dd></div>
                <div><dt>{t('vc.cloudSheet.clearest')}</dt><dd>{clearest ? `${clock(clearest.t)} · ${clearest.aurora}%` : '—'}</dd></div>
                {cloud && (['low', 'mid', 'high'] as const).map(k => <div key={k}><dt>{t(`vc.cloudSheet.${k}`)}</dt><dd>{cloud.layers[k]}%</dd></div>)}
                {sat !== null && <div><dt>{t('vc.cloudSheet.satellite')}</dt><dd>{sat}%</dd></div>}
              </dl>
              <ul className={s.boxLegend}>
                {([[C.green, 'lgClear'], [C.amber, 'lgPartly'], [C.muted, 'lgCloudy'], ['dark', 'legendDark'], [`${C.cloudLow}.85)`, 'lgLow'], [`${C.cloudLow}.85)`, 'lgMid'], [`${C.cloudLow}.45)`, 'lgHigh']] as const).map(([c, k]) => (
                  <li key={k}><i className={c === 'dark' ? s.lgDarkBox : undefined} style={c === 'dark' ? undefined : { background: c }} />{t(`vc.cloudSheet.${k}`)}</li>
                ))}
              </ul>
            </div>
          </BottomSheet>
        );
      })()}
      {sunOpen && day && sun && now !== null && (
        <BottomSheet title={t('vc.dark')} onClose={() => setSunOpen(false)}>
          <div className={s.sheet}>
            <div>
              <span className={s.sheetBig}>{sun.dark ? t('vc.dark.now') : sun.darkStart ? t('vc.dark.at', { time: clock(sun.darkStart) }) : t('vc.dark.none')}</span>
              <span className={s.sheetSub}>{sun.dark ? (sun.darkEnd ? t('vc.dark.until', { time: clock(sun.darkEnd) }) : t('vc.dark.allDay')) : sun.darkStart ? t('vc.sun.tonight') : t('vc.dark.noneNote')}</span>
            </div>
            <SunDayChart d={day} now={now} large />
            <span className={s.legend}><i className={s.lgHorizon} />{t('vc.sun.horizon')}<i className={s.lgDark} />{t('vc.sun.darkLine')}</span>
            <dl className={s.rows}>
              <div><dt>{t('vc.sun.darkUntil')}</dt><dd>{day.darkUntil ? clock(day.darkUntil) : '—'}</dd></div>
              <div><dt>{t('vc.sun.firstLight')}</dt><dd>{day.firstLight ? clock(day.firstLight) : '—'}</dd></div>
              <div><dt>{t('vc.sun.sunrise')}</dt><dd>{day.sunrise ? clock(day.sunrise) : polar}</dd></div>
              <div><dt>{t('vc.sun.sunset')}</dt><dd>{day.sunset ? clock(day.sunset) : polar}</dd></div>
              <div><dt>{t('vc.sun.lastLight')}</dt><dd>{day.lastLight ? clock(day.lastLight) : '—'}</dd></div>
              <div><dt>{t('vc.sun.darkFrom')}</dt><dd>{day.darkFrom ? clock(day.darkFrom) : '—'}</dd></div>
              <div><dt>{t('vc.sun.daylight')}</dt><dd>{hm(day.daylight)}</dd></div>
              <div><dt>{t('vc.sun.darkness')}</dt><dd>{hm(day.darkness)}</dd></div>
            </dl>
            <p className={s.note}>{t('vc.sun.explain')}</p>
          </div>
        </BottomSheet>
      )}
    </section>
  );
}

// Viewing weather for a point (Open-Meteo): what decides whether you can see, photograph and stand out in
// an aurora night, beyond cloud (lib/cloud.ts): temperature and wind chill, wind, visibility, precipitation
// and dew. Used by /api/weather for the Now page's Viewing conditions card.

import { auroraCloud } from './cloud';

/** Cloud for one hour: total and by layer, and the aurora weighting (lib/cloud), %. */
export interface CloudHour { t: number; total: number; low: number; mid: number; high: number; aurora: number }

export interface WeatherHour { t: number; temp: number; precipProb: number | null; precip: number; visibility: number | null; wind: number }

/** Everything for one of the next 24 hours (for the detail sheets). */
export interface Hour24 {
  t: number; temp: number; feels: number; dew: number; humidity: number;
  precipProb: number | null; precip: number; snow: number; visibility: number | null;
  wind: number; gust: number; dir: number;
}

export interface ViewingWeather {
  /** °C */
  temp: number;
  /** Feels-like (wind chill or heat index), °C. */
  feelsLike: number;
  /** Dew point, °C. */
  dewPoint: number;
  humidity: number;
  /** km/h at 10 m; gusts km/h; direction the wind comes from, degrees. */
  wind: number;
  gusts: number;
  windDir: number;
  /** Metres (Open-Meteo caps it around 24 km in some models). */
  visibility: number | null;
  /** WMO weather code now. */
  code: number;
  /** Precipitation in the last hour and the next 12 hours, mm; highest chance in the next 12 hours, %. */
  precipNow: number;
  precipNext12h: number;
  precipProbMax: number | null;
  /** True when the next 12 hours' precipitation is mainly snow. */
  snow: boolean;
  next12h: WeatherHour[];
  /** Cloud for each of the next 24 hours. */
  cloudHours: CloudHour[];
  /** Temperature, feels-like, dew point, humidity, precipitation, visibility and wind for each of the next 24 hours. */
  hours: Hour24[];
  timeZone: string | null;
}

const CURRENT = 'temperature_2m,apparent_temperature,dew_point_2m,relative_humidity_2m,wind_speed_10m,wind_gusts_10m,wind_direction_10m,visibility,weather_code,precipitation,snowfall';
const HOURLY = 'temperature_2m,apparent_temperature,dew_point_2m,relative_humidity_2m,precipitation_probability,precipitation,snowfall,visibility,wind_speed_10m,wind_gusts_10m,wind_direction_10m,cloud_cover,cloud_cover_low,cloud_cover_mid,cloud_cover_high';

export async function viewingWeather(lat: number, lon: number): Promise<ViewingWeather | null> {
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(3)}&longitude=${lon.toFixed(3)}&current=${CURRENT}&hourly=${HOURLY}&forecast_hours=24&timezone=auto&wind_speed_unit=kmh`;
  try {
    const res = await fetch(url, { next: { revalidate: 900 } });
    if (!res.ok) return null;
    const j = await res.json();
    const c = j?.current ?? {};
    if (typeof c.temperature_2m !== 'number') return null;
    const h = j?.hourly ?? {};
    const offset = (typeof j?.utc_offset_seconds === 'number' ? j.utc_offset_seconds : 0) * 1000;
    const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
    const times = ((h.time ?? []) as string[]).map(t => Date.parse(t + 'Z') - offset);
    const cloudHours: CloudHour[] = times.map((t, i) => {
      const [total, low, mid, high] = [h.cloud_cover?.[i], h.cloud_cover_low?.[i], h.cloud_cover_mid?.[i], h.cloud_cover_high?.[i]].map(v => num(v) ?? 0);
      return { t, total, low, mid, high, aurora: auroraCloud(total, { low, mid, high }) };
    }).filter(x => Number.isFinite(x.t));
    const at = (k: string, i: number) => num((h as Record<string, unknown[]>)[k]?.[i]);
    const hours: Hour24[] = times.map((t, i) => ({
      t, temp: at('temperature_2m', i) ?? c.temperature_2m, feels: at('apparent_temperature', i) ?? at('temperature_2m', i) ?? c.temperature_2m,
      dew: at('dew_point_2m', i) ?? c.temperature_2m - 5, humidity: at('relative_humidity_2m', i) ?? 0,
      precipProb: at('precipitation_probability', i), precip: at('precipitation', i) ?? 0, snow: at('snowfall', i) ?? 0,
      visibility: at('visibility', i), wind: at('wind_speed_10m', i) ?? 0, gust: at('wind_gusts_10m', i) ?? at('wind_speed_10m', i) ?? 0, dir: at('wind_direction_10m', i) ?? 0,
    })).filter(x => Number.isFinite(x.t));
    const next12h: WeatherHour[] = ((h.time ?? []) as string[]).slice(0, 12).map((t, i) => ({
      t: Date.parse(t + 'Z') - offset,
      temp: num(h.temperature_2m?.[i]) ?? c.temperature_2m,
      precipProb: num(h.precipitation_probability?.[i]),
      precip: num(h.precipitation?.[i]) ?? 0,
      visibility: num(h.visibility?.[i]),
      wind: num(h.wind_speed_10m?.[i]) ?? 0,
    })).filter(x => Number.isFinite(x.t));
    const precipNext12h = next12h.reduce((s, x) => s + x.precip, 0);
    // Snowfall comes in cm of snow; ~1 cm of snow per mm of water, so compare it with precipitation.
    const snowCm = ((h.snowfall ?? []) as unknown[]).slice(0, 12).reduce<number>((s, v) => s + (num(v) ?? 0), 0);
    const probs = next12h.map(x => x.precipProb).filter((p): p is number => p !== null);
    return {
      temp: c.temperature_2m,
      feelsLike: num(c.apparent_temperature) ?? c.temperature_2m,
      dewPoint: num(c.dew_point_2m) ?? c.temperature_2m - 5,
      humidity: num(c.relative_humidity_2m) ?? 0,
      wind: num(c.wind_speed_10m) ?? 0,
      gusts: num(c.wind_gusts_10m) ?? num(c.wind_speed_10m) ?? 0,
      windDir: num(c.wind_direction_10m) ?? 0,
      visibility: num(c.visibility),
      code: num(c.weather_code) ?? 0,
      precipNow: num(c.precipitation) ?? 0,
      precipNext12h: Math.round(precipNext12h * 10) / 10,
      precipProbMax: probs.length ? Math.max(...probs) : null,
      snow: snowCm > 0 && snowCm >= precipNext12h * 0.5,
      next12h,
      cloudHours,
      hours,
      timeZone: typeof j?.timezone === 'string' ? j.timezone : null,
    };
  } catch {
    return null;
  }
}

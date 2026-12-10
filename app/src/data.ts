// Membership tiers, copy and map geometry. Live space-weather data comes from src/lib/feeds.ts.

export type TierId = 'free' | 'chaser';

/** Plan names and copy are translated: see `tier.{id}` and `tier.{id}.blurb` in the messages. */
export interface Tier {
  id: TierId;
  /** Yearly price in USD (Chaser is sold yearly only); 0 for the free tier. */
  y: number;
  /** Saved-location allowance. */
  locs: number;
  accent: string;
}

export const TIERS: Tier[] = [
  { id: 'free', y: 0, locs: 1, accent: '#C9D0CB' },
  { id: 'chaser', y: 6.99, locs: 10, accent: '#6CFF2B' },
];

/** Days of free trial for a first subscription (Stripe checkout, see lib/billing). */
export const TRIAL_DAYS = 7;

/** Feature (message key `feat.{id}`) and the index of the tier that introduces it. */
export const FEATS = [
  ['live', 0], ['forecast3d', 0], ['digest', 0], ['push', 1], ['kp3h', 1], ['outlook27', 1],
  ['hourly', 1], ['solarGraphs', 1], ['substorm', 1], ['darkSky', 1], ['locations10', 1],
] as const;

/** Comparison rows: label `cmp.{id}`, cells `cmp.{id}.{tier}`. A cell reading "—" means not included. */
export const COMPARE = ['locations', 'channels', 'speed', 'range', 'detail', 'solar', 'cloud', 'substorm', 'history'] as const;

/** Index into TIERS of the first plan that includes each gated feature. */
/** Sky view itself is free (phones); Chaser can turn off the location and "Made with" caption on its photos (#93). */
export const ENTITLEMENTS = { kp3h: 1, outlook27: 1, solarGraphs: 1, photoMarkOff: 1, elegantMap: 1 } as const;

export const C = {
  green: '#6CFF2B',
  darkGreen: '#2FA84A',
  amber: '#E6B800',
  orange: '#FF9A3C',
  red: '#F06A6A',
  muted: '#9AA39D',
  soft: '#C9D0CB',
  line: '#1d211e',
  line2: '#2a302c',
  dash: '#4a504c',
} as const;

/**
 * Colours for charts and data cards. `C` is the standard set; `CE` is Elegant Mode's (lib/elegant): the same
 * roles in quieter, instrument-like tones. Components that follow the mode take one from usePalette().
 */
export const PALETTE = {
  ...C,
  blue: '#5fb8ff', purple: '#b06bdc', grey: '#8a928d', densityLo: '#3a6f99', densityHi: '#c6e8ff',
  now: '#3d8bff', nowBg: '#0e2340', moderate: '#ff4f9a', strong: '#d65cff', moon: '#e8d27a',
  /** Dark-enough hours on charts, the plot's background and grid, the bright and dim data lines. */
  darkShade: 'rgba(108,255,43,.07)', plot: '#070908', plotAlt: '#0b0f14', grid: '#1d211e', gridDash: '#3A403C',
  horizon: '#8a90a6', ink: '#F2F0E6', inkDim: '#5d636e', skyTop: '#26304a', skyBottom: '#141a28', twilight: '#121614', night: '#05070a',
  cloudLow: 'rgba(95,184,255,', icon: '',
};
export type Palette = { [K in keyof typeof PALETTE]: string };
export const CE: Palette = {
  green: '#6fe3a8', darkGreen: '#2a9d6e', amber: '#d6b25e', orange: '#d98f5c', red: '#e08080',
  muted: '#8a939b', soft: '#c3cad1', line: '#171b1f', line2: '#22272c', dash: '#3a4046',
  blue: '#7fb2d9', purple: '#9d8cd6', grey: '#7c858d', densityLo: '#3d5f7a', densityHi: '#cfe3f2',
  now: '#9fb4c8', nowBg: '#1a232c', moderate: '#d9789f', strong: '#b48ad6', moon: '#d9cf9e',
  darkShade: 'rgba(111,227,168,.06)', plot: '#07090b', plotAlt: '#090c0f', grid: '#171b1f', gridDash: '#2e343a',
  horizon: '#7d8894', ink: '#e8edf1', inkDim: '#4d555d', skyTop: '#1c2633', skyBottom: '#0f141b', twilight: '#0e1215', night: '#05070a',
  cloudLow: 'rgba(127,178,217,', icon: '#9fb0bd',
};

export const f = (n: number) => +n.toFixed(1);

export const kpColor = (k: number, observed = false) =>
  k >= 5 ? (observed ? '#C04F52' : C.red) : k >= 4 ? (observed ? '#B08F0C' : C.amber) : (observed ? '#1F6B33' : C.darkGreen);

/** Bar colour for a Kp value: green below 3, yellow from 3, orange from 4, red from 5 (G1 storm). */
export const kpBarColor = (k: number, P: { red: string; orange: string; amber: string; darkGreen: string } = C) => (k >= 5 ? P.red : k >= 4 ? P.orange : k >= 3 ? P.amber : P.darkGreen);

// ---- Polar auroral-oval map ----
const K = 4.2, CTR = 240;
const pol = (lat: number, lon: number): [number, number] => {
  const r = (90 - lat) * K, a = (90 - (lon + 100)) * Math.PI / 180;
  return [CTR + r * Math.cos(a), CTR + r * Math.sin(a)];
};

export const polar = {
  rings: [80, 70, 60, 50, 40].map(l => ({ r: (90 - l) * K, ly: CTR - (90 - l) * K - 4, lbl: l + '°' })),
  meridians: [...Array(12)].map((_, i) => { const a = i * Math.PI / 6; return { x: f(CTR + 240 * Math.cos(a)), y: f(CTR + 240 * Math.sin(a)) }; }),
  cities: ([
    ['Fairbanks', 64.8, -147.7], ['Anchorage', 61.2, -149.9, 1], ['Yellowknife', 62.5, -114.4], ['Churchill', 58.8, -94.2],
    ['Edmonton', 53.5, -113.5, 1], ['Winnipeg', 49.9, -97.1], ['Seattle', 47.6, -122.3, 1], ['Minneapolis', 45, -93.3],
    ['Montreal', 45.5, -73.6], ['Chicago', 41.9, -87.6], ['Reykjavík', 64.1, -21.9],
  ] as [string, number, number, number?][]).map(([name, lat, lon, e]) => {
    const [x, y] = pol(lat, lon);
    return { name, x: f(x), y: f(y), tx: f(x + (e ? -6 : 6)), ty: f(y + 4), anchor: (e ? 'end' : 'start') as 'end' | 'start' };
  }),
};

export type TriggerKey = 'kp' | 'cme' | 'clear' | 'bz' | 'sub' | 'coupling' | 'flare';
export type ChannelKey = 'email' | 'push' | 'sms';

/** [key, minimum tier index]; label `trigger.{key}`, detail `trigger.{key}.sub`. */
export const TRIGGER_DEFS: [TriggerKey, number][] = [['kp', 0], ['clear', 1], ['bz', 1], ['sub', 1], ['coupling', 1], ['cme', 1], ['flare', 1]];
/** The alert types on the Alerts screen's "More alert types" list, in that order (all Chaser). */
export const TECH_TRIGGERS = ['bz', 'sub', 'coupling', 'cme', 'flare'] as const;

/** [key, minimum tier index]; label `channel.{key}`, detail `channel.{key}.sub` (email shows the account address instead). */
// SMS is not offered (`sms` stays in saved settings, always off).
export const CHANNEL_DEFS: [Exclude<ChannelKey, 'sms'>, number][] = [['email', 0], ['push', 1]];

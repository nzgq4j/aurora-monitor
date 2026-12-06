// Help-centre screenshots (public/support/shots/{lang}/{name}.webp), in every language, from a local build
// running on sample data and signed in as a sample Chaser member (nothing reaches a real account).
// The part an article talks about gets a green ring.
//
// Usage, from app/: build and start a local server with mock feeds (see docs/support-content.md), then
//   PW_ROOT=$(npm root -g) node scripts/support-shots.mjs [en,de,...] [name,name,...]
import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';

const require = createRequire(process.env.PW_ROOT ? process.env.PW_ROOT + '/' : import.meta.url);
const { chromium } = require('playwright');
const sharp = createRequire(import.meta.url)('sharp');

const BASE = process.env.BASE ?? 'http://localhost:3000';
const ROOT = new URL('..', import.meta.url).pathname;
const OUT = path.join(ROOT, 'public/support/shots');
const LANGS = (process.argv[2] || 'en,es,fr,de,nl,nb,da,sv,fi,ru').split(',');
const ONLY = process.argv[3] ? process.argv[3].split(',') : null;
const WIDTH = 720;

/** A message from the app's own files, so labels match the language. */
const msg = (lang, key) => {
  const src = fs.readFileSync(path.join(ROOT, `src/i18n/messages/${lang}.ts`), 'utf8');
  const m = src.match(new RegExp(`^  '${key.replace(/\./g, '\\.')}': (['"])(.*?)\\1,`, 'm'));
  return m ? m[2] : key;
};

// The sample member: signed in (the mock Supabase project 'mockref'), on Chaser through Google Play.
const UID = '11111111-2222-3333-4444-555555555555';
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const exp = Math.floor(Date.now() / 1000) + 86400 * 3;
const jwt = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: UID, exp, role: 'authenticated', email: 'member@example.com', aud: 'authenticated' })}.sig`;
const user = { id: UID, aud: 'authenticated', role: 'authenticated', email: 'member@example.com', app_metadata: { provider: 'email', providers: ['email'] }, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' };
const session = { access_token: jwt, refresh_token: 'r', expires_at: exp, expires_in: 86400, token_type: 'bearer', user };
const LOCS = [
  { id: 'l1', user_id: UID, name: 'Tromsø, Troms, Norway', lat: 69.65, lon: 18.96, source: 'manual', is_home: true, created_at: '2026-10-01T00:00:00Z' },
  { id: 'l2', user_id: UID, name: 'Abisko, Norrbotten, Sweden', lat: 68.35, lon: 18.83, source: 'manual', is_home: false, created_at: '2026-10-02T00:00:00Z' },
];
const ach = (kind, ref, days, value = null) => ({ kind, ref, at: new Date(Date.now() - days * 864e5).toISOString(), value, points: 10 });
const ACHIEVEMENTS = [
  ...Array.from({ length: 12 }, (_, i) => ach('report', `r${i}`, 40 - i * 3, 5)),
  ...Array.from({ length: 4 }, (_, i) => ach('corroborate', `c${i}`, 30 - i * 5)),
  ach('kp5', 'once', 20, 5.33), ach('first_light', 'f1', 18), ach('south', 'best', 12, 65.8),
  ...Array.from({ length: 6 }, (_, i) => ach('place', `p${i}`, 30 - i)), ach('road_trip', 't1', 9, 180),
  ...Array.from({ length: 11 }, (_, i) => ach('night', `n${i}`, 40 - i * 3)), ach('season', 'autumn', 10), ach('equinox', '2026-autumn', 30),
];

/** Each picture: the page, what to capture (an element, or the screen) and what to ring. */
const SHOTS = [
  { name: 'tonight-card', path: '', target: 'section.tonight' },
  { name: 'tonight-saw-it', path: '', target: 'section.tonight', ring: '.sighting-btn', crop: '.sighting' },
  { name: 'badges', path: '/badges' },
  { name: 'you-billing', path: '/dashboard', ring: l => `button:has-text("${msg(l, 'billing.playManage')}")`,
    setup: async (p, l) => { await p.locator('.you-row', { hasText: msg(l, 'you.plan') }).first().click(); await p.waitForTimeout(1200); } },
  { name: 'you-delete', path: '/dashboard', ring: l => `.you-row:has-text("${msg(l, 'footer.deleteAccount')}")`, scrollTo: l => `.you-row:has-text("${msg(l, 'footer.deleteAccount')}")` },
  // Getting started guides (content/support/{lang}/start).
  { name: 'signin', path: '/signin?mode=signup', signedOut: true },
  { name: 'tonight-places', path: '', full: true, setup: async p => { await p.locator('.tonight-place').first().click(); await p.waitForTimeout(800); } },
  { name: 'you-locations', path: '/dashboard', setup: async (p, l) => { await p.locator('.you-row', { hasText: msg(l, 'you.locations') }).first().click(); await p.waitForTimeout(1200); } },
  { name: 'now-top', path: '' },
  { name: 'viewing-conditions', path: '', target: 'section[aria-labelledby="viewing-conditions"]', height: 2200, wait: 4000 },
  { name: 'vc-cloud', path: '', full: true, height: 1010, wait: 4000, setup: async (p, l) => {
      await p.locator(`button[aria-label="${msg(l, 'vc.cloudSheet.open')}"]`).first().click(); await p.waitForTimeout(1200); } },
  { name: 'map', path: '/map', full: true, wait: 6000 },
  { name: 'map-layers', path: '/map', full: true, wait: 6000, setup: async (p, l) => { await p.locator(`[aria-label="${msg(l, 'map.panel.expand')}"]`).first().click(); await p.waitForTimeout(1200);
      await p.locator('.you-row', { hasText: msg(l, 'map.layers') }).first().click(); await p.waitForTimeout(1200); } },
  { name: 'sun', path: '/sun', target: '.detail-card', wait: 4000, setup: async p => { await p.locator('.detail-toggle').first().click(); await p.waitForTimeout(1000); } },
  { name: 'alerts', path: '/alerts' },
  { name: 'alerts-levels', path: '/alerts', target: '.alert-rule' },
  { name: 'gallery-post', path: '/gallery/post' },
  { name: 'badges-redeem', path: '/badges', full: true, setup: async (p, l) => { await p.locator('button', { hasText: msg(l, 'badges.redeem.open') }).first().click(); await p.waitForTimeout(1000); } },
  { name: 'you-settings', path: '/dashboard', ring: l => `.you-group:has(.you-row:has-text("${msg(l, 'lang.h2')}"))`, scrollTo: l => `.you-row:has-text("${msg(l, 'lang.h2')}")` },
  { name: 'plans', path: '/plans' },
];

// Midday today (UTC 11:00, noon in Tromsø), the time every picture is taken at.
const noonTime = (() => { const d = new Date(); d.setUTCHours(11, 0, 0, 0); return d.getTime(); })();
const H = 36e5;
/** /api/conditions for Tromsø: a moderate aurora chance, some cloud, and the Kp the place needs. */
const sampleConditions = now => ({
  lat: 69.65, lon: 18.96, aurora: { overhead: 18, nearby: 34, forecastAt: now },
  cloud: { now: 40, aurora: 28, layers: { low: 10, mid: 15, high: 60 }, timeZone: 'Europe/Oslo',
    next12h: Array.from({ length: 12 }, (_, i) => ({ t: now + i * H, pct: [28, 30, 25, 18, 12, 9, 14, 20, 35, 50, 55, 60][i] })) },
  satellite: { pct: 22 }, sun: { altitude: -4, dark: false, changesAt: now + 4 * H }, magLat: 66.7, kpNeeded: 0,
});
/** /api/weather for Tromsø: a cold, mostly dry winter day with a snow shower. */
const sampleWeather = now => {
  const start = now - (now % H);
  const hours = Array.from({ length: 24 }, (_, i) => {
    const temp = -6 - 3 * Math.sin(i / 24 * Math.PI * 2 + 1);
    const precip = [0, 0, 0, 0.1, 0.3, 0.4, 0.2, 0, 0, 0, 0, 0, 0, 0, 0, 0.1, 0.2, 0.1, 0, 0, 0, 0, 0, 0][i];
    return { t: start + i * H, temp, feels: temp - 6 - (i % 5), dew: temp - 1.5 - Math.abs(Math.sin(i / 4)) * 3, humidity: 85 + (i % 4) * 3,
      precipProb: [10, 10, 20, 35, 50, 60, 40, 20, 10, 5, 0, 0, 0, 5, 10, 20, 30, 25, 15, 10, 5, 5, 10, 15][i], precip, snow: precip,
      visibility: [24000, 22000, 18000, 9000, 4000, 3000, 6000, 15000, 24000, 24000, 24000, 24000, 24000, 20000, 16000, 8000, 5000, 9000, 16000, 22000, 24000, 24000, 24000, 24000][i],
      wind: 12 + 8 * Math.sin(i / 5), gust: 22 + 14 * Math.sin(i / 5), dir: 200 + i * 3 };
  });
  const lo = [60, 55, 40, 20, 10, 5, 5, 8, 15, 30, 45, 60, 70, 65, 50, 35, 20, 10, 8, 12, 25, 40, 55, 60];
  const mi = [30, 25, 20, 15, 10, 5, 5, 5, 10, 20, 25, 30, 35, 30, 25, 20, 10, 5, 5, 8, 15, 20, 25, 30];
  const hi = [40, 40, 50, 60, 60, 50, 40, 30, 30, 40, 50, 60, 70, 70, 60, 50, 40, 30, 30, 40, 50, 60, 60, 60];
  const cloudHours = hours.map((h, i) => ({ t: h.t, total: Math.max(lo[i], mi[i], hi[i]), low: lo[i], mid: mi[i], high: hi[i],
    aurora: Math.round(Math.min(100, 100 * (1 - (1 - lo[i] / 100) * (1 - mi[i] / 100) * (1 - hi[i] / 200)))) }));
  return { temp: -7.4, feelsLike: -13.8, dewPoint: -9.1, humidity: 87, wind: 16, gusts: 31, windDir: 200, visibility: 24100, code: 2,
    precipNow: 0, precipNext12h: 0.6, precipProbMax: 35, snow: true, next12h: [], hours, cloudHours, timeZone: 'Europe/Oslo' };
};

const b = await chromium.launch();
for (const lang of LANGS) {
  fs.mkdirSync(path.join(OUT, lang), { recursive: true });
  const profile = { id: UID, display_name: 'Aurora', plan: 'chaser', billing_cycle: 'annual', trial_ends_at: null, created_at: '2026-01-01T00:00:00Z', locale: lang,
    stripe_customer_id: null, subscription_status: 'active', current_period_end: '2027-10-01T00:00:00Z', cancel_at_period_end: false, billing_source: 'play', play_purchase_token: 'sample' };
  for (const s of SHOTS) {
    if (ONLY && !ONLY.includes(s.name)) continue;
    const ctx = await b.newContext({ viewport: { width: 390, height: s.height ?? 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, serviceWorkers: 'block', locale: lang });
    await ctx.addCookies([{ name: 'pl.lang', value: lang, url: BASE }]);
    await ctx.addInitScript(([sess, locs]) => {
      if (sess) localStorage.setItem('sb-mockref-auth-token', sess);
      localStorage.setItem('oval.locations.v1', JSON.stringify(locs.map(l => ({ id: l.id, name: l.name, lat: l.lat, lon: l.lon, source: 'search', isHome: l.is_home, createdAt: l.created_at }))));
      localStorage.setItem('pl.a2hs.dismissed', '1');
      localStorage.setItem('pl.intro', 'done');
    }, [s.signedOut ? null : JSON.stringify(session), LOCS]);
    await ctx.route('**/mockref.supabase.co/**', async route => {
      const r = route.request(), u = new URL(r.url());
      const obj = (r.headers()['accept'] || '').includes('vnd.pgrst.object');
      const json = d => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(d) });
      if (s.signedOut) return json(obj ? null : []);
      if (u.pathname === '/auth/v1/user') return json(user);
      if (u.pathname.endsWith('/profiles')) return json(obj ? profile : [profile]);
      if (u.pathname.endsWith('/locations')) return json(LOCS);
      if (u.pathname.endsWith('/achievements')) return json(ACHIEVEMENTS);
      if (u.pathname.endsWith('/rpc/my_member')) return json([{ handle: 'aurora_tromso', points: 640, helpful: 12, is_admin: false }]);
      return json(obj ? null : []);
    });
    // Sample sky and weather for Viewing conditions (the live feeds aren't reached from a local build).
    await ctx.route('**/api/conditions**', r => r.fulfill({ json: sampleConditions(noonTime) }));
    await ctx.route('**/api/weather**', r => r.fulfill({ json: sampleWeather(noonTime) }));
    // Every picture at midday today in Tromsø, so each language shows the same thing (daylight: "Too light",
    // and "I saw it" waiting for dark, as the articles describe).
    await ctx.clock.install({ time: new Date(noonTime) });
    const p = await ctx.newPage();
    await p.goto(`${BASE}/${lang}${s.path}`, { waitUntil: 'load', timeout: 120000 });
    await p.waitForTimeout(s.wait ?? 2500);
    if (s.setup) try { await s.setup(p, lang); } catch (e) { console.warn(lang, s.name, 'setup failed:', e.message.split('\n')[0]); }
    const scroll = typeof s.scrollTo === 'function' ? s.scrollTo(lang) : s.scrollTo;
    if (scroll) await p.locator(scroll).first().evaluate(el => window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 360));
    if (s.target) await p.locator(s.target).first().scrollIntoViewIfNeeded();
    // Let sheets and sub-screens finish sliding in before anything is measured.
    await p.waitForTimeout(1500);
    const ring = typeof s.ring === 'function' ? s.ring(lang) : s.ring;
    // A rounded ring on a layer over the screen, drawn last: with room around a bare text button, and just inside
    // anything with its own padding, like a list row (whose rounded list would otherwise cut it off). Nothing moves.
    if (ring) await p.locator(ring).first().evaluate(el => {
      // A bare text button (no padding of its own) is ringed around its text with room to spare.
      const box = el.getBoundingClientRect(), small = parseFloat(getComputedStyle(el).paddingLeft) < 4;
      const range = document.createRange(); range.selectNodeContents(el);
      const r = small ? range.getBoundingClientRect() : box, pad = small ? 10 : -1;
      const d = document.createElement('div');
      Object.assign(d.style, { position: 'fixed', left: `${r.left - pad}px`, top: `${r.top - pad}px`, width: `${r.width + pad * 2}px`, height: `${r.height + pad * 2}px`,
        border: '3px solid #6CFF2B', borderRadius: '14px', boxSizing: 'border-box', pointerEvents: 'none', zIndex: 2147483647 });
      document.body.appendChild(d);
    }).catch(() => console.warn(lang, s.name, 'no ring target'));
    let png;
    if (s.target) {
      // The tab bar floats over the page; keep it off pictures of one part.
      await p.addStyleTag({ content: '.tabbar { display: none !important; }' });
      const el = p.locator(s.target).first();
      if (s.crop) {
        // Just the part around one control, with a margin.
        const box = await p.locator(s.crop).first().boundingBox();
        const card = await el.boundingBox();
        png = await p.screenshot({ clip: { x: card.x, y: box.y - 16, width: card.width, height: box.height + 32 } });
      } else png = await el.screenshot();
    } else if (s.full) {
      // The whole screen, for sheets and the map.
      png = await p.screenshot();
    } else {
      // The screen as the user sees it, without the tab bar.
      await p.addStyleTag({ content: '.tabbar { display: none !important; }' });
      // Stop below the last thing on screen rather than showing empty space.
      const vh = p.viewportSize().height;
      const bottom = await p.evaluate(() => Math.max(...[...document.querySelectorAll('main *')].map(e => e.getBoundingClientRect().bottom).filter(b => b > 0 && b <= innerHeight)));
      png = await p.screenshot({ clip: { x: 0, y: 0, width: p.viewportSize().width, height: Math.min(vh, Math.ceil(bottom) + 24) } });
    }
    await sharp(png).resize({ width: WIDTH, withoutEnlargement: true }).webp({ quality: 82 }).toFile(path.join(OUT, lang, `${s.name}.webp`));
    await ctx.close();
  }
  console.log(lang, 'done');
}
await b.close();

// Annotated captures of the live Polar Lights map (https://www.polarlights.io/map) for the Learn articles.
//
// Usage (from app/):   node scripts/learn-captures.mjs [v1-3 v8-2 ...]
//   Needs `playwright` (with Chromium) and `sharp`. If Playwright is installed elsewhere, set PW_ROOT to the
//   node_modules folder that holds it. Writes public/learn/viz/{v1-3,v8-2,v12-4,v13-4,v13-5}.webp.
//   Optional env: BASE (default https://www.polarlights.io), RAW_DIR (also save the raw PNG captures there).
//   Self-test of the annotation step only (no network): node scripts/learn-captures.mjs --selftest <outDir>
//
// The captures show LIVE conditions at the moment the script runs: the OVATION oval, the day/night line,
// cloud and the location card all change. On quiet nights (low Kp) the oval is faint and narrow, so
// re-run on a more active night if a figure needs a bright oval. Nothing is drawn onto the map except the
// numbered callouts; for the globe figure the overlay panels (legend, location card) are hidden so the
// globe is not covered.
//
// Each figure: capture at 1440x900 CSS px, deviceScaleFactor 1.5 (the card figure at 3), crop, then an
// HTML page places the capture with numbered callouts and a key; that page is screenshotted at 1600 px wide
// and encoded as WebP (quality 82). One failure does not stop the others; the exit code is non-zero only
// if every figure fails.

import { createRequire } from 'module';
import { mkdirSync, writeFileSync } from 'fs';
import { join } from 'path';

const require = createRequire(process.env.PW_ROOT ? process.env.PW_ROOT.replace(/\/?$/, '/') : import.meta.url);
const { chromium } = require('playwright');
const sharp = (await import('sharp')).default;

const BASE = (process.env.BASE ?? 'https://www.polarlights.io').replace(/\/$/, '');
const OUT_DIR = new URL('../public/learn/viz/', import.meta.url).pathname;
const RAW_DIR = process.env.RAW_DIR || '';
const W = 1440, H = 900, DSF = 1.5;
const OUT_W = 1600;

// Colours and fonts of the Learn figures.
const S = { bg: '#000', panel: '#0B0F0C', line: '#2A302C', green: '#6CFF2B', text: '#FFFFFF', soft: '#C9D0CB', muted: '#9AA39D' };
const FONTS = 'https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@62..125,400..900&family=Barlow:wght@400;500;600;700&family=JetBrains+Mono:wght@400;600&display=block';

// Reference cities the 2D map labels (same list as the app), used to work out the map's projection.
const CITIES = {
  Fairbanks: [64.84, -147.72], Anchorage: [61.22, -149.9], Yellowknife: [62.45, -114.37], Churchill: [58.77, -94.17],
  Edmonton: [53.55, -113.49], Winnipeg: [49.9, -97.14], Seattle: [47.61, -122.33], Minneapolis: [44.98, -93.27],
  Montreal: [45.5, -73.57], Chicago: [41.88, -87.63], 'Reykjavík': [64.15, -21.94], 'Tromsø': [69.65, 18.96],
  Oslo: [59.91, 10.75], Stockholm: [59.33, 18.07], Helsinki: [60.17, 24.94], Edinburgh: [55.95, -3.19], Rovaniemi: [66.5, 25.73],
};
const TROMSO = { id: 'learn-capture-tromso', name: 'Tromsø, Norway', lat: 69.6496, lon: 18.956, source: 'manual', isHome: true, createdAt: '2026-01-01T00:00:00.000Z' };
const LAYERS_OFF = { aurora: false, clouds: false, night: false, best: false, sightings: false, saved: false, lights: false };

const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const rad = Math.PI / 180;
const utStamp = d => `${d.toISOString().slice(0, 10)} ${d.toISOString().slice(11, 16)} UT`;

// ---------------------------------------------------------------------------------------------------------
// Browser and page set-up

let browser;
async function getBrowser() {
  if (browser?.isConnected()) return browser;
  // SwiftShader gives headless Chromium WebGL without a GPU (the 3D globe is three.js).
  browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'] });
  return browser;
}

/** A fresh context on /map with the layers, view and saved places set before the app loads. */
async function openMap({ layers, view = '2d', home = null, dsf = DSF }) {
  const b = await getBrowser();
  const ctx = await b.newContext({
    viewport: { width: W, height: H }, deviceScaleFactor: dsf, serviceWorkers: 'block',
    locale: 'en-GB', timezoneId: 'UTC', colorScheme: 'dark',
    // Reduced motion stops the globe's slow auto-turn and the pulsing Home ring, so captures are repeatable.
    reducedMotion: 'reduce',
  });
  await ctx.addInitScript(([layers, view, places]) => {
    try {
      localStorage.setItem('pl.intro', 'done'); // skip onboarding
      localStorage.setItem('pl.map.layers', JSON.stringify(layers));
      localStorage.setItem('pl.map.view', view);
      localStorage.setItem('oval.locations.v1', JSON.stringify(places));
    } catch { /* storage unavailable */ }
  }, [{ ...LAYERS_OFF, ...layers }, view, home ? [home] : []]);
  const page = await ctx.newPage();
  page.setDefaultTimeout(30000);
  page.on('pageerror', e => log('  page error:', e.message.slice(0, 200)));
  let ok = false;
  for (let i = 1; i <= 2 && !ok; i++) {
    try {
      await page.goto(`${BASE}/map`, { waitUntil: 'domcontentloaded', timeout: 60000 });
      await page.waitForSelector('.aurora-map', { timeout: 45000 });
      ok = true;
    } catch (e) { log(`  load attempt ${i} failed: ${e.message.split('\n')[0]}`); }
  }
  if (!ok) { await ctx.close(); throw new Error('map page did not load'); }
  await page.waitForLoadState('networkidle', { timeout: 30000 }).catch(() => log('  (network not idle after 30 s; continuing)'));
  await page.waitForFunction(() => document.fonts?.status === 'loaded', null, { timeout: 15000 }).catch(() => {});
  return { ctx, page };
}

/** Wait for the 2D map's live oval: the legend's "· HH:MM UT" appears once the OVATION grid is drawn. */
async function waitFor2D(page, { needOval = true } = {}) {
  await page.waitForSelector('.map-city', { timeout: 30000 }).catch(() => log('  (no city labels yet)'));
  if (needOval) {
    await page.waitForFunction(() => /\d\d:\d\d UT/.test(document.querySelector('details.map-legend')?.textContent || ''), null, { timeout: 45000 })
      .catch(() => log('  (legend has no forecast time: the oval may not have loaded)'));
  }
  const status = await page.locator('.map-status').allTextContents().catch(() => []);
  if (status.length) log('  map status:', status.join(' | '));
  await page.waitForTimeout(5000); // overlays are painted after the browser has painted the frame
}

/** Wait for the globe: its status line ("Loading…") goes away when imagery and the oval are in. */
async function waitForGlobe(page) {
  await page.waitForSelector('.aurora-map.globe canvas', { timeout: 60000 });
  const t0 = Date.now();
  await page.waitForFunction(() => !document.querySelector('.map-status'), null, { timeout: 120000 })
    .catch(async () => log('  globe status still showing:', await page.locator('.map-status').allTextContents()));
  log(`  globe ready after ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  await page.waitForLoadState('networkidle', { timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(10000); // zoom tiles and the first frames under SwiftShader are slow
}

/** Turn a layer on or off with the "Map layers" menu (as a user would), then close the menu. */
async function setLayer(page, name, on) {
  await page.getByRole('button', { name: /Map layers/ }).first().click();
  const sw = page.getByRole('switch', { name, exact: true }).first();
  await sw.waitFor({ timeout: 10000 });
  if ((await sw.getAttribute('aria-checked')) !== String(on)) await sw.click();
  await page.keyboard.press('Escape');
  await page.waitForTimeout(400);
}

const rectOf = (page, selector) => page.evaluate(sel => {
  const e = document.querySelector(sel);
  if (!e) return null;
  const r = e.getBoundingClientRect();
  return r.width && r.height ? { x: r.x, y: r.y, w: r.width, h: r.height } : null;
}, selector);

/** Bounding box of a substring inside an element's text (for pointing at "15:00 UT" or "Cloud 98%"). */
const textRect = (page, selector, re) => page.evaluate(([sel, src]) => {
  const root = document.querySelector(sel);
  if (!root) return null;
  const rx = new RegExp(src);
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    const m = rx.exec(n.textContent);
    if (!m) continue;
    const range = document.createRange();
    range.setStart(n, m.index); range.setEnd(n, m.index + m[0].length);
    const r = range.getBoundingClientRect();
    return { x: r.x, y: r.y, w: r.width, h: r.height, text: m[0] };
  }
  return null;
}, [selector, re.source]);

async function capture(page, clip, name) {
  const png = await page.screenshot({ clip: { x: clip.x, y: clip.y, width: clip.w, height: clip.h }, animations: 'disabled' });
  if (RAW_DIR) { mkdirSync(RAW_DIR, { recursive: true }); writeFileSync(join(RAW_DIR, `${name}.png`), png); }
  return png;
}

const relTo = (r, clip) => r && ({ ...r, x: r.x - clip.x, y: r.y - clip.y });
const centre = r => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });
const inside = (p, clip, m = 0) => p && p.x >= m && p.y >= m && p.x <= clip.w - m && p.y <= clip.h - m;

// ---------------------------------------------------------------------------------------------------------
// 2D map projection, worked out from the city dots the map draws (Leaflet's Web Mercator)

async function fitProjection(page) {
  const dots = await page.evaluate(() => [...document.querySelectorAll('.map-city')].map(c => {
    const i = c.querySelector('i'), r = i?.getBoundingClientRect();
    return r && r.width ? { name: c.textContent.trim(), x: r.x + r.width / 2, y: r.y + r.height / 2 } : null;
  }).filter(Boolean));
  const pts = dots.filter(d => CITIES[d.name] && d.x > -50 && d.x < W + 50 && d.y > -50 && d.y < H + 50)
    .map(d => ({ ...d, lat: CITIES[d.name][0], lon: CITIES[d.name][1], m: Math.log(Math.tan(Math.PI / 4 + (CITIES[d.name][0] * rad) / 2)) }));
  if (new Set(pts.map(p => p.lat)).size < 2) throw new Error('not enough city labels in view to locate the map');
  // y = c - s·m (m = Mercator y); x = a + s·λ, with copies of the world every 2πs.
  const mm = pts.reduce((t, p) => t + p.m, 0) / pts.length, my = pts.reduce((t, p) => t + p.y, 0) / pts.length;
  const s = -pts.reduce((t, p) => t + (p.m - mm) * (p.y - my), 0) / pts.reduce((t, p) => t + (p.m - mm) ** 2, 0);
  const c = my + s * mm, P = 2 * Math.PI * s;
  const a0 = pts[0].x - s * pts[0].lon * rad;
  const a = pts.reduce((t, p) => { const ai = p.x - s * p.lon * rad; return t + ai - P * Math.round((ai - a0) / P); }, 0) / pts.length;
  const toPx = (lat, lon) => {
    let x = a + s * lon * rad;
    x -= P * Math.round((x - W / 2) / P);
    return { x, y: c - s * Math.log(Math.tan(Math.PI / 4 + (lat * rad) / 2)) };
  };
  const toGeo = (x, y) => {
    let lon = (x - a) / s / rad;
    lon = ((lon + 540) % 360) - 180;
    return { lat: (2 * Math.atan(Math.exp((c - y) / s)) - Math.PI / 2) / rad, lon };
  };
  const zoom = Math.log2((2 * Math.PI * s) / 256);
  return { toPx, toGeo, zoom, n: pts.length };
}

/** Sun altitude (degrees) at a place and time (low-precision solar position, ample for a day/night map). */
function sunAlt(lat, lon, t) {
  const d = t / 864e5 - 10957.5; // days since J2000.0
  const g = (357.529 + 0.98560028 * d) * rad;
  const q = 280.459 + 0.98564736 * d;
  const L = (q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * rad;
  const e = (23.439 - 0.00000036 * d) * rad;
  const dec = Math.asin(Math.sin(e) * Math.sin(L));
  const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L)) / rad;
  const gmst = (18.697374558 + 24.06570982441908 * d) % 24;
  const ha = (gmst * 15 + lon - ra) * rad;
  return Math.asin(Math.sin(lat * rad) * Math.sin(dec) + Math.cos(lat * rad) * Math.cos(dec) * Math.cos(ha)) / rad;
}

// ---------------------------------------------------------------------------------------------------------
// Pixel helpers (sharp raw RGBA at the capture's device scale)

async function raw(png) {
  const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, w: info.width, h: info.height };
}

/** Mean luminance in a square around a point given in CSS px of the capture. */
function lumAt(img, x, y, scale, r = 6) {
  let t = 0, n = 0;
  const cx = Math.round(x * scale), cy = Math.round(y * scale), rr = Math.round(r * scale);
  for (let j = cy - rr; j <= cy + rr; j++) for (let i = cx - rr; i <= cx + rr; i++) {
    if (i < 0 || j < 0 || i >= img.w || j >= img.h) continue;
    const o = (j * img.w + i) * 4;
    t += 0.2126 * img.data[o] + 0.7152 * img.data[o + 1] + 0.0722 * img.data[o + 2]; n++;
  }
  return n ? t / n : 0;
}

/**
 * Where the aurora layer changes the picture: compare captures with the layer on and off, in blocks.
 * Returns the block with the strongest change (brightest part of the oval) and a block on the oval far
 * from it, both in CSS px of the capture, or null if the oval is too faint to find.
 */
async function ovalFromDiff(onPng, offPng, scale, exclude = []) {
  const A = await raw(onPng), B = await raw(offPng);
  if (A.w !== B.w || A.h !== B.h) return null;
  const bs = Math.max(4, Math.round(8 * scale)); // 8 CSS px blocks
  const cols = Math.floor(A.w / bs), rows = Math.floor(A.h / bs);
  const blocks = [];
  for (let by = 0; by < rows; by++) for (let bx = 0; bx < cols; bx++) {
    const cx = (bx + 0.5) * bs / scale, cy = (by + 0.5) * bs / scale;
    if (exclude.some(r => cx >= r.x - 6 && cx <= r.x + r.w + 6 && cy >= r.y - 6 && cy <= r.y + r.h + 6)) continue;
    let t = 0;
    for (let j = by * bs; j < (by + 1) * bs; j++) for (let i = bx * bs; i < (bx + 1) * bs; i++) {
      const o = (j * A.w + i) * 4;
      t += Math.abs(A.data[o] - B.data[o]) + Math.abs(A.data[o + 1] - B.data[o + 1]) + Math.abs(A.data[o + 2] - B.data[o + 2]);
    }
    blocks.push({ x: cx, y: cy, v: t / (bs * bs) });
  }
  const on = blocks.filter(b => b.v > 12);
  if (on.length < 6) return { count: on.length, brightest: null, other: null };
  // Brightest: the strongest block after a 3x3 smoothing, so one stray pixel can't win.
  const key = (x, y) => `${Math.round(x)},${Math.round(y)}`;
  const map = new Map(blocks.map(b => [key(b.x, b.y), b.v]));
  const step = bs / scale;
  let best = null;
  for (const b of on) {
    let t = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) t += map.get(key(b.x + dx * step, b.y + dy * step)) ?? 0;
    if (!best || t > best.t) best = { ...b, t };
  }
  // Another point on the oval: the farthest clearly-coloured block from the brightest one.
  const strong = on.filter(b => b.v > 25);
  const pool = strong.length >= 6 ? strong : on;
  const other = pool.reduce((f, b) => (Math.hypot(b.x - best.x, b.y - best.y) > Math.hypot(f.x - best.x, f.y - best.y) ? b : f), pool[0]);
  return { count: on.length, brightest: best, other: Math.hypot(other.x - best.x, other.y - best.y) > 80 ? other : null };
}

// ---------------------------------------------------------------------------------------------------------
// Annotation: an HTML page with the capture, numbered callouts and a key, screenshotted at 1600 px wide

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/**
 * callouts: [{ label, x, y } | { label, box: {x,y,w,h} }, at: [dx, dy]] in CSS px of the capture; `at` is where
 * the numbered circle sits relative to the target, in px of the finished figure.
 * layout 'below': key under the capture; 'side': capture on the left (imgW px wide), key on the right.
 */
async function annotate({ png, clipW, clipH, callouts, note = '', footer = '', layout = 'below', imgW, gutter = 0 }) {
  const pad = 32;
  const iw = layout === 'side' ? (imgW ?? 820) : OUT_W - 2 * pad - 2 * gutter;
  const k = iw / clipW, ih = Math.round(clipH * k);
  const R = 34, M = R + 8, G = gutter; // G: room left and right of the capture for circles (side callouts)
  const items = callouts.filter(Boolean).map((c, i) => ({ ...c, n: i + 1 }));
  // Work out targets and circle positions (in overlay px; the capture starts at x = G).
  for (const c of items) {
    c.boxS = c.box && { x: G + c.box.x * k, y: c.box.y * k, w: c.box.w * k, h: c.box.h * k };
    const b = c.boxS;
    if (b) { c.tx = b.x + b.w / 2; c.ty = b.y + b.h / 2; } else { c.tx = G + c.x * k; c.ty = c.y * k; }
    if (c.side && G) {
      // A circle in the gutter beside the capture, level with the target; the line runs to the box edge.
      c.cx = c.side === 'left' ? G / 2 : G + iw + G / 2; c.cy = c.ty;
    } else {
      const [dx, dy] = c.at ?? [-110, -110];
      // For a box, start from the edge facing the circle, so the circle sits outside the box.
      const ax = b ? (dx > 0 ? b.x + b.w : dx < 0 ? b.x : c.tx) : c.tx;
      const ay = b ? (dy > 0 ? b.y + b.h : dy < 0 ? b.y : c.ty) : c.ty;
      c.cx = Math.max(G + M, Math.min(G + iw - M, ax + dx)); c.cy = Math.max(M, Math.min(ih - M, ay + dy));
    }
  }
  // Keep circles apart: nudge any that overlap downwards (then back up if pushed off the bottom).
  const sorted = [...items].sort((a, b) => a.cy - b.cy);
  for (let i = 1; i < sorted.length; i++) for (let j = 0; j < i; j++) {
    const a = sorted[j], c = sorted[i];
    if (Math.hypot(a.cx - c.cx, a.cy - c.cy) < 2 * R + 10 && Math.abs(a.cx - c.cx) < 2 * R + 10) c.cy = a.cy + 2 * R + 10;
  }
  for (const c of items) c.cy = Math.max(M, Math.min(ih - M, c.cy));
  let svg = '';
  const W2 = iw + 2 * G;
  for (const c of items) {
    const b = c.boxS, { cx, cy, tx, ty } = c;
    let ex = tx, ey = ty;
    if (b) { ex = Math.max(b.x, Math.min(b.x + b.w, cx)); ey = Math.max(b.y, Math.min(b.y + b.h, cy)); }
    const d = Math.hypot(ex - cx, ey - cy);
    if (b) svg += `<rect x="${b.x - 5}" y="${b.y - 5}" width="${b.w + 10}" height="${b.h + 10}" rx="10" fill="none" stroke="#000" stroke-width="9" opacity=".55"/><rect x="${b.x - 5}" y="${b.y - 5}" width="${b.w + 10}" height="${b.h + 10}" rx="10" fill="none" stroke="${S.green}" stroke-width="4"/>`;
    if (d > R + 4) {
      const sx = cx + ((ex - cx) / d) * R, sy = cy + ((ey - cy) / d) * R;
      svg += `<line x1="${sx}" y1="${sy}" x2="${ex}" y2="${ey}" stroke="#000" stroke-width="9" stroke-linecap="round" opacity=".6"/><line x1="${sx}" y1="${sy}" x2="${ex}" y2="${ey}" stroke="${S.green}" stroke-width="4" stroke-linecap="round"/>`;
    }
    if (!b) svg += `<circle cx="${tx}" cy="${ty}" r="17" fill="none" stroke="#000" stroke-width="8" opacity=".55"/><circle cx="${tx}" cy="${ty}" r="17" fill="none" stroke="${S.green}" stroke-width="4"/><circle cx="${tx}" cy="${ty}" r="6" fill="${S.green}" stroke="#000" stroke-width="2"/>`;
    svg += `<circle cx="${cx}" cy="${cy}" r="${R}" fill="${S.green}" stroke="#000" stroke-width="4"/><text x="${cx}" y="${cy + 14}" text-anchor="middle" font-family="Archivo" font-weight="800" font-size="40" fill="#000">${c.n}</text>`;
  }
  const keyRows = items.map(c => `<div class="row"><span class="num">${c.n}</span><span>${esc(c.label)}</span></div>`).join('');
  const html = `<!doctype html><html><head><meta charset="utf-8">
<link rel="stylesheet" href="${FONTS}">
<style>
  *{box-sizing:border-box;margin:0}
  body{background:${S.bg};width:${OUT_W}px;font-family:Barlow,system-ui,sans-serif;color:${S.text}}
  .fig{padding:${pad}px;display:flex;flex-direction:${layout === 'side' ? 'row' : 'column'};gap:${pad}px;align-items:${layout === 'side' ? 'center' : 'stretch'}}
  .wrap{position:relative;width:${W2}px;height:${ih}px;flex:none}
  .shot{position:absolute;left:${G}px;top:0;width:${iw}px;height:${ih}px;border-radius:24px;overflow:hidden;outline:2px solid ${S.line};outline-offset:0}
  .shot img{position:absolute;inset:0;width:100%;height:100%}
  .wrap svg{position:absolute;inset:0;overflow:visible}
  .key{background:${S.panel};border:2px solid ${S.line};border-radius:24px;padding:30px 36px;display:flex;flex-direction:column;gap:22px;flex:1}
  .row{display:flex;align-items:center;gap:24px;font-weight:600;font-size:44px;line-height:1.15}
  .num{flex:none;width:64px;height:64px;border-radius:50%;background:${S.green};color:#000;font:800 38px/64px Archivo,sans-serif;text-align:center}
  .note{font-weight:500;font-size:38px;line-height:1.25;color:${S.soft};border-top:2px solid ${S.line};padding-top:22px}
  .foot{font-family:'JetBrains Mono',monospace;font-size:26px;color:${S.muted};padding:0 ${pad}px ${pad}px}
</style></head><body>
<div class="fig"><div class="wrap"><div class="shot"><img src="data:image/png;base64,${png.toString('base64')}"></div><svg width="${W2}" height="${ih}" viewBox="0 0 ${W2} ${ih}">${svg}</svg></div>
<div class="key">${keyRows}${note ? `<div class="note">${esc(note)}</div>` : ''}</div></div>
${footer ? `<div class="foot">${esc(footer)}</div>` : ''}
</body></html>`;
  const b = await getBrowser();
  const ctx = await b.newContext({ viewport: { width: OUT_W, height: 800 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  await page.setContent(html, { waitUntil: 'load', timeout: 60000 }).catch(e => log('  (annotation page load: ' + e.message.split('\n')[0] + ')'));
  await page.evaluate(() => document.fonts.ready).catch(() => {});
  if (!(await page.evaluate(() => document.fonts.check('600 44px Barlow')).catch(() => false))) log('  (web fonts not loaded; using fallback fonts)');
  const out = await page.screenshot({ fullPage: true });
  await ctx.close();
  return out;
}

async function writeWebp(name, png) {
  mkdirSync(OUT_DIR, { recursive: true });
  const file = join(OUT_DIR, `${name}.webp`);
  const info = await sharp(png).resize({ width: OUT_W, withoutEnlargement: true }).webp({ quality: 82, effort: 6 }).toFile(file);
  log(`  wrote ${file} (${info.width}x${info.height}, ${Math.round(info.size / 1024)} KB)`);
}

const footerText = (t, extra) => `Live capture, polarlights.io/map, ${utStamp(t)}${extra ? ` · ${extra}` : ''}`;

// ---------------------------------------------------------------------------------------------------------
// The figures

const JOBS = {
  // V1.3: the 3D globe with the live oval as a ring around the north magnetic pole, Tromsø for scale.
  async 'v1-3'() {
    const { ctx, page } = await openMap({ layers: { aurora: true }, view: '3d', home: TROMSO });
    try {
      await waitForGlobe(page);
      // Hide the panels that sit over the map (legend, location card, buttons) so the globe is uncovered.
      await page.addStyleTag({ content: '.map-legend,.map-card,.map-sheet,.globe-home,.map-logo,.globe-place{visibility:hidden!important}' });
      const g = await rectOf(page, '.aurora-map.globe');
      if (!g) throw new Error('globe element not found');
      // The globe opens facing Tromsø from mid-latitudes; tilt it towards the pole (a drag down of about 11 % of
      // the globe's height turns the view ~18° north) so the oval reads as a ring.
      const x0 = g.x + g.w / 2, y0 = g.y + g.h * 0.45, dy = Math.round(g.h * 0.11);
      await page.mouse.move(x0, y0);
      await page.mouse.down();
      for (let i = 1; i <= 20; i++) { await page.mouse.move(x0, y0 + (dy * i) / 20); await sleep(25); }
      await sleep(400);
      await page.mouse.up();
      log(`  tilted the globe: drag ${dy} px`);
      await page.waitForTimeout(6000); // damping settles, zoom tiles load
      // Crop to a square-ish frame around the globe.
      const cw = Math.min(g.w, Math.round(g.h * 1.3));
      const clip = { x: Math.round(g.x + (g.w - cw) / 2), y: Math.round(g.y), w: cw, h: Math.round(g.h) };
      const t = new Date();
      const onPng = await capture(page, clip, 'v1-3-on');
      const lab = await page.evaluate(() => {
        const l = document.querySelector('.globe-label');
        if (!l || getComputedStyle(l).opacity === '0') return null;
        const r = l.getBoundingClientRect();
        return { x: r.x - 10, y: r.y + 10, text: l.textContent }; // the label sits 10 px right of and above its point
      });
      await setLayer(page, 'Aurora', false);
      await page.waitForTimeout(2500);
      const offPng = await capture(page, clip, 'v1-3-off');
      await setLayer(page, 'Aurora', true);
      const oval = await ovalFromDiff(onPng, offPng, DSF);
      log(`  oval blocks: ${oval?.count ?? 0}; brightest ${oval?.brightest ? `${Math.round(oval.brightest.x)},${Math.round(oval.brightest.y)}` : 'none'}; Tromsø label: ${lab?.text ?? 'not visible'}`);
      if (!oval?.brightest) log('  WARNING: the oval is too faint to locate; callouts 1-2 are omitted');
      const pin = lab && relTo(lab, clip);
      const callouts = [
        oval?.other && { label: 'Auroral oval (live, NOAA OVATION)', x: oval.other.x, y: oval.other.y, at: [-120, -90] },
        oval?.brightest && { label: 'Brightest part of the oval (usually the night side)', x: oval.brightest.x, y: oval.brightest.y, at: [120, -90] },
        inside(pin, clip, 10) && { label: 'Tromsø, for scale', x: pin.x, y: pin.y, at: [110, 110] },
      ];
      const png = await annotate({ png: onPng, clipW: clip.w, clipH: clip.h, callouts, footer: footerText(t, 'Oval: NOAA SWPC OVATION') });
      await writeWebp('v1-3', png);
      return t;
    } finally { await ctx.close(); }
  },

  // V8.2: the 2D map's controls and legend.
  async 'v8-2'() {
    const { ctx, page } = await openMap({ layers: { aurora: true }, view: '2d' });
    try {
      await waitFor2D(page);
      const head = await rectOf(page, '.map-head');
      const map = await rectOf(page, '.aurora-map');
      if (!head || !map) throw new Error('map layout not found');
      const clip = { x: 0, y: Math.max(0, Math.round(head.y - 10)), w: W, h: Math.round(map.y + map.h - Math.max(0, head.y - 10)) };
      const ramp = await page.evaluate(() => {
        const lab = [...document.querySelectorAll('details.map-legend .label')].find(l => /UT|PROBABILITY/i.test(l.textContent));
        const r = lab?.nextElementSibling?.getBoundingClientRect();
        return r ? { x: r.x, y: r.y, w: r.width, h: r.height + 16 } : null; // the bar and its % ticks
      });
      const ut = await textRect(page, 'details.map-legend', /\d\d:\d\d UT/);
      const slider = await rectOf(page, '.map-head-time .map-time');
      const toggle = await rectOf(page, '.map-head [role="group"][aria-label="Map view"]');
      const layersBtn = await rectOf(page, '.map-head .map-layers-btn');
      log(`  legend time: ${ut?.text ?? 'none'}; slider ${slider ? 'found' : 'missing'}`);
      const t = new Date();
      const png0 = await capture(page, clip, 'v8-2');
      const r = x => x && relTo(x, clip);
      const callouts = [
        ramp && { label: 'Probability scale: 5 to 90 %', box: r(ramp), at: [140, -150] },
        ut && { label: 'Time the oval is valid for (UT)', box: r(ut), at: [90, -120] },
        slider && { label: 'Time slider: Live, or replay the last day', box: r(slider), at: [0, 130] },
        toggle && { label: 'Flat map or 3D globe', box: r(toggle), at: [-20, 140] },
        layersBtn && { label: 'Map layers: turn overlays on or off', box: r(layersBtn), at: [40, 150] },
      ];
      const png = await annotate({ png: png0, clipW: clip.w, clipH: clip.h, callouts, footer: footerText(t, `Oval ${ut?.text ?? ''} · NOAA SWPC OVATION`) });
      await writeWebp('v8-2', png);
      return t;
    } finally { await ctx.close(); }
  },

  // V12.4: the Night layer (with Aurora): daylight, twilight and darkness, located from the Sun's position.
  async 'v12-4'() {
    const { ctx, page } = await openMap({ layers: { aurora: true, night: true }, view: '2d' });
    try {
      await waitFor2D(page);
      const map = await rectOf(page, '.aurora-map');
      if (!map) throw new Error('map not found');
      const clip = { x: 0, y: Math.round(map.y), w: W, h: Math.round(map.h) };
      const proj = await fitProjection(page);
      const t = new Date();
      // Keep the callouts off the legend and the location card.
      const avoid = [await rectOf(page, 'details.map-legend'), await rectOf(page, '.map-card')].filter(Boolean);
      const free = p => p.x > 60 && p.x < W - 60 && p.y > map.y + 60 && p.y < map.y + map.h - 40
        && !avoid.some(r => p.x > r.x - 40 && p.x < r.x + r.w + 40 && p.y > r.y - 40 && p.y < r.y + r.h + 40);
      // Sample the visible map; prefer points at aurora latitudes (closest to 62°N).
      const cands = { day: [], twilight: [], dark: [] };
      for (let y = map.y + 40; y < map.y + map.h; y += 12) for (let x = 40; x < W; x += 12) {
        if (!free({ x, y })) continue;
        const { lat, lon } = proj.toGeo(x, y);
        if (lat < 35 || lat > 78) continue;
        const alt = sunAlt(lat, lon, t.getTime());
        const k = alt > 3 ? 'day' : alt < -1 && alt > -10 ? 'twilight' : alt < -15 ? 'dark' : null;
        if (k) cands[k].push({ x, y, lat, lon, alt, cost: Math.abs(lat - 62) + (k === 'twilight' ? Math.abs(alt + 6) * 1.5 : 0) });
      }
      const pick = (k, away = []) => cands[k].filter(p => away.every(q => Math.hypot(p.x - q.x, p.y - q.y) > 200)).sort((a, b) => a.cost - b.cost)[0] ?? null;
      const day = pick('day'), twi = pick('twilight', [day].filter(Boolean)), dark = pick('dark', [day, twi].filter(Boolean));
      for (const [k, p] of [['day', day], ['twilight', twi], ['dark', dark]]) log(`  ${k}: ${p ? `${p.lat.toFixed(1)}, ${p.lon.toFixed(1)} (Sun ${p.alt.toFixed(1)}°)` : 'not in view'}`);
      const png0 = await capture(page, clip, 'v12-4');
      const r = p => p && { x: p.x, y: p.y - clip.y };
      // Circles go towards the middle of the map so they don't fall off the edge.
      const toward = p => [p.x < W / 2 ? 100 : -100, p.y - clip.y < clip.h / 2 ? 100 : -100];
      const callouts = [
        day && { label: 'Daylight: aurora cannot be seen', ...r(day), at: toward(r(day)) },
        twi && { label: 'Twilight: only bright displays show', ...r(twi), at: toward(r(twi)) },
        dark && { label: 'Dark: the sky to watch', ...r(dark), at: toward(r(dark)) },
      ];
      const png = await annotate({
        png: png0, clipW: clip.w, clipH: clip.h, callouts,
        note: 'A place under the oval can miss the display if it is in daylight or twilight there.',
        footer: footerText(t, 'Night shading from the Sun’s position; oval: NOAA SWPC OVATION'),
      });
      await writeWebp('v12-4', png);
      return t;
    } finally { await ctx.close(); }
  },

  // V13.4: City lights around the Great Lakes: bright metro areas next to dark country within a drive.
  async 'v13-4'() {
    const { ctx, page } = await openMap({ layers: { lights: true }, view: '2d' });
    try {
      await waitFor2D(page, { needOval: false });
      const map = await rectOf(page, '.aurora-map');
      if (!map) throw new Error('map not found');
      // Pan so the western Great Lakes are in the middle (drag, held still before release so Leaflet adds no
      // inertia), then zoom in with the map's own + button.
      const centreGeo = { lat: 45.2, lon: -88.6 };
      let proj = await fitProjection(page);
      const from = proj.toPx(centreGeo.lat, centreGeo.lon), to = { x: map.x + map.w / 2, y: map.y + map.h / 2 };
      await page.mouse.move(from.x, from.y);
      await page.mouse.down();
      for (let i = 1; i <= 25; i++) { await page.mouse.move(from.x + ((to.x - from.x) * i) / 25, from.y + ((to.y - from.y) * i) / 25); await sleep(20); }
      await sleep(400);
      await page.mouse.up();
      await page.waitForTimeout(800);
      const zoomIn = page.getByRole('button', { name: 'Zoom in' }).or(page.locator('a.leaflet-control-zoom-in')).first();
      for (let z = Math.round(proj.zoom); z < 6; z++) { await zoomIn.click(); await page.waitForTimeout(1200); }
      await page.waitForLoadState('networkidle', { timeout: 30000 }).catch(() => {});
      await page.waitForTimeout(5000); // Black Marble tiles
      proj = await fitProjection(page);
      log(`  map zoom ${proj.zoom.toFixed(2)} from ${proj.n} city labels`);
      const clip = { x: 0, y: Math.round(map.y), w: W, h: Math.round(map.h) };
      const t = new Date();
      const png0 = await capture(page, clip, 'v13-4');
      const img = await raw(png0);
      const at = (lat, lon) => { const p = proj.toPx(lat, lon); return { x: p.x, y: p.y - clip.y }; };
      // Bright: Chicago and the Twin Cities. Dark: the Northwoods of Wisconsin and the Boundary Waters
      // (an International Dark Sky Sanctuary) in northern Minnesota. The darkest spot near each is used.
      const darkest = (lat, lon) => {
        let best = null;
        for (let dy = -0.5; dy <= 0.5; dy += 0.25) for (let dx = -0.7; dx <= 0.7; dx += 0.35) {
          const p = at(lat + dy, lon + dx);
          if (!inside(p, clip, 50)) continue;
          const l = lumAt(img, p.x, p.y, DSF, 10);
          // Lakes are near-black (Lake Superior is right beside both places): only dark land counts.
          if (l < 12 || lumAt(img, p.x, p.y, DSF, 28) < 12) continue;
          const d = Math.hypot(dx, dy);
          if (!best || l + 6 * d < best.l + 6 * best.d) best = { ...p, l, d };
        }
        return best;
      };
      const chi = at(41.88, -87.63), msp = at(44.98, -93.27);
      const nw = darkest(45.9, -89.9), bw = darkest(47.95, -91.9);
      log(`  luminance: Chicago ${lumAt(img, chi.x, chi.y, DSF).toFixed(0)}, Twin Cities ${lumAt(img, msp.x, msp.y, DSF).toFixed(0)}, Northwoods ${nw?.l.toFixed(0)}, Boundary Waters ${bw?.l.toFixed(0)}`);
      const callouts = [
        inside(chi, clip, 30) && { label: 'Chicago: bright city glow', x: chi.x, y: chi.y, at: [120, 90] },
        inside(msp, clip, 30) && { label: 'Twin Cities glow', x: msp.x, y: msp.y, at: [-120, 100] },
        nw && { label: 'Dark Northwoods: drive here', x: nw.x, y: nw.y, at: [130, -60] },
        bw && { label: 'Boundary Waters: very dark sky', x: bw.x, y: bw.y, at: [-110, -90] },
      ];
      const png = await annotate({ png: png0, clipW: clip.w, clipH: clip.h, callouts, footer: footerText(t, 'City lights: NASA Black Marble (2016)') });
      await writeWebp('v13-4', png);
      return t;
    } finally { await ctx.close(); }
  },

  // V13.5: the location card for a high-latitude place (a click on the map at Fairbanks), captured at 3x.
  async 'v13-5'() {
    const { ctx, page } = await openMap({ layers: { aurora: true }, view: '2d', dsf: 3 });
    try {
      await waitFor2D(page);
      const proj = await fitProjection(page);
      const p = proj.toPx(64.84, -147.72);
      log(`  clicking the map at Fairbanks (${Math.round(p.x)}, ${Math.round(p.y)})`);
      await page.mouse.click(p.x + 1, p.y + 1);
      await page.waitForFunction(() => document.querySelectorAll('.map-card .tonight-bars [role="img"]').length >= 12 && document.querySelector('.map-card .map-panel-verdict'), null, { timeout: 60000 });
      await page.waitForTimeout(1500);
      const card = await rectOf(page, '.map-card');
      if (!card) throw new Error('location card not found');
      const padC = 14;
      const clip = { x: Math.max(0, card.x - padC), y: Math.max(0, card.y - padC), w: Math.min(W, card.w + 2 * padC), h: Math.min(H, card.h + 2 * padC) };
      const texts = await page.evaluate(() => ['.map-panel-place', '.map-panel-verdict', '.map-panel-line', '.map-panel-note'].map(s => document.querySelector(`.map-card ${s}`)?.textContent?.trim() ?? ''));
      log('  card:', texts.join(' | '));
      const verdict = await rectOf(page, '.map-card .map-panel-verdict');
      const cloud = await textRect(page, '.map-card .map-panel-line', /Cloud \d+\s?%/);
      const bars = await rectOf(page, '.map-card .tonight-bars');
      const noteR = await rectOf(page, '.map-card .map-panel-note');
      const t = new Date();
      const png0 = await capture(page, clip, 'v13-5');
      const r = x => x && relTo(x, clip);
      const callouts = [
        verdict && { label: 'Likelihood: a word and a score out of 100', box: r(verdict), side: 'right' },
        cloud && { label: 'Cloud cover now', box: r(cloud), side: 'right' },
        bars && { label: 'Next 12 hours, hour by hour', box: r(bars), side: 'left' },
        noteR && { label: 'What the rating combines', box: r(noteR), side: 'left' },
      ];
      const png = await annotate({ png: png0, clipW: clip.w, clipH: clip.h, callouts, layout: 'side', imgW: 780, gutter: 96, footer: footerText(t, texts[0] ? `${texts[0]}; times are local to the place` : '') });
      await writeWebp('v13-5', png);
      return t;
    } finally { await ctx.close(); }
  },
};

// ---------------------------------------------------------------------------------------------------------
// Self-test of the annotation step with a placeholder capture (no network needed except Google Fonts).

async function selftest(dir) {
  mkdirSync(dir, { recursive: true });
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W * DSF}" height="${780 * DSF}"><rect width="100%" height="100%" fill="#0a1420"/><circle cx="${720 * DSF}" cy="${390 * DSF}" r="${330 * DSF}" fill="#16324a"/><ellipse cx="${720 * DSF}" cy="${260 * DSF}" rx="${300 * DSF}" ry="${120 * DSF}" fill="none" stroke="#a1ff85" stroke-width="${30 * DSF}" opacity=".7"/></svg>`;
  const png = await sharp(Buffer.from(svg)).png().toBuffer();
  const t = new Date();
  const out = await annotate({
    png, clipW: W, clipH: 780, footer: footerText(t, 'PLACEHOLDER'), note: 'A place under the oval can miss the display if it is in daylight or twilight there.',
    callouts: [
      { label: 'Auroral oval (live, NOAA OVATION)', x: 460, y: 240, at: [-120, -90] },
      { label: 'Brightest part of the oval (usually the night side)', x: 900, y: 370, at: [120, -90] },
      { label: 'Map layers: turn overlays on or off', box: { x: 1180, y: 20, w: 163, h: 31 }, at: [40, 150] },
      { label: 'Tromsø, for scale', x: 1430, y: 770, at: [110, 110] },
    ],
  });
  await sharp(out).webp({ quality: 82 }).toFile(join(dir, 'selftest-below.webp'));
  writeFileSync(join(dir, 'selftest-below.png'), out);
  const card = await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1050" height="960"><rect width="100%" height="100%" rx="40" fill="#0e120f"/></svg>`)).png().toBuffer();
  const out2 = await annotate({
    png: card, clipW: 350, clipH: 320, layout: 'side', imgW: 780, gutter: 96, footer: footerText(t, 'PLACEHOLDER'),
    callouts: [
      { label: 'Likelihood: a word and a score out of 100', box: { x: 230, y: 20, w: 90, h: 20 }, side: 'right' },
      { label: 'Cloud cover now', box: { x: 200, y: 48, w: 70, h: 16 }, side: 'right' },
      { label: 'Next 12 hours, hour by hour', box: { x: 20, y: 110, w: 310, h: 90 }, side: 'left' },
      { label: 'What the rating combines', box: { x: 20, y: 260, w: 310, h: 36 }, side: 'left' },
    ],
  });
  writeFileSync(join(dir, 'selftest-side.png'), out2);
  log('self-test images written to', dir);
}

// ---------------------------------------------------------------------------------------------------------

async function main() {
  const args = process.argv.slice(2);
  if (args[0] === '--selftest') { await selftest(args[1] || 'learn-captures-selftest'); await browser?.close(); return 0; }
  const names = args.length ? args : Object.keys(JOBS);
  const unknown = names.filter(n => !JOBS[n]);
  if (unknown.length) { console.error('unknown figure(s):', unknown.join(', '), '- choose from', Object.keys(JOBS).join(', ')); return 2; }
  log(`capturing ${names.join(', ')} from ${BASE}/map -> ${OUT_DIR}`);
  const results = [];
  for (const name of names) {
    let done = null;
    for (let attempt = 1; attempt <= 2 && !done; attempt++) {
      log(`${name}: attempt ${attempt}`);
      try { done = await JOBS[name](); } catch (e) {
        log(`${name}: FAILED: ${e.message.split('\n')[0]}`);
        // A crashed browser is replaced on the next attempt.
        if (!browser?.isConnected()) browser = null;
      }
    }
    results.push({ name, ok: !!done, at: done });
  }
  await browser?.close().catch(() => {});
  log('summary:');
  for (const r of results) log(`  ${r.name}: ${r.ok ? `ok, captured ${utStamp(r.at)}` : 'FAILED'}`);
  return results.some(r => r.ok) ? 0 : 1;
}

process.exitCode = await main().catch(e => { console.error(e); return 1; });

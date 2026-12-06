// Renders the Learn series images (run from app/: node scripts/learn-images.mjs [slug ...]):
//   content/learn/featured/{slug}.svg -> public/learn/img/{slug}.webp  (featured image, 1600x900)
//   + the article's title             -> public/learn/cards/{slug}.png (share card, 1200x630)
// and the hub and glossary share cards (learn.png, glossary.png). The SVGs are drawn in Chromium with the
// site's fonts (Archivo, Barlow, JetBrains Mono from Google Fonts), so text in them matches the site.
// Needs Playwright with Chromium and network access to fonts.googleapis.com.
import { createRequire } from 'node:module';
import sharp from 'sharp';
import { mkdirSync, readFileSync, readdirSync, existsSync } from 'node:fs';
import path from 'node:path';

// Playwright isn't an app dependency: point PW_ROOT at an install (e.g. its global node_modules).
const require = createRequire(process.env.PW_ROOT ? `${process.env.PW_ROOT}/` : import.meta.url);
const { chromium } = require('playwright');

const ROOT = process.cwd();
const FEATURED = path.join(ROOT, 'content/learn/featured');
const ARTICLES = path.join(ROOT, 'content/learn/en');
const IMG = path.join(ROOT, 'public/learn/img');
const CARDS = path.join(ROOT, 'public/learn/cards');
mkdirSync(IMG, { recursive: true });
mkdirSync(CARDS, { recursive: true });

const FONTS = '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@62..125,400..900&family=Barlow:wght@400;500;600;700&family=JetBrains+Mono:wght@400;600&display=block">';
const ROMAN = ['', 'I', 'II', 'III'];
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function meta(slug) {
  const src = readFileSync(path.join(ARTICLES, `${slug}.md`), 'utf8');
  const m = src.match(/^---\n([\s\S]*?)\n---/);
  const out = {};
  for (const line of (m ? m[1] : '').split('\n')) { const i = line.indexOf(':'); if (i > 0) out[line.slice(0, i).trim()] = line.slice(i + 1).trim(); }
  return out;
}

/** The share card: the title on the left, the whole featured illustration in a framed panel on the right. */
function card({ kicker, title, art }) {
  // Split "Main: Subtitle" titles so the main part leads.
  const [main, sub] = title.includes(':') ? [title.slice(0, title.indexOf(':')), title.slice(title.indexOf(':') + 1).trim()] : [title, ''];
  const size = main.length > 34 ? 46 : main.length > 22 ? 54 : 62;
  return `<!doctype html><html><head><meta charset="utf-8">${FONTS}<style>
    html,body{margin:0;width:1200px;height:630px;background:#000;overflow:hidden}
    .art{position:absolute;right:44px;top:50%;transform:translateY(-50%);width:620px;height:349px;border-radius:22px;border:1px solid #2A302C;box-shadow:0 0 80px rgba(108,255,43,.10)}
    .fade{position:absolute;inset:0;background:radial-gradient(70% 90% at 75% 50%,rgba(108,255,43,.07),transparent 70%)}
    .text{position:absolute;left:56px;top:54px;bottom:54px;width:450px;display:flex;flex-direction:column}
    .brand{display:flex;align-items:center;gap:12px;font:900 26px/1 Archivo;font-stretch:115%;letter-spacing:.01em;color:#fff;text-transform:uppercase}
    .brand i{width:14px;height:14px;border-radius:50%;background:#6CFF2B;box-shadow:0 0 14px #6CFF2B}
    .brand b{color:#6CFF2B}
    .kicker{margin-top:auto;font:600 17px JetBrains Mono;color:#6CFF2B;letter-spacing:.06em;text-transform:uppercase}
    h1{margin:14px 0 0;width:450px;font:900 ${size}px/.98 Archivo;font-stretch:108%;color:#fff;text-transform:uppercase}
    .sub{margin-top:14px;font:600 23px/1.3 Barlow;color:#C9D0CB}
    .url{margin-top:26px;font:500 17px JetBrains Mono;color:#9AA39D}
  </style></head><body>
    ${art ? `<img class="art" src="${art}">` : ''}<div class="fade"></div>
    <div class="text">
      <div class="brand"><i></i><span>Polar <b>Lights</b></span></div>
      <div class="kicker">${esc(kicker)}</div>
      <h1>${esc(main)}</h1>
      ${sub ? `<div class="sub">${esc(sub)}</div>` : ''}
      <div class="url">polarlights.io/learn</div>
    </div>
    <script>
      // Shrink the title until its longest word fits the column.
      document.fonts.ready.then(() => { const h = document.querySelector('h1'); let f = ${size}; h.style.overflowWrap = 'normal';
        while ((h.scrollWidth > h.clientWidth || h.offsetHeight > 280) && f > 30) { f -= 2; h.style.fontSize = f + 'px'; } document.body.dataset.fit = '1'; });
    </script>
  </body></html>`;
}

const page = svg => `<!doctype html><html><head><meta charset="utf-8">${FONTS}<style>html,body{margin:0;background:#000}svg{display:block;width:1600px;height:900px}</style></head><body>${svg}</body></html>`;

const only = process.argv.slice(2);
const slugs = readdirSync(FEATURED).filter(f => f.endsWith('.svg')).map(f => f.slice(0, -4)).filter(s => !only.length || only.includes(s));

const browser = await chromium.launch();
const ctx = await browser.newContext({ deviceScaleFactor: 1 });
const p = await ctx.newPage();
const shoot = async (html, w, h) => {
  await p.setViewportSize({ width: w, height: h });
  await p.setContent(html, { waitUntil: 'networkidle' });
  await p.evaluate(() => document.fonts.ready);
  await p.waitForFunction(() => !document.querySelector('h1') || document.body.dataset.fit === '1');
  return p.screenshot({ clip: { x: 0, y: 0, width: w, height: h } });
};

for (const slug of slugs) {
  // Inline SVG (not <img>) so its text uses the loaded web fonts.
  const png = await shoot(page(readFileSync(path.join(FEATURED, `${slug}.svg`), 'utf8')), 1600, 900);
  await sharp(png).webp({ quality: 86 }).toFile(path.join(IMG, `${slug}.webp`));
  if (existsSync(path.join(ARTICLES, `${slug}.md`))) {
    const m = meta(slug);
    const art = `data:image/png;base64,${png.toString('base64')}`;
    const cardPng = await shoot(card({ kicker: `Learn · Part ${ROMAN[+m.part] ?? ''} · Article ${m.number}`, title: m.title, art }), 1200, 630);
    await sharp(cardPng).png({ compressionLevel: 9, palette: false }).toFile(path.join(CARDS, `${slug}.png`));
  }
  console.log(slug);
}

// Hub and glossary cards use the first article's art.
if (!only.length) {
  const first = path.join(IMG, 'what-is-the-aurora.webp');
  const art = existsSync(first) ? `data:image/webp;base64,${readFileSync(first).toString('base64')}` : '';
  for (const [name, kicker, title] of [['learn', 'Learn · 15 articles', 'Understanding the Aurora: How it works, how it is forecast, how to see it'], ['glossary', 'Learn · Glossary', 'Aurora Glossary: Space weather terms in plain language']]) {
    const png = await shoot(card({ kicker, title, art }), 1200, 630);
    await sharp(png).png({ compressionLevel: 9 }).toFile(path.join(CARDS, `${name}.png`));
    console.log(name);
  }
}
await browser.close();

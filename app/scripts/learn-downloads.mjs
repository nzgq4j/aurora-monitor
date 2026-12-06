// Prints the Learn series' downloadable cards (run from app/: PW_ROOT=$(npm root -g) node scripts/learn-downloads.mjs):
//   content/learn/downloads/{name}.html -> public/learn/downloads/{name}.pdf (Letter, one page, light background)
import { createRequire } from 'node:module';
import { mkdirSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const require = createRequire(process.env.PW_ROOT ? `${process.env.PW_ROOT}/` : import.meta.url);
const { chromium } = require('playwright');

const SRC = path.join(process.cwd(), 'content/learn/downloads');
const OUT = path.join(process.cwd(), 'public/learn/downloads');
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage();
for (const f of readdirSync(SRC).filter(f => f.endsWith('.html'))) {
  await page.goto(pathToFileURL(path.join(SRC, f)).href, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  await page.pdf({ path: path.join(OUT, f.replace(/\.html$/, '.pdf')), format: 'Letter', printBackground: true, preferCSSPageSize: true });
  console.log(f);
}
await browser.close();

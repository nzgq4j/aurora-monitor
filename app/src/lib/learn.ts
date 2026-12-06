import 'server-only';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { Marked } from 'marked';
import { parseArticle, plainText, slugify } from './supportText';

/**
 * The "Learn" knowledge base (/learn): a 15-article series on how the aurora works, how it is forecast and
 * how to see it, plus a glossary. Articles are Markdown files in content/learn/en/{slug}.md with front
 * matter (see docs/learn-content.md); English only for now. Featured images are rendered from
 * content/learn/featured/{slug}.svg to public/learn/img/{slug}.webp, and share cards to
 * public/learn/cards/{slug}.png, by scripts/learn-images.mjs. Read at build time only: every page is
 * prerendered.
 */

const ROOT = path.join(process.cwd(), 'content', 'learn', 'en');

export const PARTS = [
  { n: 1, slug: 'how-the-aurora-works', title: 'How the Aurora Works', summary: 'What the light is, where the energy comes from, and why Earth responds strongly to some solar events and barely at all to others.' },
  { n: 2, slug: 'reading-the-forecast', title: 'Reading the Forecast', summary: 'What the common numbers mean, how far ahead each kind of forecast can be trusted, and why displays rise, peak and fade.' },
  { n: 3, slug: 'seeing-it-for-yourself', title: 'Seeing It for Yourself', summary: 'Location, timing, sky conditions, identification and photography: what turns a good forecast into a good night.' },
] as const;

/** The plan's suggested reading paths (article numbers). */
export const PATHS = [
  { title: 'Viewing tonight', summary: 'What a newcomer needs for a night out, with minimal theory.', numbers: [1, 6, 11, 12, 13] },
  { title: 'Understanding the science', summary: 'From the light in the sky back to the Sun, then the storms themselves.', numbers: [1, 2, 3, 4, 5, 9, 10] },
  { title: 'Becoming a forecast reader', summary: 'Kp, live solar wind data and forecasts, then how displays unfold.', numbers: [5, 6, 7, 8, 9, 10] },
  { title: 'Photography focus', summary: 'Conditions, what you are seeing and camera settings, with timing.', numbers: [13, 14, 15, 12] },
] as const;

export interface LearnArticle {
  slug: string;
  number: number;
  part: number;
  title: string;
  seoTitle: string;
  description: string;
  question: string;
  primaryKeyword: string;
  keywords: string[];
  imageAlt: string;
  imageCaption: string;
  keepReading: string[];
  published: string;
  updated: string;
  html: string;
  headings: { id: string; text: string }[];
  words: number;
  minutes: number;
}

export interface GlossaryEntry { id: string; term: string; html: string; text: string }

function marked(headings?: { id: string; text: string }[]) {
  return new Marked({
    gfm: true,
    renderer: {
      heading({ tokens, depth }) {
        const inner = this.parser.parseInline(tokens);
        // "## Term {#id}" sets the anchor (the glossary); otherwise it comes from the text.
        const m = inner.match(/^(.*?)\s*\{#([a-z0-9-]+)\}$/);
        const label = m ? m[1] : inner;
        const id = m ? m[2] : slugify(plainText(label));
        if (depth === 2) headings?.push({ id, text: plainText(label) });
        return `<h${depth} id="${id}">${label}</h${depth}>\n`;
      },
      // Boxes: a blockquote whose first line is bold ("What this means for your next night out", a dated
      // status sidebar) becomes a highlighted panel with that line as its title.
      blockquote({ tokens }) {
        const body = this.parser.parse(tokens);
        const m = body.match(/^<p><strong>(.*?)<\/strong>(?:<br>|\n)?([\s\S]*)$/);
        if (!m) return `<blockquote>${body}</blockquote>\n`;
        const rest = m[2].replace(/^\s*<\/p>/, '');
        const kind = /status as of/i.test(m[1]) ? 'learn-box learn-status' : 'learn-box';
        return `<aside class="${kind}"><p class="learn-box-title">${m[1]}</p>${rest.startsWith('<') ? rest : `<p>${rest}`}</aside>\n`;
      },
      link({ href, tokens }) {
        const inner = this.parser.parseInline(tokens);
        const external = /^https?:\/\//.test(href);
        const cls = href.startsWith('/learn/glossary#') ? ' class="learn-term"' : '';
        return `<a href="${href}"${cls}${external ? ' target="_blank" rel="noopener noreferrer"' : ''}>${inner}</a>`;
      },
      // Visualizations: ![alt](viz:v6-1 "Caption") becomes a marker the page swaps for the figure
      // (an inline SVG, an image or an interactive component; see components/learn/Figure.tsx).
      image({ href, text, title }) {
        if (href.startsWith('viz:')) return `<!--viz:${href.slice(4)}|${encodeURIComponent(text)}|${encodeURIComponent(title ?? '')}-->`;
        return `<figure class="learn-fig"><img src="${href}" alt="${text.replace(/"/g, '&quot;')}" loading="lazy" />${title ? `<figcaption>${title}</figcaption>` : ''}</figure>`;
      },
      table(token) {
        const head = token.header.map(c => `<th>${this.parser.parseInline(c.tokens)}</th>`).join('');
        const rows = token.rows.map(r => `<tr>${r.map(c => `<td>${this.parser.parseInline(c.tokens)}</td>`).join('')}</tr>`).join('');
        return `<div class="learn-table"><table><thead><tr>${head}</tr></thead><tbody>${rows}</tbody></table></div>\n`;
      },
    },
  });
}

/** The article HTML split into HTML runs and visualization markers, in order. */
export type Segment = { html: string } | { viz: string; alt: string; caption: string };
export function segments(html: string): Segment[] {
  const out: Segment[] = [];
  const re = /(?:<p>)?<!--viz:([a-z0-9-]+)\|([^|]*)\|([^>]*?)-->(?:<\/p>)?/g;
  let last = 0, m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    if (m.index > last) out.push({ html: html.slice(last, m.index) });
    out.push({ viz: m[1], alt: decodeURIComponent(m[2]), caption: decodeURIComponent(m[3]) });
    last = m.index + m[0].length;
  }
  if (last < html.length) out.push({ html: html.slice(last) });
  return out;
}

function wordCount(md: string) {
  // The article body only: Key terms and Further reading are reference lists.
  const body = md.split(/\n## (?:Key terms|Further reading)\b/)[0];
  return plainText(body.replace(/!\[[^\]]*\]\(viz:[^)]*\)/g, '').replace(/\]\([^)]*\)/g, ']')).split(/\s+/).filter(Boolean).length;
}

let cache: LearnArticle[] | null = null;

/** Every article, in series order. */
export function learnArticles(): LearnArticle[] {
  if (cache) return cache;
  const files = existsSync(ROOT) ? readdirSync(ROOT).filter(f => f.endsWith('.md') && f !== 'glossary.md') : [];
  cache = files.map(f => {
    const { meta, body } = parseArticle(readFileSync(path.join(ROOT, f), 'utf8'));
    const headings: LearnArticle['headings'] = [];
    const html = marked(headings).parse(body, { async: false });
    const words = wordCount(body);
    return {
      slug: f.slice(0, -3),
      number: Number(meta.number),
      part: Number(meta.part),
      title: meta.title ?? '',
      seoTitle: meta.seoTitle ?? meta.title ?? '',
      description: meta.description ?? '',
      question: meta.question ?? '',
      primaryKeyword: meta.primaryKeyword ?? '',
      keywords: (meta.keywords ?? '').split(';').map(s => s.trim()).filter(Boolean),
      imageAlt: meta.imageAlt ?? '',
      imageCaption: meta.imageCaption ?? '',
      keepReading: (meta.keepReading ?? '').split(',').map(s => s.trim()).filter(Boolean),
      published: meta.published ?? '',
      updated: meta.updated ?? meta.published ?? '',
      html,
      headings: headings.filter(h => !/^(Key terms|Further reading)$/.test(h.text)),
      words,
      minutes: Math.max(1, Math.round(words / 200)),
    };
  }).sort((a, b) => a.number - b.number);
  return cache;
}

export const learnArticle = (slug: string) => learnArticles().find(a => a.slug === slug) ?? null;
export const byNumber = (n: number) => learnArticles().find(a => a.number === n) ?? null;

/** The glossary: its front matter, intro and entries (## Term {#id} sections). */
export function glossary() {
  const file = path.join(ROOT, 'glossary.md');
  if (!existsSync(file)) return null;
  const { meta, body } = parseArticle(readFileSync(file, 'utf8'));
  const [intro, ...parts] = body.split(/\n(?=## )/);
  const entries: GlossaryEntry[] = parts.map(p => {
    const m = p.match(/^## (.*?)\s*\{#([a-z0-9-]+)\}\s*\n([\s\S]*)$/);
    if (!m) return null;
    const html = marked().parse(m[3].trim(), { async: false });
    return { id: m[2], term: m[1], html, text: plainText(html) };
  }).filter((e): e is GlossaryEntry => !!e);
  return {
    title: meta.title ?? 'Glossary',
    seoTitle: meta.seoTitle ?? meta.title ?? 'Glossary',
    description: meta.description ?? '',
    published: meta.published ?? '',
    intro: marked().parse(intro.trim(), { async: false }),
    entries,
  };
}

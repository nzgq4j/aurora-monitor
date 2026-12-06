import type { MetadataRoute } from 'next';
import { LOCALES } from '../i18n/config';
import { SITE } from '../lib/site';
import { allPaths, liveSections } from '../lib/support';
import { learnArticles } from '../lib/learn';

/** Public pages, each with its address in every language (/de/map and so on) as alternates. */
const PAGES = ['', '/map', '/sun', '/gallery', '/sky', '/plans', '/privacy', '/terms', '/delete-account'];

export default function sitemap(): MetadataRoute.Sitemap {
  const support = ['/support', ...liveSections('en').map(s => `/support/${s}`), ...allPaths().map(p => `/support/${p.section}/${p.slug}`)];
  // The Learn series is in English only, so its pages have no language alternates.
  const learn: MetadataRoute.Sitemap = [
    { url: `${SITE.url}/learn`, changeFrequency: 'monthly', priority: 0.8 },
    { url: `${SITE.url}/learn/glossary`, changeFrequency: 'monthly', priority: 0.6 },
    ...learnArticles().map(a => ({ url: `${SITE.url}/learn/${a.slug}`, lastModified: a.updated, changeFrequency: 'monthly' as const, priority: 0.7 })),
  ];
  return [...[...PAGES, ...support].map(path => ({
    url: `${SITE.url}${path || '/'}`,
    alternates: { languages: Object.fromEntries(LOCALES.map(l => [l, `${SITE.url}/${l}${path}`])) },
  })), ...learn];
}

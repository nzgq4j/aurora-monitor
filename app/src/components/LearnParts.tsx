import Link from 'next/link';
import { SITE } from '../lib/site';
import type { LearnArticle } from '../lib/learn';

/** Shared pieces of the Learn pages: article cards, structured data. */

export const ROMAN = ['', 'I', 'II', 'III'];

export function LearnCard({ a, compact = false }: { a: LearnArticle; compact?: boolean }) {
  return (
    <Link href={`/learn/${a.slug}`} className={'learn-card' + (compact ? ' compact' : '')}>
      {/* eslint-disable-next-line @next/next/no-img-element -- static WebP, already sized */}
      <img src={`/learn/img/${a.slug}.webp`} alt="" width={1600} height={900} loading="lazy" />
      <span className="learn-card-body">
        <small className="mono">{String(a.number).padStart(2, '0')} · {a.minutes} min read</small>
        <b>{a.title}</b>
        {!compact && <span>{a.question}</span>}
      </span>
    </Link>
  );
}

/** A JSON-LD block (schema.org). */
export function JsonLd({ data }: { data: object }) {
  // "<" escaped so text can never close the script element.
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, '\\u003c') }} />;
}

export const publisher = {
  '@type': 'Organization',
  name: SITE.name,
  url: SITE.url,
  logo: { '@type': 'ImageObject', url: `${SITE.url}/icons/icon-512.png`, width: 512, height: 512 },
};

export const crumbs = (items: { name: string; path: string }[]) => ({
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  itemListElement: items.map((it, i) => ({ '@type': 'ListItem', position: i + 1, name: it.name, item: `${SITE.url}${it.path}` })),
});

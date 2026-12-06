import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getI18n, routeLocale } from '../../../../i18n/server';
import { PARTS, byNumber, glossary, learnArticle, learnArticles, segments } from '../../../../lib/learn';
import { LinkPreviews, type Preview } from '../../../../components/learn/LinkPreviews';
import { Figure } from '../../../../components/learn/Figure';
import { SITE } from '../../../../lib/site';
import { JsonLd, LearnCard, ROMAN, crumbs, publisher } from '../../../../components/LearnParts';

type Props = { params: Promise<{ lang: string; slug: string }> };

export const generateStaticParams = () => learnArticles().map(a => ({ slug: a.slug }));
export const dynamicParams = false;

async function find(params: Props['params']) {
  const { slug } = await params;
  const a = learnArticle(slug);
  if (!a) notFound();
  return a;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const a = await find(params);
  const url = `/learn/${a.slug}`;
  const image = { url: `/learn/cards/${a.slug}.png`, width: 1200, height: 630, alt: a.title };
  return {
    title: { absolute: a.seoTitle },
    description: a.description,
    keywords: [a.primaryKeyword, ...a.keywords],
    alternates: { canonical: url },
    openGraph: {
      type: 'article', siteName: SITE.name, url, title: a.seoTitle, description: a.description, images: [image],
      publishedTime: a.published, modifiedTime: a.updated, section: PARTS[a.part - 1]?.title, locale: 'en_US',
    },
    twitter: { card: 'summary_large_image', title: a.seoTitle, description: a.description, images: [image.url] },
  };
}

/** What the app views linked from articles show, for their preview cards. */
const APP_VIEWS: Record<string, Omit<Preview, 'cta'>> = {
  '/map': { kind: 'Polar Lights app', title: 'Aurora Map', text: 'The live aurora probability oval on a map or 3D globe, with clouds, night shading, city lights and a 12-hour outlook for any place.' },
  '/': { kind: 'Polar Lights app', title: 'Now', text: 'Current Kp and conditions for your place, and whether tonight is worth watching.' },
  '/sun': { kind: 'Polar Lights app', title: 'Sun', text: 'The latest images of the Sun from NASA SDO and the SOHO coronagraph.' },
  '/dashboard': { kind: 'Polar Lights app', title: 'Dashboard', text: 'Your alerts, saved places and live readings.' },
  '/gallery': { kind: 'Polar Lights app', title: 'Gallery', text: 'Aurora photographs from other Polar Lights viewers.' },
};

/** Preview cards for every cross-link in an article: other articles, glossary terms and app views. */
function previewsFor(html: string): Record<string, Preview> {
  const out: Record<string, Preview> = {};
  const terms = glossary()?.entries ?? [];
  const clip = (t: string) => (t.length > 210 ? `${t.slice(0, 200).replace(/\s+\S*$/, '')}…` : t);
  for (const [, href] of html.matchAll(/href="(\/[^"]*)"/g)) {
    if (out[href]) continue;
    const g = href.match(/^\/learn\/glossary#([a-z0-9-]+)$/);
    if (g) {
      const e = terms.find(x => x.id === g[1]);
      if (e) out[href] = { kind: 'Glossary', title: e.term, text: clip(e.text.replace(/\s*See also:.*$/, '')), cta: 'Open in the glossary' };
      continue;
    }
    const m = href.match(/^\/learn\/([a-z0-9-]+)$/);
    const a = m ? learnArticle(m[1]) : null;
    if (a) { out[href] = { kind: `Article ${a.number} · ${a.minutes} min read`, title: a.title, text: a.description, cta: 'Read the article' }; continue; }
    if (APP_VIEWS[href]) out[href] = { ...APP_VIEWS[href], cta: `Open ${APP_VIEWS[href].title}` };
  }
  return out;
}

const dateFmt = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' });

/** One article of the Learn series: header, featured image, contents, body, keep reading and series navigation. */
export default async function Page({ params }: Props) {
  const a = await find(params);
  const locale = await routeLocale(params);
  const { t } = await getI18n(locale);
  const part = PARTS[a.part - 1];
  const prev = byNumber(a.number - 1), next = byNumber(a.number + 1);
  const keep = a.keepReading.map(s => learnArticle(s)).filter((x): x is NonNullable<typeof x> => !!x).slice(0, 3);
  const total = learnArticles().length;
  return (
    <main className="wrap learn learn-article">
      <JsonLd data={{
        '@context': 'https://schema.org',
        '@type': 'Article',
        headline: a.title,
        alternativeHeadline: a.seoTitle,
        description: a.description,
        image: [`${SITE.url}/learn/cards/${a.slug}.png`, `${SITE.url}/learn/img/${a.slug}.webp`],
        datePublished: a.published,
        dateModified: a.updated,
        author: { '@type': 'Organization', name: SITE.name, url: SITE.url },
        publisher,
        mainEntityOfPage: { '@type': 'WebPage', '@id': `${SITE.url}/learn/${a.slug}` },
        articleSection: part?.title,
        keywords: [a.primaryKeyword, ...a.keywords].join(', '),
        wordCount: a.words,
        inLanguage: 'en',
        isPartOf: { '@type': 'CreativeWorkSeries', name: 'Understanding the Aurora', url: `${SITE.url}/learn` },
      }} />
      <JsonLd data={crumbs([{ name: 'Learn', path: '/learn' }, { name: `Part ${ROMAN[a.part]}: ${part?.title}`, path: `/learn#${part?.slug}` }, { name: a.title, path: `/learn/${a.slug}` }])} />

      <nav className="support-crumbs" aria-label={t('support.crumbs')}>
        <Link href="/learn">Learn</Link><span aria-hidden="true">›</span>
        <Link href={`/learn#${part?.slug}`}>Part {ROMAN[a.part]}: {part?.title}</Link>
      </nav>

      <article lang="en" className="learn-main">
        <header className="learn-head">
          <p className="learn-kicker mono">Article {a.number} of {total} · {a.minutes} min read</p>
          <h1 className="learn-title">{a.title}</h1>
          <p className="learn-question">{a.question}</p>
          <p className="learn-meta mono">Updated <time dateTime={a.updated}>{dateFmt(a.updated)}</time> · Polar Lights</p>
        </header>
        {locale !== 'en' && <p className="legal-note" lang={locale}>{t('support.fallback')}</p>}
        <figure className="learn-hero">
          {/* eslint-disable-next-line @next/next/no-img-element -- static WebP, already sized */}
          <img src={`/learn/img/${a.slug}.webp`} alt={a.imageAlt} width={1600} height={900} fetchPriority="high" />
          {a.imageCaption && <figcaption>{a.imageCaption}</figcaption>}
        </figure>
        {a.headings.length >= 3 && (
          <nav className="support-toc learn-toc" aria-label={t('support.contents')}>
            <span className="label">In this article</span>
            <ol>{a.headings.map(h => <li key={h.id}><a href={`#${h.id}`}>{h.text}</a></li>)}</ol>
          </nav>
        )}
        <LinkPreviews previews={previewsFor(a.html)} />
        <div className="learn-body">
          {segments(a.html).map((s, i) => 'viz' in s
            ? <Figure key={i} id={s.viz} alt={s.alt} caption={s.caption} />
            : <div key={i} className="learn-run" dangerouslySetInnerHTML={{ __html: s.html }} />)}
        </div>
      </article>

      {keep.length > 0 && (
        <section className="learn-keep" aria-labelledby="keep-reading">
          <h2 id="keep-reading">Keep reading</h2>
          <div className="learn-grid">{keep.map(k => <LearnCard key={k.slug} a={k} compact />)}</div>
        </section>
      )}

      <nav className="learn-series" aria-label="Series">
        {prev ? <Link href={`/learn/${prev.slug}`} rel="prev"><small>← Previous</small><b>{prev.title}</b></Link> : <span />}
        {next ? <Link href={`/learn/${next.slug}`} rel="next" className="next"><small>Next →</small><b>{next.title}</b></Link> : <span />}
      </nav>
      <p className="learn-hub-link"><Link href="/learn">All {total} articles</Link> · <Link href="/learn/glossary">Glossary</Link></p>
    </main>
  );
}

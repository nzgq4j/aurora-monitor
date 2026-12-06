import type { Metadata } from 'next';
import Link from 'next/link';
import { routeLocale } from '../../../i18n/server';
import { PARTS, PATHS, byNumber, learnArticles } from '../../../lib/learn';
import { SITE } from '../../../lib/site';
import { JsonLd, LearnCard, ROMAN, crumbs, publisher } from '../../../components/LearnParts';

type Props = { params: Promise<{ lang: string }> };

const TITLE = 'Learn About the Aurora: How Northern Lights Work';
const DESCRIPTION = 'A 15-article guide to the aurora: what it is, how solar storms drive it, how to read Kp and live data, and where and when to see and photograph it.';

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  await routeLocale(params);
  const image = { url: '/learn/cards/learn.png', width: 1200, height: 630, alt: 'Understanding the Aurora' };
  return {
    title: { absolute: TITLE },
    description: DESCRIPTION,
    alternates: { canonical: '/learn' },
    openGraph: { type: 'website', siteName: SITE.name, url: '/learn', title: TITLE, description: DESCRIPTION, images: [image], locale: 'en_US' },
    twitter: { card: 'summary_large_image', title: TITLE, description: DESCRIPTION, images: [image.url] },
  };
}

/** The Learn hub: the series in its three parts, the reading paths and the glossary. */
export default async function Page({ params }: Props) {
  await routeLocale(params);
  const all = learnArticles();
  return (
    <main className="wrap learn learn-hub" lang="en">
      <JsonLd data={{
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        name: 'Understanding the Aurora',
        description: DESCRIPTION,
        url: `${SITE.url}/learn`,
        publisher,
        hasPart: all.map(a => ({ '@type': 'Article', headline: a.title, url: `${SITE.url}/learn/${a.slug}` })),
      }} />
      <JsonLd data={crumbs([{ name: 'Learn', path: '/learn' }])} />

      <header className="learn-hub-head">
        <h1 className="display support-h1">Understanding <span className="hl">the aurora</span></h1>
        <p className="support-lead">
          From seeing the aurora, or hoping to, to understanding why it appears, how it is forecast, and how to give
          yourself the best chance of a memorable night. Fifteen short articles in three parts; start anywhere.
        </p>
      </header>

      <section aria-labelledby="paths" className="learn-paths-wrap">
        <h2 id="paths" className="learn-h2">Where to start</h2>
        <div className="learn-paths">
          {PATHS.map(p => (
            <div key={p.title} className="learn-path">
              <b>{p.title}</b>
              <span>{p.summary}</span>
              <ol className="learn-steps">
                {p.numbers.map(n => byNumber(n)).filter((a): a is NonNullable<typeof a> => !!a).map((a, i) => (
                  <li key={a.slug}>
                    <Link href={`/learn/${a.slug}`} className="learn-step">
                      <span className="learn-step-n mono" aria-hidden="true">{i + 1}</span>
                      <span className="learn-step-t">{a.title.split(':')[0]}<small>{a.minutes} min read</small></span>
                      <svg className="learn-step-go" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M9 6l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
                    </Link>
                  </li>
                ))}
              </ol>
            </div>
          ))}
        </div>
      </section>

      {PARTS.map(part => {
        const list = all.filter(a => a.part === part.n);
        if (!list.length) return null;
        return (
          <section key={part.slug} id={part.slug} aria-labelledby={`${part.slug}-h`} className="learn-part">
            <p className="learn-kicker mono">Part {ROMAN[part.n]}</p>
            <h2 id={`${part.slug}-h`} className="learn-h2">{part.title}</h2>
            <p className="learn-part-summary">{part.summary}</p>
            <div className="learn-grid">{list.map(a => <LearnCard key={a.slug} a={a} />)}</div>
          </section>
        );
      })}

      <section className="learn-glossary-cta">
        <h2 className="learn-h2">Glossary</h2>
        <p className="learn-part-summary">Plain-language definitions of every term in the series, from Kp and Bz to substorms and STEVE.</p>
        <Link href="/learn/glossary" className="btn pill pill-primary" style={{ alignSelf: 'flex-start', padding: '12px 22px' }}>Open the glossary</Link>
      </section>
    </main>
  );
}

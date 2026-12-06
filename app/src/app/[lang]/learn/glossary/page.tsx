import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getI18n, routeLocale } from '../../../../i18n/server';
import { glossary } from '../../../../lib/learn';
import { SITE } from '../../../../lib/site';
import { JsonLd, crumbs } from '../../../../components/LearnParts';

type Props = { params: Promise<{ lang: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  await routeLocale(params);
  const g = glossary();
  if (!g) return {};
  const image = { url: '/learn/cards/glossary.png', width: 1200, height: 630, alt: g.title };
  return {
    title: { absolute: g.seoTitle },
    description: g.description,
    alternates: { canonical: '/learn/glossary' },
    openGraph: { type: 'website', siteName: SITE.name, url: '/learn/glossary', title: g.seoTitle, description: g.description, images: [image], locale: 'en_US' },
    twitter: { card: 'summary_large_image', title: g.seoTitle, description: g.description, images: [image.url] },
  };
}

/** The series glossary: every term with an anchor (/learn/glossary#kp-index), and DefinedTermSet data. */
export default async function Page({ params }: Props) {
  const locale = await routeLocale(params);
  const { t } = await getI18n(locale);
  const g = glossary();
  if (!g) notFound();
  const url = `${SITE.url}/learn/glossary`;
  const letters = [...new Set(g.entries.map(e => e.term[0].toUpperCase()))];
  return (
    <main className="wrap learn learn-glossary" lang="en">
      <JsonLd data={{
        '@context': 'https://schema.org',
        '@type': 'DefinedTermSet',
        '@id': url,
        name: g.title,
        description: g.description,
        url,
        hasDefinedTerm: g.entries.map(e => ({ '@type': 'DefinedTerm', '@id': `${url}#${e.id}`, name: e.term, description: e.text, url: `${url}#${e.id}`, inDefinedTermSet: url })),
      }} />
      <JsonLd data={crumbs([{ name: 'Learn', path: '/learn' }, { name: 'Glossary', path: '/learn/glossary' }])} />
      <nav className="support-crumbs" aria-label={t('support.crumbs')}><Link href="/learn">Learn</Link></nav>
      <h1 className="display support-h1">Aurora <span className="hl">glossary</span></h1>
      {locale !== 'en' && <p className="legal-note" lang={locale}>{t('support.fallback')}</p>}
      <div className="support-lead" dangerouslySetInnerHTML={{ __html: g.intro }} />
      <nav className="learn-letters" aria-label="Jump to letter">
        {letters.map(l => <a key={l} href={`#${g.entries.find(e => e.term[0].toUpperCase() === l)!.id}`}>{l}</a>)}
      </nav>
      <dl className="learn-terms">
        {g.entries.map(e => (
          <div key={e.id} id={e.id} className="learn-term-entry">
            <dt>{e.term}</dt>
            <dd dangerouslySetInnerHTML={{ __html: e.html }} />
          </div>
        ))}
      </dl>
      <p className="learn-hub-link"><Link href="/learn">Back to all articles</Link></p>
    </main>
  );
}

import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { VIZ } from './viz/registry';

const SVG_DIR = path.join(process.cwd(), 'content', 'learn', 'viz');
const PUB_DIR = path.join(process.cwd(), 'public', 'learn', 'viz');

/** An SVG file inlined (so it uses the page's fonts), with its ids made unique to this figure. */
function inlineSvg(id: string, alt: string) {
  let svg = readFileSync(path.join(SVG_DIR, `${id}.svg`), 'utf8').replace(/<\?xml[^>]*>/, '').replace(/<!--[\s\S]*?-->/g, '').trim();
  const ids = [...svg.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]);
  for (const x of ids) {
    const esc = x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    svg = svg.replace(new RegExp(`id="${esc}"`, 'g'), `id="${id}-${x}"`)
      .replace(new RegExp(`url\\(#${esc}\\)`, 'g'), `url(#${id}-${x})`)
      .replace(new RegExp(`href="#${esc}"`, 'g'), `href="#${id}-${x}"`);
  }
  // Accessible name, and scale to the column.
  svg = svg.replace(/<svg\b/, `<svg role="img" aria-label="${alt.replace(/"/g, '&quot;')}" class="learn-svg"`);
  return svg;
}

/** One visualization in an article: a component, an inline SVG or an image, with its caption. */
export function Figure({ id, alt, caption }: { id: string; alt: string; caption: string }) {
  const Comp = VIZ[id];
  let body: React.ReactNode = null;
  if (Comp) body = <Comp />;
  else if (existsSync(path.join(SVG_DIR, `${id}.svg`))) body = <div className="learn-svg-wrap" dangerouslySetInnerHTML={{ __html: inlineSvg(id, alt) }} />;
  else {
    const ext = ['webp', 'png', 'jpg', 'gif'].find(e => existsSync(path.join(PUB_DIR, `${id}.${e}`)));
    // eslint-disable-next-line @next/next/no-img-element -- static image, sized by CSS
    if (ext) body = <img src={`/learn/viz/${id}.${ext}`} alt={alt} loading="lazy" className="learn-img" />;
  }
  if (!body) return null;
  return (
    <figure className="learn-fig" id={`fig-${id}`} aria-label={Comp ? alt : undefined}>
      {body}
      {caption && <figcaption>{caption}</figcaption>}
    </figure>
  );
}

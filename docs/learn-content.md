# Learn: the aurora knowledge base

The series "Understanding the Aurora" lives at **polarlights.io/learn**: 15 articles in three parts, a
hub page and a glossary, written to the editorial, SEO and visual standards of the series plan.

| What | Where |
|---|---|
| Articles (Markdown + front matter) | `app/content/learn/en/{slug}.md` |
| Glossary (`## Term {#id}` entries) | `app/content/learn/en/glossary.md` |
| Featured image sources (SVG, 1600×900) | `app/content/learn/featured/{slug}.svg` |
| Featured images (WebP, generated) | `app/public/learn/img/{slug}.webp` |
| Share cards (PNG 1200×630, generated) | `app/public/learn/cards/{slug}.png`, `learn.png`, `glossary.png` |
| Loader and rendering | `app/src/lib/learn.ts` |
| Pages | `app/src/app/[lang]/learn/` (hub, `[slug]`, `glossary`) |

## Front matter

```
---
number: 1
part: 1
title: What You Are Seeing: The Aurora in Plain Terms      (the H1)
seoTitle: What Is the Aurora? How the Northern Lights Work (<title>, 60 characters or fewer)
description: (meta description, 155 characters or fewer)
question: (the reader question, shown under the title)
primaryKeyword: what causes the northern lights
keywords: secondary; keywords; separated by semicolons
imageAlt: (what the featured image shows)
imageCaption: (caption, with the data source or "Simplified illustration.")
keepReading: slug-a, slug-b, slug-c                    (two related, then the next in the reading path)
published: 2026-12-06
updated: 2026-12-06                                    (optional; set it on each content review)
---
```

## Body conventions

- No `#` heading in the body (the page shows `title` as the H1). `##` headings, phrased as reader
  questions where natural, build the "In this article" list.
- A blockquote whose first line is bold becomes a highlighted box: `> **What this means for your next night
  out**` (the takeaway box) or `> **Status as of December 2026**` (a dated sidebar for time-sensitive facts,
  styled as a neutral panel; review these quarterly).
- Glossary links: `[Kp index](/learn/glossary#kp-index)` at the first use of a term (styled as a dotted
  term link). Series links: `/learn/{slug}`. App links: `/map`, `/`, `/sun`, `/dashboard`, `/gallery`.
- Tables render in a scrollable panel.

## What each page outputs for search

- `<title>` = `seoTitle` (exactly, without the site suffix), meta description, keywords, canonical URL.
- Open Graph (type article, published and modified times, section) and a Twitter large-image card, both
  using the article's share card.
- JSON-LD: `Article` (headline, image, dates, publisher, word count, series) and `BreadcrumbList`
  (Learn › Part › Article). The hub has `CollectionPage`; the glossary has `DefinedTermSet` with one
  `DefinedTerm` per entry.
- Every page is listed in `sitemap.xml` (`lastModified` from `updated`).
- The series is English only; other language versions of the site show the English text with a note, and
  all canonicals point at the unprefixed `/learn/...` address.

## Images

After adding or changing a featured SVG (or an article's title), regenerate its images from `app/`:

```
PW_ROOT=$(npm root -g) node scripts/learn-images.mjs   # everything, plus the hub and glossary cards
PW_ROOT=$(npm root -g) node scripts/learn-images.mjs kp-index-explained   # one article
```

SVG style: the Polar Lights app (near-black background, dark rounded panels, aurora green #6CFF2B as the
only accent, the probability ramp #a1ff85 → #fff195 → #ff9595, Archivo headings and JetBrains Mono labels),
large text that reads on a phone, and "Simplified illustration" on illustrative diagrams.

## Visualizations

The plan's 51 visualizations are in place. In an article, a figure is a paragraph of its own:

```
![Alt text: what the figure shows](viz:v6-1 "Caption: what it shows, the data source and dates")
```

The id is the plan's ID in lowercase with a dash (V6.1 → `v6-1`). `components/learn/Figure.tsx` swaps the
marker for, in order: a React component registered for the id (`components/learn/viz/interactive.ts` for
tools, `charts.ts` for data charts), `content/learn/viz/{id}.svg` inlined (static diagrams; inlined so they use
the site's fonts, with their ids made unique), or `public/learn/viz/{id}.webp|png` (images).

| Kind | Where | Notes |
|---|---|---|
| Static diagrams | `content/learn/viz/*.svg` | App style, large text (they scale to ~360 px on phones) |
| Interactive tools | `components/learn/viz/*.tsx` | Server-rendered default state is the fallback; aria-live summaries |
| Data charts | `components/learn/viz/*.tsx` + `content/learn/data/*.json` | Built on the server from the JSON |
| Solar images, app captures | `public/learn/viz/*.webp` | NASA SDO, SOHO LASCO; annotated Polar Lights captures |
| Printable cards | `content/learn/downloads/*.html` → `public/learn/downloads/*.pdf` | `node scripts/learn-downloads.mjs` |

Geomagnetic latitude in the Kp map and the latitude finder is corrected geomagnetic latitude (AACGM-v2 at
110 km, 2025) from `content/learn/data/aacgm-grid.json`.

### Refreshing the data and captures

These need open internet (this was done in a GitHub Actions run on a temporary branch):

- `python scripts/learn-data.py` (needs `requests numpy pillow`): SILSO sunspots and the solar cycle status,
  GFZ Kp/Ap/Hp30, NASA OMNI solar wind and AE/AL for the chosen storms and nights, the SDO coronal-hole image
  (V3.1) and the SOHO LASCO halo CME sequence (V4.2). The chosen events and the evidence are in its comments.
- `python scripts/learn-aacgm.py` (needs `aacgmv2`): the geomagnetic latitude grid.
- `node scripts/learn-captures.mjs v8-2 v12-4 v13-4 v13-5` (Playwright, sharp): annotated captures of the
  live map. Conditions are live, so retake them on an active night for a stronger oval. V1.3 (the 3D globe)
  is annotated from `docs/marketing/globe-baseline.webp`, because headless Chromium can't capture the globe.

The solar cycle status (V2.3) and the "Status as of" boxes are time-sensitive: refresh the data and review
them quarterly.

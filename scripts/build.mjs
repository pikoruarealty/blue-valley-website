// Makes every inner page, the sitemap and llms.txt, and fills the marked parts of index.html.
//   node scripts/build.mjs           write the files
//   node scripts/build.mjs --check   only say whether they are up to date (used by the checks)
//
// Sources: pages/**/*.html (text of the inner pages), pages/llms.txt, config.js, index.html.
// Prices come from one place only: the table in index.html. No packages needed.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import vm from 'node:vm';

export const SITE = 'https://www.goyalbluevalley.com';
const read = (file) => readFileSync(file, 'utf8');
const esc = (s) => s.replace(/&(?!(?:#\w+|\w+);)/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
export const plain = (html) => html.replace(/<li>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&nbsp;/g, ' ').replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/\s+/g, ' ').replace(/ ([.,;:?)])/g, '$1').trim();

const sandbox = { window: {} };
vm.runInNewContext(read('config.js'), sandbox);
const C = sandbox.window.SITE;
const who = [C.operatorName && `Website operated by ${C.operatorName}.`, C.relationship, C.agentRera && `RERA agent no. ${C.agentRera}.`, C.projectRera && `Project RERA no. ${C.projectRera}.`].filter(Boolean).join(' ');
const rera = C.projectRera
  ? `The project registration number is ${C.projectRera}. Look it up on the Gujarat RERA portal before you book.`
  : 'We do not have a RERA registration number to show for this project. Do not pay a booking amount until you have the number and have checked it on the Gujarat RERA portal.';

/** pages/x.html starts with "key: value" lines between two lines of three dashes. */
function load(file) {
  const [, head, body] = read(join('pages', file)).match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/) ?? (() => { throw new Error(`pages/${file}: no settings between --- lines`); })();
  const page = Object.fromEntries(head.split('\n').map((line) => { const at = line.indexOf(':'); return [line.slice(0, at).trim(), line.slice(at + 1).trim()]; }));
  for (const key of ['title', 'description', 'name', 'updated', 'image', 'alt', 'share', 'summary']) if (!page[key]) throw new Error(`pages/${file}: "${key}" is missing`);
  if (!/^\d{4}-\d\d-\d\d$/.test(page.updated)) throw new Error(`pages/${file}: "updated" must look like 2026-12-31`);
  return { ...page, file, path: `/${file.replace(/\.html$/, '')}`, body, guide: file.startsWith('guides/') };
}
const files = [...readdirSync('pages').filter((f) => f.endsWith('.html')), ...readdirSync('pages/guides').filter((f) => f.endsWith('.html')).map((f) => `guides/${f}`)].sort();
export const pages = files.map(load).sort((a, b) => Number(a.order ?? 99) - Number(b.order ?? 99));

const day = (iso) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const faqs = (html) => [...html.matchAll(/<details(?![^>]*class="all")[^>]*><summary>([\s\S]*?)<\/summary>([\s\S]*?)<\/details>/g)].map(([, q, a]) => ({ '@type': 'Question', name: plain(q), acceptedAnswer: { '@type': 'Answer', text: plain(a) } }));
const ld = (graph) => `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replace(/</g, '\\u003c')}</script>`;
const size = (src) => { // width and height of a WebP picture, so the page does not jump
  const b = readFileSync(src.slice(1)), kind = b.toString('latin1', 12, 16);
  if (kind === 'VP8 ') return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
  if (kind === 'VP8L') { const n = b.readUInt32LE(21); return [(n & 0x3fff) + 1, ((n >> 14) & 0x3fff) + 1]; }
  return [b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1];
};

const home = read('index.html');
const rows = home.match(/<table>[\s\S]*?<tbody>([\s\S]*?)<\/tbody><\/table>/)[1].trim();
const prices = [...rows.matchAll(/<tr data-yd="(\d+)"><th scope="row">[^<]*<\/th><td>₹([\d,]+)<\/td><td>₹([\d,]+)<\/td><\/tr>/g)].map(([, yd, eoi, launch]) => ({ yd: +yd, eoi: +eoi.replace(/,/g, ''), launch: +launch.replace(/,/g, '') }));
if (prices.length !== 7) throw new Error('index.html: the price table should have 7 sizes');
const inr = (n) => `₹${Math.round(n).toLocaleString('en-IN')}`, num = (n) => Math.round(n).toLocaleString('en-IN');
const table = (heads, body) => `<div class="scroll"><table><thead><tr>${heads.map((h) => `<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>\n${body.map(([first, ...rest]) => `<tr><th scope="row">${first}</th>${rest.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('\n')}\n</tbody></table></div>`;
const priceTable = (list) => table(['Plot size <small>sq. yd.</small>', 'Area <small>sq. ft.</small>', 'EOI box price*', 'Launch box price*', 'EOI price is lower by'], list.map((p) => [num(p.yd), num(p.yd * 9), inr(p.eoi), inr(p.launch), inr(p.launch - p.eoi)]));
const TOKENS = {
  prices: () => priceTable(prices),
  'prices-large': () => priceTable(prices.filter((p) => p.yd >= 1200)),
  sizes: () => table(['Square yards', 'Square feet', 'Square metres', 'Side, if square'], prices.map((p) => [num(p.yd), num(p.yd * 9), num(p.yd * 0.83612736), `${(Math.sqrt(p.yd * 9)).toFixed(0)} ft`])),
  'cost-example': () => table(['Plot size <small>sq. yd.</small>', 'EOI box price', 'Stamp duty at 4.9%', 'Registration at 1%', 'Estimate <small>before PLC and TDS</small>'], prices.filter((p) => [600, 1000, 1800].includes(p.yd)).map((p) => [num(p.yd), inr(p.eoi), inr(p.eoi * 0.049), inr(p.eoi * 0.01), inr(p.eoi * 1.059)])),
  rera: () => rera,
};
const fill = (html, file) => html.replace(/\{\{([\w-]+)\}\}/g, (_, key) => { if (!TOKENS[key]) throw new Error(`pages/${file}: unknown {{${key}}}`); return TOKENS[key](); });

const website = { '@type': 'WebSite', '@id': `${SITE}/#website`, url: `${SITE}/`, name: 'Blue Valley Sanand', alternateName: ['Goyal Blue Valley', 'Blue Valley by Goyal & Co.'], inLanguage: 'en-IN', description: C.relationship };
const place = { '@type': 'Place', '@id': `${SITE}/#blue-valley`, name: 'Blue Valley', alternateName: ['Goyal Blue Valley', 'Blue Valley Sanand'], description: 'A 45-acre plotted development by Goyal & Co. off Sanand-Nalsarovar Road near Sanand, Gujarat, with residential plots of 600 to 1,800 sq. yards.', url: `${SITE}/`, image: `${SITE}/assets/og/plots.jpg`, geo: { '@type': 'GeoCoordinates', latitude: 22.9091875, longitude: 72.2963125 }, address: { '@type': 'PostalAddress', streetAddress: 'Off Sanand-Nalsarovar Road, Sanand-Mankol Road', addressLocality: 'Sanand', addressRegion: 'Gujarat', addressCountry: 'IN' } };
const offer = { '@type': 'Product', '@id': `${SITE}/plots-and-prices#plots`, name: 'Residential plots at Blue Valley, Sanand', description: 'Residential plots of 600, 800, 1,000, 1,200, 1,400, 1,600 and 1,800 sq. yards. Stamp duty, registration fees and preferential location charges are extra.', image: `${SITE}/assets/og/plots.jpg`, brand: { '@type': 'Brand', name: 'Goyal & Co.' }, offers: { '@type': 'AggregateOffer', priceCurrency: 'INR', lowPrice: prices[0].eoi, highPrice: prices.at(-1).launch, offerCount: prices.length, url: `${SITE}/plots-and-prices` } };

const social = ({ title, description, url, share, type }) => `<link rel="canonical" href="${url}">
<meta property="og:type" content="${type}"><meta property="og:site_name" content="Blue Valley Sanand"><meta property="og:locale" content="en_IN">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(description)}"><meta property="og:url" content="${url}">
<meta property="og:image" content="${SITE}/assets/og/${share}.jpg"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">`;

const part = (name) => { const m = home.match(new RegExp(`<!--${name}-->([\\s\\S]*?)<!--/${name}-->`)); if (!m) throw new Error(`index.html: the part between <!--${name}--> and <!--/${name}--> is missing`); return m[1]; };
const absolute = (html) => html.replace(/(src|srcset|href)="(assets\/|privacy\.html)/g, (_, a, b) => `${a}="/${b === 'privacy.html' ? 'privacy' : b}`);
const footLinks = (now) => `<div class="map" role="navigation" aria-label="All pages">${[{ path: '/', name: 'Blue Valley home' }, ...pages].map((p) => `<a href="${p.path}"${p.path === now ? ' aria-current="page"' : ''}>${esc(p.name)}</a>`).join('')}</div>`; // not a <nav>: styles.css turns every <nav> into the phone menu

function render(page) {
  const url = SITE + page.path, body = fill(page.body, page.file), questions = faqs(body), [w, h] = size(page.image);
  const crumbs = [{ name: 'Blue Valley', path: '/' }, ...(page.guide ? [{ name: 'Guides', path: '/guides' }] : []), { name: page.name, path: page.path }].filter((c) => c.path === '/' || pages.some((p) => p.path === c.path));
  const graph = [website, place,
    { '@type': page.guide ? 'Article' : 'WebPage', '@id': `${url}#page`, url, [page.guide ? 'headline' : 'name']: page.title, description: page.description, inLanguage: 'en-IN', isPartOf: { '@id': `${SITE}/#website` }, about: { '@id': `${SITE}/#blue-valley` }, dateModified: page.updated, ...(page.guide ? { datePublished: page.published ?? page.updated, image: `${SITE}/assets/og/${page.share}.jpg`, author: { '@type': 'Organization', name: 'Blue Valley Sanand website', url: `${SITE}/` }, publisher: { '@type': 'Organization', name: 'Blue Valley Sanand website', url: `${SITE}/` } } : {}) },
    { '@type': 'BreadcrumbList', itemListElement: crumbs.map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c.name, item: SITE + c.path })) },
    ...(page.path === '/plots-and-prices' ? [offer] : []),
    ...(questions.length ? [{ '@type': 'FAQPage', mainEntity: questions }] : [])];
  const related = (page.related ?? '').split(',').map((s) => s.trim()).filter(Boolean).map((path) => pages.find((p) => p.path === path) ?? (() => { throw new Error(`pages/${page.file}: related page ${path} does not exist`); })());
  return `<!DOCTYPE html>
<!-- Made by scripts/build.mjs from pages/${page.file}. Do not edit this file. -->
<html lang="en-IN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(page.title)}</title>
<meta name="description" content="${esc(page.description)}">
<meta name="robots" content="index,follow,max-image-preview:large">
<meta name="theme-color" content="#10232d">
<link rel="icon" href="/assets/brochure/favicon.png">
${social({ ...page, url, type: page.guide ? 'article' : 'website' })}
<link rel="preload" href="/assets/fonts/bodoni.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/styles.css"><link rel="stylesheet" href="/pages.css">
${ld(graph)}
</head>
<body class="sub">
<a class="skip" href="#main">Skip to content</a>
<header id="top"><div class="in">
 <a class="brand" href="/"><img src="/assets/brochure/logo.webp" width="400" height="615" alt="Blue Valley"><img src="/assets/brochure/goyal-mark.webp" width="620" height="153" alt="Goyal &amp; Co."></a>
 <nav id="nav"><a href="/plots-and-prices">Plots and prices</a><a href="/location">Location</a><a href="/amenities">Amenities</a><a href="/developer">Developer</a><a href="/guides">Guides</a></nav>
 <a class="btn line" href="#enquire">Register interest</a>
 <button class="menu" id="menu" aria-expanded="false" aria-controls="nav">Menu</button>
</div></header>
<main id="main">
<div class="top"><div class="intro">
<p class="crumbs">${crumbs.slice(0, -1).map((c) => `<a href="${c.path}">${esc(c.name)}</a>`).join(' <span aria-hidden="true">/</span> ')}</p>
${body.match(/<!--intro-->([\s\S]*?)<!--\/intro-->/)?.[1].trim() ?? (() => { throw new Error(`pages/${page.file}: the <!--intro--> part is missing`); })()}
<p class="tag">Updated <time datetime="${page.updated}">${day(page.updated)}</time></p>
</div><figure><img src="${page.image}" width="${w}" height="${h}" fetchpriority="high" alt="${esc(page.alt)}"><figcaption class="tag">${page.image.includes('/day/') ? 'Conceptual image. It does not show the project.' : 'Official brochure render, computer-generated'}</figcaption></figure></div>
${body.replace(/<!--intro-->[\s\S]*?<!--\/intro-->/, '').trim()}
${related.length ? `<section class="sec next"><div><h2>Read <em>next.</em></h2></div><ul>${related.map((p) => `<li><a href="${p.path}"><b>${esc(p.name)}</b><span>${esc(p.summary)}</span></a></li>`).join('')}</ul></section>` : ''}
${absolute(part('enquire'))}
</main>
<footer>${absolute(part('foot'))}${footLinks(page.path)}</div></footer>
${absolute(part('float'))}
<script src="/config.js"></script><script src="/analytics.js"></script><script src="/enquire.js"></script><script src="/page.js"></script><script src="/popup.js" defer></script>
</body></html>
`.replace(/<p id="who">[^<]*<\/p>/, `<p id="who">${esc(who)}</p>`);
}

const out = new Map();
for (const page of pages) out.set(page.path.slice(1) + '.html', render(page));

// index.html: only the parts between <!--x--> and <!--/x-->
let next = home;
const put = (name, html) => { part(name); next = next.replace(new RegExp(`(<!--${name}-->)[\\s\\S]*?(<!--/${name}-->)`), (_, a, b) => a + html + b); };
const title = plain(home.match(/<title>([\s\S]*?)<\/title>/)[1]), description = plain(home.match(/<meta name="description" content="([^"]*)"/)[1]);
next = next.replace(/<p id="who">[^<]*<\/p>/, `<p id="who">${esc(who)}</p>`).replace(/<p id="reraText">[^<]*<\/p>/, `<p id="reraText">${esc(rera)}</p>`);
const updated = home.match(/<meta name="updated" content="([\d-]+)">/)[1];
put('seo', `\n${social({ title, description, url: `${SITE}/`, share: 'home', type: 'website' })}\n${ld([website, place, { '@type': 'WebPage', '@id': `${SITE}/#page`, url: `${SITE}/`, name: title, description, inLanguage: 'en-IN', isPartOf: { '@id': `${SITE}/#website` }, about: { '@id': `${SITE}/#blue-valley` }, dateModified: updated }, { '@type': 'FAQPage', mainEntity: faqs(next.match(/<section class="faq"[\s\S]*?<\/section>/)[0]) }])}\n`);
put('map', footLinks('/'));
out.set('index.html', next);

const all = [{ path: '/', updated }, ...pages];
out.set('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${all.map((p) => `<url><loc>${SITE}${p.path}</loc><lastmod>${p.updated}</lastmod></url>`).join('\n')}\n</urlset>\n`);
const list = (guide) => pages.filter((p) => p.guide === guide).map((p) => `- [${p.name}](${SITE}${p.path}): ${p.summary}`).join('\n');
out.set('llms.txt', read('pages/llms.txt').replace('{{prices}}', prices.map((p) => `- ${num(p.yd)} sq. yd. (${num(p.yd * 9)} sq. ft.): EOI ${inr(p.eoi)}, launch ${inr(p.launch)}`).join('\n')).replace('{{rera}}', rera).replace('{{who}}', who).replace('{{pages}}', `- [Blue Valley home](${SITE}/): the project, sizes and prices, amenities, location and questions\n${list(false)}`).replace('{{guides}}', list(true)));

const stale = [...out].filter(([file, text]) => !existsSync(file) || read(file) !== text).map(([file]) => file);
// A page whose source is gone must not stay behind.
const orphans = [...readdirSync('.'), ...(existsSync('guides') ? readdirSync('guides').map((f) => `guides/${f}`) : [])].filter((f) => f.endsWith('.html') && !out.has(f) && read(f).includes('Made by scripts/build.mjs'));
if (process.argv.includes('--check')) {
  if (stale.length || orphans.length) { console.error(`[build] FAIL: run node scripts/build.mjs. Not up to date: ${[...stale, ...orphans].join(', ')}`); process.exit(1); }
  console.log(`[build] PASS: ${out.size} files are up to date`);
} else {
  for (const [file, text] of out) { mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, text); }
  if (orphans.length) console.log(`[build] no source any more, delete by hand and add a redirect: ${orphans.join(', ')}`);
  console.log(`[build] ${pages.length} pages, ${stale.length} file(s) changed`);
}

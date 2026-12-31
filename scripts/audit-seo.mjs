// Checks every page in the sitemap: status, titles, main address, headings, structured data, links, enquiry form.
//   node scripts/audit-seo.mjs http://localhost:3210     (scripts/seo-verify.mjs starts a server and runs this)
//   node scripts/audit-seo.mjs https://www.goyalbluevalley.com
const base = (process.argv[2] ?? 'https://www.goyalbluevalley.com').replace(/\/$/, '');
const site = 'https://www.goyalbluevalley.com';
const problems = [];
/** Every request has a time limit and two retries, so a hiccup does not count as a broken page. */
async function get(path) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      const res = await fetch(base + path, { redirect: 'manual', signal: AbortSignal.timeout(20_000) });
      if (res.status < 500 || attempt === 3) return res;
    } catch (e) { if (attempt === 3) throw e; }
    await new Promise((done) => setTimeout(done, attempt * 1000));
  }
}
const text = (s) => s.replace(/<(script|style)\b[\s\S]*?<\/\1>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&amp;/g, '&').replace(/\s+/g, ' ').replace(/ ([.,;:?)])/g, '$1').trim();

const urls = [...(await (await get('/sitemap.xml')).text()).matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
if (!urls.length) problems.push('sitemap.xml has no pages');
const seen = { title: new Map(), description: new Map(), 'main heading': new Map() };
const links = new Map(), linkedFrom = new Map(), pages = new Map();

await Promise.all(urls.map(async (url) => {
  const path = url.slice(site.length) || '/', bad = (m) => problems.push(`${path}: ${m}`);
  if (!url.startsWith(`${site}/`)) return bad(`sitemap address is not on ${site}`);
  const res = await get(path);
  if (res.status !== 200) return bad(`answers ${res.status}`);
  const html = await res.text(); pages.set(path, html);
  const title = text(html.match(/<title>(.*?)<\/title>/s)?.[1] ?? ''), description = text(html.match(/<meta name="description" content="([^"]*)"/)?.[1] ?? '');
  const canonical = html.match(/<link rel="canonical" href="([^"]*)"/)?.[1], h1 = [...html.matchAll(/<h1[^>]*>(.*?)<\/h1>/gs)];
  if (canonical !== url) bad(`canonical is ${canonical}`);
  if (title.length < 25 || title.length > 80) bad(`title has ${title.length} characters`);
  if (description.length < 90 || description.length > 180) bad(`description has ${description.length} characters`);
  if (h1.length !== 1) bad(`${h1.length} main headings`);
  for (const [k, v] of Object.entries({ title, description, 'main heading': text(h1[0]?.[1] ?? '') })) { if (seen[k].has(v)) bad(`same ${k} as ${seen[k].get(v)}`); seen[k].set(v, path); }
  const visible = text(html.slice(html.indexOf('<body')));
  if (visible.split(' ').length < 250) bad('has almost no text');
  if (/noindex/.test(html.slice(0, html.indexOf('</head>'))) || /noindex/.test(res.headers.get('x-robots-tag') ?? '')) bad('is set to noindex');
  if (!html.includes(`<meta property="og:url" content="${url}">`)) bad('og:url is missing or wrong');
  if (!html.includes('<form id="form">')) bad('has no enquiry form');
  if (/\{\{|undefined|NaN/.test(visible)) bad('has an unfilled placeholder');
  for (const [img] of html.matchAll(/<img [^>]*>/g)) { if (!/\salt=/.test(img)) bad(`image without alt: ${img.slice(0, 80)}`); if (!/id="boximg"/.test(img) && !/\swidth="\d+"/.test(img) && !/favicon/.test(img)) bad(`image without size: ${img.slice(0, 80)}`); }
  const schemas = [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)];
  if (!schemas.length) bad('no structured data');
  for (const [, json] of schemas) try {
    for (const node of JSON.parse(json)['@graph'] ?? []) if (node['@type'] === 'FAQPage') for (const q of node.mainEntity) if (!visible.includes(q.name) || !visible.includes(q.acceptedAnswer.text)) bad(`question only in structured data: ${q.name}`);
  } catch { bad('structured data is not valid JSON'); }
  for (const [, to] of html.matchAll(/\s(?:href|src)="([^"]+)"/g)) {
    const at = new URL(to.replace(/&amp;/g, '&'), url);
    if (at.origin !== site || at.pathname === path && !at.hash) continue;
    if (at.hash) links.set(at.pathname + at.hash, path);
    links.set(at.pathname, path); if (at.pathname !== path) linkedFrom.set(at.pathname, path);
  }
  for (const [, set] of html.matchAll(/\ssrcset="([^"]+)"/g)) for (const one of set.split(',')) links.set(new URL(one.trim().split(' ')[0], url).pathname, path);
  const share = html.match(/<meta property="og:image" content="([^"]+)"/)?.[1]; if (share) links.set(share.slice(site.length), path); else bad('no sharing image');
}));

for (const url of urls) { const p = url.slice(site.length); if (!linkedFrom.has(p)) problems.push(`${p}: no other page links here`); }
await Promise.all([...links].filter(([to]) => !to.includes('#')).map(async ([to, from]) => { const r = await get(to); if (r.status !== 200) problems.push(`${from}: link to ${to} answers ${r.status}`); }));
for (const [to, from] of links) { const [path, id] = to.split('#'); if (id && pages.has(path) && !pages.get(path).includes(`id="${id}"`)) problems.push(`${from}: link to missing section ${to}`); }
const robots = await (await get('/robots.txt')).text();
if (!robots.includes(`${site}/sitemap.xml`) || /Disallow: \/\s*$/m.test(robots)) problems.push('robots.txt is wrong');
const llms = await (await get('/llms.txt')).text();
for (const url of urls) if (!llms.includes(`(${url})`)) problems.push(`llms.txt does not list ${url}`);
// Vercel first redirects /x.html to /x, also for a file it does not have.
for (const path of ['/this-page-does-not-exist', '/docs/SEO_AGENT.md', '/scripts/build.mjs', '/pages/location.html', '/serve.py', '/README.md']) {
  const first = await get(path);
  const { status } = first.status === 308 ? await get(path.replace(/\.html$/, '')) : first;
  if (status !== 404) problems.push(`${path} should answer 404`);
}

if (problems.length) { console.error(problems.sort().join('\n')); console.error(`\n[audit] FAIL: ${problems.length} problems on ${urls.length} pages`); process.exit(1); }
console.log(`[audit] PASS: ${urls.length} pages and ${links.size} internal links`);

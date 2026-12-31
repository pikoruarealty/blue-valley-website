// After a merge: waits until the live website shows this checkout, then checks every page.
//   node scripts/seo-live-check.mjs [--indexnow]
// "Shows this checkout" means that every page, the sitemap and llms.txt are the same, byte for byte.
// --indexnow then tells Bing and Copilot that the pages changed (Google does not use it).
// Settings for the test: SEO_LIVE (address), SEO_TRIES, SEO_WAIT_SECONDS.
import { spawnSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';

const LIVE = process.env.SEO_LIVE ?? 'https://www.goyalbluevalley.com', HOST = 'www.goyalbluevalley.com';
const tries = Number(process.env.SEO_TRIES ?? 60), pause = Number(process.env.SEO_WAIT_SECONDS ?? 15) * 1000;
const urls = [...readFileSync('sitemap.xml', 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
const files = new Map([...urls.map((u) => new URL(u).pathname).map((p) => [p, p === '/' ? 'index.html' : `${p.slice(1)}.html`]), ['/sitemap.xml', 'sitemap.xml'], ['/llms.txt', 'llms.txt']]);
const same = async ([path, file]) => {
  try {
    const r = await fetch(`${LIVE}${path}?check=${Date.now()}`, { signal: AbortSignal.timeout(20_000), redirect: 'manual' });
    return r.status === 200 && (await r.text()) === readFileSync(file, 'utf8');
  } catch { return false; }
};
let waiting = [...files];
for (let i = 0; i < tries && waiting.length; i += 1) {
  if (i) await new Promise((done) => setTimeout(done, pause));
  const ok = await Promise.all(waiting.map(same));
  waiting = waiting.filter((_, at) => !ok[at]);
}
if (waiting.length) {
  console.log(`[live-check] FAIL: the live website does not show the new version of: ${waiting.map(([p]) => p).join(', ')}`);
  process.exit(1);
}
const audit = () => spawnSync(process.execPath, ['scripts/audit-seo.mjs', LIVE], { stdio: 'inherit' }).status === 0;
// One more try after a pause, so a hiccup does not take a good change back.
if (!audit() && !(await new Promise((done) => setTimeout(done, pause)), audit())) { console.log('[live-check] FAIL'); process.exit(1); }
console.log('[live-check] PASS: the live website shows the new version and every page works');

if (process.argv.includes('--indexnow')) {
  const key = readdirSync('.').find((f) => /^[0-9a-f]{32}\.txt$/.test(f)).slice(0, -4);
  try {
    const r = await fetch('https://api.indexnow.org/indexnow', { method: 'POST', headers: { 'content-type': 'application/json; charset=utf-8' }, body: JSON.stringify({ host: HOST, key, keyLocation: `https://${HOST}/${key}.txt`, urlList: urls }), signal: AbortSignal.timeout(20_000) });
    console.log(`[live-check] told Bing about ${urls.length} pages: HTTP ${r.status}`);
  } catch { console.log('[live-check] Bing could not be told this time; it finds the pages through the sitemap'); }
}

// Tests the waiting part of scripts/seo-live-check.mjs with a pretend website: does it notice an old version?
//   node scripts/test-seo-live-check.mjs
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';

let mode = 'old', asked = 0;
const server = createServer((req, res) => {
  const path = new URL(req.url, 'http://x').pathname, file = path === '/' ? 'index.html' : /\.\w+$/.test(path) ? path.slice(1) : `${path.slice(1)}.html`;
  if (mode === 'down') { res.writeHead(503); return res.end(); }
  const old = mode === 'old' || (mode === 'late' && path === '/location' && asked++ < 1);
  try { const text = readFileSync(file, 'utf8'); res.end(old && path === '/location' ? text.replace('<h1>', '<h1>Old ') : text); } catch { res.writeHead(404); res.end(); }
});
await new Promise((done) => server.listen(0, '127.0.0.1', done));
const run = (now) => new Promise((done) => {
  mode = now; asked = 0; let out = '';
  const child = spawn(process.execPath, ['scripts/seo-live-check.mjs'], { env: { ...process.env, SEO_LIVE: `http://127.0.0.1:${server.address().port}`, SEO_TRIES: '2', SEO_WAIT_SECONDS: '0.1' } });
  child.stdout.on('data', (c) => (out += c)); child.on('close', () => done(out));
});
// The pretend website has no pictures, so the audit after the waiting may fail; only the waiting is tested here.
const waited = (out) => !out.includes('does not show the new version');
const cases = [['an old page is noticed', !waited(await run('old'))], ['a page that arrives late is accepted', waited(await run('late'))], ['a website that is down is noticed', !waited(await run('down'))]];
server.close(); server.closeAllConnections();
for (const [label, ok] of cases) if (!ok) console.error(`FAIL ${label}`);
console.log(`[test-seo-live-check] ${cases.filter(([, ok]) => ok).length} of ${cases.length} passed`);
process.exitCode = cases.every(([, ok]) => ok) ? 0 : 1;

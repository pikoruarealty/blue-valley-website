// Every check before a change may go live:   node scripts/seo-verify.mjs
// Runs at the same time: tests of the checks, "is everything built", syntax, private numbers, and
// the audit of every page on a small server that serves files the way Vercel does.
// No packages needed. Used by .github/workflows/ci.yml and by the weekly SEO agent.
import { spawn } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2' };
const hidden = readFileSync('.vercelignore', 'utf8').split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
const isFile = (f) => existsSync(f) && statSync(f).isFile();
const server = createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname), go = (status, file, type) => { res.writeHead(status, { 'content-type': type ?? TYPES[extname(file)] ?? 'application/octet-stream' }); res.end(isFile(file) ? readFileSync(file) : ''); };
  if (path !== '/' && (path.endsWith('.html') || path.endsWith('/'))) { res.writeHead(308, { location: path.replace(/(?:\/index)?\.html$|\/$/, '') || '/' }); return res.end(); } // cleanUrls and trailingSlash in vercel.json
  if (hidden.some((h) => path === h || path.startsWith(`${h}/`)) || path.startsWith('/.') || path.includes('..')) return go(404, '404.html');
  const file = path === '/' ? 'index.html' : normalize(path.slice(1));
  if (isFile(`${file}.html`)) return go(200, `${file}.html`);
  return isFile(file) ? go(200, file) : go(404, '404.html');
});

const failures = [];
function run(label, args) {
  const started = Date.now();
  return new Promise((done) => {
    let output = ''; const child = spawn(process.execPath, args);
    child.stdout.on('data', (c) => (output += c)); child.stderr.on('data', (c) => (output += c));
    child.on('close', (code) => { console.log(`[seo-verify] ${code === 0 ? 'pass' : 'FAIL'}  ${label} (${((Date.now() - started) / 1000).toFixed(1)}s)`); if (code !== 0) failures.push(`${label}\n${output.trim().split('\n').slice(-40).join('\n')}`); done(); });
  });
}
await new Promise((done) => server.listen(Number(process.env.SEO_VERIFY_PORT ?? 0), '127.0.0.1', done));
const tests = readdirSync('scripts').filter((f) => /^test-.*\.mjs$/.test(f));
await Promise.all([
  run('pages are built', ['scripts/build.mjs', '--check']),
  ...['config.js', 'enquire.js', 'script.js', 'popup.js', 'page.js', 'analytics.js'].map((f) => run(`syntax of ${f}`, ['--check', f])),
  run('audit of every page', ['scripts/audit-seo.mjs', `http://127.0.0.1:${server.address().port}`]),
  run('private numbers', ['scripts/check-private-numbers.mjs']),
  ...tests.map((f) => run(f, [join('scripts', f)])),
]);
server.close(); server.closeAllConnections();
if (failures.length) { console.error(`\n[seo-verify] FAIL\n\n${failures.join('\n\n')}`); process.exit(1); }
console.log('[seo-verify] PASS');

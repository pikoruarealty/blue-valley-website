// Tests api/enquiry.mjs and the popup's api/otp/ with a made-up database, SMS and email service. Nothing is sent.
//   node scripts/test-enquiry.mjs
import assert from 'node:assert/strict';

Object.assign(process.env, { SUPABASE_URL: 'https://db.test', SUPABASE_SERVICE_ROLE_KEY: 'test', OTP_SECRET: 'test', TWOFACTOR_API_KEY: 'test', BREVO_API_KEY: 'test', BREVO_SENDER_EMAIL: 'a@example.com', LEAD_NOTIFY_EMAIL: 'team@example.com' });
let leads = [], marks = [], mails = [], broken = false;
globalThis.fetch = async (url, { method = 'GET', body } = {}) => {
  const u = new URL(url), data = body && JSON.parse(body);
  if (u.host === 'api.brevo.com') { mails.push(data); return new Response('{}'); }
  if (u.host === '2factor.in') return Response.json({ Status: 'Success', Details: u.pathname.includes('VERIFY') ? 'OTP Matched' : 'session-1' });
  assert.equal(u.host, 'db.test');
  if (u.pathname.endsWith('/microsite_leads')) {
    if (broken) return new Response('{"code":"XX000"}', { status: 500 });
    assert.ok(data.verified_at, 'the table insists on a time'); leads.push(data); return Response.json([data]);
  }
  const site = u.searchParams.get('lead_data->>site')?.slice(3), id = u.searchParams.get('id')?.slice(3);
  if (method === 'POST') { marks.push({ created_at: new Date().toISOString(), attempts: 0, used_at: null, ...data }); return Response.json([data]); }
  const rows = marks.filter((m) => (!site || m.lead_data.site === site) && (!id || m.id === id));
  if (method === 'PATCH') rows.forEach((m) => Object.assign(m, data));
  return Response.json(rows);
};
console.error = () => {}; // failures are expected below
const { POST: enquiry } = await import('../api/enquiry.mjs'), { POST: send } = await import('../api/otp/send.mjs'), { POST: verify } = await import('../api/otp/verify.mjs');
const call = async (job, body, headers = {}) => { const r = await job(new Request('https://site.test/api', { method: 'POST', headers: { 'content-type': 'application/json', host: 'site.test', 'x-real-ip': '1.2.3.4', ...headers }, body: JSON.stringify(body) })); return { status: r.status, ...await r.json() }; };
const good = { name: 'Asha  Rao Shah', phone: '98765 43210', plot_size: '1,000 sq. yd.', interest: 'Site visit', visit_date: '2027-01-10', consent: true, page: '/nri-buyers' };
const reset = () => { leads = []; marks = []; mails = []; broken = false; };
let n = 0; const test = async (name, fn) => { reset(); try { await fn(); n += 1; } catch (e) { console.log(`FAIL ${name}: ${e.message}`); process.exitCode = 1; } };

await test('saves a normal enquiry and says the number was not checked', async () => {
  assert.equal((await call(enquiry, good)).ok, true); const [l] = leads;
  assert.deepEqual([l.job_id, l.name, l.first_name, l.last_name, l.phone, l.email, l.budget, l.source], ['blue-valley', 'Asha Rao Shah', 'Asha', 'Rao Shah', '9876543210', null, null, 'contact_form']);
  assert.match(l.message, /NOT checked[\s\S]*Interested in: Site visit\nPlot size: 1,000 sq\. yd\.\nVisit date: 2027-01-10\nPage: \/nri-buyers$/);
  assert.equal(mails.length, 1); assert.match(mails[0].textContent, /\+91 9876543210/); assert.doesNotMatch(mails[0].textContent, /undefined/);
});
await test('reads numbers with a country code', async () => {
  for (const [typed, saved] of [['+91 98765 43210', '9876543210'], ['0091 9876543210', '9876543210'], ['09876543210', '9876543210'], ['+971 50 123 4567', '+971501234567'], ['001 415 555 0123', '+14155550123']]) { reset(); assert.equal((await call(enquiry, { ...good, phone: typed })).ok, true, typed); assert.equal(leads[0].phone, saved); }
});
await test('refuses mistakes and names the box', async () => {
  for (const [change, field] of [[{ name: '1' }, 'name'], [{ phone: '12345' }, 'phone'], [{ phone: '4155550123' }, 'phone'], [{ phone: '+91 12345 67890' }, 'phone'], [{ phone: '+123' }, 'phone'], [{ plot_size: 'x' }, 'plot_size'], [{ interest: 'x' }, 'interest'], [{ visit_date: '2027-99-99' }, 'visit_date'], [{ consent: 'yes' }, 'consent']]) { const r = await call(enquiry, { ...good, ...change }); assert.deepEqual([r.status, r.field], [400, field]); }
  assert.equal(leads.length, 0);
});
await test('refuses other websites', async () => { assert.equal((await call(enquiry, good, { origin: 'https://evil.test' })).status, 403); assert.equal(leads.length, 0); });
await test('stops the fifth enquiry with one number, and floods from one connection', async () => {
  for (let i = 0; i < 4; i += 1) assert.equal((await call(enquiry, good)).ok, true);
  const r = await call(enquiry, good); assert.deepEqual([r.status, r.chat], [429, true]);
  reset(); for (let i = 0; i < 20; i += 1) assert.equal((await call(enquiry, { ...good, phone: String(9876500000 + i) })).ok, true);
  assert.equal((await call(enquiry, { ...good, phone: '9876500099' })).status, 429); assert.equal(leads.length, 20);
});
await test('never says "saved" when the database failed', async () => { broken = true; const r = await call(enquiry, good); assert.deepEqual([r.status, r.ok], [500, false]); });
await test('the popup still works, and the two limits are separate', async () => {
  for (let i = 0; i < 4; i += 1) await call(enquiry, good);
  const s = await call(send, { name: 'Asha', phone: '9876543210', dial: '91', email: 'a@example.com', budget: 'Above ₹2 Cr', consent: true }); assert.deepEqual([s.ok, s.via], [true, 'sms']);
  leads = []; mails = []; assert.equal((await call(verify, { id: s.id, code: '123456' })).ok, true);
  assert.deepEqual([leads[0].source, leads[0].budget, leads[0].message, leads[0].phone], ['lead_gate', 'Above ₹2 Cr', 'Mobile checked by SMS code', '9876543210']); assert.match(mails[0].textContent, /Email: a@example\.com\nBudget: Above/);
});
console.log(`[test-enquiry] ${n} of 7 passed`);

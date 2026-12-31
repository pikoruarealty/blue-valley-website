// Shared by the OTP functions. Runs only on Vercel's servers; every key comes from Vercel's environment variables.
import { createHmac, randomInt, randomUUID, timingSafeEqual } from 'node:crypto';

export const SITE = 'blue-valley', // written in job_id, so every lead shows which site it came from
  LIFE = 600, RESEND = 30, TRIES = 5; // seconds, seconds, wrong codes
const BUDGETS = ['₹50 Lakh – ₹75 Lakh', '₹75 Lakh – ₹1 Cr', '₹1 Cr – ₹1.5 Cr', '₹1.5 Cr – ₹2 Cr', 'Above ₹2 Cr']; // same list as popup.js and serve.py
const PER_PERSON = 4, PER_ADDRESS = 20; // codes an hour, for one number or email, and for one internet connection
export const env = (...names) => { for (const n of names) { const v = process.env[n]?.trim(); if (v) return v; } return ''; };
const secret = () => env('OTP_SECRET') || env('SUPABASE_SERVICE_ROLE_KEY');
const sign = text => createHmac('sha256', secret()).update(text).digest('hex');

export class Problem extends Error { constructor(status, text, more = {}) { super(text); this.status = status; this.more = more; } }
export const reply = (status, body) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

/** Reads the request, runs the job and turns every failure into a safe message. */
export const handle = job => async request => {
  try {
    const origin = request.headers.get('origin');
    if (origin && new URL(origin).host !== (request.headers.get('x-forwarded-host') || request.headers.get('host'))) throw new Problem(403, 'Please use the form on the website.');
    if (!(request.headers.get('content-type') || '').includes('application/json')) throw new Problem(415, 'That request could not be read.');
    const raw = await request.text(); let d;
    if (raw.length > 4000) throw new Problem(413, 'That request could not be read.');
    try { d = JSON.parse(raw); } catch { /* handled below */ }
    if (!d || typeof d !== 'object' || Array.isArray(d)) throw new Problem(400, 'That request could not be read.');
    if (!env('SUPABASE_URL') || !env('SUPABASE_SERVICE_ROLE_KEY')) { console.error('[otp] SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY is not set'); throw new Problem(503, 'We cannot send a code right now.', { chat: true }); }
    return reply(200, { ok: true, ...await job(d, request) });
  } catch (e) {
    if (e instanceof Problem) return reply(e.status, { ok: false, error: e.message, ...e.more });
    console.error('[otp]', e?.message || e);
    const ref = /"code":\s*"(\w+)"/.exec(e?.message || '')?.[1]; // the database's error number, so a screenshot shows the cause
    return reply(500, { ok: false, error: `Something went wrong on our side. Please try again.${ref ? ` (Ref: ${ref})` : ''}` });
  }
};

/** Checks the visitor's details. India: SMS to the mobile. Any other country code: email. */
const named = d => { const name = String(d.name ?? '').replace(/\s+/g, ' ').trim(); if (name.length < 2 || name.length > 80 || !/\p{L}/u.test(name)) throw new Problem(400, 'Please enter your name.', { field: 'name' }); return name; };
export function person(d) {
  const name = named(d), dial = String(d.dial ?? '91').replace(/\D/g, ''), email = String(d.email ?? '').trim().toLowerCase();
  let phone = String(d.phone ?? '').replace(/\D/g, '');
  if (dial === '91') {
    if (phone.length > 10) phone = phone.replace(/^(0091|91|0)/, '');
    if (!/^[6-9]\d{9}$/.test(phone)) throw new Problem(400, 'Enter a 10-digit Indian mobile number.', { field: 'phone' });
  } else {
    if (!/^[1-9]\d{0,3}$/.test(dial)) throw new Problem(400, 'Please choose your country code.', { field: 'dial' });
    if (/^\s*(\+|00)/.test(String(d.phone))) phone = phone.replace(/^00/, '').replace(new RegExp('^' + dial), '');
    phone = phone.replace(/^0+/, '');
    if (phone.length < 5 || (dial + phone).length > 15) throw new Problem(400, 'Enter a valid mobile number for the country you chose.', { field: 'phone' });
  }
  if (email.length > 150 || !/^[^\s@<>"',;:]+@[^\s@<>"',;:]+\.[^\s@<>"',;:.]{2,}$/.test(email)) throw new Problem(400, 'Enter a valid email address.', { field: 'email' });
  if (!BUDGETS.includes(d.budget)) throw new Problem(400, 'Please choose your budget.', { field: 'budget' });
  if (d.consent !== true) throw new Problem(400, 'Please tick the box so we may contact you.', { field: 'consent' });
  return { site: SITE, name, budget: d.budget, dial, phone, email, via: dial === '91' ? 'sms' : 'email' };
}

/** The form on the pages: one box for the number, no code. Indian numbers, or + and any country code. */
const SIZES = ['Not sure yet', ...[600, 800, 1000, 1200, 1400, 1600, 1800].map(n => n.toLocaleString('en-IN') + ' sq. yd.')], TOPICS = ['Refundable EOI', 'Site visit', 'Cost sheet']; // same lists as the form in index.html
export function enquirer(d) {
  const name = named(d), typed = String(d.phone ?? '').trim(), abroad = /^(\+|00)/.test(typed); let phone = typed.replace(/\D/g, ''), dial = '91';
  if (abroad) phone = phone.replace(/^00/, '');
  if (abroad && !phone.startsWith('91')) { dial = ''; if (!/^[1-9]\d{7,14}$/.test(phone)) throw new Problem(400, 'Enter your mobile number with + and the country code.', { field: 'phone' }); } // the country code stays part of the number
  else { if (phone.length > 10) phone = phone.replace(/^(91|0)/, ''); if (!/^[6-9]\d{9}$/.test(phone)) throw new Problem(400, 'Enter a 10-digit Indian mobile number, or + and your country code.', { field: 'phone' }); }
  if (!SIZES.includes(d.plot_size)) throw new Problem(400, 'Please choose a plot size from the list.', { field: 'plot_size' });
  if (!TOPICS.includes(d.interest)) throw new Problem(400, 'Please choose what you are interested in.', { field: 'interest' });
  const date = d.interest === 'Site visit' ? String(d.visit_date || '') : '';
  if (date && (!/^20\d\d-\d\d-\d\d$/.test(date) || Number.isNaN(Date.parse(date)))) throw new Problem(400, 'Please choose the visit date again.', { field: 'visit_date' });
  if (d.consent !== true) throw new Problem(400, 'Please tick the box so we may contact you.', { field: 'consent' });
  const page = /^\/[a-z0-9/-]{0,80}$/.test(d.page) ? d.page : '/';
  return { site: SITE, name, dial, phone, via: 'form', notes: [['Interested in', d.interest], ['Plot size', d.plot_size], ...(d.interest === 'Site visit' ? [['Visit date', date || 'Flexible']] : []), ['Page', page]] };
}

// ---------- the Supabase project shared by all the micro-sites ----------
export async function db(path, method = 'GET', body) {
  const key = env('SUPABASE_SERVICE_ROLE_KEY'), base = env('SUPABASE_URL').replace(/\/(rest\/v1)?\/?$/, '');
  const r = await fetch(`${base}/rest/v1/${path}`, { method, body: body && JSON.stringify(body), signal: AbortSignal.timeout(8000),
    headers: { apikey: key, 'Content-Type': 'application/json', Prefer: 'return=representation', ...(key.startsWith('eyJ') ? { Authorization: 'Bearer ' + key } : {}) } }); // new sb_secret_ keys go in apikey only
  const text = await r.text();
  if (!r.ok) throw new Error(`supabase ${r.status}: ${text.slice(0, 300)}`);
  return text ? JSON.parse(text) : [];
}
const address = request => sign('ip:' + (request.headers.get('x-real-ip') || request.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'unknown'));
const digest = (id, code) => sign(`otp:${id}:${code}`);
const same = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && timingSafeEqual(x, y); };

export async function newCode(who, request) {
  const most = +env('OTP_DAILY_LIMIT') || 300, now = Date.now(), ip = address(request), to = '+' + who.dial + who.phone;
  const rows = await db(`otp_challenges?select=phone,ip_hash,created_at,email:lead_data->>email&lead_data->>site=eq.${SITE}&created_at=gte.${new Date(now - 864e5).toISOString()}&order=created_at.desc&limit=${most}`);
  const age = r => now - Date.parse(r.created_at), mine = rows.filter(r => r.phone === to || (who.email && r.email === who.email)), hour = l => l.filter(r => age(r) < 36e5).length;
  const wait = mine.length ? Math.ceil(RESEND - age(mine[0]) / 1000) : 0;
  if (wait > 0) throw new Problem(429, `Please wait ${wait} seconds before asking for another code.`, { wait });
  if (rows.length >= most || hour(mine) >= PER_PERSON || hour(rows.filter(r => r.ip_hash === ip)) >= PER_ADDRESS) throw new Problem(429, 'Too many codes were requested.', { chat: true });
  const id = randomUUID(), code = String(randomInt(0, 1e6)).padStart(6, '0');
  if (mine.length && who.via === 'sms') await db(`otp_challenges?phone=eq.${encodeURIComponent(to)}&lead_data->>site=eq.${SITE}&used_at=is.null`, 'PATCH', { used_at: new Date(now).toISOString() }); // an older SMS code stops working. Older email codes stay valid: emails can arrive late or out of order
  await db('otp_challenges', 'POST', { id, phone: to, otp_digest: digest(id, code), lead_data: who, ip_hash: ip, expires_at: new Date(now + LIFE * 1000).toISOString() });
  return { id, code };
}
/** Keeps robots from filling the leads table: counts the page form in the same table as the codes, under its own name. */
export async function countForm(who, request) {
  const site = SITE + '-form', now = Date.now(), ip = address(request), to = '+' + who.dial + who.phone, most = 200;
  const rows = await db(`otp_challenges?select=phone,ip_hash,created_at&lead_data->>site=eq.${site}&created_at=gte.${new Date(now - 864e5).toISOString()}&order=created_at.desc&limit=${most}`);
  const hour = rows.filter(r => now - Date.parse(r.created_at) < 36e5);
  if (rows.length >= most || hour.filter(r => r.phone === to).length >= PER_PERSON || hour.filter(r => r.ip_hash === ip).length >= PER_ADDRESS) throw new Problem(429, 'Too many enquiries were sent.', { chat: true });
  await db('otp_challenges', 'POST', { id: randomUUID(), phone: to, otp_digest: 'form', lead_data: { site }, ip_hash: ip, used_at: new Date(now).toISOString(), expires_at: new Date(now + 1000 * LIFE).toISOString() });
}
/** Marks a code that never reached the visitor as finished. The row stays, so failed tries still count towards the limits. */
export const dropCode = id => db(`otp_challenges?id=eq.${id}`, 'PATCH', { used_at: new Date().toISOString() }).catch(() => {});

export async function checkCode(id, code) {
  const old = () => new Problem(410, 'This code has expired. Please ask for a new one.', { again: true });
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw old();
  if (!/^\d{6}$/.test(code)) throw new Problem(400, 'Enter all 6 digits.');
  const [row] = await db(`otp_challenges?id=eq.${id}&lead_data->>site=eq.${SITE}&select=*`);
  if (!row || row.used_at || Date.parse(row.expires_at) < Date.now()) throw old();
  if (row.attempts >= TRIES) throw new Problem(410, 'Too many wrong codes. Please ask for a new one.', { again: true });
  // Count the try before comparing, and only if nobody else just did: guesses sent all at once cannot get around the limit
  const counted = await db(`otp_challenges?id=eq.${id}&attempts=eq.${row.attempts}&used_at=is.null`, 'PATCH', { attempts: row.attempts + 1 });
  if (!counted.length) throw new Problem(409, 'Please try that code once more.');
  let right;
  if (row.otp_digest.startsWith('2factor:')) {
    try { const b = await twoFactor(`VERIFY/${encodeURIComponent(row.otp_digest.slice(8))}/${code}`); right = b.Status === 'Success' && /^OTP Matched$/i.test(String(b.Details).trim()); } // an expired code also answers "Success"
    catch (e) { console.error('[otp]', e.message); throw new Problem(502, 'We could not check the code. Please press Verify again.'); }
  } else {
    right = same(row.otp_digest, digest(id, code));
    if (!right) { // perhaps the code from an earlier email to this same address
      const since = new Date(Date.now() - LIFE * 1000).toISOString(), older = await db(`otp_challenges?phone=eq.${encodeURIComponent(row.phone)}&lead_data->>site=eq.${SITE}&used_at=is.null&created_at=gte.${since}&select=id,otp_digest,lead_data`);
      right = older.some(o => o.lead_data.email === row.lead_data.email && same(o.otp_digest, digest(o.id, code)));
    }
  }
  if (!right) {
    const left = TRIES - row.attempts - 1;
    throw left ? new Problem(400, `That code is not right. ${left} ${left === 1 ? 'try' : 'tries'} left.`) : new Problem(410, 'Too many wrong codes. Please ask for a new one.', { again: true });
  }
  if (!(await db(`otp_challenges?id=eq.${id}&used_at=is.null`, 'PATCH', { used_at: new Date().toISOString(), otp_digest: digest(id, code) })).length) throw old(); // from here the code can be checked without 2Factor, see reopen
  if (row.lead_data.via === 'email') await db(`otp_challenges?phone=eq.${encodeURIComponent(row.phone)}&lead_data->>site=eq.${SITE}&used_at=is.null`, 'PATCH', { used_at: new Date().toISOString() }).catch(() => {}); // the earlier emails are finished too
  return row.lead_data;
}
export const reopen = id => db(`otp_challenges?id=eq.${id}`, 'PATCH', { used_at: null }); // the enquiry was not saved: let the visitor press Verify again
export const forget = id => db(`otp_challenges?id=eq.${id}`, 'PATCH', { lead_data: { site: SITE } }).catch(() => {}); // the details now live in microsite_leads only

const full = w => w.dial ? `+${w.dial} ${w.phone}` : `+${w.phone}`;
const proof = w => w.via === 'form' ? 'Form on the website. Mobile number NOT checked by code' : w.via === 'sms' ? 'Mobile checked by SMS code' : 'Email checked by code. Mobile number not checked';
export async function saveLead(w) { // the table all the micro-sites share; crm_synced and the other columns are left to the CRM sync
  const [first, ...rest] = w.name.split(' ');
  const row = { job_id: SITE, name: w.name, first_name: first, last_name: rest.join(' ') || null, phone: w.dial === '91' ? w.phone : `+${w.dial}${w.phone}`, email: w.email || null,
    requirement: 'Residential Plot', budget: w.budget || null, message: [proof(w), ...(w.notes || []).map(n => n.join(': ')), ...(w.dial === '91' ? [] : ['Full number: ' + full(w)])].join('\n'),
    source: w.via === 'form' ? 'contact_form' : 'lead_gate', verified_at: new Date().toISOString() }; // the table insists on a time; for the page form it is the time of the enquiry
  try { await db('microsite_leads', 'POST', row); } catch (e) {
    if (w.dial === '91' || !/"(23514|22001|22P02)"/.test(e.message)) throw e; // the table may accept only plain 10-digit numbers: the full number is in message
    console.error('[lead] phone format refused, saved without the country code:', e.message);
    await db('microsite_leads', 'POST', { ...row, phone: (w.dial + w.phone).slice(-10) });
  }
}

// ---------- sending ----------
async function twoFactor(path) {
  const key = env('TWOFACTOR_API_KEY', 'TWO_FACTOR_API_KEY');
  if (!key) throw new Error('TWOFACTOR_API_KEY is not set');
  let r; try { r = await fetch(`https://2factor.in/API/V1/${encodeURIComponent(key)}/SMS/${path}`, { signal: AbortSignal.timeout(10000) }); } catch { throw new Error('2Factor could not be reached'); }
  const b = await r.json().catch(() => null);
  if (!b?.Status) throw new Error(`2Factor ${r.status}: no readable answer`);
  return b;
}
/** 2Factor makes the code, sends it and later checks it. Only its session number is kept here. TWOFACTOR_TEMPLATE is optional. */
export async function sendSms(w, code, id) {
  const template = env('TWOFACTOR_TEMPLATE'), b = await twoFactor(`${w.phone}/AUTOGEN${template ? '/' + encodeURIComponent(template) : ''}`);
  if (b.Status !== 'Success' || !b.Details) throw new Error('2Factor: ' + String(b.Details || b.Status).slice(0, 200));
  await db(`otp_challenges?id=eq.${id}`, 'PATCH', { otp_digest: '2factor:' + b.Details });
}
async function brevo(to, subject, html, text) {
  const key = env('BREVO_API_KEY', 'BREVO_API'), from = env('BREVO_SENDER_EMAIL');
  if (!key || !from) throw new Error('BREVO_API_KEY or BREVO_SENDER_EMAIL is not set');
  const r = await fetch('https://api.brevo.com/v3/smtp/email', { method: 'POST', signal: AbortSignal.timeout(8000), headers: { 'api-key': key, 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ sender: { email: from, name: 'Blue Valley Sanand' }, to, subject, htmlContent: html, textContent: text }) });
  if (!r.ok) throw new Error(`Brevo ${r.status}: ${(await r.text()).slice(0, 200)}`);
}
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export const page = (hidden, body) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"></head><body style="margin:0;background:#DED5C5">
<div style="display:none;max-height:0;overflow:hidden">${hidden}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#DED5C5"><tr><td align="center" style="padding:32px 12px">
<table role="presentation" width="560" cellpadding="0" cellspacing="0" style="width:100%;max-width:560px;background:#F7F4ED">
<tr><td style="background:#10232D;padding:30px 36px;color:#F7F4ED"><div style="font:28px/1.1 Didot,'Bodoni MT',Georgia,serif">Blue Valley</div><div style="font:12px/1 Arial,sans-serif;letter-spacing:3px;color:#B49A70;margin-top:10px">SANAND, NEAR AHMEDABAD</div></td></tr>
<tr><td style="padding:38px 36px;font:16px/1.6 Arial,sans-serif;color:#252522">${body}</td></tr>
<tr><td style="padding:18px 36px 28px;font:12px/1.6 Arial,sans-serif;color:#66625A;border-top:1px solid #DED5C5">Sent because this address was entered on the Blue Valley enquiry form. The website is run by an authorised channel partner of Goyal &amp; Co. It is not the developer’s official website.</td></tr>
</table></td></tr></table></body></html>`;
export const sendEmail = (w, code) => brevo([{ email: w.email }], `${code} is your Blue Valley code`,
  page('Your code works for 10 minutes.', `<p style="margin:0 0 10px;font:28px/1.25 Didot,'Bodoni MT',Georgia,serif;color:#10232D">Confirm your email</p>
<p style="margin:0 0 24px">Enter this code on the Blue Valley website to complete your enquiry.</p>
<p style="margin:0 0 24px;padding:20px 0;border-top:1px solid #B49A70;border-bottom:1px solid #B49A70;text-align:center;font:bold 38px/1.1 'Courier New',monospace;letter-spacing:10px;color:#10232D">${code}</p>
<p style="margin:0">It works for 10 minutes. Our team will never ask you for this code. If you did not request it, ignore this email.</p>`),
  `Your Blue Valley code is ${code}\n\nEnter it on the website within 10 minutes. Our team will never ask you for this code. If you did not request it, ignore this email.`); // the visitor's name is left out: strangers could use it to send their own text to someone
/** Tells the team about a saved lead, if LEAD_NOTIFY_EMAIL (or ADMIN_EMAIL) is set. */
export async function tellTeam(w) {
  const to = env('LEAD_NOTIFY_EMAIL', 'ADMIN_EMAIL').split(',').map(e => ({ email: e.trim() })).filter(e => e.email); if (!to.length) return;
  const rows = [['Name', w.name], ['Mobile', full(w)], ...(w.notes || [['Email', w.email || 'Not given'], ['Budget', w.budget]]), ['Check', proof(w)]];
  await brevo(to, `New Blue Valley lead: ${w.name}`, page(w.via === 'form' ? 'A new enquiry from the page form.' : 'A new verified enquiry.', `<p style="margin:0 0 18px;font:26px/1.25 Georgia,serif;color:#10232D">New enquiry</p><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${rows.map(([k, v]) => `<tr><td style="padding:10px 12px 10px 0;border-top:1px solid #DED5C5;color:#66625A">${k}</td><td style="padding:10px 0;border-top:1px solid #DED5C5"><b>${esc(v)}</b></td></tr>`).join('')}</table>`), rows.map(r => r.join(': ')).join('\n'));
}

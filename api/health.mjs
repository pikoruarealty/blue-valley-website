// Setup check: open /api/health after adding the keys in Vercel. Says what is ready or missing; never shows a key or a visitor's details.
import { SITE, db, env, reply } from './_lib.mjs';

const why = e => /401|403|Invalid API key|JWT/i.test(e.message) ? 'wrong key: use the service_role or secret key of the same Supabase project' : /PGRST205|42P01|supabase 404/.test(e.message) ? 'table not found: is this the microsite_backend project?' : /42703/.test(e.message) ? 'a column is missing' : 'could not be reached: check SUPABASE_URL';
export async function GET() {
  const set = (...n) => env(...n) ? 'ok' : 'missing', out = { sms_key: set('TWOFACTOR_API_KEY', 'TWO_FACTOR_API_KEY'), email_key: set('BREVO_API_KEY', 'BREVO_API'), email_sender: set('BREVO_SENDER_EMAIL'), supabase_url: set('SUPABASE_URL'), supabase_key: set('SUPABASE_SERVICE_ROLE_KEY') };
  if (out.supabase_url === 'ok' && out.supabase_key === 'ok') {
    const look = (table, columns) => db(`${table}?select=${columns}&limit=0`).then(() => 'ok', why);
    [out.leads_table, out.otp_table] = await Promise.all([look('microsite_leads', 'job_id,name,first_name,last_name,phone,email,requirement,budget,message,source,verified_at'), look('otp_challenges', 'id,phone,otp_digest,lead_data,ip_hash,attempts,used_at,expires_at,created_at')]);
    try {
      const t = (await db('')).definitions?.microsite_leads, link = /<fk table='(\w+)' column='(\w+)'/.exec(t?.properties?.job_id?.description || '');
      out.job_row = !link ? 'not needed' : (await db(`${link[1]}?${link[2]}=eq.${SITE}&select=${link[2]}&limit=1`)).length ? 'ok' : `missing: add a row with ${link[2]} = ${SITE} in ${link[1]}`;
    } catch { out.job_row = 'could not be checked'; }
  }
  out.ready = Object.values(out).every(v => v === 'ok' || v === 'not needed');
  return reply(200, out);
}

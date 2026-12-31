import { checkCode, forget, handle, reopen, saveLead, tellTeam } from '../_lib.mjs';

export const POST = handle(async d => {
  const id = String(d.id ?? ''), who = await checkCode(id, String(d.code ?? ''));
  try { await saveLead(who); } catch (e) { await reopen(id).catch(() => {}); throw e; }
  await Promise.allSettled([forget(id), tellTeam(who).catch(e => console.error('[lead email]', e.message))]); // the lead is already saved, so a failed email never fails the visitor
  return {};
});

import { countForm, enquirer, handle, saveLead, tellTeam } from './_lib.mjs';

// The enquiry form on the pages. No code is sent, so the lead says that the number was not checked.
export const POST = handle(async (d, request) => {
  const who = enquirer(d);
  await countForm(who, request);
  await saveLead(who);
  await tellTeam(who).catch(e => console.error('[lead email]', e.message)); // already saved, so a failed email never fails the visitor
  return {};
});

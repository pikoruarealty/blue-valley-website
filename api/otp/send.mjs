import { LIFE, Problem, RESEND, dropCode, handle, newCode, person, sendEmail, sendSms } from '../_lib.mjs';

export const POST = handle(async (d, request) => {
  const who = person(d), { id, code } = await newCode(who, request);
  try { await (who.via === 'sms' ? sendSms : sendEmail)(who, code, id); } catch (e) {
    console.error('[otp]', e.message); await dropCode(id);
    throw new Problem(502, 'We cannot send a code right now.', { chat: true });
  }
  return { id, via: who.via, wait: RESEND, life: LIFE };
});

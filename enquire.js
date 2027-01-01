// Contact links, WhatsApp and call buttons, and the enquiry form. Used by the home page and by every page made from pages/.
{
const S = window.SITE || {}, $ = id => document.getElementById(id);

$('who').textContent = [S.operatorName && 'Website operated by ' + S.operatorName + '.', S.relationship, S.agentRera && 'RERA agent no. ' + S.agentRera + '.', S.projectRera && 'Project RERA no. ' + S.projectRera + '.'].filter(Boolean).join(' ');
if ($('reraText')) $('reraText').textContent = S.projectRera
  ? 'The project registration number is ' + S.projectRera + '. Look it up on the Gujarat RERA portal before you book.'
  : 'We do not have a RERA registration number to show for this project. Do not pay a booking amount until you have the number and have checked it on the Gujarat RERA portal.';
const link = (href, text) => { const a = document.createElement('a'); a.href = href; a.textContent = text; $('contact').append(a); };
if (S.phone) link('tel:' + S.phone.replace(/[^+\d]/g, ''), S.phone);
if (S.whatsapp) link('https://wa.me/' + S.whatsapp, 'Chat on WhatsApp');
if (S.email) link('mailto:' + S.email, S.email);

// WhatsApp and call buttons. Without a number in config.js they lead to the form, or are hidden
const chat = text => 'https://wa.me/' + S.whatsapp + '?text=' + encodeURIComponent(text);
document.querySelectorAll('[data-wa]').forEach(a => { if (S.whatsapp) { a.href = chat(a.dataset.wa); a.target = '_blank'; a.rel = 'noopener'; } else if (a.matches('.ico,.chat')) a.remove(); });
document.querySelectorAll('[data-tel]').forEach(a => { if (S.phone) a.href = 'tel:' + S.phone.replace(/[^+\d]/g, ''); else a.remove(); });

// On phones the picture stands above the form, so enquiry buttons lead to the form itself
const small = matchMedia('(max-width: 860px)'), links = [...document.querySelectorAll('a[href="#enquire"]')], aim = () => links.forEach(a => { a.setAttribute('href', small.matches ? '#form' : '#enquire'); });
aim(); small.addEventListener('change', aim);

const dates = () => { $('datebox').hidden = $('topic').value !== WANT.visit; };
const WANT = { eoi: 'Refundable EOI', visit: 'Site visit', cost: 'Cost sheet' };
document.querySelectorAll('[data-want]').forEach(a => a.addEventListener('click', () => { $('topic').value = WANT[a.dataset.want]; dates(); }));
$('topic').onchange = dates; dates();
$('date').onclick = () => { try { $('date').showPicker(); } catch { /* the browser opens its own */ } };

// Enquiry form: saved by api/enquiry.mjs, or sent to formEndpoint if that is set. If saving fails, the visitor can send the same details on WhatsApp
const now = new Date(), pad = n => String(n).padStart(2, '0');
$('date').min = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
$('form').onsubmit = async e => {
  e.preventDefault();
  if ($('topic').value !== WANT.visit) $('date').value = '';
  const form = e.target, data = new FormData(form), msg = $('msg'); let r = {};
  $('send').disabled = true; msg.textContent = 'Sending…';
  try {
    if (location.protocol === 'file:') throw 0;
    const to = S.formEndpoint ? [S.formEndpoint, { method: 'POST', body: data, headers: { Accept: 'application/json' } }]
      : ['/api/enquiry', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...Object.fromEntries(data), consent: true, page: location.pathname }) }];
    const answer = await fetch(to[0], { ...to[1], signal: AbortSignal.timeout?.(20000) });
    r = S.formEndpoint ? { ok: answer.ok } : await answer.json();
  } catch { /* handled below */ }
  $('send').disabled = false;
  if (r.ok) {
    msg.textContent = 'Thank you. Your enquiry has been saved, and we will call you.'; form.reset(); dates(); window.bvEnquired?.(); window.bvTrack?.('generate_lead', { lead_source: 'page' });
  } else if (r.field) { // a mistake in one box
    msg.textContent = r.error; form.elements[r.field]?.focus();
  } else {
    msg.textContent = (r.chat ? r.error : 'Your enquiry could not be saved.') + (S.whatsapp ? ' Please send it on WhatsApp instead: ' : S.phone ? ' Please call ' + S.phone + '.' : ' Please try again.');
    if (!S.whatsapp) return;
    const a = document.createElement('a'), v = n => data.get(n);
    a.href = chat(`Blue Valley enquiry\nName: ${v('name')}\nMobile: ${v('phone')}\nPlot size: ${v('plot_size')}\nInterested in: ${v('interest')}${v('interest') === WANT.visit ? '\nVisit date: ' + (v('visit_date') || 'Flexible') : ''}`);
    a.target = '_blank'; a.rel = 'noopener'; a.textContent = 'Open WhatsApp'; a.onclick = () => { window.bvTrack?.('form_whatsapp'); window.bvEnquired?.(); }; msg.append(a);
  }
};
}

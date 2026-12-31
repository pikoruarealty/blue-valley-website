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

const dates = () => { $('datebox').hidden = $('topic').value !== WANT.visit; };
const WANT = { eoi: 'Refundable EOI', visit: 'Site visit', cost: 'Cost sheet' };
document.querySelectorAll('[data-want]').forEach(a => a.addEventListener('click', () => { $('topic').value = WANT[a.dataset.want]; dates(); }));
$('topic').onchange = dates; dates();
$('date').onclick = () => { try { $('date').showPicker(); } catch { /* the browser opens its own */ } };

// Enquiry form: posts to formEndpoint if set, otherwise opens WhatsApp with the details filled in
const now = new Date(), pad = n => String(n).padStart(2, '0');
$('date').min = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
$('form').onsubmit = async e => {
  e.preventDefault();
  if ($('topic').value !== WANT.visit) $('date').value = '';
  const data = new FormData(e.target), msg = $('msg');
  if (S.formEndpoint) {
    $('send').disabled = true; msg.textContent = 'Sending…';
    try {
      const r = await fetch(S.formEndpoint, { method: 'POST', body: data, headers: { Accept: 'application/json' } });
      if (!r.ok) throw 0;
      msg.textContent = 'Thank you. Your enquiry has been sent.'; e.target.reset(); window.bvEnquired?.(); window.bvTrack?.('generate_lead', { lead_source: 'page' });
    } catch { msg.textContent = 'Your enquiry was not sent. Please try again' + (S.phone ? ' or call ' + S.phone : '') + '.'; }
    $('send').disabled = false;
  } else if (S.whatsapp) {
    const t = `Blue Valley enquiry\nName: ${data.get('name')}\nMobile: ${data.get('phone')}\nPlot size: ${data.get('plot_size')}\nInterested in: ${data.get('interest')}${data.get('interest') === WANT.visit ? '\nVisit date: ' + (data.get('visit_date') || 'Flexible') : ''}`;
    window.bvTrack?.('form_whatsapp'); window.open('https://wa.me/' + S.whatsapp + '?text=' + encodeURIComponent(t), '_blank', 'noopener');
    msg.textContent = 'WhatsApp should have opened with your details. Press send there to finish.'; window.bvEnquired?.();
  } else { // serve.py saves it in private/leads.csv
    $('send').disabled = true; msg.textContent = 'Sending…'; let r = {};
    try { r = await (await fetch('/api/enquiry', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...Object.fromEntries(data), consent: true }) })).json(); } catch { /* handled below */ }
    msg.textContent = r.ok ? 'Thank you. Your enquiry has been saved.' : r.error || 'Your enquiry was not sent, because the server could not be reached. Please try again' + (S.phone ? ' or call ' + S.phone : '') + '.';
    if (r.ok) { e.target.reset(); window.bvEnquired?.(); window.bvTrack?.('generate_lead', { lead_source: 'page' }); } $('send').disabled = false;
  }
};
}

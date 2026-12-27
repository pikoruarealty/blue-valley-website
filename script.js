{
const S = window.SITE || {}, $ = id => document.getElementById(id), fmt = n => Math.round(n).toLocaleString('en-IN');

// Business details from config.js
const missing = [['operatorName','business name'],['projectRera','project RERA number']].filter(([k]) => !S[k]).map(m => m[1]);
if (!S.whatsapp && !S.phone && !S.email) missing.push('phone, WhatsApp or email');
if (missing.length) { $('draft').hidden = false; $('draft').textContent = 'Draft, not ready to publish. Add to config.js: ' + missing.join(', ') + '.'; }
$('who').textContent = [S.operatorName && 'Website operated by ' + S.operatorName + '.', S.relationship, S.agentRera && 'RERA agent no. ' + S.agentRera + '.', S.projectRera && 'Project RERA no. ' + S.projectRera + '.'].filter(Boolean).join(' ');
$('reraText').textContent = S.projectRera
  ? 'The project registration number is ' + S.projectRera + '. Look it up on the Gujarat RERA portal before you book.'
  : 'We do not have a RERA registration number to show for this project. Do not pay a booking amount until you have the number and have checked it on the Gujarat RERA portal.';
const link = (href, text) => { const a = document.createElement('a'); a.href = href; a.textContent = text; $('contact').append(a); };
if (S.phone) link('tel:' + S.phone.replace(/[^+\d]/g, ''), S.phone);
if (S.whatsapp) link('https://wa.me/' + S.whatsapp, 'Chat on WhatsApp');
if (S.email) link('mailto:' + S.email, S.email);

// Mobile menu
const menu = open => { $('nav').classList.toggle('open', open); $('menu').setAttribute('aria-expanded', open); };
$('menu').onclick = () => menu(!$('nav').classList.contains('open'));
$('nav').onclick = () => menu(false);
addEventListener('keydown', e => { if (e.key === 'Escape' && $('nav').classList.contains('open')) { menu(false); $('menu').focus(); } });
addEventListener('click', e => { if (!e.target.closest('header')) menu(false); });

// Plot size, drawn to scale in metres (1 sq. yd. = 9 sq. ft. = 0.83612736 sq. m)
const sizes = [600, 1000, 1400, 1800];
$('presets').innerHTML = sizes.map(v => `<button type="button" data-v="${v}">${fmt(v)}</button>`).join('');
const draw = () => {
  const yd = +$('range').value, m2 = yd * 0.83612736, a = Math.sqrt(m2), x = (44 - a) / 2, y = 42 - a;
  $('yd').textContent = fmt(yd); $('ft').textContent = fmt(yd * 9); $('m2').textContent = fmt(m2);
  const row = document.querySelector(`[data-yd="${yd}"]`); document.querySelectorAll('[data-yd]').forEach(r => r.classList.toggle('on', r === row));
  $('eoi').textContent = row.cells[1].textContent; $('launch').textContent = row.cells[2].textContent; // prices live in the table in index.html
  $('range').setAttribute('aria-valuetext', fmt(yd) + ' square yards');
  document.querySelectorAll('#presets button').forEach(b => b.setAttribute('aria-pressed', +b.dataset.v === yd));
  const cx = 22 - 6.7, cy = 42 - a / 2 - 3.05, l = 'fill="none" stroke="#fff" stroke-width=".12"';
  $('edge').textContent = `If square, each side is about ${a.toFixed(1)} m. That is the area of about ${Math.floor(m2 / 81.74)} badminton courts. Actual plot shapes will differ.`;
  dispatchEvent(new Event('plotsize'));
  $('scale').innerHTML = `<rect x="${x}" y="${y}" width="${a}" height="${a}" fill="#7db25d" stroke="#2f6b45" stroke-width=".4"/>
  <rect x="${cx}" y="${cy}" width="13.4" height="6.1" fill="#b9462a"/><path ${l} d="M${cx} ${cy}h13.4v6.1h-13.4zM22 ${cy}v6.1M20.02 ${cy}v6.1M23.98 ${cy}v6.1"/>
  <text x="22" y="${cy-.9}" text-anchor="middle" font-size="1.6" font-weight="600" fill="#10301b">Badminton court</text>
  <text x="22" y="${y-1}" text-anchor="middle" font-size="1.7" font-weight="600" fill="#10301b">${fmt(yd)} sq. yd., shown as a square</text>`;
};
$('range').oninput = draw;
$('presets').onclick = e => { if (e.target.dataset.v) { $('range').value = e.target.dataset.v; draw(); } };
draw();

// Amenity pictures: tilt in 3D under the mouse, open larger on click
const shots = [...document.querySelectorAll('#am button')]; let at = 0;
const show = i => { at = (i + shots.length) % shots.length; const b = shots[at].dataset; $('boximg').src = b.src; $('boximg').alt = 'Rendering: ' + b.name; $('boxname').textContent = b.name; if (!$('box').open) $('box').showModal(); };
shots.forEach((b, i) => {
  b.onclick = () => show(i);
  b.onpointermove = e => { if (e.pointerType !== 'mouse') return; const r = b.getBoundingClientRect(); b.style.setProperty('--ry', ((e.clientX - r.left) / r.width - .5) * 9 + 'deg'); b.style.setProperty('--rx', (.5 - (e.clientY - r.top) / r.height) * 9 + 'deg'); };
  b.onpointerleave = () => { b.style.setProperty('--rx', '0deg'); b.style.setProperty('--ry', '0deg'); };
});
$('prev').onclick = () => show(at - 1); $('next').onclick = () => show(at + 1); $('close').onclick = () => $('box').close();
$('box').onclick = e => { if (e.target === $('box')) $('box').close(); };
$('box').onkeydown = e => { if (e.key === 'ArrowLeft') show(at - 1); if (e.key === 'ArrowRight') show(at + 1); };

// Phone action bar, hidden while the enquiry form is on screen
const seen = new IntersectionObserver(([e]) => $('bar').classList.toggle('off', e.isIntersecting)); seen.observe($('enquire'));

// Enquiry form: posts to formEndpoint if set, otherwise opens WhatsApp with the details filled in
const now = new Date(), pad = n => String(n).padStart(2, '0');
$('date').min = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
$('form').onsubmit = async e => {
  e.preventDefault();
  const data = new FormData(e.target), msg = $('msg');
  if (S.formEndpoint) {
    $('send').disabled = true; msg.textContent = 'Sending…';
    try {
      const r = await fetch(S.formEndpoint, { method: 'POST', body: data, headers: { Accept: 'application/json' } });
      if (!r.ok) throw 0;
      msg.textContent = 'Thank you. Your enquiry has been sent.'; e.target.reset(); window.bvEnquired?.();
    } catch { msg.textContent = 'Your enquiry was not sent. Please try again' + (S.phone ? ' or call ' + S.phone : '') + '.'; }
    $('send').disabled = false;
  } else if (S.whatsapp) {
    const t = `Blue Valley enquiry\nName: ${data.get('name')}\nMobile: ${data.get('phone')}\nPlot size: ${data.get('plot_size')}\nVisit date: ${data.get('visit_date') || 'Flexible'}`;
    window.open('https://wa.me/' + S.whatsapp + '?text=' + encodeURIComponent(t), '_blank', 'noopener');
    msg.textContent = 'WhatsApp should have opened with your details. Press send there to finish.'; window.bvEnquired?.();
  } else { // serve.py saves it in private/leads.csv
    $('send').disabled = true; msg.textContent = 'Sending…'; let r = {};
    try { r = await (await fetch('/api/enquiry', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...Object.fromEntries(data), consent: true }) })).json(); } catch { /* handled below */ }
    msg.textContent = r.ok ? 'Thank you. Your enquiry has been saved.' : r.error || 'Your enquiry was not sent, because the server could not be reached. Please try again' + (S.phone ? ' or call ' + S.phone : '') + '.';
    if (r.ok) { e.target.reset(); window.bvEnquired?.(); } $('send').disabled = false;
  }
};
}

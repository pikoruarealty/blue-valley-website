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
  $('range').style.setProperty('--at', (yd - 600) / 1200); $('range').setAttribute('aria-valuetext', fmt(yd) + ' square yards');
  document.querySelectorAll('#presets button').forEach(b => b.setAttribute('aria-pressed', +b.dataset.v === yd));
  const cx = 22 - 6.7, cy = 42 - a / 2 - 3.05, l = 'fill="none" stroke="#fff" stroke-width=".12"';
  $('edge').textContent = `If square, each side is about ${a.toFixed(1)} m. That is the area of about ${Math.floor(m2 / 81.74)} badminton courts. Actual plot shapes will differ.`;
  dispatchEvent(new Event('plotsize'));
  $('scale').innerHTML = `<rect x="${x}" y="${y}" width="${a}" height="${a}" fill="#8aa66d" stroke="#4a6b41" stroke-width=".4"/>
  <rect x="${cx}" y="${cy}" width="13.4" height="6.1" fill="#a4442d"/><path ${l} d="M${cx} ${cy}h13.4v6.1h-13.4zM22 ${cy}v6.1M20.02 ${cy}v6.1M23.98 ${cy}v6.1"/>
  <text x="22" y="${cy-.9}" text-anchor="middle" font-size="1.6" font-weight="600" fill="#10301b">Badminton court</text>
  <text x="22" y="${y-1}" text-anchor="middle" font-size="1.7" font-weight="600" fill="#10301b">${fmt(yd)} sq. yd., shown as a square</text>`;
};
$('range').oninput = draw;
$('presets').onclick = e => { if (e.target.dataset.v) { $('range').value = e.target.dataset.v; draw(); } };
draw();

// Amenity pictures: a row that turns in 3D as it passes. On large screens the page scroll moves it; on phones you swipe it.
const shots = [...document.querySelectorAll('#am button')]; let at = 0;
const show = i => { at = (i + shots.length) % shots.length; const b = shots[at].dataset; $('boximg').src = b.src; $('boximg').alt = 'Rendering: ' + b.name; $('boxname').textContent = b.name; if (!$('box').open) $('box').showModal(); };
shots.forEach((b, i) => { b.onclick = () => show(i); });
$('prev').onclick = () => show(at - 1); $('next').onclick = () => show(at + 1); $('close').onclick = () => $('box').close();
$('box').onclick = e => { if (e.target === $('box')) $('box').close(); };
$('box').onkeydown = e => { if (e.key === 'ArrowLeft') show(at - 1); if (e.key === 'ArrowRight') show(at + 1); };

// ---------- scrolling ----------
const calm = matchMedia('(prefers-reduced-motion: reduce)'), wide = matchMedia('(min-width: 861px) and (min-height: 560px)'), clamp = x => Math.min(1, Math.max(0, x)), root = document.documentElement;
const amen = $('amenities'), rail = $('rail'), row = $('am'), cards = [...row.children], beats = [...document.querySelectorAll('.beat')]; let far = 0, slid = 0, goal = 0, tick = 0, pinned = false, spots = [];
const plain = () => calm.matches || window.NO3D; // reduced motion, or no 3D on this device: a simple page without the long scroll scenes
const measure = () => {
  $('story').classList.toggle('pin', !plain()); $('location').classList.toggle('pin', !plain());
  pinned = wide.matches && !calm.matches; amen.classList.toggle('pin', pinned); row.style.transform = ''; far = Math.max(0, row.scrollWidth - rail.clientWidth); amen.style.height = pinned ? innerHeight + far + 'px' : '';
  spots = cards.map(c => c.offsetLeft + c.offsetWidth / 2); if (pinned) { rail.scrollLeft = 0; turn(slid); } place(); look();
};
const turn = x => { const mid = rail.clientWidth / 2; cards.forEach((c, i) => { const d = Math.max(-1.3, Math.min(1.3, (spots[i] - x - mid) / mid)); c.style.transform = calm.matches ? '' : `perspective(1300px) translateZ(${(-Math.abs(d) * 70).toFixed(1)}px) rotateY(${(-d * 24).toFixed(2)}deg)`; }); $('amgo').style.transform = `scaleX(${far ? clamp(x / far) : 1})`; };
const slide = () => { tick = 0; const d = goal - slid; slid = Math.abs(d) < .4 ? goal : slid + d * .12; row.style.transform = `translate3d(${-slid.toFixed(1)}px,0,0)`; turn(slid); if (slid !== goal) tick = requestAnimationFrame(slide); };
// Positions are measured once and kept, and the page is only touched when something changes, so scrolling stays light
const box = {}, place = () => { const y = scrollY, top = e => e.getBoundingClientRect().top + y; box.story = top($('story')); box.long = $('story').offsetHeight; box.view = $('storybox').clientHeight; box.amen = top(amen); box.enq = top($('enquire')); };
const state = {}, set = (k, v, fn) => { if (state[k] !== v) { state[k] = v; fn(v); } }, bead = document.querySelector('.gauge i');
const look = () => {
  const y = scrollY, end = box.story + box.long - y, flat = plain(), p = flat ? 0 : clamp((y - box.story) / Math.max(1, box.long - box.view));
  beats.forEach((b, i) => { const on = flat || p >= +b.dataset.from && p < +b.dataset.to, gone = !on && p >= +b.dataset.to; set('beat' + i, on ? 1 : gone ? 2 : 0, () => { b.classList.toggle('on', on); b.classList.toggle('gone', gone); b.inert = !on; }); });
  set('p', p.toFixed(3), v => { bead.style.transform = `scaleY(${v})`; }); set('sky', flat ? 1 : +clamp(1 - (p - .05) / .075).toFixed(3), v => { $('storybox').style.setProperty('--sky', v); $('storybox').style.setProperty('--rise', (1 + (1 - v) * .16 + p).toFixed(3)); }); set('cue', p > .02, v => $('cue').classList.toggle('off', v));
  set('over', end > 90, v => $('top').classList.toggle('over', v)); set('bar', end > innerHeight * .4 || box.enq - y < innerHeight, v => $('bar').classList.toggle('off', v));
  if (pinned) { goal = clamp((y - box.amen) / Math.max(1, far)) * far; if (goal !== slid && !tick) tick = requestAnimationFrame(slide); }
};
new ResizeObserver(() => { place(); look(); }).observe(document.body); // pictures or text changing the page height
rail.onscroll = () => { if (!pinned) turn(rail.scrollLeft); };
row.addEventListener('focusin', e => { if (!pinned || !e.target.matches(':focus-visible')) return; rail.scrollLeft = 0; const i = cards.indexOf(e.target.closest('li')); scrollTo({ top: scrollY + amen.getBoundingClientRect().top + Math.max(0, Math.min(far, spots[i] - rail.clientWidth / 2)), behavior: 'instant' }); }); // keyboard users see the card they are on
addEventListener('scroll', look, { passive: true }); let size = 0; new ResizeObserver(() => { const k = innerWidth * 1e4 + (wide.matches ? innerHeight : 0) + row.scrollWidth; if (k !== size) { size = k; measure(); } }).observe(rail); addEventListener('resize', () => { if (wide.matches) measure(); }); calm.addEventListener('change', measure); addEventListener('no3d', measure); measure(); if (!pinned) turn(0);
{ const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { io.disconnect(); (async () => { for (const i of row.querySelectorAll('img')) { i.loading = 'eager'; await i.decode().catch(() => {}); await new Promise(r => setTimeout(r, 30)); } })(); } }, { rootMargin: '2600px' }); io.observe(amen); } // the row loads one picture at a time, well before it is reached
const WANT = { eoi: 'Refundable EOI', visit: 'Site visit', cost: 'Cost sheet' };
document.querySelectorAll('[data-want]').forEach(a => a.addEventListener('click', () => { $('topic').value = WANT[a.dataset.want]; }));
// Asking about a size carries that size into the form
$('ask').onclick = () => { $('want').value = fmt(+$('range').value) + ' sq. yd.'; };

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
    const t = `Blue Valley enquiry\nName: ${data.get('name')}\nMobile: ${data.get('phone')}\nPlot size: ${data.get('plot_size')}\nInterested in: ${data.get('interest')}\nVisit date: ${data.get('visit_date') || 'Flexible'}`;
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

// Surface pictures for the 3D plot are painted in the background while the page loads. Gives null where that is not possible; the 3D then paints them itself.
window.PAINT = new Promise(ok => { try { const w = new Worker('paint.js'); w.onmessage = e => { ok(e.data); w.terminate(); }; w.onerror = () => ok(null); } catch { ok(null); } });
// The opening's 3D needs these two pictures first
if (location.protocol !== 'file:') for (const f of ['assets/aerial.webp', 'tour/club-aerial.webp']) new Image().src = f;
{
const S = window.SITE || {}, $ = id => document.getElementById(id), fmt = n => Math.round(n).toLocaleString('en-IN');

// Business details from config.js
const missing = [['operatorName','business name'],['projectRera','project RERA number']].filter(([k]) => !S[k]).map(m => m[1]);
if (!S.whatsapp && !S.phone && !S.email) missing.push('phone, WhatsApp or email');
const mine = /^(|localhost|127\..*|10\..*|192\.168\..*|172\.(1[6-9]|2\d|3[01])\..*)$/.test(location.hostname); // the reminder is for you, not for visitors
if (missing.length && mine) { $('draft').hidden = false; $('draft').textContent = 'Draft, not ready to publish. Add to config.js: ' + missing.join(', ') + '.'; }
$('who').textContent = [S.operatorName && 'Website operated by ' + S.operatorName + '.', S.relationship, S.agentRera && 'RERA agent no. ' + S.agentRera + '.', S.projectRera && 'Project RERA no. ' + S.projectRera + '.'].filter(Boolean).join(' ');
$('reraText').textContent = S.projectRera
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

// Mobile menu
const menu = open => { $('nav').classList.toggle('open', open); $('menu').setAttribute('aria-expanded', open); look(); };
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
  dispatchEvent(new Event('plotsize'));
  $('scale').innerHTML = `<rect x="${x}" y="${y}" width="${a}" height="${a}" fill="#8aa66d" stroke="#4a6b41" stroke-width=".4"/>
  <rect x="${cx}" y="${cy}" width="13.4" height="6.1" fill="#a4442d"/><path ${l} d="M${cx} ${cy}h13.4v6.1h-13.4zM22 ${cy}v6.1M20.02 ${cy}v6.1M23.98 ${cy}v6.1"/>
  <text x="22" y="${cy-.9}" text-anchor="middle" font-size="1.6" font-weight="600" fill="#10301b">Badminton court</text>
  <text x="22" y="${y-1}" text-anchor="middle" font-size="1.7" font-weight="600" fill="#10301b">${fmt(yd)} sq. yd., shown as a square</text>`;
};
$('range').oninput = draw;
$('presets').onclick = e => { if (e.target.dataset.v) { $('range').value = e.target.dataset.v; draw(); } };
draw();

// Amenity pictures: a grid on large screens, a row to swipe on phones
const shots = [...document.querySelectorAll('#am button')]; let at = 0;
const show = i => { at = (i + shots.length) % shots.length; const b = shots[at].dataset; $('boximg').src = b.src; $('boximg').alt = 'Rendering: ' + b.name; $('boxname').textContent = b.name; if (!$('box').open) $('box').showModal(); };
shots.forEach((b, i) => { b.onclick = () => show(i); });
$('prev').onclick = () => show(at - 1); $('next').onclick = () => show(at + 1); $('close').onclick = () => $('box').close();
$('box').onclick = e => { if (e.target === $('box')) $('box').close(); };
$('box').onkeydown = e => { if (e.key === 'ArrowLeft') show(at - 1); if (e.key === 'ArrowRight') show(at + 1); };

// ---------- scrolling ----------
const calm = matchMedia('(prefers-reduced-motion: reduce)'), clamp = x => Math.min(1, Math.max(0, x));
const rail = $('rail'), row = $('am'), cards = [...row.children], beats = [...document.querySelectorAll('.beat')]; let spots = [];
const plain = () => calm.matches || window.NO3D; // reduced motion, or no 3D on this device: a simple page without the long scroll scenes
const turn = () => { // on phones the cards turn a little as they pass, and the counter follows
  const swipe = row.scrollWidth > rail.clientWidth + 4, mid = rail.clientWidth / 2, x = rail.scrollLeft; let near = 0;
  cards.forEach((c, i) => { const d = Math.max(-1.3, Math.min(1.3, (spots[i] - x - mid) / mid)); if (Math.abs(spots[i] - x - mid) < Math.abs(spots[near] - x - mid)) near = i; c.style.transform = !swipe || calm.matches ? '' : `perspective(1300px) translateZ(${(-Math.abs(d) * 70).toFixed(1)}px) rotateY(${(-d * 24).toFixed(2)}deg)`; });
  $('count').textContent = near + 1 + '/' + cards.length;
};
const measure = () => { $('story').classList.toggle('pin', !plain()); $('location').classList.toggle('pin', !plain()); $('amenities').classList.toggle('pin', !plain()); spots = cards.map(c => c.offsetLeft + c.offsetWidth / 2); turn(); place(); look(); };
// Positions are measured once and kept, and the page is only touched when something changes, so scrolling stays light
const box = {}, place = () => { const y = scrollY, top = e => e.getBoundingClientRect().top + y; box.top = top($('main')); box.story = top($('story')); box.long = $('story').offsetHeight; box.view = $('storybox').clientHeight; box.enq = top($('enquire')); };
const state = {}, set = (k, v, fn) => { if (state[k] !== v) { state[k] = v; fn(v); } }, bead = document.querySelector('.gauge i');
const look = () => {
  const y = scrollY, end = box.story + box.long - y, flat = plain(), p = flat ? 0 : clamp((y - box.story) / Math.max(1, box.long - box.view));
  beats.forEach((b, i) => { const on = flat || p >= +b.dataset.from && p < +b.dataset.to, gone = !on && p >= +b.dataset.to; set('beat' + i, on ? 1 : gone ? 2 : 0, () => { b.classList.toggle('on', on); b.classList.toggle('gone', gone); b.inert = !on; }); });
  set('p', p.toFixed(3), v => { bead.style.transform = `scaleY(${v})`; }); set('sky', flat ? 1 : +clamp(1 - (p - .075) / .075).toFixed(3), v => { $('storybox').style.setProperty('--sky', v); $('storybox').style.setProperty('--rise', (1 + (1 - v) * .16 + p).toFixed(3)); }); set('cue', p > .02, v => $('cue').classList.toggle('off', v));
  set('over', y < 8 && !$('nav').classList.contains('open'), v => $('top').classList.toggle('over', v)); // clear only at the very top, solid as soon as the page moves or the menu opens
  const form = box.enq - y < innerHeight; set('bar', end > innerHeight * .4 || form, v => $('bar').classList.toggle('off', v)); set('chat', y < innerHeight * .3 || form, v => $('chat')?.classList.toggle('off', v));
};
new ResizeObserver(() => { place(); look(); }).observe(document.body); // pictures or text changing the page height
rail.onscroll = turn; addEventListener('scroll', look, { passive: true }); new ResizeObserver(measure).observe(rail); calm.addEventListener('change', measure); addEventListener('no3d', measure); measure();
const dates = () => { $('datebox').hidden = $('topic').value !== WANT.visit; };
const WANT = { eoi: 'Refundable EOI', visit: 'Site visit', cost: 'Cost sheet' };
document.querySelectorAll('[data-want]').forEach(a => a.addEventListener('click', () => { $('topic').value = WANT[a.dataset.want]; dates(); }));
$('topic').onchange = dates; dates();
$('date').onclick = () => { try { $('date').showPicker(); } catch { /* the browser opens its own */ } };
// Headings arrive word by word, big numbers count up, and gallery cards lean towards the pointer
if (!calm.matches) {
  document.querySelectorAll('.run ~ * h2:not(#scene):not(.sr)').forEach(h => { let i = 0; const walk = n => { for (const c of [...n.childNodes]) { if (c.nodeType === 3) c.replaceWith(...c.textContent.split(/(\s+)/).filter(Boolean).map(w => { if (!w.trim()) return w; const o = document.createElement('span'), k = document.createElement('i'); o.className = 'w'; k.style.setProperty('--i', i++); k.textContent = w; o.append(k); return o; })); else if (!c.matches('[data-n]')) walk(c); } }; walk(h); h.classList.add('words'); });
  const count = e => { const full = e.textContent, m = full.match(/[\d,.]*\d/); if (!m) return; const n = +m[0].replace(/,/g, ''), d = (m[0].split('.')[1] || '').length, t0 = performance.now(); e.style.minWidth = e.offsetWidth + 'px'; const f = t => { const k = clamp((t - t0) / 1500), v = n * (1 - (1 - k) ** 4); e.textContent = k < 1 ? full.replace(m[0], v.toLocaleString('en-IN', { minimumFractionDigits: d, maximumFractionDigits: d })) : full; if (k < 1) requestAnimationFrame(f); }; requestAnimationFrame(f); };
  const io = new IntersectionObserver(es => es.forEach(e => { if (!e.isIntersecting) return; io.unobserve(e.target); if (e.target.matches('[data-n]')) count(e.target); else e.target.classList.add('seen'); }), { threshold: .35 }); document.querySelectorAll('.words,[data-n]').forEach(e => io.observe(e));
  if (matchMedia('(hover: hover)').matches) for (const c of cards) { const b = c.firstElementChild; c.onpointermove = e => { const q = c.getBoundingClientRect(); b.style.setProperty('--ry', ((e.clientX - q.left) / q.width - .5) * 12 + 'deg'); b.style.setProperty('--rx', (.5 - (e.clientY - q.top) / q.height) * 10 + 'deg'); }; c.onpointerleave = () => { b.style.removeProperty('--rx'); b.style.removeProperty('--ry'); }; }
}
// Asking about a size carries that size into the form
$('ask').onclick = () => { $('want').value = fmt(+$('range').value) + ' sq. yd.'; };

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
      msg.textContent = 'Thank you. Your enquiry has been sent.'; e.target.reset(); window.bvEnquired?.();
    } catch { msg.textContent = 'Your enquiry was not sent. Please try again' + (S.phone ? ' or call ' + S.phone : '') + '.'; }
    $('send').disabled = false;
  } else if (S.whatsapp) {
    const t = `Blue Valley enquiry\nName: ${data.get('name')}\nMobile: ${data.get('phone')}\nPlot size: ${data.get('plot_size')}\nInterested in: ${data.get('interest')}${data.get('interest') === WANT.visit ? '\nVisit date: ' + (data.get('visit_date') || 'Flexible') : ''}`;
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

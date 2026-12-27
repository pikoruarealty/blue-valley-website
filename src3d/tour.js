// Brochure renderings shown with real depth: near things move more than far things.
import * as T from 'three';
const FOCUS = .38, MARGIN = 1.1;
const SCENES = [
  { id: 'entry-aerial', name: 'Arrival', links: [{ to: 'club-aerial', text: 'Drive in', x: .68, y: .62, d: .42 }] },
  { id: 'club-aerial', name: 'Club and lawn', links: [{ to: 'pool', text: 'Swimming pool', x: .165, y: .6, d: .55 }, { to: 'club', text: 'The Valley Club', x: .265, y: .36, d: .62 }] },
  { id: 'club', name: 'The Valley Club' }, { id: 'pool', name: 'Swimming pool' }, { id: 'sunset', name: 'Lawn deck', amp: .03 },
  { id: 'monsoon', name: 'Monsoon Garden', amp: .022 }, { id: 'mirage', name: 'Mirage Garden', amp: .035 }, { id: 'plots-aerial', name: 'Plots and gardens' }
];
const frag = `
uniform sampler2D ta, da, tb, db; uniform vec3 ca, cb; uniform vec2 ia, am; uniform float sa, mixv; varying vec2 u;
vec3 look(sampler2D t, sampler2D d, vec3 c, float ar, float amp) {
  vec2 s = (sa > ar ? vec2(1., ar / sa) : vec2(sa / ar, 1.)) / (${MARGIN} * c.z);
  vec2 p = .5 + c.xy * (1. - s) * .25 + (u - .5) * s, mv = c.xy * amp; float dz = (c.z - 1.) * .6, last = 0., h = 1.; vec2 q = p, ql = p;
  for (int i = 0; i <= 40; i++) {
    h = 1. - float(i) / 40.; float k = h - ${FOCUS}; q = p + mv * k - (p - .5) * dz * k;
    float gap = h - texture2D(d, q).r;
    if (gap <= 0.) { q = mix(q, ql, clamp(-gap / max(last - gap, .0001), 0., 1.)); break; }
    last = gap; ql = q;
  }
  return texture2D(t, q).rgb;
}
void main() { vec3 a = look(ta, da, ca, ia.x, am.x); if (mixv > 0.) a = mix(a, look(tb, db, cb, ia.y, am.y), mixv); gl_FragColor = vec4(a, 1.); }`;
export function tour({ view, gl, wake, still }) {
  const $ = s => document.querySelector(s), box = $('#tour'), canvas = $('#hero3d'), got = {}, wait = {};
  window.TOUR = async (id, img, dep) => {
    const tex = async src => { const i = new Image(); i.src = src; await i.decode(); const t = new T.Texture(i); t.generateMipmaps = false; t.minFilter = T.LinearFilter; t.wrapS = t.wrapT = T.MirroredRepeatWrapping; t.needsUpdate = true; return t; };
    const [t, d] = await Promise.all([tex(img), tex(dep)]); got[id] = { t, d, ar: t.image.width / t.image.height }; wait[id]?.();
  };
  const load = id => got[id] ? Promise.resolve() : (wait[id + '_p'] ||= new Promise((ok, no) => { wait[id] = ok; const s = document.createElement('script'); s.src = `tour/${id}.js`; s.onerror = () => { delete wait[id + '_p']; no(new Error(id)); }; document.head.append(s); }));
  const U = { ta: { value: null }, da: { value: null }, tb: { value: null }, db: { value: null }, ca: { value: new T.Vector3(0, 0, 1) }, cb: { value: new T.Vector3(0, 0, 1) }, ia: { value: new T.Vector2(1, 1) }, am: { value: new T.Vector2() }, sa: { value: 1 }, mixv: { value: 0 } };
  const s = new T.Scene(), quad = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ uniforms: U, vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: frag, depthTest: false })); quad.frustumCulled = false; s.add(quad);
  const v = view(canvas, { s }, { x: 0, y: 0, z: 1 }, 1), cam = new T.Camera(); v.flat = v.wait = true; gl.compileAsync(s, cam).then(() => { v.wait = false; v.dirty = true; wake(); });
  let at = -1, next = -1, fade = 0, clock = 0, play = !still.matches, hand = null, ask = 0;
  const row = $('#views'), pins = document.createElement('div'); pins.className = 'pins'; box.append(pins);
  const mark = () => { document.querySelectorAll('[data-scene]').forEach(b => { const on = +b.dataset.scene === (next < 0 ? at : next); b.setAttribute('aria-pressed', on); if (on && row.scrollWidth > row.clientWidth) row.scrollTo({ left: b.offsetLeft - row.offsetLeft - 20, behavior: still.matches ? 'auto' : 'smooth' }); }); };
  const put = (n, side) => { const g = got[SCENES[n].id]; U['t' + side].value = g.t; U['d' + side].value = g.d; const c = side === 'a' ? 'x' : 'y'; U.ia.value[c] = g.ar; U.am.value[c] = SCENES[n].amp || .055; };
  const settle = () => {
    put(at, 'a'); clock = 0; $('#scene').textContent = SCENES[at].name; canvas.setAttribute('aria-label', `Rendering of ${SCENES[at].name}. Move the pointer, drag or use the arrow keys to look around.`);
    pins.replaceChildren(...(SCENES[at].links || []).map(l => { const b = document.createElement('button'); b.textContent = l.text; b.onclick = () => go(SCENES.findIndex(x => x.id === l.to)); b.link = l; return b; })); mark();
    load(SCENES[(at + 1) % SCENES.length].id).catch(() => {});
  };
  const go = async n => {
    if (n === at && next < 0) return; const mine = ask = ask + 1;
    try { await load(SCENES[n].id); } catch { return; } if (mine !== ask) return;
    if (at < 0 || still.matches) { at = n; next = -1; settle(); v.dirty = true; wake(); return; }
    if (next >= 0) { at = next; put(at, 'a'); U.ca.value.copy(U.cb.value); }
    next = n; fade = 0; put(n, 'b'); pins.replaceChildren(); mark(); wake();
  };
  v.enter = () => { if (at < 0 && ask === 0) go(0); };
  // The camera glides on its own until someone looks around
  const auto = t => { const k = Math.min(1, t / 8), dir = at % 2 ? -1 : 1; return [dir * (-.9 + 1.8 * k), .5 - .8 * k, 1 + .1 * k]; };
  v.tick = (dt, k) => {
    if (at < 0) return false; let on = false;
    const a = U.ca.value, want = hand ? [...hand, 1.05] : play ? auto(clock) : [v.to.x, v.to.y, 1.03];
    if (play && !hand && next < 0) { clock += dt; on = true; if (clock > 8) go((at + 1) % SCENES.length); }
    const e = still.matches ? 1 : 1 - Math.exp(-3 * dt);
    ['x', 'y', 'z'].forEach((c, i) => { const g = want[i] - a[c]; if (next < 0 && Math.abs(g) > .0006) { a[c] += g * e; on = true; } });
    if (next >= 0) {
      fade = Math.min(1, fade + dt / 1.2); const f = fade * fade * (3 - 2 * fade); a.z += dt * .32; const dir = next % 2 ? -1 : 1;
      U.cb.value.set(dir * -.9, .5, 1); U.mixv.value = Math.max(0, f * 1.25 - .25); on = true;
      if (fade >= 1) { at = next; next = -1; a.copy(U.cb.value); U.mixv.value = 0; settle(); }
    }
    return on;
  };
  v.paint = (w, h) => {
    if (at < 0) return false; U.sa.value = w / h; gl.render(s, cam);
    const c = U.ca.value, ar = U.ia.value.x, sa = w / h, sx = (sa > ar ? 1 : sa / ar) / (MARGIN * c.z), sy = (sa > ar ? ar / sa : 1) / (MARGIN * c.z), dz = (c.z - 1) * .6;
    for (const b of pins.children) { const l = b.link, g = l.d - FOCUS, f = (p, m) => (p - m * U.am.value.x * g - .5 * dz * g) / (1 - dz * g), X = (f(l.x, c.x) - .5 - c.x * (1 - sx) * .25) / sx + .5, Y = (f(1 - l.y, c.y) - .5 - c.y * (1 - sy) * .25) / sy + .5; b.style.transform = `translate(${X * canvas.clientWidth}px,${(1 - Y) * canvas.clientHeight}px) translate(-50%,-100%)`; b.hidden = X < .06 || X > .94; }
    return true;
  };
  const from = e => { const r = canvas.getBoundingClientRect(); return [((e.clientX - r.left) / r.width - .5) * 2, (.5 - (e.clientY - r.top) / r.height) * 1.4]; };
  let grab = null;
  canvas.onpointerdown = e => { if (e.pointerType !== 'mouse') { grab = [e.clientX, U.ca.value.x]; } };
  canvas.onpointermove = e => { if (e.pointerType === 'mouse') hand = from(e); else if (grab) hand = [Math.max(-1, Math.min(1, grab[1] - (e.clientX - grab[0]) / 130)), U.ca.value.y]; wake(); };
  canvas.onpointerleave = canvas.onpointerup = canvas.onpointercancel = e => { if (e.type === 'pointerup' && e.pointerType === 'mouse') return; if (hand) { v.to.x = hand[0]; v.to.y = hand[1]; } hand = grab = null; wake(); };
  canvas.onkeydown = e => { const m = { ArrowLeft: [-.25, 0], ArrowRight: [.25, 0], ArrowUp: [0, .25], ArrowDown: [0, -.25] }[e.key]; if (!m) return; e.preventDefault(); if (play) { v.to.x = U.ca.value.x; v.to.y = U.ca.value.y; toggle(false); } v.to.x = Math.max(-1, Math.min(1, v.to.x + m[0])); v.to.y = Math.max(-1, Math.min(1, v.to.y + m[1])); wake(); };
  const toggle = p => { if (play && !p) { v.to.x = U.ca.value.x; v.to.y = U.ca.value.y; } play = p; $('#pause').textContent = play ? 'Pause' : 'Play'; wake(); };
  $('#pause').onclick = () => toggle(!play); if (still.matches) $('#pause').hidden = true;
  row.innerHTML = SCENES.map((x, i) => `<button data-scene="${i}" aria-pressed="${!i}"><img src="assets/brochure/thumb-${x.id}.webp" width="320" height="200" alt="">${x.name}</button>`).join('');
  row.onclick = e => { const b = e.target.closest('button'); if (b) go(+b.dataset.scene); };
  v.state = () => ({ at, next, name: SCENES[at]?.id, cam: U.ca.value.toArray(), play }); return v;
}

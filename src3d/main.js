import * as T from 'three';
import { plot } from './plot.js';
import { tour } from './tour.js';
import { map } from './map.js';
const $ = s => document.querySelector(s), still = matchMedia('(prefers-reduced-motion: reduce)');
const start = () => {
  let gl; try { gl = new T.WebGLRenderer({ antialias: false, alpha: true, stencil: false, depth: false }); } catch { window.NO3D = true; dispatchEvent(new Event('no3d')); return; } // flat pictures stay
  gl.setPixelRatio(1); gl.debug.checkShaderErrors = location.hash === '#shaders'; gl.setClearColor(0, 0); gl.autoClear = false; gl.setScissorTest(true);
  gl.shadowMap.enabled = true; gl.shadowMap.type = T.PCFShadowMap; gl.shadowMap.autoUpdate = false;
  let W = 0, H = 0, lost = false; gl.domElement.addEventListener('webglcontextlost', () => { lost = true; });
  gl.domElement.addEventListener('webglcontextrestored', () => { lost = false; views.forEach(v => { v.shadows = true; v.dirty = true; }); wake(); });
  // One WebGL context draws every 3D picture on the page and copies it to that picture's own canvas.
  const views = [];
  const view = (canvas, st, pose, fit) => {
    const v = { busy: () => busy, canvas, ...st, cam: new T.PerspectiveCamera(28, 1, 1, 2000), now: { ...pose }, to: { ...pose }, fit, dirty: true, shadows: true, seen: false, spin: 0, tick: null, ctx: canvas.getContext('2d') };
    new ResizeObserver(() => { v.dirty = true; wake(); }).observe(canvas);
    new IntersectionObserver(([e]) => { v.seen = e.isIntersecting; if (v.seen) { v.enter?.(); wake(); } }, { rootMargin: '300px' }).observe(canvas);
    new IntersectionObserver(([e]) => { v.near = e.isIntersecting; if (v.near) wake(); }).observe(canvas); views.push(v); return v;
  };
  const draw = v => {
    const r = Math.min(devicePixelRatio, innerWidth < 700 ? 1.75 : 2, v.cap || 9), w = Math.round(v.canvas.clientWidth * r), h = Math.round(v.canvas.clientHeight * r); if (!w || !h) return;
    if (w > W || h > H) gl.setSize(W = Math.max(W, w), H = Math.max(H, h), false);
    if (v.canvas.width !== w || v.canvas.height !== h) { v.canvas.width = w; v.canvas.height = h; }
    if (v.paint) { gl.setViewport(0, 0, w, h); gl.setScissor(0, 0, w, h); if (!v.paint(w, h)) return; copy(v, w, h); return; }
    const p = v.now, c = v.cam, t = Math.tan((p.fov || 28) * Math.PI / 360); c.fov = p.fov || 28; c.near = v.inside ? .06 : 1; c.aspect = w / h; c.updateProjectionMatrix();
    const d = Math.max(p.r / (t * c.aspect), p.r * v.fit / t);
    c.position.set(p.x + d * Math.sin(p.yaw) * Math.cos(p.pitch), p.y + d * Math.sin(p.pitch), p.z + d * Math.cos(p.yaw) * Math.cos(p.pitch)); if (v.inside) { const b = Math.cos(p.pitch); c.position.set(p.x, p.y, p.z); c.lookAt(p.x - Math.sin(p.yaw) * b, p.y - Math.sin(p.pitch), p.z - Math.cos(p.yaw) * b); } else c.lookAt(p.x, p.y, p.z);
    if (v.custom) { v.custom(w, h, (a, b, o) => blend(v, a, b, w, h, o)); return; }
    if (v.shadows) { gl.shadowMap.needsUpdate = true; v.shadows = false; }
    gl.setViewport(0, 0, w, h); gl.setScissor(0, 0, w, h); gl.clear(); gl.render(v.s, c);
    copy(v, w, h);
  };
  const copy = (v, w, h) => { v.ctx.clearRect(0, 0, w, h); v.ctx.drawImage(gl.domElement, 0, H - h, w, h, 0, 0, w, h); if (!v.shown) { v.shown = true; v.canvas.classList.add('shown'); v.canvas.closest('.d3').classList.add('ready'); } };
  const blend = (v, a, b, w, h, o) => { v.ctx.globalAlpha = o; v.ctx.imageSmoothingQuality = 'low'; v.ctx.drawImage(gl.domElement, 0, H - b, a, b, 0, 0, w, h); v.ctx.globalAlpha = 1; if (!v.shown) { v.shown = true; v.canvas.classList.add('shown'); v.canvas.closest('.d3').classList.add('ready'); } };
  let raf = 0, last = 0;
  const wake = () => { if (!raf) { last = 0; raf = requestAnimationFrame(loop); } };
  const loop = time => {
    raf = 0; const dt = last ? Math.max(0, Math.min(.05, (time - last) / 1000)) : .016; last = time; let more = false;
    for (const v of views) {
      if (!v.seen || v.wait) continue;
      if (v.spin && !still.matches) { v.to.yaw += v.spin * dt; more = v.dirty = true; }
      const k = still.matches ? 1 : 1 - Math.exp(-4.5 * dt);
      for (const a in v.to) { const d = v.to[a] - v.now[a]; if (Math.abs(d) > .0008) { v.now[a] += d * k; more = v.dirty = true; } }
      if (v.tick?.(dt, k)) more = v.dirty = true;
      if (v.dirty && !lost) { v.dirty = false; draw(v); if (v.refine) more = true; }
      else if (v.refine && v.near && !lost && v.refine((a, b, o) => blend(v, a, b, v.canvas.width, v.canvas.height, o))) more = true;
    }
    if (more && !lost && !raf) raf = requestAnimationFrame(loop);
  };
  const orbit = (v, lo, hi, touched) => {
    const c = v.canvas, tilt = a => { v.to.pitch = v.inside ? Math.max(-.45, Math.min(.5, a)) : Math.max(lo, Math.min(hi, a)); }; let p = null;
    c.onpointerdown = e => { p = [e.clientX, e.clientY]; c.setPointerCapture(e.pointerId); };
    c.onpointermove = e => { if (!p) return; const dx = e.clientX - p[0], dy = e.clientY - p[1]; if (dx || dy) touched?.(); const s = v.inside ? -.6 : 1; v.to.yaw -= dx * .007 * s; if (e.pointerType === 'mouse') tilt(v.to.pitch + dy * .004 * s); p = [e.clientX, e.clientY]; wake(); };
    c.onpointerup = c.onpointercancel = () => { p = null; };
    c.onkeydown = e => { const m = { ArrowLeft: ['yaw', .2], ArrowRight: ['yaw', -.2], ArrowUp: ['pitch', .1], ArrowDown: ['pitch', -.1] }[e.key]; if (!m) return; e.preventDefault(); touched?.(); const s = v.inside ? (m[0] === 'yaw' ? 1 : -1) : 1; v.to[m[0]] += m[1] * s; tilt(v.to.pitch); wake(); };
  };

  tour({ view, gl, wake, still });
  // The map is further down: it is built after the house, or as soon as someone comes near it.
  let mapped = false; const route = () => { if (mapped) return; mapped = true; far.disconnect(); map({ view, gl, wake, still }); }, far = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) route(); }, { rootMargin: '1200px' }); far.observe($('#mapbox'));

  // The house is heavier, so it is built only when the visitor is near the opening story or the plot explorer.
  let busy = -1e4; for (const e of ['scroll', 'wheel', 'touchmove']) addEventListener(e, () => { busy = performance.now(); }, { passive: true });
  const near = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { near.disconnect(); plot({ gl, view, wake, still, orbit, busy: () => busy }).catch(e => console.error(e)).then(route); } }, { rootMargin: '1400px' }); near.observe($('#storybox')); near.observe($('#labbox'));

  window.__d3 = { views, info: gl.info };
};
// All 3D is below the opening picture and keeps a phone busy while it is built. So it starts at the visitor's first move, touch, key or scroll,
// or after ten quiet seconds. A visitor who arrives further down the page gets it at once.
const signs = ['pointermove', 'touchstart', 'wheel', 'scroll', 'keydown']; let begun = false;
const begin = () => { if (begun) return; begun = true; signs.forEach(e => removeEventListener(e, begin)); requestAnimationFrame(() => setTimeout(start, 0)); }; // after the page has answered the touch itself
signs.forEach(e => addEventListener(e, begin, { passive: true })); if (scrollY > 40 || location.hash) begin(); else addEventListener('load', () => setTimeout(begin, 10e3));

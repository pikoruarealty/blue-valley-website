// Animated location map. Route lines are the exact shapes from the project's map.
const tail = 'L606 341C581.4 352.8 554.4 365.8 529.8 377.6C508.7 387.5 487.6 397.5 466.5 407.5L402.9 485.2C399.8 489 396.7 492.9 393.7 496.7C375.5 520.9 358.8 545.8 340.2 570C336.5 574.8 332.3 579.3 328.4 583.9C327.4 584.9 326.3 585.5 325.2 585.9L304.9 594.1L333.2 630.8';
const ROUTES = {
  ring: { d: 'M1004.7 324.8C980.2 324.8 952.2 323.4 927.7 325.7C910.7 327.2 906.1 331.5 880.9 336.2C868.8 339.6 861.9 335 851.1 335.4C815.6 335.4 777.7 335.4 742.3 332.9C737 332.7 730.6 332.2 725.5 331.7C725.5 331.7 717.1 348.3 710.5 356.4C703.9 364.5 696 363.8 696 363.8C696 363.8 671.5 363.2 670.1 362.9C668.7 362.6 645.7 358.2 645.7 358.2C645.7 358.2 620.8 352 613.6 349.5C606.4 347.1 603.7 342.1 603.7 342.1' + tail,
    stops: [['S.P. Ring Road', 1004, 325], ['Telav', 874, 336], ['Apple Global School', 808, 335], ['Sanand', 670, 363], ['Goraj', 508, 388], ['Bharat petrol pump', 385, 508], ['Blue Valley', 333, 631]] },
  vip: { d: 'M1099.3 243.1C1095.9 242 1092.3 241.7 1079.4 241C1065 240.3 1050.8 237.6 1036.4 236C1022.6 234.4 1008.7 233.9 995 231.6C980 229.1 965.2 225.3 950.5 221.6C938.8 218.6 927.6 215 916 211.6L678.7 214.8C659.9 224.7 641.6 234.8 623.2 245.4C607.8 254.3 589.7 260.6 578.2 274.2C574.8 278.1 588.3 279.4 590.1 284.3C591.5 288 584.7 295.3 585 299.3C585.6 308.2 590.6 313.2 594.1 321.4C597 328.3 599.2 333.6 602 339.3' + tail,
    stops: [['Prahladnagar side', 1099, 243], ['VIP Road', 960, 224], ['Proposed 45 m road, Godhavi', 800, 213], ['Sanand', 596, 325], ['Goraj', 508, 388], ['Bharat petrol pump', 385, 508], ['Blue Valley', 333, 631]] }
};
{
  const $ = s => document.querySelector(s), svg = $('#drive'), still = matchMedia('(prefers-reduced-motion: reduce)'), W = 1191, H = 842;
  const cam = $('#dcam'), car = $('#dcar'), pin = $('#dpin'), names = $('#dstops'), said = $('#dsay');
  // Points along each route, worked out here because the browser's own getPointAtLength is slow enough to freeze the page
  const trace = d => {
    const pts = []; let x = 0, y = 0; for (const [, c, n] of d.matchAll(/([MLC])([^MLC]*)/g)) { const v = n.trim().split(/[ ,]+/).map(Number);
      if (c === 'M') { [x, y] = v; pts.push([x, y, 0]); } else for (let i = 0; i < v.length; i += c === 'C' ? 6 : 2) { const q = c === 'C' ? v.slice(i, i + 6) : [x, y, v[i], v[i + 1], v[i], v[i + 1]], X = x, Y = y; for (let s = 1; s <= 16; s++) { const t = s / 16, u = 1 - t, f = (a, b, c, d) => u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c + t * t * t * d, px = f(X, q[0], q[2], q[4]), py = f(Y, q[1], q[3], q[5]), l = pts[pts.length - 1]; pts.push([px, py, l[2] + Math.hypot(px - l[0], py - l[1])]); } x = q[4]; y = q[5]; } }
    return pts; };
  const point = (r, s) => { const p = r.pts; let a = 0, b = p.length - 1; s = Math.max(0, Math.min(r.len, s)); while (b - a > 1) { const m = (a + b) >> 1; p[m][2] <= s ? a = m : b = m; } const g = p[b][2] - p[a][2], f = g ? (s - p[a][2]) / g : 0; return { x: p[a][0] + (p[b][0] - p[a][0]) * f, y: p[a][1] + (p[b][1] - p[a][1]) * f }; };
  const make = k => { const r = ROUTES[k]; r.p = $('#r-' + k); r.g = $('#g-' + k); r.pts = trace(r.d); r.len = r.pts[r.pts.length - 1][2];
    for (const e of [r.p, r.g]) { e.setAttribute('d', r.d); e.setAttribute('pathLength', 1000); e.style.strokeDasharray = 1000; e.style.strokeDashoffset = 0; }
    r.at = r.stops.map(([, x, y]) => { let best = 1e9, a = 0; for (const q of r.pts) { const e = (q[0] - x) ** 2 + (q[1] - y) ** 2; if (e < best) { best = e; a = q[2] / r.len; } } return a; }); };
  Object.keys(ROUTES).forEach(make);
  const home = () => { const b = svg.clientWidth / svg.clientHeight || 1.4; return b < 1.25 ? [700, 421, 1] : [W / 2, H / 2, 1]; };
  let view = home(), mode = 'idle', t = 0, route = 'ring', raf = 0, last = 0, seen = false, intro = false, idle = 0, run = !still.matches;
  const aim = ([x, y, z]) => { const vw = Math.min(W, H * (svg.clientWidth / svg.clientHeight || 1.4)) / z / 2, vh = H / z / 2; x = Math.max(vw, Math.min(W - vw, x)); y = Math.max(vh, Math.min(H - vh, y)); cam.setAttribute('transform', `translate(${W / 2 - x * z} ${H / 2 - y * z}) scale(${z})`); };
  const show = (k, f) => { for (const e of [ROUTES[k].p, ROUTES[k].g]) e.style.strokeDashoffset = 1000 * (1 - f); };
  const place = (k, f) => { const r = ROUTES[k], s = r.len * f, a = point(r, s), b = point(r, s + 5), c = point(r, s - 5); car.setAttribute('transform', `translate(${a.x} ${a.y}) rotate(${Math.atan2(b.y - c.y, b.x - c.x) * 180 / Math.PI})`); return a; };
  const list = k => { names.replaceChildren(...ROUTES[k].stops.map(([n]) => { const l = document.createElement('li'); l.textContent = n; return l; })); };
  const reach = (k, f) => { let n = 0; ROUTES[k].at.forEach((a, i) => { if (f >= a - .004) n = i; }); [...names.children].forEach((l, i) => { l.classList.toggle('on', i <= n); l.classList.toggle('now', i === n); }); };
  const pop = on => pin.classList.toggle('up', on), ease = x => x < .5 ? 2 * x * x : 1 - (2 - 2 * x) ** 2 / 2;
  const start = k => { route = k; list(k); document.querySelectorAll('[data-drive]').forEach(b => b.setAttribute('aria-pressed', b.dataset.drive === k)); ROUTES.ring.g.parentNode.classList.toggle('vip', k === 'vip');
    if (still.matches) { place(k, 1); reach(k, 1); show('ring', 1); show('vip', 1); pop(true); said.textContent = 'Route ends at Blue Valley'; return; } for (const o in ROUTES) show(o, o === k ? 0 : 1); mode = 'drive'; t = 0; pop(false); run = true; $('#dpause').textContent = 'Pause'; wake(); };
  const frame = now => {
    raf = 0; if (!seen || !run) return; const dt = last ? Math.min(.05, Math.max(0, (now - last) / 1000)) : .016; last = now; let want;
    if (mode === 'draw') { t += dt / 3.2; const f = ease(Math.min(1, t)); show('ring', f); show('vip', f); place('ring', f); want = home(); if (t >= 1) { pop(true); reach('ring', 1); mode = 'idle'; idle = 0; } }
    else if (mode === 'drive') { t += dt / 15; const f = ease(Math.min(1, t)); show(route, f); const a = place(route, f); reach(route, f); want = [a.x, a.y, 2.15]; if (f > .985) pop(true); if (t >= 1) { mode = 'arrive'; t = 0; } }
    else if (mode === 'arrive') { t += dt; want = [345, 640, 2.5]; if (t > 3) { mode = 'idle'; idle = 0; } }
    else { idle = (idle + dt / 26) % 1; place(route, ease(idle)); want = home(); }
    const e = 1 - Math.exp(-2.6 * dt); view = view.map((q, i) => q + (want[i] - q) * e); aim(view); wake();
  };
  const wake = () => { if (!raf) raf = requestAnimationFrame(frame); };
  list('ring'); reach('ring', 1); pop(true); place('ring', 1); aim(view);
  $('#dbuttons').onclick = e => { const k = e.target.dataset.drive; if (k) start(k); };
  $('#dpause').onclick = e => { run = !run; last = 0; e.target.textContent = run ? 'Pause' : 'Play'; wake(); }; if (still.matches) $('#dpause').hidden = true;
  new ResizeObserver(() => { if (mode === 'idle') view = home(); aim(view); }).observe(svg);
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; last = 0; if (e.intersectionRatio > .35 && !intro && !still.matches) { intro = true; if (mode === 'idle') { mode = 'draw'; t = 0; pop(false); show('ring', 0); show('vip', 0); } } if (seen) wake(); }, { threshold: [0, .4] }).observe(svg);
  window.__drive = () => ({ mode, t, view });
}

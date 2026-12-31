// Scroll animation (GSAP and ScrollTrigger). The page is complete without it: with reduced motion, or if GSAP does not load, everything simply stays in place.
(() => {
  if (!window.gsap || !window.ScrollTrigger) return;
  gsap.registerPlugin(ScrollTrigger); ScrollTrigger.config({ ignoreMobileResize: true });
  const all = (s, r = document) => [...r.querySelectorAll(s)], mm = gsap.matchMedia(), calm = '(prefers-reduced-motion: no-preference)';

  mm.add(calm, () => {
    // Headings: each line rises from behind an edge
    const wrapped = [];
    all('main h2').filter(h => !h.closest('.story')).forEach(h => {
      const lines = [...h.children].map(l => { const m = document.createElement('span'); m.className = 'mask'; l.replaceWith(m); m.append(l); wrapped.push([m, l]); return l; });
      gsap.from(lines, { yPercent: 118, duration: 1.3, ease: 'expo.out', stagger: .13, scrollTrigger: { trigger: h, start: 'top 86%', once: true } });
    });
    all('main h3:not(.sr)').filter(h => !h.closest('.story,.stage')).concat(all('.open .lead,.makers .lead,.ledger div,.steps li,.reach li,.points li,.quote,.stats div,.dev,.amt')).forEach(e => gsap.from(e, { y: 30, autoAlpha: 0, duration: 1.1, ease: 'power3.out', clearProps: 'transform,opacity,visibility', scrollTrigger: { trigger: e, start: 'top 90%', once: true } }));

    // Pictures open like a shutter and settle; the picture inside drifts a little against the page
    all('.slow figure>:is(div,picture),.prog figure>div,.screen').forEach(b => {
      const img = b.querySelector('img'), full = b.closest('.full');
      if (!full) gsap.from(b, { clipPath: 'inset(0% 0% 100% 0%)', duration: 1.5, ease: 'expo.inOut', clearProps: 'clipPath', scrollTrigger: { trigger: b, start: 'top 82%', once: true } });
      if (!b.matches('.screen')) gsap.fromTo(img, { yPercent: -5, scale: 1.12 }, { yPercent: 5, scale: 1.12, ease: 'none', scrollTrigger: { trigger: b, start: 'top bottom', end: 'bottom top', scrub: true } });
    });
    gsap.fromTo('.invite picture img', { scale: 1.16 }, { scale: 1, ease: 'none', scrollTrigger: { trigger: '.invite', start: 'top bottom', end: 'top top', scrub: true } });
    // The opening picture sinks away as the next scene arrives
    gsap.to('.hero picture', { yPercent: 14, ease: 'none', scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true } });
    gsap.to('.wrap', { y: -70, autoAlpha: 0, ease: 'none', scrollTrigger: { trigger: '.hero', start: '12% top', end: '62% top', scrub: true } });
    // Thin lines draw themselves
    all('.reach i').forEach(e => gsap.from(e, { scaleX: 0, duration: 1.6, ease: 'expo.out', scrollTrigger: { trigger: e, start: 'top 90%', once: true } }));
    gsap.fromTo('.meter', { '--m': 0 }, { '--m': 1, duration: 1.8, ease: 'expo.out', scrollTrigger: { trigger: '.meter', start: 'top 88%', once: true } });
    // Numbers count up to the figure in the page
    all('[data-n]').forEach(e => {
      const full = e.textContent, m = full.match(/[\d,.]*\d/); if (!m) return; const n = +m[0].replace(/,/g, ''), d = (m[0].split('.')[1] || '').length, o = { v: 0 };
      const done = () => { e.textContent = full; e.style.minWidth = ''; };
      gsap.to(o, { v: n, duration: 1.7, ease: 'power4.out', onStart: () => { e.style.minWidth = e.offsetWidth + 'px'; }, onUpdate: () => { e.textContent = full.replace(m[0], o.v.toLocaleString('en-IN', { minimumFractionDigits: d, maximumFractionDigits: d })); }, onComplete: done, scrollTrigger: { trigger: e, start: 'top 88%', once: true } });
    });
    return () => wrapped.forEach(([m, l]) => m.replaceWith(l));
  });

  // Large screens: the amenity row travels sideways while it passes
  mm.add(calm + ' and (min-width: 861px)', () => {
    const rail = document.getElementById('rail'), row = document.getElementById('am'); rail.classList.add('pan'); rail.scrollLeft = 0;
    gsap.fromTo(row, { x: () => innerWidth * .06 }, { x: () => rail.clientWidth - row.scrollWidth, ease: 'none', scrollTrigger: { trigger: '.gal', start: 'top 70%', end: 'bottom 25%', scrub: .6, invalidateOnRefresh: true } });
    // Keyboard: bring a focused picture into view
    const focus = e => { const b = e.target.closest('li'); if (!b || !e.target.matches(':focus-visible')) return; const r = b.getBoundingClientRect(); if (r.left < 0 || r.right > innerWidth) rail.scrollLeft += r.left - 60; }; rail.addEventListener('focusin', focus);
    return () => { rail.classList.remove('pan'); rail.removeEventListener('focusin', focus); };
  });

  // The page changes height when 3D scenes switch on or a question opens
  let t = 0, h = 0; new ResizeObserver(() => { const n = document.body.offsetHeight; if (Math.abs(n - h) < 2) return; h = n; clearTimeout(t); t = setTimeout(() => ScrollTrigger.refresh(), 200); }).observe(document.body);
  document.fonts?.ready.then(() => ScrollTrigger.refresh());
})();

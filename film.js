// The walkthrough film behind the opening headline. It plays from YouTube's own player, muted, and only the clean part of it.
// The aerial picture stays until the film is really playing, and returns while the film goes back to its start.
(() => {
  const F = window.SITE?.film, calm = matchMedia('(prefers-reduced-motion: reduce)'), $ = id => document.getElementById(id), box = $('film'), btn = $('filmbtn'), hero = $('storybox');
  if (!F?.id || !box || calm.matches || navigator.connection?.saveData || location.protocol === 'file:') return;
  let P = null, wanted = true, near = true, shown = false, timer = 0, began = 0;
  const show = on => { if (on !== shown) { shown = on; box.classList.toggle('on', on); } };
  const quiet = () => { try { P.unloadModule('captions'); P.setOption('captions', 'track', {}); } catch { /* no captions to switch off */ } };
  const run = () => { const go = wanted && near && !document.hidden; if (go) P.playVideo(); else P.pauseVideo(); if (!go && !near) show(false); };
  const watch = () => { // the first seconds stay hidden, because the player shows its title then. It starts at 0 and then jumps: starting in the middle fails for some videos
    const t = P.getCurrentTime(), playing = P.getPlayerState() === 1; if (!playing) { if (P.getPlayerState() !== 2) show(false); return; }
    began ||= performance.now(); if (t < F.from - 1 || t >= F.to) { show(false); P.seekTo(F.from, true); } else show(t < F.to - 1.2 && performance.now() - began > 4000);
  };
  const place = () => { const w = hero.clientWidth, h = hero.clientHeight, s = Math.max(w / 16, h / 9); box.style.setProperty('--fw', Math.ceil(s * 16) + 'px'); box.style.setProperty('--fh', Math.ceil(s * 9) + 'px'); };
  const start = () => {
    place(); new ResizeObserver(place).observe(hero);
    window.onYouTubeIframeAPIReady = () => {
      P = new YT.Player(box.firstElementChild, { host: 'https://www.youtube-nocookie.com', videoId: F.id, playerVars: { autoplay: 1, mute: 1, controls: 0, playsinline: 1, rel: 0, disablekb: 1, fs: 0, iv_load_policy: 3 }, events: {
        onReady: () => { const f = P.getIframe(); f.tabIndex = -1; f.setAttribute('aria-hidden', 'true'); P.mute(); btn.hidden = false; run(); timer = setInterval(watch, 200); },
        onApiChange: quiet, onStateChange: e => { if (e.data === 1) quiet(); },
        onError: () => { clearInterval(timer); show(false); btn.hidden = true; } } }); // film removed or blocked: the 3D aerial simply stays
    };
    const s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api'; document.head.append(s);
    btn.onclick = () => { wanted = !wanted; btn.textContent = wanted ? 'Pause film' : 'Play film'; run(); };
    document.addEventListener('visibilitychange', run);
    addEventListener('scroll', () => { const n = scrollY < innerHeight * .45; if (n !== near) { near = n; btn.classList.toggle('off', !n); if (P?.playVideo) run(); } }, { passive: true });
  };
  // Only after the 3D is ready, so the film never slows the page down
  const t0 = performance.now(), wait = setInterval(() => { if ((document.querySelector('#plot3d.shown') || performance.now() - t0 > 12000) && scrollY < innerHeight * .45) { clearInterval(wait); setTimeout(start, 400); } }, 300);
})();

// The developer's film. Nothing is loaded from YouTube until someone presses play; then only the seconds set in config.js are shown.
(() => {
  const F = window.SITE?.film, box = document.getElementById('film'), btn = document.getElementById('filmbtn');
  if (!F?.id || !box || location.protocol === 'file:') return;
  box.hidden = false; const screen = box.querySelector('.screen'), label = btn.lastChild, name = label.data; let P = null, timer = 0, late = 0;
  const end = text => { clearInterval(timer); clearTimeout(late); box.classList.remove('on'); btn.disabled = false; label.data = text || name; try { P?.destroy(); } catch { /* already gone */ } P = null; screen.querySelector('iframe,.yt')?.remove(); };
  const fail = () => end('The film could not be played');
  const make = () => {
    const spot = document.createElement('div'); spot.className = 'yt'; screen.prepend(spot);
    P = new YT.Player(spot, { host: 'https://www.youtube-nocookie.com', videoId: F.id, playerVars: { autoplay: 1, mute: 1, playsinline: 1, rel: 0, iv_load_policy: 3 }, events: {
      onReady: () => { P.mute(); P.playVideo(); P.getIframe().title = 'Blue Valley film by Goyal & Co.'; let jumped = false;
        timer = setInterval(() => { const t = P?.getCurrentTime?.() || 0; if (P.getPlayerState() !== 1) return; // it starts at 0 and then jumps: starting in the middle fails for some videos
          if (!jumped) { jumped = true; if (F.from) { P.seekTo(F.from, true); return; } } if (t >= F.from - 1 && !box.classList.contains('on')) { clearTimeout(late); box.classList.add('on'); } if (t >= F.to) end(); }, 250); },
      onStateChange: e => { if (e.data === 1) try { P.unloadModule('captions'); } catch { /* no captions to switch off */ } },
      onError: fail } });
  };
  btn.onclick = () => {
    btn.disabled = true; label.data = 'Loading'; late = setTimeout(fail, 15000);
    if (window.YT?.Player) return make();
    window.onYouTubeIframeAPIReady = make; const s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api'; s.onerror = fail; document.head.append(s);
  };
})();

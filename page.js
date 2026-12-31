// Menu and floating buttons on the pages made from pages/. The home page has its own code in script.js.
{
  const $ = id => document.getElementById(id), nav = $('nav'), menu = open => { nav.classList.toggle('open', open); $('menu').setAttribute('aria-expanded', open); };
  $('menu').onclick = () => menu(!nav.classList.contains('open'));
  addEventListener('keydown', e => { if (e.key === 'Escape' && nav.classList.contains('open')) { menu(false); $('menu').focus(); } });
  addEventListener('click', e => { if (!e.target.closest('header') || e.target.closest('nav a')) menu(false); });
  let form = false; const look = () => { const off = scrollY < 300 || form; $('bar').classList.toggle('off', off); $('chat')?.classList.toggle('off', off); };
  new IntersectionObserver(([e]) => { form = e.isIntersecting; look(); }).observe($('enquire'));
  addEventListener('scroll', look, { passive: true }); look();
}

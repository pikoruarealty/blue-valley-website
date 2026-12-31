// Google Analytics. Does nothing until "ga4" is filled in in config.js, and never on a test address.
// Events: generate_lead (an enquiry was saved), form_whatsapp (saving failed, so the visitor opened WhatsApp), whatsapp_click, phone_click.
// Never send a name, number or email address here.
(() => {
  const id = window.SITE?.ga4;
  if (!/^G-[A-Z0-9]+$/.test(id || '') || !/(^|\.)goyalbluevalley\.com$/.test(location.hostname)) return;
  window.dataLayer = window.dataLayer || [];
  window.gtag = function () { dataLayer.push(arguments); };
  gtag('js', new Date()); gtag('config', id);
  const s = document.createElement('script'); s.async = true; s.src = 'https://www.googletagmanager.com/gtag/js?id=' + id; 
  const load = () => document.head.append(s); if (document.readyState === 'complete') load(); else addEventListener('load', load); // after the page itself; what happens before is kept in dataLayer
  window.bvTrack = (name, more = {}) => gtag('event', name, more);
  addEventListener('click', e => {
    const a = e.target.closest?.('a[href]'); if (!a) return;
    if (a.href.startsWith('https://wa.me/')) bvTrack('whatsapp_click'); else if (a.href.startsWith('tel:')) bvTrack('phone_click');
  }, true);
})();

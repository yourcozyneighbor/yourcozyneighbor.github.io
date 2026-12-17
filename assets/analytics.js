/* Your Cozy Neighbor Shop: Google Analytics 4 + click tracking.
   Set GA_ID to the property's Measurement ID (G-XXXXXXXXXX). Empty = tracking off. */
(function () {
  var GA_ID = 'G-Q1SEHXET8L';
  if (!GA_ID) return;

  var s = document.createElement('script');
  s.async = true;
  s.src = 'https://www.googletagmanager.com/gtag/js?id=' + GA_ID;
  document.head.appendChild(s);
  window.dataLayer = window.dataLayer || [];
  window.gtag = function () { dataLayer.push(arguments); };
  gtag('js', new Date());

  var slug = location.pathname.split('/').filter(Boolean)[0] || 'home';
  gtag('config', GA_ID, { shop: slug });

  function clean(t) { return (t || '').replace(/\s+/g, ' ').trim().slice(0, 100); }

  // Every Amazon button or link: which shop, which product, where on the page.
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href]');
    if (!a) return;
    var href = a.href;
    var isAmazon = /(^|\.)amazon\.|link\.amazon|amzn\.to/.test(a.hostname) || /urlgeni\.us\/amazon\//.test(href);
    if (isAmazon) {
      var card = a.closest('article.product, .pick, .card, .prime-box, .sticky');
      var title = card && card.querySelector('h3, h4, strong');
      var placement = !card ? 'inline' : card.matches('.prime-box') ? 'prime' : card.matches('.sticky') ? 'sticky_bar' : card.matches('article.product') ? 'product' : 'other';
      gtag('event', 'amazon_click', {
        shop: slug,
        product: clean(a.getAttribute('data-product') || (title ? title.textContent : a.textContent)),
        product_id: card && card.id ? card.id : '',
        placement: placement,
        link_text: clean(a.textContent),
        link_url: href,
        transport_type: 'beacon'
      });
    }
  }, true);

})();

// Packages page: the prices the owner sets in the admin area (Prices), read from the platform. Where no price is set, or the
// page is opened somewhere without the platform, the page's own wording stays ("Fixed price, shown before you buy").
(function () {
  var lines = document.querySelectorAll('[data-price]'); if (!lines.length || !window.fetch) return;
  fetch('/api/prices', { credentials: 'omit' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
    if (!d || !d.prices) return; var by = {}; d.prices.forEach(function (p) { by[p.key] = p; });
    // SCIE Monitor's comparison column, like its card, appears once Monitor can be bought
    if (by['monitor-monthly'] && by['monitor-monthly'].available) document.documentElement.classList.add('monitor-on');
    var fmt = function (v) { return new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP', minimumFractionDigits: v % 1 ? 2 : 0 }).format(v); };
    lines.forEach(function (el) { var p = by[el.getAttribute('data-price')]; if (!p) return;
      var card = el.closest('article'), fb = el.getAttribute('data-price-fallback');
      // a service replaced for new customers (Quarterly Stock Review: Stock, once SCIE Monitor is on sale) gives way to the
      // version still offered, if any; a card marked data-reveal-when-available (SCIE Monitor) shows only once it can be bought
      if (!p.available && fb && by[fb] && by[fb].available) { p = by[fb]; var h = card && card.querySelector('h3'); if (h && el.getAttribute('data-fallback-title')) h.textContent = el.getAttribute('data-fallback-title'); }
      if (!p.available && card) { card.hidden = true; return; }
      if (card && card.hasAttribute('data-reveal-when-available')) card.hidden = false;
      if (p.free) return;
      // quoted consultancy work (Quarterly Stock Review, 29 Dec 2026): always quoted in writing, so its own wording stays, even if a price is set
      if (el.hasAttribute('data-quoted')) return;
      if (p.price != null) { el.textContent = ''; var s = document.createElement('strong'); s.textContent = fmt(p.price) + (p.subscription ? (p.interval === 'year' ? ' a year' : p.interval === 'month' ? ' a month' : ' per quarter') : '');
        el.appendChild(s); el.appendChild(document.createTextNode((p.note ? ' ' + p.note + '.' : '') + (p.interval === 'year' || p.interval === 'month' ? ' Renews until you cancel; you agree to it before subscribing.' + (p.online === false ? ' Online sign-up opens soon: get in touch in the meantime.' : '') : ' Fixed: confirmed again when you send the assessment; nothing is charged until you confirm.'))); } });
  }).catch(function () { /* the page's own wording stays */ });
})();

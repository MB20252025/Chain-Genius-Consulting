// Packages page: the prices the owner sets in the admin area (Prices), read from the platform. Where no price is set, or the
// page is opened somewhere without the platform, the page's own wording stays ("Fixed price, shown before you buy").
(function () {
  var lines = document.querySelectorAll('[data-price]'); if (!lines.length || !window.fetch) return;
  fetch('/api/prices', { credentials: 'omit' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
    if (!d || !d.prices) return; var by = {}; d.prices.forEach(function (p) { by[p.key] = p; });
    var fmt = function (v) { return new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP', minimumFractionDigits: v % 1 ? 2 : 0 }).format(v); };
    lines.forEach(function (el) { var p = by[el.getAttribute('data-price')]; if (!p) return;
      var card = el.closest('article');
      if (!p.available && card) { card.hidden = true; return; }
      if (p.free) return;
      if (p.price != null) { el.textContent = ''; var s = document.createElement('strong'); s.textContent = fmt(p.price) + (p.subscription ? ' per quarter' : '');
        el.appendChild(s); el.appendChild(document.createTextNode((p.note ? ' ' + p.note + '.' : '') + ' Fixed: confirmed again when you send the assessment; nothing is charged until you confirm.')); } });
  }).catch(function () { /* the page's own wording stays */ });
})();

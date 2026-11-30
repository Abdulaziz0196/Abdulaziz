(function () {
  'use strict';
  var $ = function (s, c) { return (c || document).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };
  var fmt = function (n) { return Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' '); };
  var base = (document.documentElement.getAttribute('data-base') || '');

  // mobile menu
  var burger = $('.burger'), mm = $('.mobile-menu');
  if (burger && mm) burger.addEventListener('click', function () {
    var open = mm.classList.toggle('open'); burger.setAttribute('aria-expanded', open ? 'true' : 'false');
  });

  // confirm dialogs for dangerous forms
  $$('form[data-confirm]').forEach(function (f) {
    f.addEventListener('submit', function (e) { if (!window.confirm(f.getAttribute('data-confirm'))) e.preventDefault(); });
  });

  // copy buttons
  $$('[data-copy]').forEach(function (b) {
    b.addEventListener('click', function () {
      var t = b.getAttribute('data-copy');
      if (navigator.clipboard) navigator.clipboard.writeText(t).then(function () { var o = b.textContent; b.textContent = '✔'; setTimeout(function () { b.textContent = o; }, 1200); });
    });
  });

  // live domain search (progressive enhancement; the form works without JS)
  var ds = $('#domain-search'), out = $('#domain-result');
  if (ds) window.HH_L = { available: ds.dataset.available, taken: ds.dataset.taken, unknown: ds.dataset.unknown, year: ds.dataset.year, currency: ds.dataset.currency, register: ds.dataset.register };
  if (ds && out && window.fetch) {
    ds.addEventListener('submit', function (e) {
      var q = ds.querySelector('input[name=q]').value.trim();
      if (!q) return;
      e.preventDefault();
      out.innerHTML = '<div class="avail unk">…</div>';
      fetch(base + '/api/domain-check?q=' + encodeURIComponent(q), { headers: { Accept: 'application/json' } })
        .then(function (r) { return r.json(); })
        .then(function (d) { out.innerHTML = renderDomain(d); })
        .catch(function () { ds.submit(); });
    }, false);
  }
  function esc(s) { var d = document.createElement('div'); d.textContent = s; return d.innerHTML; }
  function renderDomain(d) {
    var L = window.HH_L || {};
    if (d.error) return '<div class="avail bad">' + esc(d.message || '') + '</div>';
    var cls = d.status === 'available' ? 'ok' : (d.status === 'taken' ? 'bad' : 'unk');
    var msg = d.status === 'available' ? L.available : (d.status === 'taken' ? L.taken : L.unknown);
    var html = '<div class="avail ' + cls + '"><div><b>' + esc(d.domain) + '</b><div class="small">' + esc(msg || '') + '</div></div></div>';
    if (d.status !== 'taken') {
      html += '<div class="grid g3 mt">';
      [1, 2, 3].forEach(function (y) {
        html += '<a class="card center" style="text-decoration:none;color:inherit" href="' + base + '/order/domain?domain=' + encodeURIComponent(d.domain) + '&years=' + y + '"><b>' + y + ' ' + esc(L.year || '') + '</b><div style="font-size:1.3rem;font-weight:800">' + fmt(d.prices[y]) + ' <small class="muted">' + esc(L.currency || '') + '</small></div><span class="btn btn-sm mt">' + esc(L.register || '') + '</span></a>';
      });
      html += '</div>';
    }
    return html;
  }

  // order page: live totals + promo preview
  var form = $('#order-form');
  if (form) {
    var totalEl = $('#sum-total'), subEl = $('#sum-sub'), discEl = $('#sum-disc'), discRow = $('#sum-disc-row');
    var planPrices = JSON.parse(form.getAttribute('data-prices') || '{}');
    var tldPrices = JSON.parse(form.getAttribute('data-tlds') || '{}');
    var setup = parseFloat(form.getAttribute('data-setup') || '0');
    var freeDomain = form.getAttribute('data-free-domain') === '1';
    var discount = 0, timer;
    var calc = function () {
      var sub = 0;
      var m = ($('input[name=months]:checked', form) || {}).value;
      var hasPlan = form.getAttribute('data-has-plan') === '1';
      if (hasPlan && m) sub += (planPrices[m] || 0) + setup;
      var reg = $('input[name=register_domain]', form);
      var doReg = !hasPlan || (reg && reg.checked);
      if (doReg) {
        var dom = ($('input[name=domain]', form).value || '').toLowerCase();
        var tld = dom.indexOf('.') > -1 ? dom.split('.').slice(1).join('.') : '';
        var y = $('select[name=years]', form).value;
        var p = tldPrices[tld] ? tldPrices[tld][y] : 0;
        if (hasPlan && freeDomain && parseInt(m, 10) >= 12 && y === '1') p = 0;
        sub += p || 0;
      }
      subEl.textContent = fmt(sub);
      var d = Math.min(discount, sub);
      if (discRow) { discRow.classList.toggle('hidden', !d); var dd = $('#sum-disc-dd'); if (dd) dd.classList.toggle('hidden', !d); }
      if (discEl) discEl.textContent = '−' + fmt(d);
      totalEl.textContent = fmt(Math.max(0, sub - d));
      form.__sub = sub;
    };
    form.addEventListener('change', calc); form.addEventListener('input', function () { clearTimeout(timer); timer = setTimeout(calc, 150); });
    var pb = $('#promo-btn');
    if (pb) pb.addEventListener('click', function () {
      var code = $('input[name=promo]', form).value.trim(), msg = $('#promo-msg');
      if (!code) { discount = 0; calc(); msg.textContent = ''; return; }
      fetch(base + '/api/promo?code=' + encodeURIComponent(code) + '&subtotal=' + (form.__sub || 0))
        .then(function (r) { return r.json(); })
        .then(function (d) { discount = d.valid ? d.discount : 0; msg.textContent = d.message; msg.style.color = d.valid ? '#4ade80' : '#f87171'; calc(); });
    });
    var methodRadios = $$('input[name=method]', form);
    methodRadios.forEach(function (r) { r.addEventListener('change', function () { $$('.method', form).forEach(function (l) { l.style.borderColor = ''; }); }); });
    calc();
  }
})();

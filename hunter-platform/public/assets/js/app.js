/* Hunter — UI behaviour (vanilla JS, no build step) */
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var I18N = {};
  try { I18N = JSON.parse(($('#i18n') || {}).textContent || '{}'); } catch (e) {}
  var t = function (k, d) { return I18N[k] || d || k; };
  var CSRF = (document.querySelector('meta[name="csrf-token"]') || {}).content || '';

  var ICONS = {
    success: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="16 9 10.5 15 8 12.5"/></svg>',
    error: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M15 9l-6 6M9 9l6 6"/></svg>',
    warning: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><path d="M12 9v4M12 17h.01"/></svg>',
    info: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/></svg>'
  };

  function esc(s) { var d = document.createElement('div'); d.textContent = String(s == null ? '' : s); return d.innerHTML; }

  /* ---------- Toasts ---------- */
  function toast(type, message, timeout) {
    var box = $('#toasts');
    if (!box) { box = document.createElement('div'); box.id = 'toasts'; box.className = 'toasts'; box.setAttribute('aria-live', 'polite'); document.body.appendChild(box); }
    if (type === 'danger') type = 'error';
    var el = document.createElement('div');
    el.className = 'toast toast-' + (ICONS[type] ? type : 'info');
    el.setAttribute('role', 'status');
    el.innerHTML = (ICONS[type] || ICONS.info) + '<div class="msg-text">' + esc(message) + '</div><button class="close" aria-label="Close">&times;</button>';
    box.appendChild(el);
    var kill = function () { el.classList.add('out'); setTimeout(function () { el.remove(); }, 260); };
    el.querySelector('.close').addEventListener('click', kill);
    setTimeout(kill, timeout || (type === 'error' ? 7000 : 4500));
  }
  window.HunterToast = toast;
  try { JSON.parse(($('#flash-toasts') || {}).textContent || '[]').forEach(function (x) { toast(x.type, x.message); }); } catch (e) {}

  /* ---------- Confirm dialog ---------- */
  var modal = $('#confirm-modal');
  function confirmDialog(message, okText, danger) {
    return new Promise(function (resolve) {
      if (!modal) { resolve(window.confirm(message)); return; }
      $('#confirm-text', modal).textContent = message;
      var ok = $('#confirm-ok', modal), cancel = $('#confirm-cancel', modal);
      ok.textContent = okText || t('confirm', 'Confirm');
      ok.className = 'btn ' + (danger ? 'btn-danger' : 'btn-primary');
      modal.classList.add('open');
      ok.focus();
      var done = function (v) { modal.classList.remove('open'); ok.onclick = cancel.onclick = modal.onclick = null; document.removeEventListener('keydown', onKey); resolve(v); };
      var onKey = function (e) { if (e.key === 'Escape') done(false); };
      document.addEventListener('keydown', onKey);
      ok.onclick = function () { done(true); };
      cancel.onclick = function () { done(false); };
      modal.onclick = function (e) { if (e.target === modal) done(false); };
    });
  }
  window.HunterConfirm = confirmDialog;

  document.addEventListener('submit', function (e) {
    var f = e.target;
    if (!(f instanceof HTMLFormElement)) return;
    if (f.dataset.confirm && !f.dataset.confirmed) {
      e.preventDefault();
      confirmDialog(f.dataset.confirm, f.dataset.confirmOk, f.dataset.danger === '1').then(function (ok) {
        if (ok) { f.dataset.confirmed = '1'; if (f.requestSubmit) { f.requestSubmit(e.submitter || undefined); } else { f.submit(); } }
      });
      return;
    }
    // Loading state + double-submit protection
    if (f.dataset.submitting === '1') { e.preventDefault(); return; }
    if (f.method.toLowerCase() === 'post' && !f.hasAttribute('data-no-loading')) {
      var btn = e.submitter || f.querySelector('[type=submit]');
      setTimeout(function () {
        if (e.defaultPrevented) return; // a validator cancelled the submit
        f.dataset.submitting = '1';
        if (btn) { btn.classList.add('is-loading'); }
        var loader = $('#page-loader'); if (loader) loader.classList.add('run');
        setTimeout(function () { f.dataset.submitting = ''; if (btn) btn.classList.remove('is-loading'); }, 15000);
      }, 0);
    }
  }, true);

  document.addEventListener('click', function (e) {
    var a = e.target.closest('a[data-confirm]');
    if (a) {
      e.preventDefault();
      confirmDialog(a.dataset.confirm, a.dataset.confirmOk, a.dataset.danger === '1').then(function (ok) { if (ok) location.href = a.href; });
    }
  });

  /* ---------- Page loader on navigation ---------- */
  document.addEventListener('click', function (e) {
    var a = e.target.closest('a[href]');
    if (!a || a.target || e.ctrlKey || e.metaKey || a.hasAttribute('download') || a.dataset.confirm) return;
    var href = a.getAttribute('href');
    if (!href || href.charAt(0) === '#' || href.indexOf('javascript:') === 0 || a.host !== location.host) return;
    var l = $('#page-loader'); if (l) l.classList.add('run');
  });
  window.addEventListener('pageshow', function () { var l = $('#page-loader'); if (l) l.classList.remove('run'); $$('.is-loading').forEach(function (b) { b.classList.remove('is-loading'); }); $$('form').forEach(function (f) { f.dataset.submitting = ''; }); });

  /* ---------- Drawer / dropdowns ---------- */
  $$('[data-drawer-toggle]').forEach(function (b) {
    b.addEventListener('click', function () { document.body.classList.toggle('drawer-open'); });
  });
  $$('.drawer-backdrop, [data-drawer-close]').forEach(function (b) { b.addEventListener('click', function () { document.body.classList.remove('drawer-open'); }); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') document.body.classList.remove('drawer-open'); });

  $$('[data-dropdown]').forEach(function (b) {
    var menu = document.getElementById(b.dataset.dropdown);
    if (!menu) return;
    b.addEventListener('click', function (e) { e.stopPropagation(); $$('.dropdown.open').forEach(function (m) { if (m !== menu) m.classList.remove('open'); }); menu.classList.toggle('open'); b.setAttribute('aria-expanded', menu.classList.contains('open')); });
  });
  document.addEventListener('click', function () { $$('.dropdown.open').forEach(function (m) { m.classList.remove('open'); }); });

  /* ---------- Password visibility ---------- */
  $$('[data-pw-toggle]').forEach(function (b) {
    b.addEventListener('click', function () { var i = document.getElementById(b.dataset.pwToggle); if (i) i.type = i.type === 'password' ? 'text' : 'password'; });
  });

  /* ---------- Copy to clipboard ---------- */
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-copy]');
    if (!b) return;
    e.preventDefault();
    var text = b.dataset.copy;
    var ok = function () { toast('success', t('copied', 'Copied')); };
    if (navigator.clipboard && window.isSecureContext) { navigator.clipboard.writeText(text).then(ok); }
    else { var ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); ok(); } catch (x) {} ta.remove(); }
  });

  /* ---------- Favorites ---------- */
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-fav]');
    if (!b) return;
    e.preventDefault();
    if (b.dataset.auth !== '1') { location.href = b.dataset.login; return; }
    fetch(b.dataset.fav, { method: 'POST', headers: { 'X-CSRF-Token': CSRF, 'Accept': 'application/json', 'X-Requested-With': 'XMLHttpRequest' }, credentials: 'same-origin' })
      .then(function (r) { return r.json(); })
      .then(function (j) { if (j.ok) { b.classList.toggle('on', j.favorite); toast('success', j.message); } else { toast('error', j.error || t('error')); } })
      .catch(function () { toast('error', t('network_error', 'Network error')); });
  });

  /* ---------- Mark notifications read ---------- */
  var readAll = $('[data-read-all]');
  if (readAll) readAll.addEventListener('click', function () {
    fetch(readAll.dataset.readAll, { method: 'POST', headers: { 'X-CSRF-Token': CSRF, 'Accept': 'application/json', 'X-Requested-With': 'XMLHttpRequest' }, credentials: 'same-origin' })
      .then(function () { $$('.notif-unread').forEach(function (n) { n.classList.remove('notif-unread'); }); $$('.icon-btn .dot').forEach(function (d) { d.remove(); }); toast('success', t('all_read', 'Done')); });
  });

  /* ---------- Number formatting ---------- */
  function fmt(n) {
    n = Math.round(n * 100) / 100;
    var parts = (Math.abs(n % 1) > 0.004 ? n.toFixed(2) : String(Math.round(n))).split('.');
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
    return parts.join('.') + ' ' + (I18N.currency || '');
  }

  /* ---------- SMM order form ---------- */
  var orderForm = $('#order-form');
  if (orderForm) (function () {
    var catalog = JSON.parse($('#catalog-data').textContent || '[]');
    var cats = JSON.parse($('#cats-data').textContent || '[]');
    var picons = {}; try { picons = JSON.parse($('#platform-icons').textContent || '{}'); } catch (e) {}
    var pnames = { instagram: 'Instagram', tiktok: 'TikTok', youtube: 'YouTube', telegram: 'Telegram', other: '' };
    var platformBtns = $$('[data-platform]', orderForm);
    var catSel = $('#category', orderForm), srvSel = $('#service_id', orderForm), preset = $('#qty-preset', orderForm);
    var qty = $('#quantity', orderForm), link = $('#link', orderForm), coupon = $('#coupon', orderForm);
    var totalEl = $('#total'), baseEl = $('#base'), discEl = $('#discount'), rangeEl = $('#qty-range');
    var placeholders = { instagram: 'https://instagram.com/username', tiktok: 'https://tiktok.com/@username', youtube: 'https://youtube.com/watch?v=...', telegram: 'https://t.me/channel', other: 'https://...' };
    var platform = orderForm.dataset.platform || 'instagram';
    var selected = parseInt(orderForm.dataset.selected || '0', 10);
    if (selected) { var s0 = catalog.filter(function (s) { return s.id === selected; })[0]; if (s0) platform = s0.platform; }

    function setPlatform(p) {
      platform = p;
      platformBtns.forEach(function (b) { b.classList.toggle('active', b.dataset.platform === p); b.setAttribute('aria-selected', b.dataset.platform === p); });
      link.placeholder = placeholders[p] || placeholders.other;
      catSel.innerHTML = '';
      cats.filter(function (c) { return c.platform === p; }).forEach(function (c) {
        if (!catalog.some(function (s) { return s.cat === c.id; })) return;
        var o = document.createElement('option'); o.value = c.id; o.textContent = c.name; catSel.appendChild(o);
      });
      if (!catSel.options.length) { var o = document.createElement('option'); o.value = ''; o.textContent = t('no_services', 'No services'); catSel.appendChild(o); }
      fillServices();
    }
    function fillServices() {
      var cid = parseInt(catSel.value || '0', 10);
      srvSel.innerHTML = '';
      catalog.filter(function (s) { return s.cat === cid; }).forEach(function (s) {
        var o = document.createElement('option'); o.value = s.id; o.textContent = s.name + ' — ' + fmt(s.rate) + ' / 1000'; srvSel.appendChild(o);
      });
      fillPresets();
    }
    function current() { var id = parseInt(srvSel.value || '0', 10); return catalog.filter(function (s) { return s.id === id; })[0]; }
    function fillPresets() {
      var s = current(); preset.innerHTML = '';
      if (!s) { update(); return; }
      var opts = [s.min, 100, 500, 1000, 2500, 5000, 10000, 50000].filter(function (n, i, a) { return n >= s.min && n <= s.max && a.indexOf(n) === i; }).sort(function (a, b) { return a - b; });
      opts.forEach(function (n) { var o = document.createElement('option'); o.value = n; o.textContent = n.toLocaleString('ru-RU') + ' ' + t('pcs', '') + ' — ' + fmt(s.rate * n / 1000); preset.appendChild(o); });
      var c = document.createElement('option'); c.value = 'custom'; c.textContent = t('custom_qty', 'Custom'); preset.appendChild(c);
      var cur = parseInt(qty.value || '0', 10);
      if (cur && opts.indexOf(cur) === -1) { preset.value = 'custom'; } else { preset.value = String(cur && opts.indexOf(cur) > -1 ? cur : (opts.indexOf(1000) > -1 ? 1000 : opts[0])); }
      applyPreset(false);
    }
    function applyPreset(focus) {
      if (preset.value === 'custom') { qty.style.display = ''; if (focus) qty.focus(); }
      else { qty.style.display = 'none'; qty.value = preset.value; }
      update();
    }
    var timer;
    function update() {
      var s = current();
      if (!s) { totalEl.textContent = fmt(0); return; }
      $('#svc-icon').className = 'icon-box ' + s.platform; $('#svc-icon').innerHTML = picons[s.platform] || '';
      $('#svc-title').textContent = (pnames[s.platform] ? pnames[s.platform] + ' ' : '') + 'Nakrutka';
      $('#svc-desc').textContent = s.desc || s.name;
      $('#svc-meta').innerHTML = '<span class="badge badge-primary badge-plain">' + esc(fmt(s.rate)) + ' / 1000</span> ' +
        (s.time ? '<span class="badge badge-muted badge-plain">' + esc(s.time) + '</span> ' : '') +
        (s.refill ? '<span class="badge badge-success badge-plain">' + esc(t('refill', 'Refill')) + '</span> ' : '') +
        (s.orders ? '<span class="text-muted">&#9733; ' + s.orders.toLocaleString('ru-RU') + ' ' + esc(t('orders_word', 'orders')) + '</span>' : '');
      qty.min = s.min; qty.max = s.max;
      rangeEl.textContent = t('min', 'Min') + ': ' + s.min.toLocaleString('ru-RU') + ' · ' + t('max', 'Max') + ': ' + s.max.toLocaleString('ru-RU');
      var q = parseInt(qty.value || '0', 10) || 0;
      var base = s.rate * q / 1000;
      baseEl.textContent = fmt(base); totalEl.textContent = fmt(base); discEl.textContent = fmt(0);
      var msg = $('#qty-error');
      if (q && (q < s.min || q > s.max)) { msg.textContent = t('qty_range', 'Out of range'); qty.classList.add('has-error'); } else { msg.textContent = ''; qty.classList.toggle('has-error', false); }
      clearTimeout(timer);
      if (q >= s.min && q <= s.max) timer = setTimeout(function () { quote(s.id, q); }, 300);
    }
    function quote(id, q) {
      var u = orderForm.dataset.quote + '?service=' + id + '&quantity=' + q + '&coupon=' + encodeURIComponent(coupon.value || '');
      fetch(u, { headers: { 'Accept': 'application/json', 'X-Requested-With': 'XMLHttpRequest' }, credentials: 'same-origin' })
        .then(function (r) { return r.json(); })
        .then(function (j) { if (!j.ok) return; baseEl.textContent = j.base; discEl.textContent = j.discount; totalEl.textContent = j.total; $('#coupon-error').textContent = j.coupon_error || ''; })
        .catch(function () {});
    }
    function validateLink() {
      var v = link.value.trim(), err = '';
      var hosts = { instagram: /(^|\.)instagram\.com$|^instagr\.am$/, tiktok: /(^|\.)tiktok\.com$/, youtube: /(^|\.)youtube\.com$|^youtu\.be$/, telegram: /^(www\.)?t\.me$|^telegram\.(me|dog)$/ };
      if (v) {
        if (platform === 'telegram' && /^@[a-zA-Z0-9_]{4,32}$/.test(v)) { err = ''; }
        else {
          try { var u = new URL(v); if (!/^https?:$/.test(u.protocol)) err = t('link_invalid'); else if (hosts[platform] && !hosts[platform].test(u.hostname.toLowerCase())) err = t('link_platform'); }
          catch (x) { err = t('link_invalid'); }
        }
      }
      $('#link-error').textContent = err; link.classList.toggle('has-error', !!err);
      return !err;
    }
    platformBtns.forEach(function (b) { b.addEventListener('click', function (e) { e.preventDefault(); qty.value = ''; setPlatform(b.dataset.platform); validateLink(); }); });
    catSel.addEventListener('change', function () { qty.value = ''; fillServices(); });
    srvSel.addEventListener('change', function () { qty.value = ''; fillPresets(); });
    preset.addEventListener('change', function () { applyPreset(true); });
    qty.addEventListener('input', update);
    coupon.addEventListener('change', update);
    link.addEventListener('blur', validateLink);
    orderForm.addEventListener('submit', function (e) { if (!validateLink()) { e.preventDefault(); e.stopImmediatePropagation(); toast('error', t('link_invalid')); link.focus(); } }, true);

    setPlatform(platform);
    if (selected) {
      var s = catalog.filter(function (x) { return x.id === selected; })[0];
      if (s) { catSel.value = s.cat; fillServices(); srvSel.value = s.id; fillPresets(); }
    }
  })();

  /* ---------- Domain search ---------- */
  var dForm = $('#domain-search');
  if (dForm) (function () {
    var out = $('#domain-results');
    function run(q) {
      if (!q) return;
      out.innerHTML = '<div class="card"><div class="skeleton" style="height:18px;width:60%"></div><div class="skeleton mt-2" style="height:18px;width:40%"></div><div class="skeleton mt-2" style="height:18px;width:50%"></div></div>';
      fetch(dForm.dataset.check + '?q=' + encodeURIComponent(q), { headers: { 'Accept': 'application/json', 'X-Requested-With': 'XMLHttpRequest' }, credentials: 'same-origin' })
        .then(function (r) { return r.json(); })
        .then(function (j) {
          if (!j.ok) { out.innerHTML = '<div class="alert alert-danger">' + esc(j.error || t('error')) + '</div>'; return; }
          var html = '<div class="card card-pad-0"><div class="divider-list">';
          j.results.forEach(function (r) {
            var cls = r.status === 'available' ? 'badge-success' : (r.status === 'taken' ? 'badge-danger' : 'badge-warning');
            var action = '';
            if (r.status !== 'taken') {
              action = dForm.dataset.auth === '1'
                ? '<form method="post" action="' + dForm.dataset.order + '" data-confirm="' + esc(t('confirm_domain', 'Register') + ' ' + r.domain + ' — ' + r.price_fmt + '?') + '"><input type="hidden" name="_token" value="' + esc(CSRF) + '"><input type="hidden" name="domain" value="' + esc(r.domain) + '"><input type="hidden" name="years" value="1"><input type="hidden" name="action" value="register"><button class="btn btn-primary btn-sm">' + esc(t('register', 'Register')) + '</button></form>'
                : '<a class="btn btn-primary btn-sm" href="' + dForm.dataset.login + '">' + esc(t('register', 'Register')) + '</a>';
            }
            html += '<div class="list-item" style="padding:14px 16px"><div class="grow"><div class="title truncate">' + esc(r.domain) + '</div><div class="sub">' + esc(r.price_fmt) + ' · ' + esc(t('renew', 'Renew')) + ' ' + esc(r.renew_fmt) + '</div></div><span class="badge ' + cls + '">' + esc(r.status_text) + '</span>' + action + '</div>';
          });
          out.innerHTML = html + '</div></div>';
        })
        .catch(function () { out.innerHTML = '<div class="alert alert-danger">' + esc(t('network_error', 'Network error')) + '</div>'; });
    }
    dForm.addEventListener('submit', function (e) { e.preventDefault(); run($('input[name=q]', dForm).value.trim()); });
    var initial = $('input[name=q]', dForm).value.trim();
    if (initial) run(initial);
  })();

  /* ---------- Hosting order: live price ---------- */
  var hForm = $('#hosting-order');
  if (hForm) (function () {
    var out = $('#hosting-total');
    function upd() { var r = $('input[name=period]:checked', hForm); if (r) out.textContent = fmt(parseFloat(r.dataset.price || '0')); }
    $$('input[name=period]', hForm).forEach(function (r) { r.addEventListener('change', upd); });
    upd();
  })();

  /* ---------- Deposit quick amounts ---------- */
  $$('[data-amount]').forEach(function (b) {
    b.addEventListener('click', function (e) { e.preventDefault(); var i = $('#amount'); if (i) { i.value = b.dataset.amount; i.dispatchEvent(new Event('input')); } });
  });

  /* ---------- Show/hide by select value (admin & forms) ---------- */
  $$('[data-toggle-target]').forEach(function (sel) {
    var apply = function () {
      $$('[data-show-when="' + sel.name + '"]').forEach(function (el) { el.style.display = el.dataset.value.split(',').indexOf(sel.value) > -1 ? '' : 'none'; });
    };
    sel.addEventListener('change', apply); apply();
  });

  /* ---------- Admin chart: orders area line + revenue bars (SVG) ---------- */
  $$('[data-chart]').forEach(function (el) {
    var data; try { data = JSON.parse(el.dataset.chart); } catch (e) { return; }
    var W = 640, H = 230, P = { l: 6, r: 6, t: 16, b: 26 };
    var n = data.length, iw = W - P.l - P.r, ih = H - P.t - P.b;
    var maxV = Math.max.apply(null, data.map(function (d) { return d.value; }).concat([1]));
    var maxO = Math.max.apply(null, data.map(function (d) { return d.orders || 0; }).concat([1]));
    var x = function (i) { return P.l + (n === 1 ? iw / 2 : iw * i / (n - 1)); };
    var yo = function (v) { return P.t + ih - ih * v / maxO * 0.92; };
    var svg = '<svg class="chart" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none" role="img">' +
      '<defs><linearGradient id="areaGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#a855f7" stop-opacity=".55"/><stop offset="1" stop-color="#6d28d9" stop-opacity="0"/></linearGradient>' +
      '<linearGradient id="barGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7c3aed" stop-opacity=".45"/><stop offset="1" stop-color="#7c3aed" stop-opacity=".08"/></linearGradient></defs>';
    for (var g = 0; g <= 4; g++) { var gy = P.t + ih * g / 4; svg += '<line class="gridline" x1="0" x2="' + W + '" y1="' + gy + '" y2="' + gy + '"/>'; }
    var bw = iw / n * 0.55;
    data.forEach(function (d, i) {
      var h = ih * d.value / maxV * 0.85;
      svg += '<rect rx="4" fill="url(#barGrad)" x="' + (x(i) - bw / 2) + '" y="' + (P.t + ih - h) + '" width="' + bw + '" height="' + Math.max(h, 0) + '"><title>' + esc(d.label + ': ' + fmt(d.value)) + '</title></rect>';
    });
    var pts = data.map(function (d, i) { return [x(i), yo(d.orders || 0)]; });
    var path = pts.map(function (p, i) {
      if (i === 0) return 'M' + p[0] + ' ' + p[1];
      var p0 = pts[i - 1], cx = (p0[0] + p[0]) / 2;
      return 'C' + cx + ' ' + p0[1] + ' ' + cx + ' ' + p[1] + ' ' + p[0] + ' ' + p[1];
    }).join(' ');
    svg += '<path class="area" fill="url(#areaGrad)" d="' + path + ' L' + pts[n - 1][0] + ' ' + (P.t + ih) + ' L' + pts[0][0] + ' ' + (P.t + ih) + ' Z"/>';
    svg += '<path class="line2" d="' + path + '"/>';
    var step = Math.max(1, Math.ceil(n / 7));
    data.forEach(function (d, i) {
      if (i % step === 0 || i === n - 1) svg += '<text class="axis" x="' + x(i) + '" y="' + (H - 7) + '" text-anchor="' + (i === 0 ? 'start' : (i === n - 1 ? 'end' : 'middle')) + '">' + esc(d.label) + '</text>';
    });
    var peak = 0; data.forEach(function (d, i) { if ((d.orders || 0) > (data[peak].orders || 0)) peak = i; });
    if (data[peak].orders) svg += '<circle class="dot" r="5" cx="' + pts[peak][0] + '" cy="' + pts[peak][1] + '"><title>' + esc(data[peak].label + ': ' + data[peak].orders) + '</title></circle>';
    el.innerHTML = svg + '</svg>';
  });

  /* ---------- Auto-refresh pending payment page ---------- */
  var poll = $('[data-poll]');
  if (poll) setTimeout(function () { location.reload(); }, parseInt(poll.dataset.poll, 10) || 15000);
})();

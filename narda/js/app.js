/* Narda — ilova interfeysi */
(function () {
  'use strict';
  const N = window.Narda, AI = window.NardaAI, { T, LESSONS } = window.NardaI18n;
  const W = N.W, B = N.B;
  const $ = (sel, el) => (el || document).querySelector(sel);

  // ---------- saqlash ----------
  const store = {
    get(k, d) { try { const v = localStorage.getItem('narda.' + k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('narda.' + k, JSON.stringify(v)); } catch (e) { /* to'la */ } },
    del(k) { try { localStorage.removeItem('narda.' + k); } catch (e) { /* */ } }
  };
  const defaultLang = (navigator.language || '').toLowerCase().startsWith('uz') ? 'uz' : (navigator.language || '').toLowerCase().startsWith('en') ? 'en' : 'uz';
  const S = Object.assign({ lang: defaultLang, autoRoll: false, vibrate: true, coach: true, hints: true, showProb: true, arrows: false }, store.get('settings', {}));
  const P = Object.assign({ name: '', rating: 0, games: 0, wins: 0, losses: 0, log: [] }, store.get('profile', {}));
  let isAdmin = store.get('adminOn', false) && !!store.get('pin', null);
  const saveS = () => store.set('settings', S);
  const saveP = () => store.set('profile', P);

  function t(k, vars) {
    let s = (T[S.lang] && T[S.lang][k] !== undefined) ? T[S.lang][k] : (T.uz[k] !== undefined ? T.uz[k] : k);
    if (vars && typeof s === 'string') for (const x in vars) s = s.split('{' + x + '}').join(vars[x]);
    return s;
  }
  function esc(s) { return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
  function rankName(r) { const th = [0, 100, 300, 600, 1000]; let i = 0; while (i + 1 < th.length && r >= th[i + 1]) i++; return t('ranks')[i]; }
  function vib(ms) { if (S.vibrate && navigator.vibrate) try { navigator.vibrate(ms); } catch (e) { /* */ } }

  async function hashPin(pin) {
    const data = 'narda-salt:' + pin;
    if (window.crypto && crypto.subtle && window.isSecureContext) {
      const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(data));
      return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
    }
    let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
    for (let i = 0; i < data.length; i++) { const c = data.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); }
    return 'f' + ((h1 >>> 0).toString(16)) + ((h2 >>> 0).toString(16));
  }

  // ---------- ekranlar ----------
  const app = $('#app');
  let screen = 'home';
  function show(name, arg) { screen = name; window.scrollTo(0, 0); SCREENS[name](arg); }

  function toast(msg, ms) {
    const el = $('#toast');
    el.innerHTML = msg; el.classList.add('show');
    clearTimeout(toast._t); toast._t = setTimeout(() => el.classList.remove('show'), ms || 2200);
  }

  function modal(html, onMount) {
    const m = $('#modal');
    m.innerHTML = '<div class="modal-box">' + html + '</div>';
    m.classList.add('show');
    m.onclick = e => { if (e.target === m) closeModal(); };
    if (onMount) onMount(m);
  }
  function closeModal() { const m = $('#modal'); m.classList.remove('show'); m.innerHTML = ''; }

  const SCREENS = {
    home() {
      const saved = store.get('game', null);
      app.innerHTML = `
        <div class="home">
          <div class="logo">${diceSvg(6, 44, true)} ${diceSvg(5, 44, true)}</div>
          <h1>${t('appName')}</h1>
          <div class="card profile" data-go="stats">
            <div><div class="muted small">${esc(P.name || t('you'))}${isAdmin ? ' · <span class="badge">ADMIN</span>' : ''}</div>
              <div class="big">${P.rating} <span class="small muted">${t('points')}</span></div>
              <div class="small gold">${rankName(P.rating)}</div></div>
            <div class="wl"><span class="g">${P.wins}</span> / <span class="r">${P.losses}</span></div>
          </div>
          ${saved ? `<button class="btn primary" data-act="resume">▶ ${t('resume')}</button>` : ''}
          <button class="btn ${saved ? '' : 'primary'}" data-go="setup">＋ ${t('newGame')}</button>
          <button class="btn" data-go="learn">🎓 ${t('learn')}${isAdmin ? '' : ' 🔒'}</button>
          <button class="btn" data-go="stats">🏆 ${t('rating')}</button>
          <button class="btn" data-go="settings">⚙️ ${t('settings')}</button>
          <div class="langs">${langButtons()}</div>
        </div>`;
      bindCommon();
      const r = $('[data-act="resume"]');
      if (r) r.onclick = () => resumeGame();
    },

    setup() {
      const c = store.get('lastSetup', { v: 'short', opp: 'cpu', level: 'easy', rated: false });
      app.innerHTML = `
        ${topbar(t('newGame'))}
        <div class="page">
          <h3>${t('variant')}</h3>
          <div class="choices" data-k="v">
            ${choice('short', t('vShort'), t('vShortD'), c.v)}${choice('long', t('vLong'), t('vLongD'), c.v)}
          </div>
          <h3>${t('opponent')}</h3>
          <div class="choices" data-k="opp">
            ${choice('cpu', '🤖 ' + t('cpu'), '', c.opp)}${choice('human', '👥 ' + t('twoP'), '', c.opp)}
          </div>
          <div class="choices row3" data-k="level" ${c.opp === 'human' ? 'hidden' : ''}>
            ${choice('easy', t('easy'), '', c.level)}${choice('medium', t('medium'), '', c.level)}${choice('hard', t('hard'), '', c.level)}
          </div>
          <h3>${t('mode')}</h3>
          <div class="choices" data-k="rated">
            ${choice('true', '🏆 ' + t('rated'), t('ratedD'), String(c.rated))}${choice('false', '🎓 ' + t('unrated'), t('unratedD'), String(c.rated))}
          </div>
          <button class="btn primary" id="go">${t('start')}</button>
        </div>`;
      bindCommon();
      app.querySelectorAll('.choices').forEach(g => {
        g.onclick = e => {
          const b = e.target.closest('.choice'); if (!b) return;
          const k = g.dataset.k; let v = b.dataset.v;
          if (k === 'rated') v = v === 'true';
          c[k] = v;
          g.querySelectorAll('.choice').forEach(x => x.classList.toggle('on', x === b));
          if (k === 'opp') {
            $('[data-k="level"]').hidden = v === 'human';
            if (v === 'human') { c.rated = false; app.querySelectorAll('[data-k="rated"] .choice').forEach(x => x.classList.toggle('on', x.dataset.v === 'false')); }
          }
          if (k === 'rated' && v && c.opp === 'human') {
            c.opp = 'cpu'; $('[data-k="level"]').hidden = false;
            app.querySelectorAll('[data-k="opp"] .choice').forEach(x => x.classList.toggle('on', x.dataset.v === 'cpu'));
          }
        };
      });
      $('#go').onclick = () => { store.set('lastSetup', c); startGame(c); };
    },

    stats() {
      const log = (P.log || []).slice(-15).reverse();
      app.innerHTML = `
        ${topbar(t('rating'))}
        <div class="page">
          <div class="card center">
            <div class="big">${P.rating}</div><div class="gold">${rankName(P.rating)}</div>
            <div class="ranks">${[0, 100, 300, 600, 1000].map((x, i) => `<span class="${P.rating >= x ? 'on' : ''}">${t('ranks')[i]}<br><b>${x}</b></span>`).join('')}</div>
          </div>
          <div class="grid3">
            <div class="card center"><div class="big">${P.games}</div><div class="small muted">${t('games')}</div></div>
            <div class="card center"><div class="big g">${P.wins}</div><div class="small muted">${t('winsL')}</div></div>
            <div class="card center"><div class="big r">${P.losses}</div><div class="small muted">${t('lossL')}</div></div>
          </div>
          <div class="card">${log.length ? log.map(l => `<div class="logrow"><span>${l.win ? '✅' : '❌'} ${l.v === 'long' ? t('vLong') : t('vShort')} · ${t(l.level)}</span><b class="${l.d >= 0 ? 'g' : 'r'}">${l.d >= 0 ? '+' : ''}${l.d}</b></div>`).join('') : `<div class="muted small center">—</div>`}</div>
          ${isAdmin ? `<button class="btn danger" id="reset">${t('resetRating')}</button>` : ''}
        </div>`;
      bindCommon();
      const r = $('#reset');
      if (r) r.onclick = () => { if (confirm(t('confirmReset'))) { Object.assign(P, { rating: 0, games: 0, wins: 0, losses: 0, log: [] }); saveP(); show('stats'); } };
    },

    settings() {
      app.innerHTML = `
        ${topbar(t('settings'))}
        <div class="page">
          <label class="field">${t('name')}<input id="nm" maxlength="24" value="${esc(P.name)}"></label>
          <div class="field">${t('lang')}<div class="langs">${langButtons()}</div></div>
          ${toggle('autoRoll', t('autoRoll'))}${toggle('vibrate', t('sound'))}${toggle('arrows', '➜ ' + t('arrows'))}
          <h3>${t('admin')}</h3>
          ${isAdmin ? `
            <div class="card"><div class="gold">✔ ${t('adminOn')}</div></div>
            ${toggle('coach', t('coach'))}${toggle('hints', '💡 ' + t('hints'))}${toggle('showProb', t('showProb'))}
            <button class="btn" id="chpin">🔑 ${t('changePin')}</button>
            <button class="btn" id="logout">🚪 ${t('logout')}</button>`
          : `<button class="btn" id="adm">🔐 ${t('adminTitle')}</button>`}
          <h3>${t('rules')}</h3>
          <div class="card small">${S.lang === 'uz'
            ? 'Qisqa narda: toshlar qarama-qarshi yuradi, ochiq (yolg\'iz) toshni urish mumkin. Uzun narda: ikkala tomon bir yo\'nalishda, urish yo\'q, boshdan har yurishda 1 tosh. Ikkalasida ham maqsad — hamma toshni uyga olib kelib, birinchi bo\'lib chiqarish.'
            : 'Short narda: checkers move in opposite directions, single checkers can be hit. Long narda: both move the same way, no hitting, one checker leaves the head per turn. In both, the goal is to bring all checkers home and bear them off first.'}</div>
          <h3>${t('install')}</h3>
          <div class="card small">${t('installHint')}</div>
          <button class="btn" id="inst" hidden>📲 ${t('install')}</button>
        </div>`;
      bindCommon();
      $('#nm').onchange = e => { P.name = e.target.value.trim(); saveP(); };
      app.querySelectorAll('[data-tg]').forEach(el => el.onchange = () => { S[el.dataset.tg] = el.checked; saveS(); });
      const adm = $('#adm'); if (adm) adm.onclick = adminLogin;
      const lo = $('#logout'); if (lo) lo.onclick = () => { isAdmin = false; store.set('adminOn', false); show('settings'); };
      const cp = $('#chpin'); if (cp) cp.onclick = () => setPin(true);
      const inst = $('#inst');
      if (deferredInstall) { inst.hidden = false; inst.onclick = () => { deferredInstall.prompt(); deferredInstall = null; inst.hidden = true; }; }
    },

    learn(i) {
      if (!isAdmin) {
        app.innerHTML = `${topbar(t('learn'))}<div class="page"><div class="card center">🔒<br>${t('adminOnly')}</div>
          <button class="btn primary" id="adm">🔐 ${t('adminTitle')}</button></div>`;
        bindCommon();
        $('#adm').onclick = adminLogin;
        return;
      }
      i = i || 0;
      const L = LESSONS[i], txt = L[S.lang] || L.uz;
      app.innerHTML = `
        ${topbar(t('lessons'))}
        <div class="page lesson">
          <div class="muted small">${t('lessonOf', { a: i + 1, b: LESSONS.length })}</div>
          <h2>${txt[0]}</h2>
          <div class="board-wrap">${lessonBoard(L)}</div>
          <div class="card text">${txt[1]}</div>
          <div class="row">
            <button class="btn" id="prev" ${i === 0 ? 'disabled' : ''}>← ${t('prev')}</button>
            ${i < LESSONS.length - 1 ? `<button class="btn primary" id="next">${t('next')} →</button>` : `<button class="btn primary" id="prac">🎓 ${t('practice')}</button>`}
          </div>
          <div class="dots">${LESSONS.map((_, k) => `<span class="${k === i ? 'on' : ''}" data-l="${k}"></span>`).join('')}</div>
        </div>`;
      bindCommon();
      $('#prev').onclick = () => show('learn', i - 1);
      const nx = $('#next'); if (nx) nx.onclick = () => show('learn', i + 1);
      const pr = $('#prac'); if (pr) pr.onclick = () => startGame({ v: 'short', opp: 'cpu', level: 'easy', rated: false });
      app.querySelectorAll('[data-l]').forEach(d => d.onclick = () => show('learn', +d.dataset.l));
    },

    game() { renderGameScreen(); }
  };

  function topbar(title, extra) {
    return `<div class="topbar"><button class="icon" data-go="home" aria-label="${t('back')}">←</button><div class="title">${title}</div>${extra || '<span class="icon"></span>'}</div>`;
  }
  function choice(v, title, desc, cur) {
    return `<button class="choice ${String(v) === String(cur) ? 'on' : ''}" data-v="${v}"><b>${title}</b>${desc ? `<span>${desc}</span>` : ''}</button>`;
  }
  function toggle(k, label) {
    return `<label class="toggle"><span>${label}</span><input type="checkbox" data-tg="${k}" ${S[k] ? 'checked' : ''}><i></i></label>`;
  }
  function langButtons() {
    return ['uz', 'en'].map(l => `<button class="lang ${S.lang === l ? 'on' : ''}" data-lang="${l}">${l === 'uz' ? '🇺🇿 O\'zbekcha' : '🇬🇧 English'}</button>`).join('');
  }
  function bindCommon() {
    app.querySelectorAll('[data-go]').forEach(el => el.onclick = () => show(el.dataset.go));
    app.querySelectorAll('[data-lang]').forEach(el => el.onclick = () => { S.lang = el.dataset.lang; saveS(); document.documentElement.lang = S.lang; show(screen); });
  }

  // ---------- admin ----------
  function adminLogin() {
    const has = !!store.get('pin', null);
    if (!has) return setPin(false);
    modal(`<h3>🔐 ${t('adminTitle')}</h3><p class="small muted">${t('enterPin')}</p>
      <input id="pin" type="password" inputmode="numeric" autocomplete="off" maxlength="12">
      <div class="err" id="perr"></div>
      <button class="btn primary" id="pok">${t('enter')}</button>`, m => {
      const inp = $('#pin', m); inp.focus();
      const go = async () => {
        if (await hashPin(inp.value) === store.get('pin')) { isAdmin = true; store.set('adminOn', true); closeModal(); show(screen); toast('✔ ' + t('adminOn')); }
        else { $('#perr', m).textContent = t('wrongPin'); inp.value = ''; vib(80); }
      };
      $('#pok', m).onclick = go;
      inp.onkeydown = e => { if (e.key === 'Enter') go(); };
    });
  }
  function setPin(change) {
    modal(`<h3>🔑 ${change ? t('changePin') : t('adminTitle')}</h3><p class="small muted">${t('setPin')}</p>
      <input id="pin" type="password" inputmode="numeric" autocomplete="new-password" maxlength="12">
      <div class="err" id="perr"></div>
      <button class="btn primary" id="pok">OK</button>`, m => {
      const inp = $('#pin', m); inp.focus();
      $('#pok', m).onclick = async () => {
        if (!/^\d{4,12}$/.test(inp.value)) { $('#perr', m).textContent = t('setPin'); return; }
        store.set('pin', await hashPin(inp.value)); isAdmin = true; store.set('adminOn', true);
        closeModal(); show(screen); toast('✔ ' + t('adminOn'));
      };
    });
  }

  // ---------- doska (SVG) ----------
  const BW = 1000, BH = 720, PW = 66, R = 29;
  const colX = c => (c < 6 ? 20 + c * PW : 484 + (c - 6) * PW);
  function absCol(a) { return a >= 13 ? { c: a - 13, top: true } : { c: 12 - a, top: false }; }
  function slotXY(a, i, n) {
    const { c, top } = absCol(a);
    const sp = n > 5 ? Math.min(56, 228 / (n - 1)) : 56;
    const x = colX(c) + PW / 2;
    return { x, y: top ? 30 + R + i * sp : 690 - R - i * sp };
  }
  function barXY(pl, i) { return { x: 450, y: pl === W ? 300 - i * 50 : 420 + i * 50 }; }
  function trayXY(pl, n) { return { x: 940, y: pl === W ? 690 - n * 13 - 10 : 30 + n * 13 + 10 }; }

  function pointXY(s, pl, rel, next) {
    // nisbiy nuqtadagi eng ustki tosh (yoki keyingi bo'sh joy) koordinatasi
    if (rel === 25) return barXY(pl, Math.min(3, Math.max(0, s.pos[pl][25] - (next ? 0 : 1))));
    if (rel === 0) return trayXY(pl, s.pos[pl][0]);
    const a = N.relToAbs(s.v, pl, rel);
    const n = s.pos[pl][rel];
    const idx = next ? n : Math.max(0, n - 1);
    return slotXY(a, idx, Math.max(n + (next ? 1 : 0), 1));
  }

  function diceSvg(v, size, standalone, used) {
    const p = { 1: [[2, 2]], 2: [[1, 1], [3, 3]], 3: [[1, 1], [2, 2], [3, 3]], 4: [[1, 1], [3, 1], [1, 3], [3, 3]], 5: [[1, 1], [3, 1], [2, 2], [1, 3], [3, 3]], 6: [[1, 1], [3, 1], [1, 2], [3, 2], [1, 3], [3, 3]] }[v];
    const inner = `<rect x="1" y="1" width="38" height="38" rx="8" fill="${used ? '#bfb5a3' : '#fffaf0'}" stroke="#6b4a2b" stroke-width="2"/>` +
      p.map(([x, y]) => `<circle cx="${x * 10}" cy="${y * 10}" r="3.8" fill="${used ? '#8a7d68' : '#2b1a0e'}"/>`).join('');
    return standalone ? `<svg width="${size}" height="${size}" viewBox="0 0 40 40">${inner}</svg>` : inner;
  }

  function checker(x, y, pl, extra) {
    const fill = pl === W ? 'url(#gw)' : 'url(#gb)';
    return `<g ${extra || ''}><circle cx="${x}" cy="${y}" r="${R}" fill="${fill}" stroke="${pl === W ? '#9c8b70' : '#000'}" stroke-width="2"/>
      <circle cx="${x}" cy="${y}" r="${R - 9}" fill="none" stroke="${pl === W ? '#c9b99c' : '#4a3a30'}" stroke-width="2"/></g>`;
  }

  function pathArrows(v) {
    // Yurish yo'nalishi (strelka): oq — oltin, qora — qizil
    const mk = (id, col) => `<marker id="${id}" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="${col}"/></marker>`;
    const wPath = `M860,325 L60,325 Q20,360 60,395 L870,395 L925,630`;
    const bPath = v === 'short' ? `M860,375 L60,375 Q20,360 60,345 L870,345 L925,90` : `M60,375 L860,375 Q900,360 860,345 L60,345`;
    return `<defs>${mk('aw', '#ffd34d')}${mk('ab', '#ff5a4d')}</defs>
      <path d="${wPath}" fill="none" stroke="#ffd34d" stroke-width="6" stroke-dasharray="18 10" marker-end="url(#aw)" opacity=".9"/>
      <path d="${bPath}" fill="none" stroke="#ff5a4d" stroke-width="6" stroke-dasharray="18 10" marker-end="url(#ab)" opacity=".9"/>`;
  }

  function moveArrow(from, to, color, w) {
    const mx = (from.x + to.x) / 2, my = (from.y + to.y) / 2;
    const dx = to.x - from.x, dy = to.y - from.y, len = Math.hypot(dx, dy) || 1;
    const cx = mx - dy / len * Math.min(80, len * 0.25), cy = my + dx / len * Math.min(80, len * 0.25);
    const id = 'm' + color.replace('#', '');
    return `<defs><marker id="${id}" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="4" markerHeight="4" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="${color}"/></marker></defs>
      <path d="M${from.x},${from.y} Q${cx},${cy} ${to.x},${to.y}" fill="none" stroke="${color}" stroke-width="${w || 8}" stroke-linecap="round" marker-end="url(#${id})" opacity=".92"/>`;
  }

  // steps -> strelkalar (ketma-ket holatlar orqali)
  function stepsArrows(s, pl, steps, color, w) {
    let st = s, out = '';
    for (const step of steps) {
      const from = pointXY(st, pl, step.from, false);
      const to = pointXY(st, pl, step.to, true);
      out += moveArrow(from, to, color, w);
      st = N.apply(st, pl, step);
    }
    return out;
  }

  function renderBoard(s, o) {
    o = o || {};
    let h = `<svg class="board" viewBox="0 0 ${BW} ${BH}" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <radialGradient id="gw" cx="40%" cy="35%"><stop offset="0" stop-color="#fffdf6"/><stop offset="1" stop-color="#e2d6bf"/></radialGradient>
        <radialGradient id="gb" cx="40%" cy="35%"><stop offset="0" stop-color="#5a4639"/><stop offset="1" stop-color="#140c08"/></radialGradient>
        <linearGradient id="wood" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7a4a26"/><stop offset="1" stop-color="#4f2c14"/></linearGradient>
      </defs>
      <rect x="0" y="0" width="${BW}" height="${BH}" rx="18" fill="url(#wood)"/>
      <rect x="14" y="24" width="408" height="672" rx="6" fill="#e9d3a6"/>
      <rect x="478" y="24" width="408" height="672" rx="6" fill="#e9d3a6"/>
      <rect x="892" y="24" width="96" height="672" rx="8" fill="#3b2110" stroke="#2a170a"/>
      <line x1="896" y1="360" x2="984" y2="360" stroke="#6b4a2b" stroke-width="2"/>`;
    for (let c = 0; c < 12; c++) {
      const x = colX(c), dark = c % 2 === 0;
      h += `<path d="M${x},30 L${x + PW / 2},300 L${x + PW},30 z" fill="${dark ? '#8c3b22' : '#3d5a48'}"/>`;
      h += `<path d="M${x},690 L${x + PW / 2},420 L${x + PW},690 z" fill="${dark ? '#3d5a48' : '#8c3b22'}"/>`;
    }
    // nuqta raqamlari (joriy o'yinchi nuqtai nazaridan)
    const viewPl = o.viewPl === undefined ? W : o.viewPl;
    for (let a = 1; a <= 24; a++) {
      const { c, top } = absCol(a);
      const rel = N.absToRel(s.v, viewPl, a);
      h += `<text x="${colX(c) + PW / 2}" y="${top ? 19 : 712}" class="pn">${rel}</text>`;
    }
    if (o.pathArrows) h += pathArrows(s.v);
    // tanlash/yo'nalish belgilari
    const tg = o.targets || [], src = o.sources || [];
    for (let a = 1; a <= 24; a++) {
      const w = s.pos[W][N.absToRel(s.v, W, a)], b = s.pos[B][N.absToRel(s.v, B, a)];
      const pl = w ? W : B, n = w || b;
      const relCur = o.pl !== undefined ? N.absToRel(s.v, o.pl, a) : -1;
      for (let i = 0; i < n; i++) {
        const { x, y } = slotXY(a, i, n);
        h += checker(x, y, pl);
      }
      if (n > 5) {
        const { x, y } = slotXY(a, n - 1, n);
        h += `<text x="${x}" y="${y + 9}" class="cnt ${pl === W ? 'dk' : ''}">${n}</text>`;
      }
      if (n && o.pl === pl && src.includes(relCur)) {
        const { x, y } = slotXY(a, n - 1, n);
        h += `<circle cx="${x}" cy="${y}" r="${R + 2}" class="${o.selected === relCur ? 'sel' : 'src'}"/>`;
      }
      if (tg.includes(relCur)) {
        const { x, y } = slotXY(a, n, n + 1);
        h += `<circle cx="${x}" cy="${y}" r="${R - 4}" class="tgt"/>`;
      }
    }
    // bar
    for (const pl of [W, B]) {
      const n = s.pos[pl][25];
      for (let i = 0; i < n; i++) { const { x, y } = barXY(pl, Math.min(i, 3)); h += checker(x, y, pl); }
      if (n > 1) { const { x, y } = barXY(pl, Math.min(n - 1, 3)); h += `<text x="${x}" y="${y + 9}" class="cnt ${pl === W ? 'dk' : ''}">${n}</text>`; }
      if (n && o.pl === pl && src.includes(25)) { const { x, y } = barXY(pl, Math.min(n - 1, 3)); h += `<circle cx="${x}" cy="${y}" r="${R + 2}" class="${o.selected === 25 ? 'sel' : 'src'}"/>`; }
      // chiqarilgan toshlar
      const off = s.pos[pl][0];
      for (let i = 0; i < off; i++) {
        const y = pl === W ? 682 - i * 13 : 32 + i * 13;
        h += `<rect x="904" y="${y - 4}" width="72" height="11" rx="4" fill="${pl === W ? '#efe4cf' : '#1f140d'}" stroke="${pl === W ? '#9c8b70' : '#000'}"/>`;
      }
    }
    if (tg.includes(0)) h += `<rect x="896" y="${o.pl === W ? 364 : 28}" width="88" height="328" rx="8" class="tgtTray"/>`;
    // zarlar
    if (o.dice && o.dice.length) {
      const right = o.dicePl === B ? false : true, cx0 = right ? 620 : 150, y = 332;
      o.dice.forEach((d, i) => {
        h += `<g transform="translate(${cx0 + i * 70},${y}) scale(1.4)" class="${o.diceRoll ? 'rolling' : ''}">${diceSvg(d.v, 0, false, d.used)}</g>`;
      });
    }
    if (o.lastArrows) h += o.lastArrows;
    if (o.hintArrows) h += o.hintArrows;
    // bosish zonalari
    if (o.clickable) {
      for (let a = 1; a <= 24; a++) {
        const { c, top } = absCol(a);
        h += `<rect class="hit" data-a="${a}" x="${colX(c)}" y="${top ? 24 : 360}" width="${PW}" height="336" fill="transparent"/>`;
      }
      h += `<rect class="hit" data-a="bar" x="422" y="24" width="56" height="672" fill="transparent"/>`;
      h += `<rect class="hit" data-a="off" x="892" y="24" width="96" height="672" fill="transparent"/>`;
    }
    h += `<text x="450" y="366" class="barlbl">${t('bar')}</text></svg>`;
    return h;
  }

  function lessonBoard(L) {
    const s = N.newGame(L.v);
    const set = (pl, obj) => { s.pos[pl].fill(0); for (const k in obj) s.pos[pl][k] = obj[k]; };
    if (L.setup === 'blot') { s.pos[B][13] = 4; s.pos[B][16] = 1; }
    if (L.setup === 'bearoff') { set(W, { 6: 3, 5: 3, 4: 3, 3: 2, 2: 2, 1: 2 }); set(B, { 6: 5, 5: 5, 4: 5 }); }
    if (L.setup === 'prime') { set(W, { 13: 3, 8: 2, 7: 2, 6: 3, 5: 2, 4: 2, 3: 1 }); set(B, { 24: 2, 13: 5, 8: 3, 6: 5 }); }
    if (L.setup === 'longmid') { set(W, { 24: 9, 19: 1, 17: 2, 16: 1, 15: 1, 14: 1 }); set(B, { 24: 10, 20: 1, 18: 2, 15: 2 }); }
    let arrows = '';
    if (L.arrows) {
      let st = s;
      for (const [pl, f, to] of L.arrows) {
        const hit = st.v === 'short' && to > 0 && N.oppCountAt(st, pl, to) === 1;
        const step = { from: f, to, die: f - to, hit };
        arrows += moveArrow(pointXY(st, pl, f, false), pointXY(st, pl, to, true), '#22c55e', 9);
        st = N.apply(st, pl, step);
      }
    }
    return renderBoard(s, { pathArrows: L.arrowsMode === 'path', hintArrows: arrows });
  }

  // ---------- o'yin ----------
  let G = null;
  const rnd = () => 1 + Math.floor(Math.random() * 6);

  function isHumanTurn() { return G && (G.opp === 'human' || G.s.turn === W); }
  function coachOn() { return isAdmin && G && !G.rated; }

  function startGame(c) {
    G = { v: c.v, opp: c.opp, level: c.level, rated: !!c.rated, s: N.newGame(c.v), phase: 'opening',
      dice: [], rem: [], need: 0, forceDie: 0, hist: [], turnState: null, selected: null, coachMsg: null,
      lastArrows: '', hintArrows: '', status: '', over: null, id: Date.now() };
    store.del('game');
    show('game');
    opening();
  }

  function saveGame() {
    if (!G || G.over) { store.del('game'); return; }
    // yurish o'rtasida bo'lsa — yurish boshidagi holat saqlanadi
    store.set('game', { v: G.v, opp: G.opp, level: G.level, rated: G.rated, s: G.turnState || G.s, id: G.id });
  }

  function resumeGame() {
    const g = store.get('game', null);
    if (!g) return show('home');
    G = Object.assign({ phase: 'roll', dice: [], rem: [], need: 0, forceDie: 0, hist: [], played: [], turnState: null, selected: null,
      coachMsg: null, lastArrows: '', hintArrows: '', status: '', over: null }, g);
    show('game');
    nextTurn();
  }

  function opening() {
    let a, b;
    do { a = rnd(); b = rnd(); } while (a === b);
    G.dice = [{ v: a, used: false }, { v: b, used: false }];
    const first = a > b ? W : B;
    const nameA = G.opp === 'cpu' ? t('you') : t('white');
    const nameB = G.opp === 'cpu' ? t('cpu') : t('black');
    G.status = t('opening', { a: nameA + ' ' + a, b: nameB + ' ' + b }).replace(/ {2,}/g, ' ');
    G.diceRoll = true; vib(25);
    renderGame();
    setTimeout(() => {
      G.diceRoll = false;
      G.status = G.opp === 'cpu' ? (first === W ? t('youStart') : t('cpuStarts')) : t('turnOf', { p: first === W ? t('white') : t('black') });
      G.s.turn = first;
      renderGame();
      setTimeout(() => {
        if (G.v === 'short') beginTurn(first, a, b);
        else nextTurn();
      }, 1100);
    }, 1300);
  }

  function nextTurn() {
    if (!G || G.over) return;
    G.phase = 'roll'; G.selected = null; G.hintArrows = ''; G.dice = [];
    const pl = G.s.turn;
    if (!isHumanTurn()) { G.status = t('cpuTurn'); renderGame(); setTimeout(() => rollFor(pl), 600); return; }
    G.status = G.opp === 'human' ? t('turnOf', { p: pl === W ? t('white') : t('black') }) + ' — ' + t('roll').toLowerCase() : t('yourTurn');
    renderGame();
    saveGame();
    if (S.autoRoll) setTimeout(() => { if (G && G.phase === 'roll' && G.s.turn === pl) rollFor(pl); }, 500);
  }

  function rollFor(pl) {
    const a = rnd(), b = rnd();
    G.dice = [{ v: a, used: false }, { v: b, used: false }];
    G.diceRoll = true; vib(25);
    renderGame();
    setTimeout(() => { if (G) { G.diceRoll = false; beginTurn(pl, a, b); } }, 650);
  }

  function beginTurn(pl, a, b) {
    const tt = N.startTurn(G.s, pl, a, b);
    G.s = tt.state; G.turnState = tt.state; G.rem = tt.dice.slice(); G.need = tt.total; G.forceDie = tt.forceDie;
    G.diceVals = [a, b];
    G.dice = (a === b ? [a, a, a, a] : [a, b]).map(v => ({ v, used: false }));
    G.hist = []; G.played = []; G.selected = null; G.hintArrows = '';
    if (G.need === 0) {
      G.phase = 'pass'; G.status = t('noMoves'); renderGame();
      setTimeout(() => finishTurn(true), 1500);
      return;
    }
    if (!isHumanTurn()) {
      G.phase = 'cpu'; renderGame();
      setTimeout(() => cpuPlay(pl), 350);
      return;
    }
    G.phase = 'move';
    updateMoveStatus();
    renderGame();
  }

  function updateMoveStatus() {
    G.status = G.need > 0 ? (G.selected === null ? t('pickChecker', { n: G.need }) : t('pickTarget')) : t('finished');
  }

  function markDiceUsed() {
    const used = G.diceVals[0] === G.diceVals[1] ? [G.diceVals[0], G.diceVals[0], G.diceVals[0], G.diceVals[0]] : G.diceVals.slice();
    const rem = G.rem.slice();
    G.dice = used.map(v => { const i = rem.indexOf(v); if (i >= 0) { rem.splice(i, 1); return { v, used: false }; } return { v, used: true }; });
  }

  function doStep(st) {
    const pl = G.s.turn;
    G.hist.push({ s: G.s, rem: G.rem, need: G.need, played: G.played });
    G.s = N.apply(G.s, pl, st);
    G.rem = N.removeOne(G.rem, st.die);
    G.need--;
    G.played = G.played.concat([st]);
    G.selected = null; G.hintArrows = ''; G.lastArrows = '';
    markDiceUsed();
    vib(12);
    if (N.winner(G.s) >= 0) { gameOver(N.winner(G.s)); return; }
    if (G.need === 0) G.phase = 'confirm';
    updateMoveStatus();
    renderGame();
  }

  function undo() {
    if (!G.hist.length) return;
    const h = G.hist.pop();
    G.s = h.s; G.rem = h.rem; G.need = h.need; G.played = h.played;
    G.phase = 'move'; G.selected = null; G.hintArrows = '';
    markDiceUsed(); updateMoveStatus(); renderGame();
  }

  function finishTurn(passed) {
    const pl = G.s.turn;
    if (!passed && isHumanTurn() && coachOn() && S.coach && G.opp === 'cpu') coachReview(pl);
    if (!passed && G.opp === 'human') G.lastArrows = '';
    G.s = N.endTurn(G.s, pl);
    G.turnState = null;
    nextTurn();
  }

  function cpuPlay(pl) {
    const best = AI.chooseMove(G.s, pl, G.rem, G.forceDie, G.level);
    if (!best) { finishTurn(true); return; }
    const start = G.s;
    let i = 0;
    const stepAnim = () => {
      if (!G || G.over) return;
      if (i >= best.steps.length) {
        G.lastArrows = stepsArrows(start, pl, best.steps, '#ff6b5a', 6);
        setTimeout(() => finishTurn(false), 350);
        return;
      }
      const st = best.steps[i++];
      G.s = N.apply(G.s, pl, st);
      G.rem = N.removeOne(G.rem, st.die);
      markDiceUsed();
      renderGame();
      if (N.winner(G.s) >= 0) { setTimeout(() => gameOver(N.winner(G.s)), 400); return; }
      setTimeout(stepAnim, 520);
    };
    setTimeout(stepAnim, 300);
  }

  function coachReview(pl) {
    const ranked = AI.rankMoves(G.turnState, pl, N.diceList(G.diceVals[0], G.diceVals[1]), G.forceDie);
    if (!ranked.length) return;
    const myKey = N.key(G.s);
    const mine = ranked.find(q => N.key(q.state) === myKey) || { score: AI.evaluate(G.s, pl), state: G.s };
    const best = ranked[0], diff = best.score - mine.score;
    let cls, msg;
    if (diff < 0.6) { cls = 'best'; msg = t('coachBest'); }
    else if (diff < 4) { cls = 'good'; msg = t('coachGood'); }
    else if (diff < 10) { cls = 'ok'; msg = t('coachOk'); }
    else { cls = 'bad'; msg = t('coachBad'); }
    let extra = '';
    if (cls === 'best') {
      const d = AI.describe(G.turnState, pl, G.s).map(k => t('d_' + k));
      if (d.length) extra = '<div class="small">' + d.join(', ') + '</div>';
    } else {
      const rs = AI.reasons(G.turnState, pl, best.state, G.s).map(k => t('r_' + k));
      extra = `<div class="small">${t('coachBetter', { m: '<b class="mono">' + N.notation(best.steps) + '</b>' })}<br>${t('coachWhy', { r: rs.join('; ') })}</div>`;
      G.coachBest = { start: G.turnState, steps: best.steps };
    }
    G.coachMsg = { cls, html: `<b>${msg}</b>${extra}`, show: cls !== 'best' };
    if (cls === 'best') G.coachBest = null;
  }

  function showHint() {
    if (!G || G.rated) { toast(t('noHintRated')); return; }
    if (G.phase !== 'move' && G.phase !== 'confirm') { toast(t('noHintNow')); return; }
    const pl = G.s.turn;
    const ranked = AI.rankMoves(G.s, pl, G.rem, G.played.length ? 0 : G.forceDie);
    if (!ranked.length || G.need === 0) { toast(t('finished')); return; }
    const top = ranked.slice(0, 3);
    G.hintArrows = stepsArrows(G.s, pl, top[0].steps, '#22c55e', 9);
    renderGame();
    const rows = top.map((q, i) => {
      const d = AI.describe(G.s, pl, q.state).map(k => t('d_' + k));
      const why = i === 0 ? '' : AI.reasons(G.s, pl, top[0].state, q.state).map(k => t('r_' + k));
      const pct = Math.round(AI.winProb(q.score) * 100);
      return `<div class="hintrow ${i === 0 ? 'top' : ''}"><div><b>${i + 1}.</b> <span class="mono">${N.notation(q.steps)}</span>
        ${d.length ? `<div class="small g">${d.join(', ')}</div>` : ''}
        ${i > 0 && why.length ? `<div class="small muted">#1: ${why.join('; ')}</div>` : ''}</div>
        ${S.showProb ? `<div class="pct">${pct}%</div>` : ''}</div>`;
    }).join('');
    modal(`<h3>💡 ${t('hintTitle')}</h3><p class="small muted">${t('hintFor')}</p>${rows}<button class="btn primary" id="hok">OK</button>`,
      m => { $('#hok', m).onclick = closeModal; });
  }

  function gameOver(w, forcedPts) {
    const pts = forcedPts || N.resultPoints(G.s, w);
    G.over = { w, pts };
    G.phase = 'over';
    let d = 0;
    const humanWon = G.opp === 'cpu' ? w === W : null;
    if (G.opp === 'cpu' && G.rated) {
      const winBase = { easy: 5, medium: 10, hard: 20 }[G.level], loseBase = { easy: 8, medium: 5, hard: 3 }[G.level];
      d = humanWon ? winBase * pts : -loseBase * pts;
      const before = P.rating;
      P.rating = Math.max(0, P.rating + d); d = P.rating - before;
      P.games++; if (humanWon) P.wins++; else P.losses++;
      P.log = (P.log || []).concat([{ v: G.v, level: G.level, win: humanWon, d, at: Date.now() }]).slice(-50);
      saveP();
    }
    store.del('game');
    renderGame();
    vib([30, 60, 30]);
    const title = G.opp === 'cpu' ? (humanWon ? t('win') : t('lose')) : t('wins', { p: w === W ? t('white') : t('black') });
    const kind = pts === 3 ? t('koks') : pts === 2 ? t('mars') : t('single');
    setTimeout(() => modal(`<div class="center"><div class="bigemoji">${G.opp === 'cpu' ? (humanWon ? '🏆' : '😔') : '🏆'}</div>
      <h2>${title}</h2><div class="muted">${kind}</div>
      ${G.opp === 'cpu' && G.rated ? `<div class="big ${d >= 0 ? 'g' : 'r'}">${t('ratingChange', { d: (d >= 0 ? '+' : '') + d })}</div><div class="small">${P.rating} ${t('points')} · ${rankName(P.rating)}</div>` : ''}
      <div class="row"><button class="btn" id="om">${t('menu')}</button><button class="btn primary" id="oa">${t('again')}</button></div></div>`, m => {
      $('#om', m).onclick = () => { closeModal(); G = null; show('home'); };
      $('#oa', m).onclick = () => { closeModal(); startGame({ v: G.v, opp: G.opp, level: G.level, rated: G.rated }); };
    }), 500);
  }

  function surrender() {
    if (!G || G.over) return;
    if (!confirm(t('confirmSurrender'))) return;
    const loser = G.opp === 'cpu' ? W : G.s.turn;
    gameOver(1 - loser, 1); // taslim: raqibga oddiy g'alaba (1 ochko)
  }

  function renderGameScreen() {
    app.innerHTML = `<div class="game">
      <div class="topbar">
        <button class="icon" id="gback">←</button>
        <div class="title small" id="gtitle"></div>
        <button class="icon" id="gmenu">⋯</button>
      </div>
      <div class="infobar" id="info"></div>
      <div class="board-wrap" id="bw"></div>
      <div class="status" id="status"></div>
      <div class="coach" id="coach" hidden></div>
      <div class="controls" id="ctl"></div>
    </div>`;
    $('#gback').onclick = () => { saveGame(); G = null; show('home'); };
    $('#gmenu').onclick = () => {
      modal(`<button class="btn" id="mA">➜ ${t('arrows')}: ${S.arrows ? 'ON' : 'OFF'}</button>
        ${coachOn() ? `<button class="btn" id="mC">🎓 ${t('coach')}: ${S.coach ? 'ON' : 'OFF'}</button>` : ''}
        <button class="btn danger" id="mS">🏳 ${t('surrender')}</button>
        <button class="btn" id="mX">${t('back')}</button>`, m => {
        $('#mA', m).onclick = () => { S.arrows = !S.arrows; saveS(); closeModal(); renderGame(); };
        const mc = $('#mC', m); if (mc) mc.onclick = () => { S.coach = !S.coach; saveS(); closeModal(); };
        $('#mS', m).onclick = () => { closeModal(); surrender(); };
        $('#mX', m).onclick = closeModal;
      });
    };
    $('#bw').onclick = onBoardClick;
    renderGame();
  }

  function currentOptions() {
    if (!G || G.phase !== 'move' || !isHumanTurn()) return [];
    if (!G._optKey || G._optKey !== N.key(G.s) + G.rem.join('') + G.need) {
      G._opts = N.nextSteps(G.s, G.s.turn, G.rem, G.need, G.played.length ? 0 : G.forceDie);
      G._optKey = N.key(G.s) + G.rem.join('') + G.need;
    }
    return G._opts;
  }

  function renderGame() {
    if (screen !== 'game' || !G) return;
    const pl = G.s.turn;
    const opts = currentOptions();
    const sources = Array.from(new Set(opts.map(o => o.from)));
    const targets = G.selected !== null ? opts.filter(o => o.from === G.selected).map(o => o.to) : [];
    const humanView = isHumanTurn() && G.phase === 'move';
    $('#bw').innerHTML = renderBoard(G.s, {
      pl: humanView ? pl : undefined, sources: humanView ? sources : [], targets, selected: G.selected,
      dice: G.dice, dicePl: pl, diceRoll: G.diceRoll, pathArrows: S.arrows, lastArrows: G.lastArrows,
      hintArrows: G.hintArrows || (G.coachBest && G.showCoachBest ? stepsArrows(G.coachBest.start, W, G.coachBest.steps, '#22c55e', 8) : ''),
      clickable: humanView, viewPl: W
    });
    const lvl = G.opp === 'cpu' ? ' · ' + t(G.level) : '';
    $('#gtitle').innerHTML = `${G.v === 'long' ? t('vLong') : t('vShort')}${lvl} · ${G.rated ? '🏆 ' + t('rated') : t('unrated')}`;
    let info = `<span class="pc w">● ${G.opp === 'cpu' ? t('you') : t('white')}: ${N.pip(G.s, W)}</span>
      <span class="muted small">${t('pips')}</span>
      <span class="pc b">● ${G.opp === 'cpu' ? t('cpu') : t('black')}: ${N.pip(G.s, B)}</span>`;
    if (coachOn() && S.showProb && G.opp === 'cpu') {
      const p = Math.round(AI.winProb(AI.evaluate(G.s, W)) * 100);
      info += `<div class="prob"><div style="width:${p}%"></div><span>${t('winChance')}: ${p}%</span></div>`;
    }
    $('#info').innerHTML = info;
    $('#status').textContent = G.status || '';
    const cEl = $('#coach');
    if (G.coachMsg && coachOn()) {
      cEl.hidden = false; cEl.className = 'coach ' + G.coachMsg.cls;
      cEl.innerHTML = G.coachMsg.html + (G.coachBest ? `<button class="link" id="cshow">${G.showCoachBest ? '✕' : '👁'}</button>` : '');
      const cs = $('#cshow'); if (cs) cs.onclick = () => { G.showCoachBest = !G.showCoachBest; renderGame(); };
    } else cEl.hidden = true;
    // tugmalar
    let ctl = '';
    if (G.phase === 'roll' && isHumanTurn()) ctl += `<button class="btn primary" id="roll">🎲 ${t('roll')}</button>`;
    if ((G.phase === 'move' || G.phase === 'confirm') && isHumanTurn()) {
      ctl += `<button class="btn" id="undo" ${G.hist.length ? '' : 'disabled'}>↶ ${t('undo')}</button>`;
      if (coachOn() && S.hints && G.phase === 'move') ctl += `<button class="btn hint" id="hint">💡 ${t('hint')}</button>`;
      ctl += `<button class="btn primary" id="done" ${G.phase === 'confirm' ? '' : 'disabled'}>✓ ${t('done')}</button>`;
    }
    if (G.phase === 'over') ctl += `<button class="btn primary" id="again">${t('again')}</button>`;
    $('#ctl').innerHTML = ctl;
    const r = $('#roll'); if (r) r.onclick = () => { G.coachMsg = null; G.coachBest = null; G.showCoachBest = false; rollFor(G.s.turn); };
    const u = $('#undo'); if (u) u.onclick = undo;
    const d = $('#done'); if (d) d.onclick = () => finishTurn(false);
    const hn = $('#hint'); if (hn) hn.onclick = showHint;
    const ag = $('#again'); if (ag) ag.onclick = () => startGame({ v: G.v, opp: G.opp, level: G.level, rated: G.rated });
  }

  function onBoardClick(e) {
    const hit = e.target.closest('.hit');
    if (!hit || !G || G.phase !== 'move' || !isHumanTurn()) return;
    const pl = G.s.turn, opts = currentOptions();
    let rel;
    if (hit.dataset.a === 'bar') rel = 25;
    else if (hit.dataset.a === 'off') rel = 0;
    else rel = N.absToRel(G.s.v, pl, +hit.dataset.a);
    if (G.selected !== null) {
      const mv = opts.filter(o => o.from === G.selected && o.to === rel);
      if (mv.length) { doStep(mv[0]); return; }
    }
    if (opts.some(o => o.from === rel)) {
      const dests = Array.from(new Set(opts.filter(o => o.from === rel).map(o => o.to)));
      // Faqat bitta joyga borishi mumkin bo'lsa va shu tosh qayta bosilsa — avtomatik yurish
      if (G.selected === rel && dests.length === 1) { doStep(opts.find(o => o.from === rel)); return; }
      G.selected = rel;
    } else {
      // bo'sh joy bosildi: unga faqat bitta manbadan borish mumkin bo'lsa — o'sha yurish
      const mv = opts.filter(o => o.to === rel && rel !== 25);
      const froms = Array.from(new Set(mv.map(o => o.from)));
      if (froms.length === 1 && G.selected === null) { doStep(mv[0]); return; }
      G.selected = null;
    }
    updateMoveStatus();
    renderGame();
  }

  // ---------- PWA ----------
  let deferredInstall = null;
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferredInstall = e; });
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => { /* */ }));
  }
  document.documentElement.lang = S.lang;
  window.addEventListener('pagehide', () => { if (G) saveGame(); });

  // test uchun
  window.__narda = { get G() { return G; }, show, startGame, store };
  show('home');
})();

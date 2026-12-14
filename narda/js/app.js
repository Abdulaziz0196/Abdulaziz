/* Narda — ilova interfeysi */
(function () {
  'use strict';
  const N = window.Narda, AI = window.NardaAI, { T, LESSONS } = window.NardaI18n;
  const W = N.W, B = N.B;
  const $ = (sel, el) => (el || document).querySelector(sel);
  const ic = window.NardaIcons.ic;

  // ---------- saqlash ----------
  const store = {
    get(k, d) { try { const v = localStorage.getItem('narda.' + k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('narda.' + k, JSON.stringify(v)); } catch (e) { /* to'la */ } },
    del(k) { try { localStorage.removeItem('narda.' + k); } catch (e) { /* */ } }
  };
  const navLang = (navigator.language || '').toLowerCase().slice(0, 2);
  const defaultLang = ['uz', 'ru', 'en'].includes(navLang) ? navLang : 'uz';
  const S = Object.assign({ lang: defaultLang, autoRoll: false, vibrate: true, coach: true, hints: true, showProb: true, arrows: false, autoArrows: true }, store.get('settings', {}));
  const P = Object.assign({ name: '', rating: 0, games: 0, wins: 0, losses: 0, log: [] }, store.get('profile', {}));
  let isAdmin = store.get('adminOn', false) && !!store.get('pin', null);
  let ACCT = store.get('acct', null); // { name, token }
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

  // ---------- hisob (kirish = ro'yxatdan o'tish) ----------
  const ERRS = { room_not_found: 'roomNotFound', room_full: 'roomFull', wrong_pass: 'wrongPass', bad_login: 'badLogin', bad_pass: 'badPass',
    need_account: 'needAccount', same_account: 'sameAccount' };
  async function post(body) {
    let r, j;
    try { r = await fetch('api.php', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store' }); j = await r.json(); }
    catch (e) { throw new Error('netError'); }
    if (j.error) throw new Error(ERRS[j.error] || 'netError');
    return j;
  }
  const profileData = () => ({ rating: P.rating, games: P.games, wins: P.wins, losses: P.losses, log: P.log || [] });
  function syncProfile() {
    if (!ACCT) return;
    post({ a: 'profile', login: ACCT.name, token: ACCT.token, profile: profileData() }).catch(() => { /* keyinroq */ });
  }
  function pullProfile() {
    if (!ACCT) return;
    post({ a: 'profile', login: ACCT.name, token: ACCT.token }).then(j => {
      if (j.profile) { Object.assign(P, j.profile); saveP(); if (screen === 'home' || screen === 'stats') show(screen); }
    }).catch(e => { if (e.message === 'netError') return; ACCT = null; store.del('acct'); });
  }

  // ---------- ekranlar ----------
  const app = $('#app');
  let screen = 'home';
  function show(name, arg) { screen = name; document.body.dataset.screen = name; window.scrollTo(0, 0); SCREENS[name](arg); }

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
      const saved = store.get('game', null), onl = store.get('online', null);
      app.innerHTML = `
        <div class="home">
          <div class="hero">
            <div class="logo"><span class="flake">${ic('snow')}</span>${diceSvg(6, 46, true)} ${diceSvg(5, 46, true)}</div>
            <h1>${t('appName')}</h1>
          </div>
          <div class="card profile" data-go="stats">
            <div class="avatar">${esc((P.name || t('you')).slice(0, 1).toUpperCase())}</div>
            <div class="pinfo"><div class="pname">${esc(P.name || t('you'))}${isAdmin ? ' <span class="badge">ADMIN</span>' : ''}</div>
              <div class="small gold">${rankName(P.rating)}</div></div>
            <div class="pscore"><div class="big">${P.rating}</div><div class="small muted"><span class="g">${P.wins}</span> / <span class="r">${P.losses}</span></div></div>
          </div>
          ${onl ? `<button class="btn primary" data-act="ronline">${ic('globe')} ${t('leaveOnline')} · ${esc(onl.room)}</button>` : ''}
          ${saved ? `<button class="btn ${onl ? '' : 'primary'}" data-act="resume">${ic('play')} ${t('resume')}</button>` : ''}
          <div class="tiles">
            <button class="tile t-online" data-go="online"><span class="ti">${ic('globe')}</span><b>${t('online')}</b><small>${t('onlineD')}</small></button>
            <button class="tile t-cpu" data-act="cpu"><span class="ti">${ic('bot')}</span><b>${t('vsCpu')}</b><small>${t('vsCpuD')}</small></button>
            <button class="tile t-learn" data-go="learn"><span class="ti">${ic(isAdmin ? 'cap' : 'lock')}</span><b>${t('learn')}</b><small>${t('learnD')}</small></button>
          </div>
          <div class="row">
            <button class="btn" data-go="stats">${ic('trophy')} ${t('rating')}</button>
            <button class="btn" data-go="settings">${ic('sliders')} ${t('settings')}</button>
          </div>
          <div class="langs">${langButtons()}</div>
        </div>`;
      bindCommon();
      const r = $('[data-act="resume"]'); if (r) r.onclick = () => resumeGame();
      const ro = $('[data-act="ronline"]'); if (ro) ro.onclick = () => onlineJoin(onl.room, onl.token);
      $('[data-act="cpu"]').onclick = () => show('setup');
    },

    auth(next) {
      app.innerHTML = `
        <div class="home auth">
          <div class="hero"><div class="logo"><span class="flake">${ic('snow')}</span>${diceSvg(6, 46, true)} ${diceSvg(5, 46, true)}</div><h1>${t('appName')}</h1></div>
          <div class="card">
            <h2 class="center">${t('signIn')}</h2>
            <p class="small muted center">${t('authSub')}</p>
            <label class="field">${t('loginL')}<input id="lg" maxlength="20" autocomplete="username" autocapitalize="off" placeholder="${t('loginHint')}" value="${esc(ACCT ? ACCT.name : (P.name || ''))}"></label>
            <label class="field">${t('passL')}<div class="passrow"><input id="pw" type="password" maxlength="64" autocomplete="current-password" placeholder="${t('passHint')}">
              <button class="eye" id="eye" type="button" aria-label="${t('showPass')}">${ic('eye')}</button></div></label>
            <div class="err" id="aerr"></div>
            <button class="btn primary" id="go">${t('signIn')}</button>
          </div>
          <button class="link-btn" id="guest">${t('guest')} ${ic('right')}</button>
          <div class="langs">${langButtons()}</div>
        </div>`;
      bindCommon();
      const lg = $('#lg'), pw = $('#pw'), err = $('#aerr'), go = $('#go');
      (lg.value ? pw : lg).focus();
      $('#eye').onclick = () => { pw.type = pw.type === 'password' ? 'text' : 'password'; $('#eye').innerHTML = ic(pw.type === 'password' ? 'eye' : 'eyeOff'); };
      const submit = async () => {
        const login = lg.value.trim(), pass = pw.value;
        if (!/^[\p{L}\p{N}_.]{3,20}$/u.test(login)) { err.textContent = t('badLogin'); lg.focus(); return; }
        if (pass.length < 4) { err.textContent = t('badPass'); pw.focus(); return; }
        err.textContent = ''; go.disabled = true; go.textContent = '…';
        try {
          const j = await post({ a: 'auth', login, pass, profile: profileData() });
          ACCT = { name: j.name, token: j.token }; store.set('acct', ACCT); store.del('guest');
          P.name = j.name;
          if (j.profile && !j.created) Object.assign(P, j.profile);
          saveP();
          toast(t(j.created ? 'accCreated' : 'welcome', { n: esc(j.name) }), 2600);
          if (next) show('online', next); else show('home');
        } catch (e) {
          err.textContent = t(e.message); go.disabled = false; go.textContent = t('signIn');
          if (e.message === 'wrongPass') { pw.value = ''; pw.focus(); vib(80); }
        }
      };
      go.onclick = submit;
      [lg, pw].forEach(i => i.onkeydown = e => { if (e.key === 'Enter') submit(); });
      $('#guest').onclick = () => { store.set('guest', true); if (next) show('online', next); else show('home'); };
    },

    online(code) {
      const c = Object.assign({ v: 'short', rated: false }, store.get('lastOnline', {}));
      if (!ACCT) c.rated = false;
      app.innerHTML = `
        ${topbar(t('online'))}
        <div class="page">
          ${ACCT ? '' : `<label class="field">${t('name')}<input id="nm" maxlength="24" value="${esc(P.name)}" placeholder="${t('you')}"></label>`}
          <h3>${t('variant')}</h3>
          <div class="choices" data-k="v">${choice('short', t('vShort'), t('vShortD'), c.v)}${choice('long', t('vLong'), t('vLongD'), c.v)}</div>
          <h3>${t('mode')}</h3>
          <div class="choices" data-k="rated">${choice('true', ic('trophy') + t('rated'), ACCT ? t('onRatedD') : t('needAccount'), String(c.rated))}${choice('false', ic('cap') + t('unrated'), t('onUnratedD'), String(c.rated))}</div>
          <button class="btn primary" id="create">${ic('plus')} ${t('createRoom')}</button>
          <p class="muted small center">${t('orJoin')}</p>
          <div class="joinrow"><input id="code" maxlength="5" autocapitalize="characters" autocomplete="off" placeholder="${t('codeHint')}" value="${esc(code || '')}">
            <button class="btn" id="join">${t('joinRoom')}</button></div>
          <div class="card small muted">${t('onlineNote')}</div>
        </div>`;
      bindCommon();
      const nm = $('#nm'); if (nm) nm.onchange = () => { P.name = nm.value.trim(); saveP(); };
      app.querySelectorAll('.choices').forEach(g => g.onclick = e => {
        const b = e.target.closest('.choice'); if (!b) return;
        const k = g.dataset.k;
        if (k === 'rated' && b.dataset.v === 'true' && !ACCT) { toast(t('needAccount')); show('auth', code || undefined); return; }
        c[k] = k === 'rated' ? b.dataset.v === 'true' : b.dataset.v; store.set('lastOnline', c);
        g.querySelectorAll('.choice').forEach(x => x.classList.toggle('on', x === b));
      });
      const save = () => { if (nm) { P.name = nm.value.trim(); saveP(); } };
      $('#create').onclick = () => { save(); onlineCreate(c.v, c.rated); };
      $('#join').onclick = () => { save(); const k = $('#code').value.trim().toUpperCase(); if (k.length >= 4) onlineJoin(k); else toast(t('codeHint')); };
    },

    setup(opp) {
      const c = store.get('lastSetup', { v: 'short', opp: 'cpu', level: 'easy', rated: false });
      c.opp = 'cpu';
      app.innerHTML = `
        ${topbar(t('newGame'))}
        <div class="page">
          <h3>${t('variant')}</h3>
          <div class="choices" data-k="v">
            ${choice('short', t('vShort'), t('vShortD'), c.v)}${choice('long', t('vLong'), t('vLongD'), c.v)}
          </div>
          <h3>${t('cpu')}</h3>
          <div class="choices row3" data-k="level">
            ${choice('easy', t('easy'), '', c.level)}${choice('medium', t('medium'), '', c.level)}${choice('hard', t('hard'), '', c.level)}
          </div>
          <h3>${t('mode')}</h3>
          <div class="choices" data-k="rated">
            ${choice('true', ic('trophy') + t('rated'), t('ratedD'), String(c.rated))}${choice('false', ic('cap') + t('unrated'), t('unratedD'), String(c.rated))}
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
          <div class="card">${log.length ? log.map(l => `<div class="logrow"><span class="lr ${l.win ? 'g' : 'r'}">${ic(l.win ? 'check' : 'x')}</span><span>${l.v === 'long' ? t('vLong') : t('vShort')} · ${l.level === 'online' ? esc(l.opp || t('online')) : t(l.level)}</span><b class="${l.d >= 0 ? 'g' : 'r'}">${l.d >= 0 ? '+' : ''}${l.d}</b></div>`).join('') : `<div class="muted small center">—</div>`}</div>
          ${isAdmin ? `<button class="btn danger" id="reset">${t('resetRating')}</button>` : ''}
        </div>`;
      bindCommon();
      const r = $('#reset');
      if (r) r.onclick = () => { if (confirm(t('confirmReset'))) { Object.assign(P, { rating: 0, games: 0, wins: 0, losses: 0, log: [] }); saveP(); syncProfile(); show('stats'); } };
    },

    settings() {
      app.innerHTML = `
        ${topbar(t('settings'))}
        <div class="page">
          <h3>${t('account')}</h3>
          ${ACCT ? `<div class="card acct"><div class="avatar">${esc(ACCT.name.slice(0, 1).toUpperCase())}</div><b>${esc(ACCT.name)}</b></div>
            <button class="btn" id="alo">${ic('logout')} ${t('logoutAcc')}</button>`
          : `<div class="card small muted">${t('guestNote')}</div><button class="btn primary" id="ain">${ic('key')} ${t('signIn')}</button>
            <label class="field">${t('name')}<input id="nm" maxlength="24" value="${esc(P.name)}"></label>`}
          <div class="field">${t('lang')}<div class="langs">${langButtons()}</div></div>
          ${toggle('autoRoll', t('autoRoll'), 'zap')}${toggle('vibrate', t('sound'), 'phone')}${toggle('arrows', t('arrows'), 'route')}
          <h3>${t('admin')}</h3>
          ${isAdmin ? `
            <div class="card admin-on">${ic('shield')}<span>${t('adminOn')}</span></div>
            ${toggle('autoArrows', t('autoArrows'), 'target')}${toggle('coach', t('coach'), 'star')}${toggle('hints', t('hints'), 'bulb')}${toggle('showProb', t('showProb'), 'chart')}
            <button class="btn" id="chpin">${ic('key')} ${t('changePin')}</button>
            <button class="btn" id="logout">${ic('logout')} ${t('logout')}</button>`
          : `<button class="btn" id="adm">${ic('shield')} ${t('adminTitle')}</button>`}
          <h3>${t('rules')}</h3>
          <div class="card small">${t('rulesText')}</div>
          <h3>${t('install')}</h3>
          <div class="card small">${t('installHint')}</div>
          <button class="btn" id="inst" hidden>${ic('download')} ${t('install')}</button>
        </div>`;
      bindCommon();
      const nmI = $('#nm'); if (nmI) nmI.onchange = e => { P.name = e.target.value.trim(); saveP(); };
      const alo = $('#alo'); if (alo) alo.onclick = () => {
        ACCT = null; store.del('acct');
        Object.assign(P, { name: '', rating: 0, games: 0, wins: 0, losses: 0, log: [] }); saveP();
        show('auth');
      };
      const ain = $('#ain'); if (ain) ain.onclick = () => show('auth');
      app.querySelectorAll('[data-tg]').forEach(el => el.onchange = () => { S[el.dataset.tg] = el.checked; saveS(); });
      const adm = $('#adm'); if (adm) adm.onclick = adminLogin;
      const lo = $('#logout'); if (lo) lo.onclick = () => { isAdmin = false; store.set('adminOn', false); show('settings'); };
      const cp = $('#chpin'); if (cp) cp.onclick = () => setPin(true);
      const inst = $('#inst');
      if (deferredInstall) { inst.hidden = false; inst.onclick = () => { deferredInstall.prompt(); deferredInstall = null; inst.hidden = true; }; }
    },

    learn(i) {
      if (!isAdmin) {
        app.innerHTML = `${topbar(t('learn'))}<div class="page"><div class="card center locked">${ic('lock')}<p>${t('adminOnly')}</p></div>
          <button class="btn primary" id="adm">${ic('shield')} ${t('adminTitle')}</button></div>`;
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
            <button class="btn" id="prev" ${i === 0 ? 'disabled' : ''}>${ic('left')} ${t('prev')}</button>
            ${i < LESSONS.length - 1 ? `<button class="btn primary" id="next">${t('next')} ${ic('right')}</button>` : `<button class="btn primary" id="prac">${ic('cap')} ${t('practice')}</button>`}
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
    return `<div class="topbar"><button class="icon" data-go="home" aria-label="${t('back')}">${ic('left')}</button><div class="title">${title}</div>${extra || '<span class="icon"></span>'}</div>`;
  }
  function choice(v, title, desc, cur) {
    return `<button class="choice ${String(v) === String(cur) ? 'on' : ''}" data-v="${v}"><b>${title}</b>${desc ? `<span>${desc}</span>` : ''}</button>`;
  }
  function toggle(k, label, icon) {
    return `<label class="toggle"><span class="tl">${icon ? ic(icon) : ''}<span>${label}</span></span><input type="checkbox" data-tg="${k}" ${S[k] ? 'checked' : ''}><i></i></label>`;
  }
  function langButtons() {
    const names = { uz: 'O\'zbekcha', ru: 'Русский', en: 'English' };
    return ['uz', 'ru', 'en'].map(l => `<button class="lang ${S.lang === l ? 'on' : ''}" data-lang="${l}">${names[l]}</button>`).join('');
  }
  function bindCommon() {
    app.querySelectorAll('[data-go]').forEach(el => el.onclick = () => show(el.dataset.go));
    app.querySelectorAll('[data-lang]').forEach(el => el.onclick = () => { S.lang = el.dataset.lang; saveS(); document.documentElement.lang = S.lang; show(screen); });
  }

  // ---------- admin ----------
  function adminLogin() {
    const has = !!store.get('pin', null);
    if (!has) return setPin(false);
    modal(`<h3>${ic('shield')} ${t('adminTitle')}</h3><p class="small muted">${t('enterPin')}</p>
      <input id="pin" type="password" inputmode="numeric" autocomplete="off" maxlength="12">
      <div class="err" id="perr"></div>
      <button class="btn primary" id="pok">${t('enter')}</button>`, m => {
      const inp = $('#pin', m); inp.focus();
      const go = async () => {
        if (await hashPin(inp.value) === store.get('pin')) { isAdmin = true; store.set('adminOn', true); closeModal(); show(screen); toast(ic('shield') + ' ' + t('adminOn')); }
        else { $('#perr', m).textContent = t('wrongPin'); inp.value = ''; vib(80); }
      };
      $('#pok', m).onclick = go;
      inp.onkeydown = e => { if (e.key === 'Enter') go(); };
    });
  }
  function setPin(change) {
    modal(`<h3>${ic('key')} ${change ? t('changePin') : t('adminTitle')}</h3><p class="small muted">${t('setPin')}</p>
      <input id="pin" type="password" inputmode="numeric" autocomplete="new-password" maxlength="12">
      <div class="err" id="perr"></div>
      <button class="btn primary" id="pok">OK</button>`, m => {
      const inp = $('#pin', m); inp.focus();
      $('#pok', m).onclick = async () => {
        if (!/^\d{4,12}$/.test(inp.value)) { $('#perr', m).textContent = t('setPin'); return; }
        store.set('pin', await hashPin(inp.value)); isAdmin = true; store.set('adminOn', true);
        closeModal(); show(screen); toast(ic('shield') + ' ' + t('adminOn'));
      };
    });
  }

  // ---------- doska (SVG) ----------
  const BW = 1000, BH = 720, PW = 66, R = 29;
  const colX = c => (c < 6 ? 20 + c * PW : 484 + (c - 6) * PW);
  // FLIP: qora o'yinchi (online mehmon) o'z toshlarini pastda ko'radi
  let FLIP = false, VIEWV = 'short';
  function absCol(a) {
    if (FLIP) a = N.absToRel(VIEWV, B, a);
    return a >= 13 ? { c: a - 13, top: true } : { c: 12 - a, top: false };
  }
  const bottomPl = pl => (pl === W) !== FLIP;
  function slotXY(a, i, n) {
    const { c, top } = absCol(a);
    const sp = n > 5 ? Math.min(56, 228 / (n - 1)) : 56;
    const x = colX(c) + PW / 2;
    return { x, y: top ? 30 + R + i * sp : 690 - R - i * sp };
  }
  function barXY(pl, i) { return { x: 450, y: bottomPl(pl) ? 300 - i * 50 : 420 + i * 50 }; }
  function trayXY(pl, n) { return { x: 940, y: bottomPl(pl) ? 690 - n * 13 - 10 : 30 + n * 13 + 10 }; }

  function pointXY(s, pl, rel, next) {
    // nisbiy nuqtadagi eng ustki tosh (yoki keyingi bo'sh joy) koordinatasi
    VIEWV = s.v;
    if (rel === 25) return barXY(pl, Math.min(3, Math.max(0, s.pos[pl][25] - (next ? 0 : 1))));
    if (rel === 0) return trayXY(pl, s.pos[pl][0]);
    const a = N.relToAbs(s.v, pl, rel);
    const n = s.pos[pl][rel];
    const idx = next ? n : Math.max(0, n - 1);
    return slotXY(a, idx, Math.max(n + (next ? 1 : 0), 1));
  }

  function diceSvg(v, size, standalone, used) {
    const p = { 1: [[2, 2]], 2: [[1, 1], [3, 3]], 3: [[1, 1], [2, 2], [3, 3]], 4: [[1, 1], [3, 1], [1, 3], [3, 3]], 5: [[1, 1], [3, 1], [2, 2], [1, 3], [3, 3]], 6: [[1, 1], [3, 1], [1, 2], [3, 2], [1, 3], [3, 3]] }[v];
    const inner = (standalone ? '' : `<rect x="2" y="4" width="38" height="38" rx="8" fill="#0b1a3a" opacity=".28"/>`) +
      `<rect x="1" y="1" width="38" height="38" rx="8" fill="${used ? '#b9c8dc' : '#ffffff'}" stroke="${used ? '#8aa0bf' : '#7fa1cf'}" stroke-width="1.6"/>` +
      p.map(([x, y]) => `<circle cx="${x * 10}" cy="${y * 10}" r="3.8" fill="${used ? '#7b8ca6' : '#14274a'}"/>`).join('');
    return standalone ? `<svg width="${size}" height="${size}" viewBox="0 0 40 40">${inner}</svg>` : inner;
  }

  function checker(x, y, pl, extra) {
    const fill = pl === W ? 'url(#gw)' : 'url(#gb)';
    return `<g ${extra || ''}><circle cx="${x}" cy="${y}" r="${R}" fill="${fill}" stroke="${pl === W ? '#9dbbe0' : '#050b18'}" stroke-width="2"/>
      <circle cx="${x}" cy="${y}" r="${R - 9}" fill="none" stroke="${pl === W ? '#c7dcf3' : '#4b6aa3'}" stroke-width="2"/></g>`;
  }

  function pathArrows(v) {
    // Yurish yo'nalishi (strelka): oq — oltin, qora — qizil
    const mk = (id, col) => `<marker id="${id}" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="${col}"/></marker>`;
    const wPath = `M860,325 L60,325 Q20,360 60,395 L870,395 L925,630`;
    const bPath = v === 'short' ? `M860,375 L60,375 Q20,360 60,345 L870,345 L925,90` : `M60,375 L860,375 Q900,360 860,345 L60,345`;
    return `<defs>${mk('aw', '#67e8f9')}${mk('ab', '#f472b6')}</defs>
      <path d="${wPath}" fill="none" stroke="#22d3ee" stroke-width="6" stroke-dasharray="18 10" marker-end="url(#aw)" opacity=".9"/>
      <path d="${bPath}" fill="none" stroke="#f472b6" stroke-width="6" stroke-dasharray="18 10" marker-end="url(#ab)" opacity=".9"/>`;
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

  // tosh harakati animatsiyasi: yangi holat chizilgandan keyin chaqiriladi
  function animateStep(before, pl, step) {
    const svg = document.querySelector('#bw svg.board');
    if (!svg || !svg.animate && !Element.prototype.animate) return;
    const after = N.apply(before, pl, step);
    const from = pointXY(before, pl, step.from, false);
    const to = pointXY(after, pl, step.to, false);
    let hidden = null;
    if (step.to > 0) {
      const a = N.relToAbs(before.v, pl, step.to);
      hidden = svg.querySelector(`[data-k="${a}-${after.pos[pl][step.to] - 1}"]`);
      if (hidden) hidden.style.opacity = '0';
    }
    svg.insertAdjacentHTML('beforeend', `<g class="fly">${checker(to.x, to.y, pl)}</g>`);
    const fly = svg.lastElementChild;
    try {
      const an = fly.animate([{ transform: `translate(${from.x - to.x}px,${from.y - to.y}px)` }, { transform: 'translate(0px,0px)' }],
        { duration: 240, easing: 'cubic-bezier(.3,.7,.3,1)' });
      an.onfinish = () => { fly.remove(); if (hidden) hidden.style.opacity = ''; };
    } catch (e) { fly.remove(); if (hidden) hidden.style.opacity = ''; }
  }

  function renderBoard(s, o) {
    o = o || {};
    VIEWV = s.v;
    let h = `<svg class="board" viewBox="0 0 ${BW} ${BH}" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <radialGradient id="gw" cx="38%" cy="32%"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#d4e4f7"/></radialGradient>
        <radialGradient id="gb" cx="38%" cy="32%"><stop offset="0" stop-color="#3c5688"/><stop offset="1" stop-color="#0a1426"/></radialGradient>
        <linearGradient id="frame" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1e3d72"/><stop offset="1" stop-color="#0c1d3d"/></linearGradient>
        <linearGradient id="field" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f4f9ff"/><stop offset=".5" stop-color="#e3eefb"/><stop offset="1" stop-color="#f4f9ff"/></linearGradient>
        <linearGradient id="triA" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5b9be8"/><stop offset="1" stop-color="#9cc6f5"/></linearGradient>
        <linearGradient id="triB" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1c3768"/><stop offset="1" stop-color="#3a5d96"/></linearGradient>
        <linearGradient id="triA2" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#5b9be8"/><stop offset="1" stop-color="#9cc6f5"/></linearGradient>
        <linearGradient id="triB2" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#1c3768"/><stop offset="1" stop-color="#3a5d96"/></linearGradient>
      </defs>
      <rect x="0" y="0" width="${BW}" height="${BH}" rx="22" fill="url(#frame)"/>
      <rect x="1.5" y="1.5" width="${BW - 3}" height="${BH - 3}" rx="21" fill="none" stroke="#8fc3ff" stroke-opacity=".35" stroke-width="3"/>
      <path d="M22,4 C70,-2 110,12 170,6 S270,0 330,7 S430,12 470,5 S560,-1 620,6 S730,12 790,5 S900,0 978,6 L978,10 C900,16 830,9 760,14 S640,9 560,13 S440,8 360,13 S220,10 150,14 S60,9 22,12 Z" fill="#ffffff" opacity=".9"/>
      <rect x="14" y="24" width="408" height="672" rx="8" fill="url(#field)"/>
      <rect x="478" y="24" width="408" height="672" rx="8" fill="url(#field)"/>
      <rect x="892" y="24" width="96" height="672" rx="10" fill="#0a1730" stroke="#2c4f86"/>
      <line x1="900" y1="360" x2="980" y2="360" stroke="#2c4f86" stroke-width="2"/>`;
    for (let c = 0; c < 12; c++) {
      const x = colX(c), dark = c % 2 === 0;
      h += `<path d="M${x + 2},30 L${x + PW / 2},300 L${x + PW - 2},30 z" fill="url(#${dark ? 'triA' : 'triB'})"/>`;
      h += `<path d="M${x + 2},690 L${x + PW / 2},420 L${x + PW - 2},690 z" fill="url(#${dark ? 'triB2' : 'triA2'})"/>`;
    }
    // nuqta raqamlari (joriy o'yinchi nuqtai nazaridan)
    const viewPl = FLIP ? B : W;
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
        h += checker(x, y, pl, `data-k="${a}-${i}"`);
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
        const y = bottomPl(pl) ? 682 - i * 13 : 32 + i * 13;
        h += `<rect x="904" y="${y - 4}" width="72" height="11" rx="4" fill="${pl === W ? '#f4f9ff' : '#1b2c4d'}" stroke="${pl === W ? '#9dbbe0' : '#050b18'}"/>`;
      }
    }
    if (tg.includes(0)) h += `<rect x="896" y="${bottomPl(o.pl) ? 364 : 28}" width="88" height="328" rx="8" class="tgtTray"/>`;
    // zarlar
    if (o.dice && o.dice.length) {
      const right = bottomPl(o.dicePl === undefined ? W : o.dicePl), cx0 = right ? 620 : 150, y = 332;
      o.dice.forEach((d, i) => {
        h += `<g transform="translate(${cx0 + i * 70},${y}) scale(1.4)"><g class="${o.diceRoll ? 'rolling' : ''}">${diceSvg(d.v, 0, false, d.used)}</g></g>`;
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
    FLIP = false;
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

  function isOnline() { return G && G.opp === 'online'; }
  function myColor() { return isOnline() ? G.online.me : W; }
  function isHumanTurn() { return G && (G.opp === 'human' || G.s.turn === myColor()); }
  function coachOn() { return isAdmin && G && !G.rated && G.opp !== 'human'; }
  function nameOf(pl) {
    if (G.opp === 'online') return pl === G.online.me ? t('you') : (G.online.names[pl] || t('opponentName'));
    if (G.opp === 'cpu') return pl === W ? t('you') : t('cpu');
    return pl === W ? t('white') : t('black');
  }

  function newG(c) {
    return { v: c.v, opp: c.opp, level: c.level, rated: !!c.rated, s: N.newGame(c.v), phase: 'opening',
      dice: [], rem: [], need: 0, forceDie: 0, hist: [], played: [], turnState: null, selected: null, coachMsg: null,
      lastArrows: '', hintArrows: '', status: '', over: null, id: Date.now() };
  }

  function startGame(c) {
    stopPoll();
    FLIP = false;
    G = newG(c);
    store.del('game');
    show('game');
    opening();
  }

  function saveGame() {
    if (!G || G.over || isOnline()) { if (G && !isOnline()) store.del('game'); return; }
    // yurish o'rtasida bo'lsa — yurish boshidagi holat saqlanadi
    store.set('game', { v: G.v, opp: G.opp, level: G.level, rated: G.rated, s: G.turnState || G.s, id: G.id });
  }

  function resumeGame() {
    const g = store.get('game', null);
    if (!g) return show('home');
    FLIP = false;
    G = Object.assign(newG(g), g, { phase: 'roll' });
    show('game');
    nextTurn();
  }

  function opening() {
    let a, b;
    do { a = rnd(); b = rnd(); } while (a === b);
    G.dice = [{ v: a, used: false }, { v: b, used: false }];
    const first = a > b ? W : B;
    G.status = t('opening', { a: nameOf(W) + ' ' + a, b: nameOf(B) + ' ' + b });
    G.diceRoll = true; vib(25);
    renderGame();
    setTimeout(() => {
      if (!G) return;
      G.diceRoll = false;
      G.status = G.opp === 'cpu' ? (first === W ? t('youStart') : t('cpuStarts')) : t('turnOf', { p: nameOf(first) });
      G.s.turn = first;
      renderGame();
      setTimeout(() => {
        if (!G) return;
        if (G.v === 'short') beginTurn(first, a, b);
        else nextTurn();
      }, 650);
    }, 900);
  }

  function nextTurn() {
    if (!G || G.over) return;
    G.phase = 'roll'; G.selected = null; G.hintArrows = ''; G.dice = [];
    const pl = G.s.turn;
    if (!isHumanTurn()) { G.status = t('cpuTurn'); renderGame(); setTimeout(() => rollFor(pl), 300); return; }
    G.status = G.opp === 'human' ? t('turnOf', { p: nameOf(pl) }) + ' — ' + t('roll').toLowerCase() : t('yourTurn');
    renderGame();
    saveGame();
    if (S.autoRoll) setTimeout(() => { if (G && G.phase === 'roll' && G.s.turn === pl) rollFor(pl); }, 500);
  }

  function rollFor(pl) {
    if (isOnline()) { onlineRoll(); return; }
    const a = rnd(), b = rnd();
    G.dice = [{ v: a, used: false }, { v: b, used: false }];
    G.diceRoll = true; vib(25);
    renderGame();
    setTimeout(() => { if (G) { G.diceRoll = false; beginTurn(pl, a, b); } }, 450);
  }

  function beginTurn(pl, a, b) {
    const tt = N.startTurn(G.s, pl, a, b);
    G.s = tt.state; G.turnState = tt.state; G.rem = tt.dice.slice(); G.need = tt.total; G.forceDie = tt.forceDie;
    G.diceVals = [a, b];
    G.dice = (a === b ? [a, a, a, a] : [a, b]).map(v => ({ v, used: false }));
    G.hist = []; G.played = []; G.selected = null; G.hintArrows = '';
    if (G.need === 0) {
      G.phase = 'pass'; G.status = (isHumanTurn() ? '' : nameOf(pl) + ': ') + t('noMoves'); renderGame();
      setTimeout(() => finishTurn(true), 1100);
      return;
    }
    if (!isHumanTurn()) {
      G.phase = 'cpu'; renderGame();
      setTimeout(() => cpuPlay(pl), 150);
      return;
    }
    G.phase = 'move';
    autoArrows();
    updateMoveStatus();
    renderGame();
  }

  // Admin uchun: eng yaxshi yurish doskada yashil strelka bilan
  function autoArrows() {
    G.hintArrows = '';
    if (!coachOn() || !S.autoArrows || G.phase !== 'move' || G.need <= 0) return;
    const pl = G.s.turn;
    const best = AI.rankMoves(G.s, pl, G.rem, G.played.length ? 0 : G.forceDie)[0];
    if (best) G.hintArrows = stepsArrows(G.s, pl, best.steps, '#22c55e', 9);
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
    const pl = G.s.turn, before = G.s;
    G.hist.push({ s: G.s, rem: G.rem, need: G.need, played: G.played });
    G.s = N.apply(G.s, pl, st);
    G.rem = N.removeOne(G.rem, st.die);
    G.need--;
    G.played = G.played.concat([st]);
    G.selected = null; G.lastArrows = '';
    markDiceUsed();
    vib(12);
    if (N.winner(G.s) >= 0) {
      G.hintArrows = '';
      renderGame(); animateStep(before, pl, st);
      if (isOnline()) onlineSendMove(true); else setTimeout(() => gameOver(N.winner(G.s)), 350);
      return;
    }
    if (G.need === 0) G.phase = 'confirm';
    autoArrows();
    updateMoveStatus();
    renderGame();
    animateStep(before, pl, st);
  }

  function undo() {
    if (!G.hist.length) return;
    const h = G.hist.pop();
    G.s = h.s; G.rem = h.rem; G.need = h.need; G.played = h.played;
    G.phase = 'move'; G.selected = null;
    markDiceUsed(); autoArrows(); updateMoveStatus(); renderGame();
  }

  function finishTurn(passed) {
    const pl = G.s.turn;
    if (!passed && isHumanTurn() && coachOn() && S.coach) coachReview(pl);
    if (isOnline()) { if (pl === G.online.me) onlineSendMove(false); return; }
    if (!passed && G.opp === 'human') G.lastArrows = '';
    G.s = N.endTurn(G.s, pl);
    G.turnState = null;
    nextTurn();
  }

  function cpuPlay(pl) {
    const best = AI.chooseMove(G.s, pl, G.rem, G.forceDie, G.level);
    if (!best) { finishTurn(true); return; }
    const start = G.s;
    playSteps(pl, best.steps, () => {
      G.lastArrows = stepsArrows(start, pl, best.steps, '#f472b6', 6);
      if (N.winner(G.s) >= 0) { setTimeout(() => gameOver(N.winner(G.s)), 400); return; }
      setTimeout(() => finishTurn(false), 200);
    });
  }

  // raqib yurishlarini animatsiya bilan ko'rsatish
  function playSteps(pl, steps, done) {
    let i = 0;
    const next = () => {
      if (!G || G.over) return;
      if (i >= steps.length) { done(); return; }
      const st = steps[i++], before = G.s;
      G.s = N.apply(G.s, pl, st);
      if (G.rem && G.rem.includes(st.die)) { G.rem = N.removeOne(G.rem, st.die); if (G.diceVals) markDiceUsed(); }
      renderGame();
      animateStep(before, pl, st);
      setTimeout(next, 380);
    };
    setTimeout(next, 120);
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
    G.coachBest = null;
    if (cls === 'best') {
      const d = AI.describe(G.turnState, pl, G.s).map(k => t('d_' + k));
      if (d.length) extra = '<div class="small">' + d.join(', ') + '</div>';
    } else {
      const rs = AI.reasons(G.turnState, pl, best.state, G.s).map(k => t('r_' + k));
      extra = `<div class="small">${t('coachBetter', { m: '<b class="mono">' + N.notation(best.steps) + '</b>' })}<br>${t('coachWhy', { r: rs.join('; ') })}</div>`;
      G.coachBest = { start: G.turnState, steps: best.steps, pl };
    }
    const vIcon = { best: 'star', good: 'check', ok: 'info', bad: 'x' }[cls];
    G.coachMsg = { cls, html: `<div class="ch">${ic(vIcon)}<b>${msg}</b></div>${extra}` };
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
    modal(`<h3>${ic('bulb')} ${t('hintTitle')}</h3><p class="small muted">${t('hintFor')}</p>${rows}<button class="btn primary" id="hok">OK</button>`,
      m => { $('#hok', m).onclick = closeModal; });
  }

  function gameOver(w, forcedPts) {
    if (!G) return;
    const pts = forcedPts || N.resultPoints(G.s, w);
    G.over = { w, pts };
    G.phase = 'over'; G.hintArrows = '';
    let d = 0;
    const me = myColor();
    const humanWon = G.opp !== 'human' ? w === me : null;
    if (G.opp === 'cpu' && G.rated) {
      const winBase = { easy: 5, medium: 10, hard: 20 }[G.level], loseBase = { easy: 8, medium: 5, hard: 3 }[G.level];
      d = humanWon ? winBase * pts : -loseBase * pts;
      const before = P.rating;
      P.rating = Math.max(0, P.rating + d); d = P.rating - before;
      P.games++; if (humanWon) P.wins++; else P.losses++;
      P.log = (P.log || []).concat([{ v: G.v, level: G.level, win: humanWon, d, at: Date.now() }]).slice(-50);
      saveP(); syncProfile();
    }
    if (!isOnline()) store.del('game');
    G.status = G.opp === 'human' ? t('wins', { p: nameOf(w) }) : (humanWon ? t('win') : t('lose'));
    renderGame();
    vib([30, 60, 30]);
    const title = G.status;
    const kind = pts === 3 ? t('koks') : pts === 2 ? t('mars') : t('single');
    setTimeout(() => modal(`<div class="center"><div class="bigicon ${humanWon === false ? 'lost' : 'won'}">${ic(humanWon === false ? 'frown' : 'trophy')}</div>
      <h2>${title}</h2><div class="muted">${kind}</div>
      ${isOnline() && G.rated && G.online.delta ? `<div class="big ${G.online.delta[me] >= 0 ? 'g' : 'r'}">${t('ratingChange', { d: (G.online.delta[me] >= 0 ? '+' : '') + G.online.delta[me] })}</div>` : ''}
      ${G.opp === 'cpu' && G.rated ? `<div class="big ${d >= 0 ? 'g' : 'r'}">${t('ratingChange', { d: (d >= 0 ? '+' : '') + d })}</div><div class="small">${P.rating} ${t('points')} · ${rankName(P.rating)}</div>` : ''}
      <div class="row"><button class="btn" id="om">${t('menu')}</button><button class="btn primary" id="oa">${isOnline() ? t('rematch') : t('again')}</button></div></div>`, m => {
      $('#om', m).onclick = () => { closeModal(); if (isOnline()) { store.del('online'); stopPoll(); } G = null; show('home'); };
      $('#oa', m).onclick = () => { closeModal(); again(); };
    }), 500);
  }

  function again() {
    if (isOnline()) { onlineRematch(); return; }
    startGame({ v: G.v, opp: G.opp, level: G.level, rated: G.rated });
  }

  function surrender() {
    if (!G || G.over) return;
    if (!confirm(t('confirmSurrender'))) return;
    if (isOnline()) { api('resign').then(applyServer).catch(netErr); return; }
    const loser = G.opp === 'cpu' ? W : G.s.turn;
    gameOver(1 - loser, 1); // taslim: raqibga oddiy g'alaba (1 ochko)
  }

  // ---------- online ----------
  let pollT = null, polling = false;
  function stopPoll() { clearInterval(pollT); pollT = null; }
  function netErr(e) { toast(e && e.message && T.uz[e.message] ? t(e.message) : t('netError')); }

  async function api(a, extra) {
    const body = Object.assign({ a, room: G && G.online ? G.online.room : '', token: G && G.online ? G.online.token : '' }, extra || {});
    const r = await fetch('api.php', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store' });
    let j = null;
    try { j = await r.json(); } catch (e) { throw new Error('netError'); }
    if (j.error) throw new Error(ERRS[j.error] || 'netError');
    return j;
  }

  function enterOnline(res) {
    stopPoll();
    G = newG({ v: res.state.v, opp: 'online', rated: !!res.state.rated });
    G.online = { room: res.room, token: res.token, me: res.me, ver: 0, names: res.state.names, alive: res.state.online };
    G.phase = 'wait';
    FLIP = res.me === B;
    store.set('online', { room: res.room, token: res.token });
    show('game');
    applyServer(res.state);
    pollT = setInterval(poll, 1500);
  }

  async function poll() {
    if (!isOnline() || polling || screen !== 'game') return;
    polling = true;
    try { applyServer(await api('state')); } catch (e) { /* tarmoq: keyingi safar */ } finally { polling = false; }
  }

  function applyServer(st) {
    if (!isOnline() || !st || st.room !== G.online.room) return;
    G.online.names = st.names; G.online.alive = st.online; G.online.rematch = st.rematch;
    if (st.ver === G.online.ver || G.animating) { renderInfo(); return; }
    const prevVer = G.online.ver, me = G.online.me;
    G.online.ver = st.ver;
    if (st.phase === 'wait') { G.phase = 'wait'; G.status = t('waitingFriend'); renderGame(); showInvite(); return; }
    closeInviteIfOpen();
    // raqib yurishini animatsiya bilan ko'rsatish
    const last = st.last;
    if (last && last.pl !== me && last.steps && last.steps.length && prevVer && G.s && G.phase !== 'over' && G.online.lastSeen !== st.ver) {
      G.online.lastSeen = st.ver;
      G.animating = true;
      G.diceVals = last.dice; G.rem = N.diceList(last.dice[0], last.dice[1]); markDiceUsed();
      const start = N.clone(G.s); start.turn = last.pl;
      G.s = start; G.status = t('oppTurn', { p: nameOf(last.pl) });
      playSteps(last.pl, last.steps, () => {
        G.animating = false;
        G.lastArrows = stepsArrows(start, last.pl, last.steps, '#f472b6', 6);
        syncServer(st);
      });
      return;
    }
    syncServer(st);
  }

  function syncServer(st) {
    const me = G.online.me;
    G.s = st.s;
    if (st.phase === 'over') {
      G.online.delta = st.delta;
      if (!G.over) { gameOver(st.winner, st.pts); if (st.rated) pullProfile(); }
      else { G.status = st.rematch[me] ? t('rematchWait') : G.status; renderGame(); }
      return;
    }
    G.over = null;
    if (st.opening && G.online.gameSeen !== st.game) {
      // yangi o'yin (yoki revansh) boshlandi
      G.online.gameSeen = st.game;
      if (st.last) { syncServer(st); return; }
      G.lastArrows = ''; G.coachMsg = null; closeModal();
      G.dice = [{ v: st.opening[0], used: false }, { v: st.opening[1], used: false }];
      G.status = t('openingOnline', { a: nameOf(W), x: st.opening[0], b: nameOf(B), y: st.opening[1] });
      G.phase = 'opening'; G.diceRoll = true; vib(25);
      renderGame();
      G.animating = true;
      setTimeout(() => { if (!G) return; G.diceRoll = false; G.animating = false; G.online.ver = -1; poll(); }, 1300);
      return;
    }
    if (st.turn === me) {
      if (st.phase === 'roll') {
        if (G.phase !== 'roll') {
          G.phase = 'roll'; G.dice = []; G.selected = null; G.status = t('yourTurn'); vib(20);
          renderGame();
          if (S.autoRoll) setTimeout(() => { if (G && G.phase === 'roll') onlineRoll(); }, 500);
        } else renderGame();
      } else if (st.phase === 'move') {
        if (G.phase !== 'move' && G.phase !== 'confirm' && G.phase !== 'pass') {
          G.diceRoll = true; renderGame();
          setTimeout(() => { if (G) { G.diceRoll = false; beginTurn(me, st.dice[0], st.dice[1]); } }, 600);
        }
      }
    } else {
      G.phase = 'opp'; G.selected = null; G.hintArrows = '';
      if (st.phase === 'move') { G.dice = st.dice.map(v => ({ v, used: false })); G.status = t('oppTurn', { p: nameOf(st.turn) }); }
      else { G.dice = []; G.status = t('oppRoll', { p: nameOf(st.turn) }); }
      renderGame();
    }
  }

  async function onlineRoll() {
    if (!G || G.phase !== 'roll') return;
    G.phase = 'rolling'; renderGame();
    try { applyServer(await api('roll')); } catch (e) { G.phase = 'roll'; renderGame(); netErr(e); }
  }

  async function onlineSendMove(won) {
    const me = G.online.me;
    const s = won ? G.s : N.endTurn(G.s, me);
    const steps = G.played.slice();
    const pts = won ? N.resultPoints(G.s, me) : 0;
    G.phase = 'sending'; G.turnState = null; renderGame();
    for (let i = 0; i < 4; i++) {
      try {
        const st = await api('move', { s, steps, pts });
        G.online.lastSeen = st.ver;
        applyServer(st);
        return;
      } catch (e) { if (i === 3) { netErr(e); G.phase = 'confirm'; renderGame(); } else await new Promise(r => setTimeout(r, 1200)); }
    }
  }

  async function onlineRematch() {
    try { applyServer(await api('rematch')); G.status = t('rematchWait'); renderGame(); } catch (e) { netErr(e); }
  }

  function inviteLink() { return location.origin + location.pathname + '?room=' + G.online.room; }
  function showInvite() {
    if ($('#invite')) return;
    const code = G.online.room;
    modal(`<div id="invite" class="center"><div class="bigicon">${ic('globe')}</div><h3>${t('online')}</h3><div class="muted small">${t('roomCode')}</div>
      <div class="code">${code}</div><div class="spinner"></div><p class="muted">${t('waitingFriend')}</p>
      <button class="btn primary" id="ish">${ic('share')} ${t('shareLink')}</button><button class="btn" id="icp">${ic('copy')} ${t('copyLink')}</button>
      <button class="btn" id="ix">${t('menu')}</button></div>`, m => {
      m.onclick = null;
      $('#ish', m).onclick = async () => {
        const text = t('inviteText', { c: code });
        if (navigator.share) { try { await navigator.share({ title: 'Narda', text, url: inviteLink() }); } catch (e) { /* bekor */ } }
        else copyText(text + ' ' + inviteLink());
      };
      $('#icp', m).onclick = () => copyText(inviteLink());
      $('#ix', m).onclick = () => { closeModal(); stopPoll(); G = null; show('home'); };
    });
  }
  function closeInviteIfOpen() { if ($('#invite')) closeModal(); }
  function copyText(s) {
    const ok = () => toast(t('copied'));
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(s).then(ok, () => prompt('', s));
    else prompt('', s);
  }

  const acctBody = () => ACCT ? { login: ACCT.name, acct: ACCT.token } : {};
  async function onlineCreate(v, rated) {
    try { enterOnline(await post(Object.assign({ a: 'create', v, rated: !!rated, name: P.name, init: N.newGame(v) }, acctBody()))); }
    catch (e) { netErr(e); if (e.message === 'needAccount') show('auth'); }
  }
  async function onlineJoin(code, token) {
    try {
      enterOnline(await post(Object.assign({ a: 'join', room: code, token: token || '', name: P.name }, acctBody())));
    } catch (e) {
      if (token && e.message === 'roomNotFound') store.del('online');
      netErr(e);
      if (e.message === 'needAccount') show('auth', code);
    }
  }

  function renderGameScreen() {
    app.innerHTML = `<div class="game">
      <div class="topbar">
        <button class="icon" id="gback">${ic('left')}</button>
        <div class="title small" id="gtitle"></div>
        <button class="icon" id="gmenu">${ic('more')}</button>
      </div>
      <div class="infobar" id="info"></div>
      <div class="board-wrap" id="bw"></div>
      <div class="status" id="status"></div>
      <div class="coach" id="coach" hidden></div>
      <div class="controls" id="ctl"></div>
    </div>`;
    $('#gback').onclick = () => {
      if (isOnline()) { if (G.phase !== 'over' && G.phase !== 'wait' && !confirm(t('exitConfirm'))) return; stopPoll(); }
      else saveGame();
      G = null; show('home');
    };
    $('#gmenu').onclick = () => {
      modal(`<button class="btn menu-i" id="mA">${ic('route')} ${t('arrows')}<i class="sw ${S.arrows ? 'on' : ''}"></i></button>
        ${coachOn() ? `<button class="btn menu-i" id="mG">${ic('target')} ${t('autoArrows')}<i class="sw ${S.autoArrows ? 'on' : ''}"></i></button>
        <button class="btn menu-i" id="mC">${ic('star')} ${t('coach')}<i class="sw ${S.coach ? 'on' : ''}"></i></button>` : ''}
        ${isOnline() ? `<button class="btn menu-i" id="mI">${ic('share')} ${t('shareLink')} · ${G.online.room}</button>` : ''}
        <button class="btn danger menu-i" id="mS">${ic('flag')} ${t('surrender')}</button>
        <button class="btn" id="mX">${t('back')}</button>`, m => {
        $('#mA', m).onclick = () => { S.arrows = !S.arrows; saveS(); closeModal(); renderGame(); };
        const mg = $('#mG', m); if (mg) mg.onclick = () => { S.autoArrows = !S.autoArrows; saveS(); closeModal(); autoArrows(); renderGame(); };
        const mc = $('#mC', m); if (mc) mc.onclick = () => { S.coach = !S.coach; saveS(); closeModal(); };
        const mi = $('#mI', m); if (mi) mi.onclick = () => { closeModal(); copyText(inviteLink()); };
        $('#mS', m).onclick = () => { closeModal(); surrender(); };
        $('#mX', m).onclick = closeModal;
      });
    };
    $('#bw').onclick = onBoardClick;
    renderGame();
  }

  function currentOptions() {
    if (!G || G.phase !== 'move' || !isHumanTurn()) return [];
    const k = N.key(G.s) + G.rem.join('') + G.need;
    if (G._optKey !== k) { G._opts = N.nextSteps(G.s, G.s.turn, G.rem, G.need, G.played.length ? 0 : G.forceDie); G._optKey = k; }
    return G._opts;
  }

  function renderInfo() {
    if (screen !== 'game' || !G || !$('#info')) return;
    const me = myColor(), op = 1 - me;
    const first = G.opp === 'human' ? W : me, second = 1 - first;
    const dot = pl => isOnline() && pl !== me ? `<i class="dot ${G.online.alive && G.online.alive[pl] ? 'on' : ''}"></i>` : '';
    let info = `<span class="pc ${first === W ? 'w' : 'b'}"><i class="chip"></i>${esc(nameOf(first))}: ${N.pip(G.s, first)}</span>
      <span class="muted small">${t('pips')}</span>
      <span class="pc ${second === W ? 'w' : 'b'}">${dot(second)}<i class="chip"></i>${esc(nameOf(second))}: ${N.pip(G.s, second)}</span>`;
    if (coachOn() && S.showProb && G.phase !== 'wait') {
      const p = Math.round(AI.winProb(AI.evaluate(G.s, me)) * 100);
      info += `<div class="prob"><div style="width:${p}%"></div><span>${t('winChance')}: ${p}%</span></div>`;
    }
    if (isOnline() && G.online.alive && !G.online.alive[op] && G.phase !== 'wait') info += `<div class="small muted center offline">${ic('wifiOff')} ${t('oppOffline', { p: esc(nameOf(op)) })}</div>`;
    $('#info').innerHTML = info;
  }

  function renderGame() {
    if (screen !== 'game' || !G || !$('#bw')) return;
    const pl = G.s.turn;
    const opts = currentOptions();
    const sources = Array.from(new Set(opts.map(o => o.from)));
    const targets = G.selected !== null ? opts.filter(o => o.from === G.selected).map(o => o.to) : [];
    const humanView = isHumanTurn() && G.phase === 'move';
    $('#bw').innerHTML = renderBoard(G.s, {
      pl: humanView ? pl : undefined, sources: humanView ? sources : [], targets, selected: G.selected,
      dice: G.dice, dicePl: G.phase === 'opening' ? myColor() : pl, diceRoll: G.diceRoll, pathArrows: S.arrows, lastArrows: G.lastArrows,
      hintArrows: G.hintArrows || (G.coachBest && G.showCoachBest ? stepsArrows(G.coachBest.start, G.coachBest.pl, G.coachBest.steps, '#22c55e', 8) : ''),
      clickable: humanView
    });
    const lvl = G.opp === 'cpu' ? ' · ' + t(G.level) : '';
    const mode = (isOnline() ? G.online.room + ' · ' : '') + (G.rated ? t('rated') : t('unrated'));
    $('#gtitle').innerHTML = `${G.v === 'long' ? t('vLong') : t('vShort')}${lvl} · ${mode}`;
    renderInfo();
    $('#status').textContent = G.status || '';
    const cEl = $('#coach');
    if (G.coachMsg && coachOn()) {
      cEl.hidden = false; cEl.className = 'coach ' + G.coachMsg.cls;
      cEl.innerHTML = G.coachMsg.html + (G.coachBest ? `<button class="link" id="cshow">${ic(G.showCoachBest ? 'x' : 'eye')}</button>` : '');
      const cs = $('#cshow'); if (cs) cs.onclick = () => { G.showCoachBest = !G.showCoachBest; renderGame(); };
    } else cEl.hidden = true;
    let ctl = '';
    if (G.phase === 'roll' && isHumanTurn()) ctl += `<button class="btn primary big-btn" id="roll">${ic('dice')} ${t('roll')}</button>`;
    if ((G.phase === 'move' || G.phase === 'confirm') && isHumanTurn()) {
      ctl += `<button class="btn" id="undo" ${G.hist.length ? '' : 'disabled'}>${ic('undo')}<span>${t('undo')}</span></button>`;
      if (coachOn() && S.hints && G.phase === 'move') ctl += `<button class="btn hint" id="hint">${ic('bulb')}<span>${t('hint')}</span></button>`;
      ctl += `<button class="btn primary" id="done" ${G.phase === 'confirm' ? '' : 'disabled'}>${ic('check')}<span>${t('done')}</span></button>`;
    }
    if (G.phase === 'over') ctl += `<button class="btn primary" id="again">${isOnline() ? t('rematch') : t('again')}</button>`;
    $('#ctl').innerHTML = ctl;
    const r = $('#roll'); if (r) r.onclick = () => { G.coachMsg = null; G.coachBest = null; G.showCoachBest = false; rollFor(G.s.turn); };
    const u = $('#undo'); if (u) u.onclick = undo;
    const d = $('#done'); if (d) d.onclick = () => finishTurn(false);
    const hn = $('#hint'); if (hn) hn.onclick = showHint;
    const ag = $('#again'); if (ag) ag.onclick = again;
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
      if (G.selected === rel && dests.length === 1) { doStep(opts.find(o => o.from === rel)); return; }
      G.selected = rel;
    } else {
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
  const qRoom = (new URLSearchParams(location.search).get('room') || '').toUpperCase();
  if (qRoom) history.replaceState(null, '', location.pathname);
  const onl0 = store.get('online', null);
  if (qRoom && onl0 && onl0.room === qRoom) onlineJoin(onl0.room, onl0.token);
  else if (!ACCT && !store.get('guest', false)) show('auth', qRoom || undefined);
  else if (qRoom) show('online', qRoom);
  else show('home');
  pullProfile();
})();

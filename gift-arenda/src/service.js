'use strict';
// Business rules: listings, rentals, automatic gift delivery and return, balances.
const crypto = require('node:crypto');
const cfg = require('./config');
const { tx } = require('./db');

class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }
const bad = m => new HttpError(400, m);
const int = (v, name, min = 0, max = 1e9) => {
  const n = Number(v);
  if (!Number.isInteger(n) || n < min || n > max) throw bad(`${name}: ${min}..${max} oralig'idagi butun son kiriting`);
  return n;
};
const DAY = 86400e3;
const sum = n => `${Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} so'm`;
const dur = m => m < 60 ? `${m} daqiqa` : m < 1440 ? `${+(m / 60).toFixed(1)} soat` : `${+(m / 1440).toFixed(1)} kun`;
const fmtTime = ms => new Date(ms).toLocaleString('uz-UZ', { timeZone: 'Asia/Tashkent', hour12: false }).slice(0, 17);

function make(db, tg, now = () => Date.now()) {
  const q = sql => db.prepare(sql);
  const one = (sql, ...a) => q(sql).get(...a);
  const all = (sql, ...a) => q(sql).all(...a);
  const run = (sql, ...a) => q(sql).run(...a);
  const isAdmin = id => cfg.adminIds.includes(Number(id));

  const notify = (chatId, text, buttons) => tg.call('sendMessage', {
    chat_id: chatId, text, parse_mode: 'HTML', disable_web_page_preview: true,
    ...(buttons ? { reply_markup: { inline_keyboard: buttons } } : {}),
  }).catch(e => console.error('notify', chatId, e.message));
  const notifyAdmins = text => Promise.all(cfg.adminIds.map(id => notify(id, text)));
  const esc = s => String(s ?? '').replace(/[<>&]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' }[c]));

  // ---- users and money ----
  function upsertUser(u) {
    run(`INSERT INTO users(id, username, first_name, photo_url, created_at) VALUES(?,?,?,?,?)
         ON CONFLICT(id) DO UPDATE SET username=excluded.username, first_name=excluded.first_name,
         photo_url=COALESCE(excluded.photo_url, users.photo_url)`,
      u.id, u.username || null, u.first_name || '', u.photo_url || null, now());
    return one('SELECT * FROM users WHERE id=?', u.id);
  }
  const user = id => one('SELECT * FROM users WHERE id=?', id);
  // Must be called inside tx(). Throws if the balance would go negative.
  function move(userId, amount, kind, ref, memo) {
    if (!amount) return;
    const u = user(userId);
    if (!u) throw bad('Foydalanuvchi topilmadi');
    if (u.balance + amount < 0) throw bad(`Balans yetarli emas: kerak ${sum(-amount)}, bor ${sum(u.balance)}`);
    run('UPDATE users SET balance=balance+? WHERE id=?', amount, userId);
    run('INSERT INTO ledger(user_id, kind, amount, ref, memo, created_at) VALUES(?,?,?,?,?,?)', userId, kind, amount, ref, memo, now());
  }

  // ---- business connections ----
  function saveConnection(bc) {
    const r = bc.rights || {};
    upsertUser(bc.user);
    run(`INSERT INTO connections(id, user_id, user_chat_id, can_view, can_transfer, can_stars, enabled, updated_at)
         VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET can_view=excluded.can_view, can_transfer=excluded.can_transfer,
         can_stars=excluded.can_stars, enabled=excluded.enabled, updated_at=excluded.updated_at`,
      bc.id, bc.user.id, bc.user_chat_id, r.can_view_gifts_and_stars ? 1 : 0, r.can_transfer_and_upgrade_gifts ? 1 : 0,
      r.can_transfer_stars ? 1 : 0, bc.is_enabled ? 1 : 0, now());
    const c = connection(bc.user.id);
    const ok = c && c.can_view && c.can_transfer;
    if (bc.is_enabled && ok) notify(bc.user_chat_id, '✅ Bot Telegram Business hisobingizga ulandi. Endi giftlaringizni ijaraga qo\'yishingiz va ijaraga olishingiz mumkin — hammasi avtomatik.');
    else if (bc.is_enabled) notify(bc.user_chat_id, '⚠️ Bot ulandi, lekin ruxsatlar yetarli emas. Telegram → Sozlamalar → Telegram Business → Chat-botlar → botni tanlab, <b>Sovg\'alar va yulduzlar</b> bo\'limidagi barcha ruxsatlarni yoqing.');
    else {
      const active = all(`SELECT r.* FROM rentals r WHERE r.renter_id=? AND r.status IN ('active','overdue','returning')`, bc.user.id);
      for (const r of active) {
        notify(bc.user.id, `⚠️ Bot uzildi, lekin sizda #${r.id} ijara bor. Ijara tugaganda gift avtomatik qaytarilishi uchun botni qayta ulang, aks holda garov puli egasiga o'tadi.`);
        notify(r.owner_id, `⚠️ #${r.id} ijarachisi botni uzib qo'ydi. Qayta ulamasa, garov sizga o'tadi.`);
      }
    }
  }
  // Latest enabled connection of a user.
  const connection = userId => one('SELECT * FROM connections WHERE user_id=? AND enabled=1 ORDER BY updated_at DESC LIMIT 1', userId);
  const connStatus = userId => {
    const c = connection(userId);
    return { connected: !!c, canView: !!(c && c.can_view), canTransfer: !!(c && c.can_transfer), canStars: !!(c && c.can_stars) };
  };

  async function businessGifts(connId) {
    const out = []; let offset;
    for (let i = 0; i < 50; i++) {
      const r = await tg.call('getBusinessAccountGifts', { business_connection_id: connId, limit: 100, ...(offset ? { offset } : {}) });
      out.push(...(r.gifts || []));
      if (!r.next_offset || !(r.gifts || []).length) break;
      offset = r.next_offset;
    }
    return out.filter(g => g.type === 'unique');
  }
  async function findGift(connId, giftName) {
    return (await businessGifts(connId)).find(g => g.gift.name === giftName);
  }

  // Imports the owner's unique gifts as draft listings and marks the ones that left the account.
  const onlyAdmin = userId => { if (!cfg.openMarket && !isAdmin(userId)) throw new HttpError(403, 'E\'lonlarni faqat administrator qo\'shadi'); };
  async function syncGifts(userId) {
    onlyAdmin(userId);
    const c = connection(userId);
    if (!c) throw bad('Avval botni Telegram Business hisobingizga ulang (Profil → Ulash yo\'riqnomasi)');
    if (!c.can_view) throw bad('Botga "Sovg\'alarni ko\'rish" ruxsatini bering');
    const gifts = await businessGifts(c.id);
    const seen = new Set();
    tx(db, () => {
      for (const og of gifts) {
        const g = og.gift; seen.add(g.name);
        const st = g.model && g.model.sticker;
        const cols = (g.backdrop && g.backdrop.colors) || {};
        const title = `${g.base_name} #${g.number}`;
        const ex = one('SELECT * FROM listings WHERE owner_id=? AND gift_name=?', userId, g.name);
        const vals = [title, g.base_name, g.model && g.model.name, g.backdrop && g.backdrop.name, g.symbol && g.symbol.name,
          cols.center_color ?? null, cols.edge_color ?? null, st && st.thumbnail ? st.thumbnail.file_id : st && st.file_id,
          st && st.file_id, og.transfer_star_count || 0];
        if (ex) {
          run(`UPDATE listings SET title=?, collection=?, model=?, backdrop=?, symbol=?, color_center=?, color_edge=?,
               thumb_file_id=?, sticker_file_id=?, transfer_cost=?, updated_at=?,
               status=CASE WHEN status IN ('gone','lost') THEN 'draft' ELSE status END WHERE id=?`, ...vals, now(), ex.id);
          if (!og.can_be_transferred) run(`UPDATE listings SET status='hidden' WHERE id=? AND status='active'`, ex.id);
        } else {
          run(`INSERT INTO listings(owner_id, kind, delivery, gift_name, title, collection, model, backdrop, symbol, color_center,
               color_edge, thumb_file_id, sticker_file_id, transfer_cost, status, created_at, updated_at)
               VALUES(?, 'gift', 'auto', ?,?,?,?,?,?,?,?,?,?,?, 'draft', ?, ?)`, userId, g.name, ...vals, now(), now());
        }
      }
      // A gift that is out on rent is in the renter's account, so it is missing here on purpose.
      for (const l of all(`SELECT id, gift_name FROM listings WHERE owner_id=? AND kind='gift' AND status IN ('draft','active','hidden')`, userId))
        if (!seen.has(l.gift_name)) run(`UPDATE listings SET status='gone', updated_at=? WHERE id=?`, now(), l.id);
    });
    return { imported: gifts.length, transferable: gifts.filter(g => g.can_be_transferred).length };
  }

  // ---- listings ----
  const PUBLIC = `l.id, l.kind, l.delivery, l.title, l.description, l.gift_name, l.collection, l.model, l.backdrop, l.symbol, l.color_center,
    l.color_edge, l.transfer_cost, l.price_per_day, l.deposit, l.min_days, l.max_days, l.status, l.rent_count, l.created_at,
    l.owner_id, u.first_name AS owner_name, u.username AS owner_username,
    (l.thumb_file_id IS NOT NULL) AS has_image, (l.sticker_file_id IS NOT NULL AND l.sticker_file_id NOT LIKE 'demo:%') AS has_sticker,
    (SELECT end_at FROM rentals r WHERE r.listing_id=l.id AND r.status IN ('delivering','awaiting_owner','active') ORDER BY id DESC LIMIT 1) AS busy_until`;

  function listings(f = {}) {
    const where = [`l.status IN ('active','rented')`], args = [];
    if (['gift', 'username', 'number', 'other'].includes(f.kind)) { where.push('l.kind=?'); args.push(f.kind); }
    if (f.q) { where.push(`(l.title LIKE ? OR l.model LIKE ? OR l.collection LIKE ?)`); const s = `%${String(f.q).slice(0, 50)}%`; args.push(s, s, s); }
    if (f.collection) { where.push('l.collection=?'); args.push(String(f.collection)); }
    if (f.backdrop) { where.push('l.backdrop=?'); args.push(String(f.backdrop)); }
    const order = { cheap: 'l.price_per_day ASC', expensive: 'l.price_per_day DESC', popular: 'l.rent_count DESC, l.id DESC' }[f.sort] || 'l.id DESC';
    return all(`SELECT ${PUBLIC} FROM listings l JOIN users u ON u.id=l.owner_id WHERE ${where.join(' AND ')}
                ORDER BY (l.status='rented'), ${order} LIMIT 200`, ...args);
  }
  const listing = id => one(`SELECT ${PUBLIC} FROM listings l JOIN users u ON u.id=l.owner_id WHERE l.id=?`, id);
  function filters() {
    return {
      kinds: all(`SELECT kind AS name, COUNT(*) AS n FROM listings WHERE status IN ('active','rented') GROUP BY kind`),
      collections: all(`SELECT collection AS name, COUNT(*) AS n FROM listings WHERE status IN ('active','rented') AND collection IS NOT NULL GROUP BY collection ORDER BY n DESC`),
      backdrops: all(`SELECT backdrop AS name, COUNT(*) AS n FROM listings WHERE status IN ('active','rented') AND backdrop IS NOT NULL GROUP BY backdrop ORDER BY n DESC`),
    };
  }
  const myListings = userId => all(`SELECT ${PUBLIC} FROM listings l JOIN users u ON u.id=l.owner_id WHERE l.owner_id=? AND l.status!='gone' ORDER BY l.status='draft', l.id DESC`, userId);

  // Create a username/number/other listing, or change price and status of any own listing.
  function saveListing(userId, b) {
    onlyAdmin(userId);
    const price = int(b.price_per_day, 'Kunlik narx', 1, 1e6), deposit = int(b.deposit || 0, 'Garov', 0, 1e7);
    const minD = int(b.min_days || 1, 'Min kun', 1, cfg.maxDays), maxD = int(b.max_days || 7, 'Max kun', minD, cfg.maxDays);
    const status = b.status === 'hidden' ? 'hidden' : 'active';
    if (b.id) {
      const l = one('SELECT * FROM listings WHERE id=? AND owner_id=?', int(b.id, 'id', 1), userId);
      if (!l) throw new HttpError(404, 'E\'lon topilmadi');
      if (['lost', 'gone'].includes(l.status)) throw bad('Bu e\'lon endi faol emas');
      const nextStatus = l.status === 'rented' ? 'rented' : status;
      const desc = b.description !== undefined ? String(b.description).slice(0, 300) : l.description;
      run(`UPDATE listings SET price_per_day=?, deposit=?, min_days=?, max_days=?, status=?, description=?, updated_at=? WHERE id=?`,
        price, deposit, minD, maxD, nextStatus, desc, now(), l.id);
      return listing(l.id);
    }
    const kind = ['username', 'number', 'other'].includes(b.kind) ? b.kind : null;
    if (!kind) throw bad('Turini tanlang: username, raqam yoki boshqa (giftlar avtomatik import qilinadi)');
    let title = String(b.title || '').trim();
    if (kind === 'username') { title = '@' + title.replace(/^@/, ''); if (!/^@[a-zA-Z][a-zA-Z0-9_]{3,31}$/.test(title)) throw bad('Username noto\'g\'ri'); }
    if (kind === 'number') { const d = title.replace(/\D/g, ''); if (!/^888\d{4,8}$/.test(d)) throw bad('Raqam +888 bilan boshlanishi kerak'); title = '+' + d.replace(/^(888)(\d{4})(\d+)$/, '$1 $2 $3'); }
    if (kind === 'other' && (title.length < 2 || title.length > 60)) throw bad('Nomini yozing (2–60 belgi)');
    const r = run(`INSERT INTO listings(owner_id, kind, delivery, title, description, price_per_day, deposit, min_days, max_days, status, created_at, updated_at)
                   VALUES(?,?, 'manual', ?,?,?,?,?,?,?,?,?)`, userId, kind, title, String(b.description || '').slice(0, 300), price, deposit, minD, maxD, status, now(), now());
    return listing(Number(r.lastInsertRowid));
  }

  // ---- rentals ----
  const rental = id => one('SELECT * FROM rentals WHERE id=?', id);
  function rentalView(r) {
    const l = listing(r.listing_id);
    return { ...r, minutes: r.minutes || r.days * 1440, listing: l, renter: user(r.renter_id) && { id: r.renter_id, first_name: user(r.renter_id).first_name, username: user(r.renter_id).username } };
  }
  function myRentals(userId) {
    return {
      renting: all(`SELECT * FROM rentals WHERE renter_id=? ORDER BY status NOT IN ('active','overdue','returning','delivering','awaiting_owner'), id DESC LIMIT 100`, userId).map(rentalView),
      lending: all(`SELECT * FROM rentals WHERE owner_id=? ORDER BY status NOT IN ('active','overdue','returning','delivering','awaiting_owner'), id DESC LIMIT 100`, userId).map(rentalView),
    };
  }

  // Price is prorated per minute from the daily price, rounded up to 10 so'm.
  const priceFor = (l, minutes) => Math.max(10, Math.ceil(l.price_per_day * minutes / 1440 / 10) * 10);

  async function rent(renterId, listingId, minutesIn) {
    const l = one('SELECT * FROM listings WHERE id=?', int(listingId, 'id', 1));
    if (!l || l.status !== 'active') throw bad('Bu e\'lon hozir ijaraga berilmaydi');
    if (l.owner_id === renterId) throw bad('O\'z e\'loningizni ijaraga ololmaysiz');
    let auto = false;
    const minutes = int(minutesIn, 'Muddat (daqiqa)', cfg.minMinutes, l.max_days * 1440);
    const days = Math.ceil(minutes / 1440);
    if (l.kind === 'gift') {
      const rc = connection(renterId), oc = connection(l.owner_id);
      // Renters without Telegram Premium cannot connect the bot (Business needs Premium): they return the gift by hand.
      auto = !!(rc && rc.can_view && rc.can_transfer);
      if (!auto && rc && rc.enabled && !(rc.can_view && rc.can_transfer)) throw bad('Botga gift ruxsatlari yetmaydi: Business sozlamalarida "Sovg\'alar" ruxsatlarini yoqing yoki botni uzing (qo\'lda qaytarish).');
      if (auto && l.transfer_cost > 0 && !rc.can_stars) throw bad(`Bu giftni qaytarish ${l.transfer_cost} ⭐ turadi: botga "Yulduzlarni o'tkazish" ruxsatini bering va hisobingizda shuncha yulduz bo'lsin`);
      if (auto && l.transfer_cost > 0) {
        const bal = await tg.call('getBusinessAccountStarBalance', { business_connection_id: rc.id }).catch(() => null);
        if (bal && bal.amount < l.transfer_cost) throw bad(`Giftni qaytarish uchun Telegram hisobingizda ${l.transfer_cost} ⭐ bo'lishi kerak (hozir ${bal.amount} ⭐)`);
      }
      if (!oc || !oc.can_transfer) throw bad('Egasining boti uzilgan, hozir ijaraga berib bo\'lmaydi');
      if (!auto && !l.deposit) throw bad('Bu giftni faqat botni Telegram Business\'ga ulagan ijarachi olishi mumkin (Premium kerak). Garovli e\'lonlarni Premiumsiz ham olish mumkin.');
    }
    const price = priceFor(l, minutes), fee = Math.floor(price * cfg.commissionPct / 100);
    const id = tx(db, () => {
      const ch = run(`UPDATE listings SET status='rented', updated_at=? WHERE id=? AND status='active'`, now(), l.id);
      if (!ch.changes) throw bad('Kimdir sizdan oldin oldi');
      const r = run(`INSERT INTO rentals(listing_id, renter_id, owner_id, days, minutes, price, fee, deposit, manual_return, status, created_at)
                     VALUES(?,?,?,?,?,?,?,?,?,?,?)`, l.id, renterId, l.owner_id, days, minutes, price, fee, l.deposit, l.kind === 'gift' && !auto ? 1 : 0,
        l.delivery === 'auto' ? 'delivering' : 'awaiting_owner', now());
      const rid = Number(r.lastInsertRowid);
      move(renterId, -(price + l.deposit), 'rent', `rental:${rid}`, `${l.title}, ${dur(minutes)}${l.deposit ? ` + garov ${sum(l.deposit)}` : ''}`);
      return rid;
    });
    if (l.delivery === 'auto') await deliver(id);
    else {
      const renter = user(renterId);
      notify(l.owner_id, `🔔 <b>${esc(l.title)}</b> ${dur(minutes)}ga ijaraga olindi.\nIjarachi: ${renter.username ? '@' + esc(renter.username) : esc(renter.first_name)} (id ${renterId})\n\n${l.kind === 'number' ? 'Raqamni' : 'Username'}ni Fragment orqali ijarachi hisobiga biriktiring, so'ng tugmani bosing. ${Math.round(cfg.manualConfirmMs / 3600e3)} soat ichida berilmasa ijara bekor bo'ladi va pul qaytariladi.`,
        [[{ text: '✅ Berdim', callback_data: `dlv:${id}` }]]);
      notify(renterId, `⏳ <b>${esc(l.title)}</b> uchun to'lov qabul qilindi. Egasi topshirgach, ijara vaqti boshlanadi.`);
    }
    return rentalView(rental(id));
  }

  async function deliver(id) {
    const r = rental(id), l = one('SELECT * FROM listings WHERE id=?', r.listing_id);
    try {
      const oc = connection(r.owner_id);
      if (!oc) throw new Error('Egasining boti uzilgan');
      const og = await findGift(oc.id, l.gift_name);
      if (!og) throw new Error('Gift egasining hisobida topilmadi');
      if (!og.can_be_transferred) throw new Error('Gift hozir o\'tkazib bo\'lmaydi');
      await tg.call('transferGift', { business_connection_id: oc.id, owned_gift_id: og.owned_gift_id, new_owner_chat_id: r.renter_id, star_count: og.transfer_star_count || 0 });
    } catch (e) {
      tx(db, () => {
        run(`UPDATE rentals SET status='cancelled', last_error=?, closed_at=? WHERE id=?`, e.message, now(), id);
        run(`UPDATE listings SET status='hidden', updated_at=? WHERE id=?`, now(), l.id);
        move(r.renter_id, r.price + r.deposit, 'refund', `rental:${id}`, `Bekor: ${l.title}`);
      });
      notify(r.renter_id, `❌ <b>${esc(l.title)}</b> topshirilmadi (${esc(e.message)}). ${sum(r.price + r.deposit)} balansingizga qaytarildi.`);
      notify(r.owner_id, `⚠️ <b>${esc(l.title)}</b> ijarachiga o'tkazilmadi: ${esc(e.message)}. E'lon yashirildi — tekshirib, qayta yoqing.`);
      throw bad(`Topshirib bo'lmadi: ${e.message}. Pul balansga qaytarildi.`);
    }
    start(id);
  }

  function start(id) {
    const r = rental(id), l = one('SELECT * FROM listings WHERE id=?', r.listing_id);
    const s = now(), end = s + (r.minutes || r.days * 1440) * 60e3;
    run(`UPDATE rentals SET status='active', start_at=?, end_at=? WHERE id=?`, s, end, id);
    run(`UPDATE listings SET rent_count=rent_count+1 WHERE id=?`, l.id);
    const auto = l.delivery === 'auto';
    notify(r.renter_id, `🎉 <b>${esc(l.title)}</b> ${auto ? 'hisobingizga o\'tkazildi' : 'sizga topshirildi'}!\nIjara tugashi: <b>${fmtTime(end)}</b> (Toshkent).${auto ? '\nVaqt tugaganda u avtomatik egasiga qaytadi. Botni uzmang.' : ''}`);
    notify(r.owner_id, `✅ <b>${esc(l.title)}</b> ijaraga berildi, ${dur(r.minutes || r.days * 1440)}. Tugashi: ${fmtTime(end)}. Daromad (${sum(r.price - r.fee)}) qaytarilgandan so'ng balansingizga tushadi.`);
  }

  // Owner or renter confirms a manual step. Returns the rental.
  async function confirmManual(userId, id, action) {
    const r = rental(int(id, 'id', 1));
    if (!r) throw new HttpError(404, 'Ijara topilmadi');
    const l = one('SELECT * FROM listings WHERE id=?', r.listing_id);
    if (l.delivery !== 'manual' && !r.manual_return) throw bad('Bu ijara avtomatik');
    if (action === 'delivered') {
      if (r.owner_id !== userId) throw new HttpError(403, 'Faqat egasi');
      const ch = run(`UPDATE rentals SET status='delivering' WHERE id=? AND status='awaiting_owner'`, r.id);
      if (!ch.changes) throw bad('Bu ijara topshirishni kutmayapti');
      start(r.id);
    } else if (action === 'returned') {
      if (r.owner_id !== userId) throw new HttpError(403, 'Faqat egasi');
      if (!['active', 'returning', 'overdue'].includes(r.status)) throw bad('Bu ijara faol emas');
      settle(r.id);
    } else throw bad('Noma\'lum amal');
    return rentalView(rental(r.id));
  }

  async function extend(userId, id, minutesIn) {
    const r = rental(int(id, 'id', 1));
    if (!r || r.renter_id !== userId) throw new HttpError(404, 'Ijara topilmadi');
    if (r.status !== 'active') throw bad('Faqat faol ijarani uzaytirish mumkin');
    const l = one('SELECT * FROM listings WHERE id=?', r.listing_id);
    const minutes = int(minutesIn, 'Muddat (daqiqa)', cfg.minMinutes, cfg.maxDays * 1440);
    if ((r.minutes || r.days * 1440) + minutes > cfg.maxDays * 2 * 1440) throw bad('Juda uzoq muddat');
    const price = priceFor(l, minutes), fee = Math.floor(price * cfg.commissionPct / 100);
    tx(db, () => {
      const ch = run(`UPDATE rentals SET minutes=? , days=?, price=price+?, fee=fee+?, end_at=end_at+?, reminded=0 WHERE id=? AND status='active'`, (r.minutes || r.days * 1440) + minutes, Math.ceil(((r.minutes || r.days * 1440) + minutes) / 1440), price, fee, minutes * 60e3, r.id);
      if (!ch.changes) throw bad('Ijara faol emas');
      move(userId, -price, 'extend', `rental:${r.id}`, `${l.title}: +${dur(minutes)}`);
    });
    const nr = rental(r.id);
    notify(r.owner_id, `⏩ <b>${esc(l.title)}</b> ijarasi ${dur(minutes)}ga uzaytirildi. Yangi tugash: ${fmtTime(nr.end_at)}.`);
    return rentalView(nr);
  }

  // Pays the owner, returns the deposit, frees the listing.
  function settle(id) {
    tx(db, () => {
      const r = rental(id);
      const ch = run(`UPDATE rentals SET status='returned', closed_at=?, last_error=NULL WHERE id=? AND status IN ('active','returning','overdue')`, now(), id);
      if (!ch.changes) return;
      run(`UPDATE listings SET status=CASE WHEN status='rented' THEN 'active' ELSE status END, updated_at=? WHERE id=?`, now(), r.listing_id);
      move(r.owner_id, r.price - r.fee, 'income', `rental:${id}`, `Ijara #${id} daromadi`);
      move(r.renter_id, r.deposit, 'deposit_back', `rental:${id}`, `Ijara #${id} garovi`);
      refBonus(r);
    });
    const r = rental(id), l = listing(r.listing_id);
    notify(r.renter_id, `↩️ <b>${esc(l.title)}</b> ijarasi tugadi va egasiga qaytarildi.${r.deposit ? ` Garov ${sum(r.deposit)} balansingizga qaytdi.` : ''} Rahmat!`);
    notify(r.owner_id, `💰 <b>${esc(l.title)}</b> qaytdi. Balansingizga +${sum(r.price - r.fee)} tushdi.`);
  }

  // Takes a gift back from the renter's account. Retries later if Telegram refuses.
  async function reclaim(id) {
    const r = rental(id), l = one('SELECT * FROM listings WHERE id=?', r.listing_id);
    try {
      const rc = connection(r.renter_id);
      if (!rc || !rc.can_transfer) throw new Error('Ijarachining boti uzilgan yoki ruxsat yo\'q');
      const og = await findGift(rc.id, l.gift_name);
      if (!og) throw new Error('Gift ijarachi hisobida topilmadi');
      if (!og.can_be_transferred) throw new Error('Gift hozircha o\'tkazib bo\'lmaydi');
      await tg.call('transferGift', { business_connection_id: rc.id, owned_gift_id: og.owned_gift_id, new_owner_chat_id: r.owner_id, star_count: og.transfer_star_count || 0 });
      settle(id);
      return true;
    } catch (e) {
      const first = r.status === 'active';
      run(`UPDATE rentals SET status='overdue', tries=tries+1, next_try_at=?, last_error=? WHERE id=?`, now() + cfg.retryMs, e.message, id);
      if (first) {
        notify(r.renter_id, `⚠️ <b>${esc(l.title)}</b> ijarasi tugadi, lekin giftni qaytarib bo'lmadi: ${esc(e.message)}.\nBotni Business hisobingizga qayta ulang va giftni hisobingizda saqlang. ${Math.round(cfg.returnGraceMs / 3600e3)} soat ichida qaytmasa, garov egasiga o'tadi.`);
        notify(r.owner_id, `⏳ <b>${esc(l.title)}</b> qaytarilmoqda, muammo: ${esc(e.message)}. Har ${Math.round(cfg.retryMs / 60e3)} daqiqada qayta uriniladi.`);
      }
      return false;
    }
  }

  function forfeit(id) {
    tx(db, () => {
      const r = rental(id);
      const ch = run(`UPDATE rentals SET status='lost', closed_at=? WHERE id=? AND status='overdue'`, now(), id);
      if (!ch.changes) return;
      run(`UPDATE listings SET status='lost', updated_at=? WHERE id=?`, now(), r.listing_id);
      move(r.owner_id, r.price - r.fee + r.deposit, 'compensation', `rental:${id}`, `Ijara #${id}: daromad + garov`);
      refBonus(r);
    });
    const r = rental(id), l = listing(r.listing_id);
    notify(r.owner_id, `🚨 <b>${esc(l.title)}</b> muddatida qaytarilmadi. Balansingizga ${sum(r.price - r.fee + r.deposit)} (daromad + garov) o'tkazildi. Administrator bog'lanadi.`);
    notify(r.renter_id, `🚨 <b>${esc(l.title)}</b> qaytarilmagani uchun garovingiz egasiga o'tkazildi.`);
    notifyAdmins(`🚨 Ijara #${id} (${esc(l.title)}) qaytarilmadi. Ijarachi ${r.renter_id}, egasi ${r.owner_id}. Xato: ${esc(r.last_error)}`);
  }

  // One pass of the background worker.
  let ticking = false;
  async function tick() {
    if (ticking) return; ticking = true;
    try {
      const t = now();
      for (const r of all(`SELECT r.id, r.renter_id, r.end_at, l.title FROM rentals r JOIN listings l ON l.id=r.listing_id WHERE r.status='active' AND r.reminded=0 AND r.end_at-r.start_at>=? AND r.end_at-?<=? AND r.end_at>?`, 3 * 3600e3, t, cfg.remindBeforeMs, t)) {
        run('UPDATE rentals SET reminded=1 WHERE id=?', r.id);
        notify(r.renter_id, `⏰ <b>${esc(r.title)}</b> ijarasi ${Math.max(1, Math.round((r.end_at - t) / 60e3))} daqiqadan so'ng tugaydi. Uzaytirish uchun ilovaga kiring.`);
      }
      for (const r of all(`SELECT r.id, l.delivery, r.manual_return FROM rentals r JOIN listings l ON l.id=r.listing_id WHERE r.status='active' AND r.end_at<=?`, t)) {
        if (r.delivery === 'auto' && !r.manual_return) await reclaim(r.id);
        else {
          run(`UPDATE rentals SET status='returning' WHERE id=?`, r.id);
          const x = rental(r.id), l = listing(x.listing_id);
          notify(x.owner_id, `⌛ <b>${esc(l.title)}</b> ijarasi tugadi. Uni o'zingizga qaytarib oling va tugmani bosing.`, [[{ text: '↩️ Qaytib oldim', callback_data: `ret:${x.id}` }]]);
          notify(x.renter_id, x.manual_return
            ? `⌛ <b>${esc(l.title)}</b> ijarasi tugadi. Giftni Telegram'da egasiga (${x.owner_id}) qaytaring: gift → «Yuborish». ${Math.round(cfg.returnGraceMs / 3600e3)} soat ichida qaytarmasangiz garovingiz egasiga o'tadi.`
            : `⌛ <b>${esc(l.title)}</b> ijarasi tugadi. Egasi uni qaytarib oladi.`);
          notifyAdmins(`⌛ Qo'lda qaytarish: ijara #${x.id} (${esc(l.title)})`);
        }
      }
      // A gift the renter must send back by hand: after the grace period the deposit goes to the owner.
      for (const r of all(`SELECT id FROM rentals WHERE status='returning' AND manual_return=1 AND end_at+?<=?`, cfg.returnGraceMs, t)) {
        run(`UPDATE rentals SET status='overdue', last_error='Ijarachi giftni qaytarmadi' WHERE id=?`, r.id); forfeit(r.id);
      }
      for (const r of all(`SELECT id, end_at FROM rentals WHERE status='overdue' AND next_try_at<=?`, t)) {
        if (!(await reclaim(r.id)) && t - r.end_at > cfg.returnGraceMs) forfeit(r.id);
      }
      for (const r of all(`SELECT id FROM rentals WHERE status='awaiting_owner' AND created_at<=?`, t - cfg.manualConfirmMs)) cancelManual(r.id, 'Egasi vaqtida topshirmadi');
    } catch (e) { console.error('tick', e); }
    finally { ticking = false; }
  }

  function cancelManual(id, reason) {
    const done = tx(db, () => {
      const r = rental(id);
      const ch = run(`UPDATE rentals SET status='cancelled', last_error=?, closed_at=? WHERE id=? AND status='awaiting_owner'`, reason, now(), id);
      if (!ch.changes) return false;
      run(`UPDATE listings SET status='active', updated_at=? WHERE id=? AND status='rented'`, now(), r.listing_id);
      move(r.renter_id, r.price + r.deposit, 'refund', `rental:${id}`, reason);
      return true;
    });
    if (!done) return;
    const r = rental(id), l = listing(r.listing_id);
    notify(r.renter_id, `❌ <b>${esc(l.title)}</b>: ${reason}. ${sum(r.price + r.deposit)} qaytarildi.`);
    notify(r.owner_id, `❌ <b>${esc(l.title)}</b> ijarasi bekor qilindi: ${reason}.`);
  }

  // ---- payments (Telegram Stars) ----
  const starsFor = soms => Math.max(1, Math.ceil(soms / cfg.starRate));
  async function topupLink(userId, somIn) {
    const n = starsFor(int(somIn, 'Miqdor', cfg.minTopup, cfg.maxTopup));
    return { stars: n, sum: n * cfg.starRate, link: await tg.call('createInvoiceLink', {
      title: 'Balansni to\'ldirish', description: `Balansga ${sum(n * cfg.starRate)} (${n} ⭐)`,
      payload: `topup:${userId}:${n}`, currency: 'XTR', prices: [{ label: `${n} ⭐`, amount: n }],
    }) };
  }
  const checkPayload = (p, userId, total) => {
    const m = /^topup:(\d+):(\d+)$/.exec(p || '');
    return m && Number(m[1]) === userId && Number(m[2]) === total && total * cfg.starRate >= cfg.minTopup - cfg.starRate;
  };
  function paid(userId, sp) {
    if (sp.currency !== 'XTR' || !checkPayload(sp.invoice_payload, userId, sp.total_amount)) return false;
    return tx(db, () => {
      if (one('SELECT 1 FROM payments WHERE charge_id=?', sp.telegram_payment_charge_id)) return false;
      const credit = sp.total_amount * cfg.starRate;
      run('INSERT INTO payments(charge_id, user_id, stars, sum, created_at) VALUES(?,?,?,?,?)', sp.telegram_payment_charge_id, userId, sp.total_amount, credit, now());
      move(userId, credit, 'topup', sp.telegram_payment_charge_id, 'Telegram Stars');
      return true;
    });
  }

  function withdraw(userId, amount, details) {
    const n = int(amount, 'Miqdor', cfg.minWithdraw, 1e7);
    const d = String(details || '').trim().slice(0, 200);
    if (d.length < 3) throw bad('Qayerga to\'lash kerakligini yozing (karta, @username va h.k.)');
    const id = tx(db, () => {
      const r = run(`INSERT INTO withdrawals(user_id, amount, details, status, created_at) VALUES(?,?,?, 'pending', ?)`, userId, n, d, now());
      const wid = Number(r.lastInsertRowid);
      move(userId, -n, 'withdraw', `withdraw:${wid}`, 'Yechib olish so\'rovi');
      return wid;
    });
    notifyAdmins(`💸 Yechish so'rovi #${id}: ${sum(n)}, foydalanuvchi ${userId}\n${esc(d)}`);
    return { id };
  }

  const history = userId => all('SELECT kind, amount, memo, created_at FROM ledger WHERE user_id=? ORDER BY id DESC LIMIT 100', userId);

  // Ratings for a period: 'week', 'month' or 'all'. `me` says where the caller stands among renters.
  function top(period = 'all', userId = null) {
    const since = period === 'week' ? now() - 7 * DAY : period === 'month' ? now() - 30 * DAY : 0;
    const ok = `r.status IN ('active','returned','returning','overdue','lost') AND r.created_at>=${Number(since)}`;
    const renters = all(`SELECT u.id, u.first_name, u.username, u.photo_url, COUNT(r.id) AS rentals, COALESCE(SUM(r.price),0) AS spent
                    FROM rentals r JOIN users u ON u.id=r.renter_id WHERE ${ok} GROUP BY u.id ORDER BY spent DESC, rentals DESC LIMIT 50`);
    let me = null;
    if (userId) {
      const i = renters.findIndex(x => x.id === userId);
      const mine = i >= 0 ? renters[i].spent : 0, tenth = renters[9] ? renters[9].spent : 0;
      me = { rank: i >= 0 ? i + 1 : null, spent: mine, need: i >= 0 && i < 10 ? 0 : Math.max(1, tenth - mine + 1) };
    }
    return {
      period, me,
      renters: renters.slice(0, 20),
      owners: all(`SELECT u.id, u.first_name, u.username, u.photo_url, COUNT(r.id) AS rentals, COALESCE(SUM(r.price - r.fee),0) AS earned
                   FROM rentals r JOIN users u ON u.id=r.owner_id WHERE ${ok} GROUP BY u.id ORDER BY earned DESC LIMIT 20`),
      items: all(`SELECT ${PUBLIC}, (SELECT COUNT(*) FROM rentals r WHERE r.listing_id=l.id AND ${ok}) AS period_count
                  FROM listings l JOIN users u ON u.id=l.owner_id WHERE l.status IN ('active','rented') AND l.rent_count>0
                  ORDER BY period_count DESC, l.rent_count DESC LIMIT 20`),
    };
  }

  // ---- referrals ----
  // The inviter gets refPct% of the platform fee of every finished rental of the people they invited.
  function refBonus(r) {
    const u = user(r.renter_id);
    const bonus = Math.floor(r.fee * cfg.refPct / 100);
    if (u && u.ref_by && bonus > 0 && user(u.ref_by)) move(u.ref_by, bonus, 'referral', `rental:${r.id}`, `Referal bonusi: ${u.first_name || u.id}`);
  }
  function setRef(userId, refId) {
    refId = Number(refId);
    const u = user(userId);
    if (!u || u.ref_by || !refId || refId === userId || !user(refId)) return false;
    if (one('SELECT 1 FROM rentals WHERE renter_id=? LIMIT 1', userId)) return false; // only new users
    run('UPDATE users SET ref_by=? WHERE id=? AND ref_by IS NULL', refId, userId);
    return true;
  }
  function refInfo(userId) {
    return {
      pct: cfg.refPct, commission: cfg.commissionPct,
      link: cfg.botUsername ? `https://t.me/${cfg.botUsername}?start=ref_${userId}` : null,
      web: cfg.baseUrl ? `${cfg.baseUrl}/?ref=${userId}` : null,
      invited: one('SELECT COUNT(*) AS n FROM users WHERE ref_by=?', userId).n,
      earned: one(`SELECT COALESCE(SUM(amount),0) AS s FROM ledger WHERE user_id=? AND kind='referral'`, userId).s,
    };
  }

  // ---- Telegram services: gifts and Premium, paid from the balance ----
  const PREMIUM = [{ months: 3, stars: 1000 }, { months: 6, stars: 1500 }, { months: 12, stars: 2500 }];
  const markup = n => Math.ceil(n * cfg.starRate * (100 + cfg.servicePct) / 100 / 100) * 100;
  let catalog = null, catalogAt = 0;
  async function giftCatalog() {
    if (!catalog || now() - catalogAt > 10 * 60e3) {
      const r = await tg.call('getAvailableGifts');
      catalog = (r.gifts || []).map(g => ({ id: g.id, stars: g.star_count, price: markup(g.star_count),
        sticker: g.sticker && g.sticker.file_id, thumb: g.sticker && g.sticker.thumbnail && g.sticker.thumbnail.file_id,
        emoji: g.sticker && g.sticker.emoji, left: g.remaining_count ?? null, total: g.total_count ?? null }));
      catalogAt = now();
    }
    return catalog;
  }
  async function services() {
    let gifts = [];
    try { gifts = (await giftCatalog()).map(({ sticker, thumb, ...g }) => g); } catch (e) { console.error('getAvailableGifts', e.message); }
    return { gifts, premium: PREMIUM.map(p => ({ ...p, price: markup(p.stars) })), pct: cfg.servicePct };
  }
  const giftFile = id => catalog && catalog.find(g => g.id === id);
  function findRecipient(userId, to) {
    const name = String(to || '').trim().replace(/^@/, '');
    if (!name) return user(userId);
    const u = one('SELECT * FROM users WHERE lower(username)=lower(?)', name);
    if (!u) throw bad(`@${name} hali botni ishga tushirmagan. U avval @${cfg.botUsername || 'bot'} ga /start yozsin.`);
    return u;
  }
  async function buyService(userId, b) {
    const target = findRecipient(userId, b.to);
    const text = String(b.text || '').slice(0, 120) || undefined;
    let kind, item, price, call;
    if (b.kind === 'gift') {
      const g = (await giftCatalog()).find(x => x.id === String(b.giftId));
      if (!g) throw bad('Bu gift hozir mavjud emas');
      kind = 'gift'; item = g.id; price = g.price;
      call = () => tg.call('sendGift', { user_id: target.id, gift_id: g.id, ...(text ? { text } : {}) });
    } else if (b.kind === 'premium') {
      const p = PREMIUM.find(x => x.months === Number(b.months));
      if (!p) throw bad('Muddatni tanlang: 3, 6 yoki 12 oy');
      kind = 'premium'; item = `${p.months}m`; price = markup(p.stars);
      call = () => tg.call('giftPremiumSubscription', { user_id: target.id, month_count: p.months, star_count: p.stars, ...(text ? { text } : {}) });
    } else throw bad('Xizmat turi noto\'g\'ri');
    const label = kind === 'gift' ? 'Telegram gift' : `Telegram Premium ${item.replace('m', ' oy')}`;
    const who = target.id === userId ? '' : ` → ${target.username ? '@' + target.username : target.first_name}`;
    const id = tx(db, () => {
      const r = run(`INSERT INTO orders(user_id, target_id, kind, item, stars, status, created_at) VALUES(?,?,?,?,?, 'pending', ?)`, userId, target.id, kind, item, price, now());
      const oid = Number(r.lastInsertRowid);
      move(userId, -price, 'service', `order:${oid}`, `${label}${who}`);
      return oid;
    });
    try { await call(); }
    catch (e) {
      tx(db, () => {
        run(`UPDATE orders SET status='failed', error=? WHERE id=?`, String(e.message).slice(0, 300), id);
        move(userId, price, 'refund', `order:${id}`, `${label} qaytarildi`);
      });
      notifyAdmins(`⚠️ Buyurtma #${id} (${label}) bajarilmadi: ${esc(e.message)}. Botning Stars balansini tekshiring.`);
      throw bad(`Telegram rad etdi, pul qaytarildi: ${e.message}`);
    }
    run(`UPDATE orders SET status='done' WHERE id=?`, id);
    if (target.id !== userId) notify(target.id, `🎁 Sizga <b>${esc(label)}</b> yuborildi!`);
    return { id, price, balance: user(userId).balance };
  }

  function me(u) {
    const x = user(u.id);
    return { id: x.id, first_name: x.first_name, username: x.username, photo_url: x.photo_url, balance: x.balance,
      active: one(`SELECT COUNT(*) AS n FROM rentals WHERE renter_id=? AND status IN ('active','delivering','awaiting_owner')`, x.id).n,
      admin: isAdmin(x.id), connection: connStatus(x.id),
      income: one(`SELECT COALESCE(SUM(amount),0) AS s FROM ledger WHERE user_id=? AND kind IN ('income','compensation')`, x.id).s };
  }

  // ---- website login through the bot ----
  const sha = x => crypto.createHash('sha256').update(String(x)).digest('hex');
  function startLogin() {
    const code = crypto.randomBytes(16).toString('hex');
    run('DELETE FROM login_codes WHERE expires_at<?', now());
    run('INSERT INTO login_codes(code_hash, user_id, expires_at) VALUES(?, NULL, ?)', sha(code), now() + cfg.loginCodeTtlMs);
    return { code, link: cfg.botUsername ? `https://t.me/${cfg.botUsername}?start=login_${code}` : null, ttl: cfg.loginCodeTtlMs };
  }
  // Called by the bot when the user opens the login link. Returns false if the code is unknown or used.
  function approveLogin(code, tgUser) {
    if (!/^[0-9a-f]{32}$/.test(code)) return false;
    upsertUser(tgUser);
    return run('UPDATE login_codes SET user_id=? WHERE code_hash=? AND user_id IS NULL AND expires_at>?', tgUser.id, sha(code), now()).changes === 1;
  }
  function checkLogin(code) {
    if (!/^[0-9a-f]{32}$/.test(String(code))) throw bad('Kod noto\'g\'ri');
    const row = one('SELECT * FROM login_codes WHERE code_hash=?', sha(code));
    if (!row || row.expires_at < now()) throw new HttpError(410, 'Kod eskirdi, qaytadan urinib ko\'ring');
    if (!row.user_id) return { pending: true };
    run('DELETE FROM login_codes WHERE code_hash=?', row.code_hash);
    return { token: createSession(row.user_id) };
  }
  function createSession(userId) {
    const token = crypto.randomBytes(32).toString('hex');
    run('DELETE FROM sessions WHERE expires_at<?', now());
    run('INSERT INTO sessions(token_hash, user_id, expires_at) VALUES(?,?,?)', sha(token), userId, now() + cfg.sessionTtlMs);
    return token;
  }
  function userByToken(token) {
    if (!token || !/^[0-9a-f]{64}$/.test(token)) return null;
    const s = one('SELECT user_id FROM sessions WHERE token_hash=? AND expires_at>?', sha(token), now());
    return s ? user(s.user_id) : null;
  }
  // Password sign-in for the /admin panel: signs in as the first administrator.
  const loginFails = new Map();
  function adminLogin(password, ip) {
    const f = loginFails.get(ip) || { n: 0, t: 0 };
    if (f.n >= 5 && now() - f.t < 10 * 60e3) throw new HttpError(429, 'Juda ko\'p urinish. 10 daqiqadan so\'ng urining');
    const want = Buffer.from(sha(cfg.adminPassword || '\0')), got = Buffer.from(sha(String(password || '')));
    if (!cfg.adminPassword || !cfg.adminIds.length || !crypto.timingSafeEqual(want, got)) {
      loginFails.set(ip, { n: f.n + 1, t: now() });
      throw new HttpError(403, cfg.adminPassword ? 'Parol noto\'g\'ri' : 'Parol sozlanmagan (ADMIN_PASSWORD)');
    }
    loginFails.delete(ip);
    const id = cfg.adminIds[0];
    if (!user(id)) upsertUser({ id, first_name: 'Admin' });
    return { token: createSession(id) };
  }
  const logout = token => { if (token) run('DELETE FROM sessions WHERE token_hash=?', sha(token)); };

  // ---- favorites and stats ----
  const favorites = userId => all(`SELECT ${PUBLIC} FROM favorites f JOIN listings l ON l.id=f.listing_id JOIN users u ON u.id=l.owner_id
    WHERE f.user_id=? AND l.status IN ('active','rented') ORDER BY f.created_at DESC`, userId);
  const favoriteIds = userId => all('SELECT listing_id FROM favorites WHERE user_id=?', userId).map(r => r.listing_id);
  function toggleFavorite(userId, listingId) {
    const id = int(listingId, 'id', 1);
    if (!one('SELECT 1 FROM listings WHERE id=?', id)) throw new HttpError(404, 'E\'lon topilmadi');
    if (run('DELETE FROM favorites WHERE user_id=? AND listing_id=?', userId, id).changes) return { favorite: false };
    run('INSERT INTO favorites(user_id, listing_id, created_at) VALUES(?,?,?)', userId, id, now());
    return { favorite: true };
  }
  function publicStats() {
    return {
      listings: one(`SELECT COUNT(*) AS n FROM listings WHERE status IN ('active','rented')`).n,
      rentals: one(`SELECT COUNT(*) AS n FROM rentals WHERE status IN ('active','returned','returning','overdue')`).n,
      owners: one(`SELECT COUNT(DISTINCT owner_id) AS n FROM listings WHERE status IN ('active','rented')`).n,
    };
  }
  // Owner income per day for the last 14 days (Tashkent days), for the chart in "My listings".
  function myStats(userId) {
    const from = now() - 14 * DAY, days = {};
    for (const r of all(`SELECT amount, created_at FROM ledger WHERE user_id=? AND kind IN ('income','compensation') AND created_at>=?`, userId, from)) {
      const d = new Date(r.created_at + 5 * 3600e3).toISOString().slice(0, 10);
      days[d] = (days[d] || 0) + r.amount;
    }
    const series = [];
    for (let i = 13; i >= 0; i--) { const d = new Date(now() - i * DAY + 5 * 3600e3).toISOString().slice(0, 10); series.push({ day: d, amount: days[d] || 0 }); }
    return {
      series,
      active: one(`SELECT COUNT(*) AS n FROM rentals WHERE owner_id=? AND status IN ('active','delivering','awaiting_owner','returning')`, userId).n,
      total: one(`SELECT COALESCE(SUM(amount),0) AS s FROM ledger WHERE user_id=? AND kind IN ('income','compensation')`, userId).s,
    };
  }

  // ---- admin ----
  // Runtime settings the administrator can change from the panel; stored in the settings table.
  const SETTINGS = { commissionPct: [0, 50], starRate: [50, 5000], servicePct: [0, 100], refPct: [0, 100], minTopup: [1000, 1e7], minWithdraw: [1000, 1e7], minMinutes: [1, 1440] };
  for (const { key, value } of all('SELECT key, value FROM settings')) if (SETTINGS[key]) cfg[key] = Number(value);
  function adminSettings(b) {
    for (const [k, [lo, hi]] of Object.entries(SETTINGS)) {
      if (b[k] === undefined || b[k] === '') continue;
      const v = int(b[k], k, lo, hi);
      cfg[k] = v;
      run('INSERT INTO settings(key, value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', k, String(v));
    }
    catalog = null;
    return settings();
  }
  const settings = () => Object.fromEntries(Object.keys(SETTINGS).map(k => [k, cfg[k]]));
  const like = q => `%${String(q || '').trim().replace(/[%_]/g, '')}%`;
  function admin() {
    const t = now(), series = [];
    const rows = all(`SELECT kind, amount, created_at FROM ledger WHERE created_at>=? AND kind IN ('topup','rent','extend')`, t - 14 * DAY);
    const rev = all(`SELECT fee, closed_at FROM rentals WHERE status='returned' AND closed_at>=?`, t - 14 * DAY);
    const dk = ms => new Date(ms + 5 * 3600e3).toISOString().slice(0, 10);
    for (let i = 13; i >= 0; i--) {
      const d = dk(t - i * DAY);
      series.push({ day: d,
        topups: rows.filter(x => x.kind === 'topup' && dk(x.created_at) === d).reduce((a, x) => a + x.amount, 0),
        turnover: rows.filter(x => x.kind !== 'topup' && dk(x.created_at) === d).reduce((a, x) => a - x.amount, 0),
        revenue: rev.filter(x => dk(x.closed_at) === d).reduce((a, x) => a + x.fee, 0) });
    }
    const n = (sql, ...a) => one(sql, ...a).n;
    return {
      stats: {
        users: n('SELECT COUNT(*) AS n FROM users'),
        newUsers: n('SELECT COUNT(*) AS n FROM users WHERE created_at>=?', t - DAY),
        listings: n(`SELECT COUNT(*) AS n FROM listings WHERE status IN ('active','rented')`),
        active: n(`SELECT COUNT(*) AS n FROM rentals WHERE status IN ('active','delivering','awaiting_owner','returning')`),
        rentalsTotal: n(`SELECT COUNT(*) AS n FROM rentals WHERE status NOT IN ('cancelled')`),
        revenue: one(`SELECT COALESCE(SUM(fee),0) AS s FROM rentals WHERE status='returned'`).s,
        topups: one('SELECT COALESCE(SUM(sum),0) AS s FROM payments').s,
        balances: one('SELECT COALESCE(SUM(balance),0) AS s FROM users').s,
        pendingWithdrawals: one(`SELECT COALESCE(SUM(amount),0) AS s FROM withdrawals WHERE status='pending'`).s,
        orders: n(`SELECT COUNT(*) AS n FROM orders WHERE status='done'`),
        failedOrders: n(`SELECT COUNT(*) AS n FROM orders WHERE status='failed'`),
      },
      series,
      settings: settings(),
      withdrawals: all(`SELECT w.*, u.first_name, u.username FROM withdrawals w JOIN users u ON u.id=w.user_id WHERE w.status='pending' ORDER BY w.id`),
      problems: all(`SELECT r.*, l.title FROM rentals r JOIN listings l ON l.id=r.listing_id WHERE r.status IN ('overdue','returning','awaiting_owner','lost') ORDER BY r.id DESC LIMIT 50`),
    };
  }
  const adminUsers = q => all(`SELECT u.id, u.username, u.first_name, u.balance, u.banned, u.created_at,
      (SELECT COUNT(*) FROM rentals WHERE renter_id=u.id) AS rented, (SELECT COUNT(*) FROM listings WHERE owner_id=u.id AND status!='gone') AS listings
    FROM users u WHERE ?='%%' OR u.first_name LIKE ? OR u.username LIKE ? OR CAST(u.id AS TEXT) LIKE ? ORDER BY u.id DESC LIMIT 100`, like(q), like(q), like(q), like(q));
  const adminRentals = status => all(`SELECT r.*, l.title, l.kind, ru.username AS renter_username, ru.first_name AS renter_name, ou.username AS owner_username, ou.first_name AS owner_name
    FROM rentals r JOIN listings l ON l.id=r.listing_id JOIN users ru ON ru.id=r.renter_id JOIN users ou ON ou.id=r.owner_id
    WHERE ?='' OR r.status=? ORDER BY r.id DESC LIMIT 100`, status || '', status || '').map(r => ({ ...r, minutes: r.minutes || r.days * 1440 }));
  const adminListings = q => all(`SELECT l.id, l.kind, l.title, l.status, l.price_per_day, l.deposit, l.rent_count, l.owner_id, u.username AS owner_username, u.first_name AS owner_name
    FROM listings l JOIN users u ON u.id=l.owner_id WHERE l.status!='gone' AND (?='%%' OR l.title LIKE ? OR u.username LIKE ?) ORDER BY l.id DESC LIMIT 100`, like(q), like(q), like(q));
  const adminOrders = () => all(`SELECT o.*, u.username, u.first_name FROM orders o JOIN users u ON u.id=o.user_id ORDER BY o.id DESC LIMIT 100`);
  const adminLedger = userId => all(`SELECT g.*, u.username, u.first_name FROM ledger g JOIN users u ON u.id=g.user_id WHERE ?=0 OR g.user_id=? ORDER BY g.id DESC LIMIT 100`, Number(userId) || 0, Number(userId) || 0);
  function adminBan(adminId, id, ban) {
    const u = user(int(id, 'id', 1));
    if (!u) throw bad('Foydalanuvchi topilmadi');
    if (isAdmin(u.id)) throw bad('Administratorni bloklab bo\'lmaydi');
    run('UPDATE users SET banned=? WHERE id=?', ban ? 1 : 0, u.id);
    if (ban) run('DELETE FROM sessions WHERE user_id=?', u.id);
    return { banned: !!ban };
  }
  function adminListing(id, action) {
    const l = one('SELECT * FROM listings WHERE id=?', int(id, 'id', 1));
    if (!l) throw bad('E\'lon topilmadi');
    if (l.status === 'rented') throw bad('Ijarada turgan e\'lonni o\'zgartirib bo\'lmaydi');
    run('UPDATE listings SET status=?, updated_at=? WHERE id=?', action === 'hide' ? 'hidden' : action === 'delete' ? 'gone' : 'active', now(), l.id);
    return {};
  }
  async function adminBroadcast(text) {
    const t = String(text || '').trim().slice(0, 1000);
    if (t.length < 3) throw bad('Xabar matnini yozing');
    const ids = all('SELECT id FROM users WHERE banned=0').map(x => x.id);
    let sent = 0;
    for (const id of ids) { const ok = await tg.call('sendMessage', { chat_id: id, text: t, parse_mode: 'HTML' }).then(() => 1, () => 0); sent += ok; await new Promise(r => setTimeout(r, 40)); }
    return { sent, total: ids.length };
  }
  function adminWithdrawal(id, action) {
    const w = one('SELECT * FROM withdrawals WHERE id=?', int(id, 'id', 1));
    if (!w || w.status !== 'pending') throw bad('So\'rov topilmadi');
    tx(db, () => {
      run(`UPDATE withdrawals SET status=?, closed_at=? WHERE id=?`, action === 'paid' ? 'paid' : 'rejected', now(), w.id);
      if (action !== 'paid') move(w.user_id, w.amount, 'withdraw_back', `withdraw:${w.id}`, 'Yechish rad etildi');
    });
    notify(w.user_id, action === 'paid' ? `✅ ${sum(w.amount)} yechish so'rovingiz to'landi.` : `❌ ${sum(w.amount)} yechish so'rovi rad etildi, balans qaytarildi.`);
    return {};
  }
  function adminCredit(userId, amount, memo) {
    const n = int(amount, 'Miqdor', -1e7, 1e7);
    if (!user(Number(userId))) throw bad('Foydalanuvchi topilmadi');
    tx(db, () => move(Number(userId), n, 'admin', null, String(memo || 'Administrator')));
    return { balance: user(Number(userId)).balance };
  }
  // Admin settles a manual rental in either party's favour.
  function adminResolve(id, action) {
    const r = rental(int(id, 'id', 1));
    if (!r) throw bad('Ijara topilmadi');
    if (action === 'returned' && ['active', 'returning', 'overdue'].includes(r.status)) settle(r.id);
    else if (action === 'cancel' && r.status === 'awaiting_owner') cancelManual(r.id, 'Administrator bekor qildi');
    else if (action === 'forfeit' && r.status === 'overdue') forfeit(r.id);
    else throw bad('Bu holatda bu amal mumkin emas');
    return {};
  }

  return { upsertUser, user, me, isAdmin, saveConnection, connection, syncGifts, listings, listing, filters, myListings,
    saveListing, rent, extend, confirmManual, myRentals, rental, tick, reclaim, topupLink, checkPayload, paid, withdraw,
    fmt: sum, history, top, admin, adminUsers, adminRentals, adminListings, adminOrders, adminLedger, adminBan, adminListing, adminSettings, adminBroadcast, adminWithdrawal, adminCredit, adminResolve, notify, startLogin, approveLogin, checkLogin,
    createSession, adminLogin, userByToken, logout, favorites, favoriteIds, toggleFavorite, publicStats, myStats,
    setRef, refInfo, services, buyService, giftFile, giftCatalog };
}

module.exports = make;
module.exports.HttpError = HttpError;

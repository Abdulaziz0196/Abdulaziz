'use strict';
// Telegram bot. Hammasi bitta "karta"da: /start logoli banner + matn + tugmalar yuboradi,
// keyingi bosishlarda shu xabar tahrirlanadi (chat iflos bo'lmaydi).
const path = require('node:path');
const { Bot, InlineKeyboard, InputFile } = require('grammy');
const P = require('./pricing');

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const rub = (kop) => `${(kop / 100).toFixed(kop % 100 ? 2 : 0)} ₽`;
const uzs = (n) => `${Math.round(n).toLocaleString('ru-RU').replace(/ /g, ' ')} so'm`;
const date = (ts) => new Date(ts * 1000).toLocaleDateString('ru-RU', { timeZone: 'Asia/Tashkent' });
const BANNER = path.join(__dirname, '..', 'public', 'banner.jpg');

function createBot({ cfg, core }) {
  const bot = new Bot(cfg.botToken);
  const isAdmin = (id) => cfg.adminIds.includes(id);
  const waitingPromo = new Set();          // promokod kutilayotgan foydalanuvchilar
  const H = { parse_mode: 'HTML', link_preview_options: { is_disabled: true } };
  let bannerId = null;                      // birinchi yuborilgandan keyin Telegram file_id
  const back = (to = 'menu', label = '‹ Orqaga') => new InlineKeyboard().text(label, to);
  const adminUrl = () => { try { return new URL('/admin', cfg.webappUrl).href; } catch { return ''; } };
  const supportUrl = () => (cfg.support ? `https://t.me/${cfg.support.replace(/^@/, '')}` : '');
  const me = (ctx) => core.ensureUser(ctx.from.id, ctx.from.username);
  const days = (ts) => Math.max(0, Math.ceil((ts - core.clock()) / 86400));

  // ---- ko'rinish
  function status(u) {
    const s = core.sub(u.id);
    if (s && s.expire > core.clock()) return `🟢 <b>Obuna faol</b> · ${days(s.expire)} kun qoldi\n└ ${date(s.expire)} gacha · ${s.devices} qurilma`;
    if (s) return '🔴 <b>Obuna tugagan</b> — uzaytiring';
    return (u.trial_used || u.paid_once) ? '⚪️ Obuna yo\'q' : '🎁 Sizga <b>3 kun bepul</b> sinov tayyor!';
  }
  const balanceLine = (u) => `💳 Balans: <b>${rub(u.balance)}</b> <i>(≈ ${uzs((u.balance / 100) * core.getRate())})</i>`;
  const home = (u, from) => `<b>GegoVPN</b> — tez, xavfsiz va reklamasiz VPN ⚡️\n\n` +
    `👋 Salom, <b>${esc(from?.first_name || u.username || 'do\'st')}</b>!\n\n${status(u)}\n${balanceLine(u)}\n\n` +
    `<blockquote>💎 1 oy — <b>99 ₽</b>\n💎 2 oy — <b>83 ₽/oy</b>\n💎 3 oy — <b>75 ₽/oy</b> 🔥 eng foydali</blockquote>\n` +
    `👇 <i>Ilovani oching yoki menyudan tanlang</i>`;
  const mainMenu = (u) => {
    const kb = new InlineKeyboard();
    if (cfg.webappUrl) kb.webApp('🚀 GegoVPN ilovasini ochish', cfg.webappUrl).row();
    if (!u.trial_used && !u.paid_once) kb.text('🎁 3 kun bepul', 'trial');
    kb.text('💎 Tariflar', 'buy').row()
      .text('🔑 Kalitlarim', 'keys').text('💳 Balans', 'bal').row()
      .url('📲 Ilovani yuklab olish', cfg.siteUrl).text('📖 Qo\'llanma', 'guide').row()
      .text(`🤝 Do'stlar +${P.REFERRAL_BONUS} ₽`, 'ref').text('🎟 Promokod', 'promo').row()
      .text('🌍 Davlatlar', 'countries');
    if (supportUrl()) kb.url('💬 Yordam', supportUrl()); else kb.text('💬 Yordam', 'help');
    if (isAdmin(u.id) && adminUrl()) kb.row().webApp('🛠 Admin panel', adminUrl());
    return kb;
  };

  // Xabarni tahrirlaydi: rasmli bo'lsa caption, aks holda matn. Bo'lmasa yangisini yuboradi.
  async function reply(ctx, text, kb) {
    const msg = ctx.callbackQuery?.message;
    try {
      if (msg?.photo) return await ctx.editMessageCaption({ caption: text, ...H, reply_markup: kb });
      if (msg) return await ctx.editMessageText(text, { ...H, reply_markup: kb });
    } catch (e) { if (/not modified/.test(e.description || '')) return; }
    return ctx.reply(text, { ...H, reply_markup: kb });
  }
  async function sendHome(ctx, u) {
    const opts = { caption: home(u, ctx.from), ...H, reply_markup: mainMenu(u) };
    try {
      const m = await ctx.replyWithPhoto(bannerId || new InputFile(BANNER), opts);
      bannerId = m.photo.at(-1).file_id;
    } catch (e) { console.error('banner', e.description || e.message); await ctx.reply(opts.caption, { ...H, reply_markup: opts.reply_markup }); }
  }
  function keysText(keys, sub) {
    const lines = keys.map((k) => `📱 <b>Qurilma ${k.idx}</b>\n<code>${esc(k.sub_url)}</code>`).join('\n\n');
    return `${lines}\n\n⏳ Muddat: <b>${date(sub.expire)}</b> gacha (${days(sub.expire)} kun)\n\n` +
      `<i>Kalitni bosing — nusxalanadi. GegoVPN ilovasida «Kalitni qo'yish» ni bosing.</i>`;
  }

  // ---- asosiy
  bot.command('start', async (ctx) => {
    const m = /^ref_(\d+)$/.exec(ctx.match || '');
    const u = core.ensureUser(ctx.from.id, ctx.from.username, m ? Number(m[1]) : null);
    waitingPromo.delete(u.id);
    await sendHome(ctx, u);
  });
  bot.callbackQuery('menu', async (ctx) => { await ctx.answerCallbackQuery(); waitingPromo.delete(ctx.from.id); const u = me(ctx); await reply(ctx, home(u, ctx.from), mainMenu(u)); });
  bot.command('admin', async (ctx) => {
    if (!isAdmin(ctx.from.id)) return;
    if (!adminUrl()) return ctx.reply('Admin panel uchun .env da PUBLIC_URL kerak.');
    await ctx.reply('🛠 <b>Admin panel</b>\nStatistika · cheklar · mijozlar · promokodlar · xabar yuborish', { ...H, reply_markup: new InlineKeyboard().webApp('🛠 Ochish', adminUrl()) });
  });

  // ---- sinov
  bot.callbackQuery('trial', async (ctx) => {
    await ctx.answerCallbackQuery();
    const u = me(ctx);
    if (u.trial_used || u.paid_once) return reply(ctx, '🎁 Bepul sinov faqat yangi foydalanuvchilarga, bir marta beriladi.', new InlineKeyboard().text('💎 Tariflar', 'buy').text('‹ Orqaga', 'menu'));
    try {
      const r = await core.startTrial(u.id);
      await reply(ctx, `🎉 <b>${P.TRIAL_DAYS} kunlik bepul sinov yoqildi!</b>\n\n${keysText(r.keys, r.sub)}`,
        new InlineKeyboard().url('📲 Ilovani yuklab olish', cfg.siteUrl).row().text('📖 Qanday ulanadi?', 'guide').text('‹ Menyu', 'menu'));
    } catch (e) { console.error(e); await reply(ctx, '⚠️ Server hozir band. Birozdan keyin urinib ko\'ring.', back()); }
  });

  // ---- tariflar
  bot.callbackQuery('buy', async (ctx) => {
    await ctx.answerCallbackQuery();
    const kb = new InlineKeyboard(); const base = P.MONTHLY[1];
    for (const m of P.PLANS) {
      const save = (base - P.monthlyRate(m)) * m;
      kb.text(`${m === 3 ? '🔥' : '💎'} ${m} oy — ${P.priceRub(m, 1)} ₽${save ? `  (−${save} ₽)` : ''}`, `buy:m:${m}`).row();
    }
    kb.text('‹ Orqaga', 'menu');
    await reply(ctx, `💎 <b>Tarifni tanlang</b>\n\n<blockquote>✓ Cheksiz trafik\n✓ Barcha davlatlar bitta kalitda\n✓ Reklamasiz, loglarsiz</blockquote>\n` +
      `Narx 1 ta qurilma uchun. Qo'shimcha qurilma: <b>+${P.EXTRA_DEVICE} ₽/oy</b>.`, kb);
  });
  bot.callbackQuery(/^buy:m:(\d)$/, async (ctx) => {
    await ctx.answerCallbackQuery();
    const m = Number(ctx.match[1]); const kb = new InlineKeyboard();
    for (let d = 1; d <= P.MAX_DEVICES; d++) { kb.text(`${d} 📱 — ${P.priceRub(m, d)} ₽`, `buy:c:${m}:${d}`); if (d % 2 === 0) kb.row(); }
    kb.row().text('‹ Orqaga', 'buy');
    await reply(ctx, `📱 <b>${m} oy</b> — nechta qurilmada ishlatasiz?`, kb);
  });
  bot.callbackQuery(/^buy:c:(\d):(\d)$/, async (ctx) => {
    await ctx.answerCallbackQuery();
    const m = Number(ctx.match[1]), d = Number(ctx.match[2]); const u = me(ctx);
    const cost = P.kop(P.priceRub(m, d)); const kb = new InlineKeyboard();
    let txt = `🧾 <b>Buyurtma</b>\n\n├ Muddat: <b>${m} oy</b>\n├ Qurilma: <b>${d} ta</b>\n└ Narx: <b>${rub(cost)}</b> <i>(≈ ${uzs(P.priceRub(m, d) * core.getRate())})</i>\n\n${balanceLine(u)}`;
    if (u.balance >= cost) kb.text('✅ Balansdan to\'lash', `buy:ok:${m}:${d}`).row();
    else { txt += `\n\n❗️ Yetmaydi: <b>${rub(cost - u.balance)}</b>`; kb.text('💳 Balansni to\'ldirish', 'top').row(); }
    kb.text('‹ Orqaga', `buy:m:${m}`);
    await reply(ctx, txt, kb);
  });
  bot.callbackQuery(/^buy:ok:(\d):(\d)$/, async (ctx) => {
    await ctx.answerCallbackQuery({ text: 'Bajarilmoqda…' });
    try {
      const r = await core.purchase(ctx.from.id, Number(ctx.match[1]), Number(ctx.match[2]));
      if (!r.ok) return reply(ctx, `❗️ Balans yetmaydi: <b>${rub(r.need)}</b> kerak.`, new InlineKeyboard().text('💳 To\'ldirish', 'top').text('‹ Menyu', 'menu'));
      await reply(ctx, `✅ <b>Tayyor! To'lov qabul qilindi</b> (${rub(r.cost)})\n\n${keysText(r.keys, core.sub(ctx.from.id))}`,
        new InlineKeyboard().url('📲 Ilovani yuklab olish', cfg.siteUrl).row().text('📖 Qo\'llanma', 'guide').text('‹ Menyu', 'menu'));
      if (r.bonusTo) bot.api.sendMessage(r.bonusTo, `🎉 Do'stingiz birinchi xaridni qildi! Balansingizga <b>+${P.REFERRAL_BONUS} ₽</b> qo'shildi.`, H).catch(() => {});
    } catch (e) { console.error(e); await reply(ctx, '⚠️ Server xatosi. Pul yechilmadi — birozdan keyin qayta urinib ko\'ring.', back()); }
  });

  // ---- kalitlar, qo'llanma, referal, davlatlar, yordam
  bot.callbackQuery('keys', async (ctx) => {
    await ctx.answerCallbackQuery();
    const s = core.sub(ctx.from.id);
    if (!s) return reply(ctx, '🔑 Sizda hali kalit yo\'q.\n\nAvval <b>3 kun bepul</b> sinab ko\'ring yoki tarif tanlang.', new InlineKeyboard().text('🎁 3 kun bepul', 'trial').text('💎 Tariflar', 'buy').row().text('‹ Orqaga', 'menu'));
    const state = s.expire > core.clock() ? '🔑 <b>Kalitlaringiz</b>\n\n' : '🔴 <b>Muddat tugagan.</b> Uzaytirsangiz kalit yana ishlaydi.\n\n';
    await reply(ctx, state + keysText(core.keys(ctx.from.id), s), new InlineKeyboard().text('🔄 Uzaytirish', 'buy').text('📖 Qo\'llanma', 'guide').row().text('‹ Orqaga', 'menu'));
  });
  bot.callbackQuery('guide', async (ctx) => {
    await ctx.answerCallbackQuery();
    await reply(ctx, `📖 <b>Qanday ulanadi? — 1 daqiqa</b>\n\n` +
      `<b>1.</b> 📲 GegoVPN ilovasini yuklab oling (pastdagi tugma)\n` +
      `<b>2.</b> 🔑 «Kalitlarim» dan kalitni bosing — nusxalanadi\n` +
      `<b>3.</b> 📋 Ilovada <b>«Kalitni qo'yish»</b> ni bosing\n` +
      `<b>4.</b> ⚡️ Katta tugmani bosing — ulandingiz!\n\n` +
      `<i>iPhone: App Store'dan Hiddify yoki Streisand ilovasiga xuddi shu kalitni qo'shing.</i>`,
      new InlineKeyboard().url('📲 Ilovani yuklab olish', cfg.siteUrl).row().text('🔑 Kalitlarim', 'keys').text('‹ Orqaga', 'menu'));
  });
  bot.callbackQuery('ref', async (ctx) => {
    await ctx.answerCallbackQuery();
    const link = `https://t.me/${cfg.botUsername}?start=ref_${ctx.from.id}`;
    const share = `https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent('GegoVPN — tez va reklamasiz VPN. 3 kun bepul 🎁')}`;
    await reply(ctx, `🤝 <b>Do'stlarni taklif qiling</b>\n\nHar bir do'stingiz birinchi xaridini qilsa — sizga <b>+${P.REFERRAL_BONUS} ₽</b>.\nCheklov yo'q! 🚀\n\n🔗 Havolangiz:\n<code>${link}</code>`,
      new InlineKeyboard().url('📤 Do\'stga yuborish', share).row().text('‹ Orqaga', 'menu'));
  });
  bot.callbackQuery('countries', async (ctx) => {
    await ctx.answerCallbackQuery();
    await reply(ctx, `🌍 <b>Davlatlar</b>\n\n${cfg.countries.map((c) => `▫️ ${esc(c)}`).join('\n')}\n\n<i>Hammasi bitta kalitda — ilovada ro'yxatdan tanlaysiz.</i>`, back());
  });
  bot.callbackQuery('help', async (ctx) => {
    await ctx.answerCallbackQuery();
    await reply(ctx, `💬 <b>Yordam</b>\n\nSavol yoki muammo bo'lsa: ${esc(cfg.support || 'admin')}\n\n<i>Ko'p savollar «📖 Qo'llanma» da javoblangan.</i>`, new InlineKeyboard().text('📖 Qo\'llanma', 'guide').text('‹ Orqaga', 'menu'));
  });

  // ---- promokod
  async function redeem(ctx, code) {
    const r = core.redeemPromo(ctx.from.id, code);
    const err = { none: '❌ Bunday promokod yo\'q', used: '⚠️ Siz bu promokodni ishlatgansiz', empty: '⌛️ Promokod tugagan' };
    await ctx.reply(r.ok ? `🎉 Promokod qabul qilindi! Balansga <b>+${rub(r.kop)}</b>` : err[r.reason], { ...H, reply_markup: new InlineKeyboard().text('‹ Menyu', 'menu') });
  }
  bot.callbackQuery('promo', async (ctx) => {
    await ctx.answerCallbackQuery();
    waitingPromo.add(ctx.from.id);
    await reply(ctx, '🎟 <b>Promokod</b>\n\nPromokodni shu chatga yozib yuboring 👇', back('menu', '✖️ Bekor qilish'));
  });
  bot.command('promo', async (ctx) => {
    me(ctx);
    if (ctx.match) return redeem(ctx, ctx.match);
    waitingPromo.add(ctx.from.id); await ctx.reply('🎟 Promokodni yozib yuboring 👇');
  });

  // ---- balans va to'ldirish
  bot.callbackQuery('bal', async (ctx) => {
    await ctx.answerCallbackQuery();
    await reply(ctx, `${balanceLine(me(ctx))}\n\n📈 Kurs: 1 ₽ = <b>${core.getRate()} so'm</b>\n<i>To'lov so'mda yoki rublda, balans rublda.</i>`,
      new InlineKeyboard().text('➕ To\'ldirish', 'top').text('🎟 Promokod', 'promo').row().text('‹ Orqaga', 'menu'));
  });
  bot.callbackQuery('top', async (ctx) => {
    await ctx.answerCallbackQuery();
    await reply(ctx, '💳 <b>To\'lov usuli</b>', new InlineKeyboard()
      .text('⚡️ Humo — avtomatik', 'tm:humo').row()
      .text('🇺🇿 Uzcard / Humo — chek bilan', 'tm:uz').row()
      .text('🇷🇺 Rus karta (₽) — chek bilan', 'tm:ru').row().text('‹ Orqaga', 'bal'));
  });
  bot.callbackQuery(/^tm:(humo|uz|ru)$/, async (ctx) => {
    await ctx.answerCallbackQuery();
    const method = ctx.match[1]; const kb = new InlineKeyboard();
    const amounts = method === 'ru' ? [100, 200, 300, 500] : [20000, 30000, 50000, 100000];
    amounts.forEach((a, i) => { kb.text(method === 'ru' ? `${a} ₽` : uzs(a), `ta:${method}:${a}`); if (i % 2) kb.row(); });
    kb.row().text('‹ Orqaga', 'top');
    await reply(ctx, '💰 <b>Summani tanlang</b>', kb);
  });
  bot.callbackQuery(/^ta:(humo|uz|ru):(\d+)$/, async (ctx) => {
    await ctx.answerCallbackQuery();
    const [method, amount] = [ctx.match[1], Number(ctx.match[2])]; const u = me(ctx); const p = cfg.pay;
    if (method === 'humo') {
      const inv = core.createHumoInvoice(u.id, amount);
      return reply(ctx, `⚡️ <b>Humo orqali to'lov</b>\n\n💳 Karta: <code>${esc(p.humoCard)}</code>\n👤 ${esc(p.humoOwner)}\n\n` +
        `💰 Aynan <b>${uzs(inv.amount)}</b> o'tkazing\n<i>(so'migacha bir xil bo'lishi shart!)</i>\n\n⏱ 30 daqiqa ichida avtomatik tushadi.`, back());
    }
    const inv = core.createManualInvoice(u.id, method === 'ru' ? 'RUB' : 'UZS', amount);
    const card = method === 'ru' ? `<code>${esc(p.ruCard)}</code>\n👤 ${esc(p.ruOwner)}` : `<code>${esc(p.uzCard)}</code>`;
    await reply(ctx, `🧾 <b>To'lov #${inv.id}</b>\n\n💳 Karta: ${card}\n💰 Summa: <b>${method === 'ru' ? amount + ' ₽' : uzs(amount)}</b>\n\n` +
      `📸 To'lagach, <b>chek rasmini shu chatga yuboring</b>. Admin tasdiqlagach balansga tushadi.`, back());
  });
  bot.on('message:photo', async (ctx) => {
    const inv = core.awaitingProof(ctx.from.id);
    if (!inv) return ctx.reply('🤔 Hozir kutilayotgan to\'lov yo\'q. Avval «💳 Balans → To\'ldirish» ni tanlang.', { reply_markup: back('menu', '‹ Menyu') });
    const photo = ctx.message.photo.at(-1).file_id;
    core.attachProof(inv.id, photo);
    const kb = new InlineKeyboard().text('✅ Tasdiqlash', `adm:ok:${inv.id}`).text('❌ Rad etish', `adm:no:${inv.id}`);
    for (const a of cfg.adminIds) {
      bot.api.sendPhoto(a, photo, { caption: `🧾 Chek #${inv.id}\n👤 ${ctx.from.id} @${ctx.from.username || '-'}\n💰 ${inv.amount} ${inv.currency}`, reply_markup: kb }).catch(() => {});
    }
    await ctx.reply('📨 Chek adminga yuborildi. Odatda 5–30 daqiqada tasdiqlanadi.');
  });
  bot.on('message:text', async (ctx) => {
    if (waitingPromo.has(ctx.from.id)) { waitingPromo.delete(ctx.from.id); return redeem(ctx, ctx.message.text); }
    await sendHome(ctx, me(ctx));
  });
  bot.callbackQuery(/^adm:(ok|no):(\d+)$/, async (ctx) => {
    if (!isAdmin(ctx.from.id)) return ctx.answerCallbackQuery({ text: 'Ruxsat yo\'q', show_alert: true });
    const id = Number(ctx.match[2]); const inv = core.invoice(id);
    if (ctx.match[1] === 'ok') {
      const r = core.settle(id, 'manual');
      await ctx.answerCallbackQuery({ text: r ? 'Tasdiqlandi' : 'Allaqachon ko\'rilgan' });
      if (r) bot.api.sendMessage(inv.user_id, `✅ To'lov tasdiqlandi: <b>+${rub(r.kopeks)}</b> balansga tushdi.`, { ...H, reply_markup: new InlineKeyboard().text('💎 Tarif tanlash', 'buy') }).catch(() => {});
    } else {
      const ok = core.reject(id);
      await ctx.answerCallbackQuery({ text: ok ? 'Rad etildi' : 'Allaqachon ko\'rilgan' });
      if (ok) bot.api.sendMessage(inv.user_id, '❌ To\'lov tasdiqlanmadi. Savol bo\'lsa yordamga yozing.').catch(() => {});
    }
    await ctx.editMessageReplyMarkup({ reply_markup: undefined }).catch(() => {});
  });

  // ---- admin buyruqlari (panelga qo'shimcha)
  bot.command('stats', async (ctx) => { if (!isAdmin(ctx.from.id)) return; const s = core.stats();
    await ctx.reply(`👥 Foydalanuvchi: ${s.users}\n🟢 Faol obuna: ${s.active}\n💰 To'lagan: ${s.paid}\n💳 Balanslar: ${rub(s.balance)}\n📈 Kurs: ${core.getRate()}`); });
  bot.command('rate', async (ctx) => { if (!isAdmin(ctx.from.id)) return; const v = Number(ctx.match);
    if (!(v > 0)) return ctx.reply('Foydalanish: /rate 150'); core.setRate(v); await ctx.reply(`Kurs: 1 ₽ = ${v} so'm`); });
  bot.command('give', async (ctx) => { if (!isAdmin(ctx.from.id)) return; const [id, r] = (ctx.match || '').split(/\s+/).map(Number);
    if (!id || !r || !core.user(id)) return ctx.reply('Foydalanish: /give <user_id> <rubl>');
    core.credit(id, P.kop(r), 'admin'); await ctx.reply('Bajarildi.'); });

  bot.catch((e) => console.error('bot error', e.error || e));

  // Menyu tugmasi (chat pastidagi "GegoVPN") va buyruqlar ro'yxati
  bot.setupUi = async () => {
    await bot.api.setMyCommands([
      { command: 'start', description: '🏠 Bosh menyu' },
      { command: 'promo', description: '🎟 Promokod kiritish' },
    ]).catch(() => {});
    if (cfg.webappUrl) await bot.api.setChatMenuButton({ menu_button: { type: 'web_app', text: 'GegoVPN', web_app: { url: cfg.webappUrl } } }).catch(() => {});
    await bot.api.setMyShortDescription('Tez, xavfsiz va reklamasiz VPN. 3 kun bepul 🎁').catch(() => {});
  };
  // Obuna tugashiga 1 kun qolganda eslatadi (har 30 daqiqada tekshiradi)
  bot.startReminders = () => {
    const tick = () => {
      for (const r of core.dueReminders()) {
        bot.api.sendMessage(r.user_id, `⏰ <b>Obunangiz ertaga tugaydi</b> (${date(r.expire)}).\n\nUzilib qolmaslik uchun hoziroq uzaytiring 👇`,
          { ...H, reply_markup: new InlineKeyboard().text('🔄 Uzaytirish', 'buy') }).catch(() => {});
      }
    };
    tick(); return setInterval(tick, 30 * 60 * 1000).unref();
  };
  return bot;
}
module.exports = { createBot, rub, uzs };

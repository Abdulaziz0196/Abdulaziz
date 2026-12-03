'use strict';
const { Bot, InlineKeyboard } = require('grammy');
const P = require('./pricing');

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const rub = (kop) => `${(kop / 100).toFixed(kop % 100 ? 2 : 0)} ₽`;
const uzs = (n) => `${Math.round(n).toLocaleString('ru-RU').replace(/ /g, ' ')} so'm`;
const date = (ts) => new Date(ts * 1000).toISOString().slice(0, 10);

function createBot({ cfg, core }) {
  const bot = new Bot(cfg.botToken);
  const isAdmin = (id) => cfg.adminIds.includes(id);
  const waitingProof = new Map(); // userId -> invoiceId
  const H = { parse_mode: 'HTML', link_preview_options: { is_disabled: true } };

  const adminUrl = () => { try { return new URL('/admin', cfg.webappUrl).href; } catch { return ''; } };
  const mainMenu = (id) => {
    const kb = new InlineKeyboard();
    if (cfg.webappUrl) kb.webApp('⚡ Ilovani ochish', cfg.webappUrl).row();
    kb.text('🛒 Tarif tanlash', 'buy').text('🎁 3 kun bepul', 'trial').row()
      .text('🔑 Kalitlarim', 'keys').text('💳 Balans', 'bal').row()
      .text('🤝 Do\'st taklif', 'ref').text('🌍 Davlatlar', 'countries').row()
      .text('💬 Yordam', 'help');
    if (id && isAdmin(id) && adminUrl()) kb.row().webApp('🛠 Admin panel', adminUrl());
    return kb;
  };

  const balanceLine = (u) => `💰 Balans: <b>${rub(u.balance)}</b> (≈ ${uzs((u.balance / 100) * core.getRate())})`;
  const home = (u) => {
    const sb = core.sub(u.id); const on = sb && sb.expire > core.clock();
    const st = on ? `🟢 Obuna faol · <b>${date(sb.expire)}</b> gacha · ${sb.devices} qurilma` : sb ? '🔴 Obuna muddati tugagan' : '⚪️ Obuna yo\'q';
    return `🛡 <b>GegoVPN</b>\n<i>Tez · Xavfsiz · Reklamasiz</i>\n\n${st}\n${balanceLine(u)}\n\n` +
      `<blockquote>💎 1 oy — <b>99 ₽</b>\n💎 3 oy — <b>75 ₽/oy</b> (tejamkor)\n🎁 Yangi foydalanuvchiga 3 kun bepul</blockquote>`;
  };
  const reply = (ctx, text, kb) => (ctx.callbackQuery
    ? ctx.editMessageText(text, { ...H, reply_markup: kb }).catch(() => ctx.reply(text, { ...H, reply_markup: kb }))
    : ctx.reply(text, { ...H, reply_markup: kb }));
  const me = (ctx) => core.ensureUser(ctx.from.id, ctx.from.username);

  function keysText(keys, sub) {
    const lines = keys.map((k) => `📱 Qurilma ${k.idx}:\n<code>${esc(k.sub_url)}</code>`).join('\n\n');
    return `${lines}\n\n⏳ Amal qilish muddati: <b>${date(sub.expire)}</b>\n\n` +
      `Ulanish: kalit havolasini nusxalab, ilovaga (Hiddify / v2rayNG / Streisand) "havoladan qo'shish" orqali kiriting. ` +
      `Davlatni ilova ichidagi ro'yxatdan tanlaysiz.`;
  }

  bot.command('start', async (ctx) => {
    const m = /^ref_(\d+)$/.exec(ctx.match || '');
    const u = core.ensureUser(ctx.from.id, ctx.from.username, m ? Number(m[1]) : null);
    await ctx.reply(home(u), { ...H, reply_markup: mainMenu(ctx.from.id) });
  });
  bot.command('admin', async (ctx) => {
    if (!isAdmin(ctx.from.id)) return;
    if (!adminUrl()) return ctx.reply('Admin panel uchun .env da PUBLIC_URL yoki WEBAPP_URL kerak.');
    await ctx.reply('🛠 <b>Admin panel</b>\nStatistika, cheklar, foydalanuvchilar, xabar yuborish.', { ...H, reply_markup: new InlineKeyboard().webApp('🛠 Ochish', adminUrl()) });
  });
  bot.callbackQuery('menu', async (ctx) => { await ctx.answerCallbackQuery(); await reply(ctx, home(me(ctx)), mainMenu(ctx.from.id)); });

  // ---- sinov
  bot.callbackQuery('trial', async (ctx) => {
    await ctx.answerCallbackQuery();
    const u = me(ctx);
    if (u.trial_used || u.paid_once) return reply(ctx, '🎁 Bepul sinov faqat yangi foydalanuvchilar uchun va bir marta beriladi.', new InlineKeyboard().text('🛒 Sotib olish', 'buy').text('« Orqaga', 'menu'));
    try {
      const r = await core.startTrial(u.id);
      await reply(ctx, `🎁 <b>${P.TRIAL_DAYS} kunlik bepul sinov faol!</b>\n\n${keysText(r.keys, r.sub)}`, new InlineKeyboard().text('« Menyu', 'menu'));
    } catch (e) { console.error(e); await reply(ctx, '⚠️ Server bilan xato. Birozdan keyin urinib ko\'ring.', new InlineKeyboard().text('« Menyu', 'menu')); }
  });

  // ---- sotib olish
  bot.callbackQuery('buy', async (ctx) => {
    await ctx.answerCallbackQuery();
    const kb = new InlineKeyboard();
    for (const m of P.PLANS) kb.text(`${m} oy — ${P.priceRub(m, 1)} ₽ (${P.monthlyRate(m)} ₽/oy)`, `buy:m:${m}`).row();
    kb.text('« Orqaga', 'menu');
    await reply(ctx, `🛒 <b>Muddatni tanlang</b> (1 ta qurilma)\n\nQo'shimcha qurilma: +${P.EXTRA_DEVICE} ₽/oy har biriga.`, kb);
  });
  bot.callbackQuery(/^buy:m:(\d)$/, async (ctx) => {
    await ctx.answerCallbackQuery();
    const m = Number(ctx.match[1]); const kb = new InlineKeyboard();
    for (let d = 1; d <= P.MAX_DEVICES; d++) kb.text(`${d} qurilma — ${P.priceRub(m, d)} ₽`, `buy:c:${m}:${d}`).row();
    kb.text('« Orqaga', 'buy');
    await reply(ctx, `📱 <b>${m} oy</b>. Nechta qurilma?`, kb);
  });
  bot.callbackQuery(/^buy:c:(\d):(\d)$/, async (ctx) => {
    await ctx.answerCallbackQuery();
    const m = Number(ctx.match[1]), d = Number(ctx.match[2]); const u = me(ctx);
    const cost = P.kop(P.priceRub(m, d)); const kb = new InlineKeyboard();
    let txt = `🧾 <b>${m} oy, ${d} qurilma</b>\nNarx: <b>${rub(cost)}</b> (≈ ${uzs(P.priceRub(m, d) * core.getRate())})\n${balanceLine(u)}`;
    if (u.balance >= cost) kb.text('✅ Balansdan to\'lash', `buy:ok:${m}:${d}`).row();
    else { txt += `\n\n❗ Yetmaydi: ${rub(cost - u.balance)} kerak.`; kb.text('💳 Balansni to\'ldirish', 'top').row(); }
    kb.text('« Orqaga', `buy:m:${m}`);
    await reply(ctx, txt, kb);
  });
  bot.callbackQuery(/^buy:ok:(\d):(\d)$/, async (ctx) => {
    await ctx.answerCallbackQuery();
    try {
      const r = await core.purchase(ctx.from.id, Number(ctx.match[1]), Number(ctx.match[2]));
      if (!r.ok) return reply(ctx, `❗ Balans yetmaydi: ${rub(r.need)} kerak.`, new InlineKeyboard().text('💳 To\'ldirish', 'top').text('« Menyu', 'menu'));
      await reply(ctx, `✅ <b>To'lov qabul qilindi</b> (${rub(r.cost)})\n\n${keysText(r.keys, core.sub(ctx.from.id))}`, new InlineKeyboard().text('« Menyu', 'menu'));
      if (r.bonusTo) bot.api.sendMessage(r.bonusTo, `🎉 Do'stingiz birinchi xaridni qildi! Balansingizga +${P.REFERRAL_BONUS} ₽ qo'shildi.`).catch(() => {});
    } catch (e) { console.error(e); await reply(ctx, '⚠️ Server xatosi. Pul yechilmadi. Birozdan keyin qayta urinib ko\'ring.', new InlineKeyboard().text('« Menyu', 'menu')); }
  });

  // ---- kalitlar, referal, davlatlar, yordam
  bot.callbackQuery('keys', async (ctx) => {
    await ctx.answerCallbackQuery();
    const s = core.sub(ctx.from.id); const kb = new InlineKeyboard().text('🛒 Uzaytirish', 'buy').text('« Menyu', 'menu');
    if (!s) return reply(ctx, '🔑 Sizda hali obuna yo\'q. 3 kun bepul sinab ko\'ring yoki sotib oling.', new InlineKeyboard().text('🎁 3 kun bepul', 'trial').text('🛒 Sotib olish', 'buy'));
    const state = s.expire > core.clock() ? '' : '❌ <b>Muddat tugagan.</b>\n\n';
    await reply(ctx, state + keysText(core.keys(ctx.from.id), s), kb);
  });
  bot.callbackQuery('ref', async (ctx) => {
    await ctx.answerCallbackQuery();
    const link = `https://t.me/${cfg.botUsername}?start=ref_${ctx.from.id}`;
    await reply(ctx, `👥 <b>Referal</b>\n\nDo'stingiz sizning havolangiz orqali kirib, birinchi xaridini qilsa — sizga <b>+${P.REFERRAL_BONUS} ₽</b> balansga tushadi.\n\n<code>${link}</code>`, new InlineKeyboard().text('« Menyu', 'menu'));
  });
  bot.callbackQuery('countries', async (ctx) => {
    await ctx.answerCallbackQuery();
    await reply(ctx, `🌍 <b>Davlatlar</b>\n\n${cfg.countries.map((c) => `• ${esc(c)}`).join('\n')}\n\nBarcha davlatlar bitta kalitda — ilovada ro'yxatdan tanlaysiz.`, new InlineKeyboard().text('« Menyu', 'menu'));
  });
  bot.callbackQuery('help', async (ctx) => {
    await ctx.answerCallbackQuery();
    await reply(ctx, `🆘 <b>Yordam</b>\n\nReklama yo'q. Savol bo'lsa: ${esc(cfg.support || 'admin')}`, new InlineKeyboard().text('« Menyu', 'menu'));
  });

  // ---- balans va to'ldirish
  bot.callbackQuery('bal', async (ctx) => {
    await ctx.answerCallbackQuery();
    await reply(ctx, `${balanceLine(me(ctx))}\n\nKurs: 1 ₽ = ${core.getRate()} so'm\nTo'lov so'mda qilinadi, balans rublda ko'rinadi.`, new InlineKeyboard().text('💳 To\'ldirish', 'top').text('« Menyu', 'menu'));
  });
  bot.callbackQuery('top', async (ctx) => {
    await ctx.answerCallbackQuery();
    await reply(ctx, '💳 <b>To\'lov usulini tanlang</b>', new InlineKeyboard()
      .text('⚡ Humo (avtomatik)', 'tm:humo').row()
      .text('🇺🇿 O\'zbek karta (qo\'lda)', 'tm:uz').row()
      .text('🇷🇺 Rus karta (qo\'lda, ₽)', 'tm:ru').row().text('« Orqaga', 'bal'));
  });
  bot.callbackQuery(/^tm:(humo|uz|ru)$/, async (ctx) => {
    await ctx.answerCallbackQuery();
    const method = ctx.match[1]; const kb = new InlineKeyboard();
    const amounts = method === 'ru' ? [100, 200, 300, 500] : [20000, 30000, 50000, 100000];
    amounts.forEach((a, i) => { kb.text(method === 'ru' ? `${a} ₽` : uzs(a), `ta:${method}:${a}`); if (i % 2) kb.row(); });
    kb.row().text('« Orqaga', 'top');
    await reply(ctx, 'Summani tanlang:', kb);
  });
  bot.callbackQuery(/^ta:(humo|uz|ru):(\d+)$/, async (ctx) => {
    await ctx.answerCallbackQuery();
    const [method, amount] = [ctx.match[1], Number(ctx.match[2])]; const u = me(ctx); const p = cfg.pay;
    if (method === 'humo') {
      const inv = core.createHumoInvoice(u.id, amount);
      return reply(ctx, `⚡ <b>Humo orqali to'lov</b>\n\nKarta: <code>${esc(p.humoCard)}</code>\nEgasi: ${esc(p.humoOwner)}\n\n` +
        `Aynan <b>${uzs(inv.amount)}</b> o'tkazing (tiyinigacha bir xil bo'lishi shart!).\nMuddat: 30 daqiqa. To'lov avtomatik aniqlanadi va balansga tushadi.`,
        new InlineKeyboard().text('« Menyu', 'menu'));
    }
    const inv = core.createManualInvoice(u.id, method === 'ru' ? 'RUB' : 'UZS', amount);
    waitingProof.set(u.id, inv.id);
    const card = method === 'ru' ? `${esc(p.ruCard)}\nEgasi: ${esc(p.ruOwner)}` : esc(p.uzCard);
    await reply(ctx, `🧾 <b>Qo'lda to'lov #${inv.id}</b>\n\nKarta: <code>${card}</code>\nSumma: <b>${method === 'ru' ? amount + ' ₽' : uzs(amount)}</b>\n\n` +
      `To'lagach, <b>chek rasmini shu yerga yuboring</b>. Admin tasdiqlagach balansga tushadi.`, new InlineKeyboard().text('« Menyu', 'menu'));
  });
  bot.on('message:photo', async (ctx) => {
    const inv = core.awaitingProof(ctx.from.id);
    if (!inv) return;
    const invId = inv.id;
    core.attachProof(invId, ctx.message.photo.at(-1).file_id); waitingProof.delete(ctx.from.id);
    const kb = new InlineKeyboard().text('✅ Tasdiqlash', `adm:ok:${invId}`).text('❌ Rad etish', `adm:no:${invId}`);
    for (const a of cfg.adminIds) {
      bot.api.sendPhoto(a, ctx.message.photo.at(-1).file_id, { caption: `Chek #${invId}\nFoydalanuvchi: ${ctx.from.id} @${ctx.from.username || '-'}\nSumma: ${inv.amount} ${inv.currency}`, reply_markup: kb }).catch(() => {});
    }
    await ctx.reply('📨 Chek adminga yuborildi. Tasdiqlanishini kuting.');
  });
  bot.callbackQuery(/^adm:(ok|no):(\d+)$/, async (ctx) => {
    if (!isAdmin(ctx.from.id)) return ctx.answerCallbackQuery({ text: 'Ruxsat yo\'q', show_alert: true });
    const id = Number(ctx.match[2]); const inv = core.invoice(id);
    if (ctx.match[1] === 'ok') {
      const r = core.settle(id, 'manual');
      await ctx.answerCallbackQuery({ text: r ? 'Tasdiqlandi' : 'Allaqachon ko\'rilgan' });
      if (r) bot.api.sendMessage(inv.user_id, `✅ To'lov tasdiqlandi: +${rub(r.kopeks)} balansga tushdi.`).catch(() => {});
    } else {
      const ok = core.reject(id);
      await ctx.answerCallbackQuery({ text: ok ? 'Rad etildi' : 'Allaqachon ko\'rilgan' });
      if (ok) bot.api.sendMessage(inv.user_id, '❌ To\'lov tasdiqlanmadi. Savol bo\'lsa yordamga yozing.').catch(() => {});
    }
    await ctx.editMessageReplyMarkup({ reply_markup: undefined }).catch(() => {});
  });

  // ---- admin buyruqlari
  bot.command('stats', async (ctx) => { if (!isAdmin(ctx.from.id)) return; const s = core.stats();
    await ctx.reply(`Foydalanuvchi: ${s.users}\nFaol obuna: ${s.active}\nTo'lagan: ${s.paid}\nBalanslar yig'indisi: ${rub(s.balance)}\nKurs: ${core.getRate()}`); });
  bot.command('rate', async (ctx) => { if (!isAdmin(ctx.from.id)) return; const v = Number(ctx.match);
    if (!(v > 0)) return ctx.reply('Foydalanish: /rate 150'); core.setRate(v); await ctx.reply(`Kurs: 1 ₽ = ${v} so'm`); });
  bot.command('give', async (ctx) => { if (!isAdmin(ctx.from.id)) return; const [id, r] = (ctx.match || '').split(/\s+/).map(Number);
    if (!id || !r || !core.user(id)) return ctx.reply('Foydalanish: /give <user_id> <rubl>');
    core.credit(id, P.kop(r), 'admin'); await ctx.reply('Bajarildi.'); });

  bot.catch((e) => console.error('bot error', e.error || e));
  return bot;
}
module.exports = { createBot, rub, uzs };

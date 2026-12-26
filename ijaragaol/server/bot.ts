import { Bot, InlineKeyboard, InputFile } from 'grammy';
import { join } from 'node:path';
import { existsSync } from 'node:fs';
import { config } from './config.ts';
import type { Service } from './service.ts';
import type { Support } from './ai.ts';
import type { DrawIo, Draw, Win } from './draw.ts';
import { inLang } from './ru.ts';
import { notThere } from './members.ts';
import { execFile } from 'node:child_process';

const esc = (s: string) => s.replace(/[<>&]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' }[c]!));

export function makeBot(svc: Service, root: string, support: () => Support | null = () => null) {
  const bot = new Bot(config.botToken);
  const logo = join(root, 'web', 'public', 'logo.png');
  const appKb = (text: string) => new InlineKeyboard().webApp(text, config.baseUrl);

  bot.command('start', async ctx => {
    if (!ctx.from || ctx.chat.type !== 'private') return;
    const m = /^ref_(\d+)$/.exec(String(ctx.match || ''));
    const sm = /^src_([A-Za-z0-9_]{1,32})$/.exec(String(ctx.match || ''));
    svc.upsertUser(ctx.from, m ? Number(m[1]) : undefined, sm ? sm[1] : '');
    const gv = /^gv_(\d{1,9})(?:_(\d{1,15}))?$/.exec(String(ctx.match || '')), dr = gv && svc.hooks.drawVisit?.(Number(gv[1]), ctx.from.id, Number(gv[2] || 0));
    if (gv) {
      const lg = svc.user(ctx.from.id)?.lang || (ctx.from.language_code === 'ru' ? 'ru' : undefined), L = (t: string) => inLang(lg, t, svc.rubRate());
      if (dr) return void await ctx.reply(L(`🎁 Konkurs: ${dr.prize}\nQatnashish uchun tugmani bosing.`), { reply_markup: new InlineKeyboard().webApp(L('🎁 Qatnashish'), `${config.baseUrl.replace(/\/$/, '')}/?gv=${gv[1]}`) });
      await ctx.reply(L('Bu konkurs tugagan.'));
    }
    const own = svc.user(ctx.from.id)?.lang, rus = own === 'ru' || (!own && ctx.from.language_code === 'ru');
    const ruCap = `Здравствуйте, <b>${esc(ctx.from.first_name)}</b>!\n\n<b>IjaragaOl</b>: аренда Telegram username, NFT-гифтов и анонимных номеров +888, а также Stars, Premium и донат в игры.\n\n⚡ Быстро · 🛡 Безопасно · 💳 Оплата из России картой или TON`;
    const uzCap = `Salom, <b>${esc(ctx.from.first_name)}</b>!\n\n<b>IjaragaOl</b> — Telegram username, NFT gift va anonim +888 raqamlar ijarasi, Stars, Premium, sovg'alar va o'yinlarga donat.\n\n⚡ Tez · 🛡 Xavfsiz · 🎭 Anonim · 🤝 Ishonchli`;
    const caption = own === 'ru' ? ruCap : rus ? `${uzCap}\n\n➖➖➖\n\n${ruCap}` : uzCap; // tilni o'zi tanlamagan bo'lsa ikkalasi
    const opts = { caption, parse_mode: 'HTML' as const, reply_markup: appKb(own === 'ru' ? '🛍 Открыть рынок' : rus ? '🛍 Bozor · Рынок' : '🛍 Bozorni ochish') };
    if (existsSync(logo)) await ctx.replyWithPhoto(new InputFile(logo), opts);
    else await ctx.reply(caption, { parse_mode: 'HTML', reply_markup: opts.reply_markup });
  });

  // /admin: only for ADMIN_IDS; opens the web admin panel (password login there)
  bot.command('admin', ctx => {
    if (!ctx.from || ctx.chat.type !== 'private' || !config.adminIds.includes(ctx.from.id)) return;
    return ctx.reply('Boshqaruv paneli:', { reply_markup: new InlineKeyboard().webApp('⚙️ Admin panelni ochish', config.baseUrl.replace(/\/$/, '') + '/admin') });
  });

  // Kassir / admin: to'ldirish so'rovini bot ichida tasdiqlash yoki rad etish
  bot.callbackQuery(/^tp:(ok|no):(\d+)$/, async ctx => {
    const uid = ctx.from.id;
    if (!svc.cashiers().includes(uid)) return ctx.answerCallbackQuery({ text: 'Ruxsat yo\'q', show_alert: true });
    const [, act, id] = ctx.match as RegExpMatchArray;
    try {
      const t = svc.decideTopup(Number(id), act === 'ok');
      await ctx.answerCallbackQuery({ text: act === 'ok' ? 'Tasdiqlandi' : 'Rad etildi' });
      const done = ctx.callbackQuery.message?.photo ? (x: string) => ctx.editMessageCaption({ caption: x }) : (x: string) => ctx.editMessageText(x);
      await done(`${act === 'ok' ? '✅ Tasdiqlandi' : '❌ Rad etildi'}: #${t.id} · ${t.amount} so'm · ID ${t.user_id}`).catch(() => {});
    } catch (e: any) { await ctx.answerCallbackQuery({ text: String(e.message || e).slice(0, 150), show_alert: true }); }
  });

  bot.callbackQuery(/^od:(ok|no):(\d+)$/, async ctx => {
    if (!svc.cashiers().includes(ctx.from.id)) return ctx.answerCallbackQuery({ text: 'Ruxsat yo\'q', show_alert: true });
    const [, act, id] = ctx.match as RegExpMatchArray;
    try {
      const o = svc.decideOrder(Number(id), act === 'ok');
      await ctx.answerCallbackQuery({ text: act === 'ok' ? 'Bajarildi' : 'Qaytarildi' });
      await ctx.editMessageText(`${act === 'ok' ? '✅ Bajarildi' : '↩️ Qaytarildi'}: #${o.id} · ${o.title} · ${o.target}`).catch(() => {});
    } catch (e: any) { await ctx.answerCallbackQuery({ text: String(e.message || e).slice(0, 150), show_alert: true }); }
  });

  bot.callbackQuery(/^nl:(ok|no):(\d+)$/, async ctx => {
    if (!config.adminIds.includes(ctx.from.id)) return ctx.answerCallbackQuery({ text: 'Ruxsat yo\'q', show_alert: true });
    const [, act, id] = ctx.match as RegExpMatchArray;
    try {
      const l = svc.reviewListing(Number(id), act === 'ok');
      await ctx.answerCallbackQuery({ text: act === 'ok' ? 'Tasdiqlandi' : 'Rad etildi' });
      await ctx.editMessageText(`${act === 'ok' ? '✅ Bozorga chiqdi' : '❌ Rad etildi'}: «${l.title}» · ID ${l.owner_id}`).catch(() => {});
    } catch (e: any) { await ctx.answerCallbackQuery({ text: String(e.message || e).slice(0, 150), show_alert: true }); }
  });

  bot.callbackQuery(/^dr:(ok|re):(\d+)(?::(\d+))?$/, async ctx => {
    if (!config.adminIds.includes(ctx.from.id)) return ctx.answerCallbackQuery({ text: 'Ruxsat yo\'q', show_alert: true });
    const [, a, id, uid] = ctx.match as RegExpMatchArray;
    try {
      await svc.hooks.drawAct!(Number(id), a === 'ok' ? 'approve' : 'redraw', Number(uid || 0));
      await ctx.answerCallbackQuery({ text: a === 'ok' ? "Kanalda e'lon qilindi" : 'Boshqa odam tanlandi' }); await ctx.editMessageReplyMarkup().catch(() => {});
      if (a === 're') svc.hooks.drawReview?.(Number(id));
    } catch (e: any) { await ctx.answerCallbackQuery({ text: String(e.message || e).slice(0, 150), show_alert: true }).catch(() => {}); }
  });
  bot.callbackQuery(/^rk:(ok|no):(\d+)$/, async ctx => {
    if (!config.adminIds.includes(ctx.from.id)) return ctx.answerCallbackQuery({ text: 'Ruxsat yo\'q', show_alert: true });
    const [, act, id] = ctx.match as RegExpMatchArray;
    try {
      svc.hooks.adDecide!(Number(id), act === 'ok');
      await ctx.answerCallbackQuery({ text: act === 'ok' ? 'Ruxsat berildi' : 'Rad etildi, pul qaytdi' });
      await ctx.editMessageReplyMarkup().catch(() => {}); await ctx.reply(act === 'ok' ? `✅ Reklama #${id} navbatga qo'yildi` : `❌ Reklama #${id} rad etildi, pul qaytdi`).catch(() => {});
    } catch (e: any) { await ctx.answerCallbackQuery({ text: String(e.message || e).slice(0, 150), show_alert: true }); }
  });

  // Botning Stars balansini to'ldirish: admin o'ziga kelgan XTR invoys'ni to'laydi (oddiy Telegram sovg'alari shu balansdan yuboriladi)
  bot.on('pre_checkout_query', async ctx => {
    const ok = String(ctx.preCheckoutQuery.invoice_payload).startsWith('botfund:') && svc.cashiers().includes(ctx.from.id);
    await ctx.answerPreCheckoutQuery(ok, ok ? undefined : "Bu to'lov qabul qilinmaydi").catch(() => {});
  });
  bot.on('message:successful_payment', async ctx => {
    const p = ctx.message.successful_payment;
    if (!String(p.invoice_payload).startsWith('botfund:')) return;
    await ctx.reply(`✅ Botga ${p.total_amount} ⭐ tushdi. Endi oddiy Telegram sovg'alari ishlaydi.`).catch(() => {});
  });

  bot.command('help', ctx => ctx.reply('Ilovani ochish uchun /start bosing.', { reply_markup: appKb('Ochish') }));

  bot.callbackQuery(/^ac:(\d+)$/, async ctx => {
    if (!config.adminIds.includes(ctx.from.id)) return ctx.answerCallbackQuery({ text: "Ruxsat yo'q", show_alert: true });
    support()?.stopCall(Number(ctx.match[1]));
    await ctx.answerCallbackQuery({ text: "To'xtatildi. Mijozga admin panel → Chat'da javob yozing" });
    await ctx.editMessageReplyMarkup().catch(() => {});
  });

  // Bot chatiga yozilgan savol: AI javob beradi (ovoz kelsa tushunadi, ovoz bilan javob qiladi). Hammasi ilovadagi chatda ham ko'rinadi.
  const rate = new Map<number, number[]>();
  const ask = async (from: { id: number; first_name: string; last_name?: string; username?: string }, body: string, voice: boolean) => {
    const s = support(); if (!s) return;
    s.channel(from.id, false); s.add(from.id, body, { kind: 'text' });
    if (await s.answer(from.id, 'bot', voice)) return;
    for (const a of config.adminIds) bot.api.sendMessage(a, `💬 ${from.first_name}${from.username ? ' @' + from.username : ''}: ${body.slice(0, 300)}\nAdmin panel → Chat`).catch(() => {});
  };
  bot.chatType('private').on(['message:text', 'message:voice'], async ctx => {
    const s = support(), text = ctx.message.text ?? '', v = ctx.message.voice;
    if (!s?.enabled() || text.startsWith('/')) return;
    if (svc.upsertUser(ctx.from).banned) return;
    const now = Date.now(), hits = (rate.get(ctx.from.id) ?? []).filter(t => now - t < 60_000);
    if (hits.length >= 12) return;
    rate.set(ctx.from.id, [...hits, now]); if (rate.size > 5000) rate.clear();
    if (v && v.duration > 120) return void await ctx.reply('Ovozli xabar 2 daqiqadan oshmasin.').catch(() => {});
    // Kutmasdan qaytamiz: bitta uzoq javob boshqa mijozlarni to'xtatib qo'ymasin
    void (async () => {
      ctx.replyWithChatAction(v ? 'record_voice' : 'typing').catch(() => {});
      let body = text;
      if (v) try {
        const f = await ctx.getFile(), r = await fetch(`https://api.telegram.org/file/bot${config.botToken}/${f.file_path}`);
        if (!r.ok) throw new Error('fayl ' + r.status);
        body = await s.vl.transcribe(Buffer.from(await r.arrayBuffer()), 'ovoz.ogg', 'audio/ogg');
      } catch (e) { console.error('ovoz', (e as Error).message); }
      if (!body.trim()) return void await ctx.reply("Ovozni tushunolmadim. Iltimos, yozib yuboring.");
      await ask(ctx.from, body, !!v);
    })().catch(e => console.error('ai chat', (e as Error).message));
  });

  bot.catch(e => console.error('bot error', e.message));
  return bot;
}

/** Sends messages to users; failures (blocked bot etc.) are ignored. */
export function makeNotifier(bot: Bot | null) {
  return (userId: number, text: string) => { bot?.api.sendMessage(userId, text).catch(() => {}); };
}

/** Sends a stored chat file to a Telegram user as a real photo / voice / video message (documents as fallback). */
export function makeMediaSender(bot: Bot | null) {
  return async (userId: number, kind: string, file: string, caption: string) => {
    if (!bot) return;
    const o = { caption: caption.slice(0, 1000) }, ext = file.split('.').pop() || '';
    try {
      if (kind === 'image') await bot.api.sendPhoto(userId, new InputFile(file), o);
      else if (kind === 'voice' && ['ogg', 'm4a', 'mp3'].includes(ext)) await bot.api.sendVoice(userId, new InputFile(file), o);
      else if (kind === 'video' && ['mp4', 'mov'].includes(ext)) await bot.api.sendVideo(userId, new InputFile(file), o);
      else await bot.api.sendDocument(userId, new InputFile(file), o);
    } catch { await bot.api.sendDocument(userId, new InputFile(file), o).catch(() => {}); }
  };
}

/** Mijoz adminni chaqirdi: tugmali xabar, oldingisi o'chiriladi (chat to'lib ketmasin, lekin har safar ovoz chiqsin). */
export function makeRing(bot: Bot | null) {
  const prev = new Map<string, number>();
  return (uid: number, text: string) => {
    if (!bot) return;
    for (const a of config.adminIds) bot.api.sendMessage(a, text, { reply_markup: new InlineKeyboard().text("✅ Ko'rdim, to'xtat", `ac:${uid}`) }).then(m => {
      const k = `${a}_${uid}`, old = prev.get(k); prev.set(k, m.message_id); if (old) bot.api.deleteMessage(a, old).catch(() => {});
    }).catch(() => {});
  };
}
/** WAV → Telegram ovozli xabari (ffmpeg bo'lmasa false: matn ketadi) */
export function makeVoiceSender(bot: Bot | null) {
  return async (uid: number, wav: Buffer, caption: string): Promise<boolean> => {
    if (!bot) return false;
    const ogg = await new Promise<Buffer | null>(res => { const p = execFile('ffmpeg', ['-loglevel', 'error', '-i', 'pipe:0', '-c:a', 'libopus', '-b:a', '32k', '-f', 'ogg', 'pipe:1'], { encoding: 'buffer', maxBuffer: 20 << 20, timeout: 30_000 }, (e, out) => res(e ? null : out as unknown as Buffer)); p.stdin?.on('error', () => {}); p.stdin?.end(wav); });
    if (!ogg?.length) return false;
    try { await bot.api.sendVoice(uid, new InputFile(ogg, 'javob.ogg'), { caption: caption.slice(0, 1000) }); return true; } catch { return false; }
  };
}

/** Yangi to'ldirish so'rovi: kassirlarga tugmali xabar. */
export function makeTopupAlert(bot: Bot | null, svc: Service) {
  return (t: { id: number; user_id: number; amount: number }) => {
    if (!bot) return;
    const kb = new InlineKeyboard().text('✅ Tasdiqlash', `tp:ok:${t.id}`).text('❌ Rad etish', `tp:no:${t.id}`);
    for (const id of svc.cashiers()) bot.api.sendMessage(id, `💳 To'ldirish so'rovi #${t.id}\nSumma: ${t.amount} so'm\nFoydalanuvchi ID: ${t.user_id}\n\nPul kartaga tushganini tekshirib, tasdiqlang.`, { reply_markup: kb }).catch(() => {});
  };
}

/** Yangi xizmat buyurtmasi (Stars / Premium): adminlarga tugmali xabar. */
/** Chet eldan o'tkazma cheki: rasm bilan, kassir kartani tekshirib tasdiqlaydi */
export function makeClaimAlert(bot: Bot | null, svc: Service) {
  return (t: { id: number; user_id: number; amount: number; rub?: number }, file: string) => {
    if (!bot) return;
    const u = svc.user(t.user_id), old = svc.all<any>("SELECT id,amount,provider FROM topups WHERE user_id=? AND id<>? AND status='approved' AND created_at>? ORDER BY id DESC LIMIT 5", t.user_id, t.id, Math.floor(Date.now() / 1000) - 86400);
    const caption = `🇷🇺 Chet eldan o'tkazma, chek #${t.id}\nSumma: ${t.rub ? `${t.rub} ₽ yuborgan, taxminan ${t.amount} so'm tushadi` : `${t.amount} so'm`}\nKim: ${u?.first_name ?? ''}${u?.username ? ' @' + u.username : ''} (ID ${t.user_id})\n\n⚠️ Chekka ishonmang: avval pul kartangizga tushganini ko'ring. Boshqa summa tushgan bo'lsa, bu tugmani bosmang: admin panel → To'ldirishlar → Tasdiqlash, u yerda tushgan summani yozasiz.${old.length ? `\n\nBugun tushganlari (ikki marta qo'shib yubormang): ${old.map(o => `#${o.id} ${o.amount} so'm`).join(', ')}` : ''}`;
    const kb = new InlineKeyboard().text('✅ Pul tushgan', `tp:ok:${t.id}`).text('❌ Rad etish', `tp:no:${t.id}`);
    for (const id of svc.cashiers()) bot.api.sendPhoto(id, new InputFile(file), { caption: caption.slice(0, 1000), reply_markup: kb }).catch(() => bot.api.sendMessage(id, caption + '\n(Chek rasmi: admin panel → To\'ldirishlar)', { reply_markup: kb }).catch(() => {}));
  };
}

/** Mijoz qo'ygan NFT'ni admin tasdiqlaydi */
export function makeListingAlert(bot: Bot | null, admins: number[]) {
  return (l: { id: number; title: string; kind: string; owner_id: number; nft: string }) => {
    if (!bot) return;
    const kb = new InlineKeyboard().text('✅ Shu odamniki', `nl:ok:${l.id}`).text('❌ Rad etish', `nl:no:${l.id}`).row().url('🔎 NFT tarixi', `https://tonviewer.com/${l.nft}`);
    for (const id of admins) bot.api.sendMessage(id, `📥 Yangi e'lon #${l.id}: «${l.title}» (${l.kind})\nQo'ygan odam ID: ${l.owner_id}\n\nNFT bot hamyonida turibdi. Uni aynan shu odam yuborganmi? «NFT tarixi» da kimdan kelganini ko'ring.\n⚠️ NFT o'zingizniki bo'lsa, «Rad etish» ni bosing: tasdiqlasangiz, u odam NFT'ni o'z hamyoniga olib keta oladi.`, { reply_markup: kb }).catch(() => {});
  };
}
/** Konkurs uchun Telegram amallari. Rasm: ega yuklagani yoki standart afisha */
export function makeDrawIo(bot: Bot | null, uploads: string, poster: string, isMember?: (uid: number, chat: string) => Promise<boolean>): DrawIo {
  if (!bot) return { post: async () => 1, count: async () => {}, alive: async () => true, member: async () => true };
  const kb = (b?: { text: string; url: string }) => (b ? new InlineKeyboard().url(b.text, b.url) : undefined);
  return {
    async post(chat, html, o) {
      const x = { parse_mode: 'HTML' as const, reply_markup: kb(o.btn), ...(o.reply ? { reply_parameters: { message_id: o.reply, allow_sending_without_reply: true } } : {}) };
      const file = o.image ? join(uploads, o.image.slice('/uploads/'.length)) : poster;
      return (o.btn && existsSync(file) ? await bot.api.sendPhoto(chat, new InputFile(file), { ...x, caption: html }) : await bot.api.sendMessage(chat, html, { ...x, link_preview_options: { is_disabled: true } })).message_id;
    },
    async count(chat, msg, b) { await bot.api.editMessageReplyMarkup(chat, msg, { reply_markup: kb(b) }); },
    async alive(uid) { try { await bot.api.sendChatAction(uid, 'typing'); return true; } catch (e: any) { if (e?.error_code === 403 || (e?.error_code === 400 && /chat not found|deactivated|PEER_ID_INVALID/i.test(e.description))) return false; throw e; } },
    async member(uid, chat) { try { return await isMember!(uid, chat); } catch (e) { if (notThere(e)) return false; throw e; } },
  };
}
/** Konkurs tugadi: ega ro'yxatni ko'radi, xohlaganini almashtiradi, keyin e'lon qiladi */
export function makeDrawAlert(bot: Bot | null) {
  return (x: Draw, w: Win[]) => {
    if (!bot) return; const kb = new InlineKeyboard(); if (w.length) kb.text("✅ Kanalda e'lon qilish", `dr:ok:${x.id}`).row();
    w.slice(0, 20).forEach((k, i) => kb.text(`🔄 ${i + 1}-g'olibni almashtirish`, `dr:re:${x.id}:${k.user_id}`).row());
    const t = `🎁 Konkurs tugadi: ${x.prize}\n\n${w.length ? w.map((k, i) => `${i + 1}. ${k.first_name.slice(0, 40)}${k.username ? ' @' + k.username : ''} (ID ${k.user_id}), ${k.tickets} ta imkoniyat`).join('\n') : "Hech kim qatnashmadi yoki hammasi kanaldan chiqib ketgan."}\n\nE'lon qilmaguningizcha hech kim bilmaydi. Shubhali akkaunt bo'lsa almashtiring, necha marta bo'lsa ham mumkin.`;
    for (const id of config.adminIds) bot.api.sendMessage(id, t.slice(0, 4000), { reply_markup: kb }).catch(() => {});
  };
}
/** Mijoz reklama berdi: ega to'liq ko'rib, ruxsat beradi yoki rad etadi */
export function makeAdAlert(bot: Bot | null, uploads: string) {
  return (a: { id: number; kind: string; text: string; sub: string; image: string; link: string; days: number; n: number; price: number }, who: string) => {
    if (!bot) return;
    const kb = new InlineKeyboard().text('✅ Ruxsat', `rk:ok:${a.id}`).text('❌ Rad etish', `rk:no:${a.id}`);
    const t = `📢 Yangi reklama #${a.id}: ${a.kind === 'bot' ? `botda ${a.n} odamga xabar` : `banner, ${a.days} kun`}, ${a.price} so'm\nKimdan: ${who}\nHavola: ${a.link}\n\n${a.text}${a.sub ? '\n' + a.sub : ''}\n\n⚠️ Havolani ochib ko'ring. Kazino, stavka, 18+, soxta akkaunt yoki aldov bo'lsa rad eting, pul o'zi qaytadi.`;
    for (const id of config.adminIds) { if (a.image) bot.api.sendPhoto(id, new InputFile(join(uploads, a.image.slice('/uploads/'.length)))).catch(() => {}).then(() => bot.api.sendMessage(id, t, { reply_markup: kb, link_preview_options: { is_disabled: true } })).catch(() => {}); else bot.api.sendMessage(id, t, { reply_markup: kb, link_preview_options: { is_disabled: true } }).catch(() => {}); }
  };
}
/** Reklama xabari: 429 bo'lsa Telegram aytgan vaqt kutiladi, odam botni bloklagan bo'lsa false */
export function makeAdSender(bot: Bot | null, uploads: string) {
  if (!bot) return null; const ids = new Map<string, string>(); // rasm bir marta yuklanadi
  return async (uid: number, a: { text: string; image: string; url: string; btn: string }): Promise<boolean> => {
    const reply_markup = new InlineKeyboard().url(a.btn, a.url);
    for (let i = 0; i < 4; i++) try {
      if (a.image) { const m = await bot.api.sendPhoto(uid, ids.get(a.image) ?? new InputFile(join(uploads, a.image.slice('/uploads/'.length))), { caption: a.text, reply_markup }); const f = m.photo.at(-1)?.file_id; if (f) ids.set(a.image, f); }
      else await bot.api.sendMessage(uid, a.text, { reply_markup, link_preview_options: { is_disabled: true } });
      return true;
    } catch (e: any) { const w = Number(e?.parameters?.retry_after); if (!(w > 0) || w > 300) return false; await new Promise(r => setTimeout(r, (w + 1) * 1000)); }
    return false;
  };
}
export function makeOrderAlert(bot: Bot | null, svc: Service) {
  return (o: { id: number; user_id: number; title: string; price: number; target: string }) => {
    if (!bot) return;
    const kb = new InlineKeyboard().text('✅ Berdim', `od:ok:${o.id}`).text('↩️ Qaytarish', `od:no:${o.id}`);
    const gid = /^ID: (\S+)/.exec(o.target)?.[1]; if (gid) kb.row().copyText('📋 ID nusxalash', gid); // donat: ID'ni bir bosishda nusxalash
    for (const id of svc.cashiers()) bot.api.sendMessage(id, `🛒 Yangi buyurtma #${o.id}\n${o.title} — ${o.price} so'm\nKimga: ${o.target}\nFoydalanuvchi ID: ${o.user_id}\n\nXizmatni bering va «Berdim» ni bosing. Bera olmasangiz — «Qaytarish» pulni qaytaradi.`, { reply_markup: kb }).catch(() => {});
  };
}

import { Bot, InlineKeyboard, InputFile } from 'grammy';
import { join } from 'node:path';
import { existsSync } from 'node:fs';
import { config } from './config.ts';
import type { Service } from './service.ts';

const esc = (s: string) => s.replace(/[<>&]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' }[c]!));

export function makeBot(svc: Service, root: string) {
  const bot = new Bot(config.botToken);
  const logo = join(root, 'web', 'public', 'logo.png');
  const appKb = (text: string) => new InlineKeyboard().webApp(text, config.baseUrl);

  bot.command('start', async ctx => {
    if (!ctx.from || ctx.chat.type !== 'private') return;
    const m = /^ref_(\d+)$/.exec(String(ctx.match || ''));
    svc.upsertUser(ctx.from, m ? Number(m[1]) : undefined);
    const caption = `Salom, <b>${esc(ctx.from.first_name)}</b>!\n\n<b>IjaragaOl</b> — Telegram username, NFT gift va anonim +888 raqamlarni ijaraga oling yoki ijaraga bering.\n\n⚡ Tez · 🛡 Xavfsiz · 🎭 Anonim · 🤝 Ishonchli`;
    const opts = { caption, parse_mode: 'HTML' as const, reply_markup: appKb('🛍 Bozorni ochish') };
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
      await ctx.editMessageText(`${act === 'ok' ? '✅ Tasdiqlandi' : '❌ Rad etildi'}: #${t.id} · ${t.amount} so'm · ID ${t.user_id}`).catch(() => {});
    } catch (e: any) { await ctx.answerCallbackQuery({ text: String(e.message || e).slice(0, 150), show_alert: true }); }
  });

  bot.command('help', ctx => ctx.reply('Ilovani ochish uchun /start bosing.', { reply_markup: appKb('Ochish') }));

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

/** Yangi to'ldirish so'rovi: kassirlarga tugmali xabar. */
export function makeTopupAlert(bot: Bot | null, svc: Service) {
  return (t: { id: number; user_id: number; amount: number }) => {
    if (!bot) return;
    const kb = new InlineKeyboard().text('✅ Tasdiqlash', `tp:ok:${t.id}`).text('❌ Rad etish', `tp:no:${t.id}`);
    for (const id of svc.cashiers()) bot.api.sendMessage(id, `💳 To'ldirish so'rovi #${t.id}\nSumma: ${t.amount} so'm\nFoydalanuvchi ID: ${t.user_id}\n\nPul kartaga tushganini tekshirib, tasdiqlang.`, { reply_markup: kb }).catch(() => {});
  };
}

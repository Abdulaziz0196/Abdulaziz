'use strict';
// Handles Telegram updates: /start, payments, business connections and inline buttons.
const cfg = require('./config');

function makeBot(svc, tg) {
  const appButton = text => ({ inline_keyboard: [[{ text, web_app: { url: cfg.baseUrl || 'https://example.com' } }]] });

  async function handle(u) {
    if (u.business_connection) return svc.saveConnection(u.business_connection);
    if (u.pre_checkout_query) {
      const p = u.pre_checkout_query;
      const ok = p.currency === 'XTR' && svc.checkPayload(p.invoice_payload, p.from.id, p.total_amount);
      if (ok) svc.upsertUser(p.from);
      return tg.call('answerPreCheckoutQuery', { pre_checkout_query_id: p.id, ok, ...(ok ? {} : { error_message: 'To\'lov eskirgan, qaytadan urinib ko\'ring' }) });
    }
    if (u.callback_query) {
      const c = u.callback_query, m = /^(dlv|ret):(\d+)$/.exec(c.data || '');
      let text = 'Noma\'lum tugma';
      if (m) {
        try { await svc.confirmManual(c.from.id, Number(m[2]), m[1] === 'dlv' ? 'delivered' : 'returned'); text = m[1] === 'dlv' ? 'Ijara boshlandi ✅' : 'Ijara yopildi ✅'; }
        catch (e) { text = e.message; }
        if (c.message && /✅/.test(text)) tg.call('editMessageText', { chat_id: c.message.chat.id, message_id: c.message.message_id, text: `${c.message.text}\n\n${text}` }).catch(() => {});
      }
      return tg.call('answerCallbackQuery', { callback_query_id: c.id, text: text.slice(0, 190), show_alert: !/✅/.test(text) });
    }
    const msg = u.message;
    if (!msg || !msg.from || msg.chat.type !== 'private') return;
    svc.upsertUser(msg.from);
    if (msg.successful_payment) {
      const ok = svc.paid(msg.from.id, msg.successful_payment);
      return svc.notify(msg.chat.id, ok ? `✅ Balansingizga ${svc.fmt(msg.successful_payment.total_amount * cfg.starRate)} qo'shildi.` : 'To\'lov allaqachon hisoblangan.');
    }
    const login = /^\/start login_([0-9a-f]{32})$/.exec(msg.text || '');
    if (login) {
      const ok = svc.approveLogin(login[1], msg.from);
      return svc.notify(msg.chat.id, ok ? '✅ Saytga kirdingiz. Brauzerga qayting — sahifa o\'zi yangilanadi.' : '❌ Kirish havolasi eskirgan. Saytda "Telegram orqali kirish" ni qayta bosing.');
    }
    const ref = /^\/start ref_(\d+)$/.exec(msg.text || '');
    if (ref && svc.setRef(msg.from.id, Number(ref[1]))) svc.notify(Number(ref[1]), `🎉 Do'stingiz <b>${(msg.from.first_name || '').replace(/[<>&]/g, '')}</b> sizning havolangiz orqali qo'shildi. Uning har bir ijarasidan bonus olasiz.`);
    const item = /^\/start item_(\d+)$/.exec(msg.text || '');
    if (item) {
      const l = svc.listing(Number(item[1]));
      if (l) return tg.call('sendMessage', { chat_id: msg.chat.id, parse_mode: 'HTML', text: `🎁 <b>${l.title.replace(/[<>&]/g, '')}</b>\n${svc.fmt(l.price_per_day)} / kun`,
        reply_markup: { inline_keyboard: [[{ text: 'Ochish', web_app: { url: `${cfg.baseUrl}/?item=${l.id}` } }]] } });
    }
    if (/^\/(start|app)\b/.test(msg.text || '')) {
      return tg.call('sendMessage', {
        chat_id: msg.chat.id, parse_mode: 'HTML', reply_markup: appButton('🎁 Bozorni ochish'),
        text: `Salom, <b>${(msg.from.first_name || '').replace(/[<>&]/g, '')}</b>!\n\n🎁 <b>Ijaraga User NFT</b> — NFT giftlar va usernamelarni ijaraga olish va berish.\n\n• Giftlar <b>avtomatik</b> beriladi va muddat tugaganda <b>avtomatik</b> qaytariladi.\n• To'lov so'mda; balansni Telegram Stars ⭐ orqali to'ldirasiz.
• Ijara 10 daqiqadan boshlanadi.\n• Sayt: ${cfg.baseUrl || ''} — Telegram ochilmasa ham ishlaydi.\n\nGift ijarasi uchun botni Business hisobingizga ulang: Sozlamalar → Telegram Business → Chat-botlar → @${cfg.botUsername || 'bot'} → "Sovg'alar va yulduzlar" ruxsatlarini yoqing.`,
      });
    }
    if (msg.text === '/help') return tg.call('sendMessage', { chat_id: msg.chat.id, text: 'Ilovani oching: /start', reply_markup: appButton('Ochish') });
  }

  const ALLOWED = ['message', 'callback_query', 'pre_checkout_query', 'business_connection'];

  async function setup() {
    const me = await tg.call('getMe');
    cfg.botUsername = me.username;
    await tg.call('setMyCommands', { commands: [{ command: 'start', description: 'Bozorni ochish' }, { command: 'help', description: 'Yordam' }] }).catch(() => {});
    if (cfg.baseUrl) await tg.call('setChatMenuButton', { menu_button: { type: 'web_app', text: 'Bozor', web_app: { url: cfg.baseUrl } } }).catch(e => console.error('menu', e.message));
    if (cfg.webhookSecret && cfg.baseUrl) {
      await tg.call('setWebhook', { url: `${cfg.baseUrl}/tg/${cfg.webhookSecret}`, secret_token: cfg.webhookSecret, allowed_updates: ALLOWED });
      console.log('webhook set');
    } else {
      await tg.call('deleteWebhook', {});
      poll();
    }
  }

  async function poll() {
    let offset = 0;
    for (;;) {
      try {
        const ups = await tg.call('getUpdates', { offset, timeout: 30, allowed_updates: ALLOWED }, 40000);
        for (const u of ups) { offset = u.update_id + 1; await handle(u).catch(e => console.error('update', e)); }
      } catch (e) { console.error('poll', e.message); await new Promise(r => setTimeout(r, (e.retryAfter || 3) * 1000)); }
    }
  }

  return { handle, setup };
}

module.exports = makeBot;

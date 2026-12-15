'use strict';
// Telegram Bot API client, and an in-memory fake with the same interface for demo mode and tests.

class TgError extends Error {
  constructor(description, code, retryAfter) { super(description); this.code = code; this.retryAfter = retryAfter; }
}

function realTg(token, fetchImpl = fetch) {
  const base = `https://api.telegram.org/bot${token}`;
  async function call(method, params = {}, timeoutMs = 30000) {
    const r = await fetchImpl(`${base}/${method}`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify(params), signal: AbortSignal.timeout(timeoutMs),
    });
    const j = await r.json();
    if (!j.ok) throw new TgError(j.description || 'Telegram error', j.error_code, j.parameters && j.parameters.retry_after);
    return j.result;
  }
  // Downloads a file by file_id without ever showing the token to the browser.
  async function download(fileId) {
    const f = await call('getFile', { file_id: fileId });
    const r = await fetchImpl(`https://api.telegram.org/file/bot${token}/${f.file_path}`, { signal: AbortSignal.timeout(30000) });
    if (!r.ok) throw new TgError('file download failed', r.status);
    return { path: f.file_path, data: Buffer.from(await r.arrayBuffer()) };
  }
  return { call, download, fake: false };
}

// ---- Fake Telegram -------------------------------------------------------------------------
// Keeps business accounts with unique gifts and star balances, and moves gifts like Telegram does:
// every transfer gives the gift a new owned_gift_id in the new owner's account.
function fakeTg() {
  const accounts = new Map();      // userId -> { gifts: [OwnedGiftUnique], stars }
  const connections = new Map();   // connId -> { user_id, rights, enabled }
  const sent = [];                 // every message the bot sent, for tests
  let seq = 1000;
  const acc = id => { if (!accounts.has(id)) accounts.set(id, { gifts: [], stars: 0 }); return accounts.get(id); };
  const conn = id => {
    const c = connections.get(id);
    if (!c || !c.enabled) throw new TgError('Bad Request: BUSINESS_CONNECTION_INVALID', 400);
    return c;
  };

  function addGift(userId, g) {
    const owned = {
      type: 'unique', owned_gift_id: `og${++seq}`, can_be_transferred: g.can_be_transferred !== false,
      transfer_star_count: g.cost || 0, send_date: Math.floor(Date.now() / 1000),
      gift: {
        base_name: g.base, name: g.name, number: g.number,
        model: { name: g.model, rarity_per_mille: 10, sticker: { file_id: `demo:${g.name}`, thumbnail: { file_id: `demo:${g.name}` } } },
        symbol: { name: g.symbol || 'Star', rarity_per_mille: 10 },
        backdrop: { name: g.backdrop, rarity_per_mille: 10, colors: { center_color: g.center, edge_color: g.edge, symbol_color: 0, text_color: 0xffffff } },
      },
    };
    acc(userId).gifts.push(owned);
    return owned;
  }

  const handlers = {
    getMe: () => ({ id: 1, is_bot: true, username: 'GiftArendaDemoBot', first_name: 'Gift Arenda' }),
    sendMessage: p => { const m = { message_id: ++seq, chat: { id: p.chat_id }, text: p.text, reply_markup: p.reply_markup }; sent.push(m); return m; },
    editMessageText: p => (sent.push({ edit: true, ...p }), true),
    answerCallbackQuery: () => true,
    answerPreCheckoutQuery: p => (sent.push({ precheckout: p }), true),
    setMyCommands: () => true, setChatMenuButton: () => true, setWebhook: () => true, deleteWebhook: () => true,
    getUpdates: () => [],
    getAvailableGifts: () => ({ gifts: [['5170145012310081615', 15, '💝'], ['5170233102089322756', 15, '🧸'], ['5170250947678437525', 25, '🎁'], ['5168103777563050263', 25, '🌹'],
      ['5170144170496491616', 50, '🎂'], ['5170314324215857265', 50, '💐'], ['5170564780938756245', 50, '🚀'], ['5168043875654172773', 100, '🏆'], ['5170690322832818290', 100, '💍'], ['5170521118301225164', 100, '💎']]
      .map(([id, star_count, emoji]) => ({ id, star_count, sticker: { file_id: `demo:${id}`, emoji, thumbnail: { file_id: `demo:${id}` } } })) }),
    sendGift: p => (sent.push({ gift: p }), true),
    giftPremiumSubscription: p => (sent.push({ premium: p }), true),
    createInvoiceLink: p => `https://t.me/$demo_invoice_${encodeURIComponent(p.payload)}`,
    getBusinessAccountGifts: p => {
      const c = conn(p.business_connection_id);
      if (!c.rights.can_view_gifts_and_stars) throw new TgError('Bad Request: BOT_ACCESS_FORBIDDEN', 403);
      const all = acc(c.user_id).gifts, off = Number(p.offset || 0), lim = p.limit || 100;
      const page = all.slice(off, off + lim);
      return { total_count: all.length, gifts: page, next_offset: off + lim < all.length ? String(off + lim) : undefined };
    },
    getBusinessAccountStarBalance: p => ({ amount: acc(conn(p.business_connection_id).user_id).stars }),
    transferGift: p => {
      const c = conn(p.business_connection_id);
      if (!c.rights.can_transfer_and_upgrade_gifts) throw new TgError('Bad Request: BOT_ACCESS_FORBIDDEN', 403);
      const from = acc(c.user_id), i = from.gifts.findIndex(g => g.owned_gift_id === p.owned_gift_id);
      if (i < 0) throw new TgError('Bad Request: GIFT_NOT_FOUND', 400);
      const g = from.gifts[i];
      if (!g.can_be_transferred) throw new TgError('Bad Request: STARGIFT_TRANSFER_DENIED', 400);
      const cost = g.transfer_star_count || 0;
      if ((p.star_count || 0) < cost) throw new TgError('Bad Request: STARGIFT_TRANSFER_PAYMENT_REQUIRED', 400);
      if (cost > 0 && !c.rights.can_transfer_stars) throw new TgError('Bad Request: BOT_ACCESS_FORBIDDEN', 403);
      if (from.stars < cost) throw new TgError('Bad Request: BALANCE_TOO_LOW', 400);
      from.stars -= cost; from.gifts.splice(i, 1);
      acc(Number(p.new_owner_chat_id)).gifts.push({ ...g, owned_gift_id: `og${++seq}` });
      return true;
    },
  };

  async function call(method, params = {}) {
    const h = handlers[method];
    if (!h) throw new TgError(`fake: ${method} not implemented`, 404);
    return structuredClone(h(params));
  }
  async function download() { throw new TgError('fake: no files', 404); }

  // Connects the bot to a user's business account and returns the update Telegram would send.
  function connect(userId, rights = {}, id = `bc_${userId}`) {
    const r = { can_view_gifts_and_stars: true, can_transfer_and_upgrade_gifts: true, can_transfer_stars: true, ...rights };
    const enabled = rights.enabled !== false;
    connections.set(id, { user_id: userId, rights: r, enabled });
    return { id, user: { id: userId, first_name: `User${userId}` }, user_chat_id: userId, date: Math.floor(Date.now() / 1000), rights: r, is_enabled: enabled };
  }
  return { call, download, fake: true, sent, accounts, connections, acc, addGift, connect };
}

module.exports = { realTg, fakeTg, TgError };

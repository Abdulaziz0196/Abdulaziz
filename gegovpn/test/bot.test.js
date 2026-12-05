'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
process.env.BOT_TOKEN = '1:x'; process.env.ADMIN_IDS = '99';
const cfg = require('../src/config');
const { open } = require('../src/db');
const { Core } = require('../src/core');
const { createBot } = require('../src/bot');

test('bot oqimi: start -> sinov -> humo to\'ldirish -> xarid', async () => {
  const mz = { n: 0, async upsert(u) { return `https://sub.test/${u}`; }, async remove() {} };
  const core = new Core({ db: open(':memory:'), marzban: mz, defaultRate: 150 });
  const bot = createBot({ cfg, core });
  const sent = [];
  bot.api.config.use(async (prev, method, payload) => {
    sent.push({ method, payload });
    if (method === 'sendPhoto') return { ok: true, result: { message_id: 1, chat: { id: 5 }, date: 0, photo: [{ file_id: 'BANNER' }] } };
    if (method === 'sendMessage' || method === 'editMessageText') return { ok: true, result: { message_id: 1, chat: { id: 5 }, date: 0, text: '' } };
    return { ok: true, result: true };
  });
  bot.botInfo = { id: 1, is_bot: true, first_name: 'g', username: 'GegoVPN_bot', can_join_groups: true, can_read_all_group_messages: false, supports_inline_queries: false };
  let uid = 0;
  const from = { id: 5, is_bot: false, first_name: 'T', username: 't' };
  const msg = (text) => ({ update_id: ++uid, message: { message_id: uid, date: 0, chat: { id: 5, type: 'private' }, from, text, entities: text.startsWith('/') ? [{ type: 'bot_command', offset: 0, length: text.split(' ')[0].length }] : [] } });
  const cb = (data) => ({ update_id: ++uid, callback_query: { id: String(uid), from, chat_instance: 'c', data, message: { message_id: 1, date: 0, chat: { id: 5, type: 'private' } } } });
  const T = ['sendMessage', 'editMessageText', 'editMessageCaption', 'sendPhoto'];
  const last = () => { const p = sent.filter((s) => T.includes(s.method)).at(-1).payload; return p.text || p.caption; };

  core.ensureUser(7, 'inviter');
  await bot.handleUpdate(msg('/start ref_7'));
  assert.equal(core.user(5).ref_by, 7);
  assert.equal(sent.at(-1).method, 'sendPhoto'); assert.match(last(), /3 kun bepul/);
  await bot.handleUpdate(msg('/start'));                 // ikkinchi marta file_id qayta ishlatiladi
  assert.equal(sent.at(-1).payload.photo, 'BANNER');
  // keyingi tugmalar rasmli xabarning captionini tahrirlaydi
  await bot.handleUpdate({ update_id: ++uid, callback_query: { id: 'p', from, chat_instance: 'c', data: 'guide', message: { message_id: 1, date: 0, chat: { id: 5, type: 'private' }, photo: [{ file_id: 'BANNER' }] } } });
  assert.equal(sent.at(-1).method, 'editMessageCaption'); assert.match(last(), /Qanday ulanadi/);
  // promokod: tugma -> matn yuborish
  core.createPromo('SALOM', 5, 10);
  await bot.handleUpdate(cb('promo')); await bot.handleUpdate(msg('salom'));
  assert.match(last(), /\+5 ₽/); await bot.handleUpdate(msg('/promo SALOM')); assert.match(last(), /ishlatgansiz/);
  core.credit(5, -500, 'test');
  await bot.handleUpdate(cb('trial'));
  assert.match(last(), /bepul sinov yoqildi/); assert.match(last(), /https:\/\/sub\.test\/g5_1/);
  await bot.handleUpdate(cb('trial'));
  assert.match(last(), /faqat yangi/);
  await bot.handleUpdate(cb('buy:c:1:1'));
  assert.match(last(), /Yetmaydi/);
  await bot.handleUpdate(cb('ta:humo:30000'));
  const inv = core.db.prepare('SELECT * FROM invoices').get();
  assert.match(last(), new RegExp(String(inv.amount).slice(0, 2)));
  core.matchHumo(inv.amount);
  await bot.handleUpdate(cb('buy:ok:1:1'));
  assert.ok(sent.some((x) => /To'lov qabul qilindi/.test(x.payload.text || '')));
  assert.ok(sent.some((x) => x.payload.chat_id === 7 && /\+10 ₽/.test(x.payload.text)));
  assert.equal(core.user(7).balance, 1000);   // referal 10 ₽
  const a = (await bot.handleUpdate(msg('/rate 160')), core.getRate());
  assert.equal(a, 150);                        // admin emas -> o'zgarmaydi
});

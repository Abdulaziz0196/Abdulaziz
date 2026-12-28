import { test } from 'node:test'; import assert from 'node:assert/strict';
import { openDb } from '../server/db.ts'; import { makeService } from '../server/service.ts'; import { makeProfileSender } from '../server/profile.ts';
test("username'i yo'q mijoz profili: tugma, yopiq profil, yangi username", async () => {
  const svc = makeService(openDb(':memory:')); svc.upsertUser({ id: 5, first_name: 'Ali' });
  let chat: any = { first_name: 'Ali', last_name: 'V', bio: 'salom' }, priv = false, keep = true; const sent: any[] = [];
  const mk = (kind: string) => async (_a: number, x: string, o: any) => { if (o.reply_markup && priv) throw new Error('BUTTON_USER_PRIVACY_RESTRICTED'); sent.push([kind, x, o]); const e = o.caption_entities || o.entities; return { entities: keep ? e : [] }; };
  const send = makeProfileSender({ api: { getChat: async () => chat, getUserProfilePhotos: async () => ({ photos: [[{ file_id: 's' }, { file_id: 'b' }]] }), sendMessage: mk('m'), sendPhoto: mk('p') } } as any, svc, [1]);
  assert.deepEqual(await send(5), { username: null, name: 'Ali V', bio: 'salom', opens: true }); assert.equal(sent[0][0], 'p'); assert.equal(sent[0][1], 'b'); assert.equal(sent[0][2].reply_markup.inline_keyboard[0][0].url, 'tg://user?id=5');
  const e = sent[0][2].caption_entities[0]; assert.equal(sent[0][2].caption.slice(e.offset, e.offset + e.length), 'Ali V');
  priv = true; assert.equal((await send(5)).opens, true); keep = false; assert.equal((await send(5)).opens, false); assert.equal(sent[2][2].reply_markup, undefined);
  chat = { first_name: 'Ali', username: 'ali_yangi' }; assert.equal((await send(5)).username, 'ali_yangi'); assert.equal(svc.user(5)!.username, 'ali_yangi'); assert.equal(sent.length, 3);
});

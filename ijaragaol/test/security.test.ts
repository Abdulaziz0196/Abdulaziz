import { test } from 'node:test'; import assert from 'node:assert/strict';
import { openDb } from '../server/db.ts'; import { makeService } from '../server/service.ts'; import { buildApi } from '../server/api.ts'; import { config } from '../server/config.ts'; import { signInitData } from '../server/auth.ts'; import { makeAvtotolov } from '../server/avtotolov.ts';
config.botToken = '1:test'; config.adminIds = [1]; config.adminPassword = 'pw123'; config.sessionSecret = 'juda-uzun-maxfiy-kalit'; config.devMode = false;
const u: any = undefined, H = (id: number) => ({ 'x-init-data': signInitData({ id, first_name: 'U' + id }, config.botToken) });
const rig = (sg?: any, alert?: (t: string) => void, ton?: any) => {
  const msgs: string[] = [], svc = makeService(openDb(':memory:'), (_x, t) => msgs.push(t)); for (const i of [1, 2]) svc.upsertUser({ id: i, first_name: 'U' + i }); svc.adjustBalance(2, 100_000, 't');
  const app = buildApi(svc, '/nonexistent', u, u, ton, u, u, u, sg, alert), post = (url: string, id: number, payload: any = {}) => app.inject({ method: 'POST', url: '/api' + url, headers: H(id), payload });
  return { svc, app, post, msgs };
};
test("sovg'a yuborilayotganda pulni qaytarib olib ham, ikkinchi sovg'ani olib ham bo'lmaydi", async () => {
  let n = 0, go: any; const sg = { list: async () => [{ id: 'g', stars: 15, emoji: '🎁' }], price: () => 4000, send: () => { n++; return new Promise<void>((r, x) => { go = { r, x }; }); } };
  const { svc, post } = rig(sg), wait = async () => { for (let i = 0; i < 200 && !go; i++) await new Promise(r => setTimeout(r, 10)); }, bal = () => svc.user(2)!.balance;
  const buy = post('/stargift/buy', 2, { gift_id: 'g' }); void buy.then(() => {}); await wait(); const go1 = go; go = null; const id = svc.get<any>('SELECT id FROM orders').id;
  assert.equal((await post('/stargift/cancel', 2, { id })).statusCode, 409); assert.equal((await post('/stargift/retry', 2, { id })).statusCode, 409);
  go1.r(); assert.equal((await buy).json().ok, true); assert.equal(n, 1); assert.equal(bal(), 96_000);
  const b2 = post('/stargift/buy', 2, { gift_id: 'g' }); void b2.then(() => {}); await wait(); const go2 = go; go = null; go2.x(new Error('PEER_ID_INVALID')); const id2 = (await b2).json().id;
  const r1 = post('/stargift/retry', 2, { id: id2 }); void r1.then(() => {}); await wait(); assert.equal((await post('/stargift/retry', 2, { id: id2 })).statusCode, 409); go.x(new Error('x')); await r1;
  assert.equal(n, 3); assert.equal((await post('/stargift/cancel', 2, { id: id2 })).statusCode, 200); assert.equal(bal(), 96_000);
});
test("bot to'layotgan yoki ulayotgan ijarani mijoz bekor qila olmaydi", async () => {
  let go: any; const ton = { connect: () => new Promise<void>(r => { go = r; }), disconnect: () => {} }, { svc, post } = rig(u, u, ton);
  const mk = (meta: any, title: string) => svc.rent(2, svc.saveListing(1, { kind: 'username', title, price_per_day: 1000, min_days: 1, max_days: 5, meta: JSON.stringify(meta) }).id, 1);
  const a = mk({ marketapp: { nft_address: 'x' } }, '@aaaaa'), b = mk({ auto: true }, '@bbbbb'), c = mk({}, '@ccccc');
  assert.equal((await post(`/rentals/${a.id}/cancel`, 2)).statusCode, 409);
  const l = post(`/rentals/${b.id}/connect`, 2, { link: 'tc://x' }); void l.then(() => {}); for (let i = 0; i < 200 && !go; i++) await new Promise(r => setTimeout(r, 10));
  assert.equal((await post(`/rentals/${b.id}/cancel`, 2)).statusCode, 409); go(); assert.equal((await l).statusCode, 200);
  assert.equal((await post(`/rentals/${c.id}/cancel`, 2)).statusCode, 200);
});
test("qarz bahosi mijoz yuborgan raqamdan olinmaydi", async () => {
  const { svc, post } = rig(); await post('/loan', 2, { kind: 'gift', item: 'Oddiy narsa', appraisal: 90_000_000, days: 7, agree: true });
  assert.equal(svc.get<any>('SELECT appraisal a FROM loans')?.a ?? 0, 0);
});
test("admin: parol yetmaydi, kod kerak; kodni taxmin qilib bo'lmaydi; parol almashsa eski kirish o'chadi", async () => {
  const { app, msgs } = rig(u, () => {}); let ip = 0; const login = (payload: any) => app.inject({ method: 'POST', url: '/api/admin/login', headers: { 'x-forwarded-for': `9.9.9.${++ip}` }, payload });
  assert.equal((await login({ password: 'x' })).statusCode, 401); assert.ok(!msgs.some(m => m.startsWith('🔐')));
  const code = () => /kodi: (\d{6})/.exec(msgs.filter(m => m.startsWith('🔐')).at(-1)!)![1]; const r = (await login({ password: 'pw123' })).json(); assert.equal(r.need, 'code'); assert.equal(r.token, undefined);
  const old = code(); for (let i = 0; i < 5; i++) assert.equal((await login({ password: 'pw123', code: '000000' })).statusCode, 401);
  assert.equal((await login({ password: 'pw123', code: old })).statusCode, 401);
  await login({ password: 'pw123' }); const tok = (await login({ password: 'pw123', code: code() })).json().token, get = () => app.inject({ url: '/api/admin/stats', headers: { authorization: 'Bearer ' + tok } });
  assert.equal((await get()).statusCode, 200); assert.equal((await login({ password: 'pw123', code: code() })).statusCode, 401);
  config.adminPassword = 'yangi'; assert.equal((await get()).statusCode, 401); config.adminPassword = 'pw123';
});
test("to'lov holati: «unpaid» to'langan deb olinmaydi", () => {
  const { isPaid } = makeAvtotolov({}, fetch); for (const s of ['paid', 'payment.success', 'PAID', 'completed', 'invoice_paid', 'confirmed', "to'landi"]) assert.ok(isPaid(s), s);
  for (const s of ['unpaid', 'not_paid', 'payment.failed', 'incomplete', 'unconfirmed', 'pending', 'cancelled', 'payment_expired', '']) assert.ok(!isPaid(s), s);
});
test("chat: bir kunda 40 tadan ko'p fayl qabul qilinmaydi", async () => {
  const { svc, post } = rig(); for (let i = 0; i < 40; i++) svc.run("INSERT INTO messages(user_id,from_admin,kind,body,media_url,read,created_at) VALUES(2,0,'image','','/uploads/x.jpg',0,?)", Math.floor(Date.now() / 1000) - 3600);
  assert.equal((await post('/chat', 2, { data: 'AAAA', mime: 'image/png' })).statusCode, 429);
});

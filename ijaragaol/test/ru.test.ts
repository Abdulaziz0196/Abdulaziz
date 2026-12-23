import test from 'node:test';
import assert from 'node:assert/strict';
import { ruBot, ruText, rubText } from '../server/ru.ts';

test('ruscha: butun gap, sonlar, bir nechta gap va davlat nomi', () => {
  assert.equal(ruText('Balans yetmaydi'), 'Недостаточно средств');
  assert.equal(ruText('  Indoneziya: '), '  Индонезия: ');
  assert.equal(ruText('Raqam olish · 26,7 ₽'), 'Получить номер · 26,7 ₽');
  assert.equal(ruText('1 kun'), '1 день'); assert.equal(ruText('3 kun'), '3 дня'); assert.equal(ruText('11 kun'), '11 дней');
  assert.equal(ruText('@market'), null); // foydalanuvchi matni tegilmaydi
});
test('ruscha bot xabari: so\'m aniq turadi, yonida taxminiy rubl', () => {
  assert.equal(ruBot("✅ Balansingiz 15 000 so'mga to'ldirildi. Balansingiz: 30 000 so'm.", 150), '✅ Баланс пополнен на 15 000 сум (≈100 ₽). Ваш баланс: 30 000 сум (≈200 ₽).');
  const long = ruBot("🔑 Telegram kodingiz: 12345\nRaqam: +628000\n\nKirgan zahoti:\n1. Sozlamalar → Maxfiylik → Ikki bosqichli parol qo'ying\n2. Tiklash uchun email yozing\nRaqam bir martalik: keyin unga kod olib bo'lmaydi. Kodni hech kimga bermang.", 150);
  assert.ok(long.includes('12345') && long.includes('+628000')); assert.ok(!/[a-z]*(ladi|ing|mang)\b/.test(long.replace(/email|Telegram/g, '')), long);
  assert.equal(rubText(-15000, 150).replace('-', '−'), '−100 ₽');
});

test('chek bilan to\'ldirish: rasm shart, bittadan, faqat admin tasdig\'idan keyin tushadi; til serverda saqlanadi', async () => {
  const [{ openDb }, { makeService }, { buildApi }, { config }, { signInitData }, { mkdtempSync }, { tmpdir }, { join }] = await Promise.all([import('../server/db.ts'), import('../server/service.ts'), import('../server/api.ts'), import('../server/config.ts'), import('../server/auth.ts'), import('node:fs'), import('node:os'), import('node:path')]);
  config.botToken = '1:test'; config.adminIds = [1]; config.sessionSecret = 'juda-uzun-maxfiy-kalit'; config.devMode = false;
  const svc = makeService(openDb(':memory:')); svc.upsertUser({ id: 2, first_name: 'Ivan' });
  const app = buildApi(svc, '/nonexistent', mkdtempSync(join(tmpdir(), 'chek-'))), claims: number[] = []; svc.hooks.claim = (t: any) => claims.push(t.amount);
  const post = (url: string, payload: any) => app.inject({ method: 'POST', url: '/api' + url, headers: { 'x-init-data': signInitData({ id: 2, first_name: 'Ivan' }, config.botToken) }, payload });
  const png = { mime: 'image/png', data: Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47]), Buffer.alloc(200)]).toString('base64') };
  assert.equal((await post('/topup/claim', { amount: 74300 })).statusCode, 400);
  assert.equal((await post('/topup/claim', { amount: 100, ...png })).statusCode, 400);
  assert.equal((await post('/topup/claim', { amount: 74300, mime: 'image/png', data: Buffer.from('<script>').toString('base64') })).statusCode >= 400, true);
  const ok = await Promise.all([post('/topup/claim', { amount: 74300, ...png }), post('/topup/claim', { amount: 74300, ...png })]);
  assert.deepEqual(ok.map(r => r.statusCode).sort(), [200, 409]); assert.deepEqual(claims, [74300]);
  assert.equal(svc.user(2)!.balance, 0);
  const id = svc.get<any>("SELECT id FROM topups WHERE provider='chek'").id; svc.decideTopup(id, true); assert.equal(svc.user(2)!.balance, 74300);
  assert.throws(() => svc.decideTopup(id, true)); assert.equal(svc.user(2)!.balance, 74300);
  assert.equal((await post('/me/lang', { lang: 'xx' })).statusCode, 400); await post('/me/lang', { lang: 'ru' }); assert.equal(svc.user(2)!.lang, 'ru');
  svc.upsertUser({ id: 2, first_name: 'Ivan' }); assert.equal(svc.user(2)!.lang, 'ru');
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { openDb } from '../server/db.ts';
import { makeService } from '../server/service.ts';
import { makeJournal } from '../server/journal.ts';
import { buildApi } from '../server/api.ts';

const PASS = 'Uzun-Parol-2027!';
function rig() {
  const svc = makeService(openDb(':memory:')), dir = mkdtempSync(join(tmpdir(), 'jr-'));
  svc.upsertUser({ id: 1000, first_name: 'Ega' }); svc.adjustBalance(1000, 5000, 'eski');
  const o = { t: Math.floor(Date.now() / 1000), online: true, admin: true, bot: true, link: '', down: false, jobs: [] as any[], texts: [] as string[], files: [] as { name: string; data: Buffer; caption: string }[], tells: [] as string[], chat: -1001234567890 };
  const hub = { online: () => o.online, push: async (type: string, d: any) => { o.jobs.push({ type, ...d }); return { chat: o.chat, bot: o.bot, admin: o.admin, link: d.link ? o.link : undefined, error: '' }; } } as any;
  const net = (c: number) => { if (o.down) throw new Error('network'); assert.equal(c, o.chat); };
  const j = makeJournal(svc, hub, { bot: async () => 'IjaragaOl_bot', text: async (c, t) => { net(c); o.texts.push(t); }, file: async (c, name, data, caption) => { net(c); o.files.push({ name, data, caption }); } }, 1000, dir, t => o.tells.push(t), () => o.t);
  return { svc, j, o, dir };
}

test('Kanal: bir marta ochiladi, eski harakatlar tashlanmaydi, yangilari bir martadan tushadi', async () => {
  const { svc, j, o } = rig(); await j.tick(); assert.equal(o.jobs.length, 1); assert.equal(o.jobs[0].uid, 1000); assert.equal(o.jobs[0].bot, 'IjaragaOl_bot'); assert.match(o.tells[0], /tayyor/);
  assert.ok(!o.texts.some(t => t.includes('eski')));
  svc.upsertUser({ id: 7, first_name: 'Ali', username: 'ali' }); svc.adjustBalance(7, 25_000, "To'ldirish"); j.note("⚠️ SMSPool balansi kam"); j.note('🔑 Telegram kodingiz: 51234'); o.t += 60; await j.tick(); o.t += 60; await j.tick(); await j.tick();
  const all = o.texts.join('\n'); assert.equal(all.split('25 000').length, 2); assert.match(all, /Ali @ali \(7\)/); assert.equal(all.split('SMSPool balansi').length, 2); assert.ok(!all.includes('51234')); assert.equal(o.jobs.length, 1, 'kanal qayta ochilmaydi');
});

test("Kanal: bot yozolmay qolsa harakatlar yo'qolmaydi, ulangach tushadi", async () => {
  const { svc, j, o } = rig(); await j.tick(); o.down = true; svc.adjustBalance(1000, 777, 'sinov'); j.note('muhim xabar'); o.t += 60; await j.tick(); assert.match(j.info().err, /network/); o.down = false; o.t += 60; await j.tick();
  const all = o.texts.join('\n'); assert.equal(all.split('777').length, 2); assert.equal(all.split('muhim xabar').length, 2); assert.equal(j.info().err, '');
});

test("Kanal: egasini qo'shib bo'lmasa havola faqat unga boradi, kirgach admin bo'ladi; akkaunt o'chiq bo'lsa ham bot yozaveradi", async () => {
  const { svc, j, o } = rig(); o.admin = false; o.link = 'https://t.me/+maxfiy'; await j.tick(); assert.match(o.tells[0], /t\.me\/\+maxfiy/); j.note(o.tells[0]); assert.equal(j.info().admin, false);
  o.t += 130; await j.tick(); assert.equal(o.jobs.at(-1).link, false, "havola qayta yaratilmaydi"); o.admin = true; o.t += 130; await j.tick(); assert.equal(j.info().admin, true); assert.equal(o.tells.filter(t => t.includes('+maxfiy')).length, 1);
  o.online = false; svc.adjustBalance(1000, 321, 'x'); o.t += 60; await j.tick(); const all = o.texts.join('\n'); assert.match(all, /321/); assert.ok(!all.includes('+maxfiy'));
  const b = rig(); b.o.online = false; await b.j.tick(); assert.equal(b.o.jobs.length, 0); assert.equal(b.j.info().made, false);
});

test('Nusxa: parolsiz yuborilmaydi, parol bilan har kuni bir marta, 23:50 da yangi kun', async () => {
  const { j, o, dir } = rig(); o.t = Date.parse('2026-12-23T10:00:00Z') / 1000; await j.tick(); assert.equal(o.files.length, 0); assert.ok(o.texts.some(t => t.includes("parol qo'yilmagan")));
  await assert.rejects(j.set({ pass: 'qisqa' }), /10-100/); await j.set({ pass: PASS }); assert.equal(o.files.length, 1); await j.tick(); assert.equal(o.files.length, 1);
  o.t = Date.parse('2026-12-23T18:49:00Z') / 1000; await j.tick(); assert.equal(o.files.length, 1); o.t += 120; await j.tick(); await j.tick(); assert.equal(o.files.length, 2); assert.match(o.files[1].name, /2026-12-23-23-51/);
  assert.deepEqual(readdirSync(dir), [], "ochiq vaqtinchalik nusxa qolmaydi"); assert.ok(!JSON.stringify([j.info(), o.texts, o.files.map(f => f.caption), o.tells]).includes(PASS));
});

test("Nusxa: tiklash.sh to'g'ri parol bilan ochadi, noto'g'risini rad etadi, balanslar joyida", async () => {
  const { svc, j, o, dir } = rig(); svc.upsertUser({ id: 7, first_name: 'Ali' }); svc.adjustBalance(7, 82_845, 'x'); await j.make(); await j.set({ pass: PASS });
  const f = join(dir, o.files[0].name); writeFileSync(f, o.files[0].data); assert.ok(!o.files[0].data.includes('SQLite format'));
  const run = (p: string) => execFileSync('bash', [new URL('../deploy/tiklash.sh', import.meta.url).pathname, f], { env: { ...process.env, NUSXA_PAROL: p, FAQAT_TEKSHIR: '1' }, stdio: 'pipe' }).toString();
  assert.match(run(PASS), /Tekshirildi/); assert.throws(() => run('Boshqa-Parol-1!'), /noto'g'ri|baza nusxasi emas/);
  const db = join(dir, 'ochildi.db'); execFileSync('bash', ['-c', `openssl enc -d -aes-256-cbc -pbkdf2 -iter 600000 -md sha256 -in "$F" -pass env:P | gunzip > "$O"`], { env: { ...process.env, F: f, O: db, P: PASS } });
  const x = new DatabaseSync(db); assert.equal((x.prepare('SELECT balance b FROM users WHERE id=7').get() as any).b, 82_845); assert.equal((x.prepare('PRAGMA integrity_check').get() as any).integrity_check, 'ok'); x.close(); assert.ok(readFileSync(db).length > 0); rmSync(dir, { recursive: true });
});

test("Kanal: admin yo'li begonaga yopiq", async () => {
  const { svc, j } = rig(), u: any = undefined, app = buildApi(svc, '/nonexistent', u, u, u, u, u, u, u, u, u, u, u, u, u, u, u, j);
  assert.ok([401, 403].includes((await app.inject('/api/admin/journal')).statusCode)); assert.ok([401, 403].includes((await app.inject({ method: 'POST', url: '/api/admin/journal', payload: { pass: PASS } })).statusCode)); await app.close();
});

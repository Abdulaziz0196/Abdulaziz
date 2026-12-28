import { test } from 'node:test'; import assert from 'node:assert/strict'; import { makeNotifier } from '../server/bot.ts';
const run = async (errs: any[]) => { const waits: number[] = []; let calls = 0, ok = 0; await makeNotifier({ api: { sendMessage: async () => { calls++; const e = errs.shift(); if (e) throw e; ok++; } } }, async ms => { waits.push(ms); })(1, '🛒 Sotildi'); return { calls, ok, waits }; };
test("Telegram kuting desa yoki aloqa uzilsa xabar yo'qolmaydi, bloklagan odamga qayta yozilmaydi", async () => {
  assert.deepEqual(await run([{ error_code: 429, parameters: { retry_after: 7 } }]), { calls: 2, ok: 1, waits: [8000] });
  assert.deepEqual(await run([new Error('tarmoq'), { error_code: 502 }]), { calls: 3, ok: 1, waits: [2000, 4000] });
  assert.deepEqual(await run([{ error_code: 403 }]), { calls: 1, ok: 0, waits: [] });
  assert.equal((await run(Array(20).fill({ error_code: 500 }))).calls, 6);
});

import { test } from 'node:test'; import assert from 'node:assert/strict';
import { openDb } from '../server/db.ts'; import { makeService } from '../server/service.ts'; import { makeRates, rateWatch } from '../server/rates.ts'; import { tonRate, resetRateCache } from '../server/marketapp.ts';

const rig = () => makeService(openDb(':memory:'), () => {});
const bank = (rows: unknown) => (async () => Response.json(rows)) as any;

test('bank kursi: kattasi ishlatiladi, buzuq javob kursni buzmaydi', async () => {
  const svc = rig(), own = (v: number) => svc.run("INSERT INTO settings(key,value) VALUES('rate_USD',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value", String(v));
  assert.equal(svc.donatCostSom(1, 'USD'), 12700, "bank ham, admin ham yo'q: zaxira kurs");
  assert.equal(await makeRates(svc, bank([{ Ccy: 'USD', Rate: '12058.04', Nominal: '1' }, { Ccy: 'KZT', Rate: '26.01', Nominal: '1' }, { Ccy: 'RUB', Rate: '1460.8', Nominal: '10' }, { Ccy: 'AED', Rate: '3283', Nominal: '1' }]))(), 3);
  assert.equal(svc.donatCostSom(1, 'USD'), 12059); assert.equal(svc.rubRate(), 110); svc.run("INSERT INTO settings(key,value) VALUES('rub_som','0')"); assert.equal(svc.rubRate().toFixed(2), '109.56'); svc.run("UPDATE settings SET value='900' WHERE key='rub_som'"); assert.equal(svc.rubRate().toFixed(2), '146.08'); // bank kursidan oshmaydi
  own(12200); assert.equal(svc.donatCostSom(1, 'USD'), 12200); own(11000); assert.equal(svc.donatCostSom(1, 'USD'), 12059); own(0); assert.equal(svc.donatCostSom(1, 'USD'), 12059);
  for (const bad of [{ error: 1 }, [{ Ccy: 'USD', Rate: '0', Nominal: '1' }], [{ Ccy: 'USD', Rate: 'x' }]]) assert.equal(await makeRates(svc, bank(bad))(), 0);
  assert.equal(svc.donatCostSom(1, 'USD'), 12059);
});

test('TON kursi 30 daqiqadan eski bo\'lsa ishlatilmaydi, adminga bir marta aytiladi', async () => {
  const real = Date.now; let t = real(); Date.now = () => t;
  try {
    resetRateCache(); await tonRate(bank({ rates: { TON: { prices: { UZS: 8744 } } } })); const down = (async () => { throw new Error('x'); }) as any;
    t += 10 * 60_000; assert.equal(await tonRate(down), 8744); t += 25 * 60_000; assert.equal(await tonRate(down), 0);
  } finally { Date.now = real; resetRateCache(); }
  const said: string[] = [], w = rateWatch(x => said.push(x));
  w('TON kursi', 1000); w('TON kursi', 2e6); w('TON kursi', 2e6); assert.equal(said.length, 1); w('TON kursi', 1000); w('TON kursi', 2e6); assert.equal(said.length, 2);
});

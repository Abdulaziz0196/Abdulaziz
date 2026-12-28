import { test } from 'node:test'; import assert from 'node:assert/strict'; import { makeGameArt } from '../server/gameart.ts';
const png = () => new Response(Buffer.from('rasm'), { headers: { 'content-type': 'image/png' } });
const shop = (src: string, bundleId = 'com.tencent.ig') => { let n = 0; return { n: () => n, f: (async (u: any) => { n++; return String(u).includes('itunes') ? Response.json({ results: [{ bundleId, artworkUrl512: src }] }) : png(); }) as typeof fetch }; };
test("o'yin ikonkasi: bir marta olinadi, begona manzil va noma'lum o'yin rad etiladi", async () => {
  const s = shop('https://is1-ssl.mzstatic.com/image/x/512x512bb.jpg'), a = makeGameArt(s.f);
  const [x, y] = await Promise.all([a.get('pubgm'), a.get('pubgm')]); assert.equal(x!.type, 'image/png'); assert.equal(x, y); await a.get('pubgm'); assert.equal(s.n(), 2);
  assert.equal(await a.get('__proto__'), null); assert.equal(await a.get('../x'), null); assert.equal(s.n(), 2);
  assert.equal(await makeGameArt(shop('https://evil.example/512x512bb.jpg').f).get('pubgm'), null);
  let t = 0; const w = shop('https://is1-ssl.mzstatic.com/a/512x512bb.jpg', 'boshqa'), b = makeGameArt(w.f, () => t);
  assert.equal(await b.get('pubgm'), null); const k = w.n(); await b.get('pubgm'); assert.equal(w.n(), k); t = 700_000; await b.get('pubgm'); assert.ok(w.n() > k);
});

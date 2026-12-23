import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createHash } from 'node:crypto';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Base64, SessionCrypto, hexToByteArray } from '@tonconnect/protocol';
import { signVerify } from '@ton/crypto';
import { Address, beginCell } from '@ton/core';
import { openDb } from '../server/db.ts';
import { makeService } from '../server/service.ts';

const posts: { q: URLSearchParams; body: string }[] = [];
const bridge = createServer((req, res) => {
  const u = new URL(req.url!, 'http://x');
  if (req.method === 'POST') { let b = ''; req.on('data', c => b += c); req.on('end', () => { posts.push({ q: u.searchParams, body: b }); res.end('{}'); }); }
  else { res.writeHead(200, { 'content-type': 'text/event-stream' }); res.write(': hb\n\n'); }
});
await new Promise<void>(r => bridge.listen(0, r));
process.env.TON_BRIDGE_URL = `http://127.0.0.1:${(bridge.address() as any).port}/bridge`;
// soxta toncenter + tonapi: NFT egasi va balanslarni test o'zi boshqaradi
const chain = { used: [] as string[], busy: 0, owner: '', sent: 0, bal: '1000000000', nft: '0:' + '5c'.repeat(32), name: '@vip_iiv', col: '0:80d78a35f955a14b679faa887ff4cd5bfc0f43b4a4eea2a7e6927f3701b273c2' };
const node = createServer((req, res) => {
  let b = ''; req.on('data', c => b += c); req.on('end', () => {
    const item = { address: chain.nft, owner: { address: chain.owner }, metadata: { name: chain.name }, collection: { address: chain.col } };
    let out: any;
    if (req.url === '/v2/accounts/_bulk') out = { accounts: JSON.parse(b).account_ids.map((address: string) => ({ address, balance: Number(chain.bal), status: chain.used.includes(address) ? 'active' : 'nonexist' })) };
    else if (req.url!.includes('/nfts?')) out = { nft_items: req.url!.includes(chain.owner) ? [item] : [] };
    else if (req.url!.startsWith('/v2/nfts/')) out = item;
    else if (++chain.busy % 2) { res.statusCode = 429; return res.end('{"ok":false,"error":"Ratelimit exceed"}'); } // har so'rov avval rad etiladi, qayta urinishda o'tadi
    else { const q = JSON.parse(b); if (q.method.startsWith('sendBoc')) chain.sent++;
      out = { ok: true, id: 1, jsonrpc: '2.0', result: q.method.startsWith('sendBoc') ? { '@type': 'ok' } : { balance: chain.bal, state: 'uninitialized', data: '', code: '', last_transaction_id: { '@type': 'internal.transactionId', lt: '0', hash: '' }, block_id: { '@type': 'ton.blockIdExt', workchain: -1, shard: '0', seqno: 1, root_hash: '', file_hash: '' }, sync_utime: 1 } }; }
    res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(out));
  });
});
await new Promise<void>(r => node.listen(0, r));
process.env.TONAPI_URL = `http://127.0.0.1:${(node.address() as any).port}`; process.env.TON_API_ENDPOINT = process.env.TONAPI_URL + '/jsonRPC';
const { makeTon, parseLink, decideTx, movesNft } = await import('../server/ton.ts');

const link = (dapp: SessionCrypto, manifestUrl = 'https://fragment.com/tonconnect-manifest.json') =>
  `tc://?v=2&id=${dapp.sessionId}&r=${encodeURIComponent(JSON.stringify({ manifestUrl, items: [{ name: 'ton_addr' }, { name: 'ton_proof', payload: 'abc123' }] }))}&ret=back`;

test('parseLink accepts Fragment links only', () => {
  const d = new SessionCrypto();
  const p = parseLink(link(d));
  assert.equal(p.clientId, d.sessionId); assert.equal(p.domain, 'fragment.com'); assert.equal(p.items.length, 2);
  assert.throws(() => parseLink(link(d, 'https://evil.example/manifest.json')), /Fragment/);
  assert.throws(() => parseLink(link(d, 'https://fragment.com.evil.example/m.json')), /Fragment/);
  assert.throws(() => parseLink(link(d, 'http://fragment.com/m.json')), /Fragment/);
  assert.throws(() => parseLink('tc://?v=2&id=zz&r={}'), /noto'g'ri/);
  assert.throws(() => parseLink('hello'), /noto'g'ri/);
});

test('decideTx: sign only whitelisted, small, fresh, and only with auto-sign on', () => {
  const frag = Address.parse('EQCD39VS5jcptHL8vMjEXrzGaRcCVYto7HUn4bpAOg8xqB2N').toString();
  const other = Address.parse('EQBYivdc0GAk-nnczaMnYNuSjpeXu2nJS3DZ4KqLjosX5sVC').toString();
  const tx = (address: string, amount = '50000000') => ({ valid_until: Math.floor(Date.now() / 1000) + 300, messages: [{ address, amount }] });
  assert.equal(decideTx(tx(frag), [frag], true).ok, true);
  assert.equal(decideTx(tx(other), [frag], true).ok, false, 'not whitelisted (e.g. NFT transfer to attacker)');
  assert.equal(decideTx(tx(frag), [frag], false).ok, false, 'auto-sign off');
  assert.equal(decideTx(tx(frag, '900000000'), [frag], true).ok, false, 'too much');
  assert.equal(decideTx({ ...tx(frag), valid_until: 1 }, [frag], true).ok, false, 'expired');
  assert.equal(decideTx({ messages: [] }, [frag], true).ok, false);
  assert.equal(decideTx(null, [frag], true).ok, false);
});

test('connect answers the dApp over the bridge with our wallet address and a valid ton_proof', async () => {
  const svc = makeService(openDb(':memory:'));
  const ton = makeTon(svc, mkdtempSync(join(tmpdir(), 'ton-')), () => {});
  const dapp = new SessionCrypto();
  await ton.connect(7, link(dapp));
  const post = posts.at(-1)!;
  assert.equal(post.q.get('to'), dapp.sessionId);
  const ev = JSON.parse(dapp.decrypt(Base64.decode(post.body).toUint8Array(), hexToByteArray(post.q.get('client_id')!)));
  assert.equal(ev.event, 'connect');
  const addr = ev.payload.items.find((i: any) => i.name === 'ton_addr'), pr = ev.payload.items.find((i: any) => i.name === 'ton_proof').proof;
  assert.equal(Address.parse(addr.address).toString({ bounceable: false }), ton.address);
  assert.equal(pr.domain.value, 'fragment.com'); assert.equal(pr.payload, 'abc123');
  // re-verify the proof exactly as the TonConnect spec / dApp would
  const a = Address.parse(addr.address), dom = Buffer.from('fragment.com');
  const wc = Buffer.alloc(4); wc.writeInt32BE(a.workChain);
  const t8 = Buffer.alloc(8); t8.writeBigUInt64LE(BigInt(pr.timestamp));
  const dl = Buffer.alloc(4); dl.writeUInt32LE(dom.length);
  const msg = Buffer.concat([Buffer.from('ton-proof-item-v2/'), wc, a.hash, dl, dom, t8, Buffer.from('abc123')]);
  const full = Buffer.concat([Buffer.from([0xff, 0xff]), Buffer.from('ton-connect'), createHash('sha256').update(msg).digest()]);
  assert.ok(signVerify(createHash('sha256').update(full).digest(), Buffer.from(pr.signature, 'base64'), Buffer.from(addr.publicKey, 'hex')));
  ton.disconnect(7);
  await new Promise(r => setTimeout(r, 200));
});

test("har ijara alohida qutiga ulanadi: ijarachi boshqa username'ni ko'rmaydi, keyingi ijaraga yangi quti", async () => {
  const svc = makeService(openDb(':memory:')), warn: string[] = [];
  const ton = makeTon(svc, mkdtempSync(join(tmpdir(), 'ton-')), t => warn.push(t)); await ton.ready;
  svc.upsertUser({ id: 1, first_name: 'Ega' }); svc.upsertUser({ id: 2, first_name: 'Ali' });
  const l = svc.saveListing(1, { kind: 'username', title: '@Vip_iiv', price_per_day: 100, min_days: 1, max_days: 7, meta: '{"auto":true}' } as any);
  const rental = (id: number, st: string) => svc.run("INSERT OR REPLACE INTO rentals(id,listing_id,owner_id,renter_id,days,rent,fee,total,status,created_at) VALUES(?,?,1,2,1,100,0,100,?,1)", id, l.id, st);
  const box = () => svc.get<any>('SELECT * FROM ton_box ORDER BY n DESC LIMIT 1')!;
  const connect = async (id: number) => { const d = new SessionCrypto(); await ton.connect(id, link(d)); const p = posts.at(-1)!; return JSON.parse(d.decrypt(Base64.decode(p.body).toUint8Array(), hexToByteArray(p.q.get('client_id')!))).payload.items[0].address; };
  const main = Address.parse(ton.address).toRawString(); chain.owner = main;
  chain.col = '0:' + '11'.repeat(32); await ton.guard(); assert.equal(box(), undefined, 'soxta kolleksiya qabul qilinmaydi');
  chain.col = '0:80d78a35f955a14b679faa887ff4cd5bfc0f43b4a4eea2a7e6927f3701b273c2';
  rental(1, 'active');
  await assert.rejects(connect(1), /tayyorlanmoqda/); assert.equal(chain.sent, 1);
  await assert.rejects(connect(1), /tayyorlanmoqda/); assert.equal(chain.sent, 1, 'ikki marta yuborilmaydi');
  const b1 = box(); chain.owner = b1.address;
  assert.equal(await connect(1), b1.address); assert.notEqual(b1.address, main);
  assert.equal(await connect(1), b1.address, 'shu ijara qayta ulansa quti o\'zgarmaydi');
  await ton.guard(); assert.equal(chain.sent, 1, 'ijara davomida tegilmaydi');
  rental(1, 'returned'); await ton.guard(); assert.equal(chain.sent, 2);
  const b2 = box(); assert.notEqual(b2.address, b1.address);
  chain.owner = b2.address; await ton.guard(); await ton.guard(); assert.equal(chain.sent, 2, 'tayyor quti qayta ko\'chirilmaydi'); assert.equal(box().state, 'ready');
  const pf = (await ton.proofFor(l.id))!('zz'); assert.equal((pf.account as any).address, b2.address); assert.equal((pf.proof as any).payload, 'zz');
  rental(2, 'active'); assert.equal(await connect(2), b2.address); assert.equal(await ton.proofFor(l.id), null, 'ijaradagi qutiga imzo berilmaydi'); assert.equal(((await ton.proofFor(l.id, 2))!('zz').account as any).address, b2.address);
  await assert.rejects(ton.reset(), /qutilarida/);
  ton.disconnect(2); await ton.transferNft('@vip_iiv', main); assert.equal(chain.sent, 3); assert.equal(ton.boxes().length, 0);
  chain.owner = '0:' + '22'.repeat(32); rental(3, 'active'); await assert.rejects(connect(3), /topilmadi/); assert.match(warn.join(), /topilmadi/);
  chain.owner = main; chain.bal = '10000000'; await assert.rejects(connect(3), /tayyor emas/); assert.match(warn.join(), /0\.25 TON/);
  ton.disconnect(1);
});

test("NFT'ni berib yuborish va auksion buyrug'i hech qachon imzolanmaydi", () => {
  const p = (op: number) => ({ messages: [{ address: 'x', amount: '1', payload: beginCell().storeUint(op, 32).endCell().toBoc().toString('base64') }] });
  assert.equal(movesNft(p(0x5fcc3d14)), true); assert.equal(movesNft(p(0x487a8e81)), true); assert.equal(movesNft(p(1)), false); assert.equal(movesNft({ messages: [{ payload: 'buzuq' }] }), true); assert.equal(movesNft({ messages: [{}] }), false);
});

test('reset creates a brand-new wallet and words() returns the saved 24 words', async () => {
  const svc = makeService(openDb(':memory:'));
  const ton = makeTon(svc, mkdtempSync(join(tmpdir(), 'ton-')), () => {});
  await ton.ready;
  const before = ton.address, w1 = await ton.words();
  assert.equal(w1.length, 24);
  await ton.reset();
  assert.notEqual(ton.address, before);
  assert.notDeepEqual(await ton.words(), w1);
});

test.after(() => { for (const x of [bridge, node]) { x.closeAllConnections(); x.close(); } });

test("favqulodda qaytarish: baza yo'q, faqat 24 so'z bilan qutidagi username topiladi va asosiy hamyonga yuboriladi", async () => {
  const { rescue } = await import('../server/rescue.ts'); const svc = makeService(openDb(':memory:'));
  const ton = makeTon(svc, mkdtempSync(join(tmpdir(), 'ton-')), () => {}); await ton.ready; const main = Address.parse(ton.address).toRawString();
  svc.upsertUser({ id: 1, first_name: 'Ega' }); svc.saveListing(1, { kind: 'username', title: '@vip_iiv', price_per_day: 100, min_days: 1, max_days: 7, meta: '{"auto":true}' } as any);
  svc.run("INSERT INTO ton_box(n,listing_id,nft,address,state,moved_at) VALUES(142,999,'x','x','out',1)"); // raqam 143 dan: birinchi yuztalikdan keyin
  chain.owner = main; chain.bal = '1000000000'; await ton.guard(); const b = svc.get<any>('SELECT * FROM ton_box ORDER BY n DESC LIMIT 1')!; assert.equal(b.n, 143);
  const { mnemonicToPrivateKey } = await import('@ton/crypto'); const { makeBox } = await import('../server/box.ts'); const words = await ton.words();
  chain.owner = b.address; chain.used = [makeBox((await mnemonicToPrivateKey(words)).publicKey, 3).address.toRawString(), b.address]; const c = chain.sent; const opt = { log: () => {}, pause: 1 };
  const no = await rescue(words, { ...opt, confirm: async () => false }); assert.equal(no.sent, 0); assert.equal(chain.sent, c, "rozilik bo'lmasa yuborilmaydi");
  const r = await rescue(words, { ...opt, confirm: async (f, m) => { assert.equal(f[0].name, '@vip_iiv'); assert.equal(m, ton.address); return true; } }); assert.deepEqual([r.sent, chain.sent, r.found[0].n], [1, c + 1, 143]);
  await assert.rejects(rescue(words.slice(1), { ...opt, confirm: async () => true }), /noto'g'ri/);
});

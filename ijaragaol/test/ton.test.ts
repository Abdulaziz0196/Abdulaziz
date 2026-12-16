import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createHash } from 'node:crypto';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Base64, SessionCrypto, hexToByteArray } from '@tonconnect/protocol';
import { signVerify } from '@ton/crypto';
import { Address } from '@ton/core';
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
const { makeTon, parseLink, decideTx } = await import('../server/ton.ts');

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
  bridge.closeAllConnections(); bridge.close();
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

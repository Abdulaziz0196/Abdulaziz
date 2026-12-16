// Interop: the real TonConnect dApp SDK (what Fragment runs) must accept our wallet's connect reply.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, type ServerResponse } from 'node:http';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { TonConnect } from '@tonconnect/sdk';
import { Address } from '@ton/core';
import { openDb } from '../server/db.ts';
import { makeService } from '../server/service.ts';

// minimal in-memory TonConnect bridge: POST /message -> SSE /events of the "to" client
const listeners = new Map<string, ServerResponse[]>();
let evId = 0;
let BRIDGE = '';
const bridge = createServer((req, res) => {
  const u = new URL(req.url!, 'http://x');
  if (req.method === 'POST') {
    let b = ''; req.on('data', c => b += c);
    req.on('end', () => {
      const to = u.searchParams.get('to')!, from = u.searchParams.get('client_id')!;
      for (const l of listeners.get(to) || []) l.write(`event: message\nid: ${++evId}\ndata: ${JSON.stringify({ from, message: b })}\n\n`);
      res.end('{"message":"OK","statusCode":200}');
    });
  } else if (u.pathname === '/wallets.json') {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify([{ app_name: 'tonkeeper', name: 'Tonkeeper', image: 'https://tonkeeper.com/assets/tonconnect-icon.png', about_url: 'https://tonkeeper.com', platforms: ['ios', 'android'], universal_url: 'https://app.tonkeeper.com/ton-connect', bridge: [{ type: 'sse', url: BRIDGE }] }]));
  } else {
    const ids = (u.searchParams.get('client_id') || '').split(',');
    res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache' });
    res.write('event: heartbeat\ndata: heartbeat\n\n');
    for (const id of ids) listeners.set(id, [...(listeners.get(id) || []), res]);
    req.on('close', () => { for (const id of ids) listeners.set(id, (listeners.get(id) || []).filter(x => x !== res)); });
  }
});
await new Promise<void>(r => bridge.listen(0, r));
const BASE = `http://127.0.0.1:${(bridge.address() as any).port}`;
BRIDGE = `${BASE}/bridge`;
process.env.TON_BRIDGE_URL = BRIDGE;
const { makeTon } = await import('../server/ton.ts');

test('real TonConnect SDK (dApp side) connects to our wallet and receives address + ton_proof', async () => {
  const store = new Map<string, string>();
  const connector = new TonConnect({ analytics: { mode: 'off' }, walletsListSource: `${BASE}/wallets.json`, manifestUrl: 'https://fragment.com/tonconnect-manifest.json', storage: { setItem: async (k, v) => { store.set(k, v); }, getItem: async k => store.get(k) ?? null, removeItem: async k => { store.delete(k); } } });
  const connected = new Promise<any>((resolve, reject) => {
    connector.onStatusChange(w => { if (w) resolve(w); }, reject);
    setTimeout(() => reject(new Error('dApp never saw the wallet connect')), 8000);
  });
  const link = connector.connect({ universalLink: 'tc://', bridgeUrl: BRIDGE }, { tonProof: 'payload-123' }) as string;
  assert.match(link, /^tc:\/\//);
  await new Promise(r => setTimeout(r, 300)); // dApp's SSE subscription is up

  const svc = makeService(openDb(':memory:'));
  const ton = makeTon(svc, mkdtempSync(join(tmpdir(), 'ton-')), () => {});
  await ton.connect(9, link);
  const wallet = await connected;
  assert.equal(Address.parseRaw(wallet.account.address).toString({ bounceable: false }), ton.address);
  assert.equal(wallet.account.chain, '-239');
  assert.equal(wallet.connectItems?.tonProof?.proof?.payload, 'payload-123');
  assert.equal(wallet.connectItems?.tonProof?.proof?.domain.value, 'fragment.com');
  await new Promise(r => setTimeout(r, 600)); // the SDK must KEEP the connection (it drops unknown wallets)
  assert.equal(connector.connected, true, 'dApp dropped the wallet (unknown appName?)');
  ton.disconnect(9);
  await new Promise(r => setTimeout(r, 200));
  bridge.closeAllConnections(); bridge.close();
});

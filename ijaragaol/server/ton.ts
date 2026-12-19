/**
 * TON "wallet side" of TonConnect. The renter pastes the tc:// link that Fragment shows ("Copy Link");
 * this service answers it as a wallet, so the username that lives in OUR wallet appears in the renter's
 * Fragment "My Assets". The NFT itself never leaves our wallet.
 *
 * SAFETY: a tc:// link is controlled by whoever pastes it, so we never sign blindly. A transaction request is signed
 * only if auto-sign is on AND every destination address is on the admin's whitelist AND the amounts are small.
 * Everything else is logged (admin tab "TON") and declined.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Base64, SessionCrypto, hexToByteArray } from '@tonconnect/protocol';
import { mnemonicNew, mnemonicToPrivateKey, sign } from '@ton/crypto';
import { Address, beginCell, Cell, external, internal, loadStateInit, SendMode, storeMessage, storeStateInit, TonClient, WalletContractV5R1 } from '@ton/ton';
import type { Service } from './service.ts';
import { AppError } from './service.ts';

// A dApp listens only on the bridges of the wallets it lists, so the reply goes to several well-known ones
// (the payload is end-to-end encrypted for the dApp). TON_BRIDGE_URL (comma separated) overrides the list.
const BRIDGES = (process.env.TON_BRIDGE_URL || [
  'https://bridge.tonapi.io/bridge', 'https://tonconnectbridge.mytonwallet.org/bridge', 'https://connect.tonhubapi.com/tonconnect',
  'https://walletbot.me/tonconnect-bridge/bridge', 'https://tonconnect.openmask.app/bridge', 'https://ton-connect-bridge.bgwapi.io/bridge',
].join(',')).split(',').map(s => s.trim().replace(/\/$/, '')).filter(Boolean);
// dApps (Fragment) look the connected wallet up by appName in the official TonConnect wallets list and drop the
// connection if it is unknown, so the wallet must announce a listed name. TON_APP_NAME overrides it.
const APP_NAME = process.env.TON_APP_NAME || 'tonkeeper';
const API = process.env.TON_API_ENDPOINT || 'https://toncenter.com/api/v2/jsonRPC';
const MAX_TX_NANO = BigInt(Math.round(Number(process.env.TON_MAX_TX_TON || '0.5') * 1e9));
const ALLOWED_MANIFEST_HOST = /(^|\.)fragment\.com$/;

export interface ParsedLink { clientId: string; items: { name: string; payload?: string }[]; domain: string }

export function parseLink(raw: string): ParsedLink {
  const link = String(raw ?? '').trim();
  const bad = () => new AppError("Havola noto'g'ri. Fragment'dagi «Copy Link» havolasini (tc://...) qo'ying");
  if (!link || link.length > 4000) throw bad();
  let u: URL; try { u = new URL(link); } catch { throw bad(); }
  if (u.protocol !== 'tc:' && u.protocol !== 'https:') throw bad();
  const id = u.searchParams.get('id') || '', r = u.searchParams.get('r') || '';
  if (u.searchParams.get('v') !== '2' || !/^[0-9a-f]{64}$/i.test(id)) throw bad();
  let req: any; try { req = JSON.parse(r); } catch { throw bad(); }
  let mu: URL; try { mu = new URL(String(req?.manifestUrl)); } catch { throw bad(); }
  if (mu.protocol !== 'https:' || !ALLOWED_MANIFEST_HOST.test(mu.hostname) || !Array.isArray(req.items)) throw new AppError("Bu havola Fragment'dan emas. Fragment.com saytida «Connect TON» → «Copy Link» ni bosing");
  const items = req.items.filter((i: any) => i && (i.name === 'ton_addr' || i.name === 'ton_proof')).map((i: any) => ({ name: i.name, payload: typeof i.payload === 'string' ? i.payload.slice(0, 200) : undefined }));
  return { clientId: id.toLowerCase(), items, domain: mu.host };
}

/** Pure policy: may this transaction request be signed automatically? */
export function decideTx(tx: any, whitelist: string[], autosign: boolean, nowSec = Math.floor(Date.now() / 1000)): { ok: boolean; reason: string; total: bigint } {
  try {
    const msgs: any[] = tx?.messages;
    if (!Array.isArray(msgs) || msgs.length === 0 || msgs.length > 4) return { ok: false, reason: 'xabarlar soni noto\'g\'ri', total: 0n };
    let total = 0n;
    const wl = new Set(whitelist.map(a => Address.parse(a).toRawString()));
    for (const m of msgs) {
      total += BigInt(m.amount);
      if (!wl.has(Address.parse(m.address).toRawString())) return { ok: false, reason: 'manzil ruxsat ro\'yxatida yo\'q', total };
    }
    if (total > MAX_TX_NANO) return { ok: false, reason: 'summa chegaradan katta', total };
    if (tx.valid_until && Number(tx.valid_until) < nowSec) return { ok: false, reason: 'muddati o\'tgan', total };
    if (!autosign) return { ok: false, reason: 'avto-imzo o\'chiq', total };
    return { ok: true, reason: 'ok', total };
  } catch { return { ok: false, reason: 'noto\'g\'ri format', total: 0n }; }
}

interface Session { rentalId: number; crypto: SessionCrypto; clientId: string; domain: string; abort: AbortController; until: number; last: Record<string, string> }

export function makeTon(svc: Service, dataDir: string, notifyAdmin: (t: string) => void) {
  const dir = join(dataDir, 'ton'); mkdirSync(dir, { recursive: true });
  let wallet: WalletContractV5R1, secretKey: Buffer, publicKey: Buffer;
  const walletFile = join(dir, 'wallet.json');
  const fromEnv = !!process.env.TON_MNEMONIC;
  const load = async (words: string[]) => {
    const kp = await mnemonicToPrivateKey(words);
    secretKey = kp.secretKey; publicKey = kp.publicKey;
    wallet = WalletContractV5R1.create({ workchain: 0, publicKey });
  };
  const savedWords = (): string[] => process.env.TON_MNEMONIC ? process.env.TON_MNEMONIC.trim().split(/\s+/) : JSON.parse(readFileSync(walletFile, 'utf8')).mnemonic;
  const ready = (async () => {
    if (!fromEnv && !existsSync(walletFile)) writeFileSync(walletFile, JSON.stringify({ mnemonic: await mnemonicNew(24) }), { mode: 0o600 });
    await load(savedWords());
  })();
  const client = new TonClient({ endpoint: API, apiKey: process.env.TON_API_KEY });
  const sessions = new Map<number, Session>();
  const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
  const log = (rentalId: number | null, kind: string, status: string, data: unknown) =>
    svc.run('INSERT INTO ton_log(rental_id,kind,status,data,created_at) VALUES(?,?,?,?,?)', rentalId, kind, status, JSON.stringify(data).slice(0, 6000), Math.floor(Date.now() / 1000));

  /** Posts the encrypted message to every bridge; returns the hosts that accepted it (throws if none did). */
  async function send(s: Session, msg: object): Promise<string[]> {
    const enc = s.crypto.encrypt(JSON.stringify(msg), hexToByteArray(s.clientId));
    const body = Base64.encode(enc);
    const res = await Promise.allSettled(BRIDGES.map(async b => {
      const r = await fetch(`${b}/message?client_id=${s.crypto.sessionId}&to=${s.clientId}&ttl=300`, { method: 'POST', body, signal: AbortSignal.timeout(10_000) });
      if (!r.ok) throw new Error('bridge ' + r.status);
      return new URL(b).host;
    }));
    const ok = res.flatMap(r => r.status === 'fulfilled' ? [r.value] : []);
    if (!ok.length) throw new Error('bridge: ' + res.map(r => r.status === 'rejected' ? String(r.reason?.message || r.reason) : '').join('; '));
    return ok;
  }

  function connectItems(parsed: ParsedLink) {
    const addr = wallet.address;
    const out: any[] = [{
      name: 'ton_addr', address: addr.toRawString(), network: '-239', publicKey: publicKey.toString('hex'),
      walletStateInit: beginCell().store(storeStateInit(wallet.init)).endCell().toBoc().toString('base64'),
    }];
    const pr = parsed.items.find(i => i.name === 'ton_proof');
    if (pr) {
      const ts = Math.floor(Date.now() / 1000), dom = Buffer.from(parsed.domain);
      const wc = Buffer.alloc(4); wc.writeInt32BE(addr.workChain);
      const t8 = Buffer.alloc(8); t8.writeBigUInt64LE(BigInt(ts));
      const dl = Buffer.alloc(4); dl.writeUInt32LE(dom.length);
      const msg = Buffer.concat([Buffer.from('ton-proof-item-v2/'), wc, addr.hash, dl, dom, t8, Buffer.from(pr.payload || '')]);
      const full = Buffer.concat([Buffer.from([0xff, 0xff]), Buffer.from('ton-connect'), createHash('sha256').update(msg).digest()]);
      const signature = sign(createHash('sha256').update(full).digest(), secretKey).toString('base64');
      out.push({ name: 'ton_proof', proof: { timestamp: ts, domain: { lengthBytes: dom.length, value: parsed.domain }, payload: pr.payload || '', signature } });
    }
    return out;
  }

  async function signAndSend(tx: any): Promise<string> {
    const contract = client.open(wallet);
    const seqno = await contract.getSeqno();
    const transfer = wallet.createTransfer({
      seqno, secretKey, sendMode: SendMode.PAY_GAS_SEPARATELY | SendMode.IGNORE_ERRORS,
      messages: tx.messages.map((m: any) => internal({
        to: Address.parse(m.address), value: BigInt(m.amount), bounce: true,
        body: m.payload ? Cell.fromBase64(m.payload) : undefined,
        init: m.stateInit ? loadStateInit(Cell.fromBase64(m.stateInit).beginParse()) : undefined,
      })),
    });
    const boc = beginCell().store(storeMessage(external({ to: wallet.address, init: seqno === 0 ? wallet.init : undefined, body: transfer }))).endCell().toBoc();
    await client.sendFile(boc);
    return boc.toString('base64');
  }

  async function handle(s: Session, req: any) {
    if (req?.method === 'disconnect') { log(s.rentalId, 'disconnect', 'info', {}); close(s.rentalId); return; }
    if (req?.method !== 'sendTransaction') { await send(s, { error: { code: 400, message: 'Method not supported' }, id: req?.id }).catch(() => {}); return; }
    let tx: any; try { tx = JSON.parse(req.params?.[0]); } catch { tx = null; }
    const whitelist = svc.textSetting('ton_whitelist').split(/[\s,]+/).filter(Boolean);
    const d = decideTx(tx, whitelist, svc.textSetting('ton_autosign') === '1');
    const summary = { messages: (tx?.messages || []).map((m: any) => ({ address: m.address, amount: m.amount, payload: String(m.payload || '').slice(0, 300) })), reason: d.reason };
    if (!d.ok) {
      log(s.rentalId, 'tx_request', 'declined', summary);
      notifyAdmin(`⚠ TON so'rovi rad etildi (ijara #${s.rentalId}): ${d.reason}. Admin → TON bo'limida ko'ring.`);
      await send(s, { error: { code: 300, message: 'User declined the transaction' }, id: req.id }).catch(() => {});
      return;
    }
    try {
      const boc = await signAndSend(tx);
      log(s.rentalId, 'tx_request', 'signed', summary);
      await send(s, { result: boc, id: req.id });
    } catch (e: any) {
      log(s.rentalId, 'tx_request', 'error', { ...summary, error: String(e?.message || e) });
      await send(s, { error: { code: 100, message: 'Unknown error' }, id: req.id }).catch(() => {});
    }
  }

  async function listen(s: Session) { await Promise.all(BRIDGES.map(b => listenOne(s, b))); }
  async function listenOne(s: Session, bridge: string) {
    let wait = 1000;
    while (!s.abort.signal.aborted && Date.now() < s.until) {
      try {
        const res = await fetch(`${bridge}/events?client_id=${s.crypto.sessionId}${s.last[bridge] ? '&last_event_id=' + s.last[bridge] : ''}`, { headers: { accept: 'text/event-stream' }, signal: s.abort.signal });
        if (!res.ok || !res.body) throw new Error('events ' + res.status);
        wait = 1000;
        const dec = new TextDecoder(); let buf = '';
        for await (const chunk of res.body as any) {
          buf += dec.decode(chunk, { stream: true });
          let i: number;
          while ((i = buf.indexOf('\n\n')) >= 0) {
            const block = buf.slice(0, i); buf = buf.slice(i + 2);
            let data = '';
            for (const line of block.split('\n')) { if (line.startsWith('id:')) s.last[bridge] = line.slice(3).trim(); else if (line.startsWith('data:')) data += line.slice(5).trim(); }
            if (!data) continue;
            try {
              const m = JSON.parse(data);
              if (String(m.from).toLowerCase() !== s.clientId) continue;
              const req = JSON.parse(s.crypto.decrypt(Base64.decode(m.message).toUint8Array(), hexToByteArray(s.clientId)));
              await handle(s, req);
            } catch (e) { /* malformed message: ignore */ }
          }
        }
      } catch { /* reconnect */ }
      if (s.abort.signal.aborted) break;
      await sleep(wait); wait = Math.min(wait * 2, 15_000);
    }
  }

  function close(rentalId: number) { const s = sessions.get(rentalId); if (s) { s.abort.abort(); sessions.delete(rentalId); } }

  return {
    ready,
    get address() { return wallet?.address.toString({ bounceable: false }); },
    async connect(rentalId: number, link: string, hours = 24 * 31) {
      await ready;
      const parsed = parseLink(link);
      close(rentalId);
      const s: Session = { rentalId, crypto: new SessionCrypto(), clientId: parsed.clientId, domain: parsed.domain, abort: new AbortController(), until: Date.now() + hours * 3600_000, last: {} };
      sessions.set(rentalId, s);
      let okHosts: string[];
      try {
        okHosts = await send(s, { event: 'connect', id: 0, payload: { items: connectItems(parsed), device: { platform: 'linux', appName: APP_NAME, appVersion: '1.0.0', maxProtocolVersion: 2, features: [{ name: 'SendTransaction', maxMessages: 4 }] } } });
      } catch (e: any) { close(rentalId); log(rentalId, 'connect', 'error', { error: String(e?.message || e) }); throw new AppError('Ulanib bo\'lmadi. Havola eskirgan bo\'lishi mumkin: Fragment\'da yangi «Copy Link» oling'); }
      log(rentalId, 'connect', 'sent', { domain: parsed.domain, bridges: okHosts, proof: parsed.items.some(i => i.name === 'ton_proof') });
      listen(s).catch(() => {});
    },
    disconnect(rentalId: number) { const s = sessions.get(rentalId); if (!s) return; send(s, { event: 'disconnect', id: 1, payload: {} }).catch(() => {}).finally(() => close(rentalId)); },
    /** The 24 backup words (admin only, re-checked with the password in the API). */
    async words() { await ready; return savedWords(); },
    /** Replaces the wallet with a brand-new one. Caller must make sure the old wallet is empty. */
    async reset() {
      await ready;
      if (fromEnv) throw new AppError("Hamyon .env dagi TON_MNEMONIC dan olinadi, uni panel orqali almashtirib bo'lmaydi");
      [...sessions.keys()].forEach(close);
      writeFileSync(walletFile, JSON.stringify({ mnemonic: await mnemonicNew(24) }), { mode: 0o600 });
      await load(savedWords());
      log(null, 'wallet', 'reset', { address: wallet.address.toString({ bounceable: false }) });
    },
    /** Transfers an NFT (e.g. a Telegram username) owned by this wallet to `to` (TEP-62). Needs ~0.05 TON for gas. */
    async transferNft(nft: string, to: string): Promise<void> {
      await ready;
      let n: Address, dest: Address;
      try { n = Address.parse(nft); dest = Address.parse(to); } catch { throw new AppError("Manzil noto'g'ri"); }
      const bal = await this.balance();
      if (bal === null || bal < 0.06) throw new AppError('Gaz uchun hamyonda kamida 0.06 TON bo\'lishi kerak');
      const body = beginCell().storeUint(0x5fcc3d14, 32).storeUint(BigInt(Date.now()), 64).storeAddress(dest).storeAddress(dest).storeBit(0).storeCoins(0n).storeBit(0).endCell();
      const contract = client.open(wallet);
      const seqno = await contract.getSeqno();
      const transfer = wallet.createTransfer({ seqno, secretKey, sendMode: SendMode.PAY_GAS_SEPARATELY | SendMode.IGNORE_ERRORS, messages: [internal({ to: n, value: 50_000_000n, bounce: true, body })] });
      const boc = beginCell().store(storeMessage(external({ to: wallet.address, init: seqno === 0 ? wallet.init : undefined, body: transfer }))).endCell().toBoc();
      await client.sendFile(boc);
      log(null, 'wallet', 'nft-transfer', { nft: n.toString(), to: dest.toString({ bounceable: false }) });
    },
    /** Sends the whole TON balance to `to` (admin only; the API re-checks the password). */
    async withdrawAll(to: string): Promise<void> {
      await ready;
      let dest: Address; try { dest = Address.parse(to); } catch { throw new AppError("Manzil noto'g'ri"); }
      const contract = client.open(wallet);
      const seqno = await contract.getSeqno();
      const transfer = wallet.createTransfer({ seqno, secretKey, sendMode: SendMode.CARRY_ALL_REMAINING_BALANCE | SendMode.IGNORE_ERRORS, messages: [internal({ to: dest, value: 0n, bounce: false })] });
      const boc = beginCell().store(storeMessage(external({ to: wallet.address, init: seqno === 0 ? wallet.init : undefined, body: transfer }))).endCell().toBoc();
      await client.sendFile(boc);
      log(null, 'wallet', 'withdraw', { to: dest.toString({ bounceable: false }) });
    },
    /** Reads an NFT from tonapi: who owns it now and its name. Used to confirm a user really sent the item to the bot wallet. */
    async nftInfo(nft: string): Promise<{ owner: string | null; name: string }> {
      let a: Address; try { a = Address.parse(nft); } catch { throw new AppError("NFT manzili noto'g'ri"); }
      const r = await fetch(`https://tonapi.io/v2/nfts/${a.toRawString()}`, { headers: process.env.TON_API_KEY ? { authorization: 'Bearer ' + process.env.TON_API_KEY } : {}, signal: AbortSignal.timeout(10_000) }).catch(() => null);
      if (!r || r.status === 404) throw new AppError('NFT topilmadi. Manzilni tekshiring');
      if (!r.ok) throw new AppError("TON tarmog'iga ulanib bo'lmadi, birozdan so'ng urinib ko'ring", 503);
      const j: any = await r.json();
      return { owner: j.owner?.address ? Address.parse(j.owner.address).toRawString() : null, name: String(j.metadata?.name || '') };
    },
    sameAddress(a: string | undefined | null) { try { return !!a && !!wallet && Address.parse(a).toRawString() === wallet.address.toRawString(); } catch { return false; } },
    clearLog() { svc.run('DELETE FROM ton_log'); },
    async balance() { await ready; try { return Number(await client.getBalance(wallet.address)) / 1e9; } catch { return null; } },
    active: () => sessions.size,
  };
}
export type Ton = ReturnType<typeof makeTon>;

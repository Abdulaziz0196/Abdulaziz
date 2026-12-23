/**
 * TON "wallet side" of TonConnect. The renter pastes the tc:// link that Fragment shows ("Copy Link");
 * this service answers it as a wallet, so the username that lives in OUR wallet appears in the renter's
 * Fragment "My Assets". The NFT itself never leaves our wallet.
 *
 * BOXES: whoever is connected sees EVERY username of the connected wallet and can assign any of them, so each rental
 * gets its own sub-wallet (same 24 words, other subwallet number) that holds only the rented NFT. After the rental the NFT
 * moves on to a fresh box, so an old Fragment session is left looking at an empty wallet.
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
import type { WalletProof } from './fragment.ts';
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

/** NFT'ni berib yuboradigan yoki sotuvga qo'yadigan buyruqlar: manzil ruxsat ro'yxatida bo'lsa ham hech qachon imzolanmaydi. */
const NFT_OPS = new Set([0x5fcc3d14, 0x487a8e81]);
export function movesNft(tx: any): boolean {
  return (tx?.messages || []).some((m: any) => { if (!m?.payload) return false; try { const s = Cell.fromBase64(m.payload).beginParse(); return s.remainingBits >= 32 && NFT_OPS.has(s.loadUint(32)); } catch { return true; } });
}
// Faqat Telegram'ning haqiqiy kolleksiyalari: nomi o'xshash soxta NFT qabul qilinmaydi
const COLLECTIONS: Record<string, string> = { username: '0:80d78a35f955a14b679faa887ff4cd5bfc0f43b4a4eea2a7e6927f3701b273c2', number: '0:0e41dc1dc3c9067ed24248580e12b3359818d83dee0304fabcf80845eafafdb2' };
const normName = (s: string) => /^\s*\+888/.test(String(s)) ? String(s).replace(/\D/g, '') : String(s).trim().toLowerCase().replace(/^@/, '').replace(/\.t\.me$/, '');
interface Box { n: number; listing_id: number; nft: string; address: string; state: 'moving' | 'ready' | 'out'; used_by: number | null; moved_at: number }
interface BoxItem { id: number; kind: string; title: string; meta: string }
const TONAPI = process.env.TONAPI_URL || 'https://tonapi.io';

interface Session { wallet: WalletContractV5R1; rentalId: number; crypto: SessionCrypto; clientId: string; domain: string; abort: AbortController; until: number; last: Record<string, string> }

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
  const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
  const client = new TonClient({ endpoint: API, apiKey: process.env.TON_API_KEY });
  { // toncenter kalitsiz soniyasiga 1 ta so'rov beradi: so'rovlar navbat bilan ketadi, rad etilsa (429/5xx) kutib qayta uriniladi
    const http = (client as any).api, call = http.doCall.bind(http), gap = /toncenter\.com/.test(API) && !process.env.TON_API_KEY ? 1100 : 0;
    let q: Promise<unknown> = Promise.resolve();
    http.doCall = (...a: unknown[]) => {
      const run = async () => {
        for (let i = 0; ; i++) {
          try { const r = await call(...a); if (gap) await sleep(gap); return r; }
          catch (e: any) { const st = Number(e?.response?.status); if (i >= 5 || !(st === 429 || st >= 500 || /429/.test(String(e?.message)))) throw e; await sleep((gap || 50) * (i + 1)); }
        }
      };
      const p = q.then(run, run); q = p.catch(() => {}); return p;
    };
  }
  const sessions = new Map<number, Session>();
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

  function connectItems(parsed: ParsedLink, w: WalletContractV5R1) {
    const addr = w.address;
    const out: any[] = [{
      name: 'ton_addr', address: addr.toRawString(), network: '-239', publicKey: publicKey.toString('hex'),
      walletStateInit: beginCell().store(storeStateInit(w.init)).endCell().toBoc().toString('base64'),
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

  async function signAndSend(tx: any, w: WalletContractV5R1): Promise<string> {
    const contract = client.open(w);
    const seqno = await contract.getSeqno();
    const transfer = w.createTransfer({
      seqno, secretKey, sendMode: SendMode.PAY_GAS_SEPARATELY | SendMode.IGNORE_ERRORS,
      messages: tx.messages.map((m: any) => internal({
        to: Address.parse(m.address), value: BigInt(m.amount), bounce: true,
        body: m.payload ? Cell.fromBase64(m.payload) : undefined,
        init: m.stateInit ? loadStateInit(Cell.fromBase64(m.stateInit).beginParse()) : undefined,
      })),
    });
    const boc = beginCell().store(storeMessage(external({ to: w.address, init: seqno === 0 ? w.init : undefined, body: transfer }))).endCell().toBoc();
    await client.sendFile(boc);
    return boc.toString('base64');
  }

  async function handle(s: Session, req: any) {
    if (req?.method === 'disconnect') { log(s.rentalId, 'disconnect', 'info', {}); close(s.rentalId); return; }
    if (req?.method !== 'sendTransaction') { await send(s, { error: { code: 400, message: 'Method not supported' }, id: req?.id }).catch(() => {}); return; }
    let tx: any; try { tx = JSON.parse(req.params?.[0]); } catch { tx = null; }
    const whitelist = svc.textSetting('ton_whitelist').split(/[\s,]+/).filter(Boolean);
    const d = movesNft(tx) ? { ok: false, reason: 'username\'ni sotish yoki berib yuborishga urinish' } : decideTx(tx, whitelist, svc.textSetting('ton_autosign') === '1');
    const summary = { messages: (tx?.messages || []).map((m: any) => ({ address: m.address, amount: m.amount, payload: String(m.payload || '').slice(0, 300) })), reason: d.reason };
    if (!d.ok) {
      log(s.rentalId, 'tx_request', 'declined', summary);
      notifyAdmin(`⚠ TON so'rovi rad etildi (ijara #${s.rentalId}): ${d.reason}. Admin → TON bo'limida ko'ring.`);
      await send(s, { error: { code: 300, message: 'User declined the transaction' }, id: req.id }).catch(() => {});
      return;
    }
    try {
      const boc = await signAndSend(tx, s.wallet);
      log(s.rentalId, 'tx_request', 'signed', summary);
      await send(s, { result: boc, id: req.id });
    } catch (e: any) {
      log(s.rentalId, 'tx_request', 'error', { ...summary, error: String(e?.message || e) });
      await send(s, { error: { code: 100, message: 'Unknown error' }, id: req.id }).catch(() => {});
    }
  }

  // ---------- himoya qutilari: har ijaraga alohida hamyon ----------
  const nowS = () => Math.floor(Date.now() / 1000);
  const boxWallet = (n: number) => WalletContractV5R1.create({ publicKey, walletId: { networkGlobalId: -239, context: { walletVersion: 'v5r1', workchain: 0, subwalletNumber: n } } });
  const lastBox = (listingId: number) => svc.get<Box>('SELECT * FROM ton_box WHERE listing_id=? ORDER BY n DESC LIMIT 1', listingId);
  const setBox = (n: number, state: Box['state']) => svc.run('UPDATE ton_box SET state=? WHERE n=?', state, n);
  async function tonapi(path: string): Promise<any> {
    const go = (key?: string) => fetch(TONAPI + path, { headers: key ? { authorization: 'Bearer ' + key } : {}, signal: AbortSignal.timeout(10_000) }).catch(() => null);
    let r = await go(process.env.TON_API_KEY);
    if (r?.status === 401 && process.env.TON_API_KEY) r = await go(); // kalit toncenter'niki bo'lishi mumkin
    if (!r?.ok) throw new AppError("TON tarmog'iga ulanib bo'lmadi, birozdan so'ng urinib ko'ring", 503);
    return r.json();
  }
  const ownerOf = async (nft: string): Promise<string> => { const o = (await tonapi(`/v2/nfts/${nft}`)).owner?.address; return o ? Address.parse(o).toRawString() : ''; };
  /** E'londagi username NFT'sining manzili: e'lonning o'zidan, oldingi qutidan yoki asosiy hamyondan nomi bo'yicha. */
  async function findNft(l: BoxItem): Promise<string | null> {
    try { const a = JSON.parse(l.meta).nft_address; if (a) return Address.parse(a).toRawString(); } catch { /* yo'q */ }
    const b = lastBox(l.id); if (b) return b.nft;
    const j = await tonapi(`/v2/accounts/${wallet.address.toRawString()}/nfts?limit=1000`);
    const x = (j.nft_items || []).find((i: any) => i.collection?.address === COLLECTIONS[l.kind] && normName(i.metadata?.name || i.dns || '') === normName(l.title));
    return x ? Address.parse(x.address).toRawString() : null;
  }
  async function sendNft(from: WalletContractV5R1, nft: string, to: Address, excessTo: Address, value: bigint | 'all') {
    const body = beginCell().storeUint(0x5fcc3d14, 32).storeUint(BigInt(Date.now()), 64).storeAddress(to).storeAddress(excessTo).storeBit(0).storeCoins(0n).storeBit(0).endCell();
    const seqno = await client.open(from).getSeqno();
    const transfer = from.createTransfer({ seqno, secretKey, sendMode: (value === 'all' ? SendMode.CARRY_ALL_REMAINING_BALANCE : SendMode.PAY_GAS_SEPARATELY) | SendMode.IGNORE_ERRORS, messages: [internal({ to: Address.parse(nft), value: value === 'all' ? 0n : value, bounce: true, body })] });
    await client.sendFile(beginCell().store(storeMessage(external({ to: from.address, init: seqno === 0 ? from.init : undefined, body: transfer }))).endCell().toBoc());
  }
  const told = new Map<string, number>();
  const tellOnce = (key: string, t: string) => { if (nowS() - (told.get(key) || 0) > 6 * 3600) { told.set(key, nowS()); notifyAdmin(t); } };
  let refillAt = 0;
  const BOX_GAS = 150_000_000n, MOVE_WAIT = 300;
  /** Username'ni yangi, hech kim ulanmagan qutiga ko'chiradi. false = NFT bizda emas. */
  async function toFreshBox(l: BoxItem): Promise<boolean> {
    const nft = await findNft(l), owner = nft ? await ownerOf(nft) : '';
    const old = nft ? svc.all<Box>('SELECT * FROM ton_box WHERE nft=?', nft).find(b => b.address === owner) : undefined;
    const main = owner === wallet.address.toRawString();
    if (!nft || (!main && !old)) { const b = lastBox(l.id); if (b) setBox(b.n, 'out'); return false; }
    const src = old ? boxWallet(old.n) : wallet;
    const have = await client.getBalance(src.address);
    if (main && have < 250_000_000n) { tellOnce('gas', `⚠️ Username himoyasi uchun bot hamyonida TON yetmayapti (kamida 0.25 TON kerak). «${l.title}» ulanmay turibdi, hamyonni to'ldiring.`); throw new AppError("Username hozircha tayyor emas, admin xabardor qilindi. Birozdan so'ng urinib ko'ring", 503); }
    if (old && have < 40_000_000n) { // qutining gazi tugagan: asosiy hamyondan to'ldiramiz, ko'chirish keyingi urinishda
      if (nowS() - refillAt < 90) return true;
      if (await client.getBalance(wallet.address) < 250_000_000n) { tellOnce('gas', "⚠️ Bot hamyonida TON yetmayapti (kamida 0.25 TON kerak): username qutilarining gazi tugagan."); throw new AppError("Username hozircha tayyor emas, admin xabardor qilindi", 503); }
      const seqno = await client.open(wallet).getSeqno();
      await client.sendFile(beginCell().store(storeMessage(external({ to: wallet.address, body: wallet.createTransfer({ seqno, secretKey, sendMode: SendMode.PAY_GAS_SEPARATELY | SendMode.IGNORE_ERRORS, messages: [internal({ to: src.address, value: BOX_GAS, bounce: false })] }) }))).endCell().toBoc());
      refillAt = nowS();
      log(null, 'box', 'gas', { listing: l.title, box: old.n });
      return true;
    }
    const n = (svc.get<{ m: number | null }>('SELECT MAX(n) m FROM ton_box')?.m ?? 0) + 1;
    if (n > 32767) throw new AppError('Himoya qutilari tugadi');
    const dst = boxWallet(n);
    svc.run("INSERT INTO ton_box(n,listing_id,nft,address,state,moved_at) VALUES(?,?,?,?,'moving',?)", n, l.id, nft, dst.address.toRawString(), nowS());
    try { await sendNft(src, nft, dst.address, dst.address, old ? 'all' : BOX_GAS); }
    catch (e) { svc.run('UPDATE ton_box SET moved_at=0 WHERE n=?', n); throw e; } // tarmoq xatosi: keyingi urinishda egasi qayta tekshiriladi
    log(null, 'box', 'moving', { listing: l.title, box: n, from: old ? old.n : 'asosiy' });
    return true;
  }
  /** Qutini joriy holatga keltiradi: tayyor (hech kim ishlatmagan yoki shu ijaraniki) bo'lsa qaytaradi, aks holda ko'chirishni boshlaydi. */
  let lock: Promise<unknown> = Promise.resolve();
  const oneByOne = <T>(f: () => Promise<T>): Promise<T> => { const p = lock.then(f, f); lock = p.catch(() => {}); return p; };
  const ensureBox = (l: BoxItem, rentalId: number | null) => oneByOne(async (): Promise<Box | 'moving' | 'missing'> => {
    let b = lastBox(l.id);
    if (b?.state === 'moving') {
      if (await ownerOf(b.nft) === b.address) { setBox(b.n, 'ready'); log(null, 'box', 'ready', { listing: l.title, box: b.n }); b = lastBox(l.id)!; }
      else if (nowS() - b.moved_at < MOVE_WAIT) return 'moving';
    }
    if (b?.state === 'ready' && (b.used_by === null || b.used_by === rentalId)) return b;
    return await toFreshBox(l) ? 'moving' : 'missing';
  });
  async function walletForRental(rentalId: number): Promise<WalletContractV5R1> {
    const l = svc.get<BoxItem>('SELECT l.id, l.kind, l.title, l.meta FROM rentals r JOIN listings l ON l.id=r.listing_id WHERE r.id=?', rentalId);
    if (!l || !COLLECTIONS[l.kind]) return wallet;
    const b = await ensureBox(l, rentalId);
    if (b === 'moving') throw new AppError("Username siz uchun tayyorlanmoqda. 1 daqiqadan so'ng Fragment'dan yangi havola olib, qayta bosing", 409);
    if (b === 'missing') { tellOnce('miss' + l.id, `⚠️ «${l.title}» bot hamyonida topilmadi, ijarachi ulana olmadi (ijara #${rentalId}).`); throw new AppError("Username bot hamyonida topilmadi. Admin xabardor qilindi", 409); }
    svc.run('UPDATE ton_box SET used_by=? WHERE n=?', rentalId, b.n);
    skipUntil.delete(l.id);
    return boxWallet(b.n);
  }
  const skipUntil = new Map<number, number>();
  /** Har daqiqada: bo'sh turgan username'larni oldindan yangi qutiga tayyorlab qo'yadi, tugagan ijaranikini almashtiradi. */
  async function guard() {
    await ready;
    const ls = svc.all<BoxItem>("SELECT id,kind,title,meta FROM listings l WHERE kind IN ('username','number') AND status='active' AND meta LIKE '%\"auto\":true%' AND meta NOT LIKE '%\"marketapp\"%' AND NOT EXISTS (SELECT 1 FROM rentals r WHERE r.listing_id=l.id AND r.status IN ('pending','active','ended'))");
    for (const l of ls) {
      if ((skipUntil.get(l.id) || 0) > nowS()) continue;
      const b = lastBox(l.id); if (b?.state === 'ready' && b.used_by === null) continue;
      try {
        const r = await ensureBox(l, null);
        if (r === 'missing') skipUntil.set(l.id, nowS() + 600);
        if (r === 'moving') break; // bitta hamyondan ketma-ket: keyingisi keyingi daqiqada
      } catch (e: any) { skipUntil.set(l.id, nowS() + 120); log(null, 'box', 'error', { listing: l.title, error: String(e?.message || e) }); }
      await sleep(1100);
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
      const w = await walletForRental(rentalId);
      close(rentalId);
      const s: Session = { wallet: w, rentalId, crypto: new SessionCrypto(), clientId: parsed.clientId, domain: parsed.domain, abort: new AbortController(), until: Date.now() + hours * 3600_000, last: {} };
      sessions.set(rentalId, s);
      let okHosts: string[];
      try {
        okHosts = await send(s, { event: 'connect', id: 0, payload: { items: connectItems(parsed, w), device: { platform: 'linux', appName: APP_NAME, appVersion: '1.0.0', maxProtocolVersion: 2, features: [{ name: 'SendTransaction', maxMessages: 4 }] } } });
      } catch (e: any) { close(rentalId); log(rentalId, 'connect', 'error', { error: String(e?.message || e) }); throw new AppError('Ulanib bo\'lmadi. Havola eskirgan bo\'lishi mumkin: Fragment\'da yangi «Copy Link» oling'); }
      log(rentalId, 'connect', 'sent', { domain: parsed.domain, bridges: okHosts, proof: parsed.items.some(i => i.name === 'ton_proof') });
      listen(s).catch(() => {});
    },
    /** Ijarasi tugagan username turgan toza quti nomidan Fragment uchun imzo (yechish uchun). null = username hali yangi qutiga o'tmagan. */
    async proofFor(listingId: number, rentalId: number | null = null): Promise<((payload: string) => WalletProof) | null> {
      await ready;
      // Ijaradagi username (egasining o'z profilida qolib ketgan): shu ijaraning qutisi tayyorlanadi
      if (rentalId !== null) try { await walletForRental(rentalId); } catch (e) { if ((e as AppError).status === 409) return null; throw e; }
      const b = lastBox(listingId);
      if (b?.state !== 'ready' || b.used_by !== rentalId || await ownerOf(b.nft) !== b.address) return null;
      return payload => {
        const [a, p] = connectItems({ clientId: '', domain: 'fragment.com', items: [{ name: 'ton_proof', payload }] }, boxWallet(b.n));
        return { account: { address: a.address, chain: a.network, publicKey: a.publicKey, walletStateInit: a.walletStateInit }, device: { platform: 'linux', appName: APP_NAME, appVersion: '1.0.0', maxProtocolVersion: 2, features: [{ name: 'SendTransaction', maxMessages: 4 }] }, proof: p.proof };
      };
    },
    disconnect(rentalId: number) { const s = sessions.get(rentalId); if (!s) return; send(s, { event: 'disconnect', id: 1, payload: {} }).catch(() => {}).finally(() => close(rentalId)); },
    /** The 24 backup words (admin only, re-checked with the password in the API). */
    async words() { await ready; return savedWords(); },
    /** Replaces the wallet with a brand-new one. Caller must make sure the old wallet is empty. */
    async reset() {
      await ready;
      if (fromEnv) throw new AppError("Hamyon .env dagi TON_MNEMONIC dan olinadi, uni panel orqali almashtirib bo'lmaydi");
      if (svc.get("SELECT 1 FROM ton_box WHERE state!='out'")) throw new AppError("Himoya qutilarida username bor. Avval ularni chiqarib oling");
      [...sessions.keys()].forEach(close);
      writeFileSync(walletFile, JSON.stringify({ mnemonic: await mnemonicNew(24) }), { mode: 0o600 });
      await load(savedWords());
      log(null, 'wallet', 'reset', { address: wallet.address.toString({ bounceable: false }) });
    },
    /** Transfers an NFT (e.g. a Telegram username) owned by this wallet to `to` (TEP-62). Needs ~0.05 TON for gas. */
    async transferNft(nft: string, to: string): Promise<void> {
      await ready;
      let n: string, dest: Address;
      const named = svc.get<{ nft: string }>("SELECT b.nft FROM ton_box b JOIN listings l ON l.id=b.listing_id WHERE LOWER(LTRIM(l.title,'@'))=? ORDER BY b.n DESC LIMIT 1", normName(nft));
      try { n = named?.nft ?? Address.parse(nft).toRawString(); dest = Address.parse(to); } catch { throw new AppError("Manzil noto'g'ri"); }
      await oneByOne(async () => {
        const boxes = svc.all<Box>("SELECT * FROM ton_box WHERE nft=? AND state!='out'", n);
        const owner = boxes.length ? await ownerOf(n) : '', box = boxes.find(b => b.address === owner);
        if (boxes.some(b => b.state === 'moving' && nowS() - b.moved_at < MOVE_WAIT) && !box) throw new AppError("Username hozir qutiga ko'chirilmoqda. 1-2 daqiqadan so'ng urinib ko'ring", 409);
        const src = box ? boxWallet(box.n) : wallet;
        let bal: bigint | null = null; try { bal = await client.getBalance(src.address); } catch { /* quyida */ }
        if (bal === null || bal < (box ? 20_000_000n : 60_000_000n)) throw new AppError(box ? "Quti gazi yetmaydi: birozdan so'ng urinib ko'ring yoki adminga yozing" : 'Gaz uchun hamyonda kamida 0.06 TON bo\'lishi kerak');
        await sendNft(src, n, dest, box ? wallet.address : dest, box ? 'all' : 50_000_000n);
        if (box) for (const b of boxes) setBox(b.n, 'out');
        log(null, 'wallet', 'nft-transfer', { nft: n, to: dest.toString({ bounceable: false }), box: box?.n });
      });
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
    guard,
    /** Admin uchun: har username qaysi holatda */
    boxes: () => svc.all<{ title: string; state: string; used_by: number | null; address: string }>("SELECT l.title, b.state, b.used_by, b.address FROM ton_box b JOIN listings l ON l.id=b.listing_id WHERE b.state!='out' AND b.n=(SELECT MAX(n) FROM ton_box x WHERE x.listing_id=b.listing_id)"),
  };
}
export type Ton = ReturnType<typeof makeTon>;

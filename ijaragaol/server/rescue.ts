/** FAVQULODDA: server va baza yo'qolganda himoya qutilaridagi username'larni faqat 24 so'z bilan asosiy hamyonga qaytaradi.
 *  Ishga tushirish: bash deploy/qaytar.sh. So'zlar faqat xotirada turadi, hech qayerga yozilmaydi va yuborilmaydi. */
import { pathToFileURL } from 'node:url';
import { mnemonicToPrivateKey, mnemonicValidate } from '@ton/crypto';
import { Address, beginCell, external, internal, SendMode, storeMessage, TonClient, WalletContractV5R1 } from '@ton/ton';
import { makeBox, nftBody } from './box.ts';

export interface Found { n: number; name: string; nft: string; gas: bigint }
export async function rescue(words: string[], o: { log: (t: string) => void; confirm: (f: Found[], main: string) => Promise<boolean>; pause?: number }) {
  const API = process.env.TONAPI_URL || 'https://tonapi.io', pause = o.pause ?? 1500, sleep = (k = 1) => new Promise(r => setTimeout(r, pause * k));
  if (words.length !== 24 || !await mnemonicValidate(words)) throw new Error("24 ta so'z noto'g'ri. Tartibi va yozilishini tekshiring");
  const { publicKey, secretKey } = await mnemonicToPrivateKey(words);
  const main = WalletContractV5R1.create({ publicKey, workchain: 0 });
  const retry = async <T>(f: () => Promise<T>): Promise<T> => { for (let i = 0; ; i++) try { return await f(); } catch (e) { if (i >= 6) throw e; await sleep(i + 1); } };
  const api = (path: string, body?: unknown) => retry(async () => {
    const r = await fetch(API + path, { method: body ? 'POST' : 'GET', headers: body ? { 'content-type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(20_000) });
    if (!r.ok) throw new Error('tonapi ' + r.status); return r.json() as Promise<any>;
  });
  const addr = main.address.toString({ bounceable: false }); o.log(`Asosiy hamyon: ${addr}`);
  // Qutilar 1 dan boshlab ketma-ket ochiladi: 100 tadan tekshiramiz, butunlay ishlatilmagan yuztalik chiqsa tugadi
  const found: Found[] = [];
  for (let from = 1; from < 32_768; from += 100) {
    const box = new Map<string, number>(); for (let n = from; n < from + 100 && n < 32_768; n++) box.set(makeBox(publicKey, n).address.toRawString(), n);
    const used = ((await api('/v2/accounts/_bulk', { account_ids: [...box.keys()] })).accounts as any[]).filter(a => a.status !== 'nonexist');
    for (const a of used) {
      const id = Address.parse(a.address).toRawString(); await sleep();
      for (const x of (await api(`/v2/accounts/${id}/nfts?limit=100`)).nft_items || []) found.push({ n: box.get(id)!, name: x.metadata?.name || x.dns || 'NFT', nft: x.address, gas: BigInt(a.balance) });
    }
    if (!used.length) break; await sleep();
  }
  if (!found.length) { o.log("Qutilarda username yo'q: hammasi asosiy hamyonda yoki boshqa joyda."); return { found, sent: 0 }; }
  if (!await o.confirm(found, addr)) return { found, sent: 0 };
  const client = new TonClient({ endpoint: process.env.TON_API_ENDPOINT || 'https://toncenter.com/api/v2/jsonRPC', apiKey: process.env.TON_API_KEY });
  let sent = 0;
  for (const f of found) {
    if (f.gas < 20_000_000n) { o.log(`❌ ${f.name}: qutida gaz yetmaydi. Shu manzilga 0.05 TON yuborib, qayta ishga tushiring: ${makeBox(publicKey, f.n).address.toString({ bounceable: false })}`); continue; }
    try {
      const w = makeBox(publicKey, f.n), seqno = await retry(() => client.open(w).getSeqno()); await sleep();
      const body = w.createTransfer({ seqno, secretKey, sendMode: SendMode.CARRY_ALL_REMAINING_BALANCE | SendMode.IGNORE_ERRORS, messages: [internal({ to: Address.parse(f.nft), value: 0n, bounce: true, body: nftBody(main.address, main.address) })] });
      const boc = beginCell().store(storeMessage(external({ to: w.address, init: seqno === 0 ? w.init : undefined, body }))).endCell().toBoc();
      await retry(() => client.sendFile(boc)); sent++; o.log(`✅ ${f.name}: asosiy hamyonga yuborildi`); await sleep(); // seqno bir xil: takror yuborilsa ham faqat bittasi o'tadi
    } catch (e) { o.log(`❌ ${f.name}: ${(e as Error).message}. Dasturni qayta ishga tushiring`); }
  }
  return { found, sent };
}

/** Terminaldan o'qish; hide = yozilgani ekranda ko'rinmaydi */
function ask(q: string, hide = false): Promise<string> {
  process.stdout.write(q); const i = process.stdin; let s = '';
  return new Promise((ok, no) => {
    if (hide && i.isTTY) i.setRawMode(true); i.setEncoding('utf8'); i.resume();
    const on = (d: string) => { for (const c of d) {
      if (c === '\u0003') { i.setRawMode?.(false); process.exit(1); }
      if (c === '\r' || c === '\n') { i.off('data', on); if (hide && i.isTTY) i.setRawMode(false); i.pause(); if (hide) process.stdout.write('\n'); return ok(s.trim()); }
      s = c === '\u007f' ? s.slice(0, -1) : s + c;
    } };
    i.on('data', on); i.once('error', no);
  });
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const words = (await ask("24 so'zni probel bilan yozing (ekranda ko'rinmaydi), keyin Enter:\n", true)).toLowerCase().split(/\s+/);
    const r = await rescue(words, { log: t => console.log(t), confirm: async (f, main) => {
      console.log(`\nTopildi: ${f.map(x => x.name).join(', ')}\nHammasi shu hamyonga qaytadi: ${main}\nDIQQAT: ijaradagi username bo'lsa, mijoz undan uziladi.`);
      return (await ask("Rozi bo'lsangiz HA deb yozing: ")).toUpperCase() === 'HA';
    } });
    console.log(r.sent ? `\nTayyor: ${r.sent} ta. 1-2 daqiqada Tonkeeper'da ko'rinadi.` : '\nHech narsa yuborilmadi.'); process.exit(0);
  } catch (e) { console.error('XATO:', (e as Error).message); process.exit(1); }
}

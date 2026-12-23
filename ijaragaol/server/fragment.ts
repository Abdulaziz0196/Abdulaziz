/** Fragment sayti bilan ishlash: ijarasi tugagan O'ZIMIZNING username'ni profildan yechish.
 *  Saytdagi «My Assets → Assign → o'chirish» tugmasi bilan bir xil so'rov (assignToTgAccount, assign_to bo'sh). */
export interface WalletProof { account: unknown; device: unknown; proof: unknown }
const SITE = process.env.FRAGMENT_URL || 'https://fragment.com';

const plain = (t: unknown) => String(t).replace(/<[^>]+>/g, '').replace(/&#0?39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&').slice(0, 200);
/** «Assign» oynasidagi tanlovlar: kirgan akkauntning o'zi va kanallari (tashqi akkauntlar olinmaydi) */
export function assignOptions(html: string): string[] {
  const items = html.split('js-assign-account-item').slice(1).filter(x => !/^[^">]*external/.test(x));
  const tags = [...items.join('\n').matchAll(/<input\b[^>]*>/g)].map(m => m[0]).filter(t => /name="assign_to"/.test(t));
  return [...new Set(tags.map(t => t.match(/value="([^"]*)"/)?.[1] ?? '').filter(Boolean))];
}

export class Fragment {
  private jar = new Map<string, string>();
  private api = '';
  constructor(private f: typeof fetch = fetch, private pause = 2000) {}
  private async req(path: string, body?: Record<string, string>) {
    const r = await this.f(SITE + path, {
      method: body ? 'POST' : 'GET', redirect: 'manual', signal: AbortSignal.timeout(20_000),
      headers: { 'user-agent': 'Mozilla/5.0', cookie: [...this.jar].map(([k, v]) => `${k}=${v}`).join('; '), ...(body ? { 'x-requested-with': 'XMLHttpRequest', origin: SITE, referer: SITE + '/my/assets' } : {}) },
      body: body ? new URLSearchParams(body) : undefined,
    });
    for (const c of r.headers.getSetCookie()) { const p = c.split(';')[0], i = p.indexOf('='); if (i > 0) this.jar.set(p.slice(0, i), p.slice(i + 1)); }
    if (r.status >= 400) throw new Error(`Fragment ${r.status}`);
    return r;
  }
  /** Sahifadagi holat: Telegram'ga kirilganmi, qaysi hamyon ulangan */
  private async page<T = { tg: boolean; wallet: { address: string | false; ton_proof?: string }; client: number }>(path: string, pick?: (p: { html: string }) => T): Promise<T> {
    let r = await this.req(path);
    for (let i = 0; i < 3 && r.status >= 300; i++) { const to = new URL(r.headers.get('location') || '/', SITE); if (to.origin !== new URL(SITE).origin) break; r = await this.req(to.pathname + to.search); }
    const h = await r.text();
    const api = h.match(/"apiUrl":"([^"]+)"/)?.[1], w = h.match(/Wallet\.init\((\{.*?\})\)/)?.[1];
    if (!api || !w) throw new Error("Fragment sahifasi o'zgargan");
    this.api = JSON.parse(`"${api}"`);
    const wallet = JSON.parse(w) as { address: string | false; ton_proof?: string };
    if (pick) return pick({ html: h });
    return { tg: !/"unauth":true/.test(h), wallet, client: Number(h.match(/"client_id":(\d+)/)?.[1] || 0) } as T;
  }
  async call(method: string, data: Record<string, string> = {}): Promise<any> { return (await this.req(this.api, { ...data, method })).json(); }

  /** login: Telegram'ga kirish ma'lumotini beradi (support akkaunt orqali); sign: username turgan hamyon imzosi */
  async unassign(username: string, sign: (payload: string) => WalletProof, login: (clientId: number) => Promise<unknown>, still: () => boolean = () => true, me = 0) {
    const path = '/username/' + encodeURIComponent(username.toLowerCase());
    let p = await this.page(path);
    if (!p.tg) {
      const r = await this.call('logIn', { auth: Buffer.from(encodeURIComponent(JSON.stringify(await login(p.client)))).toString('base64') });
      if (r.error) throw new Error('Fragment kirish: ' + plain(r.error));
      p = await this.page(path); if (!p.tg) throw new Error("Fragment'ga Telegram bilan kirilmadi");
    }
    if (p.wallet.address) { await this.call('tonLogOut'); p = await this.page(path); }
    const s = sign(p.wallet.ton_proof || ''), body = { account: JSON.stringify(s.account), device: JSON.stringify(s.device), proof: JSON.stringify(s.proof) };
    for (let i = 0; ; i++) {
      const r = await this.call('checkTonProofAuth', body);
      if (r.verified) break;
      if (!r.pending || i >= 8) throw new Error('Fragment hamyon: ' + plain(r.error || 'tasdiqlanmadi'));
      await new Promise(x => setTimeout(x, this.pause));
    }
    const assign = async (to: string): Promise<string | null> => {
      for (let i = 0; ; i++) {
        if (!still()) throw new Error('username qayta ijaraga olindi'); // yangi ijarachinikiga tegilmaydi
        const r = await this.call('assignToTgAccount', { type: '1', username: username.toLowerCase(), assign_to: to });
        if (r.error) return plain(r.error);
        if (r.need_pay) return "to'lov so'radi, bajarilmadi";
        if (!r.waiting) return null;
        if (i >= 15) return "javobi cho'zildi";
        await new Promise(x => setTimeout(x, this.pause));
      }
    };
    try {
      // Username boshqa odamda tursa Fragment bo'sh yechishni rad etadi: avval o'zimizning support akkauntga o'tkazamiz, keyin yechamiz
      const html = await this.page('/my/assets', p => p.html), own = assignOptions(html);
      const first = await assign('');
      if (!first) return;
      if (!own.length) throw new Error(`Fragment: ${first} (akkauntlar ro'yxati bo'sh)`);
      const to = own.find(v => v.includes(String(me))) ?? own[0], second = await assign(to);
      if (second) throw new Error(`Fragment: ${second} (akkauntga o'tkazishda, ${own.length} ta variant)`);
      await assign('').catch(() => {}); // support akkauntda qolsa ham zarari yo'q: eski ijarachidan ketdi
    } finally { await this.call('tonLogOut').catch(() => {}); }
  }
}

const OAUTH = 'https://oauth.telegram.org/inapp';
/** Telegram'ning rasmiy kirish yo'li (telegram-login.js dagidek): havola → support akkaunt tasdig'i → id_token */
export async function telegramLogin(clientId: number, accept: (url: string, clientId: number) => Promise<string>, f: typeof fetch = fetch) {
  const get = async (q: Record<string, string>) => (await f(OAUTH + '?' + new URLSearchParams(q), { signal: AbortSignal.timeout(20_000) })).json() as Promise<any>;
  const { url } = await get({ scope: 'openid profile telegram:bot_access', origin: 'https://fragment.com', client_id: String(clientId), response_type: 'id_token' });
  if (!clientId || !/^tg:\/\/resolve\?domain=oauth&/.test(String(url))) throw new Error('Telegram kirish havolasi kelmadi');
  const code = new URL(await accept(url, clientId)).searchParams.get('token');
  const id = code ? (await get({ code })).result : null;
  if (typeof id !== 'string' || id.split('.').length !== 3) throw new Error('Telegram kirish tasdiqlanmadi');
  return { id_token: id, user: JSON.parse(Buffer.from(id.split('.')[1], 'base64url').toString('latin1')) };
}

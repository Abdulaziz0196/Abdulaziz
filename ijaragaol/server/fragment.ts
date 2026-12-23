/** Fragment sayti bilan ishlash: ijarasi tugagan O'ZIMIZNING username'ni profildan yechish.
 *  Saytdagi «My Assets → Assign → o'chirish» tugmasi bilan bir xil so'rov (assignToTgAccount, assign_to bo'sh). */
export interface WalletProof { account: unknown; device: unknown; proof: unknown }
const SITE = process.env.FRAGMENT_URL || 'https://fragment.com';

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
  private async page(path: string) {
    const h = await (await this.req(path)).text();
    const api = h.match(/"apiUrl":"([^"]+)"/)?.[1], w = h.match(/Wallet\.init\((\{.*?\})\)/)?.[1];
    if (!api || !w) throw new Error("Fragment sahifasi o'zgargan");
    this.api = JSON.parse(`"${api}"`);
    const wallet = JSON.parse(w) as { address: string | false; ton_proof?: string };
    return { tg: !/"unauth":true/.test(h), wallet, client: Number(h.match(/"client_id":(\d+)/)?.[1] || 0) };
  }
  async call(method: string, data: Record<string, string> = {}): Promise<any> { return (await this.req(this.api, { ...data, method })).json(); }

  /** login: Telegram'ga kirish ma'lumotini beradi (support akkaunt orqali); sign: username turgan hamyon imzosi */
  async unassign(username: string, sign: (payload: string) => WalletProof, login: (clientId: number) => Promise<unknown>, still: () => boolean = () => true) {
    const path = '/username/' + encodeURIComponent(username.toLowerCase());
    let p = await this.page(path);
    if (!p.tg) {
      const r = await this.call('logIn', { auth: Buffer.from(encodeURIComponent(JSON.stringify(await login(p.client)))).toString('base64') });
      if (r.error) throw new Error('Fragment kirish: ' + r.error);
      p = await this.page(path); if (!p.tg) throw new Error("Fragment'ga Telegram bilan kirilmadi");
    }
    if (p.wallet.address) { await this.call('tonLogOut'); p = await this.page(path); }
    const s = sign(p.wallet.ton_proof || ''), body = { account: JSON.stringify(s.account), device: JSON.stringify(s.device), proof: JSON.stringify(s.proof) };
    for (let i = 0; ; i++) {
      const r = await this.call('checkTonProofAuth', body);
      if (r.verified) break;
      if (!r.pending || i >= 8) throw new Error('Fragment hamyon: ' + (r.error || 'tasdiqlanmadi'));
      await new Promise(x => setTimeout(x, this.pause));
    }
    try {
      await this.page(path);
      for (let i = 0; ; i++) {
        if (!still()) throw new Error('username qayta ijaraga olindi'); // yangi ijarachinikiga tegilmaydi
        const r = await this.call('assignToTgAccount', { type: '1', username: username.toLowerCase(), assign_to: '' });
        if (r.error) throw new Error('Fragment: ' + r.error);
        if (r.need_pay) throw new Error("Fragment to'lov so'radi, bajarilmadi");
        if (!r.waiting) return;
        if (i >= 15) throw new Error('Fragment javobi cho\'zildi');
        await new Promise(x => setTimeout(x, this.pause));
      }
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

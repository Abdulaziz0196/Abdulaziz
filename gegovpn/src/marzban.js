'use strict';
// Marzban REST API klienti. Har bir "qurilma" = alohida Marzban foydalanuvchisi (alohida kalit).
class Marzban {
  constructor({ url, user, pass, inbounds = [], flow = 'xtls-rprx-vision', fetchImpl = fetch }) {
    this.url = (url || '').replace(/\/$/, ''); this.user = user; this.pass = pass;
    this.inbounds = inbounds; this.flow = flow; this.fetch = fetchImpl;
    this.token = null; this.tokenAt = 0;
  }
  async auth(force) {
    if (!this.url) throw new Error('Marzban ulanmagan (MARZBAN_URL bo\'sh): VPN serveri hali yo\'q');
    if (!force && this.token && Date.now() - this.tokenAt < 30 * 60e3) return this.token;
    const r = await this.fetch(`${this.url}/api/admin/token`, {
      method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ username: this.user, password: this.pass }) });
    if (!r.ok) throw new Error(`Marzban login ${r.status}`);
    this.token = (await r.json()).access_token; this.tokenAt = Date.now();
    return this.token;
  }
  async req(method, p, body, retry = true) {
    const r = await this.fetch(this.url + p, { method,
      headers: { authorization: `Bearer ${await this.auth()}`, 'content-type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined });
    if (r.status === 401 && retry) { await this.auth(true); return this.req(method, p, body, false); }
    return r;
  }
  absUrl(u) { return !u ? u : /^https?:/.test(u) ? u : this.url + u; }
  // Foydalanuvchini yaratadi yoki muddatini yangilaydi. expire = unix sekund.
  async upsert(username, expire) {
    const payload = { expire, status: 'active', data_limit: 0 };
    let r = await this.req('PUT', `/api/user/${encodeURIComponent(username)}`, payload);
    if (r.status === 404) {
      const create = { username, expire, status: 'active', data_limit: 0,
        proxies: { vless: this.flow ? { flow: this.flow } : {} } };
      if (this.inbounds.length) create.inbounds = { vless: this.inbounds };
      r = await this.req('POST', '/api/user', create);
    }
    if (!r.ok) throw new Error(`Marzban upsert ${username}: ${r.status} ${await r.text()}`);
    const u = await r.json();
    return this.absUrl(u.subscription_url);
  }
  async remove(username) {
    const r = await this.req('DELETE', `/api/user/${encodeURIComponent(username)}`);
    if (!r.ok && r.status !== 404) throw new Error(`Marzban delete ${username}: ${r.status}`);
  }
}
module.exports = { Marzban };

declare global { interface Window { Telegram?: { WebApp?: any } } }
export const tg = window.Telegram?.WebApp;

export class ApiError extends Error { constructor(m: string, public status: number) { super(m); } }

let adminToken = sessionStorage.getItem('adminToken') || '';
export const setAdminToken = (t: string) => { adminToken = t; t ? sessionStorage.setItem('adminToken', t) : sessionStorage.removeItem('adminToken'); };
export const hasAdminToken = () => !!adminToken;

export async function api<T = any>(path: string, opts: { method?: string; body?: unknown; admin?: boolean } = {}): Promise<T> {
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  if (opts.admin) headers.authorization = 'Bearer ' + adminToken;
  else if (tg?.initData) headers['x-init-data'] = tg.initData;
  else headers['x-dev-user'] = new URLSearchParams(location.search).get('as') || '1000'; // only honoured when server runs with DEV_MODE=1
  const r = await fetch('/api' + path, { method: opts.method || (opts.body ? 'POST' : 'GET'), headers, body: opts.body ? JSON.stringify(opts.body) : undefined });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) {
    if (opts.admin && r.status === 401) setAdminToken('');
    throw new ApiError(data.error || 'Xatolik', r.status);
  }
  return data;
}

export const som = (n: number) => new Intl.NumberFormat('fr-FR').format(Math.round(n)).replace(/ | /g, ' ') + " so'm";

const p2 = (n: number) => String(n).padStart(2, '0');
export const fmtDate = (t: number | null) => { if (!t) return ''; const d = new Date(t * 1000); return `${p2(d.getDate())}.${p2(d.getMonth() + 1)} ${p2(d.getHours())}:${p2(d.getMinutes())}`; };

import type { Service } from './service.ts';

/** Har bir SAVDO (balans to'ldirish emas) haqida egasiga bir marta xabar: kim, nima, qancha to'ladi, bizga qancha qoldi. */
export function makeSaleTell(svc: Service, tell: (t: string) => void, clock = () => Math.floor(Date.now() / 1000)) {
  const first = !svc.get("SELECT 1 FROM sqlite_master WHERE name='sale_told'");
  svc.run('CREATE TABLE IF NOT EXISTS sale_told(k TEXT PRIMARY KEY, at INTEGER NOT NULL)');
  const som = (n: number) => `${n < 0 ? '−' : ''}${String(Math.abs(Math.round(n))).replace(/\B(?=(\d{3})+$)/g, ' ')} so'm`;
  const DAYS = 30 * 86400;
  type D = ReturnType<Service['deals']>[number];
  const key = (d: D) => `${d.rental ? 'r' : d.cat === 'Pro obuna' ? 'p' : 'o'}${d.id}_${d.created_at}`; // statistika tozalansa id qayta ishlatiladi
  const mark = (d: D) => svc.run('INSERT OR IGNORE INTO sale_told(k,at) VALUES(?,?)', key(d), clock()).changes > 0;
  if (first) svc.deals(0).forEach(mark); // eski savdolar uchun xabar yog'ilmasin
  function tick() {
    const now = clock();
    for (const d of svc.deals(now - DAYS).reverse()) {
      if (d.rental && d.unknown && now - d.created_at < 120) continue; // tannarxi hozir yoziladi
      if (!mark(d)) continue;
      const u = svc.user(d.user_id);
      tell(`🛒 Sotildi: ${d.title}${d.days ? ` (${d.days} kun)` : ''}\n👤 ${u?.first_name || 'Mijoz'}${u?.username ? ' @' + u.username : ''} (${d.user_id})\n💰 ${d.free ? 'Coin evaziga, tekin' : `To'ladi: ${som(d.total)}`}\n📈 ${d.unknown ? "Foyda: tannarxi yozilmagan" : `Bizga qoldi: ${som(d.profit)}`}`);
    }
    svc.run('DELETE FROM sale_told WHERE at<?', now - 2 * DAYS);
  }
  return { tick };
}

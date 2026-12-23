/** Dollar, yevro, rubl, tenge kursi: Markaziy bankdan (kuniga bir marta o'zgaradi). Admin yozgan kurs undan past bo'lsa, bank kursi ishlatiladi */
import type { Service } from './service.ts';

const OK: Record<string, [number, number]> = { USD: [5000, 50_000], EUR: [5000, 60_000], RUB: [20, 2000], KZT: [5, 200] };

export function makeRates(svc: Service, fetcher: typeof fetch = fetch) {
  const put = (k: string, v: number) => svc.run('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', k, String(v));
  return async (): Promise<number> => {
    const r = await fetcher('https://cbu.uz/uz/arkhiv-kursov-valyut/json/', { signal: AbortSignal.timeout(10_000) }), j: any = await r.json();
    let n = 0;
    for (const x of Array.isArray(j) ? j : []) {
      const lim = OK[x?.Ccy], v = Number(x?.Rate) / (Number(x?.Nominal) || 1); if (!lim || !(v > lim[0] && v < lim[1])) continue;
      put(`auto_${x.Ccy}`, v); if (x.Ccy === 'RUB') put('rub_som_auto', v); n++;
    }
    return n;
  };
}

/** TON yoki Stars narxi uzoq kelmasa adminga bir marta aytadi, tiklansa yana kuzatadi */
export function rateWatch(alert: (t: string) => void) {
  const said = new Set<string>();
  return (name: string, ageMs: number, limitMs = 1800_000) => {
    if (ageMs < limitMs) { said.delete(name); return; }
    if (said.has(name)) return; said.add(name);
    alert(`⚠️ ${name} 30 daqiqadan beri yangilanmayapti. Tiklanguncha Stars, Premium va oddiy sovg'a sotilmaydi, zarar bo'lmasin. Ijara oxirgi ma'lum kursda davom etadi.`);
  };
}

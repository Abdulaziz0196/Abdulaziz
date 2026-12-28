import type { Hub } from './account.ts';
import type { Media } from './actions.ts';
import type { Support } from './ai.ts';
import type { Service } from './service.ts';

/** Botda yo'q odamga ega buyrug'i bilan support akkauntdan yozish. Notanishlarga ko'p yozilsa Telegram akkauntni cheklaydi, shuning uchun kunlik chegara. */
export const COLD_DAY = 10;
export type Cold = (who: string, text: string, admin: number, m?: Media | null) => string;
export function makeCold(svc: Service, s: Pick<Support, 'add'>, hub: Pick<Hub, 'push' | 'online'>, later: (admin: number, t: string) => void, clock = () => Math.floor(Date.now() / 1000)): Cold {
  const put = (k: string, v: string) => svc.run('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', k, v);
  const day = () => Math.floor((clock() + 5 * 3600) / 86400);
  return (who, text, admin, m) => {
    if (!hub.online()) throw new Error('support akkaunt ulanmagan');
    if (svc.setting('cold_pause', 0) > clock()) throw new Error("Telegram notanishlarga yozishni vaqtincha cheklagan, ertaga urinib ko'ring");
    const n = svc.setting('cold_d', 0) === day() ? svc.setting('cold_n', 0) : 0;
    if (n >= COLD_DAY) throw new Error(`bugun botda yo'q ${COLD_DAY} kishiga yozildi, akkaunt bloklanmasligi uchun qolgani ertaga`);
    put('cold_d', String(day())); put('cold_n', String(n + 1));
    hub.push('cold', { who, text, ...(m ? { from: admin, msg: m.id } : {}) }).then((r: any) => {
      const uid = Number(r.uid), body = (m ? `🖼 ${m.kind}${text ? ': ' : ''}` : '') + text;
      if (svc.user(uid)) s.add(uid, body, { admin: true, human: true }); else if (uid > 0) put(`cold_${uid}`, body);
      later(admin, `✅ ${String(r.name || who).slice(0, 60)}${r.username ? ' @' + r.username : ''} ga yetib bordi.`);
    }).catch(e => {
      const x = (e as Error).message;
      if (/PeerFlood|FloodWait/i.test(x)) put('cold_pause', String(clock() + Math.min(86400, Number(x.match(/(\d+) seconds/)?.[1] || 86400))));
      later(admin, `❌ ${who} ga ketmadi: ${/PeerFlood|FloodWait/i.test(x) ? 'Telegram notanishlarga yozishni vaqtincha chekladi' : /PRIVACY|premium/i.test(x) ? "u begonalar yozishini yopib qo'ygan" : x.replace(/^ValueError: /, '')}.`);
    });
    return 'yuborilyapti, yetib borsa aytaman';
  };
}
/** Notanish odam javob yozdi: unga oldin nima yozilgani suhbatga qo'yiladi, AI bilib gaplashsin */
export function coldBack(svc: Service, s: Pick<Support, 'add'>, uid: number) {
  const t = svc.textSetting(`cold_${uid}`); if (!t) return;
  svc.run('DELETE FROM settings WHERE key=?', `cold_${uid}`); s.add(uid, t, { admin: true, human: true });
}

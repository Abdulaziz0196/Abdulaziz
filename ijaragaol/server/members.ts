/** Kim haqiqiy mijoz: majburiy kanalga a'zo bo'lganlar. Faqat Start bosib qo'yganlar statistikada alohida sanaladi.
 *  Ilovaga kirganda darhol yoziladi (api.ts missing), bu esa qolganlarni fon rejimida tekshiradi: eskilarini ham. Kanaldan chiqib ketgan odam mijozligicha qoladi, faqat «chiqib ketgan» deb belgilanadi */
import type { Service } from './service.ts';

export const channelsOf = (svc: Service) => svc.textSetting('required_channels').split(/[\s,]+/).map(c => c.trim()).filter(Boolean).map(c => (c.startsWith('@') ? c : '@' + c));
/** Telegram «bunday odam kanalda yo'q» desa: a'zo emas. Boshqa xato (tarmoq, bot admin emas) = noma'lum */
export const notThere = (e: unknown) => /user not found|member not found|PARTICIPANT_ID_INVALID|USER_ID_INVALID/i.test(String((e as any)?.description || (e as any)?.message || e));

export function makeMembers(svc: Service, isMember: (uid: number, chat: string) => Promise<boolean>, clock = () => Math.floor(Date.now() / 1000), batch = 15) {
  let busy = false;
  return async function tick(): Promise<number> {
    const list = channelsOf(svc); if (busy || !list.length) return 0; busy = true;
    try {
      const rows = svc.all<{ id: number }>('SELECT id FROM users WHERE member_at<? ORDER BY member_at, last_seen DESC LIMIT ?', clock() - 86400, batch); let n = 0;
      for (const u of rows) {
        let ok = true;
        try { for (const c of list) if (!(await isMember(u.id, c).catch(e => { if (notThere(e)) return false; throw e; }))) { ok = false; break; } }
        catch { break; } // kanal tekshirilmayapti: hech kimni «a'zo emas» deb yozmaymiz, keyinroq qayta urinamiz
        svc.setMember(u.id, ok, clock()); n++;
      }
      return n;
    } finally { busy = false; }
  };
}

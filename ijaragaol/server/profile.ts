import type { Bot } from 'grammy';
import type { Service } from './service.ts';

export interface ProfileInfo { username: string | null; name: string; bio: string; opens: boolean }
/** Adminga mijoz profilini yuboradi: rasm, ism, bio va bosiladigan havola. Username endi paydo bo'lgan bo'lsa bazani ham yangilaydi.
 *  opens=false: mijoz profilini yopgan yoki Telegram havola bermadi (faqat chat orqali yozish mumkin) */
export function makeProfileSender(bot: Bot, svc: Service, admins: number[]) {
  return async (uid: number): Promise<ProfileInfo> => {
    const u = svc.user(uid)!, api = bot.api as any;
    const [c, ph] = await Promise.all([api.getChat(uid).catch(() => null), api.getUserProfilePhotos(uid, { limit: 1 }).catch(() => null)]);
    const name = ([c?.first_name, c?.last_name].filter(Boolean).join(' ') || String(u.first_name || '') || 'Mijoz').slice(0, 60), username: string | null = c ? c.username ?? null : u.username, bio = String(c?.bio || '').slice(0, 300);
    if (username && username !== u.username) svc.run('UPDATE users SET username=? WHERE id=?', username, uid);
    if (username) return { username, name, bio, opens: true };
    const head = '👤 Profilini ochish uchun ismini bosing: ', text = `${head}${name}\nID ${uid}${bio ? `\nBio: ${bio}` : ''}`;
    const entities = [{ type: 'text_mention', offset: head.length, length: name.length, user: { id: uid, is_bot: false, first_name: name } }], pic = ph?.photos?.[0]?.at(-1)?.file_id;
    const one = async (a: number) => {
      const go = (kb: boolean, img: boolean) => { const o = kb ? { reply_markup: { inline_keyboard: [[{ text: '👤 Profilni ochish', url: `tg://user?id=${uid}` }]] } } : {}; return img ? api.sendPhoto(a, pic, { ...o, caption: text, caption_entities: entities }) : api.sendMessage(a, text, { ...o, entities }); };
      // Mijoz profilini yopgan bo'lsa Telegram tugmani rad etadi (BUTTON_USER_PRIVACY_RESTRICTED): tugmasiz, keyin rasmsiz yuboramiz
      for (const [kb, img] of [[true, !!pic], [false, !!pic], [false, false]] as [boolean, boolean][]) {
        try { const m = await go(kb, img); return kb || [...(m?.entities || []), ...(m?.caption_entities || [])].some((e: any) => e.type === 'text_mention'); } catch (e: any) { if (/blocked|chat not found/i.test(String(e?.message))) throw e; }
      }
      throw new Error('yuborilmadi');
    };
    const r = await Promise.allSettled(admins.map(one)), ok = r.filter(x => x.status === 'fulfilled') as PromiseFulfilledResult<boolean>[];
    if (!ok.length) throw new Error('yuborilmadi');
    return { username: null, name, bio, opens: ok.some(x => x.value) };
  };
}

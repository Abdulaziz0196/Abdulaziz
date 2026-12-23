import { config } from './config.ts';
import type { Service } from './service.ts';
import type { AccError, Hub } from './account.ts';

/**
 * Support akkaunt turgan guruhlar va reklama. Reklama faqat egasi RUXSAT bergan guruhga ketadi (ads=1).
 * Akkaunt bloklanmasligi uchun: har 5 daqiqada ko'pi bilan 2 ta guruh, bitta guruhga soatiga ko'pi bilan 1 marta (sozlanadi, eng kami 30 daqiqa).
 * Notanish odamlarga shaxsiy xabar yuborish ataylab yo'q.
 */
export interface Group { id: number; title: string; ads: number; last_at: number; sent: number; err: string }
const EVERY = 300, PER = 2;
export const LINK = /(?:https?:\/\/)?t\.me\/(?:\+[\w-]{6,40}|joinchat\/[\w-]{6,40}|[A-Za-z]\w{3,31})(?=$|[\s,.!?/])|@[A-Za-z]\w{3,31}/;

export function makeGroups(svc: Service, hub: Hub, alert: (t: string) => void, clock = () => Math.floor(Date.now() / 1000)) {
  const put = (k: string, v: string | number) => svc.run('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', k, String(v));
  const list = () => svc.all<Group>('SELECT * FROM ad_groups ORDER BY ads DESC, title LIMIT 200');
  const save = (g: { id: number; title: string }) => svc.run('INSERT INTO ad_groups(id,title) VALUES(?,?) ON CONFLICT(id) DO UPDATE SET title=excluded.title', Number(g.id), String(g.title || 'Guruh').replace(/\s+/g, ' ').slice(0, 80));
  const gap = () => Math.max(30, svc.setting('ad_gap', 60)) * 60;
  const url = () => `https://t.me/${config.botUsername}`;
  const som = (n: number) => String(n).replace(/\B(?=(\d{3})+$)/g, ' ') + " so'm";
  /** Matnlar navbat bilan: egasi yozgani bo'lsa faqat o'sha, bo'lmasa bot haqida va (ketayotgan bo'lsa) konkurs haqida */
  function texts(): string[] {
    const own = svc.textSetting('ad_text').trim(); if (own) return [own];
    const t = [`🔥 IJARAGA OL: Telegram username, NFT gift va +888 raqamlarni kunlik ijaraga oling!\n\n⭐ Stars, Premium va gift ham bor\n⚡ To'lov va topshirish avtomatik\n\n👉 ${url()}`];
    const c = svc.nyCfg();
    if (svc.nyVisible() && !svc.nyContest().ended) t.push(`🎄 YANGI YIL KONKURSI boshlandi!\n\n🥇 ${som(c.cash[0])}\n🥈 ${som(c.cash[1])}\n🥉 ${som(c.cash[2])}\n🎁 Yana ${c.gifts} kishiga NFT gift 30 kunga bepul\n\nShartlari botda, «Top» bo'limida 👉 ${url()}`);
    return t;
  }
  async function sync() { if (!hub.online()) return; const r = await hub.push('groups', {}); for (const g of r.groups || []) save(g); }
  /** Qo'shilish navbati: Telegram «kuting» desa yoki bir nechta havola birga kelsa, o'zi vaqtida qo'shiladi (server yonib-o'chsa ham saqlanadi) */
  interface Wait { link: string; admin: number }
  const queue = (): Wait[] => { try { return JSON.parse(svc.textSetting('join_q') || '[]'); } catch { return []; } };
  const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
  const mins = (s: number) => `${Math.max(1, Math.ceil(s / 60))} daqiqa`;
  const enqueue = (link: string, admin: number) => { const q = queue(); if (!q.some(x => same(x.link, link))) put('join_q', JSON.stringify([...q, { link, admin }].slice(0, 30))); };
  const used = () => { const [d, n] = svc.textSetting('join_day').split('|').map(Number); return d === Math.floor(clock() / 86400) ? n : 0; };
  async function join(link: string, admin = 0): Promise<string> {
    const left = svc.setting('join_at', 0) - clock();
    if (left > 0) { enqueue(link, admin); return `${link} navbatda: taxminan ${mins(left)}dan keyin o'zim qo'shilaman, sizga yozaman`; }
    if (used() >= 15) { put('join_at', (Math.floor(clock() / 86400) + 1) * 86400); enqueue(link, admin); return `bugun 15 ta guruhga qo'shildim, ko'pi akkauntga xavfli. ${link} ga ertaga o'zim qo'shilaman`; }
    put('join_at', clock() + 50); // ketma-ket qo'shilish cheklovga olib keladi: orasida kamida 50 soniya
    try {
      const r = await hub.push('join', { link }); put('join_day', `${Math.floor(clock() / 86400)}|${used() + 1}`);
      if (r.wait) return `${link}: so'rov yuborildi, guruh admini qabul qilishi kerak`;
      save(r as any); return `«${r.title}» ga qo'shildim`;
    } catch (e) {
      const m = (e as AccError).message, sec = Number(m.match(/wait of (\d+) seconds/i)?.[1] || 0); if (!sec) throw e;
      put('join_at', clock() + sec + 15); enqueue(link, admin); return `Telegram ${mins(sec)} kutishni so'radi. ${link} ga keyin o'zim qo'shilaman, sizga yozaman`;
    }
  }
  /** Har daqiqada navbatdagi bitta havola */
  let joining = false;
  async function flush(tell: (admin: number, t: string) => void) {
    if (joining || !hub.online() || svc.setting('join_at', 0) > clock()) return; const [w, ...rest] = queue(); if (!w) return;
    joining = true; put('join_q', JSON.stringify(rest));
    try { const t = await join(w.link, w.admin); if (!queue().some(x => same(x.link, w.link))) tell(w.admin, '✅ ' + t); } // yana kutish kerak bo'lsa jim turadi
    catch (e) { tell(w.admin, `❌ ${w.link} ga qo'shila olmadim: ${(e as Error).message}`); } finally { joining = false; }
  }
  const FLOOD = /PeerFlood|UserRestricted/i, SLOW = /FloodWait|SlowMode/i, GONE = /Forbidden|Banned|Private|AdminRequired|ValueError|Kicked|Deactivated|Restricted/i;
  async function post(g: Group, text: string, media?: { from: number; msg: number }) {
    svc.run('UPDATE ad_groups SET last_at=? WHERE id=?', clock(), g.id); // avval vaqt yoziladi: xatoda ham ikki marta ketmaydi
    try { await hub.push(media ? 'media' : 'post', { chat: g.id, text, ...media }); svc.run("UPDATE ad_groups SET sent=sent+1, err='' WHERE id=?", g.id); }
    catch (e) {
      const m = (e as AccError).message; svc.run('UPDATE ad_groups SET err=? WHERE id=?', m.slice(0, 200), g.id);
      if (FLOOD.test(m)) { put('ad_pause', clock() + 86400); alert("⚠️ Telegram support akkauntni spam uchun cheklay boshladi. Reklamani 24 soatga to'xtatdim, akkaunt bloklanmasin."); }
      else if (!SLOW.test(m) && GONE.test(m)) { svc.run('UPDATE ad_groups SET ads=0 WHERE id=?', g.id); alert(`ℹ️ «${g.title}» guruhida yozish taqiqlangan ekan, u yerda reklamani o'chirdim.`); }
      throw e;
    }
  }
  let busy = false;
  async function tick() {
    if (busy || !hub.online() || svc.setting('ad_pause', 0) > clock() || clock() - svc.setting('ad_last', 0) < EVERY) return;
    const gs = svc.all<Group>('SELECT * FROM ad_groups WHERE ads=1 AND last_at<=? ORDER BY last_at, id LIMIT ?', clock() - gap(), PER); if (!gs.length) return;
    busy = true; put('ad_last', clock());
    try { for (const g of gs) { if (svc.setting('ad_pause', 0) > clock()) break; const t = texts(); await post(g, t[g.sent % t.length]).catch(e => console.error('reklama', g.title, (e as Error).message)); } } finally { busy = false; }
  }
  const setAds = (id: number, on: boolean) => svc.run('UPDATE ad_groups SET ads=? WHERE id=?', on ? 1 : 0, id);
  const facts = () => { const l = list(); return `GURUHLAR (support akkaunt a'zo): ${l.slice(0, 40).map((g, i) => `${i + 1}) «${g.title}» reklama ${g.ads ? `yoqilgan, ${g.sent} marta ketgan` : "o'chiq"}`).join('; ') || "yo'q"}`; };
  return { list, texts, sync, join, flush, post, tick, setAds, facts, gap };
}
export type Groups = ReturnType<typeof makeGroups>;

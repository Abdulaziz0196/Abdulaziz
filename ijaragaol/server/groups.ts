import { config } from './config.ts';
import type { Service } from './service.ts';
import type { AccError, Hub } from './account.ts';

/**
 * Support akkaunt turgan guruhlar va reklama. Reklama faqat egasi RUXSAT bergan guruhga ketadi (ads=1).
 * Akkaunt bloklanmasligi uchun: har 5 daqiqada ko'pi bilan 3 ta guruh, bitta guruhga odatda soatiga 1 marta (egasi 5 daqiqagacha tushira oladi).
 * Guruh sekin rejimda yoki Telegram kutishni so'rasa, o'shancha kutiladi; spam belgisi chiqsa 24 soat to'xtaydi.
 * Notanish odamlarga shaxsiy xabar yuborish ataylab yo'q.
 */
export interface Group { id: number; title: string; username: string; ads: number; last_at: number; sent: number; err: string }
/** Reklama uchun kanal posti: username yoki kanal ID, post raqami; uid/msg = egasi support akkauntga tashlagan nusxasi */
export interface Post { ch?: number; username?: string; post: number; uid?: number; msg?: number; title?: string }
export const POST = /(?:https?:\/\/)?t\.me\/(?:c\/(\d{5,15})|([A-Za-z]\w{3,31}))\/(\d{1,10})(?:\?\w+)?/g;
export const postsIn = (t: string): Post[] => [...t.matchAll(POST)].map(m => m[1] ? { ch: Number('-100' + m[1]), post: Number(m[3]) } : { username: m[2], post: Number(m[3]) });
const EVERY = 300, PER = 3, SLACK = 30; // SLACK: tekshiruv har daqiqada, 5 daqiqa 6 ga aylanmasin
export const GAP_MIN = 5;
export const LINK = /(?:https?:\/\/)?t\.me\/(?:\+[\w-]{6,40}|joinchat\/[\w-]{6,40}|[A-Za-z]\w{3,31})(?=$|[\s,.!?/»)"'])|@[A-Za-z]\w{3,31}/;

export function makeGroups(svc: Service, hub: Hub, alert: (t: string) => void, clock = () => Math.floor(Date.now() / 1000)) {
  const put = (k: string, v: string | number) => svc.run('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', k, String(v));
  const list = () => svc.all<Group>('SELECT * FROM ad_groups ORDER BY ads DESC, title LIMIT 200');
  const save = (g: { id: number; title: string; username?: string }) => svc.run("INSERT INTO ad_groups(id,title,username) VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET title=excluded.title, username=CASE WHEN excluded.username='' THEN username ELSE excluded.username END", Number(g.id), String(g.title || 'Guruh').replace(/\s+/g, ' ').slice(0, 80), String(g.username || '').slice(0, 40));
  /** Havoladagi ochiq guruh nomi; maxfiy (+...) havolada yo'q */
  const nameOf = (l: string) => /\/\+|joinchat/.test(l) ? '' : l.replace(/^.*\/|^@/, '').toLowerCase();
  const byLink = (l: string) => { const n = nameOf(l); return n ? list().find(g => g.username.toLowerCase() === n) : undefined; };
  const gap = () => Math.max(GAP_MIN, svc.setting('ad_gap', 60)) * 60;
  const setGap = (m: number) => put('ad_gap', m);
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
  let synced = 0;
  async function sync(ms = 60_000) { if (!hub.online()) return; const r = await hub.push('groups', {}, ms); for (const g of r.groups || []) save(g); synced = clock(); }
  /** Ega guruh haqida gapirsa: qo'lda qo'shilgan guruhlar ham darhol ko'rinsin */
  const fresh = async () => { if (clock() - synced > 20) await sync(8000).catch(e => console.error('guruhlar', (e as Error).message)); };
  /** Qo'shilish navbati: Telegram «kuting» desa yoki bir nechta havola birga kelsa, o'zi vaqtida qo'shiladi (server yonib-o'chsa ham saqlanadi) */
  interface Wait { link: string; admin: number; ads?: boolean }
  const queue = (): Wait[] => { try { return JSON.parse(svc.textSetting('join_q') || '[]'); } catch { return []; } };
  const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
  const mins = (s: number) => `${Math.max(1, Math.ceil(s / 60))} daqiqa`;
  const enqueue = (link: string, admin: number, ads: boolean) => { const q = queue(); if (!q.some(x => same(x.link, link))) put('join_q', JSON.stringify([...q, { link, admin, ads }].slice(0, 30))); };
  const used = () => { const [d, n] = svc.textSetting('join_day').split('|').map(Number); return d === Math.floor(clock() / 86400) ? n : 0; };
  async function join(link: string, admin = 0, ads = false): Promise<string> {
    const left = svc.setting('join_at', 0) - clock();
    if (left > 0) { enqueue(link, admin, ads); return `${link} navbatda: taxminan ${mins(left)}dan keyin o'zim qo'shilaman, sizga yozaman`; }
    if (used() >= 15) { put('join_at', (Math.floor(clock() / 86400) + 1) * 86400); enqueue(link, admin, ads); return `bugun 15 ta guruhga qo'shildim, ko'pi akkauntga xavfli. ${link} ga ertaga o'zim qo'shilaman`; }
    put('join_at', clock() + 50); // ketma-ket qo'shilish cheklovga olib keladi: orasida kamida 50 soniya
    try {
      const r = await hub.push('join', { link }); put('join_day', `${Math.floor(clock() / 86400)}|${used() + 1}`);
      if (r.wait) return `${link}: so'rov yuborildi, guruh admini qabul qilishi kerak`;
      save({ ...(r as any), username: (r as any).username || nameOf(link) }); if (ads) setAds(Number(r.id), true); return ads ? `«${r.title}» da reklama yoqildi, guruhga qo'shildim` : `«${r.title}» ga qo'shildim`;
    } catch (e) {
      const m = (e as AccError).message, sec = Number(m.match(/wait of (\d+) seconds/i)?.[1] || 0); if (!sec) throw e;
      put('join_at', clock() + sec + 15); enqueue(link, admin, ads); return `Telegram ${mins(sec)} kutishni so'radi. ${link} ga keyin o'zim qo'shilaman, sizga yozaman`;
    }
  }
  /** Har daqiqada navbatdagi bitta havola */
  let joining = false;
  async function flush(tell: (admin: number, t: string) => void) {
    if (joining || !hub.online() || svc.setting('join_at', 0) > clock()) return; const [w, ...rest] = queue(); if (!w) return;
    joining = true; put('join_q', JSON.stringify(rest));
    try { const t = await join(w.link, w.admin, w.ads); if (!queue().some(x => same(x.link, w.link))) tell(w.admin, '✅ ' + t); } // yana kutish kerak bo'lsa jim turadi
    catch (e) { tell(w.admin, `❌ ${w.link} ga qo'shila olmadim: ${(e as Error).message}`); } finally { joining = false; }
  }
  const FLOOD = /PeerFlood|UserRestricted/i, SLOW = /FloodWait|SlowMode/i, GONE = /Forbidden|Banned|Private|AdminRequired|ValueError|Kicked|Deactivated|Restricted/i;
  const DROP = /post topilmadi|MessageIdInvalid|ForwardsRestricted/i, NOMEDIA = /ChatSend\w*Forbidden/i;
  const posts = (): Post[] => { try { return JSON.parse(svc.textSetting('ad_posts') || '[]'); } catch { return []; } };
  const setPosts = (p: Post[]) => put('ad_posts', p.length ? JSON.stringify(p.slice(0, 10)) : '');
  const post = (g: Group, text: string, media?: { from: number; msg: number }) => out(g, media ? 'media' : 'post', { text, ...media });
  /** Kanal posti o'chirilgan bo'lsa ro'yxatdan olinadi; guruhda rasm taqiqlangan bo'lsa oddiy matn ketadi */
  async function forward(g: Group, p: Post) {
    try { await out(g, 'forward', { ...p }); }
    catch (e) {
      const m = (e as Error).message;
      if (DROP.test(m)) { setPosts(posts().filter(x => JSON.stringify(x) !== JSON.stringify(p))); alert(`ℹ️ Reklama posti #${p.post} ${/Restricted/i.test(m) ? "kanalda forvard taqiqlangani uchun ketmadi" : 'topilmadi'}, uni reklamadan oldim.${posts().length ? '' : ' Endi oddiy matn ketadi.'}`); }
      else if (NOMEDIA.test(m)) return post(g, texts()[0]);
      throw e;
    }
  }
  async function out(g: Group, type: 'post' | 'media' | 'forward', data: Record<string, unknown>) {
    svc.run('UPDATE ad_groups SET last_at=? WHERE id=?', clock(), g.id); // avval vaqt yoziladi: xatoda ham ikki marta ketmaydi
    try { await hub.push(type, { chat: g.id, ...data }); svc.run("UPDATE ad_groups SET sent=sent+1, err='' WHERE id=?", g.id); }
    catch (e) {
      const m = (e as AccError).message; svc.run('UPDATE ad_groups SET err=? WHERE id=?', m.slice(0, 200), g.id);
      const sec = Number(m.match(/wait of (\d+) seconds/i)?.[1] || 0); if (sec && !FLOOD.test(m)) svc.run('UPDATE ad_groups SET last_at=? WHERE id=?', clock() + sec - Math.min(sec, gap() - SLACK), g.id); // ayni vaqtda qayta uriniladi
      if (FLOOD.test(m)) { put('ad_pause', clock() + 86400); alert("⚠️ Telegram support akkauntni spam uchun cheklay boshladi. Reklamani 24 soatga to'xtatdim, akkaunt bloklanmasin."); }
      else if (!SLOW.test(m) && !(type === 'forward' && (DROP.test(m) || NOMEDIA.test(m))) && GONE.test(m)) { svc.run('UPDATE ad_groups SET ads=0 WHERE id=?', g.id); alert(`ℹ️ «${g.title}» guruhida yozish taqiqlangan ekan, u yerda reklamani o'chirdim.`); }
      throw e;
    }
  }
  let busy = false;
  async function tick() {
    if (busy || !hub.online() || svc.setting('ad_pause', 0) > clock() || clock() - svc.setting('ad_last', 0) < EVERY - SLACK) return;
    const gs = svc.all<Group>('SELECT * FROM ad_groups WHERE ads=1 AND last_at<=? ORDER BY last_at, id LIMIT ?', clock() - gap() + SLACK, PER); if (!gs.length) return;
    busy = true; put('ad_last', clock());
    try { for (const g of gs) { if (svc.setting('ad_pause', 0) > clock()) break; const t = texts(), p = posts(); await (p.length ? forward(g, p[g.sent % p.length]) : post(g, t[g.sent % t.length])).catch(e => console.error('reklama', g.title, (e as Error).message)); } } finally { busy = false; }
  }
  /** Guruhlarga ketgan oxirgi reklamalar havolalari, Telegram'ning o'zidan olinadi */
  async function links(): Promise<string> {
    const l = list().filter(g => g.ads || g.sent).slice(0, 15); if (!l.length) return "Hali hech bir guruhga reklama ketmagan.";
    const r = await hub.push('sent', { chats: l.map(g => g.id), n: 3 }), hm = (t: number) => new Date((t + 5 * 3600) * 1000).toISOString().slice(11, 16), now = clock();
    return 'Oxirgi reklamalar:\n\n' + l.map(g => {
      const x = (r.sent ?? []).find((z: any) => z.chat === g.id), base = g.username ? `https://t.me/${g.username}/` : `https://t.me/c/${String(g.id).replace(/^-100/, '')}/`, next = Math.max(0, Math.ceil((g.last_at + gap() - now) / 60));
      const m = (x?.msgs ?? []).map((z: any) => `${hm(z.t)}${now - z.t > 86400 ? ' (eski)' : ''} ${base}${z.id}`).join('\n');
      return `📣 ${g.title}\n${m || (x?.error ? `ko'ra olmadim (${x.error})` : "xabar topilmadi: hali ketmagan yoki guruhda o'chirilgan")}${g.err ? `\n⚠️ oxirgi xato: ${g.err}` : ''}\n${g.ads ? `keyingisi: ${next ? `taxminan ${next} daqiqadan keyin` : 'hozir navbatda'}` : "reklama o'chiq"}`;
    }).join('\n\n');
  }
  const setAds = (id: number, on: boolean) => svc.run('UPDATE ad_groups SET ads=? WHERE id=?', on ? 1 : 0, id);
  /** «Hozir ham bitta yubor»: keyingi tekshiruvda (1 daqiqa ichida) ketadi */
  const soon = (ids: number[]) => { ids.forEach(id => svc.run('UPDATE ad_groups SET last_at=0 WHERE id=?', id)); put('ad_last', 0); };
  /** Gapda ko'ringan havolalar: qo'shilganmi, navbatdami */
  const linkState = (texts: string[]) => {
    const ls = [...new Set(texts.flatMap(t => t.replace(POST, '').match(new RegExp(LINK.source, 'g')) ?? []))].filter(l => /t\.me\//.test(l) && nameOf(l) !== config.botUsername.toLowerCase()).slice(-6), q = queue();
    return ls.length ? '\nGAPDAGI HAVOLALAR (qayta so\'rama, shularni ishlat): ' + ls.map(l => { const g = byLink(l); return `${l} = ${g ? `«${g.title}», a'zoman` : q.some(x => same(x.link, l)) ? "navbatda, o'zim qo'shilaman" : "hali ro'yxatda yo'q, qoshil amali bilan qo'shilsa bo'ladi"}`; }).join('; ') : '';
  };
  const facts = (texts: string[] = []) => { const l = list(); return `Reklama oralig'i: bitta guruhga ${gap() / 60} daqiqada 1 marta. Reklama turi: ${posts().length ? `kanaldan forvard, ${posts().length} ta post navbat bilan` : 'oddiy matn'}. GURUHLAR (support akkaunt a'zo): ${l.slice(0, 40).map((g, i) => `${i + 1}) «${g.title}»${g.username ? ' t.me/' + g.username : ''} reklama ${g.ads ? `yoqilgan, ${g.sent} marta ketgan` : "o'chiq"}`).join('; ') || "yo'q"}${svc.setting('ad_pause', 0) > clock() ? '\nReklama vaqtincha to\'xtagan: Telegram spam uchun chekladi' : ''}${linkState(texts)}`; };
  return { list, links, texts, posts, setPosts, sync, fresh, byLink, join, flush, post, tick, setAds, facts, gap, setGap, soon };
}
export type Groups = ReturnType<typeof makeGroups>;

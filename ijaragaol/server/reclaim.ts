import type { Service } from './service.ts';
import type { Hub } from './account.ts';

interface Due { id: number; listing_id: number; title: string; renter_id: number; closed_at: number }
interface Idle { id: number; title: string; status: string; rental: number | null; renter: number | null }
/** true = yechish so'rovi bajarildi, false = username hali yangi qutiga o'tmagan */
export type Unassign = (listingId: number, name: string, still: () => boolean, rentalId?: number) => Promise<boolean>;

/** Ijarasi tugagan (va qayta ijaraga ketmagan) username'lar. Fragment ularni o'zi yechmaydi: boshqa joyga o'tkazilmaguncha
 *  eski ijarachida qoladi. Shuning uchun support akkaunt username kimda turganini tekshiradi va Fragment orqali yechadi. */
export function makeReclaim(svc: Service, hub: Hub, unassign: Unassign | null, notify: (uid: number, t: string) => void, alert: (t: string) => void, clock = () => Math.floor(Date.now() / 1000), pause = 5000, admins: number[] = []) {
  const get = (id: number) => svc.textSetting(`uname_back_${id}`);
  const put = (id: number, v: string) => svc.run('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', `uname_back_${id}`, v);
  const due = () => svc.all<Due>(`SELECT r.id, r.listing_id, l.title, r.renter_id, COALESCE(r.closed_at, r.ends_at) closed_at FROM rentals r JOIN listings l ON l.id=r.listing_id
    WHERE l.kind='username' AND l.status='active' AND r.status IN ('ended','returned') AND r.starts_at IS NOT NULL AND COALESCE(r.closed_at, r.ends_at) > ? AND l.meta LIKE '%"auto":true%' AND l.meta NOT LIKE '%"marketapp"%'
      AND NOT EXISTS (SELECT 1 FROM rentals n WHERE n.listing_id=r.listing_id AND n.id<>r.id AND (n.id>r.id OR n.status IN ('pending','active')) AND n.status<>'cancelled') ORDER BY r.id`, clock() - 14 * 86400);
  /** 0 = hech kimda yo'q yoki o'zimizning support akkauntda */
  const holder = async (name: string) => { const h = (await hub.push('holder', { username: name }) as { holder: number }).holder; return h === hub.info().id ? 0 : h; };
  const tried = new Set<number>(); // server yangilansa darhol qayta uriniladi
  let busy = false;
  async function tick() {
    if (busy || !hub.online()) return; busy = true;
    try { for (const r of due()) await one(r); for (const l of idle()) await own(l); } finally { busy = false; }
  }
  /** Tugagan ijaradan tashqari qolganlari: bo'sh turgan username (kimda bo'lsa ham) va ijarada bo'lsa-da adminning o'z profilida qolib ketgani */
  const idle = () => svc.all<Idle>(`SELECT l.id, l.title, l.status, (SELECT r.id FROM rentals r WHERE r.listing_id=l.id AND r.status='active' ORDER BY r.id DESC LIMIT 1) rental, (SELECT r.renter_id FROM rentals r WHERE r.listing_id=l.id AND r.status='active' ORDER BY r.id DESC LIMIT 1) renter
    FROM listings l WHERE l.kind='username' AND l.status IN ('active','rented') AND l.meta LIKE '%"auto":true%' AND l.meta NOT LIKE '%"marketapp"%' AND NOT EXISTS (SELECT 1 FROM rentals p WHERE p.listing_id=l.id AND p.status IN ('pending','ended')) ORDER BY l.id`)
    .filter(l => l.status === 'active' ? !l.rental : !!l.rental).filter(l => !due().some(d => d.listing_id === l.id && get(d.id) !== 'done'));
  const next = new Map<string, number>();
  async function own(l: Idle) {
    const key = `${l.id}:${l.rental ?? 0}`; if (!unassign || svc.setting('uname_auto', 1) !== 1 || (next.get(key) || 0) > clock()) return;
    const name = l.title.replace(/^@/, ''), later = () => next.set(key, clock() + 6 * 3600);
    try {
      const h = await holder(name);
      if (!h || (l.rental && (!admins.includes(h) || h === l.renter))) { later(); return; } // ijarachining o'zida: tegilmaydi
      const still = () => idle().some(x => x.id === l.id && x.rental === l.rental);
      if (!still() || !await unassign(l.id, name, still, l.rental ?? undefined)) return; // quti tayyorlanyapti: keyingi daqiqada
      later(); await new Promise(x => setTimeout(x, pause));
      alert(await holder(name) ? `⚠️ @${name}: Fragment qabul qildi, lekin hali eski profilda ko'rinyapti. 6 soatdan keyin yana tekshiraman.` : `✅ @${name} profildan olindi. Endi support akkauntda turibdi.`);
    } catch (e) { later(); console.error('username olish', (e as Error).message); alert(`⚠️ @${name} ni profildan ololmadim: ${(e as Error).message}\n\n6 soatdan keyin yana urinaman.`); }
  }
  async function one(r: Due) {
    const [st, at] = get(r.id).split(':'), told = st === 'asked';
    if (st === 'done' || (told && clock() - Number(at) < 6 * 3600 && tried.has(r.id))) return;
    const quiet = told && clock() - Number(at) < 6 * 3600;
    const name = r.title.replace(/^@/, ''), h = await holder(name);
    if (!h) { put(r.id, 'done'); if (told) alert(`✅ @${name} bo'shadi: eski ijarachining profilida endi yo'q.`); return; }
    let why = "avtomatik yechish o'chirilgan";
    if (unassign && svc.setting('uname_auto', 1) === 1) {
      try {
        if (!await unassign(r.listing_id, name, () => due().some(x => x.id === r.id))) {
          if (clock() - r.closed_at < 1800) return; // username yangi qutiga o'tishini kutamiz
          why = "username yangi qutiga o'tmagan";
        } else {
          await new Promise(x => setTimeout(x, pause));
          if (!await holder(name)) { put(r.id, 'done'); alert(`✅ @${name} avtomatik yechildi (ijara #${r.id}). Endi support akkauntda turibdi.`); return; }
          why = "Fragment qabul qildi, lekin Telegram'da hali ko'rinyapti";
        }
      } catch (e) { why = (e as Error).message; console.error('username yechish', why); }
      if (!due().some(x => x.id === r.id)) return; // shu orada qayta ijaraga olindi
    }
    tried.add(r.id); if (!quiet) put(r.id, `asked:${clock()}`);
    if (h === r.renter_id && !quiet) notify(r.renter_id, `⏰ @${name} ijarangiz tugadi, lekin username hali profilingizda turibdi.\n\nTelegram → Sozlamalar → Username bo'limida uni o'chirib qo'ying.`);
    if (!told || quiet) alert(`⚠️ @${name} ijarasi tugadi (#${r.id}), lekin hali ${h === r.renter_id ? 'ijarachining profilida' : 'boshqa profil yoki kanalda'} turibdi.\nSabab: ${why}\n\n6 soatdan keyin yana urinaman.`);
  }
  return { tick, due };
}

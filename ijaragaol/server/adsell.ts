/** Reklama sotuvi: mijoz botda xabar yoki ilovada banner oladi. Faqat ega ruxsat berganidan keyin chiqadi, pul faqat haqiqatan yetgan odam uchun qoladi */
import { createHmac, timingSafeEqual } from 'node:crypto';
import { AppError, type Service } from './service.ts';
import { config } from './config.ts';

export interface Ad { id: number; user_id: number; order_id: number; kind: 'bot' | 'banner'; text: string; sub: string; image: string; link: string; btn: string; days: number; n: number; unit: number; price: number; status: 'review' | 'queued' | 'running' | 'done' | 'rejected'; created_at: number; start_at: number; end_at: number; reported: number }
/** true = yetdi, false = yetmadi (botni bloklagan va h.k.) */
export type AdSend = (uid: number, ad: { text: string; image: string; url: string; btn: string }) => Promise<boolean>;
const DAY = 86400, SLOTS = 2, TK = 5 * 3600;

export function makeAdSell(svc: Service, send: AdSend | null, d: { clock?: () => number; gapMs?: number; admin?: (ad: Ad, who: string) => void; tell?: (t: string) => void } = {}) {
  svc.run(`CREATE TABLE IF NOT EXISTS ad_orders(id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, order_id INTEGER NOT NULL, kind TEXT NOT NULL, text TEXT NOT NULL, sub TEXT NOT NULL DEFAULT '', image TEXT NOT NULL DEFAULT '', link TEXT NOT NULL, btn TEXT NOT NULL DEFAULT '', days INTEGER NOT NULL DEFAULT 0, n INTEGER NOT NULL DEFAULT 0, unit INTEGER NOT NULL, price INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'review', created_at INTEGER NOT NULL, start_at INTEGER NOT NULL DEFAULT 0, end_at INTEGER NOT NULL DEFAULT 0, reported INTEGER NOT NULL DEFAULT 0)`);
  // ok: 0 navbatda, 1 yuborilyapti (server shu payt o'chsa yetmagan deb olinadi), 2 yetdi/ko'rdi, 3 yetmadi
  svc.run('CREATE TABLE IF NOT EXISTS ad_seen(ad_id INTEGER NOT NULL, user_id INTEGER NOT NULL, ok INTEGER NOT NULL DEFAULT 0, click INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(ad_id,user_id))');
  const clock = d.clock ?? (() => Math.floor(Date.now() / 1000)), int = (v: unknown) => Math.floor(Number(v) || 0), money = (n: number) => String(n).replace(/\B(?=(\d{3})+$)/g, ' ') + " so'm";
  const unitBot = () => svc.setting('ad_bot_som', 50), unitBanner = () => svc.setting('ad_banner_som', 15000), on = () => svc.setting('ad_on', 1) === 1;
  const ad = (id: number) => svc.get<Ad>('SELECT * FROM ad_orders WHERE id=?', id);
  /** Oxirgi 30 kunda ILOVANI ochganlar: shunchaki /start bosgan soxta akkauntlar kirmaydi. Adminlar va reklama egasi ham kirmaydi */
  const people = (uid: number, max = 1e9) => svc.all<{ id: number }>('SELECT id FROM users WHERE banned=0 AND app_seen>=? AND id<>? ORDER BY app_seen DESC, id LIMIT ?', clock() - 30 * DAY, uid, max + 50).map(x => x.id).filter(x => !config.adminIds.includes(x)).slice(0, max);
  const stat = (id: number) => { const r = svc.get<any>('SELECT COALESCE(SUM(ok=2),0) r, COALESCE(SUM(click),0) c FROM ad_seen WHERE ad_id=?', id); return { reached: r.r as number, clicks: r.c as number }; };
  const bannersLeft = () => svc.all<Ad>("SELECT * FROM ad_orders WHERE kind='banner' AND status='running' ORDER BY id");

  function info(uid: number) {
    return { on: on() && (unitBot() > 0 || unitBanner() > 0), bot: send && unitBot() > 0 ? { unit: unitBot(), n: people(uid).length } : null, banner: unitBanner() > 0 ? { unit: unitBanner() } : null,
      mine: svc.all<Ad>('SELECT * FROM ad_orders WHERE user_id=? ORDER BY id DESC LIMIT 10', uid).map(a => ({ id: a.id, kind: a.kind, text: a.text, status: a.status, price: a.price, days: a.days, end_at: a.end_at, ...stat(a.id) })) };
  }
  const link = (v: unknown) => {
    let s = String(v ?? '').trim(); if (/^@[A-Za-z0-9_]{4,32}$/.test(s)) s = 'https://t.me/' + s.slice(1); else if (/^t\.me\//i.test(s)) s = 'https://' + s;
    let ok = false; try { const u = new URL(s); ok = u.protocol === 'https:' && !u.username && !u.password && u.hostname.includes('.'); s = u.href; } catch { /* xato */ }
    if (!ok || s.length > 300) throw new AppError("Havola noto'g'ri. Masalan: @kanalim yoki https://sayt.uz"); return s;
  };
  async function order(uid: number, b: any, saveImage: (v: any) => Promise<string>) {
    if (!on()) throw new AppError('Xizmat hozir mavjud emas', 503);
    const kind = b?.kind === 'bot' ? 'bot' : b?.kind === 'banner' ? 'banner' : null; if (!kind) throw new AppError("Noto'g'ri tur");
    const bot = kind === 'bot', text = String(b.text ?? '').trim(), sub = bot ? '' : String(b.sub ?? '').trim(), url = link(b.link), btn = String(b.btn ?? '').replace(/\s+/g, ' ').trim().slice(0, 30) || 'Ochish', days = bot ? 0 : int(b.days), unit = bot ? unitBot() : unitBanner();
    if (!(unit > 0) || (bot && !send)) throw new AppError('Xizmat hozir mavjud emas', 503);
    if (bot ? text.length < 10 || text.length > 800 : text.length < 3 || text.length > 40) throw new AppError(bot ? "Matn 10–800 belgi bo'lsin" : "Sarlavha 3–40 belgi bo'lsin");
    if (sub.length > 70) throw new AppError("Izoh 70 belgidan oshmasin");
    if (!bot && (days < 1 || days > 14)) throw new AppError("1 dan 14 kungacha tanlang");
    const calc = () => { const n = bot ? people(uid).length : 0; return { n, price: bot ? n * unit : days * unit }; };
    const check = () => {
      const q = calc(); if (bot && !q.n) throw new AppError("Hozircha yuboriladigan odam yo'q");
      if (!(int(b.price) > 0) || q.price > int(b.price)) throw new AppError("Narx o'zgardi. Oynani yopib, qayta oching", 409);
      const lack = q.price - (svc.user(uid)?.balance ?? 0); if (lack > 0) throw new AppError(`Balans yetmaydi: ${lack} so'm kerak`, 402);
      if (svc.get<{ n: number }>("SELECT COUNT(*) n FROM ad_orders WHERE user_id=? AND status IN ('review','queued')", uid)!.n >= 2) throw new AppError('Oldingi reklamalaringiz navbatda turibdi', 409);
      return q;
    };
    check(); const image = b.image ? await saveImage(b.image) : '';
    const q = check(), o = svc.createDirectOrder(uid, bot ? 'Reklama: botda xabar' : `Reklama: banner, ${days} kun`, q.price, url.slice(0, 80));
    const id = Number(svc.run('INSERT INTO ad_orders(user_id,order_id,kind,text,sub,image,link,btn,days,n,unit,price,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)', uid, o.id, kind, text, sub, image, url, btn, days, q.n, unit, q.price, clock()).lastInsertRowid);
    const u = svc.user(uid); try { d.admin?.(ad(id)!, u?.username ? '@' + u.username : `${u?.first_name ?? ''} (ID ${uid})`); } catch (e) { console.error('reklama xabari', e); }
    return { ok: true, id };
  }
  function decide(id: number, ok: boolean) {
    const a = ad(id); if (!a) throw new AppError('Topilmadi', 404); if (a.status !== 'review') throw new AppError('Bu reklama allaqachon hal qilingan', 409);
    svc.run('UPDATE ad_orders SET status=? WHERE id=?', ok ? 'queued' : 'rejected', id);
    if (!ok) svc.decideOrder(a.order_id, false, true);
    else svc.notify(a.user_id, a.kind === 'bot' ? `✅ Reklamangiz #${id} tasdiqlandi. Navbati kelganda yuboriladi (kuniga 1 ta reklama, 10:00–20:00).` : `✅ Reklamangiz #${id} tasdiqlandi. Joy bo'shashi bilan ilovada chiqadi.`);
    return ad(id)!;
  }
  const sig = (id: number, uid: number) => createHmac('sha256', config.sessionSecret).update(`ad:${id}:${uid}`).digest('hex').slice(0, 16);
  const live = (a?: Ad) => !!a && (a.status === 'running' || a.status === 'done');
  /** Bosilgani hisoblanadi, keyin reklama manziliga o'tadi. Imzosi noto'g'ri bo'lsa hech qayerga olib bormaydi */
  function visit(id: number, uid: number, s: string): string | null {
    const e = Buffer.from(sig(id, uid)), g = Buffer.from(String(s)); if (e.length !== g.length || !timingSafeEqual(e, g)) return null;
    return click(id, uid);
  }
  function click(id: number, uid: number): string | null { const a = ad(id); if (!live(a)) return null; svc.run('UPDATE ad_seen SET click=1 WHERE ad_id=? AND user_id=?', id, uid); return a!.link; }
  /** Ilovada hozir turgan bannerlar. Ko'rgan odam bir marta sanaladi */
  function banners(uid: number) {
    return bannersLeft().filter(a => a.end_at > clock()).map(a => { if (a.user_id !== uid && !config.adminIds.includes(uid)) svc.run('INSERT OR IGNORE INTO ad_seen(ad_id,user_id,ok) VALUES(?,?,2)', a.id, uid); return { id: -a.id, ad: a.id, title: a.text, subtitle: a.sub, image_url: a.image || null, color: 'violet', link_kind: 'ad' }; });
  }

  let working = false;
  async function run(id: number) {
    if (working || !send) return; working = true;
    try {
      const a = ad(id)!, url = (u: number) => /^https:/.test(config.baseUrl) ? `${config.baseUrl}/r/${id}/${u}/${sig(id, u)}` : a.link;
      for (;;) {
        const x = svc.get<{ user_id: number }>('SELECT user_id FROM ad_seen WHERE ad_id=? AND ok=0 LIMIT 1', id); if (!x) break;
        svc.run('UPDATE ad_seen SET ok=1 WHERE ad_id=? AND user_id=?', id, x.user_id);
        const ok = await send(x.user_id, { text: `📢 Reklama\n\n${a.text}`, image: a.image, url: url(x.user_id), btn: a.btn }).catch(() => false);
        svc.run('UPDATE ad_seen SET ok=? WHERE ad_id=? AND user_id=?', ok ? 2 : 3, id, x.user_id);
        await new Promise(r => setTimeout(r, d.gapMs ?? 60));
      }
      finish(a);
    } finally { working = false; }
  }
  function finish(a: Ad) {
    const s = stat(a.id), used = a.kind === 'bot' ? Math.min(a.price, s.reached * a.unit) : a.price, back = a.price - used;
    svc.run("UPDATE ad_orders SET status='done', price=?, end_at=? WHERE id=?", used, clock(), a.id);
    if (used <= 0) { svc.decideOrder(a.order_id, false, true); return; }
    if (back > 0) svc.partRefund(a.order_id, back);
    svc.decideOrder(a.order_id, true, true);
    if (a.kind === 'bot') svc.notify(a.user_id, `📢 Reklamangiz #${a.id} yuborildi: ${s.reached} odamga yetdi.${back > 0 ? ` Yetmaganlari uchun ${money(back)} balansingizga qaytdi.` : ''}\nNechta odam bosganini ertaga yozaman, hozir Xizmatlar → Reklama'da ko'rishingiz mumkin.`);
    d.tell?.(`📢 Reklama #${a.id} tugadi: ${s.reached} odam, ${money(used)}`);
  }
  function tick() {
    const t = clock(), day = (x: number) => Math.floor((x + TK) / DAY), hour = Math.floor(((t + TK) % DAY) / 3600);
    for (const a of svc.all<Ad>("SELECT * FROM ad_orders WHERE status='review' AND created_at<?", t - 3 * DAY)) decide(a.id, false); // 3 kunda ko'rilmasa pul qaytadi
    for (const a of bannersLeft()) if (a.end_at <= t) finish(a);
    for (const a of svc.all<Ad>("SELECT * FROM ad_orders WHERE status='queued' AND kind='banner' ORDER BY id LIMIT ?", Math.max(0, SLOTS - bannersLeft().length))) { svc.run("UPDATE ad_orders SET status='running', start_at=?, end_at=? WHERE id=?", t, t + a.days * DAY, a.id); svc.notify(a.user_id, `🖼 Banneringiz #${a.id} ilovada chiqdi, ${a.days} kun turadi.`); }
    if (send && !working) {
      const cur = svc.get<Ad>("SELECT * FROM ad_orders WHERE kind='bot' AND status='running' ORDER BY id LIMIT 1"); // server o'chib yongan bo'lsa davom etadi
      if (cur) void run(cur.id).catch(e => console.error('reklama', e));
      else if (hour >= 10 && hour < 20) {
        const last = svc.get<{ m: number }>("SELECT COALESCE(MAX(start_at),0) m FROM ad_orders WHERE kind='bot'")!.m, a = svc.get<Ad>("SELECT * FROM ad_orders WHERE kind='bot' AND status='queued' ORDER BY id LIMIT 1");
        if (a && day(last) !== day(t)) { for (const u of people(a.user_id, a.n)) svc.run('INSERT OR IGNORE INTO ad_seen(ad_id,user_id) VALUES(?,?)', a.id, u); svc.run("UPDATE ad_orders SET status='running', start_at=? WHERE id=?", t, a.id); void run(a.id).catch(e => console.error('reklama', e)); }
      }
    }
    for (const a of svc.all<Ad>("SELECT * FROM ad_orders WHERE status='done' AND price>0 AND reported=0 AND end_at<=?", t)) {
      if (a.kind === 'bot' && a.end_at > t - DAY) continue;
      svc.run('UPDATE ad_orders SET reported=1 WHERE id=?', a.id); const s = stat(a.id);
      svc.notify(a.user_id, `📊 Reklama #${a.id} natijasi: ${s.reached} odam ko'rdi, ${s.clicks} odam bosdi.`);
    }
  }
  const adminList = () => svc.all<any>("SELECT a.*, u.first_name, u.username FROM ad_orders a LEFT JOIN users u ON u.id=a.user_id ORDER BY (a.status='review') DESC, a.id DESC LIMIT 30").map(a => ({ ...a, ...stat(a.id) }));
  return { on, info, order, decide, visit, click, banners, tick, adminList, link: (id: number, uid: number) => `/r/${id}/${uid}/${sig(id, uid)}` };
}
export type AdSell = ReturnType<typeof makeAdSell>;

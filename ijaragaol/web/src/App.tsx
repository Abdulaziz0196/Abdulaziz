import { createPortal } from 'react-dom';
import { Fragment, Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api, fmtDate, som, tg } from './api';
import { Icon, IconName, giftIcon } from './Icon';
import { Carousel, BannerT, fillBanners } from './Banner';
import { ChatView, ChatData, shrink } from './Chat';
import { t, tr, getLang, setLang, setRate, setRub, isRub, inRub, rubRest, rubToSom, LANGS, type Lang } from './i18n';

const confirm = (m: string) => window.confirm(tr(m)), prompt = (m: string) => window.prompt(tr(m));
/** Valyuta belgisisiz son (chizilgan eski narxlar) */
const bare = (n: number) => isRub() ? inRub(n).replace(' ₽', '') : som(n).replace(" so'm", '');
/** Aniq to'lanadigan summa: rublga aylantirilmaydi */
const exactSom = (n: number) => getLang() === 'ru' ? som(n).replace("so'm", 'сум') : som(n);

type Kind = 'gift' | 'username' | 'number' | 'other';
interface Listing { id: number; owner_id: number; kind: Kind; title: string; subtitle: string; image_url: string | null; price_per_day: number; min_days: number; max_days: number; status: string; meta: Record<string, any>; created_at: number; free_at: number | null }
interface Me { ny?: { on: boolean; gift: boolean }; hide?: { sp: boolean; pro: boolean }; user: { id: number; first_name: string; username: string | null; photo_url: string | null; balance: number }; fees: { serviceFee: number; commissionPct: number; p2pPct: number; p2pPctPro: number; referralPct: number; referralMax: number; shortMinutes?: number; shortPrice?: number }; activeRentals: number; chatUnread: number; stats: { listings: number; spent: number }; canWithdraw: boolean; perk?: 'sub' | 'first' | null; credit?: { limit: number; debt: number; pct: number; on: boolean; trust: number; overdue: boolean }; sub?: { until: number; active: boolean; auto: boolean; price: number; gifts?: { kind: 'username' | 'gift'; listing_id: number; title: string; days: number; state: 'ready' | 'busy' | 'used'; waiting: boolean }[] }; daily?: { streak: number; coins: number; checked: boolean; voucher?: boolean; numberVoucher?: boolean; giftCoins?: number; giftLink?: string; coinSom: number; nextBonus: number | null }; isAdmin: boolean; canList: boolean }
type Tab = 'market' | 'rentals' | 'top' | 'profile' | 'chat';

const KIND_ICON: Record<string, IconName> = { all: 'grid', username: 'at', number: 'hash', gift: 'gift', other: 'star' };
const KIND_LABEL: Record<string, string> = { all: 'Hammasi', username: 'Username', number: 'Raqam', gift: 'Gift', other: 'Boshqa' };

let toastTimer: number;
async function copyText(text: string): Promise<boolean> {
  try { if (navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(text); return true; } } catch { /* fall through */ }
  const ta = document.createElement('textarea');
  ta.value = text; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0;font-size:16px';
  document.body.appendChild(ta); ta.focus(); ta.select(); ta.setSelectionRange(0, text.length);
  let ok = false; try { ok = document.execCommand('copy'); } catch { ok = false; }
  document.body.removeChild(ta); return ok;
}
const Penalty = lazy(() => import('./Penalty')); // 3D faqat o'yin ochilganda yuklanadi
function toast(msg: string, err = false) {
  const el = document.getElementById('toast')!;
  el.textContent = tr(msg); el.className = 'on' + (err ? ' err' : '');
  clearTimeout(toastTimer); toastTimer = window.setTimeout(() => (el.className = ''), 3200);
  tg?.HapticFeedback?.notificationOccurred?.(err ? 'error' : 'success');
}
const fail = (e: any) => toast(e?.message || 'Xatolik', true);

const nameSize = (t: string) => { const n = t.replace(/^@/, '').length; return n <= 6 ? 30 : n <= 9 ? 24 : n <= 12 ? 19 : n <= 16 ? 15 : 12; };
const fmtNum = (t: string) => { const d = t.replace(/\D/g, '').replace(/^888/, ''); return d.length >= 7 ? d.replace(/(\d{4})(?=\d)/g, '$1 ').trim() : t; };
const giftSlug = (name: string) => { const m = /^(.*?)\s*#\s*(\d+)\s*$/.exec(name || ''); const b = m?.[1].toLowerCase().replace(/[^a-z0-9]/g, ''); return m && b ? `${b}-${m[2]}` : null; };
/** Telegram gift animation (Lottie) from Fragment's CDN; stays invisible if it can't be loaded, the picture underneath remains. */
function GiftAnim({ slug }: { slug: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let anim: any, dead = false;
    (async () => {
      try {
        const r = await fetch(`https://nft.fragment.com/gift/${slug}.lottie.json`);
        if (!r.ok) return;
        const data = await r.json();
        const lottie = (await import('lottie-web/build/player/lottie_light')).default;
        if (dead || !ref.current) return;
        anim = lottie.loadAnimation({ container: ref.current, renderer: 'svg', loop: true, autoplay: true, animationData: data });
      } catch { /* keep the static picture */ }
    })();
    return () => { dead = true; anim?.destroy(); };
  }, [slug]);
  return <div ref={ref} className="anim" />;
}
/** Haqiqiy chegirma foizi: eski narx hozirgidan baland bo'lsagina ko'rsatiladi */
const offPct = (l: Listing) => { const m = l.meta as any, b = Number(m?.base); return m?.discount && b > l.price_per_day ? Math.round((1 - l.price_per_day / b) * 100) : 0; };
function Art({ l, cheap = false, animate = false }: { l: Listing; cheap?: boolean; animate?: boolean }) {
  const [bad, setBad] = useState(false);
  const c = l.meta?.color || (l.kind === 'username' ? '#2b2f8f' : l.kind === 'number' ? '#0f4c9c' : '#5b3a8c');
  return (
    <div className="art" style={{ ['--c1' as any]: `linear-gradient(145deg, ${c}, #0b0e22)` }}>
      {l.image_url && !bad && <img className="pic" src={l.image_url} alt="" loading="lazy" onError={e => { const im = e.currentTarget, sl = giftSlug(l.title); if (sl && !im.dataset.f) { im.dataset.f = '1'; im.src = `https://nft.fragment.com/gift/${sl}.webp`; } else setBad(true); }} />}
      {l.image_url && !bad ? null : l.kind === 'gift' ? <span className="em"><Icon n={giftIcon(l.title)} size={64} sw={1.5} /></span> : l.kind === 'username'
        ? <span className="uname"><i>@</i><b style={{ fontSize: nameSize(l.title) }}>{l.title.replace(/^@/, '')}</b></span>
        : l.kind === 'number' ? <span className="unum"><small>+888</small><b>{fmtNum(l.title)}</b></span>
        : <span className="nm" style={{ fontSize: l.title.length > 12 ? 15 : l.title.length > 8 ? 19 : 24 }}>{l.title}</span>}
      {animate && l.kind === 'gift' && giftSlug(l.title) && <GiftAnim slug={giftSlug(l.title)!} />}
      {cheap && l.status === 'active' && <span className="badge cheap">💰 {t('Arzon')}</span>}
      {l.status !== 'active' && <span className="badge r">Ijarada</span>}
      {l.status === 'active' && Date.now() / 1000 - l.created_at < 3 * 86400 && <span className="badge">Yangi</span>}
      <span className="tag"><Icon n={l.kind === 'username' ? 'at' : l.kind === 'number' ? 'hash' : 'gift'} size={16} sw={2.2} /></span>
    </div>
  );
}

function Sheet({ onClose, children }: { onClose: () => void; children: React.ReactNode }) {
  return createPortal(<div className="sheet-bg" onClick={onClose}><div className="sheet" onClick={e => e.stopPropagation()}><button className="x" onClick={onClose}><Icon n="x" size={20} /></button>{children}</div></div>, document.body);
}

/* ---------------- Market ---------------- */

const SORT_LABEL: Record<string, string> = { new: 'Yangilari', cheap: 'Arzonlari', expensive: 'Qimmatlari', short_cheap: 'Qisqa nom · arzoni tepada', short_exp: 'Qisqa nom · qimmati tepada', short: 'Eng qisqa nomlar' };
function beep() {
  try {
    const AC = (window as any).AudioContext || (window as any).webkitAudioContext; if (!AC) return;
    const c = new AC(), t0 = c.currentTime;
    [880, 1175].forEach((f, i) => { const o = c.createOscillator(), g = c.createGain(); o.frequency.value = f; o.connect(g); g.connect(c.destination); g.gain.setValueAtTime(0.0001, t0 + i * 0.16); g.gain.exponentialRampToValueAtTime(0.25, t0 + i * 0.16 + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + i * 0.16 + 0.2); o.start(t0 + i * 0.16); o.stop(t0 + i * 0.16 + 0.22); });
    setTimeout(() => c.close?.(), 800);
  } catch { /* ignore */ }
}
function Market({ onOpen, onService, avail, onDaily, dailyDone, onNy, onBundle, kind0 }: { kind0?: string; onBundle?: () => void; onNy?: () => void; onDaily: () => void; dailyDone: boolean; onOpen: (l: Listing) => void; onService: (k: 'stars' | 'premium' | 'gifts' | 'donat' | 'numbers' | 'vpn' | 'ton' | 'ads' | 'draw' | 'game') => void; avail: { stars: boolean; premium: boolean; gifts: boolean } }) {
  const inCart = useCart().length; const [kind, setKind] = useState(kind0 || 'all'), [search, setSearch] = useState(''), [sort, setSort] = useState('cheap');
  const [sortOpen, setSortOpen] = useState(false);
  const [attr, setAttr] = useState({ model: '', backdrop: '', symbol: '' });
  const [items, setItems] = useState<Listing[] | null>(null), [banners, setBanners] = useState<BannerT[]>(fillBanners([]));
  type Fv = { name: string; n: number; img?: string | null };
  const [fac, setFac] = useState<{ models: Fv[]; backdrops: Fv[]; symbols: Fv[]; total: number }>({ models: [], backdrops: [], symbols: [], total: 0 });
  const [pick, setPick] = useState<null | 'model' | 'backdrop' | 'symbol'>(null);
  const shown = items || [], [more, setMore] = useState(true), [loadingMore, setLoadingMore] = useState(false);
  const lq = () => new URLSearchParams({ sort, limit: '40', ...(kind !== 'all' && { kind }), ...(search && { search }), ...(attr.model && { model: attr.model }), ...(attr.backdrop && { backdrop: attr.backdrop }), ...(attr.symbol && { symbol: attr.symbol }) });
  useEffect(() => { setAttr(a => a.model || a.backdrop || a.symbol ? { model: '', backdrop: '', symbol: '' } : a); }, [kind]);
  useEffect(() => { let on = true; api<typeof fac>('/listings/facets?' + new URLSearchParams({ kind: kind === 'all' ? 'gift' : kind, ...attr })).then(r => on && setFac(r)).catch(() => {}); return () => { on = false; }; }, [kind, attr]);
  useEffect(() => { api<BannerT[]>('/banners').then(b => setBanners(fillBanners(b))).catch(() => {}); }, []);
  useEffect(() => {
    const t = setTimeout(() => {
      api<Listing[]>('/listings?' + lq()).then(r => { setItems(r); setMore(r.length >= 40); }).catch(fail);
    }, 250);
    return () => clearTimeout(t);
  }, [kind, search, sort, attr]);
  // Bozor har 1 daqiqada o'zi yangilanadi; yangi narsa chiqsa — tovush + vibratsiya + bir marta xabar
  const [pop, setPop] = useState<{ n: number; txt: string } | null>(null);
  useEffect(() => { if (!pop) return; const h = setTimeout(() => setPop(null), 7000); return () => clearTimeout(h); }, [pop]);
  const lqRef = useRef(lq); lqRef.current = lq;
  useEffect(() => {
    let alive = true;
    const tick = () => {
      api<{ at: number; n: number; txt: string }>('/new-items').then(r => {
        if (!alive) return;
        const seen = Number(localStorage.getItem('ma_seen') ?? -1);
        if (seen < 0) { localStorage.setItem('ma_seen', String(r.at)); return; }
        if (r.at > seen) {
          localStorage.setItem('ma_seen', String(r.at));
          setPop({ n: r.n, txt: r.txt });
          tg?.HapticFeedback?.notificationOccurred?.('success'); try { navigator.vibrate?.([150, 80, 150]); } catch { /* ignore */ }
          beep();
          api<Listing[]>('/listings?' + lqRef.current()).then(setItems).catch(() => {});
        }
      }).catch(() => {});
    };
    tick(); const t = setInterval(tick, 60000);
    return () => { alive = false; clearInterval(t); };
  }, []);
  const cheapIds = useMemo(() => {
    const ids = new Set<number>(); const by: Record<string, Listing[]> = {};
    (items || []).filter(l => l.status === 'active').forEach(l => (by[l.kind] ||= []).push(l));
    for (const arr of Object.values(by)) { if (arr.length < 6) continue; const sorted = arr.map(l => l.price_per_day).sort((a, b) => a - b); const lim = sorted[Math.floor(sorted.length * 0.2)]; arr.forEach(l => { if (l.price_per_day <= lim) ids.add(l.id); }); }
    return ids;
  }, [items]);
  return (<>
    {pop && createPortal(<div className="newtop" onClick={() => { setPop(null); setSort('new'); window.scrollTo({ top: 0, behavior: 'smooth' }); }}><span className="nti"><Icon n="sparkles" size={20} sw={2} /></span><div><b>{t("Bozorga yangi narsalar qo'shildi!")}</b><small>{pop.txt.split(', ').map(tr).join(', ')}</small></div><span className="ntgo"><Icon n="chev" size={16} sw={2.4} /></span><button aria-label="x" onClick={e => { e.stopPropagation(); setPop(null); }}><Icon n="x" size={14} sw={2.4} /></button></div>, document.body)}
    <Carousel items={[{ title: 'Kunlik coin', subtitle: '', image_url: '/daily-banner.jpg', color: 'blue', link_kind: 'daily' } as BannerT, ...banners]} onPick={b => b.link_kind === 'draw' ? onService('draw') : b.ad ? void api<{ link: string }>(`/adsell/${b.ad}/click`, { body: {} }).then(r => goLink(r.link)).catch(fail) : b.link_kind === 'daily' ? onDaily() : b.link_kind && setKind(b.link_kind)} />
    {onNy && <button className="earn ny" onClick={onNy}><span className="ei"><Icon n="trophy" size={22} sw={1.8} /></span><span className="et"><b>{t('Yangi yil konkursi')}</b><small>{t("Ijara qiling, ball yig'ing, sovrin oling")}</small></span><Icon n="chev" size={18} sw={2.4} /></button>}
    {onBundle && !inCart && <button className="earn bd" onClick={onBundle}><span className="ei"><Icon n="grid" size={22} sw={1.8} /></span><span className="et"><b>To'plam yig'ing</b><small>Birga olsangiz, hammasi arzonroq</small></span><Icon n="chev" size={18} sw={2.4} /></button>}
    <div className="cats">{Object.keys(KIND_LABEL).map(k => (<button key={k} className={'cat' + (kind === k ? ' on' : '')} onClick={() => setKind(k)}><span><Icon n={KIND_ICON[k]} size={24} /></span>{k === 'other' ? (avail.stars || avail.premium || (avail as any).donat || (avail as any).numbers || (avail as any).vpn || (avail as any).ton || (avail as any).ads ? t('Xizmatlar') : t('Boshqa')) : t(KIND_LABEL[k])}</button>))}
    </div>
    {kind === 'other' && (avail.stars || avail.premium || avail.gifts || (avail as any).donat || (avail as any).numbers || (avail as any).vpn || (avail as any).ton || (avail as any).ads || (avail as any).game) && <div className="svcgrid">
      {(avail as any).game && <button className="gm-card" onClick={() => onService('game')}><p><b>Penalti 3D</b><small>Bepul o'yin: robot yoki do'stingiz bilan</small></p><img className="svcimg" src="/svc/penalty.svg" alt="" /></button>}
      {(avail as any).donat && <button className="svc4 dn-card" onClick={() => onService('donat')}><p><b>Donat</b><small>PUBG Mobile, Free Fire, Mobile Legends va boshqa o'yinlar</small></p><span className="dn-fan">{['freefire', 'pubgm', 'mlbb'].map(x => <i key={x}>{gameArt(x)}</i>)}</span></button>}
      {avail.stars && <button className="svc1" onClick={() => onService('stars')}><img className="svcimg" src="/svc/stars.svg" alt="" /><b>Stars</b><small>{t('Telegram Stars sotib olish')}</small></button>}
      {(avail as any).numbers && <button className="svc5" onClick={() => onService('numbers')}><img className="svcimg" src="/svc/numbers.svg" alt="" /><b>{t('Raqamlar')}</b><small>{t('Telegram, Instagram, WhatsApp ochish uchun')}</small></button>}
      {(avail as any).vpn && <button className="svc5" style={{ background: 'radial-gradient(120% 120% at 50% 0,#1e40af,#0f1b3d)' }} onClick={() => onService('vpn')}><img className="svcimg" src="/svc/vpn.svg" alt="" /><b>VPN</b><small>Tez va xavfsiz internet</small></button>}
      {(avail as any).ton && <button className="svc6" onClick={() => onService('ton')}><img className="svcimg" src="/svc/ton.svg" alt="" /><b>TON</b><small>Hamyoningizga darhol yuboriladi</small></button>}
      {avail.premium && <button className="svc2" onClick={() => onService('premium')}><img className="svcimg" src="/svc/premium.svg" alt="" /><b>Premium</b><small>{t('Telegram Premium obuna')}</small></button>}
      {avail.gifts && <button className="svc3" onClick={() => onService('gifts')}><img className="svcimg" src="/svc/gifts.svg" alt="" /><b>{t("Sovg'alar")}</b><small>{t("Oddiy Telegram sovg'alari — avtomatik")}</small></button>}
      {(avail as any).ads && <button className="svc3" onClick={() => onService('ads')}><img className="svcimg" src="/svc/ads.svg" alt="" /><b>Reklama</b><small>Kanal, bot yoki do'koningizni tanitish</small></button>}
    </div>}
    {kind !== 'other' && <>
    <div className="tools"><label className="search"><Icon n="search" size={18} /><input placeholder={t("Qidirish…")} value={search} onChange={e => setSearch(e.target.value)} /></label>
      <button className="ib" onClick={() => setSortOpen(true)} title="Saralash"><Icon n="sliders" size={18} /></button></div>
    {sortOpen && <Sheet onClose={() => setSortOpen(false)}>
      <h2>{t('Saralash')}</h2>
      {Object.entries(SORT_LABEL).map(([k, n]) => (
        <button key={k} className="row" style={{ width: '100%', background: 'none', border: 'none', textAlign: 'left' }} onClick={() => { setSort(k); setSortOpen(false); }}>
          <span style={{ flex: 1 }}>{t(n)}</span>
          <span className={'radio' + (sort === k ? ' on' : '')} />
        </button>))}
    </Sheet>}
    {pick && <FilterSheet title={pick === 'model' ? 'Model' : pick === 'backdrop' ? 'Fon' : 'Belgi'} list={pick === 'model' ? fac.models : pick === 'backdrop' ? fac.backdrops : fac.symbols} value={attr[pick]} onPick={v => { setAttr(a => ({ ...a, [pick]: v })); setPick(null); }} onClose={() => setPick(null)} />}
    <div className="chips">
      {([['model', 'Model', fac.models], ['backdrop', 'Fon', fac.backdrops], ['symbol', 'Belgi', fac.symbols]] as const).map(([k, label, list]) => (list.length > 0 || attr[k]) && (
        <button key={k} className={'chip fchip' + (attr[k] ? ' on' : '')} onClick={() => setPick(k)}>{attr[k] || t(label)} <span style={{ display: "inline-flex", transform: "rotate(90deg)" }}><Icon n="chev" size={14} /></span></button>))}
      {(attr.model || attr.backdrop || attr.symbol) && <button className="chip" onClick={() => setAttr({ model: '', backdrop: '', symbol: '' })}>✕ {t('Tozalash')}</button>}
    </div>
    {items === null ? <p className="sub">{t('Yuklanmoqda…')}</p> : shown.length === 0 ? <div className="empty"><div className="ic"><Icon n="search" size={38} sw={1.6} /></div><b>{t('Hech narsa topilmadi')}</b></div> :
      <div className="grid">{shown.map((l, i) => (
        <div key={l.id} className={'card' + (l.status !== 'active' ? ' off' : '')} style={{ ['--i' as any]: i }}>
          <Art l={l} cheap={cheapIds.has(l.id)} />{offPct(l) > 0 && <span className="disc">-{offPct(l)}%</span>}{(l.meta as any).hot && l.status === 'active' ? <span className="firebadge">🔥</span> : null}<h4>{l.title}</h4><small>{l.subtitle}</small>
          {l.status !== 'active' && l.free_at && <small className="muted">{t("Bo'shaydi:")} {fmtDate(l.free_at)}</small>}
          <button className="buy" disabled={l.status !== 'active'} onClick={() => onOpen(l)}>{l.status === 'active' ? <>{offPct(l) > 0 ? <s className="old">{bare((l.meta as any).base)}</s> : null}{som(l.price_per_day)}</> : t('Ijarada')}</button>
          {(l as any).pro?.save > 0 && <small className="psave"><span>Pro bilan {(l as any).pro.days} kun: {som((l as any).pro.total)}</span><span>{som((l as any).pro.save)} tejaysiz</span></small>}
          {!HIDE_PRO && (l as any).pro?.won > 0 && <small className="psave ok"><span>Pro bilan {(l as any).pro.days} kunda</span><span>{som((l as any).pro.won)} tejaysiz</span></small>}
        </div>))}</div>}
    {items && more && items.length > 0 && <button className="btn full alt" style={{ margin: '14px 0' }} disabled={loadingMore} onClick={async () => { setLoadingMore(true); try { const r = await api<Listing[]>('/listings?' + lq() + '&offset=' + items.length); setItems(prev => [...(prev || []), ...r.filter(x => !(prev || []).some(p => p.id === x.id))]); setMore(r.length >= 40); } catch (e) { fail(e); } finally { setLoadingMore(false); } }}>{loadingMore ? t('Yuklanmoqda…') : t("Yana ko'rsatish")}</button>}
    </>}
  </>);
}

/* ---------------- To'plam: bir nechta narsa bitta to'lovda ---------------- */
type BItem = { type: 'rent' | 'stars' | 'premium' | 'vpn' | 'donat'; title: string; sub?: string; img?: string; [k: string]: any };
const bKey = (x: BItem) => x.type === 'rent' ? 'r' + x.listing : x.type, B_MAX = 8;
let cart: BItem[] = (() => { try { const a = JSON.parse(localStorage.getItem('bundle') || '[]'); return Array.isArray(a) ? a : []; } catch { return []; } })();
const cartSubs = new Set<() => void>();
const setCart = (c: BItem[]) => { cart = c; try { localStorage.setItem('bundle', JSON.stringify(c)); } catch { /* xotira yopiq */ } cartSubs.forEach(f => f()); };
const useCart = () => { const [, r] = useState(0); useEffect(() => { const f = () => r(x => x + 1); cartSubs.add(f); return () => { cartSubs.delete(f); }; }, []); return cart; };
let BUNDLE_ON = false;
/** «To'plamga qo'shish» tugmasi: hamma xarid oynasida */
function AddBundle({ item, onAdded }: { item: BItem | null; onAdded: () => void }) {
  const c = useCart(); if (!BUNDLE_ON) return null;
  const has = !!item && c.some(x => bKey(x) === bKey(item));
  return <button className="btn full alt bd-add" disabled={!item || (!has && c.length >= B_MAX)} onClick={() => { if (!item) return; setCart([...c.filter(x => bKey(x) !== bKey(item)), item]); toast(has ? "To'plamda yangilandi" : "To'plamga qo'shildi"); onAdded(); }}><Icon n="grid" size={18} /> {has ? "To'plamda yangilash" : "To'plamga qo'shish"}</button>;
}
function BundleBar({ onOpen }: { onOpen: () => void }) {
  const c = useCart(); if (!BUNDLE_ON || !c.length) return null;
  return <button className="bd-bar" onClick={onOpen}><Icon n="grid" size={20} /><span><b>{`To'plamda ${c.length} ta narsa`}</b><small>{c.length < 2 ? "Yana 1 ta qo'shing, arzonlashadi" : 'Chegirma tayyor'}</small></span><Icon n="chev" size={18} sw={2.4} /></button>;
}
type BQ = { items: { title: string; price: number; now: number; err?: string }[]; n: number; old: number; save: number; total: number; next: number; balance: number; shortfall: number };
function BundleSheet({ avail, onClose, onTopup, onDone, onAdd }: { avail: Record<string, boolean>; onClose: () => void; onTopup: (a: number) => void; onDone: (rent: boolean) => void; onAdd: (k: string) => void }) {
  const c = useCart(), [q, setQ] = useState<BQ | null>(null), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const load = useCallback(() => { setErr(''); if (!cart.length) { setQ(null); return; } api<BQ>('/bundle/quote', { body: { items: cart } }).then(setQ).catch(e => { setQ(null); setErr(e.message); }); }, []);
  useEffect(() => { load(); }, [c, load]);
  const bad = !!q?.items.some(x => x.err), ready = !!q && q.items.length === c.length, lvl = Math.min(4, c.length);
  const buy = async () => {
    if (!q) return; if (q.shortfall > 0) return onTopup(q.shortfall);
    if (!confirm(`${q.n} ta narsa, jami ${som(q.total)}. Sotib olasizmi?`)) return;
    setBusy(true);
    try {
      const r = await api<{ items: { title: string; ok: boolean | null; error?: string }[] }>('/bundle', { body: { items: c, total: q.total } }), no = r.items.filter(x => x.ok === false);
      const rent = c.some((x, i) => x.type === 'rent' && r.items[i]?.ok !== false); setCart(c.filter((_, i) => r.items[i]?.ok === false));
      if (no.length) window.alert(`${tr('Bular olinmadi, puli balansingizda:')}\n${no.map(x => `${tr(x.title)}: ${tr(x.error || '')}`).join('\n')}`); else toast("To'plam olindi. Har biri haqida bot yozadi");
      onDone(rent);
    } catch (e) { fail(e); load(); } finally { setBusy(false); }
  };
  const adds = ([['gift', 'Gift', 'gift'], ['username', 'Username', 'at'], ['stars', 'Stars', 'star'], ['premium', 'Premium', 'gem'], ['vpn', 'VPN', 'shield'], ['donat', 'Donat', 'trophy']] as [string, string, IconName][]).filter(([k]) => (k === 'gift' || k === 'username' || avail[k]) && !c.some(x => x.type === k));
  return (<Sheet onClose={onClose}>
    <h2>To'plam yig'ish</h2>
    <p className="sub">Bir nechta narsani birga oling: qancha ko'p bo'lsa, shuncha arzon.</p>
    <div className="bd-lvl" role="img" aria-label={`${c.length} ta narsa`}>{[2, 3, 4].map(n => <div key={n} className={lvl >= n ? 'on' : ''}><i /><span>{n === 4 ? '4+' : n} ta</span></div>)}</div>
    {c.length > 0 && c.length < B_MAX && !bad && ready && <p className="bd-next">{q!.next > 0 ? `Yana 1 ta qo'shing: shularning o'zidan yana ${som(q!.next)} tejaysiz` : c.length < 2 ? "Yana 1 ta qo'shing, arzonlashadi" : null}</p>}
    {c.length > 0 && <div className="bd-list">{c.map((x, i) => { const l = ready ? q!.items[i] : null; return <div key={bKey(x)}><span className="bd-ic">{x.img ? <img src={x.img} alt="" referrerPolicy="no-referrer" /> : <Icon n={x.type === 'stars' ? 'star' : x.type === 'premium' ? 'gem' : x.type === 'vpn' ? 'shield' : x.type === 'donat' ? 'trophy' : x.kind === 'username' ? 'at' : 'gift'} size={22} />}</span>
      <p><b>{x.title}</b><small className={l?.err ? 'bad' : ''}>{l?.err || x.sub}</small></p>
      {l && !l.err && <strong>{l.now < l.price && <s>{bare(l.price)}</s>}{som(l.now)}</strong>}
      <button aria-label="Olib tashlash" disabled={busy} onClick={() => setCart(c.filter(y => y !== x))}><Icon n="x" size={16} sw={2.4} /></button></div>; })}</div>}
    {c.length < B_MAX && <><h3 className="stt">{c.length ? "Yana qo'shish" : 'Nimadan boshlaymiz?'}</h3><div className="bd-adds">{adds.map(([k, n, ic]) => <button key={k} onClick={() => onAdd(k)}><Icon n={ic} size={20} />{n}</button>)}</div></>}
    {err && <p className="sub" style={{ color: 'var(--red)' }}>{err}</p>}
    {ready && q!.n > 0 && <div className="sum">
      {q!.save > 0 && <div>Alohida olsangiz<b><s className="old">{som(q!.old)}</s></b></div>}
      {q!.save > 0 && <div className="bd-save">Tejaysiz<b>{som(q!.save)}</b></div>}
      <div className="tot">Jami<b>{som(q!.total)}</b></div>
      <div>Balansingiz<b>{som(q!.balance)}</b></div>
    </div>}
    {c.length > 0 && <>
      <p className="sub">Bittasi berilmasa, faqat o'shaning puli qaytadi, qolganlari sizda qoladi.</p>
      <button className="btn full" disabled={busy || !ready || bad || c.length < 2} onClick={buy}>{busy ? 'Kuting…' : bad ? "Qizil yozilganini olib tashlang" : c.length < 2 ? "Yana 1 ta narsa qo'shing" : q && q.shortfall > 0 ? t("Balansni to'ldirish") : 'Hammasini olish'}</button></>}
  </Sheet>);
}

/* ---------------- Listing sheet ---------------- */
function ListingSheet({ l, me, onClose, onTopup, onDone, onPro }: { l: Listing; me: Me; onClose: () => void; onTopup: (amount: number) => void; onDone: () => void; onPro: () => void }) {
  const [days, setDays] = useState(String(Math.max(l.min_days, 3 > l.max_days ? l.max_days : 3)));
  const [q, setQ] = useState<any>(null), [err, setErr] = useState(''), [busy, setBusy] = useState(false), [short, setShort] = useState(false);
  const [pc, setPc] = useState(''), [bump, setBump] = useState(0), [pbusy, setPbusy] = useState(false);
  const applyPromo = async () => { setPbusy(true); try { const r = await api<{ amount: number }>('/promo', { body: { code: pc } }); toast('+' + som(r.amount)); setPc(''); setBump(x => x + 1); } catch (e) { fail(e); } finally { setPbusy(false); } };
  const lx = l as any, maxD = !lx.tier_cap ? l.max_days : me.perk ? Math.min(l.max_days, 31) : Math.min(l.max_days, lx.tier_cap), sm = 0, minD = Math.min(l.min_days, maxD);
  // Pro ochadigan muddat: obunasizga ham ko'rinadi, lekin qulflangan
  const proD = !HIDE_PRO && (me.sub?.price ?? 0) > 0 && lx.tier_cap && !me.perk ? Math.min(l.max_days, 31) : maxD, locked = [7, 14, 30].filter(d => d > maxD && d <= proD && d >= l.min_days);
  useEffect(() => { const d = Number(days); if (!Number.isInteger(d) || d < minD || d > maxD) setDays(String(Math.min(maxD, Math.max(minD, d || minD)))); }, [minD, maxD]);
  useEffect(() => {
    const d = Number(days);
    if (!short && (!Number.isInteger(d) || d < minD || d > maxD)) { setQ(null); setErr(`Muddat ${minD}–${maxD} kun`); return; }
    setErr('');
    const t = setTimeout(() => api(`/quote?listing=${l.id}&days=${d}${short ? '&short=1' : ''}`).then(setQ).catch(e => { setQ(null); setErr(e.message); }), 150);
    return () => clearTimeout(t);
  }, [days, l, short, bump, me.perk]);
  const mine = l.owner_id === me.user.id && !me.isAdmin;
  const tm0 = Number((l.meta as any).test_minutes) || 0, tm = tm0 || (short ? sm : 0);
  const go = async () => {
    if (!q) return;
    if (q.shortfall > 0) return onTopup(q.shortfall);
    setBusy(true);
    try { await api('/rent', { body: { listing: l.id, days: q.days, short, total: q.total } }); toast('Ijara rasmiylashtirildi. Egasi tez orada topshiradi'); onDone(); } catch (e) { fail(e); } finally { setBusy(false); }
  };
  const goLater = async () => {
    if (!q?.later?.ok) return;
    if (!confirm(`Hozir pul yechilmaydi. Balansingiz −${som(q.later.after)} bo'ladi (kechiktirish xizmati ${som(q.later.fee)} bilan). Balansni to'ldirsangiz qarz avtomatik yopiladi. Davom etasizmi?`)) return;
    setBusy(true);
    try { await api('/rent', { body: { listing: l.id, days: q.days, later: true, total: q.total } }); toast("Ijara rasmiylashtirildi. Keyin to'laysiz"); onDone(); } catch (e) { fail(e); } finally { setBusy(false); }
  };
  const props = Object.entries({ Model: l.meta.model, Fon: l.meta.backdrop, Belgi: l.meta.symbol }).filter(([, v]) => v);
  return (<Sheet onClose={onClose}>
    <Art l={l} animate /><h2>{l.title}</h2><p className="sub">{l.subtitle}</p>
    <div className="price">{offPct(l) > 0 && !short ? <s className="old">{bare((l.meta as any).base)}</s> : null}{bare(short && !tm0 ? Number(me.fees.shortPrice) : l.price_per_day)} <small>{isRub() ? (tm ? `₽ / ${tm} мин` : '₽ / день') : tm ? "so'm / " + tm + ' daqiqa' : "so'm / kun"}</small></div>
    {sm > 0 && !tm0 && <div className="chips"><button className={'chip' + (!short ? ' on' : '')} onClick={() => setShort(false)}>Kunlik</button><button className={'chip' + (short ? ' on' : '')} onClick={() => setShort(true)}>⚡ {sm} daqiqa · {som(me.fees.shortPrice || 0)}</button></div>}
    {!tm && <p className="sub">Muddat: {Math.min(minD, maxD)}–{maxD} kun{proD > maxD && <> · {t('Pro bilan')} <b className="pro-d">{proD} {t('kungacha')}</b></>}{me.perk === 'first' && maxD > 7 && <> · 🎁 {t('birinchi buyurtma')}</>}</p>}
    {props.length > 0 && <div className="props">{props.map(([k, v]) => <div key={k}><small>{k}</small><b>{v}</b></div>)}</div>}
    {l.meta.nft_url && <a className="btn full alt" href={l.meta.nft_url} target="_blank" rel="noreferrer" style={{ margin: '0 0 12px', textDecoration: 'none' }}><Icon n="link" size={16} /> NFT ni ko'rish</a>}
    {tm > 0 && <p className="sub"><b>{tm0 ? 'Test ijara' : 'Qisqa ijara'}: {tm} daqiqa</b>, narx {som(short ? Number(me.fees.shortPrice) : l.price_per_day)}</p>}
    {!tm && <label className="sub">Necha kunga? ({minD}–{maxD})</label>}
    {!tm && <div className="stepper"><button disabled={Number(days) <= minD} onClick={() => setDays(String(Math.max(minD, Number(days) - 1)))}><Icon n="minus" size={20} sw={2.4} /></button><div><b>{days || '–'}</b><small>kun</small></div><button disabled={Number(days) >= maxD} onClick={() => setDays(String(Math.min(maxD, Number(days) + 1)))}><Icon n="plus" size={20} sw={2.4} /></button></div>}
    {!tm && <div className="chips dd">{[1, 3, 7, 14, 30].filter(d => d >= minD && d <= maxD).map(d => <button key={d} className={'chip' + (Number(days) === d ? ' on' : '')} onClick={() => setDays(String(d))}>{d} kun</button>)}{!mine && locked.map(d => <button key={d} className="chip lock" aria-label={`${d} kun, Pro bilan ochiladi`} onClick={onPro}><Icon n="crown" size={14} /><s>{d} kun</s></button>)}</div>}
    {!tm && !mine && proD > maxD && <button className="nm-up" onClick={onPro}><Icon n="crown" size={22} /><p><b>{proD} kungacha Pro'da ochiladi</b>{q?.pro_total > 0 ? <>Shu ijara ham {som(q.total - q.pro_total)} arzon: <s>{bare(q.total)}</s> {som(q.pro_total)}</> : <>Xizmat haqi ham 50% arzon</>}</p><i>Pro olish</i></button>}
    {err && <p className="sub" style={{ color: 'var(--red)' }}>{err}</p>}
    {q && <div className="sum">
      <div>{tm ? `Ijara: ${tm} daqiqa` : q.extra > 0 ? `Ijara: ${q.days} kun` : `Ijara: ${bare(q.price_per_day)} × ${q.days} kun`}<b>{isRub() ? rubRest(q.total, q.fee, q.deposit) : som(q.rent)}</b></div>
      {q.fee > 0 && <div>Xizmat haqi<b>{me.perk === 'sub' && q.fee_full > q.fee && <s className="old">{bare(q.fee_full)}</s>}{som(q.fee)}</b></div>}
      {q.deposit > 0 && <div>Garov <small className="muted">(qaytariladi)</small><b>{som(q.deposit)}</b></div>}
      <div className="tot">Jami<b>{som(q.total)}</b></div>
      <div>Balansingiz<b>{som(q.balance)}</b></div>
      {q.shortfall > 0 && <div className="bad">Yetmaydi<b>{isRub() ? rubRest(q.total, q.balance) : som(q.shortfall)}</b></div>}
    </div>}
    {lx.ny_ok && me.ny?.gift && <button className="btn full" style={{ marginBottom: 12 }} disabled={busy} onClick={async () => { if (!confirm(`${l.title}: 30 kunga bepul olasizmi? Sovg'a bitta giftga yetadi.`)) return; setBusy(true); try { await api('/ny/claim', { body: { listing: l.id } }); toast("Sovg'angiz rasmiylashtirildi!"); onDone(); } catch (e) { fail(e); } finally { setBusy(false); } }}>🎄 Sovg'amni olish: 30 kun bepul</button>}
    {q?.pro_total > 0 && proD <= maxD && <button className="btn full alt" style={{ marginBottom: 12 }} onClick={onPro}>💎 Pro bilan: {som(q.pro_total)} ({som(q.total - q.pro_total)} tejaysiz)</button>}
    <ProTip price={q?.total} full={q?.full_total} />
    <div style={{ display: 'flex', gap: 8, margin: '0 0 12px' }}><input className="field" style={{ margin: 0, flex: 1 }} placeholder="Promokod" value={pc} autoCapitalize="characters" onChange={e => setPc(e.target.value.toUpperCase())} /><button className="btn sm alt" disabled={pbusy || pc.trim().length < 3} onClick={applyPromo}>{pbusy ? '…' : "Qo'llash"}</button></div>
    <div className="note" style={{ marginBottom: 14 }}>{(l.meta as any)?.marketapp ? <>⚡ To'lovdan keyin gift <b>avtomatik</b> beriladi. Keyin «Profilga qo'yish» tugmasi chiqadi. Muammo bo'lsa — chatda yozing.</> : <>🔒 Pul <b>xavfsiz saqlanadi</b>: egasi narsani bermasa, to'liq qaytariladi.</>}</div>
    <button className="btn full" disabled={!q || busy || mine || l.status !== 'active'} onClick={go}>
      {mine ? "Bu sizning e'loningiz" : l.status !== 'active' ? 'Ijarada' : q && q.shortfall > 0 ? `Balansni ${som(q.shortfall)}ga to'ldirish` : busy ? 'Kuting…' : 'Ijaraga olish'}
    </button>
    {!mine && !tm && l.status === 'active' && ((l.meta as any)?.marketapp || (l as any).tier_cap) && <AddBundle onAdded={onClose} item={q ? { type: 'rent', listing: l.id, days: q.days, title: l.title, sub: `${q.days} kun`, kind: l.kind, img: l.image_url || undefined } : null} />}
    {q && q.shortfall > 0 && q.later?.ok && !mine && l.status === 'active' && <button className="btn full alt" style={{ marginTop: 8 }} disabled={busy} onClick={goLater}>🕒 {t("Keyin to'layman")} (+{som(q.later.fee)})</button>}
    {q && q.shortfall > 0 && q.later && !q.later.ok && q.later.why && !mine && <p className="sub" style={{ textAlign: 'center', margin: '8px 0 0' }}>🕒 {t("Keyin to'lash")}: {t(q.later.why)}</p>}
  </Sheet>);
}

/* ---------------- Topup ---------------- */
function StarGiftsSheet({ me, onClose, onTopup, onDone, onPro }: { onPro: () => void; me: Me; onClose: () => void; onTopup: (amount: number) => void; onDone: () => void }) {
  const [list, setList] = useState<any[] | null>(null), [sel, setSel] = useState<any>(null), [busy, setBusy] = useState(false), [pend, setPend] = useState<{ id: number; reason: string } | null>(null);
  useEffect(() => { api<any[]>('/stargifts').then(setList).catch(fail); }, []);
  const short = sel ? Math.max(0, sel.price - me.user.balance) : 0;
  const buy = async () => {
    if (short > 0) return onTopup(short);
    setBusy(true);
    try { const r = await api<any>('/stargift/buy', { body: { gift_id: sel.id, price: sel.price } }); if (r.pending) setPend(r); else { toast("Sovg'a yuborildi! Telegramni tekshiring 🎁"); onDone(); } } catch (e) { fail(e); } finally { setBusy(false); }
  };
  const retry = async () => {
    setBusy(true);
    try { const r = await api<any>('/stargift/retry', { body: { id: pend!.id } }); if (r.pending) setPend(r); else { toast("Sovg'a yuborildi! Telegramni tekshiring 🎁"); onDone(); } } catch (e) { fail(e); } finally { setBusy(false); }
  };
  const giveBack = async () => { setBusy(true); try { await api('/stargift/cancel', { body: { id: pend!.id } }); toast("Pul balansingizga qaytarildi"); onDone(); } catch (e) { fail(e); } finally { setBusy(false); } };
  if (pend) return (<Sheet onClose={onClose}>
    <h2>⚠️ {t("Sovg'a hali yuborilmadi")}</h2>
    <div className="note" style={{ marginBottom: 14 }}>{t(pend.reason)}</div>
    <div className="note" style={{ marginBottom: 14 }}>{t("Pulingiz saqlanib turibdi, hech narsa yo'qolmaydi.")}</div>
    <button className="btn full" disabled={busy} onClick={retry}>{busy ? t('Kuting…') : t('Qayta yuborish')}</button>
    <button className="btn sm alt" style={{ marginTop: 8 }} disabled={busy} onClick={giveBack}>{t('Pulni qaytarib olish')}</button>
  </Sheet>);
  return (<Sheet onClose={onClose}>
    <h2>{sel ? `${sel.emoji} ${sel.stars}⭐` : t("Telegram sovg'alari")}</h2>
    {!sel ? (list === null ? <p className="sub">{t('Yuklanmoqda…')}</p> : <div className="sgrid">{list.map(g => (
      <button key={g.id} className="sg" onClick={() => setSel(g)}>
        {g.img ? <img src={`/api/stargift-img/${g.id}`} alt="" loading="lazy" /> : <span className="e">{g.emoji}</span>}
        <b>{som(g.price)}</b><small>{g.stars} ⭐</small><ProPrice price={g.price} pro={g.pro} />
      </button>))}</div>) : <>
      <div style={{ textAlign: 'center', margin: '4px 0 12px' }}>{sel.img ? <img src={`/api/stargift-img/${sel.id}`} alt="" style={{ width: 120, height: 120, objectFit: 'contain' }} /> : <span style={{ fontSize: 80 }}>{sel.emoji}</span>}</div>
      <div className="sum"><div>{t("Sovg'a")}<b>{sel.emoji} {sel.stars}⭐</b></div><div className="tot">{t('Jami')}<b>{som(sel.price)}</b></div><div>{t('Balansingiz')}<b>{som(me.user.balance)}</b></div></div>
      <ProTip price={sel.price} pro={sel.pro} full={sel.full} onPro={onPro} />
      <div className="note" style={{ marginBottom: 14 }}>🎁 {t("Sovg'a darhol, avtomatik tarzda Telegram akkauntingizga yuboriladi.")}</div>
      <button className="btn full" disabled={busy} onClick={buy}>{short > 0 ? `${t("Balansni to'ldirish")}: ${som(short)}` : busy ? t('Kuting…') : t('Sotib olish')}</button>
      <button className="btn sm alt" style={{ marginTop: 8 }} onClick={() => setSel(null)}>{t('Orqaga')}</button>
    </>}
  </Sheet>);
}

const gameArt = (slug: string) => <img src={'/api/game-art/' + slug} alt="" loading="lazy" onError={e => { const i = e.currentTarget, f = `/svc/game/${slug}.svg`; if (!i.src.endsWith(f)) i.src = f; }} />;
const gameName = (g: any) => String(g.name).replace(' (Global)', '');
const NO_ID: Record<string, string> = { pubgm: "O'yinda profil rasmingizni bosing: ID ismingiz tagida turadi.", freefire: "O'yinda profilingizni oching: ID ismingiz tagida turadi.", mlbb: "Profilda «ID: 123456789 (2345)» deb yozilgan: qavsdagisi — Zone ID.", standoff2: "O'yinda profilingizni oching: ID o'sha yerda.", codm: "O'yinda profilingizni oching: UID o'sha yerda.", genshin: "UID ekranning pastki o'ng burchagida turadi." };
function DonatSheet({ games, me, onClose, onTopup, onDone, onPro }: { games: any[]; me: Me; onClose: () => void; onTopup: (amount: number) => void; onDone: () => void; onPro: () => void }) {
  const gs = games.filter(g => g.packs.length > 0), soon = games.filter(g => !g.packs.length && g.slug !== 'pubgkr');
  const [slug, setSlug] = useState(''), [pi, setPi] = useState<number | null>(null), [uid, setUid] = useState(''), [zone, setZone] = useState(''), [busy, setBusy] = useState(false);
  const g = gs.find(x => x.slug === slug), pack = g?.packs.find((p: any) => p.id === pi) || g?.packs[0], sub = me.perk === 'sub';
  const short = pack ? Math.max(0, pack.price - me.user.balance) : 0, zones: string[] = !pack?.auto && g?.zones || [];
  const needSrv = !!g?.server || !!pack?.needs_server || zones.length > 0, needId = pack?.needs_user !== 0, ok = !!pack && (!needId || uid.trim().length >= (pack.auto ? 4 : 5)) && (!needSrv || zone.trim().length > 0);
  const [srv, setSrv] = useState<Record<string, string>>({}), [again, setAgain] = useState<any[]>([]);
  useEffect(() => { api<any[]>('/donat/again').then(setAgain).catch(() => {}); }, []);
  const cheaper = (p: any) => !HIDE_PRO && !sub && p.pro < p.price, save = (p: any) => p.price - p.pro, best = gs.flatMap(x => x.packs).filter(cheaper).sort((x: any, y: any) => save(y) - save(x))[0];
  const key = 'donat_' + slug;
  const open = (x: string) => { let v = { uid: '', zone: '' }; try { v = { ...v, ...JSON.parse(localStorage.getItem('donat_' + x) || '{}') }; } catch { /* yo'q */ } setSlug(x); setPi(null); setUid(v.uid); setZone(v.zone); document.querySelector('.sheet')?.scrollTo(0, 0); };
  useEffect(() => { setSrv({}); if (pack?.auto && (g?.server || pack?.needs_server)) { api<Record<string, string>>('/donat/servers?pack=' + pack.id).then(x => setSrv(x || {})).catch(() => {}); } }, [pack?.id]);
  const repeat = (a: any) => { setSlug(a.game); setPi(a.pack); setUid(a.uid === 'kod' ? '' : a.uid); setZone(a.zone); document.querySelector('.sheet')?.scrollTo(0, 0); };
  const first = gs.flatMap(x => x.packs).find((p: any) => p.first > 0);
  const buy = async () => {
    if (!pack) return;
    if (needId) try { localStorage.setItem(key, JSON.stringify({ uid, zone })); } catch { /* xotira yopiq */ }
    if (short > 0) return onTopup(short);
    if (needId && !confirm(`${gameName(g)}: ${pack.title}\nID: ${uid}${needSrv ? ` (${zone})` : ''}\nNarxi: ${som(pack.price)}\n\nID to'g'rimi?`)) return;
    setBusy(true);
    try {
      const send = (price: number) => api<any>('/donat/order', { body: { pack: pack.id, uid, server: zone, price } }), r = await send(pack.price);
      if (r.reprice) { if (!confirm(`Bu ID birinchi xarid chegirmasini oldin olgan.\nNarxi: ${som(r.reprice)}. Davom etamizmi?`)) return; await send(r.reprice); }
      toast(t("Buyurtma qabul qilindi. Tushgach, bot xabar beradi")); onDone(); } catch (e) { fail(e); } finally { setBusy(false); }
  };
  if (!g) return (<Sheet onClose={onClose}><h2>Donat</h2><p className="sub">{gs.length ? "O'yinni tanlang. Faqat o'yindagi ID kerak, parol so'ralmaydi." : "Hozircha paketlar yo'q"}</p>
    {first && <div className="dn-first"><Icon n="gift" size={22} /><p><b>Birinchi donatga chegirma</b>Narxlarda hisoblangan, bir marta beriladi</p></div>}
    {again.map(a => { const x = gs.find(v => v.slug === a.game), p = x?.packs.find((v: any) => v.id === a.pack); return x && p && <button key={`${a.pack}${a.uid}${a.zone}`} className="dn-again" onClick={() => repeat(a)}><span className="dn-ic">{gameArt(x.slug)}</span><p><b>{p.title}</b>{a.uid === 'kod' ? gameName(x) : `ID ${a.uid}${a.zone ? ` (${a.zone})` : ''}`}<br />{som(p.price)}</p><i>Yana olish</i></button>; })}
    <div className="dn-grid">{gs.map(x => <button key={x.slug} onClick={() => open(x.slug)}><span className="dn-ic">{gameArt(x.slug)}</span><b>{gameName(x)}</b><small>{som(x.packs[0].price)}dan</small></button>)}</div>
    {best && <button className="nm-up" onClick={onPro}><Icon n="crown" size={22} /><p><b>Pro bilan donat arzonroq</b>Bitta paketda {som(save(best))}gacha tejaysiz</p><i>Pro olish</i></button>}
    {soon.length > 0 && <><h3 className="stt">Tez orada</h3><div className="dn-grid dn-soon">{soon.map(x => <div key={x.slug}><span className="dn-ic">{gameArt(x.slug)}</span><b>{gameName(x)}</b></div>)}</div></>}
  </Sheet>);
  return (<Sheet onClose={onClose}>
    <div className="dn-top"><div className="dn-blur">{gameArt(g.slug)}</div><button className="dn-back" aria-label="Orqaga" onClick={() => setSlug('')}><Icon n="chev" size={20} sw={2.4} /></button><span className="dn-ic">{gameArt(g.slug)}</span><h2>{gameName(g)}</h2>{g.slug === 'pubgm' && <small>Global versiya</small>}</div>
    <div className="dn-packs" role="radiogroup">{g.packs.map((p: any) => <button key={p.id} role="radio" aria-checked={pack?.id === p.id} className={pack?.id === p.id ? 'on' : ''} onClick={() => setPi(p.id)}><b>{p.title}</b><span>{p.price < p.full && <s>{bare(p.full)}</s>}{som(p.price)}</span>{cheaper(p) && <em><Icon n="crown" size={12} /> {som(p.pro)}</em>}</button>)}</div>
    {pack && cheaper(pack) && <button className="nm-up" onClick={onPro}><Icon n="crown" size={22} /><p><b>Pro bilan {som(pack.pro)}</b>Shu paketda {som(save(pack))} tejaysiz</p><i>Pro olish</i></button>}
    {pack && sub && <ProTip price={pack.price} full={pack.full} />}
    {needId ? <><label className="sub">O'yindagi ID</label>
    <input className="field dn-id" inputMode={pack?.auto ? 'text' : 'numeric'} placeholder="5123456789" value={uid} onChange={e => setUid(e.target.value.replace(pack?.auto ? /[^A-Za-z0-9_-]/g : /\D/g, '').slice(0, pack?.auto ? 24 : 20))} />{NO_ID[g.slug] && <p className="sub dn-hint">{NO_ID[g.slug]}</p>}</> : <p className="sub">Siz kod olasiz: u shu bot orqali yuboriladi. O'yinda «Kodni faollashtirish» ga kiriting.</p>}
    {needSrv && <><label className="sub">{zones.length ? 'Server' : 'Zone ID'}</label>{zones.length ? <div className="chips dn-z">{zones.map(z => <button key={z} className={'chip' + (zone === z ? ' on' : '')} onClick={() => setZone(z)}>{z}</button>)}</div> : Object.keys(srv).length > 0 ? <select className="field" value={zone} onChange={e => setZone(e.target.value)}><option value="">Tanlang…</option>{Object.entries(srv).map(([k, v]) => <option key={v} value={v}>{k}</option>)}</select> : <input className="field dn-id" inputMode={pack?.auto ? 'text' : 'numeric'} placeholder="2345" value={zone} onChange={e => setZone(e.target.value.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 32))} />}</>}
    <p className="sub">{needId && "ID ni tekshirib yozing: boshqa ID ga tushgan donat qaytarilmaydi. "}Odatda 30 daqiqagacha tushadi, kechasi uzoqroq bo'lishi mumkin. Tushgach, bot xabar beradi.</p>
    <div className="pro-buy"><p><b>{som(pack?.price ?? 0)}</b> {pack?.title}</p><button className="btn full" disabled={busy || !ok} onClick={buy}>{busy ? t('Kuting…') : !ok ? (needId && uid.trim().length < 5 ? 'ID ni yozing' : 'Serverni tanlang') : short > 0 ? t("Balansni to'ldirish") : t('Sotib olish')}</button></div>
    <AddBundle onAdded={onClose} item={ok && pack ? { type: 'donat', pack: pack.id, uid, server: zone, title: pack.title, sub: `${gameName(g)}${needId ? `, ID ${uid}` : ''}` } : null} />
  </Sheet>);
}

const goLink = (u: string) => /^https:\/\/t\.me\//.test(u) && tg?.openTelegramLink ? tg.openTelegramLink(u) : tg?.openLink ? tg.openLink(u) : void window.open(u);
type DrawInfo = { id: number; prize: string; winners: number; balN: number; premBal: number; end_at: number; channel: string; live: boolean; count: number; joined: boolean; friends: number; tickets: number; cap: number; link: string; list: { name: string; me: boolean; place: number; bal: boolean; got?: number; sum?: number }[] };
function DrawSheet({ onClose, onGot }: { onClose: () => void; onGot: () => void }) {
  const [d, setD] = useState<DrawInfo | null | undefined>(undefined), [busy, setBusy] = useState(false), [sub, setSub] = useState(false), [won, setWon] = useState(0);
  const box = async (take = 'bal') => { if (!d!.list.find(w => w.me)?.bal && !confirm(take === 'prize' ? `${t(d!.prize)}: shuni tanlaysizmi? Keyin balansga almashtirib bo'lmaydi.` : `Sovg'a o'rniga ${som(d!.premBal)} balans olasizmi? Keyin almashtirib bo'lmaydi.`)) return; setBusy(true); try { setWon((await api<{ sum: number }>('/draw/claim', { body: { id: d!.id, take } })).sum); setD(await api<DrawInfo | null>('/draw')); onGot(); } catch (e) { fail(e); } finally { setBusy(false); } };
  useEffect(() => { api<DrawInfo | null>('/draw').then(setD).catch(e => { fail(e); setD(null); }); }, []);
  const join = async () => { setBusy(true); try { setD(await api<DrawInfo>('/draw/join', { body: { id: d!.id } })); toast('Qatnashyapsiz, omad!'); } catch (e: any) { if (/obuna|подпи|subscri/i.test(e.message)) setSub(true); fail(e); } finally { setBusy(false); } };
  const left = d ? Math.max(0, d.end_at - Math.floor(Date.now() / 1000)) : 0, dd = Math.floor(left / 86400), hh = Math.floor(left % 86400 / 3600), mm = Math.floor(left % 3600 / 60);
  return (<Sheet onClose={onClose}>
    <div className="nm-hero" style={{ background: 'radial-gradient(120% 160% at 0 0,#7c3aed,#2a1466 55%,#0d1020)' }}><img src="/svc/draw.svg" alt="" /><div><h2>{d ? d.prize : t('Konkurs')}</h2><p>Bepul konkurs, g'oliblar tasodifiy tanlanadi.</p></div></div>
    {d === undefined ? <div className="nm-sk" /> : !d ? <p className="sub">Hozir konkurs yo'q.</p> : <>
      <div className="dw-st"><div><b>{d.winners + d.balN}</b><small>g'olib</small></div><div><b>{d.count}</b><small>qatnashchi</small></div><div><b>{!d.live ? '—' : dd > 0 ? `${dd} kun` : `${hh}:${String(mm).padStart(2, '0')}`}</b><small>qoldi</small></div></div>
      {won > 0 ? <div className="dw-box"><img src="/svc/draw.svg" alt="" /><b>{som(won)}</b><span>balansingizga tushdi</span></div> : !d.live && d.list.some(w => w.me && !w.bal && !w.got) && d.premBal > 0 ? <div className="dw-box"><img src="/svc/draw.svg" alt="" /><b>Siz yutdingiz!</b><span>Qaysi birini olasiz?</span><button className="btn full" disabled={busy} onClick={() => box('prize')}>{d.prize}</button><button className="btn full alt" disabled={busy} onClick={() => box()}>{`${som(d.premBal)} balansga`}</button><span>Balans kartaga yechilmaydi, botda ishlatasiz.</span></div> : !d.live && d.list.some(w => w.me && w.bal && !w.got) && <div className="dw-box"><img src="/svc/draw.svg" alt="" /><b>Sizga sovg'a bor</b><span>Ichida tasodifiy balans</span><button className="btn full" disabled={busy} onClick={() => box()}>{busy ? 'Kuting…' : 'Qutini ochish'}</button></div>}
      {d.live && d.balN > 0 && <div className="dw-pz"><p><span>{d.winners > 1 ? `1–${d.winners}-o'rin` : "1-o'rin"}</span><b>{d.prize}</b></p><p><span>{d.balN > 1 ? `${d.winners + 1}–${d.winners + d.balN}-o'rin` : `${d.winners + 1}-o'rin`}</span><b>Tasodifiy balans</b></p></div>}
      {!d.live ? (d.list.length ? <><h3 className="nm-h">G'oliblar</h3>{d.list.map((w, i) => <div key={i} className="row"><div className="mid"><b>{w.place || i + 1}. {w.name}</b>{d.balN > 0 && <small>{w.bal ? 'Tasodifiy balans' : t(d.prize)}</small>}</div>{w.me && <b>Bu siz! 🎉</b>}</div>)}{d.list.some(w => w.me && !w.bal && (w.got === 2 || d.premBal <= 0)) && <p className="sub">Sovg'ani olish uchun Chat bo'limiga yozing. Telegram kodi va parolingizni hech kimga bermang.</p>}</> : <p className="sub">Konkurs tugadi. G'oliblar tez orada kanalda e'lon qilinadi.</p>)
        : d.joined ? <><div className="dw-in"><b>Qatnashyapsiz ✅</b><span>{`${d.tickets} ta imkoniyat · ${d.friends} do'st qo'shildi`}</span></div>
          <p className="sub">{`Har bir yangi do'st yana 1 ta imkoniyat beradi (${d.cap} tagacha). Do'stingiz kanalga obuna bo'lib, o'zi ham qatnashishi kerak.`}</p>
          <button className="btn full" onClick={() => goLink(`https://t.me/share/url?url=${encodeURIComponent(d.link)}&text=${encodeURIComponent('🎁 ' + d.prize + ': ' + t('bepul konkurs, sen ham qatnash!'))}`)}>Do'stlarni chaqirish</button>
          <p className="sub" style={{ marginTop: 10 }}>Konkurs tugaguncha kanaldan chiqmang va botni bloklamang.</p></>
          : <><p className="sub">{`Shart bitta: ${d.channel} kanaliga obuna bo'lish.`}</p>{sub && <button className="btn full alt" style={{ marginBottom: 10 }} onClick={() => goLink('https://t.me/' + d.channel.slice(1))}>Kanalga o'tish</button>}<button className="btn full" disabled={busy} onClick={join}>{busy ? 'Kuting…' : sub ? 'Obuna bo\'ldim, qatnashaman' : 'Qatnashish'}</button></>}
    </>}
  </Sheet>);
}
type AdInfo = { on: boolean; bot: { unit: number; n: number } | null; banner: { unit: number } | null; mine: { id: number; kind: string; text: string; status: string; price: number; days: number; end_at: number; reached: number; clicks: number }[] };
const AD_ST: Record<string, string> = { review: 'Tekshirilmoqda', queued: 'Navbatda', running: 'Ketyapti', done: 'Tugadi', rejected: 'Rad etildi, pul qaytdi' };
function AdsSheet({ me, onClose, onTopup, onRefresh }: { me: Me; onClose: () => void; onTopup: (a: number) => void; onRefresh: () => void }) {
  const [d, setD] = useState<AdInfo | null>(null), [kind, setKind] = useState<'bot' | 'banner'>('bot'), [busy, setBusy] = useState(false), [img, setImg] = useState<{ mime: string; data: string } | null>(null);
  const [f, setF] = useState(() => { const e = { text: '', title: '', sub: '', link: '', days: 3 }; try { return { ...e, ...JSON.parse(localStorage.getItem('ad_draft') || '{}') }; } catch { return e; } });
  const set = (x: Partial<typeof f>) => setF((o: typeof f) => { const n = { ...o, ...x }; try { localStorage.setItem('ad_draft', JSON.stringify(n)); } catch { /* xotira yopiq */ } return n; });
  const load = useCallback(() => api<AdInfo>('/adsell').then(r => { setD(r); if (!r.bot && r.banner) setKind('banner'); }).catch(fail), []);
  useEffect(() => { load(); }, [load]);
  const bot = kind === 'bot', price = !d ? 0 : bot ? (d.bot ? d.bot.n * d.bot.unit : 0) : (d.banner ? d.banner.unit * f.days : 0), short = Math.max(0, price - me.user.balance);
  const text = (bot ? f.text : f.title).trim(), ok = price > 0 && f.link.trim().length > 4 && text.length >= (bot ? 10 : 3), src = img ? `data:${img.mime};base64,${img.data}` : '';
  const pick = async (x?: File) => { if (!x) return; try { setImg(await shrink(x)); } catch (e) { fail(e); } };
  const buy = async () => {
    if (short > 0) return onTopup(short);
    if (!confirm(`Reklama: ${som(price)}. Yuborilsinmi?`)) return;
    setBusy(true);
    try { await api('/adsell', { body: { kind, text, sub: bot ? '' : f.sub.trim(), link: f.link.trim(), days: f.days, image: img, price } }); toast('Reklama tekshiruvga yuborildi'); set({ text: '', title: '', sub: '', link: '' }); setImg(null); onRefresh(); await load(); } catch (e) { fail(e); load(); } finally { setBusy(false); }
  };
  return (<Sheet onClose={onClose}>
    <div className="nm-hero" style={{ background: 'radial-gradient(120% 160% at 0 0,#9f1239,#3a1022 55%,#0d1020)' }}><img src="/svc/ads.svg" alt="" /><div><h2>Reklama</h2><p>Faqat ilovani haqiqatan ochadigan odamlar uchun to'laysiz.</p></div></div>
    {!d ? <div className="nm-sk" /> : <>
      <div className="dn-packs" role="radiogroup">
        {d.bot && <button role="radio" aria-checked={bot} className={bot ? 'on' : ''} onClick={() => setKind('bot')}><b>Botda xabar</b><small className="muted">{`${d.bot.n} odamga`}</small><span>{som(d.bot.unit)} / odam</span></button>}
        {d.banner && <button role="radio" aria-checked={!bot} className={bot ? '' : 'on'} onClick={() => setKind('banner')}><b>Ilovada banner</b><small className="muted">Bosh sahifa tepasida</small><span>{som(d.banner.unit)} / kun</span></button>}
      </div>
      {bot ? <><label className="sub" htmlFor="ad-t">Reklama matni</label><textarea id="ad-t" className="field ad-t" rows={5} maxLength={800} value={f.text} onChange={e => set({ text: e.target.value })} placeholder="Nimani taklif qilasiz va nega kirish kerak?" /></>
        : <><label className="sub" htmlFor="ad-h">Sarlavha</label><input id="ad-h" className="field" maxLength={40} value={f.title} onChange={e => set({ title: e.target.value })} /><label className="sub" htmlFor="ad-s">Qisqa izoh</label><input id="ad-s" className="field" maxLength={70} value={f.sub} onChange={e => set({ sub: e.target.value })} />
          <label className="sub">Necha kun?</label><div className="chips">{[1, 3, 7, 14].map(n => <button key={n} className={'chip' + (f.days === n ? ' on' : '')} onClick={() => set({ days: n })}>{n} kun</button>)}</div></>}
      <label className="sub" htmlFor="ad-l">Qayerga o'tsin?</label><input id="ad-l" className="field" value={f.link} autoCapitalize="none" onChange={e => set({ link: e.target.value.slice(0, 300) })} placeholder="@kanalim" />
      <div className="ad-img"><label className="btn sm alt">{img ? 'Rasmni almashtirish' : "Rasm qo'shish"}<input type="file" accept="image/*" hidden onChange={e => { void pick(e.target.files?.[0]); e.target.value = ''; }} /></label>{img && <button className="btn sm alt" onClick={() => setImg(null)}>Rasmni olib tashlash</button>}</div>
      {(text || img) && <><h3 className="stt">Shunday ko'rinadi</h3>{bot ? <div className="ad-msg">{src && <img src={src} alt="" />}<p>📢 Reklama{'\n\n'}{text}</p><span>Ochish</span></div> : <div className="banner" style={{ background: src ? `url("${src}") center/cover no-repeat` : 'linear-gradient(120deg,#3b1d9e,#8b3df0)' }}><small className="bn-ad">Reklama</small>{!src && <><h2>{text}</h2><p>{f.sub}</p></>}</div>}{!bot && src && <p className="sub">Rasm bo'lsa, faqat rasm ko'rinadi. Yozuvni rasmning o'ziga qo'ying, eng yaxshi o'lcham 1200×500.</p>}</>}
      <p className="sub" style={{ marginTop: 12 }}>{bot ? "Xabar yetmagan odam uchun pul o'zi qaytadi. Kuniga 1 ta reklama yuboriladi, navbat bilan. " : ''}Avval admin ko'radi, rad etsa pul to'liq qaytadi. Kazino, stavka, 18+ va aldov olinmaydi.</p>
      <div className="pro-buy"><p><b>{som(price)}</b> {bot ? `${d.bot?.n ?? 0} odam` : `${f.days} kun`}</p><button className="btn full" disabled={busy || !ok} onClick={buy}>{busy ? 'Kuting…' : !ok ? (bot && !d.bot?.n ? "Hozircha odam yo'q" : text.length < (bot ? 10 : 3) ? 'Matnni yozing' : 'Havolani yozing') : short > 0 ? t("Balansni to'ldirish") : 'Reklama berish'}</button></div>
      {d.mine.length > 0 && <><h3 className="nm-h">Reklamalarim</h3>{d.mine.map(a => <div key={a.id} className="row"><div className="mid"><b>{a.text.slice(0, 60)}</b><small>{AD_ST[a.status]}{a.status === 'running' || a.status === 'done' ? ` · ${a.reached} odam ko'rdi · ${a.clicks} odam bosdi` : ''}</small></div><b>{som(a.price)}</b></div>)}</>}
    </>}
  </Sheet>);
}
type VpnPlan = { id: string; days: number; gb: number; price: number; full: number; pro: number };
function VpnSheet({ me, onClose, onRefresh, onTopup, onPro }: { me: Me; onClose: () => void; onRefresh: () => void; onTopup: (a: number) => void; onPro: () => void }) {
  const [d, setD] = useState<{ plans: VpnPlan[]; mine: { id: number; title: string; status: string; link: string; until: number; renewed: boolean }[] } | null>(null), [pi, setPi] = useState(''), [renew, setRenew] = useState(0), [busy, setBusy] = useState(false);
  const load = useCallback(() => api<any>('/vpn').then(setD).catch(() => {}), []), wait = !!d?.mine.some(m => m.status === 'pending');
  useEffect(() => { load(); }, [load]);
  useEffect(() => { if (!wait) return; const i = setInterval(load, 4000); return () => clearInterval(i); }, [wait, load]);
  const p = d?.plans.find(x => x.id === pi) || d?.plans[0], short = p ? Math.max(0, p.price - me.user.balance) : 0, up = p && !HIDE_PRO && me.perk !== 'sub' && p.pro < p.price;
  const buy = async () => { if (!p) return; if (short > 0) return onTopup(short); setBusy(true); try { await api('/vpn/buy', { body: { plan: p.id, price: p.price, renew } }); toast('VPN tayyorlanmoqda. Bot xabar beradi'); setRenew(0); await load(); onRefresh(); } catch (e) { fail(e); } finally { setBusy(false); } };
  return (<Sheet onClose={onClose}>
    <div className="nm-hero" style={{ background: 'radial-gradient(120% 160% at 0 0,#1e40af,#101c42 55%,#0d1020)' }}><img src="/svc/vpn.svg" alt="" /><div><h2>VPN</h2><p>Tarifni tanlang. Havola to'lovdan keyin shu yerda va botda chiqadi.</p></div></div>
    {!d ? <div className="nm-list">{[0, 1, 2].map(i => <div key={i} className="nm-sk" />)}</div> : <>
      {d.mine.length > 0 && <><h3 className="nm-h">VPN'larim</h3>{d.mine.filter(m => !m.renewed).map(m => <div key={m.id} className="note" style={{ marginBottom: 10 }}><b>{m.title}</b><p className="sub" style={{ margin: '4px 0 10px' }}>{m.status === 'pending' ? 'Tayyorlanmoqda…' : m.until ? `${fmtDate(m.until)} gacha ishlaydi` : ''}</p>
        {m.link && <div style={{ display: 'flex', gap: 8 }}><button className="btn sm" style={{ color: '#fff' }} onClick={async () => { toast(await copyText(m.link) ? 'Havola nusxalandi' : "Nusxalab bo'lmadi"); }}>Nusxalash</button><button className="btn sm alt" onClick={() => setRenew(renew === m.id ? 0 : m.id)}>{renew === m.id ? '✓ ' : ''}{t('Uzaytirish')}</button></div>}</div>)}
        <details className="note" style={{ marginBottom: 10 }}><summary style={{ cursor: 'pointer', fontWeight: 700 }}>Qanday ulanadi?</summary><p className="sub" style={{ margin: '10px 0 4px' }}>1. Ilovani o'rnating</p>
          <div style={{ display: 'flex', gap: 8, margin: '6px 0' }}>{[['Android', 'https://github.com/Abdulaziz0196/Abdulaziz/releases/download/gegovpn-latest/GegoVPN-arm64.apk'], ['iPhone', 'https://apps.apple.com/app/id6504287215']].map(([n, u]) => <button key={n} className="btn sm alt" onClick={() => { tg?.openLink ? tg.openLink(u) : window.open(u); }}>{n}</button>)}</div>
          <p className="sub" style={{ margin: '4px 0' }}>2. Yuqoridagi havolani nusxalang</p><p className="sub" style={{ margin: '4px 0' }}>3. Android: «Kalitni qo'yish» ni bosing. iPhone: Happ'da «+» → «Вставить из буфера»</p><p className="sub" style={{ margin: '4px 0' }}>4. Katta tugmani bosing, tayyor</p></details>
        <h3 className="nm-h">{renew ? 'Uzaytirish' : 'Yangi VPN'}</h3></>}
      <div className="dn-packs" role="radiogroup">{d.plans.map(x => <button key={x.id} role="radio" aria-checked={p?.id === x.id} className={p?.id === x.id ? 'on' : ''} onClick={() => setPi(x.id)}><b>{x.days} kun</b><small className="muted">{x.gb ? `${x.gb} GB trafik` : 'Cheksiz trafik'}</small><span>{x.price < x.full && <s>{bare(x.full)}</s>}{som(x.price)}</span>{me.perk !== 'sub' && <ProPrice price={x.price} pro={x.pro} />}</button>)}</div>
      {p && me.perk === 'sub' && <ProTip price={p.price} full={p.full} />}
      {up && <button className="nm-up" onClick={onPro}><Icon n="crown" size={22} /><p><b>Pro bilan {som(p.pro)}</b>Shu paketda {som(p.price - p.pro)} tejaysiz</p><i>Pro olish</i></button>}
      <div className="pro-buy"><p><b>{som(p?.price ?? 0)}</b> VPN</p><button className="btn full" disabled={busy || !p} onClick={buy}>{busy ? t('Kuting…') : short > 0 ? t("Balansni to'ldirish") : renew ? t('Uzaytirish') : t('Sotib olish')}</button></div>
      {!renew && <AddBundle onAdded={onClose} item={p ? { type: 'vpn', plan: p.id, title: 'VPN', sub: `${p.days} kun` } : null} />}
    </>}
  </Sheet>);
}

type NumApp = { id: number; k: string; name: string; from?: number };
const APP_BG: Record<string, string> = { telegram: '#2aabee', instagram: '#d6336c', whatsapp: '#1fa855', google: '#4285f4', tiktok: '#33353d', facebook: '#1877f2', openai: '#0f8f72', viber: '#7360f2', imo: '#0a84d6', x: '#3a3d45', steam: '#2a5b8c', vk: '#0077ff', snapchat: '#c9a800', microsoft: '#0078d4', tinder: '#fd3a5c' };
const AppIco = ({ a }: { a: NumApp }) => <span className="nm-ico" style={{ background: APP_BG[a.k] || '#334' }}>{a.k && <img src={`/svc/app/${a.k}.svg`} alt="" />}{!a.k && <b>{a.name.slice(0, 1).toUpperCase()}</b>}</span>;
type Num = { id: number; app: NumApp; flag: string; name: string; phone: string; code: string; state: 'buying' | 'wait' | 'queue' | 'manual' | 'done' | 'refunded'; cancelling: boolean; exp: number; left: number; at: number; price: number };
type NumItem = { cid: number; flag: string; cc: string; name: string; price: number; pro: number; full: number; top: boolean; queue: boolean; rank: number; rate: number | null; good: boolean; stock: number };
function NumberSheet({ me, onClose, onTopup, onRefresh, onPro }: { onPro: () => void; me: Me; onClose: () => void; onTopup: (a: number) => void; onRefresh: () => void }) {
  const [d, setD] = useState<{ app: number; apps: NumApp[]; items: NumItem[]; mine: Num[]; limit: number; left: number } | null>(null), [err, setErr] = useState(''), [q, setQ] = useState(''), [seg, setSeg] = useState<'top' | 'cheap'>('cheap'), [app, setApp] = useState(907), want = useRef(907);
  const [pick, setPick] = useState<NumItem | null>(null), [cur, setCur] = useState<Num | null>(null), [end, setEnd] = useState(0), [now, setNow] = useState(Date.now()), [busy, setBusy] = useState(false);
  const [allO, setAllO] = useState(false), [aq, setAq] = useState(''), [found, setFound] = useState<{ total: number; items: NumApp[]; any: NumApp | null } | null>(null);
  useEffect(() => { if (!allO) return; let ok = true; const x = setTimeout(() => { api<any>('/numbers/apps?q=' + encodeURIComponent(aq.trim())).then(r => { if (ok) setFound(r); }).catch(e => { if (ok) fail(e); }); }, aq ? 250 : 0); return () => { ok = false; clearTimeout(x); }; }, [allO, aq]);
  const show = (n: Num) => { setCur(n); setEnd(Date.now() + n.left * 1000); setNow(Date.now()); };
  const load = () => { setErr(''); const a = want.current; return api<any>('/numbers?app=' + a).then(r => { if (a === want.current) setD(r); return r; }).catch(e => { if (a === want.current) setErr(e.message); }); };
  const choose = (a: number) => { if (a === app) return; want.current = a; setApp(a); setQ(''); load(); };
  useEffect(() => { load().then((r: any) => { const o = r?.mine.find((m: Num) => ['wait', 'buying', 'queue', 'manual'].includes(m.state)); if (o) show(o); }); }, []);
  const live = !!cur && (cur.state === 'wait' || cur.state === 'buying'), hand = cur?.state === 'manual', line = cur?.state === 'queue', open = live || hand || line, id = cur?.id;
  useEffect(() => {
    if (!open || !id) return;
    const a = setInterval(() => setNow(Date.now()), 1000);
    const b = setInterval(() => { api<Num>('/numbers/' + id).then(n => { setCur(p => p && p.id === n.id ? n : p); if (n.state === 'wait') setEnd(Date.now() + n.left * 1000); if (n.state === 'done' || n.state === 'refunded') { if (n.state === 'done') { beep(); (tg as any)?.HapticFeedback?.notificationOccurred?.('success'); } onRefresh(); load(); } }).catch(() => {}); }, 4000);
    return () => { clearInterval(a); clearInterval(b); };
  }, [open, id]);
  const copy = async (x: string, m: string) => toast(await copyText(x) ? m : "Nusxalab bo'lmadi");
  const buy = async () => {
    if (!pick) return; const short = pick.price - me.user.balance; if (short > 0) return onTopup(short);
    setBusy(true); try { show(await api<Num>('/numbers/buy', { body: { cid: pick.cid, price: pick.price, app } })); setPick(null); } catch (e) { fail(e); setPick(null); load(); } finally { setBusy(false); onRefresh(); }
  };
  const stop = async () => { if (!cur) return; setBusy(true); try { const n = await api<Num>(`/numbers/${cur.id}/cancel`, { body: {} }); setCur(n); if (n.state === 'refunded') { onRefresh(); load(); } } catch (e) { fail(e); } finally { setBusy(false); } };
  const back = (f: () => void, title: string) => <div className="nm-top"><button className="ib" aria-label="Orqaga" onClick={f}><Icon n="back" size={20} /></button><b>{title}</b></div>;

  const APPN = d?.apps.find(a => a.id === app), upsell = (x: NumItem) => !HIDE_PRO && x.pro > 0 && x.pro < x.price;
  if (cur) {
    const left = Math.max(0, Math.round((end - now) / 1000)), mm = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
    return (<Sheet onClose={onClose}>{back(() => { setCur(null); load(); }, `${cur.app.name} · ${cur.flag} ${cur.name}`)}
      {cur.state === 'refunded' ? <div className="nm-end"><span><Icon n="undo" size={30} /></span><h2>Pul qaytdi</h2><p className="sub">{som(cur.price)} balansingizga qaytarildi. Boshqa davlatni sinab ko'ring.</p><button className="btn full" onClick={() => { setCur(null); load(); }}>Boshqa raqam olish</button></div> : line ? <><div className="nm-end nm-line"><span><Icon n="clock" size={30} /></span><h2>Navbatdasiz</h2><p className="sub">Raqam avtomatik olinadi. Tayyor bo'lishi bilan bot xabar beradi, oynani yopsangiz ham bo'ladi.</p></div><p className="sub nm-hint">Kutmoqchi bo'lmasangiz, navbatdan chiqing: {som(cur.price)} shu zahoti balansingizga qaytadi. 12 soatda raqam bo'lmasa ham pul o'zi qaytadi.</p><button className="btn full nm-ghost" disabled={busy} onClick={stop}>Navbatdan chiqish</button></> : <>
        <div className={'nm-card' + (cur.state === 'done' ? ' ok' : '')}>
          <small>{cur.state === 'done' ? 'Raqam' : `1. Shu raqamni ${cur.app.name}'ga yozing`}</small>
          {cur.phone ? <button className="nm-phone" onClick={() => copy(cur.phone, 'Raqam nusxalandi')}>{cur.phone}<Icon n="copy" size={19} /></button> : <div className="nm-phone dim">{cur.state === 'done' ? 'Admin sizga yubordi' : hand ? 'Admin raqamni yuboradi…' : 'Raqam olinmoqda…'}</div>}
          {(cur.state !== 'done' || cur.code) && <><hr />
          <small>{cur.state === 'done' ? 'Kodingiz' : hand ? '2. Kodni so\'rang, admin shu yerga yuboradi' : '2. Kod shu yerda o\'zi chiqadi'}</small></>}
          {cur.state === 'done' && !cur.code ? null : cur.state === 'done' ? <button className="nm-code" onClick={() => copy(cur.code, 'Kod nusxalandi')} aria-label={'Kod ' + cur.code}>{[...cur.code].map((x, i) => <i key={i} style={{ animationDelay: i * 70 + 'ms' }}>{x}</i>)}</button>
            : <div className="nm-code wait" aria-label="Kod kutilmoqda">{[0, 1, 2, 3, 4].map(i => <i key={i} style={{ animationDelay: i * 160 + 'ms' }} />)}</div>}
          {live && <><div className="nm-bar"><i style={{ width: Math.min(100, left / 12) + '%' }} /></div><p className="nm-t"><span>{cur.cancelling ? 'Bekor qilinyapti…' : 'Kod kutilmoqda'}</span><b>{mm}</b></p></>}
        </div>
        {cur.state === 'done' ? <><div className="nm-safe"><b><Icon n="shield" size={18} /> Akkaunt yo'qolmasligi uchun hozir qiling</b><ol><li>{cur.app.k === 'telegram' ? "Sozlamalar → Maxfiylik → Ikki bosqichli parol qo'ying" : 'Parol va ikki bosqichli himoyani yoqing'}</li><li>Tiklash uchun email yozing</li>{cur.app.k === 'telegram' && <><li>@SpamBot'ga /start yozing: akkda cheklov bor-yo'qligini aytadi</li><li>Birinchi kunlari notanishlarga ko'p yozmang va birdan ko'p guruhga qo'shilmang: Telegram yangi akkni cheklashi mumkin</li></>}</ol><p>Raqam bir martalik. Akkauntdan chiqib ketsangiz, unga yana kod olib bo'lmaydi.</p></div><button className="btn full" onClick={onClose}>Tayyor</button></>
          : hand ? <><p className="sub nm-hint">Bu raqamni admin bergan. Savol bo'lsa, chatga yozing.</p></>
          : <><p className="sub nm-hint">{cur.app.k === 'telegram' ? '«Kod boshqa qurilmaga yuborildi» deb chiqsa' : "Ilova raqam band yoki noto'g'ri desa"}, bekor qiling: pul qaytadi. Oynani yopsangiz ham kod botga keladi.</p>
            <button className="btn full nm-ghost" disabled={busy || cur.cancelling} onClick={stop}>{cur.cancelling ? 'Bekor qilinyapti, pul qaytadi' : 'Bekor qilish va pulni qaytarish'}</button></>}
      </>}
    </Sheet>);
  }
  if (pick) {
    const short = Math.max(0, pick.price - me.user.balance);
    return (<Sheet onClose={onClose}>{back(() => setPick(null), (APPN?.name ?? '') + ' uchun raqam')}
      <div className="nm-pick"><span>{pick.flag}</span><h2>{pick.name}</h2><strong>{som(pick.price)}</strong>{pick.stock > 0 && <small>{pick.stock.toLocaleString('ru-RU')} ta bor</small>}{pick.full > pick.price && <small>Pro narxi · oddiy {som(pick.full)}</small>}</div>
      {upsell(pick) && <button className="nm-up" onClick={onPro}><Icon n="crown" size={22} /><p><b>Pro bilan {som(pick.pro)}</b>Shu raqamda {som(pick.price - pick.pro)} tejaysiz</p><i>Pro olish</i></button>}
      <ProTip price={pick.price} full={pick.full} />
      <div className="nm-steps"><div><i>1</i><p><b>{pick.queue ? 'Avval navbatda turasiz' : 'Raqam darhol chiqadi'}</b>{pick.queue ? "Hozir navbat bor. Raqam tayyor bo'lsa, bot xabar beradi" : `Uni ${APPN?.name}'ga yozib, kod so'raysiz`}</p></div><div><i>2</i><p><b>Kod o'zi keladi</b>Shu oynada va botda ko'rinadi</p></div><div><i>3</i><p><b>Kelmasa pul qaytadi</b>{pick.queue ? 'Navbatdan ham istalgan payt chiqasiz, pul darhol qaytadi' : "20 daqiqada avtomatik yoki o'zingiz bekor qilasiz"}</p></div></div>
      <p className="sub nm-hint">Raqam bir martalik: kirgan zahoti ikki bosqichli parol va email qo'ying.</p>
      <button className="btn full" disabled={busy} onClick={buy}>{busy ? 'Kuting…' : short > 0 ? `${t("Balansni to'ldirish")}: ${som(short)}` : `${pick.queue ? 'Navbatga turish' : 'Raqam olish'} · ${som(pick.price)}`}</button>
    </Sheet>);
  }
  if (allO) { const to = (a: NumApp) => { setAllO(false); setAq(''); choose(a.id); }; return (<Sheet onClose={onClose}>{back(() => setAllO(false), 'Barcha ilovalar')}
    <label className="search nm-q"><Icon n="search" size={18} /><input autoFocus placeholder="Ilova yoki sayt nomi" value={aq} onChange={e => setAq(e.target.value)} /></label>
    {!found ? <div className="nm-list">{[0, 1, 2, 3, 4].map(i => <div key={i} className="nm-sk" />)}</div> : <div className="nm-list">
      {found.items.map(a => <button key={a.id} onClick={() => to(a)}><AppIco a={a} /><p><b>{a.name}</b></p><Icon n="chev" size={16} /></button>)}
      {aq.trim() && found.any && <button onClick={() => to(found.any!)}><AppIco a={found.any} /><p><b>{t('Boshqa ilova')}</b><small>Ro'yxatda yo'q ilova yoki sayt uchun</small></p><Icon n="chev" size={16} /></button>}
      {found.items.length === 0 && !found.any && <p className="sub" style={{ textAlign: 'center', padding: 20 }}>Bunday ilova topilmadi</p>}</div>}
  </Sheet>); }
  const s = q.trim().toLowerCase(), all = d?.items ?? [], vis = s ? all.filter(x => (x.name + ' ' + tr(x.name) + ' ' + x.cc).toLowerCase().includes(s)) : seg === 'top' ? all.filter(x => x.top).sort((a, b) => a.rank - b.rank || a.price - b.price) : all, best = all.filter(x => x.top && upsell(x)).sort((a, b) => a.rank - b.rank)[0] ?? all.find(upsell);
  return (<Sheet onClose={onClose}>
    <div className="nm-hero"><img src="/svc/numbers.svg" alt="" /><div><h2>Raqamlar</h2><p>Yangi akkaunt ochish uchun. Kod kelmasa pul qaytadi.</p></div></div>
    {err ? <div className="empty"><b>{err}</b><button className="btn sm" style={{ marginTop: 12 }} onClick={load}>Qayta urinish</button></div> : !d ? <div className="nm-list">{[0, 1, 2, 3, 4].map(i => <div key={i} className="nm-sk" />)}</div> : <>
      {d.mine.filter(m => ['wait', 'buying', 'queue', 'manual'].includes(m.state)).map(m => <button key={m.id} className="nm-open" onClick={() => show(m)}><AppIco a={m.app} /><p><b>{m.phone || (m.state === 'queue' ? 'Navbatda' : 'Raqam olinmoqda')}</b>{m.phone ? 'Kod kutilmoqda' : `${m.app.name}, ${m.name}`}</p><Icon n="chev" size={18} /></button>)}
      {d.apps.length > 0 && <div className="nm-apps" key={d.apps[0].id}>{d.apps.map(a => <button key={a.id} className={a.id === app ? 'on' : ''} aria-pressed={a.id === app} onClick={() => choose(a.id)}><AppIco a={a} /><b>{a.name}</b><small>{a.from ? (isRub() ? 'от ' + inRub(a.from) : som(a.from).replace(" so'm", '') + ' dan') : ' '}</small></button>)}</div>}
      {d.apps.length > 0 && <button className="nm-all" onClick={() => setAllO(true)}><Icon n="search" size={17} /> Boshqa ilovani qidirish <Icon n="chev" size={16} /></button>}
      {best && <button className="nm-up" onClick={onPro}><Icon n="crown" size={22} /><p><b>Pro bilan arzonroq</b>{best.name}: <s>{bare(best.price)}</s> {som(best.pro)}</p><i>Pro olish</i></button>}
      <label className="search nm-q"><Icon n="search" size={18} /><input placeholder="Davlat nomi" value={q} onChange={e => setQ(e.target.value)} /></label>
      {!s && <div className="seg nm-seg"><button className={seg === 'cheap' ? 'on' : ''} onClick={() => setSeg('cheap')}>Eng arzoni</button><button className={seg === 'top' ? 'on' : ''} onClick={() => setSeg('top')}>Ommabop davlatlar</button></div>}
      {all.some(x => x.full > x.price) && <p className="nm-pro"><Icon n="crown" size={16} /> Sizda Pro bor: narxlar arzonroq. Chizilgani oddiy narx.</p>}
      <div className="nm-list">{d.app !== app ? [0, 1, 2, 3].map(i => <div key={i} className="nm-sk" />) : vis.map((x, i) => <button key={x.cid} onClick={() => setPick(x)}><span className="fl">{x.flag}</span><p><b>{x.name}</b>{i === 0 && !s && seg === 'cheap' && <small className="nm-best">Eng arzon</small>}{x.good && <small className="nm-best">Ishonchli</small>}{x.stock > 0 && <small>{x.stock.toLocaleString('ru-RU')} ta bor</small>}{x.rate !== null && <small>{x.rate}% ida kod kelgan</small>}</p><strong>{x.full > x.price && <s>{som(x.full)}</s>}{som(x.price)}{upsell(x) && <em><Icon n="crown" size={12} /> {som(x.pro)}</em>}</strong></button>)}
        {d.app === app && vis.length === 0 && <p className="sub" style={{ textAlign: 'center', padding: 20 }}>{s ? 'Bunday davlat topilmadi' : "Hozir raqam yo'q, birozdan keyin kiring"}</p>}</div>
      {d.limit > 0 && all.length > 0 && <p className="sub nm-hint">Bugun yana {d.left} ta raqam olishingiz mumkin.</p>}
      {d.mine.some(m => m.state === 'done') && <><h3 className="nm-h">Olgan raqamlarim</h3><div className="nm-list">{d.mine.filter(m => m.state === 'done').map(m => <button key={m.id} onClick={() => show(m)}><AppIco a={m.app} /><p><b>{m.phone || m.name}</b><small>{m.flag} {m.code ? 'Kod ' + m.code : 'Admin bergan'}</small></p><Icon n="chev" size={16} /></button>)}</div></>}
    </>}
  </Sheet>);
}

function ServicesSheet({ title, products, cat, me, onClose, onTopup, onDone, onPro }: { onPro: () => void; title: string; products: any[]; cat: any; me: Me; onClose: () => void; onTopup: (amount: number) => void; onDone: () => void }) {
  const kind0 = products[0]?.kind || (title === 'Premium' ? 'premium' : 'stars');
  const isPrem = kind0 === 'premium';
  const num = (p: any) => p.n ?? (Number((String(p.title).match(/\d+/) || ['1'])[0]) || 1);
  const auto: any[] = cat?.enabled ? (isPrem ? (cat.premium || []).map((x: any) => ({ id: 'fp' + x.months, auto: true, kind: 'premium', n: x.months, title: `Premium ${x.months} oy`, price: x.price, full: x.full, pro: x.pro })) : (cat.stars || []).map((x: any) => ({ id: 'fs' + x.n, auto: true, kind: 'stars', n: x.n, title: `${x.n} Stars`, price: x.price, full: x.full, pro: x.pro }))) : [];
  const [custom, setCustom] = useState(''), [cOpen, setCOpen] = useState(false), [cPrice, setCPrice] = useState<{ price: number; pro: number; full: number } | null>(null);
  const cn = Math.round(Number(custom));
  useEffect(() => {
    setCPrice(null);
    if (isPrem || !cat?.enabled || !(cn >= 50 && cn <= 100000)) return;
    const h = setTimeout(() => api<any>(`/fragment/price?kind=stars&n=${cn}`).then(setCPrice).catch(() => {}), 350);
    return () => clearTimeout(h);
  }, [cn, isPrem, cat]);
  const manual = isPrem && auto.length ? products.filter(p => ![3, 6, 12].includes(num(p))) : (auto.length ? [] : products);
  const list = [...auto, ...manual].sort((x, y) => (isPrem ? num(x) - num(y) : x.price - y.price));
  const own = me.user.username ? '@' + me.user.username : '';
  const [selId, setSelId] = useState<number | string>(isPrem ? (list[1] || list[0])?.id : list[0]?.id);
  const [target, setTarget] = useState(own), [other, setOther] = useState(!own), [all, setAll] = useState(false), [busy, setBusy] = useState(false);
  const [hist, setHist] = useState<any[] | null>(null), [found, setFound] = useState<any>(undefined);
  useEffect(() => {
    const u = target.replace(/^@/, '');
    if (!other || u.length < 4) { setFound(undefined); return; }
    const h = setTimeout(async () => {
      try {
        const r = auto.length ? await api<any>(`/fragment/recipient?kind=${isPrem ? 'premium' : 'stars'}&u=${encodeURIComponent(u)}`) : null;
        if (r) return setFound({ name: r.name, photo_url: r.photo, username: u, tg: true, premium: !!r.premium });
        const d = await api<any>('/lookup?u=' + encodeURIComponent(u));
        setFound(d || null);
      } catch { setFound(null); }
    }, 350);
    return () => clearTimeout(h);
  }, [target, other]);
  const cSel = !isPrem && selId === 'custom' && cPrice ? { id: 'custom', auto: true, kind: 'stars', n: cn, title: `${cn} Stars`, ...cPrice } : null;
  const sel = cSel || (selId === 'custom' ? null : list.find(p => p.id === selId) || list[0]);
  const short = sel ? Math.max(0, sel.price - me.user.balance) : 0;
  const per = (p: any) => p.price / num(p);
  const base = list.length ? Math.max(...list.map(per)) : 0;
  const disc = (p: any) => base > 0 ? Math.round(100 - per(p) / base * 100) : 0;
  const maxDisc = Math.max(0, ...list.map(disc));
  const shown = !isPrem && !all ? list.slice(0, 3) : list;
  const buy = async () => {
    if (short > 0) return onTopup(short);
    setBusy(true);
    try {
      if (sel.auto) { const r = await api<any>('/fragment/order', { body: { kind: sel.kind, n: sel.n, target, price: sel.price } }); toast(r.status === 'sent' ? `⏳ ${sel.title} yuborilyapti, hozir tushadi` : r.status === 'done' ? `✅ ${sel.title} yuborildi!` : 'Buyurtma qabul qilindi. Tez orada beriladi'); }
      else { await api('/order', { body: { product_id: sel.id, target } }); toast('Buyurtma qabul qilindi. Admin tez orada beradi'); }
      onDone();
    } catch (e) { fail(e); } finally { setBusy(false); }
  };
  const showHist = () => api<any[]>('/my/orders').then(setHist).catch(fail);
  const stLabel: Record<string, string> = { pending: '⏳ Kutilmoqda', done: '✅ Berildi', refunded: '↩️ Qaytarildi' };
  if (hist) return (<Sheet onClose={onClose}>
    <h2>{t('Xaridlar tarixi')}</h2>
    {hist.length === 0 ? <p className="sub">{t('Hozircha xaridlar yo\'q')}</p> : hist.map(o => (
      <div key={o.id} className="row"><div className="mid"><b>{o.title}</b><small>{o.target} · {new Date(o.created_at * 1000).toLocaleDateString()}</small></div><div style={{ textAlign: 'right' }}><b>{som(o.price)}</b><small style={{ display: 'block' }}>{stLabel[o.status] || o.status}</small></div></div>))}
    <button className="btn sm alt" style={{ marginTop: 10 }} onClick={() => setHist(null)}>{t('Orqaga')}</button>
  </Sheet>);
  return (<Sheet onClose={onClose}>
    <h2 className="h2i"><span className={'si ' + (isPrem ? 's2' : 's1')}><Icon n={isPrem ? 'gem' : 'star'} size={20} /></span>{title}</h2>
    <p className="sub">{isPrem ? t("O'zingiz yoki yaqinlaringiz uchun Premium — so'mda.") : t("O'zingiz yoki yaqinlaringiz uchun Stars — so'mda.")}</p>
    <h3 className="stt">{t('Kimga?')}</h3>
    {!other && own ? <div className="who"><span className="av">{me.user.photo_url ? <img src={me.user.photo_url} alt="" /> : (me.user.first_name || own)[0]}</span><b>{me.user.first_name || own}</b><small>({t('siz')})</small><button className="wx" aria-label="x" onClick={() => { setOther(true); setTarget('@'); }}>✕</button></div>
      : <div className="who"><input className="field" style={{ margin: 0 }} placeholder="@username" value={target} onChange={e => setTarget(e.target.value.trim().slice(0, 33))} />{own && <button className="wx" aria-label="x" onClick={() => { setOther(false); setTarget(own); }}>↺</button>}</div>}
    {other && found && <div className="who2"><span className="av si" style={{ width: 36, height: 36, borderRadius: '50%', overflow: 'hidden', background: '#2f4a8a' }}>{found.photo_url ? <img src={found.photo_url} alt="" referrerPolicy="no-referrer" onError={e => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }} style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : (found.name || '?')[0]}</span><div><b>{found.name}</b><small style={{ display: 'block', opacity: .6 }}>@{found.username}</small></div><span style={{ marginLeft: 'auto' }}>{found.premium ? '⭐' : '✅'}</span></div>}
    {other && found?.premium && <div className="warn" style={{ margin: '8px 0', padding: '10px 12px', borderRadius: 12, background: '#2a2420', color: '#ffb86b' }}>⭐ Bu foydalanuvchida Premium allaqachon bor — qayta berib bo'lmaydi.</div>}
    {other && found === null && target.length > 4 && <div className="who2 no">⚠️ {auto.length ? t("Bu username Telegram'da topilmadi. To'g'riligini tekshiring.") : t("Bu foydalanuvchi ilovamizda topilmadi. @username to'g'riligini tekshiring — noto'g'ri bo'lsa, boshqa odamga ketishi mumkin.")}</div>}
    <h3 className="stt">{isPrem ? t('Muddatni tanlang') : t("To'plamni tanlang")}{isPrem && maxDisc > 0 && <span className="pct2">-{maxDisc}%</span>}</h3>
    {shown.map(p => (
      <button key={p.id} className={'opt' + (p.id === sel?.id ? ' on' : '')} onClick={() => setSelId(p.id)}>
        <span className={'radio' + (p.id === sel?.id ? ' on' : '')} />
        <span className="ot"><b>{p.title}</b>{isPrem && num(p) > 1 && <small>{som(Math.round(per(p)))} / {t('oy')}</small>}{!isPrem && p.auto && p.n === 50 && cat?.promo && <small>Pro narx, haftasiga {cat.week} marta</small>}</span>
        {isPrem && disc(p) > 0 && <span className="pct2">-{disc(p)}%</span>}
        <b className="op">{p.full > p.price && <s className="old">{bare(p.full)}</s>}{som(p.price)}<ProPrice price={p.price} pro={p.pro} /></b>
      </button>))}
    {(isPrem || sel?.n !== 50 || me.perk === 'sub') && <ProTip price={sel?.price} pro={sel?.pro} full={sel?.full} onPro={onPro} />}
    {!isPrem && sel?.n === 50 && !HIDE_PRO && cat?.pro50 > 0 && cat.pro50 < (list.find(p => p.n === 50)?.price || 0) && <button className="nm-up" onClick={onPro}><Icon n="crown" size={22} /><p><b>Pro bilan 50 Stars {som(cat.pro50)}</b><span>Shu xaridda {som((list.find(p => p.n === 50)?.price || 0) - cat.pro50)} tejaysiz. </span><span>Haftasiga {cat.week} marta shu narxda</span></p><i>Pro olish</i></button>}
    {!isPrem && list.length > 3 && <button className="more" onClick={() => setAll(v => !v)}>{all ? t('Kamroq') : t("Barcha to'plamlar")} {all ? '▴' : '▾'}</button>}
    {!isPrem && auto.length > 0 && <>
      <button className="more" onClick={() => { setCOpen(v => !v); setSelId('custom'); }}>{t('Boshqa miqdor')} {cOpen ? '▴' : '▾'}</button>
      {cOpen && <><input className="field" inputMode="numeric" placeholder={t('Stars soni (50 dan)')} value={custom} onChange={e => { setCustom(e.target.value.replace(/\D/g, '').slice(0, 6)); setSelId('custom'); }} />
        {cn > 0 && cn < 50 && <p className="sub">{t('Kamida 50 Stars')}</p>}</>}
    </>}
    <div className="note" style={{ margin: '12px 0' }}>{sel?.auto ? `⚡ ${t('Avtomatik: to\'lovdan so\'ng bir necha daqiqada Telegram akkauntga tushadi.')}` : `🕑 ${t('Admin qo\'lda beradi, odatda tez. Bera olmasa — pul to\'liq qaytariladi.')}`}</div>
    <button className="btn full" disabled={busy || target.length < 5 || !sel || (!!sel?.auto && other && !found) || (isPrem && other && !!found?.premium)} onClick={buy}>{short > 0 ? `${t("Balansni to'ldirish")}: ${som(short)}` : busy ? t('Kuting…') : `${sel?.title} — ${som(sel?.price || 0)}`}</button>
    {sel?.auto && <AddBundle onAdded={onClose} item={target.length < 5 || (other && !found) || (isPrem && other && !!found?.premium) ? null : { type: sel.kind, n: sel.n, target, title: sel.title, sub: target }} />}
    <p className="sub" style={{ textAlign: 'center', margin: '10px 0 0' }}>{t('Balansingiz')}: {som(me.user.balance)}{short > 0 && <> · <a onClick={() => onTopup(short)}>{t("To'ldirish")}</a></>}</p>
    <p className="sub" style={{ textAlign: 'center', margin: '6px 0 0' }}><a onClick={showHist}>{t('Xaridlar tarixi')}</a></p>
  </Sheet>);
}

function FilterSheet({ title, list, value, onPick, onClose }: { title: string; list: { name: string; n: number; img?: string | null }[]; value: string; onPick: (v: string) => void; onClose: () => void }) {
  const [q, setQ] = useState('');
  const sum = list.reduce((s, x) => s + x.n, 0);
  const shownList = list.filter(x => x.name.toLowerCase().includes(q.trim().toLowerCase()));
  return (<Sheet onClose={onClose}>
    <h2>{t(title)}</h2>
    <label className="search" style={{ marginBottom: 10 }}><Icon n="search" size={18} /><input placeholder={t('Atribut bo\'yicha qidirish')} value={q} onChange={e => setQ(e.target.value)} /></label>
    <div className="fl">
      <button className="frow" onClick={() => onPick('')}><span className={'radio' + (!value ? ' on' : '')} /><span className="fav">∗</span><b>{t('Hammasi')}</b><small>{sum}</small></button>
      {shownList.map(x => (
        <button key={x.name} className="frow" onClick={() => onPick(x.name)}>
          <span className={'radio' + (value === x.name ? ' on' : '')} />
          {x.img ? <img className="fav" src={x.img} alt="" loading="lazy" /> : <span className="fav" style={{ background: `hsl(${[...x.name].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7)} 45% 32%)` }}>{x.name[0]}</span>}
          <b>{x.name}</b>
          {sum > 0 && <span className="pct">{x.n / sum < 0.001 ? '<0.1' : Math.round(x.n / sum * 1000) / 10}%</span>}
          <small>{x.n}</small>
        </button>))}
      {shownList.length === 0 && <p className="sub">{t('Hech narsa topilmadi')}</p>}
    </div>
  </Sheet>);
}

/** TON sotib olish: narx har daqiqada yangilanadi, TON mijozning o'z hamyoniga ketadi */
interface TonOrder { id: number; ton: string; price: number; address: string; memo: string; status: string; hash: string }
const shortA = (a: string) => a.slice(0, 6) + '…' + a.slice(-6);
function TonSheet({ onClose, onTopup, onRefresh }: { onClose: () => void; onTopup: (amount: number) => void; onRefresh: () => void }) {
  const [d, setD] = useState<any>(null), [err, setErr] = useState(''), [ton, setTon] = useState('1'), [addr, setAddr] = useState(''), [memo, setMemo] = useState(''), [ask, setAsk] = useState(false), [busy, setBusy] = useState(false), [o, setO] = useState<TonOrder | null>(null);
  const load = useCallback(() => api<any>('/ton').then(r => { setD(r); setErr(''); }).catch(e => setErr(e.message)), []);
  useEffect(() => { load(); const i = setInterval(load, 60_000); return () => clearInterval(i); }, [load]);
  const wait = o?.status === 'pending', oid = o?.id;
  useEffect(() => { if (!wait) return; const i = setInterval(() => api<TonOrder>('/ton/' + oid).then(x => { setO(x); if (x.status !== 'pending') { onRefresh(); load(); } }).catch(() => {}), 4000); return () => clearInterval(i); }, [wait, oid]);
  const n = Math.round((Number(ton.replace(',', '.')) || 0) * 100) / 100, price = d?.price ? Math.ceil(n * d.price / 100 - 1e-9) * 100 : 0, a = addr.trim(), okA = /^[A-Za-z0-9_+/=-]{48}$/.test(a), lack = d ? price - d.can : 0;
  const link = (h: string) => { const u = 'https://tonviewer.com/transaction/' + h; tg?.openLink ? tg.openLink(u) : window.open(u); };
  const buy = async () => { setBusy(true); try { setO(await api<TonOrder>('/ton', { body: { ton: n, address: a, memo: memo.trim(), price } })); setAsk(false); onRefresh(); } catch (e) { fail(e); setAsk(false); load(); } finally { setBusy(false); } };
  const hero = <div className="nm-hero tn-hero"><img src="/svc/ton.svg" alt="" /><div><h2>TON sotib olish</h2><p>To'g'ridan-to'g'ri hamyoningizga, odatda 1 daqiqada.</p></div></div>;
  if (o) return (<Sheet onClose={onClose}>{hero}
    <div className="nm-end"><span className={'tn-st ' + o.status}><Icon n={o.status === 'done' ? 'check' : o.status === 'pending' ? 'clock' : 'x'} size={34} sw={2.2} /></span><h2>{o.ton} TON</h2>
      <p className="sub">{o.status === 'done' ? 'Hamyoningizga yuborildi' : o.status === 'pending' ? "Yuborilyapti. Oynani yopsangiz ham bo'ladi, bot xabar beradi." : "Yuborilmadi, pul balansingizga qaytdi"}</p></div>
    <div className="sum"><div>Manzil<b>{shortA(o.address)}</b></div>{o.memo && <div>Memo<b>{o.memo}</b></div>}<div>To'landi<b>{som(o.price)}</b></div></div>
    {o.hash && <button className="btn full nm-ghost" onClick={() => link(o.hash)}>Tranzaksiyani ko'rish</button>}
    {wait ? <button className="btn full nm-ghost" onClick={onClose}>Yopish</button> : <button className="btn full" style={{ marginTop: 10 }} onClick={() => { setO(null); load(); }}>Yana olish</button>}</Sheet>);
  if (ask) return (<Sheet onClose={onClose}>{hero}
    <div className="sum"><div>Olasiz<b>{n} TON</b></div><div>1 TON<b>{som(d.price)}</b></div>{memo.trim() && <div>Memo<b>{memo.trim()}</b></div>}<div className="tot">To'laysiz<b>{som(price)}</b></div></div>
    <div className="tn-addr"><small>Shu manzilga ketadi</small><b translate="no">{a}</b></div>
    <div className="note" style={{ margin: '14px 0', borderColor: '#f5a524' }}><b>Manzilni tekshiring.</b> <span>Yuborilgan TON'ni hech kim qaytara olmaydi, biz ham.</span>{!memo.trim() && <span> Birja manzili bo'lsa memo ham yozing.</span>}</div>
    <button className="btn full" disabled={busy} onClick={buy}>{busy ? t('Kuting…') : "Manzil to'g'ri, sotib olish"}</button>
    <button className="btn full nm-ghost" style={{ marginTop: 10 }} disabled={busy} onClick={() => setAsk(false)}>Orqaga</button></Sheet>);
  return (<Sheet onClose={onClose}>{hero}
    {err ? <div className="empty"><b>{err}</b><button className="btn sm" style={{ marginTop: 12 }} onClick={load}>Qayta urinish</button></div> : !d ? <div className="nm-sk" /> : !d.on || !d.price || !d.max ? <div className="empty"><b>{d.on && !d.price ? 'Kurs hozir olinmadi' : 'Hozir TON tugagan'}</b><p className="sub">Birozdan keyin kiring</p></div> : <>
      <div className="tn-rate"><p>1 TON<small>Kurs har daqiqada yangilanadi</small></p><strong>{som(d.price)}</strong></div>
      <label className="sub">Necha TON olasiz?</label>
      <input className="field" inputMode="decimal" value={ton} onChange={e => setTon(e.target.value.replace(/[^\d.,]/g, '').slice(0, 7))} />
      <div className="chips">{[0.5, 1, 2, 3, 5].filter(x => x <= d.max).map(x => <button key={x} className="chip" onClick={() => setTon(String(x))}>{x} TON</button>)}</div>
      <label className="sub">TON hamyoningiz manzili</label>
      <input className="field" placeholder="UQ… yoki EQ…" autoComplete="off" autoCapitalize="off" spellCheck={false} value={addr} onChange={e => setAddr(e.target.value.trim().slice(0, 70))} />
      {!a && d.mine[0] && <div className="chips"><button className="chip" onClick={() => { setAddr(d.mine[0].address); setMemo(d.mine[0].memo); }}>{shortA(d.mine[0].address)}</button></div>}
      {a && !okA && <p className="sub" style={{ color: 'var(--red)' }}>Manzil to'liq emas. Hamyondan nusxalab qo'ying</p>}
      <label className="sub">Memo (faqat birja uchun)</label>
      <input className="field" placeholder="Bo'sh qoldirsa bo'ladi" autoComplete="off" value={memo} onChange={e => setMemo(e.target.value.slice(0, 100))} />
      <div className="sum"><div>To'laysiz<b>{som(price)}</b></div></div>
      {n > d.max ? <button className="btn full" disabled>{`Hozir ko'pi bilan ${d.max} TON`}</button> : n < d.min ? <button className="btn full" disabled>{`Eng kami ${d.min} TON`}</button>
        : lack > 0 ? <><button className="btn full" onClick={() => onTopup(lack)}>Balansni to'ldirish</button><p className="sub" style={{ marginTop: 10 }}>TON faqat to'ldirilgan pulga beriladi, bonus pulga emas.</p></>
        : <button className="btn full" disabled={!okA} onClick={() => setAsk(true)}>Davom etish</button>}
      {d.mine.length > 0 && <><h3 className="nm-h">Oldingi xaridlar</h3><div className="nm-list">{d.mine.map((m: TonOrder) => <button key={m.id} onClick={() => setO(m)}><p><b>{m.ton} TON</b><small>{shortA(m.address)}</small></p><strong>{som(m.price)}</strong><Icon n="chev" size={16} /></button>)}</div></>}
    </>}
  </Sheet>);
}
function TonTopup({ info, onClose }: { info: { rate: number; min: number; max: number }; onClose: () => void }) {
  const [ton, setTon] = useState('1'), [p, setP] = useState<any>(null), [st, setSt] = useState<any>(null), [busy, setBusy] = useState(false);
  const n = Number(ton.replace(',', '.')) || 0;
  const send = async () => { setBusy(true); try { setP(await api('/topup/ton', { body: { ton: n } })); } catch (e) { fail(e); } finally { setBusy(false); } };
  const done = st?.status === 'approved';
  useEffect(() => { if (!p || done) return; const t = setInterval(() => { api(`/topup/ton/${p.id}`).then(setSt).catch(() => {}); }, 5000); return () => clearInterval(t); }, [p, done]);
  const copy = async (t: string, m: string) => toast(await copyText(t) ? m : "Nusxalab bo'lmadi");
  if (done) return (<><div className="note" style={{ margin: '16px 0' }}>✅ <b>{som(st.amount)}</b> balansingizga tushdi!</div><button className="btn full" onClick={onClose}>Zo'r</button></>);
  if (p) return (<>
    <div className="sum" style={{ marginTop: 14 }}>
      <div>Yuborasiz<b className="copy" onClick={() => copy(p.ton, 'Miqdor nusxalandi')}>{p.ton} TON <Icon n="copy" size={15} /></b></div>
      <div>Balansga tushadi<b>{som(p.amount)}</b></div>
      <div>Kod (izoh)<b className="copy" onClick={() => copy(p.code, 'Kod nusxalandi')}>{p.code} <Icon n="copy" size={15} /></b></div>
      <div>Manzil<b className="copy" onClick={() => copy(p.address, 'Manzil nusxalandi')}>{p.address.slice(0, 6)}…{p.address.slice(-6)} <Icon n="copy" size={15} /></b></div>
    </div>
    <button className="btn full" onClick={() => tg?.openLink ? tg.openLink(p.link) : window.open(p.link)}>💎 Tonkeeper'da to'lash</button>
    <div className="note" style={{ margin: '14px 0', borderColor: '#f5a524' }}>Boshqa hamyondan yuborsangiz, izohga (comment / memo) <b>{p.code}</b> kodini albatta yozing. Kodsiz pul avtomatik tushmaydi. Faqat <b>TON</b> yuboring, USDT emas.</div>
    <p className="sub">Kurs 15 daqiqa ushlab turiladi. ⏳ To'lov kutilmoqda, odatda 1-2 daqiqada tushadi. Bu oynani yopsangiz ham bot xabar beradi.</p>
    <button className="btn sm alt" onClick={() => setP(null)}>Boshqa miqdor</button></>);
  return (<>
    <p className="sub">Necha TON yuborasiz? 1 TON = <b>{som(info.rate)}</b></p>
    <input className="field" inputMode="decimal" value={ton} onChange={e => setTon(e.target.value.replace(/[^\d.,]/g, '').slice(0, 8))} />
    <div className="chips">{[1, 2, 5, 10].map(a => <button key={a} className="chip" onClick={() => setTon(String(a))}>{a} TON</button>)}</div>
    <div className="sum"><div>Balansingizga tushadi<b>≈ {som(Math.floor(n * info.rate))}</b></div></div>
    <button className="btn full" disabled={busy || n < info.min || n > info.max} onClick={send}>{busy ? t('Kuting…') : n < info.min ? `Eng kami ${info.min} TON` : 'Davom etish'}</button></>);
}
function TopupSheet({ preset, onClose }: { preset: number; onClose: () => void }) {
  const [amount, setAmount] = useState(String(Math.max(5000, Math.ceil(preset / 1000) * 1000))), [res, setRes] = useState<any>(null), [busy, setBusy] = useState(false);
  const ru = getLang() === 'ru', [rub, setRubl] = useState(() => String(Math.max(50, Math.ceil(preset / rubToSom(100) * 100)))), [claim, setClaim] = useState(false), [uzCard, setUzCard] = useState(false), inR = isRub() && !uzCard;
  useEffect(() => { if (isRub()) setAmount(String(Math.max(5000, rubToSom(Number(rub))))); }, [rub]);
  const [ti, setTi] = useState<any>(null), [way, setWay] = useState<'card' | 'ton'>('card');
  useEffect(() => { api<any>('/topup/ton').then(setTi).catch(() => {}); }, []);
  useEffect(() => { api<any>('/topup/open').then(r => r && setRes(r)).catch(() => {}); }, []);
  useEffect(() => { if (res && isRub()) setRubl(String(Math.max(1, Math.floor(res.amount / (rubToSom(1000) / 1000))))); }, [res]); // qayta ochilganda ham o'sha summa
  const send = async () => {
    setBusy(true);
    try { const r = await api('/topup', { body: { amount: Number(amount) } }); setRes(r); if (r.payUrl) (tg?.openLink ? tg.openLink(r.payUrl) : window.open(r.payUrl)); } catch (e) { fail(e); } finally { setBusy(false); }
  };
  return (<Sheet onClose={onClose}>
    <h2>{t("Balansni to'ldirish")}</h2>
    {ti?.on && <div className="chips" style={{ marginTop: 12 }}><button className={'chip' + (way === 'card' ? ' on' : '')} onClick={() => setWay('card')}>💳 Karta</button><button className={'chip' + (way === 'ton' ? ' on' : '')} onClick={() => setWay('ton')}>💎 TON</button></div>}
    {way === 'ton' && ti?.on ? ti.why ? <p className="note">TON bilan to'lov hozir vaqtincha ishlamayapti ({ti.why === 'wallet' ? "bot hamyoni ulanmagan" : "kurs olinmadi"}). Karta bilan to'ldiring yoki birozdan keyin kiring.</p> : <TonTopup info={ti} onClose={onClose} /> : claim ? <ClaimForm amount={res?.amount} rub={isRub() ? Number(rub) || 0 : undefined} onClose={onClose} /> : res ? <><div className="note" style={{ margin: '16px 0' }}><b>So'rov #{res.id}</b></div>
      {res.other ? <div className="note" style={{ marginBottom: 12, borderColor: '#f5a524' }}>Sizda to'lanmagan <b>{isRub() ? exactSom(res.other) : som(res.other)}</b> lik to'lov bor. Avval uni to'lang yoki «Bekor qilish» ni bosing, keyin boshqa summa yozing.</div> : null}
      {res.card ? <div className="sum">
        <div>Karta<b className="copy" onClick={() => { navigator.clipboard?.writeText(res.card.number.replace(/\s/g, '')); toast('Karta raqami nusxalandi'); }}>{res.card.number} <Icon n="copy" size={15} /></b></div>
        {res.card.holder && <div>Egasi<b>{res.card.holder}</b></div>}
        {inR ? <div>Переведите<b className="copy" onClick={async () => { toast(await copyText(rub) ? 'Summa nusxalandi' : "Nusxalab bo'lmadi"); }}>{rub} ₽ <Icon n="copy" size={15} /></b></div> : <div>Aniq summa<b className="copy" onClick={() => { navigator.clipboard?.writeText(String(res.amount)); toast('Summa nusxalandi'); }}>{exactSom(res.amount)} <Icon n="copy" size={15} /></b></div>}
      </div> : <p className="sub">To'lov rekvizitlari hali kiritilmagan, administrator siz bilan bog'lanadi.</p>}
      {inR ? <div className="note" style={{ marginBottom: 14 }}><b>Как оплатить из России</b><ol style={{ margin: '6px 0 0', paddingLeft: 18, lineHeight: 1.5 }}><li>В приложении банка: переводы за границу → Узбекистан → по номеру карты.</li><li>Вставьте номер карты и отправьте <b>{rub} ₽</b>. Комиссия банка оплачивается отдельно.</li><li>Нажмите кнопку ниже и пришлите чек. Зачислим столько, сколько придёт на карту.</li></ol></div>
      : <div className="note" style={{ marginBottom: 14 }}>Kartaga aynan <b>{isRub() ? exactSom(res.amount) : som(res.amount)}</b> o'tkazing, summa to'liq balansingizga tushadi. Bu summa <b>5 daqiqa</b> faqat sizga ajratilgan: shu vaqt ichida o'tkazing. To'lov tasdiqlangach xabar keladi.</div>}
      {ru && <button className="btn full" style={{ marginBottom: 8 }} onClick={() => setClaim(true)}>{inR ? 'Я перевёл, отправить чек' : 'Сумма пришла другая, отправить чек'}</button>}
      {isRub() && <p className="sub" style={{ textAlign: 'center' }}><a onClick={() => setUzCard(v => !v)}>{uzCard ? 'Плачу из России, в рублях' : 'Плачу с карты Узбекистана (HUMO, UZCARD)'}</a></p>}
      <button className={ru ? 'btn full alt' : 'btn full'} onClick={onClose}>Tushunarli</button>
      <button className="btn sm alt" style={{ marginTop: 8 }} onClick={async () => { try { const c = await api<any>(`/topup/${res.id}/cancel`, { body: {} }); toast(c.paid ? "To'lovingiz tushgan ekan, balansga qo'shildi" : "To'lov bekor qilindi"); onClose(); } catch (e) { fail(e); } }}>Bekor qilish</button></> : <>
      <p className="sub">Summani kiriting</p>
      {isRub() ? <><input className="field" inputMode="numeric" value={rub} onChange={e => setRubl(e.target.value.replace(/\D/g, '').slice(0, 6))} />
        <p className="sub" style={{ marginTop: -6 }}>Минимум 50 ₽. На баланс зачислится сумма, которая придёт на карту.</p>
        <div className="chips">{[100, 300, 500, 1000, 3000].map(a => <button key={a} className="chip" onClick={() => setRubl(String(a))}>{a} ₽</button>)}</div></>
      : <><input className="field" inputMode="numeric" value={amount} onChange={e => setAmount(e.target.value.replace(/\D/g, '').slice(0, 8))} />
      <div className="chips">{[5000, 10000, 25000, 50000, 100000].map(a => <button key={a} className="chip" onClick={() => setAmount(String(a))}>{exactSom(a)}</button>)}</div></>}
      <button className="btn full" disabled={busy || Number(amount) < 5000 || (isRub() && Number(rub) < 50)} onClick={send}>{busy ? t('Kuting…') : t("So'rov yuborish")}</button>
      {ru && <button className="btn sm alt" style={{ marginTop: 8 }} onClick={() => setClaim(true)}>Уже перевёл, отправить чек</button>}
    </>}
  </Sheet>);
}

/** Rossiyadan o'tkazma: bank summani o'zi aylantiradi, shuning uchun chek bilan tasdiqlanadi */
function ClaimForm({ amount, rub, onClose }: { amount?: number; rub?: number; onClose: () => void }) {
  const [sum, setSum] = useState(rub ? String(rub) : rub === undefined && amount ? String(amount) : ''), inR = rub !== undefined, [pic, setPic] = useState<{ mime: string; data: string } | null>(null), [busy, setBusy] = useState(false);
  const send = async () => { setBusy(true); try { await api('/topup/claim', { body: { ...(inR ? { rub: Number(sum) } : { amount: Number(sum) }), ...pic } }); toast("Chek yuborildi. Admin tekshirib, balansga qo'shadi"); onClose(); } catch (e) { fail(e); } finally { setBusy(false); } };
  return (<>
    <h3 className="stt">Чек перевода</h3>
    <p className="sub">{inR ? 'Сколько рублей вы перевели, без комиссии банка?' : 'Сколько сумов получил получатель? Эта сумма указана в чеке банка.'}</p>
    <input className="field" inputMode="numeric" placeholder={inR ? 'Сумма в рублях' : 'Сумма в сумах'} value={sum} onChange={e => setSum(e.target.value.replace(/\D/g, '').slice(0, 8))} />
    <label className="btn full alt" style={{ marginBottom: 10 }}>{pic ? '✓ Чек прикреплён, заменить' : 'Прикрепить скриншот чека'}<input type="file" accept="image/*" hidden onChange={async e => { const f = e.target.files?.[0]; if (f) try { setPic(await shrink(f)); } catch (x) { fail(x); } }} /></label>
    <div className="note" style={{ marginBottom: 12 }}>Админ проверит поступление на карту и зачислит деньги. Бот пришлёт сообщение.</div>
    <button className="btn full" disabled={busy || Number(sum) < (inR ? 50 : 5000) || !pic} onClick={send}>{busy ? t('Kuting…') : 'Отправить чек'}</button>
  </>);
}

function WithdrawSheet({ onClose }: { onClose: () => void }) {
  const [d, setD] = useState<any>(null), [amount, setAmount] = useState(''), [all, setAll] = useState(false), [card, setCard] = useState(() => localStorage.getItem('wcard') || ''), [busy, setBusy] = useState(false);
  const load = () => api('/withdrawals').then(setD).catch(fail);
  useEffect(() => { load(); }, []);
  const fmtCard = (v: string) => v.replace(/\D/g, '').slice(0, 19).replace(/(.{4})/g, '$1 ').trim();
  const want = !d ? 0 : all ? d.can : isRub() ? Math.min(d.can, rubToSom(Number(amount))) : Number(amount); // rublda yozilsa ham so'rov so'mda ketadi
  const send = async () => {
    setBusy(true);
    try { await api('/withdraw', { body: { amount: want, card } }); localStorage.setItem('wcard', card); toast("So'rov yuborildi. Admin tasdiqlab kartangizga o'tkazadi"); setAmount(''); setAll(false); load(); } catch (e) { fail(e); } finally { setBusy(false); }
  };
  const ST: Record<string, string> = { pending: 'Kutilmoqda', paid: "O'tkazildi", rejected: 'Rad etildi' };
  return (<Sheet onClose={onClose}>
    <h2>{t('Pul yechish')}</h2>
    {d && <>
      <p className="sub">Yechish mumkin: <b>{som(d.can)}</b> · minimal {som(d.min)}</p>
      <input className="field" inputMode="numeric" placeholder={isRub() ? 'Сумма в рублях' : 'Summa'} value={amount} onChange={e => { setAll(false); setAmount(e.target.value.replace(/\D/g, '').slice(0, 8)); }} />
      <div className="chips"><button className="chip" onClick={() => { setAll(true); setAmount(isRub() ? inRub(d.can).replace(' ₽', '') : String(d.can)); }}>Hammasi</button></div>
      <input className="field" inputMode="numeric" placeholder="Karta raqami" value={fmtCard(card)} onChange={e => setCard(e.target.value.replace(/\D/g, '').slice(0, 19))} />
      <button className="btn full" disabled={busy || want < d.min || want > d.can || card.length < 16} onClick={send}>{busy ? t('Kuting…') : t("So'rov yuborish")}</button>
      <div className="note" style={{ marginTop: 12 }}>Faqat ijaradan va referaldan tushgan pulni yechish mumkin. Administrator tasdiqlab, kartangizga qo'lda o'tkazadi.</div>
      {d.list.map((w: any) => <div className="row" key={w.id}><div className="mid"><b style={{ fontSize: 14 }}>{som(w.amount)}</b><small>…{w.card.slice(-4)} · {fmtDate(w.created_at)}</small></div><small>{ST[w.status]}</small></div>)}
    </>}
  </Sheet>);
}

function LoanSheet({ me, onClose, onChange }: { me: Me; onClose: () => void; onChange: () => void }) {
  const [d, setD] = useState<any>(null), [kind, setKind] = useState('gift'), [item, setItem] = useState(''), [est, setEst] = useState<any>(null), [dd, setDd] = useState(7), [ok, setOk] = useState(false), [busy, setBusy] = useState(false);
  const load = () => api('/loans').then(setD).catch(fail);
  useEffect(() => { load(); }, []);
  const ST: Record<string, string> = { requested: 'Admin ko\'rmoqda', active: 'Faol', repaid: 'Qaytarildi', returned: 'Garov qaytdi', rejected: 'Rad etildi', cancelled: 'Bekor', forfeited: 'Garov hisobiga' };
  const calc = async () => { setBusy(true); try { setEst(await api('/loan/appraise', { body: { kind, item } })); } catch (e) { fail(e); } finally { setBusy(false); } };
  const send = async () => { setBusy(true); try { await api('/loan', { body: { kind, item, appraisal: est?.appraisal || 0, days: dd, agree: ok } }); toast("So'rov adminga yuborildi"); setEst(null); setItem(''); load(); onChange(); } catch (e) { fail(e); } finally { setBusy(false); } };
  const act = async (id: number, a: 'repay' | 'cancel') => { try { await api(`/loan/${id}/${a}`, { body: {} }); toast(a === 'repay' ? 'Qarz qaytarildi' : 'Bekor qilindi'); load(); onChange(); } catch (e) { fail(e); } };
  const open = d?.loans.find((l: any) => ['requested', 'active'].includes(l.status));
  return (<Sheet onClose={onClose}>
    <div className="loan"><h2>Garov evaziga qarz</h2>
    <p className="sub">NFT havolasini (t.me/nft/…) tashlang, narxi o'zi topiladi. Gift, username yoki NFT ni garovga qo'ying — eng arzon (floor) narxning {d?.cfg.ltv ?? 40}% igacha pul olasiz. Pulni karta yoki balansga yechib olasiz.</p>
    {d && !open && d.cfg.on && <>
      <div className="chips">{[['gift', 'Gift'], ['username', 'Username'], ['number', 'Raqam'], ['other', 'Boshqa']].map(([k, n]) => <button key={k} className={'chip' + (kind === k ? ' on' : '')} onClick={() => { setKind(k); setEst(null); }}>{n}</button>)}</div>
      <input className="field" placeholder={kind === 'gift' ? 'NFT havolasi (t.me/nft/…) yoki nomi' : 'Nomi yoki havola'} value={item} onChange={e => { setItem(e.target.value); setEst(null); }} />
      {!est && <button className="btn full" disabled={busy || item.trim().length < 3} onClick={calc}>{busy ? 'Kuting…' : 'Hisoblash'}</button>}
      {est && <div className="card" style={{ margin: '10px 0' }}>
        {est.manual ? <p className="sub">Bu narsa avtomatik baholanmadi — admin qo'lda baholab, summani aytadi.</p> : <>
          <div className="row"><div className="mid"><b>{est.matched}</b><small>Eng arzon narx: {est.floorTon} TON ≈ {som(est.appraisal)}</small></div></div>
          <div className="row"><div className="mid"><b>Siz olasiz: {som(est.offer.amount)}</b><small>Muddatni tanlang — qaytarish summasi:</small></div></div>
          <div className="chips">{est.offer.tiers.map((x: any) => <button key={x.days} className={'chip' + (dd === x.days ? ' on' : '')} onClick={() => setDd(x.days)}>{x.days} kun · +{x.pct}%</button>)}</div>
          <div className="row"><div className="mid"><b>Qaytarasiz: {som(est.offer.tiers.find((x: any) => x.days === dd)?.total ?? 0)}</b><small>{dd} kun ichida. Kechiksangiz har {est.cfg.lateDays} kunga +{est.cfg.latePct}%, {est.cfg.forfeitDays} kundan keyin garov bizda qoladi.</small></div></div></>}
        <div className="note" style={{ margin: '10px 0' }}><b>Garov qoidalari</b><ol style={{ margin: '6px 0 0', paddingLeft: 18, fontSize: 13, lineHeight: 1.45 }}>{(est.rules || []).slice(0, -1).map((r: string, i: number) => <li key={i}>{r}</li>)}</ol></div>
        <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start', margin: '8px 0', fontSize: 14 }}><input type="checkbox" checked={ok} onChange={e => setOk(e.target.checked)} style={{ width: 22, height: 22, flex: 'none' }} /><span>{(est.rules || []).slice(-1)[0]}</span></label>
        <button className="btn full" disabled={busy || !ok || (!est.manual && est.offer.amount < est.cfg.min)} onClick={send}>{busy ? 'Kuting…' : "Roziman, adminga yuborish"}</button>
        {!est.manual && est.offer.amount < est.cfg.min && <small>Minimal qarz {som(est.cfg.min)}</small>}
      </div>}
      <div className="note">Rozi bo'lsangiz so'rov adminga boradi. Admin garovni (gift/username) sizdan qabul qilib tekshirgach pul balansingizga tushadi. Muddatda qaytarsangiz garov qaytariladi, aks holda garov bizda qoladi.</div>
    </>}
    {d?.loans.map((l: any) => <div className="row" key={l.id}><div className="mid"><b style={{ fontSize: 14 }}>{som(l.amount)} · {l.item}</b><small>{ST[l.status] || l.status}{l.status === 'active' ? ` · ${som(l.total)} ni ${fmtDate(l.due_at)} gacha qaytaring` : ''}</small></div>
      {l.status === 'active' && <button className="btn sm" onClick={() => act(l.id, 'repay')}>Qaytarish</button>}
      {l.status === 'requested' && <button className="btn sm alt" onClick={() => act(l.id, 'cancel')}>Bekor</button>}</div>)}
  </div></Sheet>);
}

/* ---------------- Rentals ---------------- */
const Hl = ({ children }: { children: React.ReactNode }) => <span className="hl">{children}</span>;
const FragBar = ({ right }: { right: React.ReactNode }) => (<><div className="mk-url"><Icon n="lock" size={12} /> fragment.com</div><div className="mk-top"><b>◆ FRAGMENT</b>{right}</div></>);
const MOCKS: React.ReactNode[] = [
  <><FragBar right={<Hl><i className="mk-btn">Log in</i></Hl>} /><div className="mk-bar" /><div className="mk-bar s" /></>,
  <><b className="mk-h">Log in to Fragment</b><small>Please enter your phone number</small><div className="mk-in">+998 90 123 45 67</div><Hl><i className="mk-btn c">NEXT</i></Hl></>,
  <><div className="mk-tg"><span className="mk-ava" /><div><b>Telegram ✔</b><small>Login attempt · Fragment</small></div></div><div className="mk-row"><Hl><i className="mk-btn">Confirm ✓</i></Hl><i className="mk-btn d">Decline</i></div></>,
  <><FragBar right={<Hl><i className="mk-btn">◆ Connect TON</i></Hl>} /><div className="mk-bar" /><div className="mk-bar s" /></>,
  <><b className="mk-h">Connect your wallet</b><div className="mk-qr" /><Hl><i className="mk-btn d">⧉ Copy Link</i></Hl></>,
];
const STEP_TXT = ["«Fragment'ni ochish» ni bosing. Sayt ochilgach, o'ng tepadagi «Log in» ni bosing.", "Telegram'dagi telefon raqamingizni kiriting va «NEXT» ni bosing.", "Telegram'ga xabar keladi: «Confirm» ni bosing, keyin Fragment saytiga qayting.", "Fragment saytida o'ng tepadagi «Connect TON» tugmasini bosing.", "QR kodli oyna ochiladi. Uning ostidagi «Copy Link» ni bosing. Hamyon (Tonkeeper) tanlamang va QR ni skanerlamang, faqat havolani nusxalang."];

function ConnectPanel({ id, onDone, gift, name }: { id: number; onDone: () => void; gift?: string; name?: string }) {
  const [link, setLink] = useState(''), [busy, setBusy] = useState(false);
  const paste = async () => { try { setLink(await navigator.clipboard.readText()); } catch { toast("Maydonni bosib, qo'lda qo'ying"); } };
  const send = async () => { setBusy(true); try { await api(`/rentals/${id}/${gift || name ? 'access' : 'connect'}`, { body: { link } }); toast(gift || name ? "Ulandi! Endi Fragment'da 7-qadamni bajaring" : 'Yuborildi! Fragment sahifasini yangilab tekshiring'); setLink(''); onDone(); } catch (e) { fail(e); } finally { setBusy(false); } };
  const open = (e: React.MouseEvent) => { e.preventDefault(); tg?.openLink ? tg.openLink('https://fragment.com') : window.open('https://fragment.com'); };
  return (<div className="conn">
    <h3>{gift ? 'Giftni Telegram profilingizga ulang' : 'Usernameni Telegram profilingizga ulang'}</h3>
    <p className="sub">Taxminan 2 daqiqa oladi. Sariq belgilangan tugmalarni ketma-ket bosing.</p>
    <div className="tl">
      {STEP_TXT.map((t, i) => (<div className="tl-i" key={i}><i>{i + 1}</i><div><p>{t}</p><div className="mk">{MOCKS[i]}</div>{(gift || name) && i === 3 && <small className="warn">Fragment'ga oldin boshqa hamyon ulangan bo'lsa (masalan, username uchun), avval menyudan uni uzing (Disconnect), keyin «Connect TON» ni bosing.</small>}
        {i === 0 && <a className="btn full alt" href="https://fragment.com" onClick={open} style={{ textDecoration: 'none', marginTop: 8 }}><Icon n="link" size={16} /> Fragment'ni ochish</a>}</div></div>))}
      <div className="tl-i"><i>6</i><div><p>Shu yerga qayting, havolani pastdagi maydonga qo'ying va «Yuborish» ni bosing.</p>
        <textarea className="field" rows={3} placeholder="Havolani shu yerga qo'ying (tc://…)" value={link} onChange={e => setLink(e.target.value)} />
        <div style={{ display: 'flex', gap: 8 }}><button className="btn alt" onClick={link ? () => setLink('') : paste}>{link ? 'Tozalash ✕' : "Qo'yish"}</button><button className="btn" style={{ flex: 1 }} disabled={busy || link.length < 20} onClick={send}>{busy ? 'Kuting…' : 'Yuborish'}</button></div>
        <small className="warn">Havola bir necha daqiqada eskiradi: nusxalagach darhol yuboring.</small></div></div>
      {gift && <div className="tl-i"><i>7</i><div><p>Fragment sahifasini yangilang: menyu → «My Assets» → «Gifts». «{gift}» yonidagi ⋮ ni bosib, «Display on Telegram» ni tanlang va akkauntingizni belgilang.</p></div></div>}
      {name && <div className="tl-i"><i>7</i><div><p>Fragment sahifasini yangilang: menyu → «My Assets» → «Usernames». «{name}» ni oching, «Assign to Telegram» ni bosib, o'z akkauntingizni tanlang. Shu qadamsiz username profilda chiqmaydi.</p></div></div>}
      <div className="tl-i"><i className="ok"><Icon n="check" size={14} sw={3} /></i><div><p>{gift ? 'Tayyor! Gift bir necha daqiqada profilingizda ko\'rinadi.' : <>Tayyor! Username bir necha soniyada ulanadi. Agar Fragment Telegram'ingizga so'rov yuborsa, «Accept» ni bosing.</>}</p></div></div>
    </div>
  </div>);
}
const isAndroid = () => /android/i.test((tg as any)?.platform || '') || /android/i.test(navigator.userAgent);
/** Gift qo'yishdan oldin telefon so'raladi: iPhone'da Telegram tasdig'i bilan o'zi ulanadi, Android'da Fragment havolasi bilan. Bo'lmasa ikkinchi yo'l bir bosishda */
function GiftAccess({ id, title, on, onDone }: { id: number; title: string; on?: boolean; onDone: () => void }) {
  const [way, setWay] = useState<'' | 'ios' | 'android'>(''), mine = isAndroid() ? 'android' : /iPhone|iPad/i.test(navigator.userAgent) || (tg as any)?.platform === 'ios' ? 'ios' : '';
  const [redo, setRedo] = useState(false);
  const pick = (w: 'ios' | 'android') => { setWay(w); api(`/rentals/${id}/device`, { body: { dev: w } }).catch(() => {}); };
  if (on && !way && !redo) return (<div className="conn">
    <p className="sub">✅ Gift profilingizda turibdi, hech narsa qilish shart emas.</p>
    <button className="btn sm alt" onClick={() => setRedo(true)}>Ko'rinmayaptimi? Qayta qo'yish</button>
  </div>);
  if (!way) return (<div className="conn">
    <h3>Telefoningiz qaysi?</h3>
    <p className="sub">Giftni profilga qo'yish yo'li telefonga qarab farq qiladi.</p>
    <div style={{ display: 'flex', gap: 8 }}>{([['ios', 'iPhone'], ['android', 'Android']] as const).map(([k, n]) => <button key={k} className={'btn' + (mine === k ? '' : ' alt')} style={{ flex: 1 }} onClick={() => pick(k)}>{n}</button>)}</div>
  </div>);
  return (<>
    {way === 'android' ? <ConnectPanel id={id} gift={title} onDone={() => {}} /> : <MaAccess id={id} kind="gift" auto redo={redo} onDone={onDone} />}
    <button className="btn sm alt full" style={{ marginTop: 8 }} onClick={() => pick(way === 'ios' ? 'android' : 'ios')}>{way === 'ios' ? "Bo'lmadimi? Havola bilan qo'yish" : "Bo'lmadimi? Tasdiqlash bilan qo'yish"}</button>
  </>);
}
/** Username'ni ulash (Marketapp): qadamlar va Telegram'dan haqiqiy tekshiruv. Tekshirilmaguncha «ulandi» deyilmaydi */
function UserAccess({ id, title, on, onDone }: { id: number; title: string; on: boolean; onDone: () => void }) {
  const [st, setSt] = useState<boolean | 'other' | null | undefined>(on ? true : undefined), [busy, setBusy] = useState(false), [open, setOpen] = useState(false);
  const check = async () => { setBusy(true); try { const r: any = await api(`/rentals/${id}/check`, { body: {} }); setSt(r.on); if (r.on === true && !on) onDone(); } catch (e) { fail(e); } finally { setBusy(false); } };
  return (<>
    <div className="conn">
      <p className="sub">{st === true ? '✅ Username profilingizda turibdi.' : st === false ? "❌ Username hali profilingizda emas. Pastdagi 7 ta qadamni oxirigacha bajaring." : st === 'other' ? '⚠️ Username hozir boshqa akkaunt yoki kanalda turibdi.' : st === null ? "Hozir tekshirib bo'lmadi, birozdan keyin qayta bosing." : 'Username olindi. Endi uni profilingizga ulang: pastdagi 7 ta qadam.'}</p>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}><button className="btn sm" disabled={busy} onClick={check}>{busy ? 'Kuting…' : 'Tekshirish'}</button>{st === true && !open && <button className="btn sm alt" onClick={() => setOpen(true)}>Qayta ulash</button>}</div>
    </div>
    {(st !== true || open) && <ConnectPanel id={id} name={title} onDone={() => {}} />}
  </>);
}
function MaAccess({ id, kind, auto, redo, onDone }: { id: number; kind: string; auto?: boolean; redo?: boolean; onDone?: () => void }) {
  const [res, setRes] = useState<any>(null), [busy, setBusy] = useState(false), [link, setLink] = useState('');
  const [stop, setStop] = useState(false), triesRef = useRef(0);
  const go = async (quiet = false, chat = false) => { if (!quiet) setBusy(true); try { const r: any = await api(`/rentals/${id}/access`, { body: { link, poll: quiet, chat, display: !quiet && !!res?.display_error, redo: !!redo && !quiet && !res } }); setRes((o: any) => ({ ...r, in_chat: r?.in_chat || o?.in_chat, link: r?.status === 'expired' ? '' : r?.link ?? o?.link })); if (r?.status === 'expired') setStop(true); else if (r?.status !== 'rate_limited') setStop(false); return r; } catch (e) { if (quiet) setStop(true); else fail(e); } finally { setBusy(false); } };
  const done = res && (res.status === 'confirmed' || res.status === 'ready'), began = useRef(false);
  useEffect(() => { if (done && res.displayed) onDone?.(); }, [done && !!res.displayed]);
  useEffect(() => { if (auto && !began.current) { began.current = true; go(); } }, []); // iPhone tanlandi: havola darhol olinadi
  // gift: Marketapp Telegram login holati o'zgarishini kuzatamiz (waiting -> consumed -> confirmed).
  // Ko'p mijoz bir vaqtda ulanganda Marketapp'ning umumiy limitiga tegib qolmaslik uchun kam-kam (5s) so'raymiz
  // va 5 daqiqadan (60 marta) keyin avtomatik to'xtab, mijozga tugmani qo'lda bosishni taklif qilamiz.
  useEffect(() => {
    if (kind !== 'gift' || !res || done || stop) return;
    triesRef.current = 0;
    const t = setInterval(() => { triesRef.current++; if (triesRef.current > 60) { setStop(true); return; } go(true); }, 5000);
    return () => clearInterval(t);
  }, [kind, !!res, done, stop]);
  const openTg = (url: string) => { try { if (/^https:\/\/t\.me\//.test(url) && (tg as any)?.openTelegramLink) (tg as any).openTelegramLink(url); else if (tg?.openLink) tg.openLink(url); else window.open(url); } catch { window.open(url); } };
  const android = isAndroid();
  // Android ilova ichidan t.me/oauth havolasini ochmasligi mumkin: bot chatida tugma bo'lib turadi
  const viaChat = async () => { const r: any = await go(false, true); if (r?.status === 'confirmed' || r?.status === 'ready' || !r?.link) return; if (r.in_chat) { toast("Bot chatiga yubordik: «Tasdiqlash» ni bosing"); setTimeout(() => (tg as any)?.close?.(), 900); } else toast("Botga yozib bo'lmadi: chatda /start bosing"); };
  const val = res && (res.code ?? res.login_code);
  return (<div className="conn">
    <h3>{kind === 'number' ? 'Kirish kodi' : kind === 'gift' ? 'Giftga kirish' : 'Usernameni ulash'}</h3>
    {kind === 'username' && <textarea className="field" rows={2} placeholder="Fragment havolasi (tc://…)" value={link} onChange={e => setLink(e.target.value)} />}
    {kind === 'gift' && !res && <p className="sub">Tugmani bosing, Telegram'da kirishni tasdiqlaysiz va gift profilingizga ulanadi.</p>}
    {!(kind === 'gift' && res) && <button className="btn full" disabled={busy || (kind === 'username' && link.length < 20)} onClick={() => go()}>{kind === 'number' ? 'Kodni olish' : kind === 'gift' ? 'Boshlash' : 'Ulash'}</button>}
    {kind === 'gift' && res && !done && res.link && <>
      {android && <button className="btn full" disabled={busy} onClick={viaChat}>Bot chatida tasdiqlash</button>}
      <button className={'btn full' + (android ? ' alt' : '')} style={{ marginTop: 8 }} onClick={() => openTg(res.link)}>Telegram'da tasdiqlash</button>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', margin: '10px 0' }}>
        {!android && <button className="btn sm alt" disabled={busy} onClick={viaChat}>Ochilmadimi? Bot chatida</button>}
        <button className="btn sm alt" onClick={async () => toast(await copyText(res.link) ? "Nusxalandi. Istalgan chatga yuborib, ustiga bosing" : "Nusxalab bo'lmadi")}>Nusxalash</button>
        <button className="btn sm alt" disabled={busy} onClick={() => go()}>Yangi havola olish</button>
      </div>
      <p className="sub">{res.status === 'rate_limited' ? "Hozir juda ko'p so'rov ketyapti, biroz kuting — avtomatik qayta tekshiramiz…" : res.status === 'consumed' ? 'Tasdiq kutilmoqda… Telegram so\'rovini «Tasdiqlash» (Confirm) qiling.' : (res.in_chat ? 'Havolani bot chatiga ham yubordik. ' : '') + 'Havola 2 daqiqa ishlaydi. Bu sahifa o\'zi yangilanadi.'}</p></>}
    {kind === 'gift' && res && !done && !res.link && <>
      <p className="sub">{res.message ? '⏳ ' + res.message : "Hozir juda ko'p so'rov ketyapti. Bir necha daqiqadan keyin qayta bosing."}</p>
      <button className="btn full" disabled={busy} onClick={() => go()}>Yangi havola olish</button></>}
    {kind === 'gift' && res && !done && res.link && stop && <p className="sub">⏳ Hali tasdiqlanmadi. «Yangi havola olish» ni bosib qayta urining.</p>}
    {kind === 'gift' && done && res.displayed && <p className="sub">✅ Gift «{typeof res.displayed === 'string' ? res.displayed : 'profilingiz'}» akkauntida ko'rsatildi. Telegram profilingizni yangilab qarang (bir necha daqiqa ketishi mumkin).</p>}
    {kind === 'gift' && done && !res.displayed && !res.display_error && <p className="sub">⏳ Akkaunt ulandi, gift profilga chiqarilmoqda…</p>}
    {kind === 'gift' && done && res.display_error && <><p className="sub">⚠️ {res.display_error}</p><button className="btn sm alt" disabled={busy} onClick={() => go()}>Qayta urinish</button></>}
    {kind === 'number' && val && <p className="sub"><b style={{ fontSize: 28 }}>{String(val)}</b></p>}
    {kind === 'username' && res && <p className="sub">✅ Yuborildi. Fragment sahifasini yangilab tekshiring.</p>}
  </div>);
}
/** Mijoz o'zi qo'yolmasa: raqamini qoldiradi, admin qo'yib beradi (kirishni mijozning o'zi Telegram'da tasdiqlaydi) */
function AdminHelp({ id, on, onDone }: { id: number; on?: string | null; onDone: () => void }) {
  const [open, setOpen] = useState(false), [ph, setPh] = useState(''), [busy, setBusy] = useState(false);
  const send = async (b: any) => { setBusy(true); try { await api(`/rentals/${id}/help`, { body: b }); if (!b.cancel) toast("Adminga yuborildi"); setOpen(false); setPh(''); onDone(); } catch (e) { fail(e); } finally { setBusy(false); } };
  if (on) return (<div className="conn"><h3>{on === 'work' ? "Admin hozir qo'yyapti" : "So'rovingiz adminda"}</h3><p className="sub">Telegram'ning o'zidan «Fragment» nomli kirish so'rovi keladi, «Confirm» ni bosing. Kod so'ralmaydi, kodni hech kimga bermang.</p><button className="btn sm alt" disabled={busy} onClick={() => send({ cancel: true })}>So'rovni bekor qilish</button></div>);
  if (!open) return <button className="btn full alt" style={{ marginTop: 10 }} onClick={() => setOpen(true)}>Qo'yolmadingizmi? Admin qo'yib beradi</button>;
  return (<div className="conn"><h3>Admin qo'yib beradi</h3><p className="sub">Qaysi akkauntga qo'yilsin? O'sha akkauntning raqamini yozing. Admin Fragment saytiga kiradi, siz esa Telegram'ga kelgan so'rovda «Confirm» ni bosasiz. Raqamingiz ish tugashi bilan o'chiriladi.</p>
    <input className="field" type="tel" inputMode="tel" maxLength={22} value={ph} onChange={e => setPh(e.target.value)} placeholder="+998 90 123 45 67" />
    <button className="btn full" disabled={busy || ph.replace(/\D/g, '').length < 9} onClick={() => send({ phone: ph })}>{busy ? 'Kuting…' : 'Adminga yuborish'}</button></div>);
}
const STEPS = ["To'lov", 'Tekshiruv', 'Ijara', 'Ulash', 'Faol'];
function Steps({ status }: { status: string }) {
  const cur = status === 'pending' ? 3 : status === 'cancelled' ? 0 : 5; // 1-based step in progress (5 = all done)
  if (status === 'cancelled') return null;
  return <div className="steps">{STEPS.map((n, i) => <div key={n} className={i + 1 < cur || (status !== 'pending' && i < 5) ? 'done' : i + 1 === cur ? 'now' : ''}><i>{i + 1 < cur || status !== 'pending' ? <Icon n="check" size={14} sw={3} /> : i + 1}</i><small>{n}</small></div>)}</div>;
}
const STATUS: Record<string, string> = { pending: 'Topshirilishi kutilmoqda', active: 'Faol', ended: 'Muddat tugadi', returned: 'Yakunlangan', cancelled: 'Bekor qilingan' };

const RENT_SORT: Record<string, string> = { new: 'Yangi', price: 'Narx', soon: 'Tez tugaydi' };
function Rentals({ goMarket, canList, me, onOpen }: { goMarket: () => void; canList: boolean; me: Me; onOpen: (l: Listing) => void }) {
  const [role, setRole] = useState<'renter' | 'owner'>('renter');
  const [sort, setSort] = useState('new');
  const [data, setData] = useState<{ asRenter: any[]; asOwner: any[] } | null>(null);
  const [mine, setMine] = useState<Listing[]>([]), [adding, setAdding] = useState(false);
  const load = useCallback(() => { api('/rentals').then(setData).catch(fail); api<Listing[]>('/my/listings').then(setMine).catch(fail); }, []);
  useEffect(load, [load]);
  const act = async (id: number, a: string) => { try { await api(`/rentals/${id}/${a}`, { method: 'POST', body: {} }); toast('Bajarildi'); load(); } catch (e) { fail(e); } };
  const raw = data ? (role === 'renter' ? data.asRenter : data.asOwner) : [];
  const GROUP = (r: any) => r.status === 'active' ? 0 : r.status === 'pending' ? 1 : r.status === 'ended' ? 2 : 3;
  const GROUP_NAME = ['Faol ijaralar', 'Topshirilishi kutilmoqda', 'Muddati tugagan', 'Yakunlangan'];
  const list = [...raw].sort((a, b) => GROUP(a) - GROUP(b) || (sort === 'price' ? (role === 'renter' ? b.total : b.rent) - (role === 'renter' ? a.total : a.rent) : sort === 'soon' ? (a.ends_at || Infinity) - (b.ends_at || Infinity) : b.id - a.id));
  const reRent = async (r: any) => { try { const rows = await api<Listing[]>('/listings?search=' + encodeURIComponent(r.title)); const l = rows.find(x => x.id === r.listing_id) || rows.find(x => x.title === r.title); if (l) onOpen(l); else toast(t('Hozir band yoki bozorda yo\'q')); } catch (e) { fail(e); } };
  const autoToggle = async (r: any) => { try { await api(`/rentals/${r.id}/auto`, { body: { on: !r.auto_renew } }); toast(r.auto_renew ? t('Avto uzaytirish o\'chirildi') : t('Avto uzaytirish yoqildi')); load(); } catch (e) { fail(e); } };
  return (<>
    <h1>{t('Ijaralar')}</h1>
    {(canList || mine.length > 0 || (data?.asOwner.length ?? 0) > 0) && <div className="seg"><button className={role === 'renter' ? 'on' : ''} onClick={() => setRole('renter')}>{t('Olganlarim')}</button><button className={role === 'owner' ? 'on' : ''} onClick={() => setRole('owner')}>{t('Berganlarim')}</button></div>}
    {list.length > 0 && <div className="chips">{Object.entries(RENT_SORT).map(([k, n]) => <button key={k} className={'chip' + (sort === k ? ' on' : '')} onClick={() => setSort(k)}>{t(n)}</button>)}</div>}
    {list.length === 0 && data && <div className="empty"><div className="ic"><Icon n="gift" size={38} sw={1.6} /></div><b>{t("Hali ijara yo'q")}</b><p className="sub">{role === 'renter' ? "Bozordan tanlang — bir necha daqiqada sizniki bo'ladi." : ""}</p>{role === 'renter' && <button className="btn" onClick={goMarket}>Bozorga o'tish</button>}</div>}
    {list.map((r, i) => (<Fragment key={r.id}>{(i === 0 || GROUP(list[i - 1]) !== GROUP(r)) && <h3 className="grp">{t(GROUP_NAME[GROUP(r)])}</h3>}<div className="row" style={{ alignItems: 'flex-start', flexDirection: 'column' }}>
      <div style={{ display: 'flex', width: '100%', gap: 10, alignItems: 'center' }}><div className="mid"><b>{r.title}</b><small>#{r.id} · {r.days} kun · {som(role === 'renter' ? r.total : r.rent)} · {role === 'renter' ? 'Egasi' : 'Ijarachi'}: {r.other_name}</small></div><span className={'status s-' + r.status}>{STATUS[r.status]}</span></div>
      {role === 'renter' && r.status === 'active' && /"marketapp"/.test(r.lmeta || '') && r.displayed && <span className="onprof">🟢 {(r.kind === 'gift' || r.kind === 'gift') ? t('Profilda') : t('Ulangan')}</span>}
      {role === 'renter' && <Steps status={r.status} />}
      {r.status === 'active' && r.ends_at && <small style={{ color: 'var(--blue, #7aa7ff)', fontWeight: 700 }}>⏳ <Countdown secs={Math.max(0, r.ends_at - Math.floor(Date.now() / 1000))} /></small>}
      {role === 'renter' && (r.status === 'pending' || r.status === 'active') && (r.kind === 'gift' || r.kind === 'username') && /"marketapp"|"auto":true/.test(r.lmeta || '') && (!r.displayed || r.help) && <AdminHelp key={'h' + r.id} id={r.id} on={r.help} onDone={load} />}
      {role === 'renter' && (r.status === 'pending' || r.status === 'active') && /"auto":true/.test(r.lmeta || '') && <ConnectPanel id={r.id} onDone={load} />}
      {role === 'renter' && r.status === 'active' && /"marketapp"/.test(r.lmeta || '') && ((r.kind === 'gift' || /"kind":"gifts"/.test(r.lmeta)) ? <GiftAccess id={r.id} title={r.title} on={!!r.displayed} onDone={load} /> : r.kind !== 'number' && !/"kind":"numbers"/.test(r.lmeta) ? <UserAccess id={r.id} title={r.title} on={!!r.displayed} onDone={load} /> : <MaAccess id={r.id} kind="number" />)}
      {r.deposit > 0 && (r.status === 'pending' || r.status === 'active' || r.status === 'ended') && <small style={{ color: 'var(--mute)' }}>Garov: {som(r.deposit)} {role === 'renter' ? '(narsa qaytsa sizga qaytariladi)' : '(narsa qaytmasa sizga beriladi)'}</small>}
      {r.starts_at && <small style={{ color: 'var(--mute)' }}>{t('Boshlandi:')} {fmtDate(r.starts_at)}</small>}
      {r.ends_at && <small style={{ color: 'var(--mute)' }}>{t('Tugaydi:')} {fmtDate(r.ends_at)}</small>}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {role === 'owner' && r.status === 'pending' && <button className="btn sm" onClick={() => act(r.id, 'delivered')}><Icon n="check" size={16} sw={2.4} /> {t('Topshirdim')}</button>}
        {role === 'owner' && (r.status === 'active' || r.status === 'ended') && <button className="btn sm" onClick={() => act(r.id, 'returned')}><Icon n="undo" size={16} sw={2.2} /> {t('Qaytib oldim')}</button>}
        {r.status === 'pending' && <button className="btn sm alt" onClick={() => act(r.id, 'cancel')}>{t('Bekor qilish')}</button>}
        {role === 'renter' && (r.status === 'active' || r.status === 'pending') && !r.minutes && <button className={'btn sm' + (r.auto_renew ? '' : ' alt')} onClick={() => autoToggle(r)}>🔁 {t('Avto uzaytirish')}: {r.auto_renew ? t('yoqilgan') : t("o'chirilgan")}</button>}
        {role === 'renter' && (r.status === 'ended' || r.status === 'returned') && <button className="btn sm alt" onClick={() => reRent(r)}>{t('Qayta ijaraga olish')}</button>}
      </div>
      {role === 'renter' && !!r.auto_renew && r.status === 'active' && <small style={{ color: 'var(--mute)' }}>{t('Muddat tugashidan oldin balansdan yechiladi. Balans yetmasa ijara tugaydi va narsa olinadi.')}</small>}</div></Fragment>))}
    {role === 'owner' && <>
      <h1 style={{ fontSize: 22 }}>{t("Mening e'lonlarim")}</h1>
      {mine.map(l => (<div className="row" key={l.id}><div className="mid"><b>{l.title}</b><small>{KIND_LABEL[l.kind]} · {som(l.price_per_day)}/kun</small></div><span className="status">{l.status === 'active' ? 'Faol' : l.status === 'rented' ? 'Ijarada' : (l.meta as any)?.review ? 'Tekshiruvda' : (l.meta as any)?.rejected ? 'Rad etilgan' : (l.meta as any)?.withdrawn ? 'Qaytarilgan' : 'Yashirin'}</span>
        {l.status !== 'rented' && !(l.meta as any)?.review && !(l.meta as any)?.withdrawn && <button className="chip" onClick={async () => { try { await api(`/my/listings/${l.id}`, { method: 'PATCH', body: { status: l.status === 'active' ? 'hidden' : 'active' } }); load(); } catch (e) { fail(e); } }}>{l.status === 'active' ? 'Yashirish' : 'Faollashtirish'}</button>}
        {l.status === 'active' && l.meta?.nft_address && l.meta?.deposited_by === me.user.id && <button className="chip" onClick={async () => { const to = prompt("NFT ni qaytarib olish uchun o'z TON hamyoningiz manzilini kiriting (UQ…):"); if (!to) return; try { await api(`/my/listings/${l.id}/withdraw`, { body: { to: to.trim() } }); toast('Yuborildi. Bir necha daqiqada hamyoningizga tushadi'); load(); } catch (e) { fail(e); } }}>Qaytarib olish</button>}</div>))}
      {canList ? <button className="btn full" onClick={() => setAdding(true)}><Icon n="plus" size={16} sw={2.4} /> {t("E'lon qo'shish")}</button> : null}
    </>}
    {adding && <AddListing me={me} onClose={() => setAdding(false)} onDone={() => { setAdding(false); load(); }} />}
  </>);
}

function AddListing({ onClose, onDone, me }: { onClose: () => void; onDone: () => void; me: Me }) {
  const [f, setF] = useState({ kind: 'username', nft: '', title: '', price: '', garov: '' }), [busy, setBusy] = useState(false), [hint, setHint] = useState<any>(null), [dep, setDep] = useState(''), [copied, setCopied] = useState(false);
  const set = (k: string, v: string) => setF(s => ({ ...s, [k]: v }));
  useEffect(() => { api<any>('/my/deposit').then(d => setDep(d.address || '')).catch(fail); }, []);
  useEffect(() => { api<any>('/my/price-hint?kind=' + f.kind).then(h => { setHint(h); setF(s => s.price ? s : { ...s, price: String(h.suggested) }); }).catch(() => {}); }, [f.kind]);
  const price = Number(f.price) || 0;
  const vat = hint ? Math.floor(price * hint.vatPct / 100) : 0, net = price - vat, mine = hint ? net - Math.floor(net * hint.platformPct / 100) : 0;
  const submit = async () => {
    setBusy(true);
    try { await api('/my/listings/nft', { body: { nft: f.nft.trim(), kind: f.kind, title: f.title.trim(), price_per_day: price, deposit: Number(f.garov) || undefined } }); toast("E'lon tekshiruvga yuborildi. Tasdiqlangach, bot xabar beradi"); onDone(); } catch (e) { fail(e); } finally { setBusy(false); }
  };
  return (<Sheet onClose={onClose}>
    <h2>Ijaraga berish</h2>
    <ol className="steps3"><li><b>Yuboring.</b> NFT'ni pastdagi bot hamyoniga o'tkazing</li><li><b>Narx qo'ying.</b> NFT manzili va kunlik narxni yozing</li><li><b>Pul ishlang.</b> Ijara tugagach ulushingiz balansga tushadi, kartaga yechasiz</li></ol>
    <p className="sub">Ijarada bo'lmagan payt narsangizni istalgan vaqtda qaytarib olasiz.{me.perk !== 'sub' && !me.hide?.pro && me.fees.p2pPctPro < me.fees.p2pPct ? ` 💎 Pro bilan bot ulushi ${me.fees.p2pPct}% emas, ${me.fees.p2pPctPro}%.` : ''}</p>
    <div className="chips">{(['username', 'number', 'gift', 'other'] as const).map(k => <button key={k} className={'chip' + (f.kind === k ? ' on' : '')} onClick={() => { set('kind', k); set('price', ''); }}>{KIND_LABEL[k]}</button>)}</div>
    <div className="note"><small>Bot hamyoni manzili:</small><div style={{ wordBreak: 'break-all', fontWeight: 700, margin: '4px 0 8px' }}>{dep || '…'}</div>
      <button className="chip" onClick={async () => { setCopied(await copyText(dep)); }}>{copied ? 'Nusxalandi ✓' : 'Manzilni nusxalash'}</button></div>
    <input className="field" placeholder="NFT manzili (EQ… yoki UQ…): Fragment/Getgems'dan" value={f.nft} onChange={e => set('nft', e.target.value.trim())} />
    <input className="field" placeholder="Nomi (bo'sh qolsa NFT nomi olinadi)" value={f.title} onChange={e => set('title', e.target.value)} />
    <input className="field" inputMode="numeric" placeholder="Kunlik narx (so'm)" value={f.price} onChange={e => set('price', e.target.value.replace(/\D/g, ''))} />
    {hint && <><div className="chips">{hint.options.map((o: number, i: number) => <button key={o + '-' + i} className={'chip' + (price === o ? ' on' : '')} onClick={() => set('price', String(o))}>{['Arzon', 'Tavsiya', 'Qimmat'][i]} · {som(o)}</button>)}</div>
      <p className="sub">{hint.count ? `Shu turdagi ${hint.count} ta e'lon asosida tavsiya: ${som(hint.suggested)}/kun.` : `Tavsiya: ${som(hint.suggested)}/kun.`}</p>
      {price > 0 && <div className="sum"><div>Kunlik narx<b>{som(price)}</b></div>{vat > 0 && <div>QQS ({hint.vatPct}%)<b>−{som(vat)}</b></div>}<div>Sof foyda taqsimi<b>{hint.ownerPct}% sizga · {hint.platformPct}% bot</b></div><div className="tot">Sizga har kuniga<b>{som(mine)}</b></div></div>}</>}
    {f.kind !== 'username' && <><input className="field" inputMode="numeric" placeholder="Garov, so'm (ixtiyoriy)" value={f.garov} onChange={e => set('garov', e.target.value.replace(/\D/g, ''))} />
      <p className="sub" style={{ marginTop: -8 }}>Gift va raqamni ijarachiga admin qo'lda topshiradi, shuning uchun garov tavsiya etiladi: ijarachi bu summani ham to'laydi, narsa o'z vaqtida qaytsa unga qaytariladi, qaytmasa — sizga beriladi.</p></>}
    <button className="btn full" disabled={busy || !f.nft || price < 1} onClick={submit}>{busy ? 'Tekshirilmoqda…' : "Tekshiruvga yuborish"}</button>
  </Sheet>);
}

/* ---------------- Top ---------------- */
function Countdown({ secs }: { secs: number }) {
  const [left, setLeft] = useState(secs);
  useEffect(() => { setLeft(secs); const t = setInterval(() => setLeft(v => Math.max(0, v - 1)), 1000); return () => clearInterval(t); }, [secs]);
  const d = Math.floor(left / 86400), h = Math.floor(left % 86400 / 3600), m = Math.floor(left % 3600 / 60), sec = left % 60, p = (n: number) => String(n).padStart(2, '0');
  return <>{d > 0 ? d + ' kun ' : ''}{p(h)}:{p(m)}:{p(sec)}</>;
}
const pts = (n: number) => new Intl.NumberFormat('fr-FR').format(n).replace(/\s/g, ' ');
/** Egasi reytingdagi odamni bossa, admin paneldagi kartasi (Telegram profili tugmasi bilan) ochiladi. Mijozlarda bosilmaydi */
const toCard = (admin: boolean, id: number) => admin ? { onClick: () => { location.href = `/admin?user=${id}`; }, style: { cursor: 'pointer' } } : {};
function NyTop({ admin }: { admin: boolean }) {
  const [c, setC] = useState<any>(null);
  useEffect(() => { api('/ny').then(setC).catch(fail); }, []);
  const [sharing, setSharing] = useState(false);
  const share = async () => {
    if (sharing) return; setSharing(true);
    try {
      const r = await api<any>('/ny/share', { body: {} });
      if (r.id && tg?.shareMessage && tg.isVersionAtLeast?.('8.0')) return void tg.shareMessage(r.id);
      const url = `https://t.me/share/url?url=${encodeURIComponent(r.link)}&text=${encodeURIComponent(r.text)}`;
      tg?.openTelegramLink ? tg.openTelegramLink(url) : window.open(url);
    } catch (e) { fail(e); } finally { setSharing(false); }
  };
  if (!c) return <p className="sub">{t('Yuklanmoqda…')}</p>;
  const me = c.me, own = me?.own ?? 0, points = me?.points ?? 0, total = c.cash.reduce((a: number, b: number) => a + b, 0);
  const steps = [...(c.gifts > 0 ? [{ at: c.minGift, have: points, unit: 'ball', name: '30 kunlik gift' }] : []), ...[2, 1, 0].map(i => ({ at: c.mins[i], have: own, unit: "so'm savdo", name: som(c.cash[i]) }))];
  const next = steps.find(x => x.have < x.at);
  const won = (r: any) => r.prize > 0 ? som(r.prize) : r.gift ? '30 kunlik gift' : '';
  const ways: [any, number, string, string, (() => void)?][] = [['tag', 1000, 'Ijara', "har 1 000 so'mga"], ['star', c.starsPct * 10, 'Stars, Premium', "har 1 000 so'mga"], ['user', c.join, "Do'st qo'shilsa", "kanalga obuna bo'lib", share], ['users', c.friend, "Do'st xarid qilsa", `${pts(c.friendMin)} balldan`, share]];
  return (<div className="nx">
    <section className="nx-hero">
      <i className="nx-snow" /><i className="nx-snow b" />
      <span className="nx-live">{c.ended ? t('Konkurs tugadi') : <><i />23–31 dekabr</>}</span>
      <p>{t('Yangi yil konkursi')}</p>
      <h2>{pts(total)}<small>so'm</small></h2>
      {c.gifts > 0 && <p className="nx-plus">+ {c.gifts} ta NFT gift, 30 kunga</p>}
      {!c.ended && <NyClock secs={c.secondsLeft} />}
      <div className="nx-pod">{[1, 0, 2].map(i => <div key={i} className={'p' + (i + 1)}><b>{pts(c.cash[i])}</b><div><em>{i + 1}</em><small>{pts(c.mins[i])}<br />savdo</small></div></div>)}</div>
    </section>
    {c.gifts > 0 && <div className="nx-gift"><Icon n="gift" size={26} sw={1.8} /><div><b>4–{3 + c.gifts}-o'ringa gift</b><small>{pts(c.minGift)} balldan boshlab, bozordan o'zi tanlaydi</small></div></div>}
    <section className="nx-me">
      <div className="nx-r"><div><small>{t("SIZNING O'RNINGIZ")}</small><b>{me ? me.rank : '—'}</b></div><div><small>{t('BALL')}</small><b>{pts(points)}</b></div></div>
      {next && !c.ended && <><div className="nx-bar"><i style={{ width: Math.max(3, Math.min(100, next.have / next.at * 100)) + '%' }} /></div><p>{next.name} uchun yana <b>{pts(next.at - next.have)}</b> {next.unit}</p></>}
      {me && <p className="nx-sub">Ijara {pts(me.rent)} · Stars {pts(me.shop)} · Do'stlar {me.friends + me.joined} ta</p>}
    </section>
    {!c.ended && (c.friend > 0 || c.join > 0) && <button className="nx-cta" disabled={sharing} onClick={share}><Icon n="send" size={20} sw={2} />{t("Do'st chaqirish")}</button>}
    <h3>{t("Ball qanday yig'iladi")}</h3>
    <div className="nx-ways">{ways.filter(w => w[1] > 0).map(([ic, v, a, b, f]) => <button key={a} onClick={f} disabled={!f || c.ended}><Icon n={ic} size={22} sw={1.8} /><strong>+{pts(v)}</strong><b>{a}</b><small>{b}</small></button>)}</div>
    <h3>{t('Reyting')}{c.participants > 0 && <small>{c.participants} ishtirokchi</small>}</h3>
    {c.rows.length === 0 && <p className="nx-none">{t("Hali hech kim yo'q. Birinchi bo'ling!")}</p>}
    <div className="nx-list">{c.rows.map((r: any) => <div key={r.id} className={me?.rank === r.rank ? 'me' : ''} {...toCard(admin, r.id)}><em className={'k' + r.rank}>{r.rank}</em><div className="ava">{r.photo_url ? <img src={r.photo_url} /> : (r.first_name || '?')[0]}</div><div className="mid"><b className="nm"><span>{r.first_name}</span>{!!r.pro && <Verified />}</b>{won(r) ? <small className="w">{won(r)}</small> : r.spent < c.minGift && <small>Giftga yana {pts(c.minGift - r.spent)} ball</small>}</div><strong>{pts(r.spent)}</strong></div>)}</div>
    <details className="nx-rules"><summary>{t('Qoidalar')}<Icon n="chev" size={18} /></summary><ul>
      <li>Pul sovrini uchun ko'rsatilgan savdoni o'zingiz qilishingiz kerak. Do'stlar bali savdoga qo'shilmaydi.</li>
      <li>Savdo yetmasa, savdongiz yetgan keyingi sovrin beriladi.</li>
      <li>Hali xarid qilmagan do'stlardan {c.joinMax} tasigacha sanaladi.</li>
      <li>Tekin va bekor qilingan xarid, garov sanalmaydi. Odamlar e'lonidan ball kamroq.</li>
      <li>Pul 1-yanvar kuni balansingizga tushadi.</li></ul></details>
  </div>);
}
function NyClock({ secs }: { secs: number }) {
  const [end] = useState(() => Date.now() + secs * 1000), [left, setLeft] = useState(secs);
  useEffect(() => { const i = setInterval(() => setLeft(Math.max(0, Math.round((end - Date.now()) / 1000))), 1000); return () => clearInterval(i); }, [end]);
  const v: [number, string][] = [[Math.floor(left / 86400), 'kun'], [Math.floor(left % 86400 / 3600), 'soat'], [Math.floor(left % 3600 / 60), 'daqiqa'], [left % 60, 'soniya']];
  return <div className="nx-clock">{v.map(([n, l]) => <div key={l}><b>{String(n).padStart(2, '0')}</b><small>{l}</small></div>)}</div>;
}
function Top({ ny, admin }: { ny: boolean; admin: boolean }) {
  const [period, setPeriod] = useState<'week' | 'month'>('week'), [nyTab, setNyTab] = useState(ny);
  const [cw, setCw] = useState<any>(null), [cm, setCm] = useState<any>(null), [help, setHelp] = useState(false);
  useEffect(() => { api('/contest?period=week').then(setCw).catch(fail); api('/contest?period=month').then(setCm).catch(fail); }, []);
  const Ava = ({ r }: { r: any }) => <div className="ava">{r.photo_url ? <img src={r.photo_url} /> : (r.first_name || '?')[0]}</div>;
  const wk = period === 'week', c = wk ? cw : cm;
  const rows: any[] = c?.rows || [];
  const val = (r: any) => pts(r.spent);
  const pod = (r: any, first = false) => r ? <div className={'pod' + (first ? ' first' : '')} {...toCard(admin, r.id)}>{first && <div className="crown"><Icon n="crown" size={30} sw={1.8} /></div>}<Ava r={r} /><b className="nm"><span>{r.first_name}</span>{!!r.pro && <Verified />}</b><div className="am">{pts(r.spent) + ' ball'}</div>{r.prize > 0 && <small style={{ color: 'var(--green)' }}>+{som(r.prize)}</small>}</div> : <div className="pod" />;
  return (<>
    <h1>{t('Reyting')}</h1>
    <div className="seg">{ny && <button className={nyTab ? 'on' : ''} onClick={() => setNyTab(true)}>{t('Yangi yil')}</button>}<button className={!nyTab && wk ? 'on' : ''} onClick={() => { setNyTab(false); setPeriod('week'); }}>{t('Haftalik')}</button><button className={!nyTab && !wk ? 'on' : ''} onClick={() => { setNyTab(false); setPeriod('month'); }}>{t('Oylik')}</button></div>
    {nyTab ? <NyTop admin={admin} /> : <>
    {c && <>
      <div className="card" style={{ background: 'linear-gradient(160deg,#241659,#0f1224)', marginBottom: 12 }}>
        <div className="row" style={{ justifyContent: 'space-between' }}><b style={{ fontSize: 20 }}>{wk ? t('Haftalik reyting') : t('Oylik reyting')}</b><button className="chip" onClick={() => setHelp(v => !v)}>?</button></div>
        <small style={{ whiteSpace: 'normal' }}>{wk ? t("Ko'proq ijara qiling, hafta g'oliblari sovrin oladi!") : t("Ko'proq ijara qiling, oy g'oliblari sovrin oladi!")}</small>
        {help && <div className="note" style={{ marginTop: 8 }}>1 so'm sarf = 1 ball. {wk ? 'Hafta dushanba 00:00 da' : "Oy har oyning 1-sanasi 00:00 da"} yangilanadi. Eng ko'p ball to'plaganlar sovrinni balansiga oladi (sovrin uchun kamida {pts(c.min)} ball kerak). Bekor qilingan ijaralar hisoblanmaydi.</div>}
        {help && <div className="note" style={{ marginTop: 8 }}>Stars, Premium va boshqa xaridlar ham reytingda sanaladi. Sovrin esa faqat ijara balliga qarab beriladi.</div>}
        <div className="grid" style={{ marginTop: 10 }}>
          <div className="card"><small className="sub">{t('TUGASHIGA')}</small><b style={{ fontSize: 18 }}><Countdown secs={c.secondsLeft} /></b></div>
          <div className="card"><small className="sub">{t("SOVRIN JAMG'ARMASI")}</small><b style={{ fontSize: 18 }}>{c.pool > 0 ? som(c.pool) : '—'}</b><small>{c.winners} ta g'olib · {c.participants} ishtirokchi</small></div>
        </div>
        {c.pool > 0 && <div className="note" style={{ marginTop: 10 }}>🎯 Sovrin uchun kamida {pts(c.min)} ijara balli</div>}
      </div>
      <div className="card" style={{ marginBottom: 12 }}>
        <div className="row" style={{ justifyContent: 'space-between' }}><div><small className="sub">{t("SIZNING O'RNINGIZ")}</small><div style={{ fontSize: 22, fontWeight: 800 }}>{c.me ? c.me.rank + '-o\'rin' : '—'}</div></div><div style={{ textAlign: 'right' }}><small className="sub">{t('BALL')}</small><div style={{ fontSize: 22, fontWeight: 800 }}>{pts(c.me?.points ?? 0)}</div></div></div>
        {c.pool > 0 && <small style={{ whiteSpace: 'normal' }}>{c.need > 0 ? `Sovrin olish uchun yana ${pts(c.need)} ijara balli kerak` : c.me?.prize > 0 ? `Hozirgi sovringiz: ${som(c.me.prize)}` : "Sovrin olish uchun g'oliblar qatoriga kiring"}</small>}
      </div>
    </>}
    {rows.length === 0 && c && <div className="empty"><div className="ic"><Icon n="trophy" size={38} sw={1.6} /></div><b>{t("Reyting hozircha bo'sh")}</b></div>}
    {rows.length > 0 && <div className="podium">{pod(rows[1])}{pod(rows[0], true)}{pod(rows[2])}</div>}
    {rows.slice(3).map(r => <div className="row" key={r.id} {...toCard(admin, r.id)}><div className="rank">{r.rank}</div><Ava r={r} /><div className="mid"><b className="nm"><span>{r.first_name}</span>{!!r.pro && <Verified />}</b><small>{r.cnt} {t('ta xarid')}{r.prize > 0 ? ' · sovrin ' + som(r.prize) : ''}</small></div><b>{val(r)}</b></div>)}
    </>}
  </>);
}

/* ---------------- Profile ---------------- */
function LangSheet({ onPick, onClose }: { onPick: (l: Lang) => void; onClose: () => void }) {
  return (<Sheet onClose={onClose}><h2>{getLang() === 'uz' ? 'Til · Язык' : t('Tilni tanlang')}</h2>
    {LANGS.map(([k, n]) => <button key={k} className="row" style={{ width: '100%', background: 'none', border: 'none', textAlign: 'left' }} onClick={() => { onPick(k); onClose(); }}><span style={{ flex: 1 }}>{n}</span><span className={'radio' + (getLang() === k ? ' on' : '')} /></button>)}
    {getLang() === 'ru' && <><h3 className="stt">Цены показывать</h3>{([[true, 'в рублях (₽)'], [false, 'в узбекских сумах']] as const).map(([v, n]) => <button key={n} className="row" style={{ width: '100%', background: 'none', border: 'none', textAlign: 'left' }} onClick={() => { setRub(v); onPick('ru'); onClose(); }}><span style={{ flex: 1 }}>{n}</span><span className={'radio' + (isRub() === v ? ' on' : '')} /></button>)}</>}
  </Sheet>);
}
function PromoSheet({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const [code, setCode] = useState(''), [busy, setBusy] = useState(false);
  const go = async () => { setBusy(true); try { const r = await api<{ amount: number }>('/promo', { body: { code } }); toast('+' + som(r.amount)); onDone(); onClose(); } catch (e) { fail(e); } finally { setBusy(false); } };
  return (<Sheet onClose={onClose}><h2>{t('Promokod')}</h2>
    <input className="field" placeholder={t('Promokodni kiriting')} value={code} autoCapitalize="characters" onChange={e => setCode(e.target.value.toUpperCase())} />
    <button className="btn full" disabled={busy || code.trim().length < 3} onClick={go}>{busy ? t('Kuting…') : t('Faollashtirish')}</button>
  </Sheet>);
}
let HIDE_PRO = false;
/** Har bir narsada: Pro yo'q bo'lsa Pro narxi va tejaladigani, Pro bor bo'lsa hozir tejayotgani */
function ProTip({ price = 0, pro = 0, full = 0, onPro }: { price?: number; pro?: number; full?: number; onPro?: () => void }) {
  if (HIDE_PRO || !(price > 0)) return null;
  if (full > price) return <p className="nm-pro ok"><Icon n="crown" size={16} /><span><span>Pro bilan shu xaridda {som(full - price)} tejaysiz.</span> <span>Oddiy narx {som(full)}</span></span></p>;
  return pro > 0 && pro < price && onPro ? <button className="nm-up" onClick={onPro}><Icon n="crown" size={22} /><p><b>Pro bilan {som(pro)}</b>Shu xaridda {som(price - pro)} tejaysiz</p><i>Pro olish</i></button> : null;
}
const ProPrice = ({ price, pro }: { price: number; pro?: number }) => !HIDE_PRO && pro && pro < price ? <em className="ppr"><Icon n="crown" size={12} /> {som(pro)}</em> : null;
/** Profil va Pro oynasida: oxirgi 30 kun hisobi */
function ProSum({ me, onPro }: { me: Me; onPro?: () => void }) {
  const st = (me as any).proStat; if (HIDE_PRO || !st) return null;
  if (me.sub?.active) return st.won > 0 ? <p className="nm-pro ok"><Icon n="crown" size={18} /><span>Pro sizga 30 kunda {som(st.won)} tejab berdi</span></p> : null;
  if (!(st.missed > 0)) return null;
  const tx = <p><b>Pro bilan {som(st.missed)} tejardingiz</b>Oxirgi 30 kundagi xaridlaringizda</p>;
  return onPro ? <button className="nm-up" onClick={onPro}><Icon n="crown" size={22} />{tx}<i>Pro olish</i></button> : <div className="nm-up"><Icon n="crown" size={22} />{tx}</div>;
}
const Verified = () => HIDE_PRO ? null : <svg className="vf" viewBox="0 0 24 24" width="18" height="18" aria-label="PRO"><path fill="#3b82f6" d="M12 1.5l2.6 1.9 3.2-.1 1 3 2.6 1.9-1 3 1 3-2.6 1.9-1 3-3.2-.1L12 22.5l-2.6-1.9-3.2.1-1-3-2.6-1.9 1-3-1-3 2.6-1.9 1-3 3.2.1z" /><path fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" d="M7.8 12.3l3 3 5.6-6" /></svg>;
function SubSheet({ me, onClose, onRefresh, onTopup }: { me: Me; onClose: () => void; onRefresh: () => void; onTopup: (a: number) => void }) {
  const sub = me.sub, [busy, setBusy] = useState(false), price = sub?.price ?? 0, short = Math.max(0, price - me.user.balance);
  const buy = async () => { if (short > 0) return onTopup(short); setBusy(true); try { await api('/sub/buy', { body: {} }); toast(t('Obuna faollashdi')); onRefresh(); } catch (e) { fail(e); } finally { setBusy(false); } };
  const auto = async () => { try { await api('/sub/auto', { body: { on: !sub?.auto } }); onRefresh(); } catch (e) { fail(e); } };
  const claimGift = async (kind: string) => { setBusy(true); try { await api('/sub/gift', { body: { kind } }); toast(t('Sovg\'a olindi — Ijaralar bo\'limida')); onRefresh(); } catch (e) { fail(e); } finally { setBusy(false); } };
  const waitGift = async (kind: string) => { try { await api('/sub/gift/wait', { body: { kind } }); toast(t('Bo\'shaganda xabar beramiz')); onRefresh(); } catch (e) { fail(e); } };
  return (<Sheet onClose={onClose}><h2><Icon n="gem" size={22} /> Pro {t('Obuna').toLowerCase()}</h2>
    <ProSum me={me} />
    <ul className="perks">
      {([['clock', "Hamma narsa 31 kungacha ijaraga (obunasiz: arzonlari 7, o'rtachalari 14 kun)"], ['market', 'Gift, username va raqam ijarasi arzonroq narxda'], ['wallet', 'Xizmat haqiga 50% chegirma'], ['sparkles', 'Kunlik coin ×2 (seriya bonuslari ham)'], ['gift', 'Har oy 1 ta username va 1 ta gift — 5 kunga bepul'], ['users', "Do'st taklif qilsangiz bonus ×2 (5% → 10%)"], ['star', 'Stars/Premium arzonroq (ustama 5% kam)']] as [IconName, string][]).map(([ic, tx]) => <li key={ic}><i className="pi"><Icon n={ic} size={18} /></i><span>{t(tx)}</span></li>)}
      <li><i className="pi"><Verified /></i><span>{t('Ismingiz yonida ko\'k tasdiq belgisi (profil va Top)')}</span></li>
    </ul>
    {sub?.active && !!sub.gifts?.length && <><h3 className="stt">{t('Obuna sovg\'angiz')}</h3>{sub.gifts.map(g => <div key={g.kind} className="row" style={{ marginBottom: 8 }}><div className="mid"><b>{g.title}</b><small>{g.days} {t('kunga bepul')} · {g.kind === 'gift' ? 'gift' : 'username'}</small></div>
      {g.state === 'ready' ? <button className="b sm" disabled={busy} onClick={() => claimGift(g.kind)}>{t('Olish')}</button> : g.state === 'used' ? <small className="muted">{t('Bu oy olingan')}</small> : g.waiting ? <small className="muted">{t('Xabar beramiz')}</small> : <button className="b sm g" onClick={() => waitGift(g.kind)}>{t('Band — xabar bering')}</button>}</div>)}</>}
    <div className="sum"><div>{t('Narxi')}<b>{som(price)} / {t('25 kun')}</b></div>{sub?.active && <div>{t('Tugaydi')}<b>{fmtDate(sub.until)}</b></div>}</div>
    {me.perk === 'first' && <p className="sub">🎁 {t("Birinchi buyurtmangizda obunasiz ham 31 kungacha olasiz.")}</p>}
    <div className="pro-buy">{!sub?.active && price > 0 && <p><b>{som(price)}</b> / {t('25 kun')}</p>}<button className="btn full" disabled={busy || price <= 0} onClick={buy}>{busy ? t('Kuting…') : short > 0 ? `${t("Balansni to'ldirish")}: ${som(short)}` : sub?.active ? t('Uzaytirish (+25 kun)') : t('Pro olish')}</button></div>
    {sub?.active && <button className="btn full alt" style={{ marginTop: 8 }} onClick={auto}>🔁 {t('Avto yangilash')}: {sub.auto ? t('yoqilgan') : t("o'chirilgan")}</button>}
    <p className="sub" style={{ textAlign: 'center', margin: '10px 0 0' }}>{t('Balansingiz')}: {som(me.user.balance)}</p>
  </Sheet>);
}
function DailySheet({ me, onClose, onRefresh, onRented }: { me: Me; onClose: () => void; onRefresh: () => void; onRented: () => void }) {
  const d = me.daily, [busy, setBusy] = useState(false), [shop, setShop] = useState<any[] | null>(null);
  useEffect(() => { api<any[]>('/coins/shop').then(setShop).catch(() => setShop([])); }, [d?.coins]);
  if (!d) return null;
  const take = async () => {
    setBusy(true);
    try { const r = await api<any>('/checkin', { body: {} }); tg?.HapticFeedback?.notificationOccurred?.('success'); toast(r.bonus ? `🎉 +${r.got} coin (bonus +${r.bonus})!` : `🪙 +${r.got} coin`); onRefresh(); } catch (e) { fail(e); } finally { setBusy(false); }
  };
  const buy = async (g: any) => {
    setBusy(true);
    try { await api('/coins/rent', { body: { listing: g.id } }); toast(`✅ ${g.title} — 1 ${t('kun')}`); onRented(); } catch (e) { fail(e); } finally { setBusy(false); }
  };
  return (<Sheet onClose={onClose}>
    <h2>🪙 {t('Kunlik coin')}</h2>
    <div className="daily">
      <div className="dtop"><span className="dfire">🔥 {d.streak} {t('kun')}</span><span className="dcoin">🪙 {d.coins}</span></div>
      <small>{d.checked ? t('Bugun olindi. Ertaga yana keling — seriya uzilmasin!') : d.nextBonus ? `${t('Har kuni kiring')}: ${d.nextBonus}-${t('kunda bonus')}` : t("Har kuni kiring va coin yig'ing")}</small>
      <button className="btn sm" disabled={busy || d.checked} onClick={take}>{d.checked ? `✅ ${t('Bugun olindi')}` : `🪙 ${t('Bugungi coinni olish')}`}</button>
    </div>
    <small style={{ display: 'block', margin: '8px 2px', opacity: .85 }}>🎁 <b>15</b>{getLang() === 'uz' ? '-' : ' '}{t('kun')}: {t('bepul gift (1 kun)')} · <b>31</b>{getLang() === 'uz' ? '-' : ' '}{t('kun')}: {t('bepul raqam (1 kun)')}</small>
    {([['gift', d.voucher, '🎁 ' + t('15 kunlik mukofot: bepul gift (1 kun)')], ['number', d.numberVoucher, '📱 ' + t('31 kunlik mukofot: bepul raqam (1 kun)')]] as const).map(([w, on, label]) => on && <div key={w} className="daily" style={{ marginTop: 10 }}>
      <b>{label}</b>
      {w === 'gift' && <small><a onClick={() => d.giftLink && (tg?.openTelegramLink ? tg.openTelegramLink(d.giftLink) : window.open(d.giftLink))}>{d.giftLink}</a></small>}
      <button className="btn sm" disabled={busy} onClick={async () => { setBusy(true); try { await api('/coins/gift', { body: { which: w } }); toast(`✅ ${t('Mukofot olindi — 1 kun')}`); onRented(); } catch (e) { fail(e); } finally { setBusy(false); } }}>{t('Olish')}</button>
    </div>)}
    <h3 className="stt">{t("Coin bilan bepul olish (1 kun)")}</h3>
    {shop === null ? <p className="sub">{t('Yuklanmoqda…')}</p> : shop.length === 0 ? <p className="sub">{t("Hozircha coin bilan olinadigan narsa yo'q")}</p> : shop.map(g => (
      <div key={g.id} className="row">
        {g.image_url ? <img className="fav" src={g.image_url} alt="" /> : <span className="fav">{g.title[0]}</span>}
        <div className="mid"><b>{g.title}</b><small>{g.kind}</small></div>
        <button className="btn sm" disabled={busy || d.coins < g.coins} onClick={() => buy(g)}>🪙 {g.coins}</button>
      </div>))}
  </Sheet>);
}

function Profile({ me, onTopup, onChat, onLang, onRefresh, onDaily }: { me: Me; onDaily: () => void; onTopup: () => void; onChat: () => void; onLang: (l: Lang) => void; onRefresh: () => void }) {
  const [subOpen, setSubOpen] = useState(false), [promo, setPromo] = useState(false), [wd, setWd] = useState(false), [loan, setLoan] = useState(false), [lang, setLangOpen] = useState(false);
  const [ref, setRef] = useState<any>(null), [hist, setHist] = useState<any[]>([]), [rank, setRank] = useState<number | null>(null);
  useEffect(() => { api('/referral').then(setRef).catch(fail); api<any[]>('/ledger').then(setHist).catch(fail); api<any>('/contest').then(c => setRank(c.me?.rank ?? null)).catch(() => {}); }, []);
  const u = me.user;
  const share = () => { const url = `https://t.me/share/url?url=${encodeURIComponent(ref.link)}&text=${encodeURIComponent('IjaragaOl — username, NFT gift va raqam ijarasi')}`; tg?.openTelegramLink ? tg.openTelegramLink(url) : window.open(url); };
  const stat = (ic: IconName, v: React.ReactNode, label: string) => <div className="stat"><div className="sv"><Icon n={ic} size={20} />{v}</div><small>{label}</small></div>;
  const Mrow = ({ ic, label, right, onClick }: { ic: IconName; label: string; right?: React.ReactNode; onClick: () => void }) => <button className="mrow" onClick={onClick}><Icon n={ic} size={20} /><span>{label}</span>{right && <i>{right}</i>}<Icon n="chev" size={16} /></button>;
  return (<>
    {!!me.credit?.debt && <div className="note" style={{ marginBottom: 12, borderColor: '#ef4444' }}>🕒 {t('Qarzingiz')}: <b>{som(me.credit.debt)}</b>. {t("Balansni to'ldirsangiz avtomatik yopiladi.")}{me.credit.overdue ? ' ⚠️ ' + t("Muddati o'tgan") : ''}</div>}
    <div className="phero"><div className="pava">{u.photo_url ? <img src={u.photo_url} /> : u.first_name[0]}</div><b>{u.first_name}{me.sub?.active && <Verified />}</b><small>{u.username ? '@' + u.username : 'ID ' + u.id}</small></div>
    <div className="stats">
      {stat('gift', me.stats.listings, t("E'lonlar"))}
      {stat('users', ref ? ref.invited : '–', t('Taklif qilinganlar'))}
      {stat('clock', me.activeRentals, t('Faol ijaralar'))}
      {stat('wallet', <>{som(u.balance)}</>, t('Balans'))}
      {stat('trophy', rank ? '#' + rank : '–', t("Haftalik o'rin"))}
      {stat('star', som(me.stats.spent), t('Jami xaridlar'))}
    </div>
    <div style={{ display: 'flex', gap: 10, marginBottom: 12 }}>
      <button className="btn full" onClick={onTopup}><Icon n="plus" size={16} sw={2.4} /> {t("To'ldirish")}</button>
      {me.canWithdraw && <button className="btn full alt" onClick={() => setWd(true)}><Icon n="wallet" size={18} /> {t('Pul yechish')}</button>}
    </div>
    <ProSum me={me} onPro={() => setSubOpen(true)} />
    <button className="btn full alt" style={{ marginBottom: 12 }} onClick={() => setLoan(true)}><Icon n="wallet" size={18} /> Garov evaziga qarz</button>
    {loan && <LoanSheet me={me} onClose={() => setLoan(false)} onChange={onRefresh} />}
    {wd && <WithdrawSheet onClose={() => setWd(false)} />}
    <div className="card pref"><h4 className="h4i"><Icon n="users" size={17} /> {t('Referal')}</h4>{ref && <><small style={{ whiteSpace: 'normal' }}>Har bir yangi do'stingiz birinchi ijarasini qilsa — sizga ijara summasidan {ref.pct}%.</small><button className="buy" onClick={share}>{t("Do'stlarga yuborish")}</button></>}</div>
    <div className="menu">
      <Mrow ic="chat" label={t('Admin bilan chat')} right={me.chatUnread > 0 ? <b className="cnt2">{me.chatUnread}</b> : undefined} onClick={onChat} />
      <Mrow ic="sparkles" label={t('Kunlik coin')} right={`🔥${me.daily?.streak ?? 0} · 🪙${me.daily?.coins ?? 0}`} onClick={onDaily} />
      {!me.hide?.pro && <Mrow ic="gem" label={t('Obuna')} right={me.sub?.active ? (me.sub.gifts?.some(g => g.state === 'ready') ? '🎁 ' + t('Sovg\'a tayyor') : '⭐ ' + fmtDate(me.sub.until)) : som(me.sub?.price ?? 0)} onClick={() => setSubOpen(true)} />}
      <Mrow ic="gift" label={t('Promokod')} onClick={() => setPromo(true)} />
      <Mrow ic="globe" label={t('Til')} right={LANGS.find(l => l[0] === getLang())![1]} onClick={() => setLangOpen(true)} />
      {me.isAdmin && <Mrow ic="shield" label={t('Admin panel')} onClick={() => { location.href = '/admin'; }} />}
    </div>
    {subOpen && <SubSheet me={me} onClose={() => setSubOpen(false)} onRefresh={onRefresh} onTopup={a => { setSubOpen(false); onTopup(); }} />}
    {promo && <PromoSheet onClose={() => setPromo(false)} onDone={onRefresh} />}
    {lang && <LangSheet onPick={onLang} onClose={() => setLangOpen(false)} />}
    <div className="note noteI"><Icon n="shield" size={20} /><span>{t("Pul ijara tugaguncha platformada ushlab turiladi. Muammo bo'lsa — administratorga yozing.")}</span></div>
    {hist.length > 0 && <><h1 style={{ fontSize: 20 }}>{t('Tarix')}</h1>{hist.slice(0, 15).map(h => <div className="row" key={h.id}><div className="mid"><b style={{ fontSize: 14 }}>{h.note || h.kind}</b><small>{fmtDate(h.created_at)}</small></div><b style={{ color: h.amount > 0 ? 'var(--green)' : 'var(--red)' }}>{h.amount > 0 ? '+' : ''}{som(h.amount)}</b></div>)}</>}
  </>);
}

/* ---------------- Chat with admin ---------------- */
function ChatTab({ onBack }: { onBack: () => void }) {
  const load = useCallback(() => api<ChatData>('/chat'), []);
  const send = useCallback((p: any) => api<ChatData>('/chat', { body: p }), []);
  return <ChatView load={load} send={send} mine={m => !m.from_admin} toast={t => toast(t, true)} onBack={onBack} warn />;
}

/* ---------------- Shell ---------------- */
const NAVI: Record<string, IconName> = { market: 'market', rentals: 'clock', top: 'trophy' };
const Ic = ({ k }: { k: string }) => <Icon n={NAVI[k]} size={22} sw={1.8} />;

/** Til tanlovi serverda ham turadi: bot xabarlari shu tilda keladi, yangi telefonda qayta so'ralmaydi */
let asked = false;
function syncLang(srv: string) {
  let own = ''; try { own = localStorage.getItem('lang') || ''; } catch { /* ignore */ }
  if (!own && srv) setLang(srv as Lang);
  else if (own && own !== srv) api('/me/lang', { body: { lang: own } }).catch(() => {});
}
const needLang = (srv: string) => { let own = ''; try { own = localStorage.getItem('lang') || ''; } catch { /* ignore */ } return !asked && !own && !srv && /^(ru|be|kk|ky|tg|uk)/.test(String(tg?.initDataUnsafe?.user?.language_code || new URLSearchParams(location.search).get('lc') || '')); };

/** Do'st taklifi havolasi: bir marta ishlatiladi, sahifa yangilansa qayta yuborilmaydi */
let pnTaken: string | undefined;
function pnCode() { if (pnTaken === undefined) { const q = new URLSearchParams(location.search); pnTaken = q.get('pn') || ''; if (pnTaken) { q.delete('pn'); try { history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q : '') + location.hash); } catch { /* ignore */ } setTimeout(() => { pnTaken = ''; }, 1500); } } return pnTaken || undefined; }
export default function App() {
  const [tab, setTab] = useState<Tab>('market'), [me, setMe] = useState<Me | null>(null), [sheet, setSheet] = useState<Listing | null>(null);
  const [topup, setTopup] = useState<number | null>(null), [splash, setSplash] = useState(true), [fail401, setFail401] = useState('');
  const [proOpen, setProOpen] = useState(false);
  const [bd, setBd] = useState(false), [kind0, setKind0] = useState('');
  const [rev, setRev] = useState(0), [gate, setGate] = useState<{ ok: boolean; channels: { name: string; url: string }[] } | null>(null), [gateBusy, setGateBusy] = useState(false);
  const [prods, setProds] = useState<any[]>([]), [svc, setSvc] = useState<null | 'stars' | 'premium' | 'gifts' | 'donat' | 'numbers' | 'vpn' | 'ton' | 'ads' | 'draw' | 'game'>(() => new URLSearchParams(location.search).has('gv') ? 'draw' : new URLSearchParams(location.search).has('pn') ? 'game' : null), [nm, setNm] = useState(false), [tn, setTn] = useState(false), [sgN, setSgN] = useState(0), [dn, setDn] = useState<any[]>([]), [cat, setCat] = useState<any>(null), [dailyOpen, setDailyOpen] = useState(false);
  const loadDn = () => { api<any[]>('/donat').then(setDn).catch(() => {}); }; // Pro olingach narxlar yangilanadi
  const loadShop = () => { api<any[]>('/products').then(setProds).catch(() => {}); api<any[]>('/stargifts').then(r => setSgN(r.length)).catch(() => {}); loadDn(); api<any>('/ton').then(r => setTn(!!r.on)).catch(() => {}); api<any>('/numbers').then(r => setNm(!!r.on)).catch(() => {}); api<any>('/fragment/catalog').then(setCat).catch(() => {}); };
  useEffect(loadShop, []);
  /** Til almashsa: avval serverga yoziladi, keyin narxlar va matnlar yangidan olinadi */
  const pickLang = async (l: Lang) => { setLang(l); setRev(v => v + 1); await api('/me/lang', { body: { lang: l } }).catch(() => {}); loadShop(); loadMe(); setRev(v => v + 1); };
  HIDE_PRO = !!me?.hide?.pro; BUNDLE_ON = !!(me as any)?.bundle;
  const loadGate = useCallback(() => api<any>('/gate').then(setGate).catch(() => setGate({ ok: true, channels: [] })), []);
  useEffect(() => { loadGate(); }, [loadGate]);
  const loadMe = useCallback(() => api<Me>('/me').then(m => { setRate((m as any).rub); syncLang((m.user as any).lang || ''); setMe(m); }).catch(e => setFail401(e.message)), []);
  useEffect(() => { loadMe(); const t = setTimeout(() => setSplash(false), 450); return () => clearTimeout(t); }, [loadMe]);
  if (fail401) return <div className="wrap"><div className="empty"><div className="ic"><Icon n="lock" size={38} sw={1.6} /></div><b>{fail401}</b><p className="sub">Bu ilova Telegram ichida, @IjaragaOl_bot orqali ochiladi.</p></div></div>;
  if (!me) return <div className="splash"><img src="/logo.png" alt="IjaragaOl" /></div>;
  const u = me.user;
  if (gate && !gate.ok) return (<div className="wrap"><div className="gate"><div className="ic"><Icon n="shield" size={44} sw={1.6} /></div><h2>Kanalga obuna bo'ling</h2><p className="sub">Botdan foydalanish uchun quyidagi kanallarga obuna bo'ling, so'ng «Tekshirish» tugmasini bosing.</p>
    {gate.channels.map(c => <a key={c.name} className="row" href={c.url} onClick={e => { e.preventDefault(); tg?.openTelegramLink ? tg.openTelegramLink(c.url) : window.open(c.url); }}><div className="mid"><b>{c.name}</b></div><span className="btn sm">Obuna bo'lish</span></a>)}
    <button className="btn full" disabled={gateBusy} onClick={async () => { setGateBusy(true); await loadGate(); setGateBusy(false); }}>{gateBusy ? 'Kuting…' : 'Obunani tekshirish'}</button></div></div>);
  return (<>
    <div className={'splash' + (splash ? '' : ' hide')}><img src="/logo.png" alt="" /></div>
    <div id="toast" />
    <div className="wrap" key={tab + rev}>
      <div className="top">
        <div className="pill" onClick={() => setTab('profile')}><div className="ava">{u.photo_url ? <img src={u.photo_url} /> : u.first_name[0]}</div><div style={{ minWidth: 0 }}><small>{t('SALOM,')}</small><b>{u.first_name}</b></div></div>
        <button className="cbtn" onClick={() => { setTab('chat'); setTimeout(loadMe, 2500); }} title={t("Admin bilan chat")}><Icon n="chat" size={20} />{me.chatUnread > 0 && <i className="cnt">{me.chatUnread}</i>}</button>
        <div className="bal" onClick={() => setTopup(0)}>{isRub() ? inRub(u.balance) : new Intl.NumberFormat('fr-FR').format(u.balance).replace(/\s/g, ' ')}<i><Icon n="plus" size={18} sw={2.4} /></i></div>
      </div>
      {tab === 'market' && <Market kind0={kind0} onBundle={BUNDLE_ON ? () => setBd(true) : undefined} onNy={me.ny?.on ? () => setTab('top') : undefined} onDaily={() => setDailyOpen(true)} dailyDone={!!me.daily?.checked} onOpen={setSheet} onService={setSvc} avail={{ vpn: !!(me as any).vpn, stars: !me.hide?.sp && (!!cat?.stars?.length || prods.some(p => p.kind === 'stars')), premium: !me.hide?.sp && (!!cat?.premium?.length || prods.some(p => p.kind === 'premium')), gifts: sgN > 0, donat: dn.some(g => g.packs.length > 0), numbers: nm, ton: tn, ads: !!(me as any).ads, game: !!(me as any).game } as any} />}
      {tab === 'rentals' && <Rentals goMarket={() => setTab('market')} canList={me.canList} me={me} onOpen={setSheet} />}
      {tab === 'top' && <Top ny={!!me.ny?.on} admin={!!me.isAdmin} />}
      {tab === 'chat' && <ChatTab onBack={() => setTab('market')} />}
      {tab === 'profile' && <Profile me={me} onTopup={() => setTopup(0)} onChat={() => setTab('chat')} onLang={pickLang} onRefresh={loadMe} onDaily={() => setDailyOpen(true)} />}
    </div>
    {!sheet && !svc && !bd && tab !== 'chat' && <BundleBar onOpen={() => setBd(true)} />}
    {bd && <BundleSheet avail={{ stars: !me.hide?.sp && !!cat?.enabled && !!cat?.stars?.length, premium: !me.hide?.sp && !!cat?.enabled && !!cat?.premium?.length, vpn: !!(me as any).vpn, donat: dn.some(g => g.packs.length > 0) }} onClose={() => { setBd(false); loadMe(); }} onTopup={a => { setBd(false); setTopup(a); }} onDone={rent => { setBd(false); loadMe(); if (rent) setTab('rentals'); setRev(v => v + 1); }} onAdd={k => { setBd(false); if (k === 'gift' || k === 'username') { setKind0(k); setTab('market'); setRev(v => v + 1); } else setSvc(k as any); }} />}
    <div className="nav">
      <button className="round" onClick={() => setTab('market')} title="Menyu"><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#c4b5fd" strokeWidth="2"><rect x="3" y="3" width="7" height="7" rx="2" /><rect x="14" y="3" width="7" height="7" rx="2" /><rect x="3" y="14" width="7" height="7" rx="2" /><rect x="14" y="14" width="7" height="7" rx="2" /></svg></button>
      <div className="dock">{([['market', 'Bozor'], ['rentals', 'Ijaralar'], ['top', 'Top']] as const).map(([k, n]) => (<button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}><Ic k={k} />{t(n)}</button>))}</div>
      <button className="round" onClick={() => setTab('profile')}>{u.photo_url ? <img src={u.photo_url} /> : <b>{u.first_name[0]}</b>}</button>
    </div>
    {svc === 'numbers' && <NumberSheet onPro={() => { setSvc(null); setProOpen(true); }} me={me} onClose={() => { setSvc(null); loadMe(); }} onRefresh={loadMe} onTopup={a => { setSvc(null); setTopup(a); }} />}
    {svc === 'vpn' && <VpnSheet me={me} onPro={() => { setSvc(null); setProOpen(true); }} onClose={() => { setSvc(null); loadMe(); }} onRefresh={loadMe} onTopup={a => { setSvc(null); setTopup(a); }} />}
    {svc === 'game' && <Suspense fallback={<div className="splash"><img src="/logo.png" alt="" /></div>}><Penalty code={pnCode()} onClose={() => { setSvc(null); loadMe(); }} /></Suspense>}
    {svc === 'draw' && <DrawSheet onClose={() => setSvc(null)} onGot={loadMe} />}
    {svc === 'ads' && <AdsSheet me={me} onClose={() => { setSvc(null); loadMe(); }} onRefresh={loadMe} onTopup={a => { setSvc(null); setTopup(a); }} />}
    {svc === 'ton' && <TonSheet onClose={() => { setSvc(null); loadMe(); }} onTopup={a => { setSvc(null); setTopup(a); }} onRefresh={loadMe} />}
    {svc === 'donat' && <DonatSheet onPro={() => setProOpen(true)} games={dn} me={me} onClose={() => setSvc(null)} onTopup={a => { setSvc(null); setTopup(a); }} onDone={() => { setSvc(null); loadMe(); }} />}
    {svc === 'gifts' && <StarGiftsSheet onPro={() => setProOpen(true)} me={me} onClose={() => setSvc(null)} onTopup={a => { setSvc(null); setTopup(a); }} onDone={() => { setSvc(null); loadMe(); }} />}
    {(svc === 'stars' || svc === 'premium') && <ServicesSheet onPro={() => { setSvc(null); setProOpen(true); }} title={svc === 'stars' ? 'Stars' : 'Premium'} products={prods.filter(p => p.kind === svc)} cat={cat} me={me} onClose={() => setSvc(null)} onTopup={a => { setSvc(null); setTopup(a); }} onDone={() => { setSvc(null); loadMe(); }} />}
    {dailyOpen && <DailySheet me={me} onClose={() => setDailyOpen(false)} onRefresh={loadMe} onRented={() => { setDailyOpen(false); loadMe(); setTab('rentals'); setRev(v => v + 1); }} />}
    {sheet && <ListingSheet l={sheet} me={me} onClose={() => setSheet(null)} onTopup={a => { setSheet(null); setTopup(a); }} onDone={() => { setSheet(null); loadMe(); setTab('rentals'); setRev(v => v + 1); }} onPro={() => setProOpen(true)} />}
    {proOpen && <SubSheet me={me} onClose={() => setProOpen(false)} onRefresh={() => { loadMe(); loadDn(); }} onTopup={a => { setProOpen(false); setTopup(a); }} />}
    {needLang((u as any).lang || '') && <LangSheet onPick={pickLang} onClose={() => { asked = true; setRev(v => v + 1); }} />}
    {topup !== null && <TopupSheet preset={topup} onClose={() => { setTopup(null); loadMe(); }} />}
  </>);
}

import { useEffect, useRef, useState } from 'react';
import { Icon, IconName } from './Icon';
import { getLang } from './i18n';

export interface BannerT { id?: number; title: string; subtitle: string; image_url: string | null; color: string; link_kind: string; ad?: number }
export const GRAD: Record<string, string> = {
  blue: 'linear-gradient(120deg,#0b3a8f,#1d6fe0)', violet: 'linear-gradient(120deg,#3b1d9e,#8b3df0)', pink: 'linear-gradient(120deg,#7a1d6e,#d946ef)',
  gold: 'linear-gradient(120deg,#8a5a12,#e8a93f)', green: 'linear-gradient(120deg,#0b6b52,#22b890)',
};
const DARK: Record<string, string> = { '/bn-number.jpg': '#04122e', '/bn-username.jpg': '#120726', '/bn-gift.jpg': '#04201c' };
const KIND_ICO: Record<string, IconName> = { username: 'at', number: 'phone', gift: 'gift', other: 'sparkles', all: 'grid', '': 'sparkles' };

export const DEFAULT_BANNERS: BannerT[] = [
  { title: 'Anonim raqamlar', subtitle: '+888 raqamlar bir bosishda', image_url: '/bn-number.jpg', color: 'blue', link_kind: 'number' },
  { title: 'Username', subtitle: 'Noyob nomni hoziroq oling', image_url: '/bn-username.jpg', color: 'violet', link_kind: 'username' },
  { title: 'NFT gift ijarasi', subtitle: 'Eng chiroyli giftlar sizniki', image_url: '/bn-gift.jpg', color: 'green', link_kind: 'gift' },
  { title: "Do'st taklif qiling", subtitle: "Bonus oling: profilda havolangiz bor", image_url: null, color: 'gold', link_kind: '' },
];
/** Always 4 slides: the admin's active banners first, the remaining slots filled from the defaults. */
export const fillBanners = (real: BannerT[]): BannerT[] => [...real, ...DEFAULT_BANNERS.filter(d => !real.some(r => r.link_kind === d.link_kind))].slice(0, 4);

/** Oxirgi ko'rilgan o'z bannerlarimiz (reklama va konkurs emas): keyingi ochilishda darhol chiqadi */
export const saveBanners = (b: BannerT[]) => { try { localStorage.setItem('bn', JSON.stringify(b.filter(x => Number(x.id) > 0))); } catch { /* xotira yopiq */ } };
export const savedBanners = (): BannerT[] => { try { const a = JSON.parse(localStorage.getItem('bn') || '[]'); return Array.isArray(a) ? a.filter(x => x && typeof x.title === 'string') : []; } catch { return []; } };

export function Carousel({ items, onPick }: { items: BannerT[]; onPick: (b: BannerT) => void }) {
  const ref = useRef<HTMLDivElement>(null), [i, setI] = useState(0), hold = useRef(0);
  const go = (n: number) => { const el = ref.current; if (el) el.scrollTo({ left: n * el.clientWidth, behavior: 'smooth' }); };
  useEffect(() => {
    const t = setInterval(() => {
      if (Date.now() < hold.current || items.length < 2) return;
      go((i + 1) % items.length);
    }, 4000);
    return () => clearInterval(t);
  }, [i, items.length]);
  return (<div className="carousel">
    <div className="banners" ref={ref} onPointerDown={() => { hold.current = Date.now() + 8000; }}
      onScroll={e => { const el = e.currentTarget; setI(Math.round(el.scrollLeft / (el.clientWidth || 1))); }}>
      {items.map((b, k) => <BannerCard key={b.id ?? 'd' + k} b={b} onClick={() => onPick(b)} />)}
    </div>
    <div className="dots">{items.map((_, k) => <i key={k} className={k === i ? 'on' : ''} onClick={() => { hold.current = Date.now() + 8000; go(k); }} />)}</div>
  </div>);
}

export function BannerCard({ b, onClick }: { b: BannerT; onClick?: () => void }) {
  let own = b.link_kind === 'daily' && getLang() !== 'uz' && (getLang() === 'ru' ? ['Монеты каждый день', 'Заходите и копите на бесплатный гифт'] : ['Daily coins', 'Come every day and save up for a free gift']); // rasmdagi o'zbekcha yozuv ustiga tarjimasi
  if (!own && b.image_url?.startsWith('/bn-') && getLang() !== 'uz') own = [b.title, b.subtitle];
  const draw = b.link_kind === 'draw' && !b.image_url; if (draw) own = [b.title, b.subtitle]; // konkurs: rasm + jonli yozuv (sovrin nomi o'zgarsa ham to'g'ri chiqadi)
  const bg = draw ? 'url("/bn-draw.jpg") center/cover no-repeat' : own ? `linear-gradient(90deg,${DARK[b.image_url || ''] || '#031a4d'} 0 ${DARK[b.image_url || ''] ? '48%,transparent 60%' : '57%,transparent 68%'}), url("${b.image_url}") center/cover no-repeat` : b.image_url ? `url("${b.image_url}") center/cover no-repeat` : GRAD[b.color] || GRAD.blue;
  return (
    <div className={'banner' + (onClick && b.link_kind ? ' tap' : '')} style={{ background: bg }} onClick={b.link_kind ? onClick : undefined}>
      {b.ad && <small className="bn-ad">Reklama</small>}
      {own && <div style={{ maxWidth: '58%' }}><h2 style={{ fontSize: 20, lineHeight: 1.15, maxWidth: 'none' }}>{own[0]}</h2><p style={{ maxWidth: 'none', fontSize: 13 }}>{own[1]}</p></div>}
      {!b.image_url && !draw && b.title && <h2>{b.title}</h2>}{!b.image_url && !draw && b.subtitle && <p>{b.subtitle}</p>}
      {!b.image_url && !draw && <span className="big"><Icon n={KIND_ICO[b.link_kind] || 'sparkles'} size={96} sw={1.2} /></span>}
    </div>
  );
}

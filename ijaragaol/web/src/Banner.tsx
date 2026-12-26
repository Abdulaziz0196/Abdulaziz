import { useEffect, useRef, useState } from 'react';
import { Icon, IconName } from './Icon';
import { getLang } from './i18n';

export interface BannerT { id?: number; title: string; subtitle: string; image_url: string | null; color: string; link_kind: string; ad?: number }
export const GRAD: Record<string, string> = {
  blue: 'linear-gradient(120deg,#0b3a8f,#1d6fe0)', violet: 'linear-gradient(120deg,#3b1d9e,#8b3df0)', pink: 'linear-gradient(120deg,#7a1d6e,#d946ef)',
  gold: 'linear-gradient(120deg,#8a5a12,#e8a93f)', green: 'linear-gradient(120deg,#0b6b52,#22b890)',
};
const KIND_ICO: Record<string, IconName> = { username: 'at', number: 'phone', gift: 'gift', other: 'sparkles', all: 'grid', '': 'sparkles' };

export const DEFAULT_BANNERS: BannerT[] = [
  { title: 'Anonim raqamlar', subtitle: '+888 raqamlar bir bosishda', image_url: null, color: 'blue', link_kind: 'number' },
  { title: 'Username', subtitle: 'Noyob nomni hoziroq oling', image_url: null, color: 'violet', link_kind: 'username' },
  { title: 'NFT gift ijarasi', subtitle: 'Eng chiroyli giftlar sizniki', image_url: null, color: 'pink', link_kind: 'gift' },
  { title: "Do'st taklif qiling", subtitle: "Bonus oling: profilda havolangiz bor", image_url: null, color: 'gold', link_kind: '' },
];
/** Always 4 slides: the admin's active banners first, the remaining slots filled from the defaults. */
export const fillBanners = (real: BannerT[]): BannerT[] => [...real, ...DEFAULT_BANNERS.slice(real.length)].slice(0, 4);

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
  const own = b.link_kind === 'daily' && getLang() !== 'uz' && (getLang() === 'ru' ? ['Монеты каждый день', 'Заходите и копите на бесплатный гифт'] : ['Daily coins', 'Come every day and save up for a free gift']); // rasmdagi o'zbekcha yozuv ustiga tarjimasi
  const bg = own ? `linear-gradient(90deg,#031a4d 0 57%,transparent 68%), url("${b.image_url}") center/cover no-repeat` : b.image_url ? `url("${b.image_url}") center/cover no-repeat` : GRAD[b.color] || GRAD.blue;
  return (
    <div className={'banner' + (onClick && b.link_kind ? ' tap' : '')} style={{ background: bg }} onClick={b.link_kind ? onClick : undefined}>
      {b.ad && <small className="bn-ad">Reklama</small>}
      {own && <div style={{ maxWidth: '58%' }}><h2 style={{ fontSize: 20, lineHeight: 1.15, maxWidth: 'none' }}>{own[0]}</h2><p style={{ maxWidth: 'none', fontSize: 13 }}>{own[1]}</p></div>}
      {!b.image_url && b.title && <h2>{b.title}</h2>}{!b.image_url && b.subtitle && <p>{b.subtitle}</p>}
      {!b.image_url && <span className="big"><Icon n={KIND_ICO[b.link_kind] || 'sparkles'} size={96} sw={1.2} /></span>}
    </div>
  );
}

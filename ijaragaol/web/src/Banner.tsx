import { Icon, IconName } from './Icon';

export interface BannerT { id?: number; title: string; subtitle: string; image_url: string | null; color: string; link_kind: string }
export const GRAD: Record<string, string> = {
  blue: 'linear-gradient(120deg,#0b3a8f,#1d6fe0)', violet: 'linear-gradient(120deg,#3b1d9e,#8b3df0)', pink: 'linear-gradient(120deg,#7a1d6e,#d946ef)',
  gold: 'linear-gradient(120deg,#8a5a12,#e8a93f)', green: 'linear-gradient(120deg,#0b6b52,#22b890)',
};
const KIND_ICO: Record<string, IconName> = { username: 'at', number: 'phone', gift: 'gift', other: 'sparkles', all: 'grid', '': 'sparkles' };

export const DEFAULT_BANNERS: BannerT[] = [
  { title: 'Anonim raqamlar', subtitle: '+888 raqamlar bir bosishda', image_url: null, color: 'blue', link_kind: 'number' },
  { title: 'Username', subtitle: 'Noyob nomni hoziroq oling', image_url: null, color: 'violet', link_kind: 'username' },
  { title: 'NFT gift ijarasi', subtitle: 'Eng chiroyli giftlar sizniki', image_url: null, color: 'pink', link_kind: 'gift' },
];

export function BannerCard({ b, onClick }: { b: BannerT; onClick?: () => void }) {
  const bg = b.image_url ? `linear-gradient(90deg,#000000b0,#00000030 70%),url("${b.image_url}") center/cover` : GRAD[b.color] || GRAD.blue;
  return (
    <div className={'banner' + (onClick && b.link_kind ? ' tap' : '')} style={{ background: bg }} onClick={b.link_kind ? onClick : undefined}>
      {b.title && <h2>{b.title}</h2>}{b.subtitle && <p>{b.subtitle}</p>}
      {!b.image_url && <span className="big"><Icon n={KIND_ICO[b.link_kind] || 'sparkles'} size={96} sw={1.2} /></span>}
    </div>
  );
}

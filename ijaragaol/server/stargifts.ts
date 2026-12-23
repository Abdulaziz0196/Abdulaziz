import type { Bot } from 'grammy';
import type { Service } from './service.ts';

export interface StarGift { id: string; stars: number; emoji: string; remaining: number | null; thumb: string | null }

/** Telegram'ning oddiy (Stars bilan olinadigan) sovg'alari: botning Stars balansidan yuboriladi, mijoz so'mda to'laydi. */
export function makeStarGifts(bot: Bot | null, token: string, svc: Service, fetcher: typeof fetch = fetch) {
  let cache: { at: number; list: StarGift[] } | null = null;
  const imgs = new Map<string, { type: string; buf: Buffer }>();
  const enabled = () => !!bot;
  async function list(): Promise<StarGift[]> {
    if (!bot) return [];
    if (cache && Date.now() - cache.at < 60_000) return cache.list;
    try {
      const r = await bot.api.getAvailableGifts();
      const gifts = (r.gifts || []).filter((g: any) => g.remaining_count === undefined || g.remaining_count > 0).map((g: any) => ({
        id: String(g.id), stars: Number(g.star_count), emoji: String(g.sticker?.emoji || '🎁'), remaining: g.remaining_count ?? null, thumb: g.sticker?.thumbnail?.file_id ?? null,
      })).sort((a: StarGift, b: StarGift) => a.stars - b.stars);
      cache = { at: Date.now(), list: gifts };
      return gifts;
    } catch (e) { console.error('getAvailableGifts', (e as Error).message); return cache?.list ?? []; }
  }
  /** 1 Stars tannarxi: Marketapp narxidan avtomatik (har daqiqa yangilanadi), bo'lmasa qo'lda star_som so'm, ustiga gift_markup % — yuzliklarga yuqoriga yaxlitlanadi */
  const price = (stars: number, sub = false) => { const normal = Math.max(0, svc.setting('gift_markup', 25)), pct = sub ? Math.min(normal, Math.max(0, svc.setting('sub_markup_pct', 5)) + (svc.setting('stars50_pro', 9700) > 0 ? Math.max(0, svc.setting('gift_help', 5)) : 0)) : normal; return Math.ceil(stars * Math.max(1, svc.setting('star_som_auto', 0) || svc.setting('star_som', 200)) * (1 + pct / 100) / 100) * 100; };
  async function img(id: string) {
    const hit = imgs.get(id); if (hit) return hit;
    const g = (await list()).find(x => x.id === id);
    if (!g?.thumb || !bot) return null;
    const f = await bot.api.getFile(g.thumb);
    if (!f.file_path) return null;
    const res = await fetcher(`https://api.telegram.org/file/bot${token}/${f.file_path}`);
    if (!res.ok) return null;
    const out = { type: f.file_path.endsWith('.png') ? 'image/png' : f.file_path.endsWith('.webp') ? 'image/webp' : 'image/jpeg', buf: Buffer.from(await res.arrayBuffer()) };
    if (imgs.size > 300) imgs.clear();
    imgs.set(id, out);
    return out;
  }
  const send = async (userId: number, giftId: string) => { if (!bot) throw new Error('Bot yo\'q'); await bot.api.sendGift(userId, giftId); };
  /** Botning Stars balansi (null — olib bo'lmadi) */
  const balance = async (): Promise<number | null> => { try { return Number((await bot!.api.getMyStarBalance()).amount); } catch { return null; } };
  /** Admin akkauntiga XTR invoys yuboradi: to'langan Stars botning balansiga tushadi */
  const invoice = async (chatId: number, stars: number) => {
    if (!bot) throw new Error("Bot yo'q");
    await bot.api.sendInvoice(chatId, 'Bot Stars balansi', `Botga ${stars} Stars to'ldirish (sovg'alar uchun)`, 'botfund:' + stars, 'XTR', [{ label: 'Stars', amount: stars }]);
  };
  return { enabled, list, price, img, send, balance, invoice };
}
export type StarGifts = ReturnType<typeof makeStarGifts>;

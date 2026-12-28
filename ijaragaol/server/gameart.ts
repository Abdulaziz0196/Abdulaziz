/** O'yin ikonkalari: App Store'ning ochiq ma'lumotidan (bundle ID bo'yicha) olinadi va xotirada saqlanadi. Olinmasa — o'zimizning zaxira rasm. */
const BUNDLE: Record<string, string> = {
  pubgm: 'com.tencent.ig', freefire: 'com.dts.freefireth', mlbb: 'com.mobile.legends', standoff2: 'com.axlebolt.standoff2', codm: 'com.activision.callofduty.shooter',
  genshin: 'com.miHoYo.GenshinImpact', roblox: 'com.roblox.robloxmobile', brawl: 'com.supercell.laser', coc: 'com.supercell.magic', royale: 'com.supercell.scroll',
};
export interface Art { type: string; buf: Buffer }
export function makeGameArt(fetcher: typeof fetch = fetch, clock = () => Date.now()) {
  const done = new Map<string, Art>(), failed = new Map<string, number>(), busy = new Map<string, Promise<Art | null>>();
  async function load(slug: string): Promise<Art | null> {
    const id = BUNDLE[slug];
    for (const cc of ['us', 'gb', 'ru']) { // ba'zi o'yinlar ayrim davlat do'konida yo'q
      const r = await fetcher(`https://itunes.apple.com/lookup?bundleId=${id}&country=${cc}`, { signal: AbortSignal.timeout(8000) });
      if (!r.ok) continue;
      const hit = ((await r.json()) as any)?.results?.[0], src = String(hit?.artworkUrl512 || hit?.artworkUrl100 || '');
      if (!src || hit.bundleId !== id) continue;
      const u = new URL(src.replace(/\/\d+x\d+bb\.(jpg|png|webp)$/, '/256x256bb.$1'));
      if (u.protocol !== 'https:' || !u.hostname.endsWith('.mzstatic.com')) return null;
      const i = await fetcher(u, { signal: AbortSignal.timeout(8000), redirect: 'error' }), type = String(i.headers.get('content-type')).split(';')[0];
      if (!i.ok || !/^image\/(jpeg|png|webp)$/.test(type)) return null;
      const buf = Buffer.from(await i.arrayBuffer());
      return buf.length > 0 && buf.length < 1_000_000 ? { type, buf } : null;
    }
    return null;
  }
  return {
    /** null: hozir yo'q (10 daqiqadan keyin qayta uriniladi) */
    async get(slug: string): Promise<Art | null> {
      if (!Object.hasOwn(BUNDLE, slug)) return null;
      const hit = done.get(slug); if (hit) return hit;
      if (clock() - (failed.get(slug) ?? -Infinity) < 600_000) return null;
      let p = busy.get(slug);
      if (!p) { p = load(slug).catch(() => null).then(a => { if (a) done.set(slug, a); else failed.set(slug, clock()); busy.delete(slug); return a; }); busy.set(slug, p); }
      return p;
    },
    has: (slug: string) => Object.hasOwn(BUNDLE, slug),
  };
}

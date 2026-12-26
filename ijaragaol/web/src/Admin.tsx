import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Icon, IconName } from './Icon';
import { BannerCard, BannerT, DEFAULT_BANNERS, GRAD } from './Banner';
import { Analytics, Broadcast, Sales, UserCard, downloadCsv } from './AdminStats';
import { ChatView, ChatData, Msg } from './Chat';
import { api, fmtDate as dt, hasAdminToken, setAdminToken, som } from './api';

type Row = Record<string, any>;
export const ad = <T = any,>(path: string, body?: unknown) => api<T>('/admin' + path, { admin: true, body, method: body !== undefined ? 'POST' : 'GET' });

/* ---------- small building blocks ---------- */
function Login({ onOk }: { onOk: () => void }) {
  const [code, setCode] = useState<string | null>(null), [pw, setPw] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const go = async () => { setBusy(true); try { const r = await api('/admin/login', { body: { password: pw, ...(code ? { code } : {}) } }); if (r.need) { setCode(''); setErr(''); return; } setAdminToken(r.token); onOk(); } catch (e: any) { setErr(e.message); } finally { setBusy(false); } };
  return (<div className="login"><img src="/logo.png" alt="" /><h1>IjaragaOl panel</h1>
    <input type="password" placeholder="Parol" value={pw} autoFocus onChange={e => setPw(e.target.value)} onKeyDown={e => e.key === 'Enter' && go()} />
    {code !== null && <><p className="muted">Telegram'ingizga bot 6 xonali kod yubordi. Shu yerga yozing.</p><input inputMode="numeric" autoComplete="one-time-code" placeholder="Kod" value={code} autoFocus onChange={e => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} onKeyDown={e => e.key === 'Enter' && code.length === 6 && go()} /></>}
    {err && <p className="err">{err}</p>}<button className="btn full" disabled={busy || !pw || (code !== null && code.length !== 6)} onClick={go}>Kirish</button>
    {code !== null && <button className="btn alt full" onClick={() => { setCode(null); setErr(''); }}>Yangi kod olish</button>}</div>);
}

const TONE: Record<string, [string, string]> = {
  pending: ['Kutilmoqda', 'warn'], paid: ["O'tkazildi", 'ok'], approved: ['Tasdiqlangan', 'ok'], rejected: ['Rad etilgan', 'bad'],
  active: ['Faol', 'ok'], rented: ['Ijarada', 'info'], hidden: ['Yashirin', 'mute'],
  ended: ['Muddat tugadi', 'warn'], returned: ['Qaytarildi', 'mute'], cancelled: ['Bekor', 'bad'],
};
export const Badge = ({ s, text }: { s: string; text?: string }) => <span className={'bd ' + (TONE[s]?.[1] || 'mute')}>{text || TONE[s]?.[0] || s}</span>;
export const RENTAL_LABEL: Record<string, string> = { pending: 'Topshirilmagan', active: 'Ijarada', ended: 'Muddat tugadi', returned: 'Qaytarildi', cancelled: 'Bekor' };

function Table({ cols, rows, empty = "Hozircha bo'sh" }: { cols: [string, (r: Row) => React.ReactNode][]; rows: Row[]; empty?: string }) {
  if (!rows.length) return <div className="empty-a"><Icon n="list" size={28} sw={1.5} /><span>{empty}</span></div>;
  return (<div className="scroll"><table><thead><tr>{cols.map(([h], i) => <th key={i}>{h}</th>)}</tr></thead>
    <tbody>{rows.map((r, i) => <tr key={r.id ?? i}>{cols.map(([h, f], j) => <td key={j} data-label={h}>{f(r)}</td>)}</tr>)}</tbody></table></div>);
}

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  useEffect(() => { const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose(); window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [onClose]);
  return createPortal(<div className="adm a-modal-bg" onMouseDown={e => e.target === e.currentTarget && onClose()}><div className="a-modal"><div className="a-modal-h"><b>{title}</b><button className="ib" onClick={onClose}><Icon n="x" size={18} /></button></div>{children}</div></div>, document.body);
}

const Field = ({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) => <div className="fl"><span>{label}</span>{children}{hint && <em>{hint}</em>}</div>;

async function resize(file: File, maxW: number): Promise<string> {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, maxW / bmp.width), c = document.createElement('canvas');
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
  return file.type === 'image/png' ? c.toDataURL('image/png') : c.toDataURL('image/jpeg', 0.86);
}

function ImageField({ value, onChange, maxW = 1100 }: { value: string | null; onChange: (v: string | null) => void; maxW?: number }) {
  const ref = useRef<HTMLInputElement>(null), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const pick = async (f?: File) => {
    if (!f) return;
    setBusy(true); setErr('');
    try { const r = await ad<{ url: string }>('/upload', { data: await resize(f, maxW) }); onChange(r.url); }
    catch (e: any) { setErr(e.message || 'Yuklanmadi'); } finally { setBusy(false); if (ref.current) ref.current.value = ''; }
  };
  return (<div className="imgf">
    {value ? <div className="imgp" style={{ backgroundImage: `url("${value}")` }} /> : <div className="imgp empty"><Icon n="image" size={26} sw={1.4} /></div>}
    <div className="imgb">
      <input ref={ref} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={e => pick(e.target.files?.[0])} />
      <button type="button" className="b" disabled={busy} onClick={() => ref.current?.click()}><Icon n="upload" size={15} /> {busy ? 'Yuklanmoqda…' : value ? 'Almashtirish' : 'Rasm yuklash'}</button>
      {value && <button type="button" className="b g" onClick={() => onChange(null)}><Icon n="trash" size={15} /> Olib tashlash</button>}
      {err && <small className="err">{err}</small>}
    </div></div>);
}

/* ---------- Dashboard ---------- */
function Dashboard({ stats, go }: { stats: Row; go: (t: string) => void }) {
  const cards: [string, any, IconName, string?][] = [
    ['Foydalanuvchilar', stats.users, 'users'], ["Faol e'lonlar", stats.listings, 'tag'], ['Ochiq ijaralar', stats.activeRentals, 'clock'],
    ['Aylanma', som(stats.turnover), 'trend'], ['Xizmat haqi daromadi', som(stats.fees), 'wallet'], ['Foydalanuvchi balanslari', som(stats.balances), 'wallet'],
  ];
  const todo: [string, number, string, IconName][] = [["To'lov so'rovlari kutmoqda", stats.pendingTopups, 'topups', 'wallet'], ['Topshirilmagan ijaralar', stats.pendingDelivery, 'rentals', 'clock'], ["Qaytarilishi kutilmoqda", stats.endedRentals || 0, 'rentals', 'undo']];
  const steps: [string, string, string][] = [['settings', "1. Karta raqamini kiriting", "Sozlamalar: mijozlar pulni shu kartaga o'tkazadi"], ['listings', "2. E'lon qo'shing", "E'lonlar: username, raqam yoki giftni narxi bilan joylang"], ['banners', '3. Bannerlarni qo\'ying', "Tepadagi 4 ta aylanadigan rasm"], ['topups', "4. To'lovni tasdiqlang", "Karta tushgach, «To'ldirishlar»da Tasdiqlash bosing"]];
  return (<>
    <details className="guide"><summary><h3 style={{ display: 'inline' }}>Qanday ishlatiladi</h3></summary>{steps.map(([t, n, d]) => <button key={t} onClick={() => go(t)}><b>{n}</b><small>{d}</small></button>)}</details>
    <div className="todo">{todo.map(([t, n, tab, ic]) => <button key={tab} className={'td' + (n ? ' hot' : '')} onClick={() => go(tab)}><Icon n={ic} size={22} /><div><b>{n}</b><small>{t}</small></div><Icon n="up" size={16} className="rot" /></button>)}</div>
    <div className="cards">{cards.map(([k, v, ic]) => <div className="c" key={k}><span className="ci"><Icon n={ic} size={18} /></span><small>{k}</small><b>{v}</b></div>)}</div>
  </>);
}

/* ---------- Banners ---------- */
const LINKS: [string, string][] = [['', "Bosilmaydi"], ['all', 'Hammasi'], ['username', 'Username'], ['number', 'Raqamlar'], ['gift', 'Giftlar'], ['other', 'Boshqa']];
function BannerForm({ init, def, onClose, onSaved }: { init: Row | null; def?: BannerT; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState<Row>(init || { title: def?.title ?? '', subtitle: def?.subtitle ?? '', image_url: null, color: def?.color ?? 'blue', link_kind: def?.link_kind ?? '', active: 1 }), [err, setErr] = useState('');
  const set = (k: string, v: any) => setF(s => ({ ...s, [k]: v }));
  const save = async () => { try { await ad(init ? `/banners/${init.id}` : '/banners', { ...f, active: true }); onSaved(); } catch (e: any) { setErr(e.message); } };
  return (<Modal title={init ? 'Bannerni tahrirlash' : 'Yangi banner'} onClose={onClose}>
    <div className="bprev"><BannerCard b={f as BannerT} /></div>
    <Field label="Rasm" hint="Tavsiya: keng rasm (masalan 1200×500). Rasm qo'ysangiz sarlavha va matn ko'rsatilmaydi, yozuvni rasmning o'ziga joylang."><ImageField value={f.image_url} onChange={v => set('image_url', v)} maxW={1200} /></Field>
    <Field label="Sarlavha"><input value={f.title} maxLength={60} onChange={e => set('title', e.target.value)} placeholder="Masalan: Chegirma haftasi" /></Field>
    <Field label="Qisqa matn"><input value={f.subtitle} maxLength={100} onChange={e => set('subtitle', e.target.value)} placeholder="Ixtiyoriy" /></Field>
    {!f.image_url && <Field label="Rang"><div className="sw">{Object.entries(GRAD).map(([k, g]) => <button key={k} type="button" className={f.color === k ? 'on' : ''} style={{ background: g }} onClick={() => set('color', k)} />)}</div></Field>}
    <Field label="Bosilganda"><select value={f.link_kind} onChange={e => set('link_kind', e.target.value)}>{LINKS.map(([k, n]) => <option key={k} value={k}>{k ? `${n} bo'limini ochadi` : n}</option>)}</select></Field>
    {err && <p className="err">{err}</p>}
    <div className="a-modal-f"><button className="b g" onClick={onClose}>Bekor</button><button className="b" onClick={save}>Saqlash</button></div>
  </Modal>);
}

function Banners({ data, reload }: { data: Row[]; reload: () => void }) {
  const [edit, setEdit] = useState<{ b: Row | null; def?: BannerT } | undefined>(undefined);
  const del = async (b: Row) => { if (!confirm("Bu banner o'chirilib, o'rniga standart banner qaytadimi?")) return; await ad(`/banners/${b.id}/delete`, {}).catch(e => alert(e.message)); reload(); };
  const firstEmpty = data.length;
  return (<>
    <p className="muted" style={{ marginBottom: 14 }}>Ilovaning eng tepasida <b>4 ta banner</b> o'zi aylanib turadi. Har birini o'zgartirish uchun «O'zgartirish» tugmasini bosing: rasm yuklang va matn yozing.</p>
    <div className="blist">{[0, 1, 2, 3].map(i => {
      const b = data[i], def = DEFAULT_BANNERS[i];
      return (<div className="bi" key={i}>
        <div className="slotn">{i + 1}</div>
        <div className="bprev sm"><BannerCard b={(b || def) as BannerT} /></div>
        <div className="bact">
          {b ? <><Badge s="active" text="Sizniki" /><button className="b" onClick={() => setEdit({ b })}><Icon n="edit" size={15} /> O'zgartirish</button><button className="ib bad" onClick={() => del(b)} title="Standartga qaytarish"><Icon n="trash" size={16} /></button></>
            : <><Badge s="hidden" text="Standart" />{i === firstEmpty ? <button className="b" onClick={() => setEdit({ b: null, def })}><Icon n="edit" size={15} /> O'zgartirish</button> : <small className="muted">Avvalgisini to'ldiring</small>}</>}
        </div>
      </div>);
    })}</div>
    {edit && <BannerForm init={edit.b} def={edit.def} onClose={() => setEdit(undefined)} onSaved={() => { setEdit(undefined); reload(); }} />}
  </>);
}

/* ---------- Listings ---------- */
const KINDS: [string, string][] = [['username', 'Username'], ['number', '+888 raqam'], ['gift', 'NFT gift'], ['other', 'Boshqa']];
function ListingForm({ init, onClose, onSaved }: { init: Row | null; onClose: () => void; onSaved: () => void }) {
  const meta = init ? (() => { try { return JSON.parse(init.meta); } catch { return {}; } })() : {};
  const [f, setF] = useState<Row>(init ? { ...init, color: meta.color || '', nft_url: meta.nft_url || '', auto: !!meta.auto, test_minutes: meta.test_minutes || '', deposit: meta.deposit || '', model: meta.model || '', backdrop: meta.backdrop || '', symbol: meta.symbol || '' } : { kind: 'username', title: '', subtitle: '', price_per_day: '', min_days: 1, max_days: 30, image_url: null, color: '', nft_url: '', owner_id: '', auto: false, test_minutes: '', deposit: '', model: '', backdrop: '', symbol: '' });
  const [err, setErr] = useState(''), set = (k: string, v: any) => setF(s => ({ ...s, [k]: v }));
  const save = async () => {
    try {
      const body = { ...f, price_per_day: Number(f.price_per_day), min_days: Number(f.min_days), max_days: Number(f.max_days), image_url: f.image_url || '', subtitle: f.subtitle || KINDS.find(k => k[0] === f.kind)?.[1] };
      await ad(init ? `/listings/${init.id}` : '/listings', init ? body : { ...body, owner_id: Number(f.owner_id) || undefined, meta: JSON.stringify({ ...(f.color && { color: f.color }), ...(f.nft_url && { nft_url: f.nft_url }) }) });
      onSaved();
    } catch (e: any) { setErr(e.message); }
  };
  return (<Modal title={init ? "E'lonni tahrirlash" : "Yangi e'lon"} onClose={onClose}>
    {!init && <Field label="Turi"><div className="seg2">{KINDS.map(([k, n]) => <button key={k} type="button" className={f.kind === k ? 'on' : ''} onClick={() => set('kind', k)}>{n}</button>)}</div></Field>}
    <Field label="Nomi" hint={f.kind === 'username' ? '@ bilan, masalan @rais_toga' : f.kind === 'number' ? '+888 0123 4567' : undefined}><input value={f.title} maxLength={80} onChange={e => set('title', e.target.value)} /></Field>
    <div className="g3"><Field label="Narx / kun (so'm)"><input inputMode="numeric" value={f.price_per_day} onChange={e => set('price_per_day', e.target.value.replace(/\D/g, ''))} /></Field>
      <Field label="Min kun"><input inputMode="numeric" value={f.min_days} onChange={e => set('min_days', e.target.value.replace(/\D/g, ''))} /></Field>
      <Field label="Max kun"><input inputMode="numeric" value={f.max_days} onChange={e => set('max_days', e.target.value.replace(/\D/g, ''))} /></Field></div>
    <Field label="Rasm" hint="Ixtiyoriy. Rasm bo'lmasa nom yoki ikonka ko'rsatiladi."><ImageField value={f.image_url} onChange={v => set('image_url', v)} maxW={900} /></Field>
    <Field label="NFT havolasi" hint="Fragment yoki Getgems havolasi. Ijarachi 'NFT ni ko'rish' tugmasini ko'radi."><input value={f.nft_url} onChange={e => set('nft_url', e.target.value.trim())} placeholder="https://fragment.com/username/…" /></Field>
    <div className="g3"><Field label="Fon rangi (ixtiyoriy)"><div className="clr"><input type="color" value={f.color || '#2b2f8f'} onChange={e => set('color', e.target.value)} />{f.color && <button type="button" className="b g" onClick={() => set('color', '')}>Tozalash</button>}</div></Field>
      {!init && <Field label="Egasi (Telegram ID)" hint="Bo'sh = siz"><input inputMode="numeric" value={f.owner_id} onChange={e => set('owner_id', e.target.value.replace(/\D/g, ''))} /></Field>}</div>
    <label className="chk"><input type="checkbox" checked={!!f.auto} onChange={e => set('auto', e.target.checked)} /> Avtomatik ulash (TON hamyon): username mening TON hamyonimda turadi</label>
    <Field label="Test ijara (daqiqa)" hint="Masalan 10: ijara 10 daqiqa davom etadi, narx 'Kunlik narx' maydonidagi summa, xizmat haqi odatdagidek olinadi. Oddiy e'lon uchun bo'sh qoldiring."><input inputMode="numeric" value={f.test_minutes} onChange={e => set('test_minutes', e.target.value.replace(/\D/g, ''))} placeholder="10" /></Field>
    <Field label="Garov (so'm)" hint="Narsa qo'lda topshiriladigan (masalan gift) bo'lsa tavsiya etiladi: ijarachi bu summani ham to'laydi, narsa qaytsa unga qaytariladi, qaytmasa — egasiga beriladi. Bo'sh = garovsiz."><input inputMode="numeric" value={f.deposit} onChange={e => set('deposit', e.target.value.replace(/\D/g, ''))} placeholder="masalan 50000" /></Field>
    {f.kind === 'gift' && <div className="g3">
      <Field label="Model (ixtiyoriy)"><input value={f.model} maxLength={40} onChange={e => set('model', e.target.value)} placeholder="masalan Sprinkles" /></Field>
      <Field label="Fon (ixtiyoriy)"><input value={f.backdrop} maxLength={40} onChange={e => set('backdrop', e.target.value)} placeholder="masalan Blue" /></Field>
      <Field label="Belgi (ixtiyoriy)"><input value={f.symbol} maxLength={40} onChange={e => set('symbol', e.target.value)} placeholder="masalan Star" /></Field>
    </div>}
    {err && <p className="err">{err}</p>}
    <div className="a-modal-f"><button className="b g" onClick={onClose}>Bekor</button><button className="b" onClick={save}>{init ? 'Saqlash' : "Qo'shish"}</button></div>
  </Modal>);
}

function BulkForm({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({ kind: 'username', lines: '', min_days: '1', max_days: '30', owner_id: '' }), [res, setRes] = useState<Row | null>(null), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const set = (k: string, v: string) => setF(s => ({ ...s, [k]: v }));
  const n = f.lines.split('\n').filter(l => l.trim()).length;
  const go = async () => { setBusy(true); try { const r = await ad('/listings/bulk', { ...f, owner_id: Number(f.owner_id) || undefined }); setRes(r); setErr(''); if (!r.errors.length) setTimeout(onSaved, 900); } catch (e: any) { setErr(e.message); } finally { setBusy(false); } };
  return (<Modal title="Ko'p qo'shish" onClose={res?.added ? onSaved : onClose}>
    <Field label="Turi"><div className="seg2">{KINDS.map(([k, name]) => <button key={k} type="button" className={f.kind === k ? 'on' : ''} onClick={() => set('kind', k)}>{name}</button>)}</div></Field>
    <Field label="Ro'yxat" hint="Har qatorda bitta: nom va narx (kuniga so'm). Masalan: @alpha - 5000"><textarea rows={8} value={f.lines} onChange={e => set('lines', e.target.value)} placeholder={'@alpha - 5000\n@beta - 7000\n+888 0123 4567 - 2500'} /></Field>
    <div className="g3"><Field label="Min kun"><input inputMode="numeric" value={f.min_days} onChange={e => set('min_days', e.target.value.replace(/\D/g, ''))} /></Field>
      <Field label="Max kun"><input inputMode="numeric" value={f.max_days} onChange={e => set('max_days', e.target.value.replace(/\D/g, ''))} /></Field>
      <Field label="Egasi ID" hint="Bo'sh = siz"><input inputMode="numeric" value={f.owner_id} onChange={e => set('owner_id', e.target.value.replace(/\D/g, ''))} /></Field></div>
    {res && <div className={'resbox' + (res.errors.length ? ' w' : '')}><b>{res.added} ta qo'shildi</b>{res.errors.map((e: string, i: number) => <div key={i}>{e}</div>)}</div>}
    {err && <p className="err">{err}</p>}
    <div className="a-modal-f"><button className="b g" onClick={res?.added ? onSaved : onClose}>{res ? 'Yopish' : 'Bekor'}</button><button className="b" disabled={busy || !n} onClick={go}>{busy ? 'Kuting…' : `${n} ta qo'shish`}</button></div>
  </Modal>);
}

function Listings({ data, reload }: { data: Row[]; reload: () => void }) {
  const [src, setSrc] = useState(''), [edit, setEdit] = useState<Row | null | undefined>(undefined), [bulk, setBulk] = useState(false), [q, setQ] = useState(''), [kind, setKind] = useState('');
  const isMa = (l: Row) => /"marketapp"/.test(typeof l.meta === 'string' ? l.meta : JSON.stringify(l.meta || {}));
  const rows = data.filter(l => (!kind || l.kind === kind) && (!src || (src === 'ma') === isMa(l)) && (!q || (l.title + ' ' + (l.owner_name || '')).toLowerCase().includes(q.toLowerCase())));
  const call = (path: string, body: unknown = {}, c?: string) => async () => { if (c && !confirm(c)) return; await ad(path, body).catch(e => alert(e.message)); reload(); };
  return (<>
    <div className="bar"><div className="filters"><label className="sbox"><Icon n="search" size={16} /><input placeholder="Qidirish…" value={q} onChange={e => setQ(e.target.value)} /></label>
      <select value={kind} onChange={e => setKind(e.target.value)}><option value="">Hammasi</option>{KINDS.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select>
      <select value={src} onChange={e => setSrc(e.target.value)}><option value="">Barcha manba</option><option value="user">Foydalanuvchilar (meniki)</option><option value="ma">Marketapp</option></select></div>
      <div><button className="b g" onClick={() => setBulk(true)}><Icon n="list" size={15} /> Ko'p qo'shish</button><button className="b" onClick={() => setEdit(null)}><Icon n="plus" size={15} sw={2.4} /> Yangi e'lon</button></div></div>
    <Table rows={rows} empty="E'lonlar yo'q. «Yangi e'lon» yoki «Ko'p qo'shish» ni bosing." cols={[
      ['', r => r.image_url ? <img className="th" src={r.image_url} alt="" /> : <span className="th ph"><Icon n={r.kind === 'username' ? 'at' : r.kind === 'number' ? 'phone' : 'gift'} size={18} /></span>],
      ['Nomi', r => <b>{r.title}</b>], ['Narx / kun', r => som(r.price_per_day)], ['Muddat', r => `${r.min_days}–${r.max_days} kun`], ['Egasi', r => r.owner_name], ['Holat', r => <Badge s={r.status} />],
      ['', r => <div className="acts">
        <button className="ib" onClick={() => setEdit(r)} title="Tahrirlash" disabled={r.status === 'rented'}><Icon n="edit" size={16} /></button>
        <button className="ib" onClick={call(`/listings/${r.id}/hot`)} title="Qaynoq taklif" style={{ opacity: /"hot":1/.test(typeof r.meta === 'string' ? r.meta : JSON.stringify(r.meta || {})) ? 1 : 0.35 }}>🔥</button><button className="ib" title="Chegirma %" style={{ opacity: /"discount":/.test(typeof r.meta === 'string' ? r.meta : JSON.stringify(r.meta || {})) ? 1 : 0.35 }} onClick={async () => { const v = window.prompt('Chegirma foizi (0 = olib tashlash, 1–90):', '10'); if (v === null) return; try { await ad(`/listings/${r.id}/discount`, { pct: Number(v) }); reload(); } catch (e: any) { alert(e.message); } }}>🏷</button>
        {r.status !== 'rented' && <button className="ib" onClick={call(`/listings/${r.id}/hide`, { hidden: r.status !== 'hidden' })} title={r.status === 'hidden' ? "Ko'rsatish" : 'Yashirish'}><Icon n={r.status === 'hidden' ? 'eye' : 'eyeoff'} size={16} /></button>}
        {r.status !== 'rented' && <button className="ib bad" onClick={call(`/listings/${r.id}/delete`, {}, `${r.title} o'chirilsinmi?`)} title="O'chirish"><Icon n="trash" size={16} /></button>}</div>]]} />
    {edit !== undefined && <ListingForm init={edit} onClose={() => setEdit(undefined)} onSaved={() => { setEdit(undefined); reload(); }} />}
    {bulk && <BulkForm onClose={() => setBulk(false)} onSaved={() => { setBulk(false); reload(); }} />}
  </>);
}

/* ---------- Reset (statistics & payments) ---------- */
function ResetBox() {
  const [keep, setKeep] = useState(true), [keepA, setKeepA] = useState(true), [step, setStep] = useState(0), [code, setCode] = useState(''), [msg, setMsg] = useState(''), [busy, setBusy] = useState(false);
  const ask = async () => {
    if (!confirm("Barcha ijaralar, to'lovlar va statistika o'chadi, hisobot, kirim-chiqim va qarzlar 0 dan boshlanadi (balanslar: pastdagi tanlovga qarab). Foydalanuvchilar, e'lonlar, bannerlar, sozlamalar va TON hamyon qoladi. Davom etasizmi?")) return;
    setBusy(true); setMsg('');
    try { const r = await ad('/reset/request', {}); setStep(1); setMsg(r.code ? `Kod (DEV): ${r.code}` : "Tasdiqlash kodi Telegram'da botdan sizga yuborildi."); } catch (e: any) { setMsg(e.message); } finally { setBusy(false); }
  };
  const go = async () => {
    setBusy(true);
    try { await ad('/reset/confirm', { code, keepBalances: keep, keepActive: keepA }); setStep(0); setCode(''); setMsg("✓ Tozalandi. Sahifani yangilang."); } catch (e: any) { setMsg(e.message); } finally { setBusy(false); }
  };
  return (<div className="danger"><h3>Xavfli zona</h3><p className="muted">Statistika va to'lovlarni 0 dan boshlash. Foydalanuvchilar, e'lonlar va TON hamyon o'chmaydi.</p>
    <label style={{ display: 'flex', gap: 8, margin: '8px 0', alignItems: 'center' }}><input type="checkbox" checked={keep} onChange={e => setKeep(e.target.checked)} /> Foydalanuvchilar balansini saqlash (hisobot esa 0 dan)</label>
    <label style={{ display: 'flex', gap: 8, margin: '8px 0', alignItems: 'center' }}><input type="checkbox" checked={keepA} onChange={e => setKeepA(e.target.checked)} /> Hozir faol ijaralarni saqlash (tugaganlari o'chadi)</label>
    {step === 0 ? <button className="b sm r" disabled={busy} onClick={ask}>Hammasini 0 ga tushirish</button> : <div className="fl"><span>Telegram'dagi 6 xonali kod</span><input inputMode="numeric" maxLength={6} value={code} onChange={e => setCode(e.target.value.replace(/\D/g, ''))} />
      <div className="acts" style={{ marginTop: 8 }}><button className="b sm r" disabled={busy || code.length !== 6} onClick={go}>Tasdiqlash va o'chirish</button><button className="b sm g" onClick={() => { setStep(0); setCode(''); setMsg(''); }}>Bekor</button></div></div>}
    {msg && <p className={msg.startsWith('✓') ? 'ok-a' : 'muted'} style={{ marginTop: 8 }}>{msg}</p>}</div>);
}

/* ---------- Settings ---------- */
function PayKeyBox() {
  const [st, setSt] = useState<any>(null), [k, setK] = useState('');
  const load = () => ad('/avtotolov').then(setSt).catch(() => {});
  useEffect(() => { load(); }, []);
  const save = async (v: string) => { try { await ad('/avtotolov/key', { key: v }); setK(''); load(); alert(v ? 'Saqlandi' : 'Kalit o\'chirildi'); } catch (e: any) { alert(e.message); } };
  return (<div className="card-a" style={{ maxWidth: 460, marginBottom: 14 }}>
    <h4>🏦 Karta avto-to'lov kaliti</h4>
    <p className="muted">{st?.enabled ? `✅ Ulangan (…${st.tail})` : '❌ Ulanmagan'} · To'lov botidagi «Kassa KEY» ni shu yerga qo'ying.</p>
    <input value={k} onChange={e => setK(e.target.value)} placeholder="Kassa KEY" autoComplete="off" />
    <button className="b sm g" disabled={k.trim().length < 16} onClick={() => save(k.trim())}>Saqlash</button>
    {st?.fromPanel && <button className="b sm" onClick={() => confirm('Kalit o\'chirilsinmi?') && save('')}>O'chirish</button>}
    <p className="muted">Webhook manzili (to'lov botiga qo'yiladi): <b>{location.origin}/api/pay/avtotolov</b></p>
  </div>);
}
function SmsBox() {
  const [path, setPath] = useState('');
  useEffect(() => { ad('/sms-info').then((r: any) => setPath(r.path)).catch(() => {}); }, []);
  const url = path ? location.origin + path : '…';
  return (<div className="card-a" style={{ maxWidth: 460, marginBottom: 14 }}>
    <h4>💳 Avto-to'lov (bank SMS)</h4>
    <p className="muted">Telefoningizga Humo SMS kelganda shu manzilga yuboriladi, balans o'zi to'ldiriladi. Manzilni hech kimga bermang.</p>
    <input readOnly value={url} onFocus={e => e.currentTarget.select()} />
    <button className="b sm g" onClick={() => { navigator.clipboard?.writeText(url); alert('Nusxalandi'); }}>Nusxa olish</button>
    <p className="muted">iPhone: Shortcuts → Automation → Message (yuboruvchi: HUMO / karta xabarlari) → «Run Immediately» → «Get Contents of URL»: POST, JSON, kalit <b>text</b> = «Shortcut Input» (xabar matni).</p>
  </div>);
}
/** Sozlamalar guruhlari: [kalit, nomi, izoh, 1 = yoqish/o'chirish tugmasi] */
type SF = [string, string, string, number?];
const SGROUPS: { id: string; ic: IconName; name: string; sub: string; f: SF[] }[] = [
  { id: "pay", ic: "wallet", name: "Karta va to'lov", sub: "Karta raqami, avto-to'lov kaliti, kassir, TON", f: [
    ["tonPay", "TON bilan to'ldirish", "Mijoz bot hamyoniga TON yuboradi, balansga so'mda tushadi", 1],
    ["tonPayPct", "TON kursi bozordan necha foiz past", "Standart 2. Narx tushib qolishidan himoya"],
  ] },
  { id: "rent", ic: "clock", name: "Ijara narxi", sub: "Ustama foiz, xizmat haqi, TON kursi, ruslarga narx", f: [
    ["tonBuyAdd", "TON'ni kursdan necha so'm qimmat olaman", "Faqat farqini yozing, masalan 1500. Ijara, Stars, Premium, TON sotish narxi va foyda «kurs + shu farq» dan hisoblanadi, kurs bilan birga har daqiqada yangilanadi"],
    ["serviceFee", "Xizmat haqi (so'm)", "Har bir ijaradan ijarachidan olinadi"],
    ["marketappMarkup", "Umumiy ustama foiz (%)", "NFT gift, username, raqam — Marketapp narxi ustiga. Quyidagi alohida foiz bo'sh bo'lsa shu ishlaydi. Masalan 25"],
    ["marketappMarkupGifts", "Faqat NFT gift uchun (%)", "Bo'sh = umumiy foiz"],
    ["marketappMarkupUsernames", "Faqat username uchun (%)", "Bo'sh = umumiy foiz"],
    ["marketappMarkupNumbers", "Faqat raqam (+888) uchun (%)", "Bo'sh = umumiy foiz"],
    ["rubSom", "1 rubl kartangizga necha so'm bo'lib tushadi", "Masalan Sber 100 ₽ ni 11 000 so'm qilsa: 110. Ruslarga hamma narx shu kursda rublda ko'rinadi. 0 = bank kursidan 25% past"],
    ["ruPctGift", "Ruslarga gift va username ijarasi qimmatroq (%)", "Faqat ilovasi rus tilida turganlarga. 100 = 2 barobar, 200 = 3 barobar, 300 = 4 barobar (eng ko'pi). 0 = o'chiq"],
    ["ruPct", "Ruslarga qolgan hammasi qimmatroq (%)", "Raqam ijarasi, Stars, Premium, oddiy sovg'a, donat, raqamlar. VPN, Pro obuna, xizmat haqi va odamlarning e'lonlariga tegmaydi. Standart 10"],
    ["marketappGasMton", "Gaz xarajati (1/1000 TON)", "Har Marketapp ijarasiga yuboriladigan gaz. 100 = 0.1 TON, shundan 0.04 TON hamyoningizga qaytadi va sizga foyda bo'lib qoladi. Narxga avtomatik (kurs bilan) va ustama foiz bilan qo'shiladi. 0 = qo'shilmaydi"],
    ["marketappFee", "Marketapp xizmat haqi (so'm, har ijaraga bir marta)", "Odatda 0 qoldiring: xizmat haqi yuqorida alohida olinadi. Bu yerga yozilsa, ustiga foiz ham qo'shiladi"],
  ] },
  { id: "stars", ic: "star", name: "Stars, Premium, sovg'alar", sub: "Ustama foizlar, 50 Stars aksiyasi", f: [
    ["fragMarkupStars", "Faqat Stars uchun (%)", "Bo'sh = umumiy foiz"],
    ["fragProStars", "Pro uchun Stars (%)", "Stars'ni Pro shu ustama bilan oladi. Bo'sh = umumiy Pro foizi"],
    ["fragMarkupPremium", "Faqat Premium uchun (%)", "Bo'sh = umumiy foiz"],
    ["fragMarkup", "Stars/Premium umumiy ustama (%)", "Marketapp narxiga (TON kursi bilan) qo'shiladi. Quyidagi alohida foiz bo'sh bo'lsa shu ishlaydi. Masalan 15"],
    ["giftMarkup", "Oddiy Telegram sovg'alari ustamasi (%)", "Telegram sovg'alari (Stars bilan olinadiganlar) ustiga. Masalan 25"],
    ["stars50Pro", "Pro uchun 50 Stars narxi (so'm)", "Aksiya narxi. 0 = o'chiq. Tannarx bundan 1 500 so'mdan ortiq qimmat bo'lsa, o'zi oddiy Pro narxga o'tadi"],
    ["stars50Week", "Bitta Pro shu narxda haftasiga necha marta", "Standart 1. Keyingilari oddiy Pro narxda"],
    ["giftHelp", "Pro'ga oddiy giftga qo'shimcha (%)", "50 Stars aksiyasidagi farqni qoplash uchun. Pro bo'lmaganlar narxidan oshmaydi. Standart 5"],
    ["starSom", "1 Stars tannarxi (so'm)", "Oddiy Telegram sovg'alari narxi shundan hisoblanadi. Masalan 200"],
    ["hideSp", "Stars/Premium kartalarini yashirish", "Ilovada Stars va Premium tugmalari ko'rinmaydi", 1],
  ] },
  { id: "pro", ic: "gem", name: "Pro obuna", sub: "Narxi, aksiya, Pro foizi, sovg'alari", f: [
    ["subPrice", "Obuna narxi (so'm / 25 kun)", "Obunali foydalanuvchi hamma narsani 31 kungacha oladi. Standart 15000. 0 = obuna o'chiq"],
    ["subMarkupRent", "Pro uchun IJARA ustamasi (%)", "NFT gift, username va raqam ijarasi. Oddiy ustamadan yuqori bo'lmaydi. Standart 20"],
    ["subMarkupPct", "Pro uchun Stars/Premium/gift/donat ustamasi (%)", "Ijaraga ta'sir qilmaydi. Oddiy ustamadan yuqori bo'lmaydi. Standart 5"],
    ["subGiftUsernameId", "Obuna sovg'asi: username e'lon ID si", "Obunachilarga oyiga bir marta 5 kunga bepul. O'z (Marketapp emas) e'loningiz ID sini yozing. 0 = o'chiq"],
    ["subGiftGiftId", "Obuna sovg'asi: gift e'lon ID si", "Xuddi shunday, gift uchun. E'lonlar bo'limidagi # raqam. 0 = o'chiq"],
    ["hidePro", "PRO belgisi va «Obuna» qatorini yashirish", "Ko'k PRO belgisi va Profildagi Obuna qatori ko'rinmaydi", 1],
  ] },
  { id: "adsell", ic: "trend", name: "Reklama sotish narxi", sub: "Mijoz sizdan reklama oladi", f: [
    ["gameOn", "Penalti 3D o'yini", "Xizmatlarda bepul o'yin chiqadi. Pul tikilmaydi, faqat kubok", 1],
    ["adOn", "Reklama bo'limi", "Xizmatlarda «Reklama» chiqadi. Har reklamaga avval siz ruxsat berasiz", 1],
    ["adBotSom", "Botda xabar: 1 odam uchun (so'm)", "Faqat oxirgi 30 kunda ilovani ochganlar sanaladi, yetmagani uchun pul qaytadi. Standart 50. 0 = sotilmaydi"],
    ["adBannerSom", "Ilovada banner: 1 kun (so'm)", "Bir vaqtda ko'pi bilan 2 ta banner. Standart 15000. 0 = sotilmaydi"],
  ] },
  { id: "bundle", ic: "grid", name: "To'plam chegirmasi", sub: "Bir nechta narsa birga olinsa", f: [
    ["bundleOn", "To'plam yig'ish", "Mijoz 2 va undan ko'p narsani bitta to'lovda oladi. Chegirma faqat sizning FOYDANGIZDAN beriladi, tannarxga tegmaydi", 1],
    ["bundle2", "2 ta narsa: foydangizning necha foizi", "Masalan foyda 2 000 so'm, 20 yozilsa mijozga 400 so'm chegirma. Standart 20"],
    ["bundle3", "3 ta narsa: foydangizning necha foizi", "Standart 30"],
    ["bundle4", "4 va undan ko'p: foydangizning necha foizi", "Standart 40, eng ko'pi 60"],
  ] },
  { id: "p2p", ic: "users", name: "Odamlar e'loni", sub: "Bot ulushi, kim e'lon qo'ya oladi", f: [
    ["p2pPct", "Odamlar e'lonidan bot ulushi (%)", "Foydalanuvchi o'z narsasini ijaraga bersa, ijara pulidan bot oladi. 20 = egasiga 80, botga 20"],
    ["p2pPctPro", "Pro egadan bot ulushi (%)", "Egasi Pro obunachi bo'lsa shu past ulush. Standart 10"],
    ["commissionPct", "O'z narsalaringiz ulushi (%)", "Faqat hisobotdagi daromad hisobi uchun: admin qo'ygan e'lonlar"],
    ["vatPct", "QQS (%)", "Ijara narxidan avval ayiriladi, qolgan sof foyda taqsimlanadi. 0 = QQS yo'q"],
  ] },
  { id: "ref", ic: "gift", name: "Referal va kunlik coin", sub: "Do'st bonusi, seriya mukofoti", f: [
    ["referralPct", "Referal bonusi (%)", "Do'stning BIRINCHI ijarasi summasidan, ijara boshlanganda. Har yangi do'st alohida bonus beradi. Standart 5"],
    ["referralMax", "Referal bonusi chegarasi (so'm)", "Bitta do'st uchun eng ko'pi bilan. Standart 5000"],
    ["coinSom", "1 coin = necha so'm", "Coin bilan olinadigan narsa narxi shundan hisoblanadi (faqat sizning o'z e'lonlaringiz, 1 kunlik). Pulga almashtirilmaydi. Standart 100"],
    ["streakGiftCoins", "Mukofot gifti necha coin", "Seriya gifti (yuqoridagi havola) shu coin evaziga 1 kunga olinadi. Standart 15"],
  ] },
  { id: "prize", ic: "trophy", name: "Haftalik va oylik sovrin", sub: "Jamg'arma, g'oliblar, minimal ball", f: [
    ["prizePool", "HAFTALIK mukofot jamg'armasi (so'm)", "Har hafta (dushanba 00:00) g'oliblar o'rtasida bo'linadi, balansga tushadi. 0 = mukofotsiz"],
    ["prizeWinners", "Haftalik g'oliblar soni (1–10)", "1-o'rin eng ko'p oladi. Masalan 5 ta: ulush 5:4:3:2:1 nisbatida (100 000 → 33 333 / 26 666 / 20 000 / 13 333 / 6 666)"],
    ["prizeMin", "Haftalik minimal ball", "Mukofot olish uchun hafta davomida kamida shuncha so'm sarflash kerak (1 so'm = 1 ball)"],
    ["prizePoolMonth", "OYLIK mukofot jamg'armasi (so'm)", "Har oy 1-sanasi 00:00 da yangilanadi, g'oliblarga balansga tushadi. 0 = oylik mukofotsiz"],
    ["prizeWinnersMonth", "Oylik g'oliblar soni (1–10)", "Yuqori o'rin ko'proq oladi"],
    ["prizeMinMonth", "Oylik minimal ball", "Mukofot olish uchun oy davomida kamida shuncha so'm sarflash kerak"],
  ] },
  { id: "ny", ic: "sparkles", name: "Yangi yil konkursi", sub: "23–31 dekabr", f: [
    ["nyOn", "Konkurs", "Yoqilsa bosh sahifa va Top'da chiqadi. 1-yanvar 00:00 da mukofotlar o'zi beriladi", 1],
    ["nyP1", "1-o'rin (so'm)", "G'olibning balansiga tushadi"],
    ["nyP2", "2-o'rin (so'm)", "Balansga"],
    ["nyP3", "3-o'rin (so'm)", "Balansga"],
    ["nyGifts", "Gift oladiganlar soni", "4-o'rindan boshlab. 7 = 4–10 o'rinlar, 10 = 4–13 o'rinlar"],
    ["nyMin1", "1-o'rin uchun kamida savdo (so'm)", "O'zi shuncha xarid qilmagan odam 1-o'rin pulini olmaydi"],
    ["nyMin2", "2-o'rin uchun kamida savdo (so'm)", "Do'stlar bali bunga qo'shilmaydi"],
    ["nyMin3", "3-o'rin uchun kamida savdo (so'm)", "Do'stlar bali bunga qo'shilmaydi"],
    ["nyMinGift", "Gift uchun minimal ball", "Kam to'plaganlarga gift berilmaydi"],
    ["nyGiftMax", "Sovg'a gift: eng ko'p kunlik narx (so'm)", "G'olib bozordagi eng arzon 20 ta giftdan birini 30 kunga tekin tanlaydi, narxi bundan oshmaydi. Pulini siz to'laysiz"],
    ["nyStarsPct", "Stars va Premium xarididan ball (%)", "100 = 10 000 so'mlik xarid 10 000 ball, 30 = 3 000 ball"],
    ["nyJoin", "Odam qo'shsa ball", "Yangi odam kanalga obuna bo'lib ilovani ochsa, hali xarid qilmasa ham"],
    ["nyJoinMax", "Xaridsiz do'stlar: ko'pi bilan nechta", "Soxta akkaunt bilan ball yig'ishdan himoya"],
    ["nyFriend", "Xarid qilgan do'st uchun ball", "Konkurs paytida kelgan va o'zi xarid qilgan har bir do'st uchun"],
    ["nyFriendMin", "Do'st o'zi kamida necha ball yig'sin", "Shuncha yig'maguncha chaqirgan odamga ball tushmaydi. Soxta akkauntdan himoya"],
  ] },
  { id: "later", ic: "clock", name: "Keyin to'laysiz (qarz)", sub: "Limit, muddat, foiz", f: [
    ["laterOn", "«Keyin to'laysiz»", "Faqat o'zingizning (Marketapp emas) narsalaringiz uchun. Qarz = manfiy balans, to'ldirilganda avtomatik yopiladi", 1],
    ["laterPct", "Kechiktirish xizmati (%)", "Qarzga olingan summaga qo'shiladi (bir marta). Standart 10"],
    ["laterMinRentals", "Limit ochilishi uchun ijaralar soni", "Shuncha ijarani muvaffaqiyatli tugatgan odamga qarz limiti ochiladi. Standart 2"],
    ["laterStep", "Har keyingi ijara uchun limit o'sishi (so'm)", "Standart 5000"],
    ["laterMax", "Eng katta qarz limiti (so'm)", "Standart 30000"],
    ["laterGraceDays", "Qarz muddati (kun)", "Shundan ko'p to'lanmasa yangi qarz yopiladi. Standart 14"],
  ] },
  { id: "chat", ic: "chat", name: "Chat, kanal, xabarlar", sub: "Admin nomi va rasmi, majburiy kanal, bildirishnoma", f: [
    ["marketappNotifyAdmin", "Yangi narsa haqida Telegramda adminga xabar", "Standart: 0. Admin panelda ovozli bildirishnoma baribir ishlaydi", 1],
    ["marketappNotifyUsers", "Yangi narsa haqida foydalanuvchilarga xabar", "Adminlarga xabar doim boradi. Foydalanuvchilarga — 6 soatda ko'pi bilan bir marta", 1],
  ] },
];
const SLINKS: [string, IconName, string, string][] = [
  ['services', 'gift', 'Kanal konkursi (Premium)', 'konkurs premium golib tasodifiy random kanal'],
  ['services', 'gift', 'Raqamlar (SMSPool) foizi va kaliti', 'raqam nomer smspool foiz kunlik limit'], ['services', 'lock', 'VPN narxi va manzili', 'vpn tarif kalit'], ['donat', 'gift', "Donat narxlari, dollar va rubl kursi", 'donat uc kurs usd dollar rubl birinchi chegirma gamesdrop'], ['chat', 'chat', 'AI yordamchi, support akkaunt, ovoz', 'ai kalit voicelab guruh reklama telefon'], ['later', 'wallet', 'Garov evaziga qarz foizlari', 'garov loan qarz foiz'], ['marketapp', 'market', 'Marketapp API kaliti', 'token kalit api'], ['banners', 'banner', 'Bannerlar', 'rasm banner'], ['promos', 'gift', 'Promokodlar', 'promokod bonus'], ['margin', 'trend', 'Foyda tekshiruvi', 'minus foyda zarar tannarx'], ['ton', 'lock', 'TON hamyon', 'hamyon ton'],
];
const setFind = (x: string) => x.toLowerCase().replace(/[ʻ’‘`']/g, '');
/** Bitta sozlama. Komponent tashqarida: ichkarida bo'lsa har harfda klaviatura yopilib qolardi */
function SField({ f, v, set }: { f: SF; v: Row; set: (k: string, x: string) => void }) {
  const [k, label, hint, sw] = f;
  if (sw) return <div className="fl sw1"><label><span>{label}</span><input type="checkbox" role="switch" checked={Number(v[k]) === 1} onChange={e => set(k, e.target.checked ? '1' : '0')} /></label>{hint && <em>{hint}</em>}</div>;
  return <Field label={label} hint={k === 'tonBuyAdd' && v.tonNow ? `${hint}. Bozorda hozir ${som(v.tonNow)}, botda hisob ${som(v.tonUsed)}` : hint}><input inputMode="numeric" value={Number(v[k]) < 0 ? '' : v[k] ?? ''} onChange={e => set(k, e.target.value.replace(/\D/g, ''))} /></Field>;
}
function Settings({ s, onSave, go, focus }: { s: Row; onSave: (v: Row) => Promise<void> | void; go: (t: string) => void; focus?: string }) {
  const [v, setV] = useState<Row>(s), [open, setOpen] = useState(() => SGROUPS.find(g => g.f.some(x => x[0] === focus))?.id ?? ''), [q, setQ] = useState(() => SGROUPS.flatMap(g => g.f).find(x => x[0] === focus)?.[1] ?? ''), [busy, setBusy] = useState(false);
  useEffect(() => setV(s), [s]);
  const set = (k: string, x: string) => setV(o => ({ ...o, [k]: x }));
  const ids = [...new Set([...Object.keys(s), ...Object.keys(v)])].filter(k => String(v[k] ?? '') !== String(s[k] ?? '')), words = setFind(q).split(/\s+/).filter(Boolean);
  const hit = (...t: string[]) => { const x = setFind(t.join(' ')); return words.every(w => x.includes(w)); };
  const extra: Record<string, [string, React.ReactNode][]> = {
    pay: [
      ["Karta raqami", <Field label="Karta raqami" hint="Mijozlar shu kartaga pul o'tkazadi"><input inputMode="numeric" value={v.card_number ?? ''} onChange={e => setV({ ...v, card_number: e.target.value })} placeholder="8600 0000 0000 0000" /></Field>],
      ["Karta egasi", <Field label="Karta egasi" hint="Ism familiya (ixtiyoriy)"><input value={v.card_holder ?? ''} onChange={e => setV({ ...v, card_holder: e.target.value })} /></Field>],
      ["Kassir", <Field label="Kassir (to'lovlarni tasdiqlovchi akkaunt)" hint="Telegram ID. Bir nechta bo'lsa vergul bilan. U botga kirib, to'lovlarni tasdiqlaydi (admin bo'lishi shart emas)"><input value={v.cashier_ids ?? ''} onChange={e => setV({ ...v, cashier_ids: e.target.value })} placeholder="123456789" /></Field>],
    ],
    pro: [
      ["🎄 Aksiya narxi", <Field label="🎄 Aksiya narxi (so'm)" hint="Vaqtinchalik chegirma — tugash sanasigacha hamma shu narxda oladi, shu kundan keyin avtomatik oddiy narxga qaytadi. 0 = aksiya o'chiq">
      <input inputMode="numeric" value={Number(v.subPromoPrice) <= 0 ? '' : v.subPromoPrice} onChange={e => setV({ ...v, subPromoPrice: e.target.value.replace(/\D/g, '') })} placeholder="masalan 5999" />
    </Field>],
      ["🎄 Aksiya qachongacha", <Field label="🎄 Aksiya qachongacha" hint="Shu sananing oxirigacha (Toshkent vaqti) aksiya narxi ishlaydi">
      <input type="date" value={Number(v.subPromoUntil) > 0 ? new Date((Number(v.subPromoUntil) - 5 * 3600) * 1000).toISOString().slice(0, 10) : ''}
        onChange={e => setV({ ...v, subPromoUntil: e.target.value ? String(Math.floor(new Date(e.target.value + 'T23:59:59+05:00').getTime() / 1000)) : '0' })} />
    </Field>],
    ],
    ref: [
      ["15 kunlik", <Field label="15 kunlik seriya mukofoti: gift havolasi" hint="Admin e'lonlaringiz ichida shu nomli gift bo'lishi kerak (masalan ChillFlame #31641). Foydalanuvchi uni 1 kunga bepul oladi"><input value={v.streak_gift_link ?? ''} onChange={e => setV({ ...v, streak_gift_link: e.target.value })} placeholder="https://t.me/nft/ChillFlame-31641" /></Field>],
      ["31-kunlik", <Field label="31-kunlik mukofot: raqam sarlavhasi (ixtiyoriy)" hint="Bo'sh qoldirsangiz — admin e'lonlaridagi birinchi faol raqam beriladi"><input value={v.streak_number_title ?? ''} onChange={e => setV({ ...v, streak_number_title: e.target.value })} placeholder="+888..." /></Field>],
    ],
    chat: [
      ["Admin nomi", <Field label="Admin nomi" hint="Chatda foydalanuvchiga ko'rinadi"><input value={v.admin_name ?? ''} maxLength={40} onChange={e => setV({ ...v, admin_name: e.target.value })} placeholder="Admin" /></Field>],
      ["Admin rasmi", <Field label="Admin rasmi" hint="Chat tepasida katta dumaloq rasm bo'lib chiqadi"><ImageField value={v.admin_avatar || null} onChange={x => setV({ ...v, admin_avatar: x || '' })} maxW={400} /></Field>],
      ["Majburiy kanallar", <Field label="Majburiy kanallar" hint="Vergul bilan: @kanal1, @kanal2. Bot kanalda admin bo'lishi kerak. Bo'sh qoldirsangiz obuna so'ralmaydi."><input value={v.required_channels ?? ''} onChange={e => setV({ ...v, required_channels: e.target.value })} placeholder="@mening_kanalim" /></Field>],
    ],
  };
  const user = <label className="chk" style={{ margin: '10px 0' }}><input type="checkbox" checked={v.p2p_on === '1'} onChange={e => setV({ ...v, p2p_on: e.target.checked ? '1' : '0' })} /> Foydalanuvchilar o'z narsasini ijaraga qo'ya olsin (NFT ni bot hamyoniga yuboradi)</label>;
  extra.p2p = [["Foydalanuvchilar o'z narsasini ijaraga qo'ya olsin", user]];
  const boxes: Record<string, React.ReactNode> = { pay: <><PayKeyBox /><SmsBox /></>, stars: <BotStarsBox /> };
  const found = words.length ? SGROUPS.map(g => ({ g, f: g.f.filter(x => hit(x[1], x[2], g.name)), e: (extra[g.id] ?? []).filter(x => hit(x[0], g.name)) })).filter(x => x.f.length + x.e.length > 0) : [];
  const links = words.length ? SLINKS.filter(l => hit(l[2], l[3])) : [];
  const save = async () => { setBusy(true); try { await onSave(Object.fromEntries(ids.map(k => [k, v[k]]))); } finally { setBusy(false); } };
  return (<div className="sets">
    <label className="sfind"><Icon n="search" size={18} /><input value={q} placeholder="Nimani o'zgartirasiz? Masalan: stars, foiz, karta" onChange={e => setQ(e.target.value)} />{q && <button aria-label="Tozalash" onClick={() => setQ('')}><Icon n="x" size={16} /></button>}</label>
    {words.length > 0 && <>
      {found.map(x => <div className="card-a" key={x.g.id}><h3>{x.g.name}</h3>{x.e.map(([n, el]) => <Fragment key={n}>{el}</Fragment>)}{x.f.map(f => <SField key={f[0]} f={f} v={v} set={set} />)}</div>)}
      {links.length > 0 && <div className="card-a"><h3>Boshqa bo'limda</h3>{links.map(l => <button key={l[2]} className="srow" onClick={() => go(l[0])}><Icon n={l[1]} size={20} /><p><b>{l[2]}</b></p><Icon n="chev" size={16} /></button>)}</div>}
      {!found.length && !links.length && <p className="muted">Topilmadi. Qisqaroq yozib ko'ring: foiz, karta, pro, sovrin</p>}
    </>}
    {!words.length && <>
      {SGROUPS.map(g => <div className={'sgrp' + (open === g.id ? ' on' : '')} key={g.id}>
        <button className="srow" aria-expanded={open === g.id} onClick={() => setOpen(open === g.id ? '' : g.id)}><Icon n={g.ic} size={22} /><p><b>{g.name}</b><small>{g.sub}</small></p><Icon n="chev" size={16} /></button>
        {open === g.id && <div className="sbody">{extra[g.id]?.map(([n, el]) => <Fragment key={n}>{el}</Fragment>)}{g.f.map(f => <SField key={f[0]} f={f} v={v} set={set} />)}{boxes[g.id]}</div>}
      </div>)}
      <div className={'sgrp' + (open === 'more' ? ' on' : '')}><button className="srow" aria-expanded={open === 'more'} onClick={() => setOpen(open === 'more' ? '' : 'more')}><Icon n="lock" size={22} /><p><b>Zaxira va tozalash</b><small>Maxfiy kanal, kunlik nusxa, 0 dan boshlash</small></p><Icon n="chev" size={16} /></button>{open === 'more' && <div className="sbody"><JournalBox /><ResetBox /></div>}</div>
      <h3 className="slh">Boshqa bo'limdagi sozlamalar</h3>
      <div className="sgrp">{SLINKS.map(l => <button key={l[2]} className="srow" onClick={() => go(l[0])}><Icon n={l[1]} size={20} /><p><b>{l[2]}</b></p><Icon n="chev" size={16} /></button>)}</div>
    </>}
    {ids.length > 0 && <div className="ssave"><button className="b g" disabled={busy} onClick={() => setV(s)}>Bekor</button><button className="b" disabled={busy} onClick={save}>{busy ? 'Saqlanmoqda…' : `Saqlash (${ids.length} ta o'zgarish)`}</button></div>}
  </div>);
}

/* ---------- Foyda tekshiruvi ---------- */
function MarginTab({ fix }: { fix: (k: string) => void }) {
  const [d, setD] = useState<any>(null), [err, setErr] = useState('');
  const load = () => { setErr(''); setD(null); ad('/margin').then(setD).catch(e => setErr(e.message)); };
  useEffect(load, []);
  if (err) return <div className="card-a"><p>{err}</p><button className="b" onClick={load}>Qayta tekshirish</button></div>;
  if (!d) return <p className="muted">Tekshirilmoqda…</p>;
  const pct = (p: number, c: number) => { const x = Math.round((p - c) / c * 100); return <i className={p < c ? 'neg' : ''}>{x > 0 ? '+' : ''}{x}%</i>; };
  return (<div className="sets">
    <div className="card-a mg-top"><small>Oxirgi 30 kunda sizga qolgani (VPN'siz)</small><b className={d.days30.profit < 0 ? 'neg' : ''}>{som(d.days30.profit)}</b>
      <p className="muted">Pro obunadan {som(d.days30.subs)} · tekin berilgan (referal, sovrin, promokod) −{som(d.days30.given)}{d.days30.unknown ? ` · ${d.days30.unknown} ta savdoning tannarxi yozilmagan, hisobga kirmadi` : ''}</p></div>
    {d.tips.map((x: any, i: number) => <div className={'mg-tip ' + x.st} key={i}><p>{x.text}</p>{x.key && <button className="b sm g" onClick={() => fix(x.key)}>O'zgartirish</button>}</div>)}
    <div className="card-a"><h3>Hozirgi narxlar</h3>{d.ton.market > 0 && <p className="muted">1 TON: bozorda {som(d.ton.market)}, narxlarda {som(d.ton.used)}</p>}
      {d.rows.map((r: any) => <div className={'mg-row ' + r.st} key={r.name}><b>{r.name}</b><small>Tannarx {som(r.cost)}</small><span>Oddiy {som(r.price)} {pct(r.price, r.cost)}</span><span>Pro {som(r.pro)} {pct(r.pro, r.cost)}</span></div>)}</div>
    <div className="card-a"><h3>30 kunda qaysi xizmatdan qancha qoldi</h3>{d.days30.cats.length ? d.days30.cats.map((c: any) => <div className={'mg-row ' + (c.profit < 0 ? 'bad' : 'ok')} key={c.name}><b>{c.name}</b><small>{c.n} ta savdo{c.unknown ? `, ${c.unknown} tasida tannarx yo'q` : ''}</small><span>Tushum {som(c.income)}</span><span>Qoldi <i className={c.profit < 0 ? 'neg' : ''}>{som(c.profit)}</i></span></div>) : <p className="muted">Savdo yo'q</p>}</div>
    {d.minus.length > 0 && <div className="card-a"><h3>Minus bo'lgan savdolar</h3>{d.minus.map((m: any) => <div className="mg-row bad" key={m.what}><b>{m.what}</b><small>{dt(m.at)}</small><span>Olindi {som(m.income)}</span><span>Ketdi {som(m.cost)}</span></div>)}</div>}
    <button className="b g" onClick={load}>Qayta tekshirish</button>
  </div>);
}

function DebugBox() {
  const [cid, setCid] = useState(''), [out, setOut] = useState(''), [busy, setBusy] = useState(false);
  const run = async () => { setBusy(true); try { setOut(JSON.stringify(await ad(`/marketapp/debug?customer_id=${encodeURIComponent(cid)}`), null, 1).slice(0, 4000)); } catch (e: any) { setOut(e.message); } finally { setBusy(false); } };
  return (<details style={{ marginBottom: 12 }}><summary className="muted">Diagnostika (Marketapp xom javoblari)</summary>
    <div style={{ display: 'flex', gap: 8, margin: '8px 0' }}><input style={{ flex: 1 }} placeholder="Mijoz Telegram ID (ixtiyoriy)" value={cid} onChange={e => setCid(e.target.value)} /><button className="btn sm" disabled={busy} onClick={run}>Ko'rish</button></div>
    {out && <pre style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-all', fontSize: 12 }}>{out}</pre>}</details>);
}
function BotStarsBox() {
  const [st, setSt] = useState<any>(null), [n, setN] = useState('100'), [m, setM] = useState('');
  useEffect(() => { ad('/botstars').then(setSt).catch(() => {}); }, []);
  const send = async () => { try { await ad('/botstars/invoice', { stars: Number(n) }); setM("Invoys botdan sizga yuborildi: Telegramda botni oching va to'lang."); } catch (e: any) { setM(e.message); } };
  return (<div className="note" style={{ margin: '10px 0' }}>
    <b>Botning Stars balansi: {st?.balance ?? '—'} ⭐</b>
    <div className="muted">Oddiy Telegram sovg'alari shu balansdan yuboriladi. Balans tugasa mijozlarga pul qaytariladi.</div>
    <div style={{ display: 'flex', gap: 8, marginTop: 8 }}><input style={{ flex: 1 }} inputMode="numeric" value={n} onChange={e => setN(e.target.value.replace(/\D/g, ''))} /><button className="btn sm" disabled={!(Number(n) >= 1)} onClick={send}>Botga to'ldirish</button></div>
    {m && <small>{m}</small>}
  </div>);
}
function TokenBox({ st, reload }: { st: any; reload: () => void }) {
  const [v, setV] = useState(''), [open, setOpen] = useState(false), [m, setM] = useState('');
  const save = async (t: string) => { try { await ad('/marketapp/token', { token: t }); setV(''); setOpen(false); setM(''); reload(); } catch (e: any) { setM(e.message); } };
  if (st?.enabled && !open) return <p className="muted" style={{ marginBottom: 10 }}>API token ulangan (…{st.tokenTail}) <button className="btn sm alt" onClick={() => setOpen(true)}>Almashtirish</button></p>;
  return (<div className="note" style={{ marginBottom: 12 }}>
    <b>Marketapp API token</b> — marketapp.org/api-token dan oling (Free tarif) va shu yerga qo'ying. Token faqat serverda saqlanadi.
    <div style={{ display: 'flex', gap: 8, marginTop: 8 }}><input style={{ flex: 1 }} type="password" autoComplete="off" placeholder="Token…" value={v} onChange={e => setV(e.target.value)} /><button className="btn sm" disabled={v.length < 16} onClick={() => save(v)}>Saqlash</button>{st?.tokenFromPanel && <button className="btn sm alt" onClick={() => save('')}>O'chirish</button>}</div>
    {m && <small style={{ color: 'var(--red)' }}>{m}</small>}
  </div>);
}
function MarketappTab() {
  const [kind, setKind] = useState('gifts'), [d, setD] = useState<any>(null), [err, setErr] = useState('');
  const [st, setSt] = useState<any>(null), [busy, setBusy] = useState(false);
  useEffect(() => { ad('/marketapp/status').then(setSt).catch(() => {}); }, []);
  const syncNow = async () => { setBusy(true); try { const r = await ad('/marketapp/sync', {}); setErr(`Yangi: ${Object.values(r.added as Record<string, number>).reduce((a, b) => a + b, 0)}, yangilandi: ${r.updated}, yashirildi: ${r.hidden}`); ad('/marketapp/status').then(setSt); } catch (e: any) { setErr(e.message); } finally { setBusy(false); } };
  useEffect(() => { setD(null); ad(`/marketapp?kind=${kind}`).then(x => { setD(x); setErr(''); }).catch((e: any) => setErr(e.message)); }, [kind]);
  return (<>
    {st?.enabled && <div className="note" style={{ marginBottom: 12 }}>Bozorda <b>{st.listed}</b> ta Marketapp e'loni · ustama <b>{st.markup}%</b> · to'lov rejimi: <b>{st.dryRun ? 'SINOV (pul yuborilmaydi)' : 'HAQIQIY (avtomatik)'}</b>{st.wallet && <> · bot hamyoni: <code>{st.wallet.slice(0, 6)}…{st.wallet.slice(-5)}</code> (token olgan hamyon bilan bir xil bo'lishi shart)</>} · har 10 daqiqada yangilanadi <button className="btn sm" style={{ marginLeft: 8 }} disabled={busy} onClick={syncNow}>Hozir yangilash</button></div>}
    <div className="seg" style={{ maxWidth: 360, marginBottom: 12 }}>{[['gifts', 'Giftlar'], ['usernames', 'Usernamelar'], ['numbers', 'Raqamlar']].map(([k, n]) => <button key={k} className={kind === k ? 'on' : ''} onClick={() => setKind(k)}>{n}</button>)}</div>
    {err && <p className="muted" style={{ color: 'var(--red)' }}>{err}</p>}
    {st?.enabled && <DebugBox />}
    <TokenBox st={st} reload={() => { ad('/marketapp/status').then(setSt); setD(null); ad(`/marketapp?kind=${kind}`).then(x => { setD(x); setErr(''); }).catch((e: any) => setErr(e.message)); }} />
    {d?.enabled && <p className="muted">1 TON = {som(d.rate)} · arzondan qimmatga (birinchi 30 ta)</p>}
    {d?.enabled && <Table rows={d.items} empty="Bo'sh" cols={[['Nomi', r => <><b>{r.name}</b><br /><span className="muted">{r.attrs.join(' · ')}</span></>], ['Kuniga', r => <><b>{r.ton_per_day.toFixed(3)} TON</b><br /><span className="muted">{som(r.som_per_day)}</span></>], ['Muddat', r => `${r.min_days}–${r.max_days} kun`]]} />}
  </>);
}

function FragBox() {
  const [o, setO] = useState<any>(null);
  const load = () => ad('/fragment/overview').then(r => { setO(r); }).catch(() => {});
  useEffect(() => { load(); const t = setInterval(load, 60_000); return () => clearInterval(t); }, []);
  if (!o?.enabled) return <p className="muted">Stars/Premium avtomatikasi: Marketapp token ulanmagan.</p>;
  return (<div className="card-a" style={{ marginBottom: 14 }}>
    <b>Stars / Premium — avtomatik narx</b> {o.dry && <span className="muted">(sinov rejimi: to'lov yuborilmaydi)</span>}
    <div className="muted">Tannarx Marketapp narxi × TON kursi. Har daqiqada yangilanadi. Narx o'zgarib zarar bo'ladigan bo'lsa, buyurtma bajarilmay, pul qaytadi.</div>
    <div style={{ margin: '8px 0' }}>Hozirgi ustama: Stars <b>{o.markup?.stars}%</b> · Premium <b>{o.markup?.premium}%</b> <span className="muted">(o'zgartirish: Sozlamalar → Marketapp)</span></div>
    {o.items.map((i: any) => <div key={i.label} style={{ display: 'flex', justifyContent: 'space-between' }}><span>{i.label}</span><span className="muted">tannarx {i.cost} → narx <b>{i.price}</b> · <span style={{ color: i.profit > 0 ? 'var(--green, #22c55e)' : 'var(--red)' }}>foyda {i.profit}</span></span></div>)}
  </div>);
}
function TestSendRow({ orderId }: { orderId: number }) {
  const [uid, setUid] = useState(''), [r, setR] = useState<any>(null), [busy, setBusy] = useState(false);
  const run = async () => {
    if (!uid) return;
    setBusy(true); setR(null);
    try { setR(await ad(`/orders/${orderId}/test-send`, { uid: Number(uid) })); } catch (e: any) { setR({ ok: false, reason: e.message }); } finally { setBusy(false); }
  };
  return (<div style={{ marginTop: 6 }}>
    <input className="field" style={{ width: 140, display: 'inline-block' }} placeholder="Sizning Telegram ID" value={uid} onChange={e => setUid(e.target.value.replace(/\D/g, ''))} />
    <button className="b" style={{ marginLeft: 6 }} disabled={busy || !uid} onClick={run}>{busy ? 'Yuborilmoqda…' : "🧪 O'zimga sinab yubor"}</button>
    {r && <div className="muted" style={{ marginTop: 4 }}>{r.ok ? "✅ Sizga ketdi — demak bot ishlayapti, muammo mijozning maxfiylik sozlamasida." : `❌ ${r.reason} — demak muammo botning o'zida (Stars balansi yoki sozlama), mijozda emas.`}</div>}
  </div>);
}
function VpnBox() {
  const [s, setS] = useState<any>(null), [u, setU] = useState(''), [pl, setPl] = useState<any[]>([]), [k, setK] = useState(''), [m, setM] = useState('');
  const [off, setOff] = useState('30');
  const put = (r: any) => { setS(r); setU(r.url); setOff(String(r.off)); setPl(r.plans.map((x: any) => ({ ...x }))); };
  useEffect(() => { ad('/vpn').then(put).catch(e => setM(e.message)); }, []);
  const run = async (f: () => Promise<any>, ok: string) => { setM(''); try { await f(); setM(ok); } catch (e: any) { setM(e.message); } };
  const set = (i: number, f: string, v: string) => setPl(pl.map((x, j) => j === i ? { ...x, [f]: v.replace(/\D/g, '').slice(0, 8) } : x));
  return (<div className="card-a" style={{ marginBottom: 14 }}>
    <b>🛡 VPN</b>
    <p className="muted" style={{ margin: '6px 0' }}>{!s ? '…' : s.live ? `✅ Sotuvda. Sotildi: ${s.sold.n} ta, ${som(s.sold.s)}` : "Mijozlarga hali ko'rinmaydi: manzil, kalit va kamida 1 ta tarif kerak."}</p>
    {s && <>
      <h4 style={{ margin: '10px 0 6px' }}>1. Ulanish kaliti</h4>
      {k ? <p style={{ wordBreak: 'break-all' }}><code>{k}</code><br /><button className="b sm" style={{ marginTop: 6 }} onClick={() => navigator.clipboard?.writeText(k).then(() => setM('Nusxalandi'), () => setM("Qo'lda nusxalang"))}>Nusxalash</button> <span className="muted">VPN botning .env fayliga qo'ying. Faqat hozir ko'rinadi.</span></p>
        : <button className="b sm" onClick={() => (!s.tail || confirm("Eski kalit ishlamay qoladi. Yangisi yaratilsinmi?")) && run(async () => { setK((await ad<any>('/vpn/key', {})).key); }, 'Kalit yaratildi')}>{s.tail ? `Yangi kalit (hozirgi …${s.tail})` : 'Kalit yaratish'}</button>}
      <h4 style={{ margin: '14px 0 6px' }}>2. VPN bot manzili</h4>
      <input style={{ width: '100%' }} placeholder="https://…" value={u} onChange={e => setU(e.target.value.trim())} />
      <h4 style={{ margin: '14px 0 6px' }}>3. Tariflar</h4>
      <label className="chk"><input type="checkbox" checked={!!s.auto} onChange={e => run(async () => put(await ad('/vpn', { auto: e.target.checked })), 'Saqlandi')} /> Narxlarni VPN botdan o'zi olsin</label>
      <p className="muted" style={{ margin: '4px 0 8px' }}>{s.auto && s.pulled ? `✅ Narxlar VPN botdan olindi: ${dt(s.pulled)}` : "Hozir qo'lda yozilgan narxlar ishlaydi."}</p>
      <label style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 10 }}>Pro chegirma, % <input inputMode="numeric" style={{ width: 70 }} value={off} onChange={e => setOff(e.target.value.replace(/\D/g, '').slice(0, 2))} /></label>
      {pl.map((x, i) => <div key={i} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1.4fr 1.4fr auto', gap: 6, marginBottom: 6, alignItems: 'end' }}>{[['days', 'Kun'], ['gb', 'GB (0=∞)'], ['price', 'Narx'], ['pro', `Pro (−${off || 0}%)`]].map(([f, l]) => <label key={f} className="muted" style={{ fontSize: 11, minWidth: 0 }}>{l}<input inputMode="numeric" style={{ width: '100%', minWidth: 0 }} value={x[f] ?? ''} onChange={e => set(i, f, e.target.value)} /></label>)}<button className="b sm r" aria-label="O'chirish" onClick={() => setPl(pl.filter((_, j) => j !== i))}>✕</button></div>)}
      <button className="b sm g" onClick={() => setPl([...pl, { days: '30', gb: '0', price: '', pro: '' }])}>+ Tarif</button>
      <div style={{ display: 'flex', gap: 8, marginTop: 14, flexWrap: 'wrap' }}><button className="b" onClick={() => run(async () => put(await ad('/vpn', { url: u, off: Number(off), plans: pl.map(x => ({ ...x, pro: off === String(s.off) ? x.pro : '' })) })), 'Saqlandi')}>Saqlash</button><button className="b g" onClick={() => run(async () => { await ad('/vpn/test', {}); put(await ad('/vpn')); }, 'VPN bot javob berdi ✅')}>Tekshirish</button><button className="b g" onClick={() => run(async () => put(await ad('/vpn', { on: !s.on })), 'Saqlandi')}>{s.on ? "Sotuvni to'xtatish" : 'Sotuvni yoqish'}</button></div>
      <p className="muted" style={{ margin: '10px 0 0' }}>{s.seen ? `VPN bot karta haqida oxirgi yozgani: ${dt(s.seen)}` : "VPN bot karta to'lovlari haqida hali yozmagan."}</p>
    </>}
    {m && <p style={{ margin: '8px 0 0' }}>{m}</p>}
  </div>);
}
function NumbersBox() {
  const [st, setSt] = useState<any>(null), [k, setK] = useState(''), [c, setC] = useState<any>({}), [m, setM] = useState(''), [busy, setBusy] = useState(false);
  const load = () => ad('/smspool').then((r: any) => { setSt(r); setC(Object.fromEntries(Object.entries(r.cfg).map(([a, b]) => [a, String(b)]))); }).catch(e => setM(e.message));
  useEffect(() => { load(); }, []);
  const saveKey = async (v: string) => { setBusy(true); setM(''); try { await ad('/smspool/key', { key: v }); setK(''); setM(v ? 'Ulandi ✅' : "Kalit o'chirildi"); await load(); } catch (e: any) { setM(e.message); } finally { setBusy(false); } };
  const saveCfg = async (x: any = c) => { setM(''); try { await ad('/settings', Object.fromEntries(Object.entries(x).map(([a, b]) => [a, Number(b)]))); setM('Saqlandi'); await load(); } catch (e: any) { setM(e.message); } };
  const num = (k: string) => Number(c[k]) || 0, calc = (cost: number, k: string) => Math.max(100, Math.ceil((cost + cost * num(k) / 100) / 100) * 100), plain = (v: number) => som(v).replace(" so'm", '');
  const inp = (k: string, max: number) => <input inputMode="numeric" value={c[k] ?? ''} onChange={e => setC({ ...c, [k]: e.target.value.replace(/\D/g, '').slice(0, max) })} style={{ width: '100%' }} />;
  const dirty = !!st && Object.keys(st.cfg).some(k => String(st.cfg[k]) !== c[k]);
  return (<div className="card-a" style={{ marginBottom: 14 }}>
    <b>📱 Raqamlar (SMSPool)</b>
    <p className="muted" style={{ margin: '6px 0' }}>{!st ? '…' : st.enabled ? <>✅ Ulangan (…{st.tail}) · balans: <b>{st.balance === null ? '—' : st.balance + ' $'}</b> {st.error}</> : "❌ Ulanmagan. smspool.net → Settings → API key'ni shu yerga qo'ying."}</p>
    <span style={{ display: 'flex', gap: 6 }}><input style={{ flex: 1, minWidth: 0 }} type="password" autoComplete="off" placeholder="SMSPool API key" value={k} onChange={e => setK(e.target.value.trim())} /><button className="b sm" disabled={busy || k.length < 16} onClick={() => saveKey(k)}>{busy ? '…' : 'Ulash'}</button>{st?.enabled && <button className="b sm g" onClick={() => confirm("SMSPool kaliti o'chirilsinmi?") && saveKey('')}>Uzish</button>}</span>
    {st && <>
      {st.queue?.n > 0 && <p style={{ margin: '12px 0 0', padding: 12, borderRadius: 14, background: '#2a2210', color: '#ffd98a' }}>⏳ {st.queue.n} ta mijoz navbatda. SMSPool'da kamida <b>{Math.ceil(st.queue.usd * 110) / 100} $</b> bo'lsa, raqamlar o'zi beriladi.</p>}
      <h4 style={{ margin: '16px 0 8px' }}>Narx ustiga necha foiz qo'shilsin?</h4>
      <div className="np-pct">
        <label><span>👤 Oddiy mijoz</span><i>{inp('spPct', 4)}<b>%</b></i></label>
        <label className="np-p"><span>👑 Pro mijoz</span><i>{inp('spPctPro', 4)}<b>%</b></i></label>
      </div>
      {num('spPctPro') > num('spPct') && <p style={{ color: 'var(--red)', margin: '8px 0 0' }}>Pro mijozga qimmatroq bo'lib qoldi. Pro foizi kichikroq bo'lishi kerak.</p>}
      <button className="b" style={{ width: "100%", margin: "12px 0 0", justifyContent: "center" }} disabled={!dirty} onClick={() => saveCfg()}>{dirty ? 'Saqlash' : 'Saqlangan ✓'}</button>
      {[['Ilova', "eng arzoni", st.apps], ['Telegram', 'davlatlar', st.sample]].map(([h, w, l]: any) => l?.length > 0 && <div className="np-tab" key={h}><span>{h}: {w}</span><span>Tannarx</span><span>👤 Oddiy</span><span>👑 Pro</span>{l.flatMap((x: any) => [<b key={x.name}>{x.name}</b>, <span key={x.name + 0}>{plain(x.cost)}</span>, <strong key={x.name + 1}>{plain(calc(x.cost, 'spPct'))}</strong>, <strong key={x.name + 2} className="np-p">{plain(calc(x.cost, 'spPctPro'))}</strong>])}</div>)}
      <h4 style={{ margin: '16px 0 8px' }}>🔥 Raqam arzonlashsa xabar berish</h4>
      <div className="np-pct"><label><span>Oddiy narx shuncha so'mga tushsa (0 = o'chiq)</span><i>{inp('spDeal', 6)}</i></label><label><span>Mijozlarga kuniga ko'pi bilan necha marta</span><i>{inp('spDealMax', 2)}</i></label></div>
      <label className="chk" style={{ marginTop: 8 }}><input type="checkbox" checked={c.spDealAll === '1'} onChange={e => saveCfg({ spDealAll: e.target.checked ? '1' : '0' })} /> Mijozlarga ham yuborilsin (narx har tushganda darhol, kechasi ham)</label>
      {(c.spDeal !== String(st.cfg.spDeal) || c.spDealMax !== String(st.cfg.spDealMax)) && <button className="b sm" style={{ marginTop: 8 }} onClick={() => saveCfg({ spDeal: c.spDeal || '0', spDealMax: c.spDealMax || '0' })}>Saqlash</button>}
      <p className="muted" style={{ margin: '12px 0' }}>Sotildi: <b>{st.stats.done}</b> ta, qaytarildi: <b>{st.stats.back}</b> ta, foyda: <b>{som(st.stats.profit)}</b></p>
      <details><summary className="muted" style={{ cursor: 'pointer', padding: '6px 0' }}>Qo'shimcha sozlamalar</summary>
        <div className="np-pct" style={{ margin: '8px 0 12px' }}><label><span>Bitta mijozga kuniga nechta</span><i>{inp('spDay', 4)}</i></label><label><span>1 $ necha so'm (0 = avto)</span><i>{inp('rateUSD', 6)}</i></label></div>
        <p className="muted" style={{ margin: '0 0 8px' }}>SMSPool'da pul tugasa: <b>buyurtma navbatda turadi, to'ldirsangiz raqam o'zi beriladi</b></p>
        <button className="b sm g" onClick={() => saveCfg({ spOn: c.spOn === '1' ? '0' : '1' })}>{c.spOn === '1' ? "Sotuvni to'xtatish" : 'Sotuvni yoqish'}</button>
      </details></>}
    {m && <p className="muted">{m}</p>}
  </div>);
}
function TonSellBox() {
  const [s, setS] = useState<any>(null), [c, setC] = useState<any>({}), [m, setM] = useState('');
  const load = () => ad('/ton-sell').then((r: any) => { setS(r); if (r) setC(Object.fromEntries(Object.entries(r.cfg).map(([a, b]) => [a, String(b)]))); }).catch(e => setM(e.message));
  useEffect(() => { load(); }, []);
  const save = async (x: any) => { setM(''); try { await ad('/settings', Object.fromEntries(Object.entries(x).map(([a, b]) => [a, Number(b)]))); setM('Saqlandi'); await load(); } catch (e: any) { setM(e.message); } };
  if (!s) return m ? <p className="muted">{m}</p> : null;
  const inp = (k: string, max: number) => <input inputMode="numeric" value={c[k] ?? ''} onChange={e => setC({ ...c, [k]: e.target.value.replace(/\D/g, '').slice(0, max) })} style={{ width: '100%' }} />;
  const on = s.cfg.tsOn === 1, dirty = Object.keys(s.cfg).some(k => String(s.cfg[k]) !== c[k]), r2 = (n: number) => Math.round(n * 100) / 100;
  return (<div className="card-a" style={{ marginBottom: 14 }}>
    <b>💎 TON sotish</b>
    <p className="muted" style={{ margin: '6px 0' }}>{s.dry ? "❌ Bot hamyoni ulanmagan, sotilmaydi" : !on ? "⏸ To'xtatilgan" : s.have === null ? "⚠️ Hamyon qoldig'i o'qilmadi, hozir sotilmaydi" : !s.price ? '⚠️ Kurs olinmadi, hozir sotilmaydi' : s.room >= 0.5 ? <>✅ Sotuvda. Hozir bir martada <b>{r2(s.room)} TON</b> gacha</> : r2(s.day) >= s.cfg.tsDay ? '⚠️ Kunlik chegara tugadi' : "⚠️ Hamyonda TON kam, mijozga «tugagan» ko'rinadi. Hamyonni to'ldiring"}</p>
    {!s.dry && <p style={{ margin: '6px 0' }}>Bizga 1 TON: <b>{som(s.cost)}</b> · mijozga: <b>{som(s.price)}</b><br />Hamyonda: <b>{s.have === null ? '—' : r2(s.have) + ' TON'}</b> · 24 soatda sotildi: <b>{r2(s.day)} TON</b></p>}
    <div className="np-pct"><label><span>1 TON ustiga (so'm)</span><i>{inp('tsAdd', 6)}</i></label><label><span>Bir martada (TON)</span><i>{inp('tsMax', 4)}</i></label></div>
    <div className="np-pct" style={{ marginTop: 8 }}><label><span>24 soatda jami (TON)</span><i>{inp('tsDay', 4)}</i></label><label><span>Hamyonda qolsin (TON)</span><i>{inp('tsKeep', 4)}</i></label></div>
    <p className="muted" style={{ margin: '8px 0' }}>«Hamyonda qolsin»: ijara va Stars uchun shuncha TON sotilmay turadi.</p>
    <button className="b" disabled={!dirty} onClick={() => save(c)}>{dirty ? 'Saqlash' : 'Saqlangan ✓'}</button> <button className="b g" onClick={() => save({ tsOn: on ? 0 : 1 })}>{on ? "Sotuvni to'xtatish" : 'Sotuvni yoqish'}</button>
    {m && <p className="muted">{m}</p>}
  </div>);
}
function JournalBox() {
  const [s, setS] = useState<any>(null), [p, setP] = useState(''), [m, setM] = useState(''), [busy, setBusy] = useState(false);
  useEffect(() => { ad('/journal').then(setS).catch(() => {}); }, []);
  const go = async (b: any, ok: string) => { setBusy(true); setM(''); try { setS(await ad('/journal', b)); setP(''); setM(ok); } catch (e: any) { setM(e.message); } finally { setBusy(false); } };
  if (!s) return null;
  const ok = s.made && s.bot;
  return (<div className="card-a" style={{ marginBottom: 14 }}>
    <h3 style={{ margin: '0 0 6px' }}>🔒 Maxfiy kanal va kunlik nusxa</h3>
    <p style={{ margin: '0 0 8px' }}>{ok ? <>✅ Kanal ishlayapti: <b>{s.title}</b>{!s.admin && <span className="muted"> · botdagi havola bilan kiring</span>}</> : s.online ? "Kanal hali ochilmagan. O'zi ochiladi yoki tugmani bosing." : 'Support akkaunt ulanmagan, kanalni u ochadi.'}</p>
    <p style={{ margin: '0 0 8px' }}>{s.last ? <>💾 Oxirgi nusxa: <b>{new Date(s.last * 1000).toLocaleString('uz')}</b></> : s.pass ? '💾 Nusxa hali yuborilmagan' : <span style={{ color: '#ffd98a' }}>💾 Nusxa kelishi uchun parol qo'ying</span>}</p>
    {s.err && <p style={{ color: 'var(--red)', margin: '0 0 8px' }}>{s.err}</p>}
    <Field label={s.pass ? "Nusxa parolini almashtirish" : 'Nusxa uchun parol (kamida 10 ta belgi)'}><span style={{ display: 'flex', gap: 8 }}><input style={{ flex: 1, minWidth: 0 }} autoComplete="off" value={p} onChange={e => setP(e.target.value.trim())} placeholder="O'zingiz o'ylab toping" /><button className="b sm" disabled={busy || p.length < 10} onClick={() => go({ pass: p }, "Parol saqlandi. Uni qog'ozga yozing!")}>Saqlash</button></span></Field>
    <p className="muted" style={{ margin: '6px 0 10px' }}>Parolni qog'ozga yozing va kanalga yozmang. Parol yo'qolsa, nusxani hech kim ocha olmaydi. Almashtirsangiz, eski nusxalar eski parol bilan ochiladi.</p>
    {ok ? <button className="b sm g" disabled={busy || !s.pass} onClick={() => go({ backup: true }, 'Nusxa kanalga yuborildi')}>Hozir nusxa yuborish</button> : <button className="b sm" disabled={busy || !s.online} onClick={() => go({ make: true }, 'Kanal ochildi')}>Kanalni ochish</button>}
    <button className="b sm g" disabled={busy} onClick={() => go({ on: !s.on }, '')}>{s.on ? "To'xtatish" : 'Yoqish'}</button>
    {m && <p className="muted" style={{ margin: '8px 0 0' }}>{m}</p>}
  </div>);
}
/** «Admin qo'yib bersin» so'rovlari: mijoz o'rniga Fragment orqali qo'yish */
function PlaceHelpBox() {
  const [l, setL] = useState<any[]>([]), [link, setLink] = useState<Record<number, string>>({}), [m, setM] = useState(''), [busy, setBusy] = useState(false);
  const load = () => ad('/place-help').then(setL).catch(e => setM(e.message));
  useEffect(() => { load(); const t = setInterval(load, 20_000); return () => clearInterval(t); }, []);
  const act = async (id: number, b: any, ok: string) => { setBusy(true); setM(''); try { await ad(`/place-help/${id}`, b); setM(ok); if (b.act === 'link') setLink(o => ({ ...o, [id]: '' })); } catch (e: any) { setM(e.message); } finally { setBusy(false); load(); } };
  if (!l.length) return m ? <p className="muted">{m}</p> : null;
  return (<div className="card-a" style={{ marginBottom: 14 }}><h4>🙋 Admin qo'yib bersin ({l.length})</h4>
    {l.map(h => <div key={h.rental_id} style={{ padding: '10px 0', borderTop: '1px solid #ffffff14' }}><b>{h.title}</b><p className="muted" style={{ margin: '4px 0' }}>Ijara #{h.rental_id} · {h.first_name}{h.username ? ' @' + h.username : ''} (ID {h.user_id})</p>
      <ol style={{ margin: '8px 0', paddingLeft: 20, lineHeight: 1.55 }}>
        <li>Mijozga yozib, telefoni yonida ekanini bilib oling, keyin «Boshladim»ni bosing.</li>
        <li><a style={{ color: '#9db4ff' }} href="https://fragment.com" target="_blank" rel="noreferrer noopener">fragment.com</a> → Log in → <b style={{ userSelect: 'all' }}>{h.phone}</b>. Mijoz Telegram'da «Confirm» ni bosadi.</li>
        <li>«Connect TON» → «Copy Link». Havolani shu yerga qo'yib, «Ulash»ni bosing.</li>
        <li>{h.kind === 'gift' ? 'My Assets → Gifts → gift yonidagi ⋮ → «Display on Telegram»' : 'My Assets → Usernames → username → «Assign to Telegram»'}, mijoz akkauntini tanlang.</li>
        <li>Fragment'dan «Log out» qiling, keyin «Tayyor»ni bosing.</li></ol>
      <input className="inp" placeholder="tc://…" value={link[h.rental_id] ?? ''} onChange={e => setLink({ ...link, [h.rental_id]: e.target.value })} />
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
        {h.status === 'new' && <button className="b sm" disabled={busy} onClick={() => act(h.rental_id, { act: 'start' }, 'Mijozga xabar ketdi')}>Boshladim</button>}
        <button className="b sm" disabled={busy || (link[h.rental_id] ?? '').length < 20} onClick={() => act(h.rental_id, { act: 'link', link: link[h.rental_id].trim() }, 'Ulandi. Fragment sahifasini yangilang')}>Ulash</button>
        <button className="b sm g" disabled={busy} onClick={() => confirm("Mijoz profilida ko'rinyaptimi?") && act(h.rental_id, { act: 'done' }, 'Yakunlandi, mijozga xabar ketdi')}>Tayyor</button>
        <button className="b sm g" disabled={busy} onClick={() => confirm("Bo'lmadi deb yopilsinmi?") && act(h.rental_id, { act: 'no' }, 'Yopildi')}>Bo'lmadi</button></div></div>)}
    {m && <p className="muted">{m}</p>}</div>);
}
/** Konkurs tugashi, Toshkent vaqti: dekabrda 1-yanvar 00:00, boshqa payt 5 kundan keyin 20:00 */
const drawEnd = () => { const n = new Date(Date.now() + 5 * 3600_000), y = n.getUTCFullYear(); return n.getUTCMonth() === 11 ? `${y + 1}-01-01T00:00` : new Date(Date.UTC(y, n.getUTCMonth(), n.getUTCDate() + 5, 20)).toISOString().slice(0, 16); };
function DrawBox() {
  const [l, setL] = useState<any[]>([]), [m, setM] = useState(''), [busy, setBusy] = useState(false), [f, setF] = useState({ prize: '1 oylik Telegram Premium', winners: '2', premBal: '35000', balN: '8', balMin: '1000', balMax: '10000', end: drawEnd(), channel: '' }), [img, setImg] = useState<string | null>(null);
  const load = () => ad('/draws').then(r => { setL(r.list); setF(o => ({ ...o, channel: o.channel || r.channel })); }).catch(e => setM(e.message));
  useEffect(() => { load(); }, []);
  const run = async (q: string, url: string, body: any, ok: string) => { if (q && !confirm(q)) return; setBusy(true); setM(''); try { await ad(url, body); setM(ok); } catch (e: any) { setM(e.message); } finally { setBusy(false); load(); } };
  const st: Record<string, string> = { open: '🟢 Ketyapti', picked: "🟡 G'oliblar tanlandi, e'lon qilishingizni kutyapti", done: "✅ E'lon qilingan", cancelled: '❌ Bekor qilingan' }, nm = (w: any) => `${w.first_name}${w.username ? ' @' + w.username : ''} (ID ${w.user_id})`, live = l.some(x => x.status === 'open' || x.status === 'picked');
  const inp = (k: keyof typeof f, label: string, hint?: string) => <Field label={label} hint={hint}><input className="inp" value={f[k]} type={k === 'end' ? 'datetime-local' : 'text'} inputMode={k === 'prize' || k === 'channel' || k === 'end' ? undefined : 'numeric'} onChange={e => setF({ ...f, [k]: e.target.value })} /></Field>;
  return (<div className="card-a" style={{ marginBottom: 14 }}><h4>🎁 Kanal konkursi</h4>
    {!live && <>{inp('prize', "Sovg'a")}{inp('winners', 'Shu sovg\'ani nechta odam yutadi', "Birinchi o'rinlar")}{inp('premBal', "O'rniga balans (so'm)", "G'olib sovg'aning o'zini yoki shu summani balansiga tanlaydi. 0 = tanlov yo'q")}{inp('balN', 'Yana nechta odam tasodifiy balans yutadi', "Keyingi o'rinlar. 0 = balans yo'q")}{Number(f.balN) > 0 && <>{inp('balMin', "Balans eng kami (so'm)")}{inp('balMax', "Balans eng ko'pi (so'm)", `Bot har biriga o'zi tasodifiy tanlaydi. Hammasi ko'pi bilan ${som(Number(f.balN) * (Number(f.balMax) || 0))}. Mijozga oldindan aytilmaydi`)}</>}{inp('end', 'Qachon tugaydi', "Toshkent vaqti bilan. Bot shu daqiqada g'oliblarni tanlaydi")}{inp('channel', 'Kanal', "Bot shu kanalda admin bo'lishi kerak")}<Field label="Rasm" hint="Qo'ymasangiz tayyor afisha chiqadi"><ImageField value={img} onChange={setImg} /></Field>
      <button className="b" disabled={busy} onClick={() => run(`${f.channel} kanaliga konkurs posti chiqadi. Boshlaymizmi?`, '/draws', { ...f, image: img ?? '' }, 'Post kanalga chiqdi')}>{busy ? 'Kuting…' : 'Boshlash'}</button></>}
    {l.map(x => <div key={x.id} style={{ padding: '10px 0', borderTop: '1px solid #ffffff14', marginTop: 10 }}><b>#{x.id} {x.prize}: {x.winners} ta{x.bal_n > 0 ? `, tasodifiy balans: ${x.bal_n} ta` : ''}</b><p className="muted" style={{ margin: '4px 0' }}>{st[x.status]} · {x.count} qatnashchi · Toshkent {new Date(x.end_at * 1000).toLocaleString('uz', { timeZone: 'Asia/Tashkent', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })} gacha</p>
      {x.wins.map((w: any, i: number) => <div key={w.user_id} style={{ display: 'flex', gap: 8, alignItems: 'center', justifyContent: 'space-between', margin: '6px 0' }}><span style={{ overflowWrap: 'anywhere' }}>{w.place || i + 1}. {nm(w)}<br /><b>{w.bal > 0 ? `💰 ${som(w.bal)}${w.got ? ', oldi ✅' : ''}` : `⭐ ${w.got === 1 ? `${som(x.prem_bal)} balans oldi ✅` : `${x.prize}${w.got === 2 ? ", o'zini tanladi: siz berasiz" : x.status === 'done' && x.prem_bal > 0 ? ', hali tanlamadi' : ''}`}`}</b> <span className="muted">· {w.tickets} ta imkoniyat</span></span><button className="b sm g" disabled={busy} onClick={() => run(`${w.first_name} o'rniga tasodifiy boshqa odam tanlansinmi?${x.status === 'done' ? ' Kanalga ham yoziladi.' : ''}`, `/draws/${x.id}`, { act: 'redraw', uid: w.user_id }, 'Boshqa odam tanlandi')}>Almashtirish</button></div>)}
      {x.out.length > 0 && <p className="muted" style={{ margin: '4px 0' }}>Chiqarilganlar: {x.out.map((w: any) => `${w.first_name} (${w.st === 3 ? "o'chirilgan, bloklagan yoki kanaldan chiqqan" : 'almashtirilgan'})`).join(', ')}</p>}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {x.status === 'picked' && x.wins.length > 0 && <button className="b sm" disabled={busy} onClick={() => run("G'oliblar kanalda e'lon qilinadi va ularga xabar boradi. Davom etamizmi?", `/draws/${x.id}`, { act: 'approve' }, "E'lon qilindi")}>✅ Tasdiqlash va e'lon qilish</button>}
        {(x.status === 'picked' || x.status === 'done') && <button className="b sm g" disabled={busy} onClick={() => run(`Yana 1 ta tasodifiy g'olib qo'shilsinmi? Unga ham sovg'a berasiz.`, `/draws/${x.id}`, { act: 'more' }, "G'olib qo'shildi")}>{x.bal_n > 0 ? "+1 g'olib (Premium)" : "+1 g'olib"}</button>}
        {x.bal_n > 0 && (x.status === 'picked' || x.status === 'done') && <button className="b sm g" disabled={busy} onClick={() => run("Yana 1 ta odamga tasodifiy balans berilsinmi?", `/draws/${x.id}`, { act: 'morebal' }, "G'olib qo'shildi")}>+1 g'olib (balans)</button>}
        {x.status === 'open' && <button className="b sm" disabled={busy} onClick={() => run("Konkurs hozir tugatilib, g'oliblar tanlansinmi?", `/draws/${x.id}`, { act: 'finish' }, "G'oliblar tanlandi")}>Hozir tugatish</button>}
        {(x.status === 'open' || x.status === 'picked') && <button className="b sm g" disabled={busy} onClick={() => run('Konkurs bekor qilinib, kanalga yozilsinmi?', `/draws/${x.id}`, { act: 'cancel' }, 'Bekor qilindi')}>Bekor qilish</button>}
      </div></div>)}
    {m && <p className="muted">{m}</p>}</div>);
}
function AdSellBox() {
  const [l, setL] = useState<any[]>([]), [m, setM] = useState('');
  const load = () => { ad('/adsell').then(setL).catch(e => setM(e.message)); };
  useEffect(load, []);
  const act = async (a: any, ok: boolean) => { if (!ok && !confirm(`${a.price} so'm mijozga qaytadi. Rad etilsinmi?`)) return; try { await ad(`/adsell/${a.id}`, { ok }); setM(ok ? 'Ruxsat berildi' : 'Rad etildi, pul qaytdi'); } catch (e: any) { setM(e.message); } load(); };
  const st: Record<string, string> = { review: '🟡 Ruxsatingizni kutyapti', queued: '⏳ Navbatda', running: '📡 Ketyapti', done: '✅ Tugadi', rejected: '❌ Rad etilgan' };
  return (<div className="card-a" style={{ marginBottom: 14 }}><h4>📢 Reklama sotuvi</h4>
    {l.length === 0 && <p className="muted">Hali reklama yo'q. Narxi: Sozlamalar → «Reklama sotish narxi».</p>}
    {l.map(a => <div key={a.id} style={{ padding: '10px 0', borderTop: '1px solid #ffffff14' }}><b>#{a.id} {a.kind === 'bot' ? `Botda xabar, ${a.n} odam` : `Banner, ${a.days} kun`} · {som(a.price)}</b><p className="muted" style={{ margin: '4px 0' }}>{st[a.status]} · {a.username ? '@' + a.username : a.first_name}{a.reached > 0 ? ` · ${a.reached} odam ko'rdi, ${a.clicks} bosdi` : ''}</p>
      <p style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', margin: '4px 0' }}>{a.text}{a.sub ? '\n' + a.sub : ''}</p>{a.image && <img src={a.image} alt="" style={{ maxWidth: '100%', maxHeight: 180, borderRadius: 12 }} />}<p style={{ margin: '4px 0', overflowWrap: 'anywhere' }}><a style={{ color: '#9db4ff' }} href={a.link} target="_blank" rel="noreferrer noopener">{a.link}</a></p>
      {a.status === 'review' && <div style={{ display: 'flex', gap: 8 }}><button className="b sm" onClick={() => act(a, true)}>Ruxsat</button><button className="b sm g" onClick={() => act(a, false)}>Rad etish</button></div>}</div>)}
    {m && <p className="muted">{m}</p>}</div>);
}
function ServicesTab() {
  const [prods, setProds] = useState<any[]>([]), [orders, setOrders] = useState<any[]>([]), [f, setF] = useState({ kind: 'stars', title: '', price: '' }), [msg, setMsg] = useState('');
  const load = () => { ad('/products').then(setProds).catch(() => {}); ad('/orders').then(setOrders).catch(() => {}); };
  useEffect(() => { load(); }, []);
  const add = async () => { try { await ad('/products', { ...f, price: Number(f.price) }); setF({ kind: f.kind, title: '', price: '' }); setMsg('Qo\'shildi'); load(); } catch (e: any) { setMsg(e.message); } };
  const [busy, setBusy] = useState(0);
  const fix = async (o: any, how: 'resend' | 'undo') => { if (!confirm(how === 'undo' ? `${o.price} so'm mijoz balansiga qaytsinmi?` : `${o.title} → ${o.target}: hamyondan TON to'lab, qayta yuborilsinmi?`)) return; setBusy(o.id); try { await ad(`/orders/${o.id}/${how}`, {}); setMsg(how === 'undo' ? 'Pul qaytarildi' : "Yuborildi, 1-2 daqiqada tekshiriladi"); load(); } catch (e: any) { alert(e.message); } finally { setBusy(0); } };
  const decide = async (id: number, ok: boolean) => { try { await ad(`/orders/${id}/decide`, { ok }); load(); } catch (e: any) { setMsg(e.message); } };
  return (<div style={{ maxWidth: 560 }}>
    <DrawBox />
    <AdSellBox />
    <FragBox />
    <TonSellBox /><VpnBox /><NumbersBox />
    <h3>Buyurtmalar</h3>
    {orders.length === 0 && <p className="muted">Buyurtmalar yo'q</p>}
    {orders.map(o => <div className="card-a" key={o.id} style={{ marginBottom: 8 }}>
      <b>#{o.id} · {o.title}</b> · {o.price} so'm<br /><span className="muted">Kimga: {o.target} · {o.first_name} {o.username ? '@' + o.username : ''} (ID {o.user_id})</span><br />
      {o.chain && <p style={{ margin: '6px 0', color: ['none', 'back'].includes(o.chain) ? 'var(--red)' : undefined }}>{({ send: '⏳ TON yuborilyapti', wait: '⏳ TON ketdimi, zanjirdan tekshirilyapti', seen: '✅ TON ketdi', ok: "✅ TON hamyondan ketgan, qaytmagan", none: '❗️ TON hamyondan ketmagan: mijozga BORMAGAN', back: '❗️ TON qaytib kelgan: mijozga BORMAGAN', check: "Zanjirdan aniqlab bo'lmadi. Mijozdan so'rang", undone: 'Pul mijozga qaytarilgan' } as any)[o.chain]} {o.chain_tx && <a href={'https://tonviewer.com/transaction/' + o.chain_tx} target="_blank" rel="noreferrer" style={{ color: 'var(--accent, #6aa8ff)' }}>dalil</a>}</p>}
      {o.status === 'done' && ['none', 'back'].includes(o.chain) && <p style={{ margin: '6px 0' }}><button className="b" disabled={!!busy} onClick={() => fix(o, 'resend')}>🔁 Qayta yuborish</button> <button className="b g" disabled={!!busy} onClick={() => fix(o, 'undo')}>↩️ Pulni qaytarish</button></p>}
      {o.status === 'pending' && ['send', 'wait'].includes(o.chain) ? <span className="muted">O'zi hal bo'ladi: yetsa «bajarildi», ketmasa pul qaytadi</span> : o.status === 'pending' ? <><button className="b" onClick={() => decide(o.id, true)}>✅ Berdim</button> <button className="b" onClick={() => decide(o.id, false)}>↩️ Qaytarish</button></> : <span className="muted">{o.status === 'done' ? '✅ Bajarilgan' : '↩️ Qaytarilgan'}</span>}
      {o.status === 'pending' && o.title.startsWith('Telegram sovg') && <TestSendRow orderId={o.id} />}
    </div>)}
    <h3 style={{ marginTop: 20 }}>Xizmatlar ro'yxati</h3>
    {prods.map(p => <div className="card-a" key={p.id} style={{ marginBottom: 8, opacity: p.active ? 1 : .5 }}>
      <b>{p.kind === 'premium' ? '💎' : '⭐'} {p.title}</b> · {p.price} so'm
      <button className="b" style={{ marginLeft: 10 }} onClick={async () => { await ad('/products', { ...p, active: p.active ? 0 : 1 }); load(); }}>{p.active ? 'O\'chirish' : 'Yoqish'}</button>
    </div>)}
    <div className="card-a">
      <b>Yangi xizmat</b>
      <select className="field" value={f.kind} onChange={e => setF({ ...f, kind: e.target.value })}><option value="stars">⭐ Stars</option><option value="premium">💎 Premium</option><option value="other">Boshqa</option></select>
      <input className="field" placeholder="Nomi (masalan: Premium 1 oy)" value={f.title} onChange={e => setF({ ...f, title: e.target.value.slice(0, 60) })} />
      <input className="field" inputMode="numeric" placeholder="Narxi (so'm)" value={f.price} onChange={e => setF({ ...f, price: e.target.value.replace(/\D/g, '').slice(0, 9) })} />
      <button className="b" disabled={!f.title || !f.price} onClick={add}>Qo'shish</button> {msg && <span className="muted">{msg}</span>}
    </div>
  </div>);
}

function BuyTab() {
  const [f, setF] = useState({ ton: '', day: '', occ: '50' }), [r, setR] = useState<any>(null), [err, setErr] = useState('');
  useEffect(() => { const t = setTimeout(() => { ad(`/gift-calc?ton=${f.ton || 0}&day=${f.day || 0}&occ=${f.occ || 50}`).then(x => { setR(x); setErr(''); }).catch((e: any) => setErr(e.message)); }, 300); return () => clearTimeout(t); }, [f]);
  const num = (k: 'ton' | 'day' | 'occ', ph: string) => <input inputMode="decimal" placeholder={ph} value={f[k]} onChange={e => setF({ ...f, [k]: e.target.value.replace(/[^\d.]/g, '').slice(0, 9) })} />;
  const link = (href: string, text: string) => <a className="b" style={{ display: 'inline-block', marginRight: 8, marginBottom: 8, textDecoration: 'none' }} href={href} target="_blank" rel="noreferrer">{text}</a>;
  return (<div style={{ maxWidth: 460 }}>
    <div className="card-a" style={{ marginBottom: 14 }}>
      <h3 style={{ margin: '0 0 8px' }}>Arzon NFT qayerdan topiladi</h3>
      <p className="muted" style={{ marginTop: 0 }}>Narx bo'yicha saralab ko'ring (havolalar o'zgargan bo'lishi mumkin, u holda saytning o'zidan «narx bo'yicha» ni tanlang):</p>
      {link('https://fragment.com/gifts?sort=price_asc&filter=sale', 'Fragment: giftlar (arzondan)')}
      {link('https://fragment.com/?sort=price_asc&filter=sale', 'Fragment: usernamelar')}
      {link('https://getgems.io/', 'Getgems')}
      <p className="muted" style={{ marginBottom: 0 }}>Telegram ichida: Profil → Giftlar → bozor (Telegram hamyoningiz TON bilan to'lanadi).</p>
    </div>
    <div className="card-a">
      <h3 style={{ margin: '0 0 8px' }}>Foyda kalkulyatori</h3>
      <Field label="Sotib olish narxi (TON)">{num('ton', 'masalan 7')}</Field>
      <Field label="Kunlik ijara narxi (so'm)" hint="Egasi oladigan qism: QQS va bot ulushi ayirilgach">{num('day', 'masalan 5000')}</Field>
      <Field label="Qancha kun ijarada bo'ladi (%)" hint="50 = oyning yarmida kimdir ijaraga olgan">{num('occ', '50')}</Field>
      {err && <p className="muted" style={{ color: 'var(--red)' }}>{err}</p>}
      {r && <div className="muted" style={{ lineHeight: 1.8 }}>
        1 TON = <b>{som(r.rate)}</b><br />
        Sotib olish: <b>{som(r.cost)}</b><br />
        Sizga qoladi (1 kun ijaradan): <b>{som(r.ownerPerRent)}</b><br />
        O'rtacha kuniga: <b>{som(r.perDayAvg)}</b> · oyiga: <b>{som(r.monthly)}</b><br />
        Pul qaytishi: <b>{r.breakEvenDays ? r.breakEvenDays + ' kun' : '—'}</b>
      </div>}
    </div>
  </div>);
}

function LaterTab({ setMsg }: { setMsg: (m: string) => void }) {
  const [d, setD] = useState<any>(null), [s, setS] = useState<Row>({}), [amt, setAmt] = useState<Record<number, string>>({}), [lim, setLim] = useState<Record<number, string>>({});
  const load = () => { ad('/later').then(setD).catch(e => setMsg(e.message)); ad('/settings').then(setS).catch(() => {}); };
  useEffect(() => { load(); }, []);
  const go = async (fn: () => Promise<any>, ok: string) => { try { await fn(); setMsg(''); load(); alert(ok); } catch (e: any) { setMsg(e.message); } };
  const K: [string, string][] = [['laterOn', "«Keyin to'laysiz» (1/0)"], ['laterPct', 'Kechiktirish xizmati %'], ['laterMinRentals', 'Limit uchun ijaralar soni'], ['laterStep', "Limit o'sishi (so'm)"], ['laterMax', 'Eng katta limit'], ['laterGraceDays', 'Qarz muddati (kun)'], ['loanOn', 'Garov qarzi (1/0)'], ['loanLtv', 'Garov: narxning % i (LTV)'], ['loanPct7', '7 kunga xizmat %'], ['loanPct14', '14 kunga xizmat %'], ['loanPct21', '21 kunga xizmat %'], ['loanPct31', '31 kunga xizmat %'], ['loanLatePct', 'Kechikish: har bosqichga %'], ['loanLateDays', 'Kechikish bosqichi (kun)'], ['loanForfeitDays', 'Garov qolishi (kechikkan kun)'], ['loanMin', 'Garov: eng kam summa'], ['loanMax', 'Garov: eng katta summa']];
  const [v, setV] = useState<Row>({}); useEffect(() => setV(s), [s]);
  const ST: Record<string, string> = { requested: 'Kutilmoqda', active: 'Faol', repaid: 'Qaytarilgan (garov qaytarilsin)', returned: 'Yopilgan', rejected: 'Rad', cancelled: 'Bekor', forfeited: 'Garov qoldi' };
  if (!d) return <div className="card-a">Yuklanmoqda…</div>;
  return (<>
    <h3>Garov evaziga qarz so'rovlari</h3>
    <Table rows={d.loans} empty="So'rovlar yo'q" cols={[['#', r => r.id], ['Kim', r => <>{r.first_name} {r.username && <span className="muted">@{r.username}</span>} <span className="muted">({r.user_id})</span></>], ['Garov', r => `${r.kind}: ${r.item}`], ['Baho', r => r.appraisal ? som(r.appraisal) : "qo'lda"], ['Qarz', r => som(r.amount)], ['Qaytarish', r => som(r.total)], ['Holat', r => ST[r.status] || r.status],
      ['', r => r.status === 'requested' ? <span style={{ display: 'flex', gap: 6 }}><input style={{ width: 90 }} inputMode="numeric" placeholder={String(r.amount)} value={amt[r.id] ?? ''} onChange={e => setAmt({ ...amt, [r.id]: e.target.value.replace(/\D/g, '') })} /><button className="btn sm" onClick={() => go(() => ad(`/loans/${r.id}/decide`, { approve: true, amount: amt[r.id] || undefined }), 'Tasdiqlandi, pul balansga tushdi')}>Garov olindi — tasdiqlash</button><button className="btn sm alt" onClick={() => go(() => ad(`/loans/${r.id}/decide`, { approve: false }), 'Rad etildi')}>Rad</button></span>
        : r.status === 'repaid' ? <button className="btn sm" onClick={() => go(() => ad(`/loans/${r.id}/close`, { how: 'returned' }), 'Garov qaytarildi deb belgilandi')}>Garov qaytarildi</button>
        : r.status === 'active' ? <button className="btn sm alt" onClick={() => confirm('Garov bizda qoladimi?') && go(() => ad(`/loans/${r.id}/close`, { how: 'forfeit' }), 'Garov hisobiga qoldi')}>Garovni olib qolish</button> : null]]} />
    <h3 style={{ marginTop: 18 }}>Qarzdorlar («Keyin to'laysiz»)</h3>
    <Table rows={d.debtors} empty="Qarzdorlar yo'q" cols={[['#', r => r.id], ['Kim', r => <>{r.first_name} {r.username && <span className="muted">@{r.username}</span>}</>], ['Qarz', r => som(-r.balance)], ['Limit', r => som(r.limit)], ['Muddat', r => r.overdue ? '⚠️ o\'tgan' : 'ok'],
      ['Limit o\'zgartirish', r => <span style={{ display: 'flex', gap: 6 }}><input style={{ width: 80 }} inputMode="numeric" placeholder="so'm" value={lim[r.id] ?? ''} onChange={e => setLim({ ...lim, [r.id]: e.target.value.replace(/\D/g, '') })} /><button className="btn sm" onClick={() => go(() => ad(`/users/${r.id}/credit`, { limit: lim[r.id] === undefined || lim[r.id] === '' ? -1 : Number(lim[r.id]) }), 'Saqlandi')}>OK</button></span>]]} />
    <h3 style={{ margin: '18px 0 8px' }}>Sozlamalar</h3>
    {K.map(([k, n]) => <Field key={k} label={n}><input inputMode="numeric" value={v[k] ?? ''} onChange={e => setV({ ...v, [k]: e.target.value.replace(/\D/g, '') })} /></Field>)}
    <button className="btn" onClick={() => go(() => ad('/settings', Object.fromEntries(K.map(([k]) => [k, v[k]]))), 'Saqlandi')}>Saqlash</button>
  </>);
}

function AdsTab({ setMsg }: { setMsg: (m: string) => void }) {
  const [rows, setRows] = useState<any[]>([]), [title, setTitle] = useState(''), [cost, setCost] = useState(''), [ed, setEd] = useState<Record<string, string>>({}), [pe, setPe] = useState<Record<string, string>>({}), [per, setPer] = useState<'d7' | 'd30' | 'all'>('d7');
  const load = () => ad('/ads').then(setRows).catch(e => setMsg(e.message));
  useEffect(() => { load(); }, []);
  const slug = (x: string) => x.toLowerCase().replace(/[^a-z0-9_]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 28);
  const save = async (s: string, t: string, c: string, fresh = false, pct?: string) => { try { await ad('/ads', { src: s, title: t, cost: Number(c) || 0, fresh, pct: pct === undefined || pct === '' ? undefined : Number(pct) }); setMsg(''); load(); } catch (e: any) { setMsg(e.message); } };
  const copy = (l: string) => { navigator.clipboard?.writeText(l).then(() => alert('Havola nusxalandi:\n' + l)).catch(() => prompt('Havola:', l)); };
  const groups: Record<string, any[]> = {}; rows.forEach(r => { (groups[r.title] ||= []).push(r); });
  const sum = (a: any[], f: (r: any) => number) => a.reduce((x, r) => x + f(r), 0);
  const PN = { d7: '7 kun', d30: '30 kun', all: 'Hammasi' };
  const tot = { users: sum(rows, r => r.p[per].users), members: sum(rows, r => r.p[per].members), income: sum(rows, r => r.p[per].income), cost: sum(rows, r => r.cost) };
  return (<>
    <div className="card-a" style={{ marginBottom: 12 }}>
      <b>Yangi reklama</b>
      <p className="muted" style={{ margin: '4px 0' }}>Bitta kanalga 3 marta reklama bersangiz, shu nom bilan 3 marta qo'shing: har safar yangi havola chiqadi va hammasi bitta kanal ostida jamlanadi.</p>
      <Field label="Kanal nomi"><input value={title} placeholder="Masalan: Tezkor UZ" onChange={e => setTitle(e.target.value)} /></Field>
      <Field label="Reklama narxi (so'm, to'lagan summangiz)"><input inputMode="numeric" value={cost} placeholder="0" onChange={e => setCost(e.target.value.replace(/\D/g, ''))} /></Field>
      <button className="btn" onClick={async () => { await save(slug(title), title.trim(), cost, true); setTitle(''); setCost(''); }}>Reklama qo'shish</button>
    </div>
    <div style={{ display: 'flex', gap: 6, marginBottom: 10 }}>{(['d7', 'd30', 'all'] as const).map(k => <button key={k} className={'btn sm' + (per === k ? '' : ' alt')} onClick={() => setPer(k)}>{PN[k]}</button>)}</div>
    <div className="kpis" style={{ marginBottom: 12 }}>{[['Mijoz: kanalga a\'zo (' + PN[per] + ')', String(tot.members)], ['Faqat Start (' + PN[per] + ')', String(tot.users - tot.members)], ['Daromad (' + PN[per] + ')', som(tot.income)], ['Reklama xarajati (jami)', som(tot.cost)], ['Sof foyda (jami)', som(sum(rows, r => r.profit))]].map(([k, v]) => <div className="kpi" key={k}><small>{k}</small><b>{v}</b></div>)}</div>
    {rows.length === 0 && <div className="card-a muted">Hali reklama yo'q. Yuqorida qo'shing, havolani nusxalab reklamaga qo'ying.</div>}
    {Object.entries(groups).map(([name, g]) => <div className="card-a" key={name} style={{ marginBottom: 12 }}>
      <b style={{ fontSize: 16 }}>{name}</b> <span className="muted">· {g.length} ta reklama</span>
      <p style={{ margin: '6px 0 2px' }}>Start: <b>{sum(g, r => r.p[per].users)}</b> · a'zo: <b>{sum(g, r => r.p[per].members)}</b> · faol: <b>{sum(g, r => r.p[per].active)}</b> · xarid: <b>{sum(g, r => r.p[per].buyers)}</b></p>
      <p style={{ margin: '2px 0 8px' }}>Daromad: <b>{som(sum(g, r => r.p[per].income))}</b> · xarajat: <b>{som(sum(g, r => r.cost))}</b> · foyda (jami): <b style={{ color: sum(g, r => r.profit) >= 0 ? '#16a34a' : '#dc2626' }}>{som(sum(g, r => r.profit))}</b></p>
      <p style={{ margin: '0 0 8px' }}>Kanalga beriladigan ulush: <b>{som(sum(g, r => r.share))}</b> · to'langan {som(sum(g, r => r.paid))} · <b>to'lash kerak: {som(sum(g, r => r.owed))}</b></p>
      {g.map((r, i) => <div key={r.src} style={{ borderTop: '1px solid rgba(128,128,128,.25)', paddingTop: 8, marginTop: 8 }}>
        <small className="muted">Reklama #{i + 1} · narx {som(r.cost)} · Start {r.p[per].users} · a'zo {r.p[per].members} · daromad {som(r.p[per].income)}</small>
        <p className="muted" style={{ wordBreak: 'break-all', margin: '3px 0' }}>{r.link}</p>
        <p style={{ margin: '3px 0' }}>Kanal ulushi: <b>{r.pct}%</b> = {som(r.share)} · to'langan {som(r.paid)} · <b>to'lash kerak: {som(r.owed)}</b></p>
        <span style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}><button className="btn sm" onClick={() => copy(r.link)}>Nusxalash</button>{r.owed > 0 && <button className="btn sm" onClick={() => confirm(`${som(r.owed)} kanal egasiga to'landimi?`) && ad('/ads/pay', { src: r.src, amount: r.owed }).then(load)}>To'landi ({som(r.owed)})</button>}<input style={{ width: 60 }} inputMode="numeric" placeholder={'% ' + r.pct} value={pe[r.src] ?? ''} onChange={e => setPe({ ...pe, [r.src]: e.target.value.replace(/\D/g, '') })} /><input style={{ width: 100 }} inputMode="numeric" placeholder="narx" value={ed[r.src] ?? ''} onChange={e => setEd({ ...ed, [r.src]: e.target.value.replace(/\D/g, '') })} /><button className="btn sm" onClick={() => save(r.src, r.title, ed[r.src] ?? String(r.cost), false, pe[r.src])}>Saqlash</button><button className="btn sm alt" onClick={() => confirm("Reklama ro'yxatdan o'chirilsinmi? (foydalanuvchilar qoladi)") && ad('/ads/delete', { src: r.src }).then(load)}>O'chirish</button></span>
      </div>)}
    </div>)}
  </>);
}

function PackRow({ p, load, setMsg }: { p: any; load: () => void; setMsg: (m: string) => void }) {
  const init = { title: String(p.title), price: String(p.price), price_pro: String(p.price_pro || ''), cost: String(p.cost || '') }, [v, setV] = useState(init);
  const dirty = JSON.stringify(v) !== JSON.stringify(init), low = p.price_pro || p.price;
  const save = async (x: any) => { try { await ad('/donat', { ...p, ...x }); setMsg(''); load(); } catch (e: any) { alert(e.message); } };
  const F = (k: 'price' | 'price_pro' | 'cost', n: string) => <label>{n}<input inputMode="decimal" value={v[k]} onChange={e => setV({ ...v, [k]: e.target.value.replace(k === 'cost' ? /[^\d.]/g : /\D/g, '') })} /></label>;
  return (<div className="dn-row" style={{ opacity: p.active ? 1 : .5 }}>
    {p.auto ? <p><b>{p.title}</b> · {som(p.price)} <small className="muted">avto · tannarx {som(p.cost_som)} ({p.cost} {p.cur}){!p.stock ? " · OMBORDA YO'Q" : ''}</small></p>
      : <><input className="dn-t" value={v.title} onChange={e => setV({ ...v, title: e.target.value })} /><div className="dn-f">{F('price', "Narx, so'm")}{F('price_pro', "Pro, so'm")}{F('cost', 'Tannarx, $')}</div>
        {p.cost_som > 0 && <small className={low < p.cost_som ? 'dn-bad' : 'muted'}>Tannarx ~{som(p.cost_som)} · foyda ~{som(p.price - p.cost_som)}{p.price_pro > 0 && `, Pro ~${som(p.price_pro - p.cost_som)}`}{low < p.cost_som && ". Tannarxdan arzon: mijozga tannarxida sotiladi"}</small>}</>}
    <span>{dirty && <button className="btn sm" onClick={() => save({ title: v.title, price: Number(v.price), price_pro: Number(v.price_pro) || 0, cost: Number(v.cost) || 0 })}>Saqlash</button>}
      <button className="btn sm alt" onClick={() => save({ price: p.auto ? 1 : p.price, active: p.active ? 0 : 1 })}>{p.active ? "O'chirish" : 'Yoqish'}</button>
      <button className="btn sm alt" aria-label="Paketni butunlay o'chirish" onClick={() => confirm("Paket butunlay o'chirilsinmi?") && ad('/donat/delete', { id: p.id }).then(load)}>✕</button></span>
  </div>);
}
function DonatTab({ setMsg }: { setMsg: (m: string) => void }) {
  const [games, setGames] = useState<any[]>([]), [f, setF] = useState<Record<string, { t: string; p: string }>>({});
  const [st, setSt] = useState<any>(null), [tok, setTok] = useState(''), [q, setQ] = useState<Record<string, string>>({}), [res, setRes] = useState<Record<string, any[]>>({}), [sv, setSv] = useState<Record<string, string>>({}), [busy, setBusy] = useState('');
  const load = () => { ad('/donat').then(setGames).catch(e => setMsg(e.message)); ad('/gd/status').then(x => { setSt(x); setSv({ donatFirstPct: String(x.first), donatFirstMax: String(x.firstMax), donatMarkup: String(x.markup), rateUSD: String(x.rates.USD), rateEUR: String(x.rates.EUR), rateRUB: String(x.rates.RUB), rateKZT: String(x.rates.KZT) }); }).catch(() => {}); };
  useEffect(() => { load(); }, []);
  const add = async (g: any) => { const x = f[g.slug]; try { await ad('/donat', { game: g.slug, title: x?.t, price: Number(x?.p) }); setF({ ...f, [g.slug]: { t: '', p: '' } }); setMsg(''); load(); } catch (e: any) { setMsg(e.message); } };
  const search = async (g: any) => { setBusy(g.slug); try { setRes({ ...res, [g.slug]: await ad('/gd/search?q=' + encodeURIComponent(q[g.slug] || g.name)) }); setMsg(''); } catch (e: any) { setMsg(e.message); } finally { setBusy(''); } };
  const addAuto = async (g: any, r: any) => { try { await ad('/gd/add', { game: g.slug, offerId: r.offerId, title: r.name, cost: r.price, cur: r.currency, needsServer: r.needsServer }); setMsg(''); load(); } catch (e: any) { setMsg(e.message); } };
  const saveSet = async () => { try { await ad('/settings', Object.fromEntries(Object.entries(sv).map(([k, v]) => [k, Number(v)]))); setMsg(''); alert('Saqlandi'); load(); } catch (e: any) { setMsg(e.message); } };
  return (<>
    <div className="card-a" style={{ marginBottom: 12 }}>
      <b>GamesDrop (avtomatik yetkazish)</b>
      {st?.enabled ? <p className="muted" style={{ margin: '6px 0' }}>Ulangan (…{st.tokenTail}) · balans: <b>{st.balance ? `${st.balance.balance} ${st.balance.currency?.code}` : st.error || '—'}</b></p> : <p className="muted" style={{ margin: '6px 0' }}>Ulanmagan. gamesdrop.io da do'kon (store) yarating, token oling va shu yerga qo'ying. Token faqat serverda saqlanadi.</p>}
      <span style={{ display: 'flex', gap: 6 }}><input style={{ flex: 1, minWidth: 0 }} type="password" autoComplete="off" placeholder="GamesDrop token…" value={tok} onChange={e => setTok(e.target.value)} /><button className="btn sm" disabled={tok.length < 16} onClick={async () => { try { await ad('/gd/token', { token: tok }); setTok(''); setMsg(''); load(); } catch (e: any) { setMsg(e.message); } }}>Saqlash</button></span>
      <p className="muted" style={{ margin: '10px 0 4px' }}>Narx = tannarx × kurs × (1 + ustama%). Kurs Markaziy bankdan o'zi yangilanadi. Qimmatroqqa olsangiz, o'z kursingizni yozing: kattasi ishlatiladi. 0 = faqat bank kursi.{st?.bank?.USD > 0 && ` Hozir bankda: 1 $ = ${st.bank.USD}, 1 € = ${st.bank.EUR}, 1 ₽ = ${st.bank.RUB}, 1 ₸ = ${st.bank.KZT} so'm.`}</p>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5,1fr)', gap: 6 }}>{[['donatMarkup', 'Ustama %'], ['rateUSD', 'USD'], ['rateEUR', 'EUR'], ['rateRUB', 'RUB'], ['rateKZT', 'KZT']].map(([k, n]) => <label key={k} className="muted" style={{ fontSize: 11 }}>{n}<input style={{ width: '100%' }} inputMode="numeric" value={sv[k] ?? ''} onChange={e => setSv({ ...sv, [k]: e.target.value.replace(/\D/g, '') })} /></label>)}</div>
      <p className="muted" style={{ margin: '10px 0 4px' }}>Birinchi donatga chegirma: har mijoz va har o'yin ID'siga bir marta. «Eng ko'pi» katta paketda minus bo'lishdan saqlaydi. 0% = o'chiq.</p>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>{[['donatFirstPct', 'Chegirma %'], ['donatFirstMax', "Eng ko'pi, so'm"]].map(([k, n]) => <label key={k} className="muted" style={{ fontSize: 11 }}>{n}<input style={{ width: '100%' }} inputMode="numeric" value={sv[k] ?? ''} onChange={e => setSv({ ...sv, [k]: e.target.value.replace(/\D/g, '') })} /></label>)}</div>
      <button className="btn sm" style={{ marginTop: 8 }} onClick={saveSet}>Saqlash</button>
    </div>
    <div className="card-a muted" style={{ marginBottom: 12 }}>Buyurtma tushsa, bot sizga ID va paketni yuboradi. Olib berib, «Berdim» ni bosing. Bera olmasangiz «Qaytarish» mijozning pulini qaytaradi. Narx mijozga darhol o'zgaradi.</div>
    {games.map(g => <div className="card-a" key={g.slug} style={{ marginBottom: 10 }}>
      <b>{g.name}</b> <span className="muted">({g.cur}) · {g.packs.length} ta paket</span>
      {g.packs.map((p: any) => <PackRow key={p.id + ':' + p.price + ':' + p.price_pro + ':' + p.cost + p.title} p={p} load={load} setMsg={setMsg} />)}
      {st?.enabled && <><span style={{ display: 'flex', gap: 6, marginTop: 8 }}><input style={{ flex: 1, minWidth: 0 }} placeholder={'Qidirish: ' + g.name} value={q[g.slug] ?? ''} onChange={e => setQ({ ...q, [g.slug]: e.target.value })} /><button className="btn sm" disabled={busy === g.slug} onClick={() => search(g)}>{busy === g.slug ? '…' : "GamesDrop'dan qo'shish"}</button></span>
        {(res[g.slug] || []).slice(0, 40).map((r: any) => <div key={r.offerId} style={{ display: 'flex', gap: 8, alignItems: 'center', margin: '5px 0', fontSize: 13 }}><span style={{ flex: 1 }}>{r.product}: <b>{r.name}</b> <span className="muted">{r.price} {r.currency}{r.region ? ' · ' + r.region : ''}{r.inStock ? '' : ' · yo\'q'}</span></span><button className="btn sm" disabled={!r.inStock} onClick={() => addAuto(g, r)}>+</button></div>)}
        {res[g.slug] && res[g.slug].length === 0 && <p className="muted">Topilmadi</p>}</>}
      <span style={{ display: 'flex', gap: 6, marginTop: 8 }}><input style={{ flex: 1, minWidth: 0 }} placeholder={'Qo\'lda: 660 ' + g.cur} value={f[g.slug]?.t ?? ''} onChange={e => setF({ ...f, [g.slug]: { t: e.target.value, p: f[g.slug]?.p ?? '' } })} /><input style={{ width: 90 }} inputMode="numeric" placeholder="narx" value={f[g.slug]?.p ?? ''} onChange={e => setF({ ...f, [g.slug]: { t: f[g.slug]?.t ?? '', p: e.target.value.replace(/\D/g, '') } })} /><button className="btn sm" onClick={() => add(g)}>+</button></span>
    </div>)}
  </>);
}

function RestoreBox({ reload }: { reload: () => void }) {
  const [t, setT] = useState(''), [rep, setRep] = useState<string[]>([]), [busy, setBusy] = useState(false);
  const go = async () => { setBusy(true); try { const r = await ad('/rentals/restore', { text: t }); setRep(r.report); if (r.ok) reload(); } catch (e: any) { setRep([e.message]); } finally { setBusy(false); } };
  return (<details className="card-a" style={{ marginBottom: 12 }}><summary><b>Ijaralarni qo'lda tiklash (bir martalik)</b></summary>
    <p className="muted">Har qatorga: <code>@username e'lonID qolganKun</code>. Masalan: <code>@ali 12 5</code>. E'lon ID — «E'lonlar» bo'limidagi # raqam. Pul olinmaydi.</p>
    <textarea rows={6} style={{ width: '100%' }} value={t} onChange={e => setT(e.target.value)} placeholder={'@ali 12 5\n123456789 7 3'} />
    <button className="b sm" disabled={busy || !t.trim()} onClick={go}>Tiklash</button>
    {rep.map((x, i) => <div key={i} className="muted">{x}</div>)}
  </details>);
}

function PromoTab({ rows, reload, setMsg }: { rows: Row[]; reload: () => void; setMsg: (m: string) => void }) {
  const [f, setF] = useState({ code: '', amount: '', max_uses: '', per_user: '1', user_id: '', date: '', note: '' });
  const set = (k: string, v: string) => setF(s => ({ ...s, [k]: v }));
  const num = (k: 'amount' | 'max_uses' | 'per_user' | 'user_id') => <input inputMode="numeric" value={f[k]} onChange={e => set(k, e.target.value.replace(/\D/g, ''))} />;
  const create = async () => {
    try {
      const expires_at = f.date ? Math.floor(new Date(f.date + 'T23:59:59+05:00').getTime() / 1000) : 0;
      await ad('/promos', { code: f.code, amount: Number(f.amount), max_uses: Number(f.max_uses || 0), per_user: Number(f.per_user || 1), user_id: Number(f.user_id || 0), expires_at, note: f.note });
      setF({ code: '', amount: '', max_uses: '', per_user: '1', user_id: '', date: '', note: '' }); setMsg(''); reload();
    } catch (e: any) { setMsg(e.message); }
  };
  return (<>
    <div className="card-a" style={{ maxWidth: 460, marginBottom: 14 }}>
      <h3 style={{ margin: '0 0 8px' }}>Yangi promokod</h3>
      <Field label="Kod" hint="Bo'sh qoldirsangiz o'zi yaratadi (masalan IJK7M2PQ)"><input value={f.code} onChange={e => set('code', e.target.value.toUpperCase())} placeholder="YANGIYIL" /></Field>
      <Field label="Bonus (so'm)" hint="Foydalanuvchi balansiga tushadi (kartaga yechib bo'lmaydi, faqat ijaraga)">{num('amount')}</Field>
      <Field label="Jami necha marta ishlatiladi" hint="Hamma odamlar bo'yicha umumiy limit. 0 = cheksiz. Bir kishiga: 1">{num('max_uses')}</Field>
      <Field label="Bir odam necha marta" hint="Masalan 25 desangiz, bitta odam 25 marta ishlata oladi">{num('per_user')}</Field>
      <Field label="Faqat bitta odamga (Telegram ID)" hint="Bo'sh = hammaga ochiq">{num('user_id')}</Field>
      <Field label="Muddat (shu kunning oxirigacha)" hint="Bo'sh = muddatsiz"><input type="date" value={f.date} onChange={e => set('date', e.target.value)} /></Field>
      <Field label="Izoh (faqat siz uchun)"><input value={f.note} maxLength={80} onChange={e => set('note', e.target.value)} /></Field>
      <button className="b" disabled={!f.amount} onClick={create}>Yaratish</button>
    </div>
    <Table rows={rows} empty="Promokodlar yo'q" cols={[['Kod', r => <b className="copy" onClick={() => { navigator.clipboard?.writeText(r.code); setMsg('Kod nusxalandi'); }}>{r.code}</b>], ['Bonus', r => som(r.amount)], ['Ishlatildi', r => `${r.used}${r.max_uses ? ' / ' + r.max_uses : ''}`], ['Kishiga', r => r.user_id ? 'ID ' + r.user_id : r.per_user + ' marta'], ['Muddat', r => r.expires_at ? dt(r.expires_at) : '—'], ['Izoh', r => <span className="muted">{r.note}</span>],
      ['', r => <div className="acts"><B cls={r.active ? 'r' : ''} onClick={async () => { try { await ad(`/promos/${r.id}/toggle`, {}); reload(); } catch (e: any) { setMsg(e.message); } }}>{r.active ? "O'chirish" : 'Yoqish'}</B></div>]]} />
  </>);
}

const B = ({ children, cls = '', onClick }: { children: React.ReactNode; onClick: () => void; cls?: string }) => <button className={'b sm ' + cls} onClick={onClick}>{children}</button>;
function MaAccessBtn({ rid }: { rid: number }) {
  const [r, setR] = useState<any>(null), [busy, setBusy] = useState(false);
  const run = async () => { setBusy(true); setR(null); try { setR(await ad(`/rentals/${rid}/ma-access`, {})); } catch (e: any) { setR({ ok: false, reason: e.message }); } finally { setBusy(false); } };
  return (<div className="acts" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 4 }}>
    <B onClick={run}>{busy ? 'Tekshirilmoqda…' : 'Giftni qayta tekshirish'}</B>
    {r && <small className="muted">{r.status === 'rate_limited' ? "Marketapp hozir band, 5–10 daqiqadan keyin qayta sinab ko'ring" : r.display_error ? `⚠️ ${r.display_error}` : r.displayed ? '✅ Profilga chiqarildi' : r.reason ? `❌ ${r.reason}` : `Holat: ${r.status ?? '—'}`}</small>}
  </div>);
}

/** Clipboard that also works inside Telegram's in-app browser (falls back to a hidden textarea + execCommand). */
async function copyText(text: string): Promise<boolean> {
  try { if (navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(text); return true; } } catch { /* fall through */ }
  const ta = document.createElement('textarea');
  ta.value = text; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0;font-size:16px';
  document.body.appendChild(ta); ta.focus(); ta.select(); ta.setSelectionRange(0, text.length);
  let ok = false; try { ok = document.execCommand('copy'); } catch { ok = false; }
  document.body.removeChild(ta); return ok;
}

/* ---------- TON ---------- */
function PwModal({ title, warn, action, onClose, onDone, extra }: { title: string; warn: string; action: (pw: string) => Promise<any>; onClose: () => void; onDone: (r: any) => void; extra?: React.ReactNode }) {
  const [pw, setPw] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const go = async () => { setBusy(true); try { onDone(await action(pw)); } catch (e: any) { if (!hasAdminToken()) { setErr('Sessiya tugadi. Sahifa qayta yuklanadi, qaytadan kiring'); setTimeout(() => location.reload(), 1500); } else setErr(e.message); } finally { setBusy(false); } };
  return (<Modal title={title} onClose={onClose}>
    <p className="muted" style={{ marginBottom: 12 }}>{warn}</p>{extra}
    <Field label="Admin parolini qayta kiriting"><input type="password" value={pw} onChange={e => setPw(e.target.value)} autoFocus /></Field>
    {err && <p className="err">{err}</p>}
    <div className="a-modal-f"><button className="b g" onClick={onClose}>Bekor</button><button className="b" disabled={busy || !pw} onClick={go}>{busy ? 'Kuting…' : 'Davom etish'}</button></div>
  </Modal>);
}

function TonTab({ t, reload }: { t: Row; reload: () => void }) {
  const [addr, setAddr] = useState(''), [modal, setModal] = useState<'words' | 'reset' | 'out' | 'nft' | null>(null), [words, setWords] = useState<string[] | null>(null), [empty, setEmpty] = useState(false), [outTo, setOutTo] = useState(''), [nftA, setNftA] = useState(''), [copied, setCopied] = useState(false), [addrCopied, setAddrCopied] = useState(false);
  const call = async (b: Row) => { try { await ad('/ton/settings', b); reload(); } catch (e: any) { alert(e.message); } };
  if (t.enabled === undefined) return null;
  if (!t.enabled) return (<div className="card-a" style={{ maxWidth: 520 }}><h3>TON hamyon yoqilmagan</h3><p className="muted">Serverdagi <b>.env</b> fayliga <b>TON_ENABLED=1</b> qatorini qo'shing va dasturni qayta ishga tushiring.</p></div>);
  const dests: string[] = []; for (const l of t.log || []) { try { for (const m of JSON.parse(l.data).messages || []) if (!dests.includes(m.address)) dests.push(m.address); } catch { /* ignore */ } }
  const checks: [boolean, string][] = [[(t.balance ?? 0) >= 0.5, "Hamyonda kamida 0.5–1 TON bor (komissiya uchun)"], [!!(t.log || []).length || (t.whitelist || []).length > 0, "Sinov ijarasi o'tkazilgan (jurnalda yozuv bor)"], [(t.whitelist || []).length > 0, "Fragment manzili ruxsat ro'yxatida"], [!!t.autosign, 'Avto-imzo yoqilgan']];
  return (<div style={{ maxWidth: 640 }}>
    <div className="card-a"><h3>Qanday ishlaydi</h3>
      <ol className="guide-ol">
        <li><b>Hamyon yarating va zaxiralang.</b> Pastdagi «Zaxira so'zlarni ko'rsatish» ni bosib 24 so'zni qog'ozga yozing va Tonkeeper'ga (W5) kiriting. Shunda server o'chsa ham narsalaringizni olasiz. So'zlarni hech kimga va hech qayerga yubormang.</li>
        <li><b>Hamyonga 1–2 TON yuboring</b> (komissiya uchun). Avval 0.1 TON bilan manzilni sinab ko'ring.</li>
        <li><b>Usernameni hamyonga o'tkazing</b> (avval Telegram profilingizdan yeching). Avval <u>arzon</u> username bilan sinang.</li>
        <li><b>E'lonlar → yangi e'lon</b> va «Avtomatik ulash» belgisini qo'ying.</li>
        <li><b>Sinov:</b> boshqa hisobdan ijaraga olib, «Ulash» ni bajaring. Fragment so'ragan manzillar pastdagi <b>Jurnal</b>da chiqadi. Ishonsangiz «Ruxsat» → «Avto-imzo» ni yoqing.</li>
        <li><b>Tugagach:</b> ijara tugaganda sizga xabar keladi. Usernameni ijarachidan qaytarib oling va «Ijaralar»da «Qaytib oldim» ni bosing.</li>
      </ol></div>
    <div className="card-a" style={{ marginTop: 14 }}><h3>Tayyorlik</h3>{checks.map(([ok, n]) => <div key={n} className={'chk2' + (ok ? ' ok' : '')}><Icon n={ok ? 'check' : 'clock'} size={16} sw={2.4} /> {n}</div>)}</div>
    <div className="card-a" style={{ marginTop: 14 }}><h3>Hamyon manzili</h3><p className="muted">Ijaraga beriladigan username/NFT ni <b>shu manzilga</b> o'tkazing.</p>
      <input readOnly value={t.address || ''} onFocus={e => e.target.select()} /><button className="b" style={{ width: '100%', marginTop: 8 }} onClick={async () => { setAddrCopied(await copyText(t.address || '')); setTimeout(() => setAddrCopied(false), 3000); }}><Icon n="copy" size={15} /> {addrCopied ? 'Manzil nusxalandi ✓' : 'Manzilni nusxalash'}</button><p className="muted" style={{ marginTop: 8 }}>Balans: <b>{t.balance ?? '?'} TON</b> · Faol ulanishlar: <b>{t.sessions}</b></p>
      <div className="acts" style={{ marginTop: 10 }}><button className="b" onClick={() => setModal('words')}><Icon n="lock" size={15} /> Zaxira so'zlarni ko'rsatish</button><button className="b g" onClick={() => setModal('reset')}>Yangi hamyon yaratish</button><button className="b g" onClick={() => setModal('out')}>TON yechib olish</button><button className="b g" onClick={() => setModal('nft')}>Username/NFT chiqarish</button></div></div>
    <div className="card-a" style={{ marginTop: 14 }}><h3>Username himoyasi</h3><p className="muted">Har username alohida <b>qutida</b> turadi: ijarachi faqat o'zi olganini ko'radi. Ijara tugagach username yangi qutiga o'tadi. Qutilar Tonkeeper'da ko'rinmaydi, kaliti o'sha 24 so'z.</p>
      {(t.boxes || []).map((b: Row) => <div key={b.title} className={'chk2' + (b.state === 'ready' ? ' ok' : '')}><Icon n={b.state === 'ready' ? 'check' : 'clock'} size={16} sw={2.4} /> <b>{b.title}</b>&nbsp;· {b.state === 'moving' ? "ko'chirilmoqda" : b.used_by ? `ijara #${b.used_by}` : 'tayyor'}</div>)}
      {!(t.boxes || []).length && <p className="muted">Hali quti yo'q. Bo'sh turgan username'lar 1-2 daqiqada o'zi ko'chadi (hamyonda kamida 0.25 TON bo'lsin).</p>}
      <label className="chk"><input type="checkbox" checked={!!t.unameAuto} onChange={e => call({ unameAuto: e.target.checked })} /> Ijarada bo'lmagan username'larni profildan avtomatik olib, support akkauntga qo'yish</label></div>
    <div className="card-a" style={{ marginTop: 14 }}><h3>Xavfsizlik</h3>
      <label className="chk"><input type="checkbox" checked={!!t.autosign} onChange={e => call({ autosign: e.target.checked })} /> Avto-imzo yoqilgan (faqat ruxsat etilgan manzillarga)</label>
      <p className="muted">Avto-imzo faqat quyidagi <b>ruxsat ro'yxatidagi</b> manzillarga va 0.5 TON gacha summaga ishlaydi. Qolganlari rad etiladi va jurnalda ko'rinadi.</p>
      {(t.whitelist || []).map((a: string) => <div key={a} className="acts" style={{ margin: '6px 0' }}><code style={{ wordBreak: 'break-all' }}>{a}</code><B cls="r" onClick={() => call({ remove: a })}>Olib tashlash</B></div>)}
      {!(t.whitelist || []).length && <p className="muted">Ruxsat ro'yxati bo'sh.</p>}
      <div style={{ display: 'flex', gap: 8, marginTop: 8 }}><input value={addr} onChange={e => setAddr(e.target.value.trim())} placeholder="Manzil qo'shish" /><button className="b" onClick={() => { call({ allow: addr }); setAddr(''); }}>Qo'shish</button></div></div>
    <div className="card-a" style={{ marginTop: 14 }}><h3>Jurnal</h3>{(t.log || []).length > 0 && <button className="b g" style={{ marginBottom: 8 }} onClick={async () => { if (confirm("Jurnalni butunlay tozalaysizmi?")) { try { await ad('/ton/log/clear', {}); reload(); } catch (e: any) { alert(e.message); } } }}>Jurnalni tozalash</button>}
      {dests.length > 0 && <><p className="muted">Fragment so'ragan manzillar. Ishonchli bo'lsa «Ruxsat» bosing:</p>{dests.map(a => <div key={a} className="acts" style={{ margin: '6px 0' }}><code style={{ wordBreak: 'break-all' }}>{a}</code>{!(t.whitelist || []).includes(a) && <B onClick={() => call({ allow: a })}>Ruxsat</B>}</div>)}</>}
      {(t.log || []).map((l: Row) => <div key={l.id} className="muted" style={{ padding: '6px 0', borderTop: '1px solid #ffffff14', wordBreak: 'break-all' }}><b>#{l.rental_id ?? '–'} {l.kind}</b> · {l.status} · {dt(l.created_at)}{l.listing_title && <> · {l.listing_title}</>}{l.renter_id && <> · {l.renter_name} {l.renter_username ? '@' + l.renter_username : ''} (ID {l.renter_id})</>}<br /><small>{l.data}</small></div>)}
      {!(t.log || []).length && <p className="muted">Hali hech narsa yo'q.</p>}</div>
    {modal === 'words' && <PwModal title="Zaxira so'zlar" warn="Bu 24 so'z hamyonning kaliti. Atrofda hech kim ko'rmayotganiga ishoning, qog'ozga yozing. Ekranni suratga olmang va hech kimga yubormang." action={pw => ad('/ton/words', { password: pw })} onClose={() => setModal(null)} onDone={r => { setWords(r.words); setModal(null); }} />}
    {words && <Modal title="24 ta so'z" onClose={() => setWords(null)}><textarea className="wordline" readOnly rows={4} value={words.join(' ')} onFocus={e => { e.target.select(); e.target.setSelectionRange(0, 9999); }} />
      <button className="b" style={{ width: '100%', margin: '10px 0 14px' }} onClick={async () => { const ok = await copyText(words.join(' ')); setCopied(ok); if (ok) setTimeout(() => copyText(' '), 60_000); else alert("Avtomatik nusxalanmadi. Yuqoridagi maydonni bosib turing → «Hammasini tanlash» → «Nusxa olish»."); }}><Icon n="copy" size={15} /> {copied ? "Nusxalandi ✓ (1 daqiqadan so'ng tozalanadi)" : "Hammasini nusxalash"}</button><div className="wordgrid">{words.map((w, i) => <div key={i}><small>{i + 1}</small>{w}</div>)}</div><p className="muted" style={{ marginTop: 12 }}>Tonkeeper → hamyon qo'shish → «Mavjud hamyon» → birinchi maydonga <b>qo'ying</b> (hammasi o'zi taqsimlanadi) → versiya <b>W5</b>. Tugagach «Yopish» ni bosing.</p><div className="a-modal-f"><button className="b" onClick={() => { setWords(null); setCopied(false); }}>Yopish</button></div></Modal>}
    {modal === 'nft' && <PwModal title="Username/NFT chiqarish" warn="Hamyondagi bitta username/NFT ni siz yozgan manzilga o'tkazadi. Gaz uchun hamyonda kamida 0.06 TON qoldiring: avval NFT ni chiqaring, TON ni oxirida yeching." extra={<><Field label="Username (@nomi) yoki NFT manzili"><input value={nftA} onChange={e => setNftA(e.target.value.trim())} placeholder="@username yoki EQ…" /></Field><Field label="Qabul qiluvchi manzil"><input value={outTo} onChange={e => setOutTo(e.target.value.trim())} placeholder="UQ…" /></Field></>} action={pw => ad('/ton/nft', { password: pw, nft: nftA, to: outTo })} onClose={() => setModal(null)} onDone={() => { setModal(null); setNftA(''); setOutTo(''); alert('Yuborildi. Bir necha daqiqada tushadi.'); reload(); }} />}
    {modal === 'out' && <PwModal title="TON yechib olish" warn="Hamyondagi barcha TON siz yozgan manzilga yuboriladi. Manzilni diqqat bilan tekshiring. Username/NFT bu yerdan chiqmaydi." extra={<Field label="Qabul qiluvchi manzil"><input value={outTo} onChange={e => setOutTo(e.target.value.trim())} placeholder="UQ…" /></Field>} action={pw => ad('/ton/withdraw', { password: pw, to: outTo })} onClose={() => setModal(null)} onDone={() => { setModal(null); setOutTo(''); alert('Yuborildi. Bir necha soniyada tushadi.'); reload(); }} />}
    {modal === 'reset' && <PwModal title="Yangi hamyon yaratish" warn="Eski hamyon o'chadi va yangi manzil beriladi. Eski hamyonda TON yoki username/NFT bo'lsa, ular yo'qolishi mumkin: avval ularni chiqarib oling." extra={<label className="chk" style={{ marginBottom: 12 }}><input type="checkbox" checked={empty} onChange={e => setEmpty(e.target.checked)} /> Eski hamyonda username/NFT yo'q</label>} action={pw => ad('/ton/reset', { password: pw, confirmEmpty: empty })} onClose={() => setModal(null)} onDone={() => { setModal(null); setEmpty(false); reload(); }} />}
  </div>);
}

/* ---------- AI yordamchi ---------- */
function AiBox({ toast }: { toast: (t: string) => void }) {
  const [s, setS] = useState<any>(null), [key, setKey] = useState(''), [open, setOpen] = useState(false), [extra, setExtra] = useState(''), [voices, setVoices] = useState<{ id: string; name: string; mine?: boolean }[]>([]), [q, setQ] = useState(''), [a, setA] = useState(''), [busy, setBusy] = useState(false), [models, setModels] = useState<string[]>([]), [llm, setLlm] = useState({ llmUrl: '', llmModel: '', llmKey: '' });
  const load = useCallback(() => ad<any>('/ai').then(r => { setS(r); setExtra(r.extra); setLlm({ llmUrl: r.llmUrl, llmModel: r.llmModel, llmKey: '' }); if (!r.canChat) setOpen(true); }).catch(() => {}), []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { if (open && s?.hasKey) ad<any[]>('/ai/voices').then(v => setVoices([...v].sort((a, b) => Number(!!b.mine) - Number(!!a.mine)))).catch(() => {}); }, [open, s?.hasKey]);
  const save = async (b: any, t = 'Saqlandi') => { try { await ad('/ai', b); toast(t); load(); } catch (e: any) { toast(e.message); } };
  const test = async () => { setBusy(true); setA(''); try { setA((await ad<any>('/ai/test', { q })).text); } catch (e: any) { setA('❌ ' + e.message); } finally { setBusy(false); } };
  const call = async () => { setBusy(true); toast('Telefon qilinyapti…'); try { await ad('/ai/call', {}); } catch (e: any) { toast(e.message); } finally { setBusy(false); } };
  if (!s) return null;
  return (<div className="card-a" style={{ marginBottom: 14 }}>
    <h3 style={{ cursor: 'pointer' }} onClick={() => setOpen(!open)}>🤖 AI yordamchi: {!s.canChat ? 'kalit kerak' : s.on ? 'ishlayapti ✅' : "o'chiq"} {open ? '▴' : '▾'}</h3>
    <p className="muted">Bugun {s.today} ta javob{s.err && <> · <span style={{ color: 'var(--red)' }}>oxirgi xato: {s.err}</span></>}</p>
    {open && <>
      <Field label={'VoiceLab API kaliti' + (s.hasKey ? ` (ulangan …${s.tail})` : ' (vlk_… bilan boshlanadi)')}><div style={{ display: 'flex', gap: 8 }}><input style={{ flex: 1 }} type="password" autoComplete="off" value={key} onChange={e => setKey(e.target.value.trim())} placeholder="vlk_…" /><button className="b" disabled={key.length < 16} onClick={() => { save({ key }, 'Kalit saqlandi'); setKey(''); }}>Saqlash</button></div></Field>
      <label className="chk"><input type="checkbox" checked={!!s.on} onChange={e => save({ on: e.target.checked })} /> AI mijozlarga javob bersin</label>
      <label className="chk"><input type="checkbox" checked={!!s.voice} onChange={e => save({ voice: e.target.checked })} /> Botga ovozli xabar kelsa, ovoz bilan javob bersin</label>
      {voices.length > 0 && <Field label="Ovozi"><select value={s.voiceId} onChange={e => save({ voiceId: e.target.value })}><option value="">Avtomatik</option>{voices.map(v => <option key={v.id} value={v.id}>{v.mine ? '⭐ Mening ovozim: ' : ''}{v.name}</option>)}</select></Field>}
      <div className="note" style={{ margin: '12px 0' }}>
        <b>👤 Support akkaunt: {s.acc.online ? `${s.acc.name}${s.acc.username ? ' @' + s.acc.username : ''} ✅` : 'ulanmagan'}</b>
        {s.acc.online ? <>
          <div className="muted">Akkauntda {s.acc.stars} ⭐</div>
          <label className="chk"><input type="checkbox" checked={!!s.accGift} onChange={e => save({ accGift: e.target.checked })} /> Sovg'alar shu akkauntdan ketsin (Stars tugasa botdan ketadi)</label>
          <label className="chk"><input type="checkbox" checked={!!s.accRing} onChange={e => save({ accRing: e.target.checked })} /> Mijoz admin chaqirsa, menga telefon qilsin</label>
          <label className="chk"><input type="checkbox" checked={!!s.cust} onChange={e => save({ cust: e.target.checked })} /> Mijozlar telefon qilsa, AI gaplashsin</label>
          <label className="chk"><input type="checkbox" checked={!!s.chek} onChange={e => save({ chek: e.target.checked })} /> Chekni AI tekshirsin: pul kartaga tushgan bo'lsa, balansga o'zi qo'shsin ({som(s.chekMax)} gacha)</label>
          <label className="chk"><input type="checkbox" checked={!!s.chekOther} onChange={e => save({ chekOther: e.target.checked })} /> Shu kartaga VPN bot ham pul oladi</label>
          {!s.chekSafe && <p style={{ margin: '4px 0', color: '#ffd98a' }}>⏸ VPN bot hali ulanmagan, shuning uchun cheklar o'zi tasdiqlanmaydi, sizga keladi.</p>}
          <p className="muted" style={{ margin: '4px 0' }}>{s.cardAt ? `✅ Humo kirimi ko'rinyapti, oxirgisi: ${dt(s.cardAt)}` : "⚠️ Humo kirimi hali ko'rinmadi. Support akkauntdagi Humo botga xabar kelsa, shu yerda chiqadi. Ungacha cheklarni o'zingiz tasdiqlaysiz."}</p>
          <button className="b" disabled={busy} onClick={call}>📞 Menga telefon qil (sinov)</button>
          {s.lat && <div className="muted" style={{ marginTop: 6 }}>Oxirgi javob tezligi: {s.lat}</div>}
        </> : <div className="muted">Serverda bir marta: bash /opt/ijaragaol-src/ijaragaol/deploy/akkaunt.sh</div>}
      </div>
      <label className="chk"><input type="checkbox" checked={!!s.act} onChange={e => save({ act: e.target.checked })} /> Mening buyruqlarimni bajarsin (faqat admin; pul va narxda tasdiq so'raydi)</label>
      <details style={{ margin: '12px 0' }}><summary>📣 Guruhlarda reklama ({s.groups.filter((g: any) => g.ads).length} ta yoqilgan)</summary>
        <p className="muted">Support akkauntga guruh havolasini tashlab «qo'shil» deng, guruh shu yerda chiqadi. Faqat reklamaga ruxsat berilgan guruhlarni yoqing. Har 5 daqiqada ko'pi bilan 3 ta guruhga ketadi.</p>
        {s.groups.map((g: any) => <label key={g.id} className="chk"><input type="checkbox" checked={!!g.ads} onChange={e => save({ group: g.id, ads: e.target.checked })} /> {g.title} <span className="muted">· {g.sent} marta{g.err ? ' · ' + g.err : ''}</span></label>)}
        {!s.groups.length && <p className="muted">Hali guruh yo'q (yangilanishi 10 daqiqagacha).</p>}
        <Field label="Bitta guruhga necha daqiqada bir marta (eng kami 5; 30 dan kami akkaunt uchun xavfliroq)"><input type="number" min={5} defaultValue={s.adGap} onBlur={e => { if (Number(e.target.value) !== s.adGap) save({ adGap: Number(e.target.value) }); }} /></Field>
        {s.adPosts.length > 0 ? <div className="acts" style={{ margin: '6px 0' }}><span>Kanaldan forvard: {s.adPosts.map((p: any) => '#' + p.post).join(', ')} (matn o'rniga shu ketadi)</span><B cls="r" onClick={() => save({ adPostsClear: true }, "Endi oddiy matn ketadi")}>Olib tashlash</B></div> : <p className="muted">Kanal postini reklama qilish: uni support akkauntga forvard qilib, «ha» deng.</p>}
        <Field label="Reklama matni (bo'sh = tayyor matnlar: bot va konkurs navbat bilan)"><textarea rows={4} maxLength={2000} defaultValue={s.adText} onBlur={e => { if (e.target.value !== s.adText) save({ adText: e.target.value }); }} /></Field>
      </details>
      <details style={{ margin: '12px 0' }}><summary>📚 Bilimlar bazasi ({s.kb.length} ta o'zingiznikidan)</summary>
        <p className="muted">Mijoz shuni so'rasa, AI siz yozgandek javob beradi. Supportga «mijoz ... desa ... de» deb yozsangiz ham bo'ladi.</p>
        <form onSubmit={e => { e.preventDefault(); const f = e.currentTarget, d = new FormData(f); save({ kbQ: d.get('q'), kbA: d.get('a') }, "Qo'shildi"); f.reset(); }}>
          <Field label="Mijoz nima deb so'raydi"><input name="q" required maxLength={200} /></Field>
          <Field label="AI nima deb javob bersin"><textarea name="a" required rows={2} maxLength={800} /></Field>
          <button className="btn">Qo'shish</button>
        </form>
        {s.kb.map((m: any) => <div key={m.id} className="acts" style={{ margin: '6px 0' }}><span><b>{m.q}</b> → {m.a}</span><B cls="r" onClick={() => save({ kbDel: m.id }, "O'chirildi")}>O'chirish</B></div>)}
      </details>
      <details style={{ margin: '12px 0' }}><summary>🗿 So'kish so'zlari ({s.slang.split(',').length} ta)</summary>
        <p className="muted">AI faqat suhbatdosh o'zi so'kinib hazillashsa ishlatadi. So'zlarni vergul bilan yozing. Bo'sh qoldirsangiz tayyor ro'yxat qaytadi.</p>
        <textarea rows={7} maxLength={30000} defaultValue={s.slang} onBlur={e => { if (e.target.value !== s.slang) save({ slang: e.target.value }); }} />
      </details>
      <details style={{ margin: '12px 0' }}><summary>🧠 AI xotirasi ({s.mem.length} ta)</summary>
        <p className="muted">Support akkauntga «eslab qol: …» deb yozing.</p>
        {s.mem.map((m: any) => <div key={m.id} className="acts" style={{ margin: '6px 0' }}><span>{m.text}</span><B cls="r" onClick={() => save({ memDel: m.id }, "O'chirildi")}>O'chirish</B></div>)}
      </details>
      <label className="chk"><input type="checkbox" checked={!!s.watch} onChange={e => save({ watch: e.target.checked })} /> Muammo chiqsa (kutayotgan to'lov, buyurtma, zarar) menga yozsin</label>
      <details open={!s.canChat} style={{ margin: '12px 0' }}><summary>Boshqa AI ulash {s.llmUrl ? `(ulangan: ${s.llmModel})` : '(ixtiyoriy)'}</summary>
        <p className="muted">Sotib olgan AI'ngizda API bo'lsa (manzil, kalit, model nomi) shu yerga yozing. Ovoz baribir VoiceLab'dan. O'chirish: manzilni bo'shatib saqlang.</p>
        <Field label="Manzil (base URL)"><input value={llm.llmUrl} onChange={e => setLlm({ ...llm, llmUrl: e.target.value.trim() })} placeholder="https://…/v1" /></Field>
        <Field label={'API kalit' + (s.llmTail ? ` (…${s.llmTail})` : '')}><input type="password" autoComplete="off" value={llm.llmKey} onChange={e => setLlm({ ...llm, llmKey: e.target.value.trim() })} /></Field>
        <Field label="Model">{models.length ? <select value={llm.llmModel} onChange={e => setLlm({ ...llm, llmModel: e.target.value })}><option value="">Tanlang…</option>{models.map(m => <option key={m}>{m}</option>)}</select> : <input value={llm.llmModel} onChange={e => setLlm({ ...llm, llmModel: e.target.value.trim() })} />}</Field>
        <button className="b g" style={{ marginRight: 8 }} onClick={async () => { try { const m = (await ad<any>('/ai/models', llm)).models; setModels(m); toast(m.length ? `${m.length} ta model topildi` : "Ro'yxat bo'sh, nomini qo'lda yozing"); } catch (e: any) { toast(e.message); } }}>Modellarni ko'rsat</button>
        <button className="b" onClick={() => save(llm, llm.llmUrl ? 'Tekshirildi va ulandi' : "O'chirildi")}>Tekshirib saqlash</button>
      </details>
      <Field label="AI bilishi kerak bo'lgan qo'shimcha ma'lumot (parol va kalit yozmang)"><textarea rows={4} maxLength={4000} value={extra} onChange={e => setExtra(e.target.value)} placeholder="Masalan: admin ish vaqti 9:00–23:00" /></Field>
      <button className="b" onClick={() => save({ extra })}>Ma'lumotni saqlash</button>
      <Field label="Sinab ko'rish"><div style={{ display: 'flex', gap: 8 }}><input style={{ flex: 1 }} value={q} onChange={e => setQ(e.target.value)} placeholder="Gift qanday olaman?" /><button className="b" disabled={busy || !s.canChat} onClick={test}>{busy ? '…' : "So'rash"}</button></div></Field>
      {a && <div className="note">{a}</div>}
    </>}
  </div>);
}

/* ---------- Chat with users ---------- */
function ChatAdmin({ threads, reload, toast }: { threads: Row[]; reload: () => void; toast: (t: string) => void }) {
  const [sel, setSel] = useState<Row | null>(null);
  useEffect(() => { const t = setInterval(reload, 5000); return () => clearInterval(t); }, [reload]);
  const load = useCallback(() => ad<ChatData>('/chat/' + sel!.id), [sel]);
  const send = useCallback((p: any) => ad<ChatData>('/chat/' + sel!.id, p), [sel]);
  if (sel) return (<><button className="btn sm alt" onClick={() => { setSel(null); reload(); }}>← Orqaga</button>
    <ChatView key={sel.id} load={load} send={send} mine={(m: Msg) => !!m.from_admin} toast={toast} online title={`${sel.first_name}${sel.username ? ' @' + sel.username : ''}`} /></>);
  const note = (r: Row) => r.kind === 'text' ? r.body : ({ image: '📷 Rasm', voice: '🎤 Ovozli xabar', video: '🎥 Video' } as Row)[r.kind];
  if (!threads.length) return <><AiBox toast={toast} /><div className="empty-a"><Icon n="chat" size={28} sw={1.5} /><span>Hozircha xabarlar yo'q</span></div></>;
  return (<><AiBox toast={toast} /><div className="tlist">{threads.map(r => (
    <button key={r.id} className="trow" onClick={() => setSel(r)}>
      <div className="cava sm">{r.photo_url ? <img src={r.photo_url} alt="" /> : <span>{String(r.first_name || '?')[0]}</span>}</div>
      <div className="tmid"><b>{r.first_name} {r.username && <span className="muted">@{r.username}</span>}</b>
        <small>{r.calling ? '🔔 Sizni chaqiryapti · ' : ''}{r.from_admin ? (r.ai ? '🤖 ' : 'Siz: ') : ''}{String(note(r) || '').slice(0, 70)}</small></div>
      <div className="tright"><small>{dt(r.created_at)}</small>{r.unread > 0 && <i className="cnt2">{r.unread}</i>}</div>
    </button>))}</div></>);
}

/* ---------- Shell ---------- */
const MAIN = ['home', 'rentals', 'topups', 'analytics'];
function alertNew(n: number) {
  try { navigator.vibrate?.([200, 100, 200, 100, 300]); } catch { /* ignore */ }
  try {
    const C = window.AudioContext || (window as any).webkitAudioContext, c = new C();
    [660, 880, 1100].forEach((f, i) => { const o = c.createOscillator(), g = c.createGain(); o.frequency.value = f; o.connect(g); g.connect(c.destination); const t = c.currentTime + i * 0.18; g.gain.setValueAtTime(0.25, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.16); o.start(t); o.stop(t + 0.17); });
  } catch { /* autoplay blocked */ }
  void n;
}

export default function Admin() {
  const [authed, setAuthed] = useState(hasAdminToken()), [focus, setFocus] = useState(''), [tab, setTab] = useState(() => new URLSearchParams(location.search).get('tab') === 'services' ? 'services' : 'home'), [more, setMore] = useState(false), [stats, setStats] = useState<Row | null>(null);
  const [data, setData] = useState<Row[]>([]), [an, setAn] = useState<Row | null>(null), [rf, setRf] = useState(''), [rq, setRq] = useState(''), [uid, setUid] = useState<number | null>(() => Number(new URLSearchParams(location.search).get('user')) || null), [msg, setMsg] = useState(''), [search, setSearch] = useState(''), [usort, setUsort] = useState('new'), [ust, setUst] = useState<Row | null>(null), [settings, setSettings] = useState<Row>({});

  const load = useCallback(async () => {
    try {
      setStats(await ad('/stats'));
      if (tab === 'settings') setSettings(await ad('/settings'));
      else if (tab === 'ton') setSettings(await ad('/ton'));
      else if (tab === 'analytics' || tab === 'home') setAn(await ad('/analytics'));
      else if (tab !== 'broadcast' && tab !== 'later' && tab !== 'ads' && tab !== 'donat' && tab !== 'services') { if (tab === 'users') setUst(await ad('/user-stats')); setData(await ad(tab === 'users' ? `/users?search=${encodeURIComponent(search)}&sort=${usort}` : '/' + tab)); }
      setMsg('');
    } catch (e: any) { if (!hasAdminToken()) setAuthed(false); else setMsg(e.message); }
  }, [tab, search, usort]);
  useEffect(() => { if (authed) load(); }, [authed, load]);
  const [fresh, setFresh] = useState(''), seenNew = useRef<number | null>(null), loadRef = useRef(load);
  loadRef.current = tab === 'settings' ? async () => {} : load; // sozlamalarda yozilayotgan qiymatlar ustidan qayta yuklamaymiz
  useEffect(() => {
    if (!authed) return;
    const t = setInterval(async () => {
      try {
        const st = await ad('/marketapp/status');
        const at = st?.lastAdded?.at ?? 0;
        if (seenNew.current !== null && at > seenNew.current) { setFresh(`${st.lastAdded.n} ta yangi narsa qo'shildi`); alertNew(st.lastAdded.n); loadRef.current(); }
        seenNew.current = at;
      } catch { /* ignore */ }
    }, 15000);
    return () => clearInterval(t);
  }, [authed]);
  if (!authed) return <Login onOk={() => setAuthed(true)} />;

  const act = (path: string, body: unknown = {}, confirmMsg?: string) => async () => {
    if (confirmMsg && !confirm(confirmMsg)) return;
    try { await ad(path, body); await load(); } catch (e: any) { setMsg(e.message); }
  };
  const go = (t: string) => { setFocus(''); setData([]); setTab(t); setMore(false); window.scrollTo(0, 0); };

  const tabs: [string, string, IconName, number?][] = [['home', 'Bosh sahifa', 'dash'], ['chat', 'Chat', 'chat', stats?.unreadChat], ['topups', "To'ldirishlar", 'wallet', stats?.pendingTopups], ['withdrawals', 'Yechish', 'wallet', stats?.pendingWithdrawals], ['later', "Keyin to'laysiz", 'wallet'], ['promos', 'Promokod', 'gift'], ['buy', 'Sotib olish', 'market'], ['services', 'Xizmatlar', 'gift', stats?.pendingOrders], ['marketapp', 'Marketapp', 'market'], ['rentals', 'Ijaralar', 'clock', stats?.pendingDelivery], ['sales', 'Hisobot', 'wallet'], ['margin', 'Foyda tekshiruvi', 'trend'], ['analytics', 'Tahlil', 'trend'], ['broadcast', 'Xabar', 'rocket'], ['listings', "E'lonlar", 'tag'], ['banners', 'Bannerlar', 'banner'], ['ton', 'TON hamyon', 'lock'], ['ads', 'Reklama kanallari', 'rocket'], ['donat', 'Donat (o\'yinlar)', 'gift'], ['users', 'Foydalanuvchilar', 'users'], ['settings', 'Sozlamalar', 'settings']];
  return (<div className="adm">
    {fresh && <div className="freshtoast" onClick={() => setFresh('')}><span className="nti"><Icon n="sparkles" size={18} sw={2} /></span><b>{fresh}</b></div>}
    <header className="ah"><div className="brand"><img src="/logo-192.png" alt="" /><div><b>IjaragaOl</b><small>Boshqaruv paneli</small></div></div>
      <div><button className="ib" onClick={load} title="Yangilash"><Icon n="refresh" size={18} /></button><button className="ib" onClick={() => { setAdminToken(''); setAuthed(false); }} title="Chiqish"><Icon n="logout" size={18} /></button></div></header>
    <h2 className="ptitle">{tabs.find(t => t[0] === tab)?.[1]}</h2>
    {msg && <p className="err" style={{ margin: '10px 0' }}>{msg}</p>}
    <main className="am" key={tab}>
      {tab === 'home' && stats && <>
        {an && <div className="kpis" style={{ marginBottom: 14 }}>{[['Bugun sof foyda', som(an.periods.today.income)], ['Bugun savdolar', an.periods.today.sales + ' ta'], ['7 kun foyda', som(an.periods.d7.income)], ['Prognoz (7 kun)', som(an.forecast.income7)]].map(([k, v]) => <div className="kpi" key={k}><small>{k}</small><b>{v}</b></div>)}</div>}
        <Dashboard stats={stats} go={go} /></>}
      {tab === 'sales' && <Sales />}
      {tab === 'analytics' && <Analytics an={an} />}
      {tab === 'broadcast' && <Broadcast />}

      {tab === 'topups' && <Table rows={data} empty="To'lov so'rovlari yo'q" cols={[['#', r => r.id], ['Kim', r => <a style={{ cursor: 'pointer' }} onClick={() => setUid(r.user_id)}>{r.first_name} {r.username && <span className="muted">@{r.username}</span>}</a>], ['Summa', r => <b>{som(r.amount)}</b>], ["Yo'li", r => r.provider === 'ton' ? `💎 ${r.note}` : r.provider === 'admin' ? `👤 ${r.note || 'Admin'}` : '💳 Karta'], ['Holat', r => <Badge s={r.status} />], ['Vaqt', r => dt(r.created_at)],
        ['', r => r.status === 'pending' && r.provider !== 'ton' && <div className="acts">{r.provider === 'chek' && <a className="btn sm alt" href={String(r.note).replace('chek:', '')} target="_blank" rel="noreferrer">🇷🇺 Chek</a>}<B onClick={r.provider === 'chek' ? async () => { const v = prompt(`${r.first_name}: kartangizga aslida necha so'm tushdi? Balansiga shuncha qo'shiladi.`, String(r.amount)); if (v === null) return; const got = Number(v.replace(/\D/g, '')); if (!got) { alert('Summani yozing'); return; } await act(`/topups/${r.id}/approve`, { got })(); } : act(`/topups/${r.id}/approve`, {}, `${som(r.amount)} ni ${r.first_name} balansiga qo'shilsinmi? To'lov kelganini tekshirdingizmi?`)}><Icon n="check" size={14} sw={2.4} /> Tasdiqlash</B><B cls="r" onClick={act(`/topups/${r.id}/reject`)}>Rad</B></div>]]} />}

      {tab === 'buy' && <BuyTab />}
      {tab === 'services' && <ServicesTab />}
      {tab === 'marketapp' && <MarketappTab />}
      {tab === 'later' && <LaterTab setMsg={setMsg} />}
      {tab === 'ads' && <AdsTab setMsg={setMsg} />}
      {tab === 'donat' && <DonatTab setMsg={setMsg} />}
      {tab === 'promos' && <PromoTab rows={data} reload={load} setMsg={setMsg} />}

      {tab === 'withdrawals' && <Table rows={data} empty="Yechish so'rovlari yo'q" cols={[['#', r => r.id], ['Kim', r => <>{r.first_name} {r.username && <span className="muted">@{r.username}</span>}</>], ['Summa', r => <b>{som(r.amount)}</b>], ['Karta', r => <b className="copy" onClick={() => { navigator.clipboard?.writeText(r.card); setMsg('Karta nusxalandi'); }}>{r.card.replace(/(.{4})/g, '$1 ').trim()}</b>], ['Holat', r => <Badge s={r.status} />], ['Vaqt', r => dt(r.created_at)],
        ['', r => r.status === 'pending' && <div className="acts"><B onClick={act(`/withdrawals/${r.id}/paid`, {}, `${som(r.amount)} ni kartaga qo'lda o'tkazdingizmi?`)}><Icon n="check" size={14} sw={2.4} /> To'landi</B><B cls="r" onClick={act(`/withdrawals/${r.id}/reject`, {}, "Rad etilsa pul foydalanuvchi balansiga qaytadi. Davom etasizmi?")}>Rad</B></div>]]} />}

      {tab === 'rentals' && <PlaceHelpBox />}
      {tab === 'rentals' && <>
        <RestoreBox reload={load} />
        <div className="bar"><label className="sbox"><Icon n="search" size={16} /><input placeholder="Narsa yoki ism" value={rq} onChange={e => setRq(e.target.value)} /></label><button className="b sm g" onClick={() => downloadCsv('ijaralar', ['ID', 'Narsa', 'Ijarachi', 'Egasi', 'Kun', 'Jami', 'Holat', 'Yaratilgan'], data.map(r => [r.id, r.title, r.renter_name, r.owner_name, r.days, r.total, RENTAL_LABEL[r.status], dt(r.created_at)]))}>CSV</button></div>
        <div className="seg">{[['', 'Hammasi'], ['pending', 'Topshirilmagan'], ['active', 'Ijarada'], ['ended', 'Tugagan'], ['returned', 'Qaytarilgan'], ['cancelled', 'Bekor']].map(([k, n]) => <button key={k} className={rf === k ? 'on' : ''} onClick={() => setRf(k)}>{n}</button>)}</div>
        <Table rows={data.filter(r => (!rf || r.status === rf) && (!rq || (r.title + ' ' + r.renter_name + ' ' + r.owner_name).toLowerCase().includes(rq.toLowerCase())))} empty="Ijaralar yo'q" cols={[['#', r => r.id], ['Narsa', r => <b>{r.title}</b>], ['Ijarachi', r => r.renter_name], ['Egasi', r => r.owner_name], ['Kun', r => r.days], ['Jami', r => <>{som(r.total)}{r.deposit > 0 && <small className="muted"> (garov {som(r.deposit)})</small>}</>], ['Holat', r => <Badge s={r.status} text={RENTAL_LABEL[r.status]} />], ['Tugaydi', r => dt(r.ends_at)],
        ['', r => <div className="acts">{r.status === 'pending' && <><B onClick={act(`/rentals/${r.id}/delivered`)}>Topshirildi</B><B cls="r" onClick={act(`/rentals/${r.id}/cancel`, {}, 'Bekor qilinib, pul qaytarilsinmi?')}>Bekor</B></>}{(r.status === 'active' || r.status === 'ended') && <B onClick={act(`/rentals/${r.id}/returned`, {}, "Qaytdi deb belgilansinmi? Egasiga pul to'lanadi.")}>Qaytdi</B>}{(r.status === 'active' || r.status === 'ended') && r.deposit > 0 && <B cls="r" onClick={act(`/rentals/${r.id}/forfeit-deposit`, {}, `Narsa qaytarilmadimi? Garov (${som(r.deposit)}) egasiga beriladi, ijarachiga qaytarilmaydi.`)}>Garovni berish</B>}{r.status === 'active' && r.lkind === 'gift' && /"marketapp"/.test(typeof r.lmeta === 'string' ? r.lmeta : JSON.stringify(r.lmeta || {})) && <MaAccessBtn rid={r.id} />}</div>]]} /></>}

      {tab === 'chat' && <ChatAdmin threads={data} reload={load} toast={setMsg} />}
      {tab === 'listings' && <Listings data={data} reload={load} />}
      {tab === 'banners' && <Banners data={data} reload={load} />}

      {tab === 'users' && <>
        {ust && <div className="ust">
          <div style={{ gridColumn: '1/-1' }}><small>👆 Start bosganlar, jami</small><b>{ust.total}</b><i>bugun +{ust.newToday} · 7 kun +{ust.new7} · 30 kun +{ust.new30}{ust.unchecked > 0 ? ` · ${ust.unchecked} tasi tekshirilmoqda` : ''}</i></div>
          <div><small>✅ Kanalga kirgan (mijoz)</small><b>{ust.members.all}</b><i>bugun +{ust.members.today} · 7 kun +{ust.members.d7} · keyin chiqib ketgan: {ust.left}</i></div>
          <div><small>Faqat Start bosgan</small><b>{ust.starts.all}</b><i>bugun +{ust.starts.today} · 7 kun +{ust.starts.d7} · 30 kun +{ust.starts.d30}</i></div>
          <div><small>Hozir onlayn (5 daq)</small><b>{ust.online}</b><i>24 soatda faol: {ust.active24}</i></div>
          <div><small>Faol (7 kun)</small><b>{ust.active7}</b><i>30 kun: {ust.active30}</i></div>
          <div><small>Ijara olganlar</small><b>{ust.buyers}</b><i>qayta olgan: {ust.repeat}</i></div>
          <div><small>Obunachilar (PRO)</small><b>{ust.subs}</b><i>avto yangilash: {ust.subsAuto}</i></div>
          <div><small>Balansi borlar</small><b>{ust.withBalance}</b><i>jami {som(ust.balances)}</i></div>
          <div><small>Taklif orqali kelgan</small><b>{ust.referred}</b><i>bloklangan: {ust.banned}</i></div>
          {(ust.sources || []).length > 0 && <div style={{ gridColumn: '1/-1' }}><small>Reklama manbalari (t.me/bot?start=src_NOM)</small>{ust.sources.map((x: any) => <i key={x.src} style={{ display: 'block' }}><b style={{ fontSize: 15 }}>{x.src}</b>: {x.users} Start · {x.members} a'zo · {x.active7} faol (7 kun) · {x.buyers} xarid qildi</i>)}</div>}
          <div><small>Qarzdorlar</small><b>{ust.debtors}</b><i>jami qarz {som(ust.debt)}</i></div>
        </div>}
        <div className="bar"><label className="sbox"><Icon n="search" size={16} /><input placeholder="Ism, @username yoki ID" value={search} onChange={e => setSearch(e.target.value)} /></label>
          <select value={usort} onChange={e => setUsort(e.target.value)}><option value="new">Yangilari</option><option value="active">Oxirgi faol</option><option value="spent">Ko'p sarflagan</option><option value="balance">Balansi ko'p</option><option value="debt">Qarzdorlar</option></select>
          <button className="b sm g" onClick={() => downloadCsv('foydalanuvchilar', ['ID', 'Ism', 'Username', 'Balans', 'Xaridlar', 'Sarflagan', 'Bloklangan'], data.map(r => [r.id, r.first_name, r.username, r.balance, r.cnt, r.spent, r.banned ? 'ha' : '']))}>CSV</button></div>
        <Table rows={data} empty="Hech kim topilmadi" cols={[['ID', r => <a style={{ cursor: 'pointer' }} onClick={() => setUid(r.id)}>{r.id}</a>], ['Ism', r => <a style={{ cursor: 'pointer' }} onClick={() => setUid(r.id)}><b>{r.first_name}{!!r.pro && ' ⭐'}</b></a>], ['@', r => r.username ? <a style={{ cursor: 'pointer' }} onClick={() => setUid(r.id)}>@{r.username}</a> : ''], ['Balans', r => som(r.balance)], ['Xaridlar', r => r.cnt ? `${r.cnt} · ${som(r.spent)}` : ''], ['Oxirgi faol', r => r.last_seen ? dt(r.last_seen) : ''], ['Holat', r => r.banned ? <Badge s="cancelled" text="Bloklangan" /> : r.member ? <Badge s={r.member_left ? 'ended' : 'active'} text={r.member_left ? 'Chiqib ketgan' : "A'zo"} /> : r.member_at ? <Badge s="pending" text="Faqat Start" /> : ''],
          ['', r => <div className="acts"><B onClick={() => setUid(r.id)}>Ko'rish</B><B onClick={async () => { const a = prompt(`${r.first_name}: balansga qo'shish (manfiy = ayirish), so'm:`); if (a) act(`/users/${r.id}/balance`, { amount: Number(a), note: 'Admin' })(); }}>± Balans</B><B onClick={async () => {
            const t = prompt(`${r.first_name} uchun sovg'a:\n1 = coin\n2 = obuna (kun)\n3 = 1 kunlik bepul gift\n4 = bepul raqam`); const type = ({ '1': 'coins', '2': 'sub', '3': 'voucher', '4': 'number' } as Record<string, string>)[String(t)]; if (!type) return;
            let amount = 1; if (type === 'coins' || type === 'sub') { const a = prompt(type === 'coins' ? 'Nechta coin?' : 'Necha kun obuna?'); if (!a) return; amount = Number(a); }
            act(`/users/${r.id}/gift`, { type, amount })();
          }}>🎁 Sovg'a</B><B cls={r.banned ? 'g' : 'r'} onClick={act(`/users/${r.id}/ban`, { banned: !r.banned })}>{r.banned ? 'Blokdan chiqarish' : 'Bloklash'}</B></div>]]} /></>}

      {uid !== null && <UserCard id={uid} onClose={() => setUid(null)} />}
      {tab === 'ton' && <TonTab t={settings} reload={load} />}
      {tab === 'settings' && settings && <Settings key={focus} focus={focus} go={go} s={settings} onSave={async v => { try { setSettings(await ad('/settings', v)); setMsg(''); } catch (e: any) { setMsg(e.message); alert(e.message); } }} />}
      {tab === 'margin' && <MarginTab fix={k => { go('settings'); setFocus(k); }} />}
    </main>
    <nav className="bnav">{MAIN.map(k => { const t = tabs.find(x => x[0] === k)!; return <button key={k} className={tab === k ? 'on' : ''} onClick={() => go(k)}><Icon n={t[2]} size={21} /><span>{t[1].split(' ')[0]}</span>{!!t[3] && <i className="cnt">{t[3]}</i>}</button>; })}
      <button className={!MAIN.includes(tab) ? 'on' : ''} onClick={() => setMore(true)}><Icon n="grid" size={21} /><span>Yana</span></button></nav>
    {more && <Modal title="Bo'limlar" onClose={() => setMore(false)}><div className="mgrid">{tabs.map(([k, n, ic, c]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => go(k)}><Icon n={ic} size={24} /><span>{n}</span>{!!c && <i className="cnt">{c}</i>}</button>)}</div></Modal>}
  </div>);
}

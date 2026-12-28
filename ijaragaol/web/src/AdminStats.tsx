import { useEffect, useState } from 'react';
import { Icon } from './Icon';
import { fmtDate as dt, som } from './api';
import { ad, Badge, Modal, RENTAL_LABEL } from './Admin';

type Row = Record<string, any>;
const num = (n: number) => new Intl.NumberFormat('fr-FR').format(Math.round(n)).replace(/ | /g, ' ');
const KIND: Record<string, string> = { username: 'Username', number: 'Raqam', gift: 'Gift', other: 'Boshqa' };
const DOW = ['Du', 'Se', 'Chor', 'Pay', 'Ju', 'Sha', 'Yak'];
const DOWL = ['Dushanba', 'Seshanba', 'Chorshanba', 'Payshanba', 'Juma', 'Shanba', 'Yakshanba'];
const dayLabel = (ts: number) => { const d = new Date((ts + 5 * 3600) * 1000); return `${String(d.getUTCDate()).padStart(2, '0')}.${String(d.getUTCMonth() + 1).padStart(2, '0')}`; };

/** Downloads rows as an Excel-friendly CSV (UTF-8 with BOM). */
export function downloadCsv(name: string, head: string[], rows: (string | number | null | undefined)[][]) {
  const esc = (v: unknown) => { const s = String(v ?? ''); return /[",\n;]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const csv = '﻿' + [head, ...rows].map(r => r.map(esc).join(',')).join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  a.download = `${name}-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a); a.click(); a.remove();
}

function Delta({ cur, prev }: { cur: number; prev: number }) {
  if (!prev) return cur > 0 ? <em className="dl up">yangi</em> : <em className="dl">–</em>;
  const p = Math.round((cur - prev) / prev * 100);
  return <em className={'dl ' + (p > 0 ? 'up' : p < 0 ? 'dn' : '')}>{p > 0 ? '▲' : p < 0 ? '▼' : '='} {Math.abs(p)}%</em>;
}

function BarChart({ vals, labels, fmt }: { vals: number[]; labels: string[]; fmt: (n: number) => string }) {
  const [sel, setSel] = useState<number | null>(null);
  const max = Math.max(1, ...vals), i = Math.min(sel ?? vals.length - 1, vals.length - 1);
  return (<div className="chart">
    <div className="chart-h"><b>{fmt(vals[i] ?? 0)}</b><small>{labels[i]}</small></div>
    <div className="bars">{vals.map((v, k) => <button key={k} className={k === i ? 'on' : ''} onClick={() => setSel(k)} aria-label={labels[k]}><i style={{ height: Math.max(v ? 4 : 1, v / max * 100) + '%' }} /></button>)}</div>
    <div className="chart-x"><small>{labels[0]}</small><small>{labels[Math.floor(labels.length / 2)]}</small><small>{labels[labels.length - 1]}</small></div>
  </div>);
}

function HBars({ items, fmt }: { items: { k: string | number; label: React.ReactNode; v: number; sub?: string }[]; fmt?: (n: number) => string }) {
  const max = Math.max(1, ...items.map(i => i.v));
  if (!items.length) return <p className="muted">Hozircha ma'lumot yo'q</p>;
  return <div className="hbars">{items.map(i => <div key={i.k}><div className="hb-t"><span>{i.label}</span><b>{fmt ? fmt(i.v) : i.v}</b></div><div className="hb"><i style={{ width: i.v / max * 100 + '%' }} /></div>{i.sub && <small>{i.sub}</small>}</div>)}</div>;
}

const METRICS: [string, string, (n: number) => string][] = [['income', 'Sof foyda', som], ['sales', 'Savdolar', n => num(n) + ' ta'], ['turnover', 'Aylanma', som], ['users', 'Yangi mijoz', n => num(n) + ' ta'], ['starts', 'Start bosgan', n => num(n) + ' ta']];
const PERIODS: [string, string][] = [['today', 'Bugun'], ['d7', '7 kun'], ['d30', '30 kun']];

export function Analytics({ an }: { an: Row | null }) {
  const [metric, setMetric] = useState('income'), [range, setRange] = useState(30), [period, setPeriod] = useState('d7');
  if (!an) return <p className="muted">Yuklanmoqda…</p>;
  const m = METRICS.find(x => x[0] === metric)!, p = an.periods[period], f = an.forecast;
  const series = an.series.slice(-range) as Row[];
  const best = an.weekdays.indexOf(Math.max(...an.weekdays));
  const top = an.topListings[0];
  const notes: string[] = [];
  if (an.periods.d7.prev.income > 0) { const d = Math.round((an.periods.d7.income - an.periods.d7.prev.income) / an.periods.d7.prev.income * 100); notes.push(`Foyda o'tgan haftaga nisbatan ${d >= 0 ? d + '% oshdi' : Math.abs(d) + '% kamaydi'}.`); }
  if (top) notes.push(`Eng ko'p sotilgan: ${top.title} (${top.rentals} marta, oxirgi 30 kun).`);
  if (an.weekdays.some((x: number) => x > 0)) notes.push(`Eng faol kun: ${DOWL[best]}.`);
  if (an.utilization.total) notes.push(`E'lonlarning ${Math.round(an.utilization.rented / an.utilization.total * 100)}% hozir ijarada (${an.utilization.rented}/${an.utilization.total}).`);
  return (<>
    {notes.length > 0 && <div className="card-a insight"><h3>Qisqacha xulosa</h3>{notes.map(n => <p key={n}>• {n}</p>)}</div>}
    <div className="seg">{PERIODS.map(([k, n]) => <button key={k} className={period === k ? 'on' : ''} onClick={() => setPeriod(k)}>{n}</button>)}</div>
    <div className="kpis">{METRICS.map(([k, n, fmt]) => <div className="kpi" key={k} style={k === 'starts' ? { gridColumn: '1/-1' } : undefined}><small>{k === 'users' ? 'Yangi mijoz (kanalga kirgan)' : k === 'starts' ? 'Start bosgan, jami' : n}</small><b>{fmt(p[k])}</b><Delta cur={p[k]} prev={p.prev[k]} />{k === 'starts' && <small>Shundan kanalga kirgan: {p.users}, faqat Start bosgan: {p.only}{p.starts > p.users + p.only ? `, tekshirilmoqda: ${p.starts - p.users - p.only}` : ''}</small>}</div>)}</div>

    <div className="card-a" style={{ marginTop: 14 }}>
      <div className="seg sm">{METRICS.map(([k, n]) => <button key={k} className={metric === k ? 'on' : ''} onClick={() => setMetric(k)}>{n}</button>)}</div>
      <div className="seg sm">{[7, 14, 30].map(r => <button key={r} className={range === r ? 'on' : ''} onClick={() => setRange(r)}>{r} kun</button>)}</div>
      <BarChart vals={series.map(s => s[metric])} labels={series.map(s => dayLabel(s.d))} fmt={m[2]} />
    </div>

    <div className="card-a" style={{ marginTop: 14 }}><h3>Prognoz</h3>
      <div className="kpis">
        <div className="kpi"><small>Keyingi 7 kun foydasi</small><b>{som(f.income7)}</b></div>
        <div className="kpi"><small>Keyingi 30 kun foydasi</small><b>{som(f.income30)}</b></div>
        <div className="kpi"><small>Keyingi 7 kun savdolari</small><b>~{f.rentals7} ta</b></div>
        <div className="kpi"><small>Keyingi 30 kun savdolari</small><b>~{f.rentals30} ta</b></div>
      </div>
      <p className="muted" style={{ marginTop: 10 }}>So'nggi 14 kunning o'rtachasi asosida: kuniga ~{som(f.avgIncome)} foyda, ~{f.avgRentals} savdo.{f.trendPct !== null && <> Haftalik tendensiya: <b className={f.trendPct >= 0 ? 'upc' : 'dnc'}>{f.trendPct >= 0 ? '▲' : '▼'} {Math.abs(f.trendPct)}%</b>.</>}</p>
      {!f.reliable && <p className="warn-a">Hozircha ma'lumot kam ({f.daysOfData} kun). Prognoz kamida 7 kundan keyin ishonchli bo'ladi.</p>}
    </div>

    <div className="grid2">
      <div className="card-a"><h3>Eng ko'p sotilganlar <small className="muted">30 kun</small></h3>
        <HBars items={an.topListings.map((l: Row) => ({ k: l.id, label: <>{l.title} <small className="muted">{KIND[l.kind] || l.kind}</small></>, v: l.rentals, sub: som(l.turnover) + (l.days ? ` · ${l.days} kun` : '') }))} fmt={n => n + ' marta'} /></div>
      <div className="card-a"><h3>Kategoriyalar <small className="muted">30 kun</small></h3>
        <HBars items={an.kinds.map((k: Row) => ({ k: k.kind, label: KIND[k.kind] || k.kind, v: k.rentals, sub: `${som(k.turnover)} · foyda ${som(k.profit)}` }))} fmt={n => n + ' ta'} /></div>
      <div className="card-a"><h3>Hafta kunlari bo'yicha <small className="muted">60 kun</small></h3>
        <HBars items={an.weekdays.map((v: number, i: number) => ({ k: i, label: DOW[i], v }))} fmt={n => n + ' ta'} /></div>
      <div className="card-a"><h3>Eng faol mijozlar <small className="muted">30 kun</small></h3>
        {an.topRenters.length ? an.topRenters.map((u: Row) => <div className="lr" key={u.id}><span>{u.name}{u.username && <small className="muted"> @{u.username}</small>}</span><b>{som(u.spent)}</b></div>) : <p className="muted">Hozircha ma'lumot yo'q</p>}</div>
    </div>
  </>);
}

export function UserCard({ id, onClose }: { id: number; onClose: () => void }) {
  const [d, setD] = useState<Row | null>(null), [err, setErr] = useState('');
  useEffect(() => { ad(`/users/${id}`).then(setD).catch(e => setErr(e.message)); }, [id]);
  const list = (rows: Row[]) => rows.length ? rows.map(r => <div className="lr" key={r.id}><span>#{r.id} {r.title} <small className="muted">{r.days} kun · {dt(r.created_at)}</small></span><span><b>{som(r.total)}</b> <Badge s={r.status} text={RENTAL_LABEL[r.status]} /></span></div>) : <p className="muted">Yo'q</p>;
  const [sent, setSent] = useState(''), wa = (window as any).Telegram?.WebApp;
  const profile = async () => {
    const un = d?.user.username;
    const open = (n: string) => { const url = `https://t.me/${n}`; if (wa?.initData && wa.openTelegramLink) wa.openTelegramLink(url); else window.open(url); };
    if (un) return open(un);
    try {
      const r = await ad(`/users/${id}/profile`, {}); if (r.username) { setSent(`Username qo'yibdi: @${r.username}`); return open(r.username); }
      setSent(r.opens ? "Username'i yo'q. Bot sizga profilini yubordi: botga o'tib «👤 Profilni ochish» tugmasini yoki ismini bosing." : "Bu odam profilini yopib qo'ygan, Telegram ochishga ruxsat bermaydi. Rasmi va ismi botda. Unga «Chat» bo'limidan yozishingiz mumkin.");
    } catch (e: any) { setSent(e.message); }
  };
  return (<Modal title="Foydalanuvchi" onClose={onClose}>
    {err && <p className="err">{err}</p>}{!d && !err && <p className="muted">Yuklanmoqda…</p>}
    {d && <>
      <div className="uh"><b>{d.user.first_name}</b>{d.user.username && <span className="muted"> @{d.user.username}</span>} {d.user.banned ? <Badge s="cancelled" text="Bloklangan" /> : null}<small className="muted">ID {d.user.id} · qo'shilgan {dt(d.user.created_at)}</small></div>
      <button className="b" style={{ width: '100%', margin: '10px 0' }} onClick={profile}><Icon n="send" size={15} /> Telegram profilini ochish</button>{sent && <p className="ok-a">{sent}</p>}
      <div className="kpis"><div className="kpi"><small>Balans</small><b>{som(d.user.balance)}</b></div><div className="kpi"><small>Jami sarflagan</small><b>{som(d.spent)}</b></div><div className="kpi"><small>Taklif qilganlar</small><b>{d.referrals}</b></div></div>
      <h4>Ijaraga olgan</h4>
      {d.sums && d.sums.total > 0 && <div className="kpis"><div className="kpi"><small>To'lagan (jami)</small><b>{som(d.sums.total)}</b></div><div className="kpi"><small>Soliq (QQS)</small><b>{som(d.sums.vat)}</b></div><div className="kpi"><small>Marketapp narxi</small><b>{som(d.sums.cost)}</b></div><div className="kpi"><small>Sof foyda</small><b className={d.sums.profit >= 0 ? 'upc' : 'dnc'}>{som(d.sums.profit)}</b></div></div>}
      {d.asRenter.length ? d.asRenter.map((r: Row) => <div className="lr" key={r.id} style={{ flexWrap: 'wrap' }}><span>#{r.id} {r.title} <small className="muted">{r.days} kun · {dt(r.created_at)}</small></span><span><b>{som(r.total)}</b> <Badge s={r.status} text={RENTAL_LABEL[r.status]} /></span>
        {r.status !== 'cancelled' && <small className="muted" style={{ width: '100%' }}>Soliq {som(r.vat)}{r.cost > 0 ? ` · Marketapp ${som(r.cost)} · ustama ${som(r.rent - r.cost)}` : ''} · <b>foyda {som(r.profit)}</b></small>}</div>) : <p className="muted">Yo'q</p>}
      <h4>Sotib olgan (Stars, Premium, donat, raqam…)</h4>{d.orders?.length ? d.orders.map((o: Row) => <div className="lr" key={o.id}><span>#{o.id} {o.title} <small className="muted">{dt(o.created_at)}</small></span><span><b>{som(o.price)}</b> <Badge s={o.status === 'done' ? 'active' : o.status} text={o.status === 'done' ? 'Bajarildi' : o.status === 'pending' ? 'Kutilmoqda' : 'Bekor'} /></span></div>) : <p className="muted">Yo'q</p>}
      <h4>Egasi sifatida</h4>{list(d.asOwner)}
      <h4>Balans harakati</h4>{d.ledger.length ? d.ledger.map((l: Row) => <div className="lr" key={l.id}><span>{l.note || l.kind} <small className="muted">{dt(l.created_at)}</small></span><b className={l.amount >= 0 ? 'upc' : 'dnc'}>{l.amount >= 0 ? '+' : ''}{num(l.amount)}</b></div>) : <p className="muted">Yo'q</p>}
    </>}
  </Modal>);
}

export function Broadcast() {
  const [text, setText] = useState(''), [aud, setAud] = useState('all'), [busy, setBusy] = useState(false), [msg, setMsg] = useState('');
  const send = async (test: boolean) => {
    if (!test && !confirm(`Xabar ${aud === 'all' ? 'barcha foydalanuvchilarga' : aud === 'renters' ? 'ijarachilarga' : "e'lon egalariga"} yuborilsinmi? Qaytarib bo'lmaydi.`)) return;
    setBusy(true); setMsg('');
    try { const r = await ad('/broadcast', { text, audience: aud, test }); setMsg(`✓ ${r.queued} ta foydalanuvchiga yuborilmoqda${test ? ' (sinov)' : ''}`); if (!test) setText(''); }
    catch (e: any) { setMsg(e.message); } finally { setBusy(false); }
  };
  return (<div className="card-a" style={{ maxWidth: 560 }}><h3>Ommaviy xabar</h3>
    <p className="muted">Xabar bot orqali foydalanuvchilarning Telegram'iga boradi. Avval «Sinov» bilan o'zingizga yuborib ko'ring.</p>
    <div className="fl"><span>Kimlarga</span><select value={aud} onChange={e => setAud(e.target.value)}><option value="all">Hammaga</option><option value="renters">Ijara olganlarga</option><option value="owners">E'lon egalariga</option></select></div>
    <div className="fl"><span>Matn ({text.length}/3500)</span><textarea rows={7} maxLength={3500} value={text} onChange={e => setText(e.target.value)} placeholder="Masalan: Yangi usernamelar qo'shildi! Bozorni oching." /></div>
    {msg && <p className={msg.startsWith('✓') ? 'ok-a' : 'err'}>{msg}</p>}
    <div className="acts"><button className="b g" disabled={busy || text.trim().length < 2} onClick={() => send(true)}>Sinov (faqat adminlarga)</button><button className="b" disabled={busy || text.trim().length < 2} onClick={() => send(false)}><Icon n="rocket" size={15} /> Yuborish</button></div>
  </div>);
}

export function Sales() {
  const [days, setDays] = useState(30), [d, setD] = useState<Row | null>(null), [err, setErr] = useState('');
  useEffect(() => { setD(null); ad(`/sales?days=${days}`).then(setD).catch(e => setErr(e.message)); }, [days]);
  return (<>
    <div className="chips">{[[1, 'Bugun'], [7, '7 kun'], [30, '30 kun'], [0, 'Hammasi']].map(([n, l]) => <button key={n as number} className={'chip' + (days === n ? ' on' : '')} onClick={() => setDays(n as number)}>{l}</button>)}</div>
    {err && <p className="err">{err}</p>}{!d && !err && <p className="muted">Yuklanmoqda…</p>}
    {d && <>
      <div className="kpis"><div className="kpi"><small>Sotuvlar</small><b>{d.count} ta</b></div><div className="kpi"><small>Mijozlar to'lagan</small><b>{som(d.total)}</b></div><div className="kpi"><small>Soliq (QQS)</small><b>{som(d.vat)}</b></div><div className="kpi"><small>Tannarxi (ketdi)</small><b>{som(d.cost)}</b></div><div className="kpi"><small>Bizga qoldi (foyda)</small><b className={d.profit >= 0 ? 'upc' : 'dnc'}>{som(d.profit)}</b></div></div>
      <p className="muted">Tekin berilgan (referal, sovrin, promokod) {som(d.given)} foydadan ayrilgan. VPN o'zingizniki, tannarxsiz hisoblangan.{d.unknown > 0 && ` ${d.unknown} ta savdoning tannarxi yozilmagan, foydaga qo'shilmadi.`}</p>
      <h4>Xizmatlar bo'yicha</h4>
      {d.cats.length ? d.cats.map((c: Row) => <div className="lr" key={c.cat}><span>{c.cat} <small className="muted">{c.n} ta · tushum {som(c.total)}{c.unknown ? ` · ${c.unknown} tasida tannarx yo'q` : ''}</small></span><b className={c.profit >= 0 ? 'upc' : 'dnc'}>{som(c.profit)}</b></div>) : <p className="muted">Savdo yo'q</p>}
      <h4>Eng ko'p sotilganlar</h4>
      {d.top.length ? d.top.map((t: Row, i: number) => <div className="lr" key={t.id}><span>{i + 1}. {t.title} <small className="muted">{KIND[t.kind] || t.kind}</small></span><span><b>{t.n} ta</b> <small className="muted">{som(t.total)} · foyda {som(t.profit)}</small></span></div>) : <p className="muted">Yo'q</p>}
      <h4>Har bir sotuv</h4>
      {d.rows.map((r: Row) => <div className="lr" key={r.cat + r.id} style={{ flexWrap: 'wrap' }}><span>#{r.id} {r.title} <small className="muted">{r.days ? r.days + ' kun · ' : ''}{dt(r.created_at)} · {r.first_name}{r.username ? ' @' + r.username : ''}</small></span><b>{som(r.total)}</b>
        <small className="muted" style={{ width: '100%' }}>{r.cat}{r.vat > 0 ? ` · soliq ${som(r.vat)}` : ''}{r.cost > 0 ? ` · tannarx ${som(r.cost)}` : ''} · {r.unknown ? "tannarxi noma'lum" : <b className={r.profit < 0 ? 'dnc' : ''}>bizga {som(r.profit)}</b>}</small></div>)}
      <button className="btn sm alt" onClick={() => downloadCsv('sotuvlar.csv', ['ID', 'Turi', 'Narsa', 'Mijoz', 'Sana', 'Kun', 'Jami', 'QQS', 'Tannarx', 'Foyda'], d.rows.map((r: Row) => [r.id, r.cat, r.title, r.first_name, dt(r.created_at), r.days, r.total, r.vat, r.cost, r.profit]))}>CSV yuklash</button>
    </>}
  </>);
}

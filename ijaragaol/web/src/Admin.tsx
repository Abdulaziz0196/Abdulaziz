import { useCallback, useEffect, useState } from 'react';
import { Icon } from './Icon';
import { api, fmtDate as dt, hasAdminToken, setAdminToken, som } from './api';

const ad = <T = any,>(path: string, body?: unknown) => api<T>('/admin' + path, { admin: true, body, method: body !== undefined ? 'POST' : 'GET' });

function Login({ onOk }: { onOk: () => void }) {
  const [pw, setPw] = useState(''), [err, setErr] = useState('');
  const go = async () => { try { const r = await api('/admin/login', { body: { password: pw } }); setAdminToken(r.token); onOk(); } catch (e: any) { setErr(e.message); } };
  return (<div className="login"><img src="/logo.png" /><h1 style={{ fontSize: 22, margin: '0 0 14px' }}>IjaragaOl panel</h1>
    <input type="password" placeholder="Parol" value={pw} autoFocus onChange={e => setPw(e.target.value)} onKeyDown={e => e.key === 'Enter' && go()} />
    {err && <p style={{ color: 'var(--red)', marginBottom: 8 }}>{err}</p>}<button className="btn full" onClick={go}>Kirish</button></div>);
}

type Row = Record<string, any>;
function Table({ cols, rows }: { cols: [string, (r: Row) => React.ReactNode][]; rows: Row[] }) {
  return (<div className="scroll"><table><thead><tr>{cols.map(([h]) => <th key={h}>{h}</th>)}</tr></thead>
    <tbody>{rows.map((r, i) => <tr key={r.id ?? i}>{cols.map(([h, f]) => <td key={h}>{f(r)}</td>)}</tr>)}{rows.length === 0 && <tr><td colSpan={cols.length} style={{ color: 'var(--mute)' }}>Bo'sh</td></tr>}</tbody></table></div>);
}

export default function Admin() {
  const [authed, setAuthed] = useState(hasAdminToken()), [tab, setTab] = useState('topups'), [stats, setStats] = useState<Row | null>(null);
  const [data, setData] = useState<Row[]>([]), [msg, setMsg] = useState(''), [search, setSearch] = useState('');
  const [settings, setSettings] = useState<Row>({});

  const load = useCallback(async () => {
    try {
      setStats(await ad('/stats'));
      if (tab === 'settings') setSettings(await ad('/settings'));
      else setData(await ad(tab === 'users' ? `/users?search=${encodeURIComponent(search)}` : tab === 'topups' ? '/topups' : '/' + tab));
      setMsg('');
    } catch (e: any) { if (!hasAdminToken()) setAuthed(false); else setMsg(e.message); }
  }, [tab, search]);
  useEffect(() => { if (authed) load(); }, [authed, load]);
  if (!authed) return <Login onOk={() => setAuthed(true)} />;

  const act = (path: string, body: unknown = {}, confirmMsg?: string) => async () => {
    if (confirmMsg && !confirm(confirmMsg)) return;
    try { await ad(path, body); await load(); } catch (e: any) { setMsg(e.message); }
  };
  const B = ({ children, ...p }: { children: React.ReactNode; onClick: () => void; cls?: string }) => <button className={'b ' + (p.cls || '')} onClick={p.onClick}>{children}</button>;

  const tabs: [string, string][] = [['topups', "To'ldirishlar"], ['rentals', 'Ijaralar'], ['listings', "E'lonlar"], ['users', 'Foydalanuvchilar'], ['settings', 'Sozlamalar']];
  return (<div className="adm">
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}><h1 style={{ display: 'flex', alignItems: 'center', gap: 8 }}><Icon n="shield" size={24} /> IjaragaOl panel</h1><div><button className="b g" onClick={load}>Yangilash</button><button className="b g" onClick={() => { setAdminToken(''); setAuthed(false); }}>Chiqish</button></div></div>
    {stats && <div className="cards">{([['Foydalanuvchilar', stats.users], ["Faol e'lonlar", stats.listings], ['Ochiq ijaralar', stats.activeRentals], ['Topshirilmagan', stats.pendingDelivery], ["Kutilayotgan to'lov", stats.pendingTopups], ['Aylanma', som(stats.turnover)], ['Xizmat haqi daromadi', som(stats.fees)], ['Foydalanuvchi balanslari', som(stats.balances)]] as [string, any][]).map(([k, v]) => <div className="c" key={k}><small>{k}</small><b>{v}</b></div>)}</div>}
    <div className="tabs">{tabs.map(([k, n]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => { setData([]); setTab(k); }}>{n}</button>)}</div>
    {msg && <p style={{ color: 'var(--red)', margin: '8px 0' }}>{msg}</p>}

    {tab === 'topups' && <Table rows={data} cols={[['#', r => r.id], ['Kim', r => <>{r.first_name} {r.username && '@' + r.username}</>], ['Summa', r => som(r.amount)], ['Holat', r => r.status], ['Vaqt', r => dt(r.created_at)],
      ['', r => r.status === 'pending' && <><B onClick={act(`/topups/${r.id}/approve`, {}, `${som(r.amount)} ni ${r.first_name} balansiga qo'shilsinmi? To'lov kelganini tekshirdingizmi?`)}>Tasdiqlash</B><B cls="r" onClick={act(`/topups/${r.id}/reject`)}>Rad</B></>]]} />}

    {tab === 'rentals' && <Table rows={data} cols={[['#', r => r.id], ['Narsa', r => r.title], ['Ijarachi', r => r.renter_name], ['Egasi', r => r.owner_name], ['Kun', r => r.days], ['Jami', r => som(r.total)], ['Holat', r => r.status], ['Tugaydi', r => dt(r.ends_at)],
      ['', r => <>{r.status === 'pending' && <><B onClick={act(`/rentals/${r.id}/delivered`)}>Topshirildi</B><B cls="r" onClick={act(`/rentals/${r.id}/cancel`, {}, 'Bekor qilinib, pul qaytarilsinmi?')}>Bekor</B></>}{(r.status === 'active' || r.status === 'ended') && <B onClick={act(`/rentals/${r.id}/returned`, {}, 'Qaytdi deb belgilansinmi? Egasiga pul to\'lanadi.')}>Qaytdi</B>}</>]]} />}

    {tab === 'listings' && <>
      <NewListing onDone={load} />
      <Table rows={data} cols={[['#', r => r.id], ['Tur', r => r.kind], ['Nomi', r => r.title], ['Narx/kun', r => som(r.price_per_day)], ['Kun', r => `${r.min_days}–${r.max_days}`], ['Egasi', r => r.owner_name], ['Holat', r => r.status],
        ['', r => r.status !== 'rented' && <B cls="g" onClick={act(`/listings/${r.id}/hide`, { hidden: r.status !== 'hidden' })}>{r.status === 'hidden' ? 'Ko\'rsatish' : 'Yashirish'}</B>]]} /></>}

    {tab === 'users' && <>
      <input placeholder="Qidirish (ism, @username, id)" value={search} onChange={e => setSearch(e.target.value)} style={{ width: 280 }} />
      <Table rows={data} cols={[['ID', r => r.id], ['Ism', r => r.first_name], ['@', r => r.username], ['Balans', r => som(r.balance)], ['Holat', r => r.banned ? 'bloklangan' : ''],
        ['', r => <><B onClick={async () => { const a = prompt(`${r.first_name}: balansga qo'shish (manfiy = ayirish), so'm:`); if (a) act(`/users/${r.id}/balance`, { amount: Number(a), note: 'Admin' })(); }}>± Balans</B><B cls={r.banned ? 'g' : 'r'} onClick={act(`/users/${r.id}/ban`, { banned: !r.banned })}>{r.banned ? 'Blokdan chiqarish' : 'Bloklash'}</B></>]]} /></>}

    {tab === 'settings' && <Settings s={settings} onSave={async v => { try { setSettings(await ad('/settings', v)); setMsg(''); } catch (e: any) { setMsg(e.message); } }} />}
  </div>);
}

function NewListing({ onDone }: { onDone: () => void }) {
  const [f, setF] = useState({ owner_id: '', kind: 'username', title: '', price_per_day: '', min_days: '1', max_days: '30' }), [err, setErr] = useState('');
  const set = (k: string, v: string) => setF(s => ({ ...s, [k]: v }));
  const add = async () => { try { await ad('/listings', { ...f, owner_id: Number(f.owner_id) || undefined, price_per_day: Number(f.price_per_day), min_days: Number(f.min_days), max_days: Number(f.max_days), subtitle: f.kind }); setErr(''); setF(s => ({ ...s, title: '', price_per_day: '' })); onDone(); } catch (e: any) { setErr(e.message); } };
  return (<div style={{ margin: '10px 0' }}>
    <input placeholder="Egasi Telegram ID" value={f.owner_id} onChange={e => set('owner_id', e.target.value)} style={{ width: 150 }} />
    <select value={f.kind} onChange={e => set('kind', e.target.value)}>{['username', 'number', 'gift', 'other'].map(k => <option key={k}>{k}</option>)}</select>
    <input placeholder="Nomi" value={f.title} onChange={e => set('title', e.target.value)} />
    <input placeholder="Narx/kun" value={f.price_per_day} onChange={e => set('price_per_day', e.target.value)} style={{ width: 100 }} />
    <input placeholder="min" value={f.min_days} onChange={e => set('min_days', e.target.value)} style={{ width: 60 }} /><input placeholder="max" value={f.max_days} onChange={e => set('max_days', e.target.value)} style={{ width: 60 }} />
    <button className="b" onClick={add}>＋ Qo'shish</button>{err && <span style={{ color: 'var(--red)' }}> {err}</span>}</div>);
}

function Settings({ s, onSave }: { s: Row; onSave: (v: Row) => void }) {
  const [v, setV] = useState<Row>(s);
  useEffect(() => setV(s), [s]);
  const F = ({ k, label }: { k: string; label: string }) => <p style={{ margin: '10px 0' }}><label style={{ display: 'inline-block', width: 260 }}>{label}</label><input value={v[k] ?? ''} onChange={e => setV({ ...v, [k]: e.target.value })} style={{ width: 120 }} /></p>;
  return (<div><F k="serviceFee" label="Xizmat haqi (so'm, har ijaraga)" /><F k="commissionPct" label="Egasi daromadidan komissiya (%)" /><F k="referralBonus" label="Referal bonusi (so'm)" />
    <button className="b" onClick={() => onSave(v)}>Saqlash</button><p style={{ color: 'var(--mute)', marginTop: 12 }}>O'zgarish faqat yangi ijaralarga ta'sir qiladi.</p></div>);
}

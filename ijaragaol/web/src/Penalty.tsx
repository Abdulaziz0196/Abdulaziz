/** «Penalti 3D» oynasi. Bepul: pul tikilmaydi, faqat kubok. Natijani server aytadi, ilova ko'rsatadi. */
import { createPortal } from 'react-dom';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api, tg } from './api';
import { Icon } from './Icon';
import { t } from './i18n';
import { makeStage, type Stage, type View as Cam } from './penalty3d';

interface Kick { s: 0 | 1; z: number; p: number; d: number; out: 'goal' | 'save' | 'miss' }
interface Match { id: string; bot: number; me: string; foe: string; lvl: string; n: number; hist: Kick[]; role: 'shoot' | 'dive' | 'end'; sent: boolean; left: number; score: [number, number]; end: boolean; res: '' | 'win' | 'lose' | 'draw'; why: string; cups: number }
interface Info { on: boolean; cups: number; games: number; wins: number; streak: number; week: number; place: number; botLeft: number; live: boolean; top: { name: string; cups: number; me: boolean }[] }

let AC: AudioContext | null = null;
const quiet = () => { try { return localStorage.getItem('pkMute') === '1'; } catch { return false; } };
function sound(k: 'kick' | 'goal' | 'save' | 'miss' | 'step') {
  try { const h = tg?.HapticFeedback; k === 'goal' ? h?.notificationOccurred?.('success') : k === 'miss' ? h?.notificationOccurred?.('warning') : h?.impactOccurred?.(k === 'step' ? 'light' : 'heavy'); } catch { /* eski Telegram */ }
  if (quiet()) return;
  try {
    const C = window.AudioContext || (window as any).webkitAudioContext; if (!C) return; AC = AC || new C(); const c = AC, n = c.currentTime; if (c.state === 'suspended') void c.resume();
    const tone = (f: number, to: number, d: number, v: number, type: OscillatorType = 'sine', at = 0) => { const o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f, n + at); o.frequency.exponentialRampToValueAtTime(to, n + at + d); g.gain.setValueAtTime(v, n + at); g.gain.exponentialRampToValueAtTime(0.0001, n + at + d); o.connect(g); g.connect(c.destination); o.start(n + at); o.stop(n + at + d); };
    const crowd = (d: number, v: number, f: number) => { const b = c.createBuffer(1, Math.floor(c.sampleRate * d), c.sampleRate), x = b.getChannelData(0); for (let i = 0; i < x.length; i++) x[i] = (Math.random() * 2 - 1) * Math.sin(Math.PI * i / x.length); const s = c.createBufferSource(), q = c.createBiquadFilter(), g = c.createGain(); s.buffer = b; q.type = 'bandpass'; q.frequency.value = f; q.Q.value = 0.7; g.gain.value = v; s.connect(q); q.connect(g); g.connect(c.destination); s.start(n); };
    if (k === 'kick') { tone(170, 45, 0.16, 0.6); crowd(0.06, 0.3, 1800); } else if (k === 'goal') { crowd(1.7, 0.5, 900); [523, 659, 784].forEach((f, i) => tone(f, f, 0.22, 0.12, 'triangle', i * 0.09)); } else if (k === 'save') { tone(120, 60, 0.12, 0.5); crowd(0.8, 0.25, 600); } else if (k === 'miss') { crowd(0.9, 0.22, 420); tone(330, 180, 0.4, 0.1, 'triangle'); } else tone(620, 760, 0.06, 0.08);
  } catch { /* ovozsiz ham o'ynasa bo'ladi */ }
}

const TITLE = { goal: 'GOL!', save: 'USHLADI!', miss: 'OSHIB KETDI!' };
export default function Penalty({ code, onClose }: { code?: string; onClose: () => void }) {
  const cv = useRef<HTMLCanvasElement>(null), st = useRef<Stage | null>(null), alive = useRef(true), [bad, setBad] = useState(false);
  const [info, setInfo] = useState<Info | null>(null), [m, setM] = useState<Match | null>(null), [shown, setShown] = useState(0), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const [wait, setWait] = useState<null | 'find' | 'friend'>(null), [secs, setSecs] = useState(0), [link, setLink] = useState(''), [zone, setZone] = useState<number | null>(null), [flash, setFlash] = useState<null | { t: string; good: boolean }>(null), [playing, setPlaying] = useState(false), [left, setLeft] = useState(0), [mute, setMute] = useState(quiet()), [ask, setAsk] = useState(false), [size, setSize] = useState(0), [full, setFull] = useState(!!tg?.isFullscreen), [pad, setPad] = useState(0);
  const cur = useRef<Match | null>(null), shownR = useRef(0), chain = useRef<Promise<void>>(Promise.resolve()), bar = useRef<HTMLElement>(null), power = useRef(0);
  /** To'liq ekran: Telegram 8.0 dan boshlab o'zida bor, brauzerda oddiy usul. Yana bosilsa, asliga qaytadi */
  const isFull = () => !!(tg?.isFullscreen || document.fullscreenElement), can = !!(tg?.isVersionAtLeast?.('8.0') || document.fullscreenEnabled), entered = useRef(false);
  const toggleFull = () => { const on = !isFull(); entered.current = on; try { if (tg?.isVersionAtLeast?.('8.0')) on ? tg.requestFullscreen() : tg.exitFullscreen(); else if (on) void document.documentElement.requestFullscreen().catch(() => say({ message: "To'liq ekran ochilmadi" })); else void document.exitFullscreen(); } catch { say({ message: "To'liq ekran ochilmadi" }); } };
  const say = (e: any) => { setErr(e?.message || 'Xatolik'); setTimeout(() => { if (alive.current) setErr(''); }, 3200); };
  const loadInfo = useCallback(() => api<Info>('/game').then(i => { if (alive.current) setInfo(i); }).catch(say), []);
  const cam = (v: Match): Cam => v.role === 'shoot' ? 'shoot' : v.role === 'dive' ? 'dive' : 'home';

  /** Serverdan kelgan holat: yangi zarbalarni avval ko'rsatadi, keyin navbatni ochadi */
  const take = useCallback((v: Match | null) => {
    if (!v || !alive.current) return; const old = cur.current, fresh = !old || old.id !== v.id; if (!fresh && v.n < old!.n) return; cur.current = v;
    if (fresh) { shownR.current = v.end ? v.n : Math.max(0, v.n); setShown(v.n); setM(v); setWait(null); setZone(null); st.current?.set(cam(v)); setLeft(v.left); return; }
    if (v.n === old!.n && v.end === old!.end) { setM(v); setLeft(v.left); return; }
    chain.current = chain.current.then(async () => {
      if (!alive.current) return; setPlaying(true); setZone(null); st.current?.aim(null);
      if (v.n - shownR.current > 2) shownR.current = v.n - 1; // ilova yopiq turganda o'tib ketganlari
      for (let i = shownR.current; i < v.n; i++) { const k = v.hist[i], mine = k.s === 0; const p = st.current?.play(k, mine) ?? Promise.resolve(); void p; await p; if (!alive.current) return; setFlash({ t: TITLE[k.out], good: mine === (k.out === 'goal') }); shownR.current = i + 1; setShown(i + 1); await new Promise(r => setTimeout(r, 750)); if (!alive.current) return; setFlash(null); }
      setPlaying(false); setM(v); setLeft(Math.max(0, v.left - 3)); st.current?.set(cam(v)); if (v.end) loadInfo();
    });
  }, [loadInfo]);

  useEffect(() => {
    alive.current = true; let s: Stage | null = null; try { s = makeStage(cv.current!, sound); st.current = s; } catch { setBad(true); }
    const fit = () => { st.current?.fit(); setSize(x => x + 1); setFull(isFull()); setPad(tg?.isFullscreen ? (tg.safeAreaInset?.top || 0) + (tg.contentSafeAreaInset?.top || 0) : 0); }; const evs = ['fullscreenChanged', 'fullscreenFailed', 'safeAreaChanged', 'contentSafeAreaChanged', 'viewportChanged']; evs.forEach(e => tg?.onEvent?.(e, fit)); document.addEventListener('fullscreenchange', fit); window.addEventListener('resize', fit); try { tg?.disableVerticalSwipes?.(); } catch { /* eski Telegram */ } const over = document.body.style.overflow; document.body.style.overflow = 'hidden'; setSize(1);
    loadInfo(); (code ? api<{ m: Match }>('/game/accept', { body: { code } }) : api<{ m: Match | null }>('/game/state')).then(r => { if (r.m && !r.m.end) take(r.m); }).catch(say);
    return () => { alive.current = false; window.removeEventListener('resize', fit); evs.forEach(e => tg?.offEvent?.(e, fit)); document.removeEventListener('fullscreenchange', fit); if (entered.current && isFull()) try { tg?.isFullscreen ? tg.exitFullscreen() : void document.exitFullscreen(); } catch { /* ignore */ } document.body.style.overflow = over; try { tg?.enableVerticalSwipes?.(); } catch { /* eski Telegram */ } api('/game/stop', { method: 'POST' }).catch(() => {}); s?.dispose(); st.current = null; };
  }, []);

  // Raqib yurishini kutish
  const poll = !!m && !m.end && !m.bot;
  useEffect(() => { if (!poll) return; const i = setInterval(() => api<{ m: Match | null }>('/game/state').then(r => take(r.m)).catch(() => {}), 1000); return () => clearInterval(i); }, [poll, take]);
  useEffect(() => { if (!poll || playing || left <= 0) return; const i = setTimeout(() => setLeft(x => x - 1), 1000); return () => clearTimeout(i); }, [left, poll, playing]);
  useEffect(() => {
    if (!wait) return; setSecs(0); let stop = false;
    const go = () => (wait === 'find' ? api<{ m: Match | null }>('/game/find', { method: 'POST' }) : api<{ m: Match | null }>('/game/state')).then(r => { if (!stop && r.m && !r.m.end && !r.m.bot) take(r.m); }).catch(e => { if (wait === 'find' && !stop) { say(e); setWait(null); } });
    void go(); const i = setInterval(() => { setSecs(x => x + 1); void go(); }, 1200); return () => { stop = true; clearInterval(i); if (wait === 'find') api('/game/stop', { method: 'POST' }).catch(() => {}); };
  }, [wait, take]);

  // Kuch chizig'i
  const aiming = !!m && !m.end && !playing && !m.sent && m.role === 'shoot' && zone !== null;
  useEffect(() => { if (!aiming) return; let r = 0; const t0 = performance.now(), f = (n: number) => { const x = ((n - t0) / 950) % 2; power.current = Math.round((x < 1 ? x : 2 - x) * 100); if (bar.current) bar.current.style.left = power.current + '%'; r = requestAnimationFrame(f); }; r = requestAnimationFrame(f); return () => cancelAnimationFrame(r); }, [aiming]);

  const post = async (path: string, body?: unknown) => { setBusy(true); try { const r = await api<{ m: Match }>(path, { method: 'POST', body }); take(r.m); } catch (e) { say(e); } finally { if (alive.current) setBusy(false); } };
  const move = (z: number, p = 0) => post('/game/move', { n: m!.n, z, p });
  const pick = (z: number) => { if (busy) return; sound('step'); setZone(z); st.current?.aim(z); if (m!.role === 'dive') void move(z); };
  const home = () => { cur.current = null; setM(null); setZone(null); setWait(null); setAsk(false); st.current?.set('home'); loadInfo(); };
  const quit = async () => { await api('/game/leave', { method: 'POST' }).catch(() => {}); home(); };
  const share = async () => { setBusy(true); try { const r = await api<{ url: string }>('/game/invite', { method: 'POST' }), u = `https://t.me/share/url?url=${encodeURIComponent(r.url)}&text=${encodeURIComponent(t("⚽ Penalti 3D: meni yuta olasanmi? O'yin bepul."))}`; setLink(u); setWait('friend'); tg?.openTelegramLink ? tg.openTelegramLink(u) : window.open(u); } catch (e) { say(e); } finally { setBusy(false); } };
  const back = () => m && !m.end ? setAsk(true) : m ? home() : wait ? setWait(null) : onClose();
  const hist = m ? m.hist.slice(0, shown) : [], sc = [0, 1].map(s => hist.filter(k => k.s === s && k.out === 'goal').length);
  const dots = (s: 0 | 1) => { const a = hist.filter(k => k.s === s), n = Math.max(5, a.length); return <span className="pk-dots">{Array.from({ length: n }, (_, i) => <i key={i} className={a[i] ? (a[i].out === 'goal' ? 'g' : 'x') : ''} />)}</span>; };
  const turn = !!m && !m.end && !playing && !m.sent;

  return createPortal(<div className="pk" style={pad ? { ['--pkt' as any]: pad + 'px' } : undefined}>
    <canvas ref={cv} />
    <div className="pk-top"><button className="pk-ic" onClick={back} aria-label="Orqaga"><Icon n="x" size={20} /></button>
      {m && <div className="pk-score"><div><b data-raw="1">{m.me}</b>{dots(0)}</div><strong>{`${sc[0]} : ${sc[1]}`}</strong><div><b data-raw="1">{m.bot ? `🤖 ${m.foe}` : m.foe}</b>{dots(1)}</div></div>}
      <div className="pk-side">{can && <button className="pk-ic" onClick={toggleFull} aria-label={full ? 'Asliga qaytarish' : "To'liq ekran"}><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d={full ? 'M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5' : 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5'} /></svg></button>}<button className="pk-ic" onClick={() => { const v = !mute; setMute(v); try { localStorage.setItem('pkMute', v ? '1' : '0'); } catch { /* ignore */ } }} aria-label="Ovoz">{mute ? '🔇' : '🔊'}</button></div></div>
    {err && <div className="pk-err">{t(err)}</div>}
    {bad && <div className="pk-panel"><h2>3D ochilmadi</h2><p>Telegram ilovasini yangilab, qayta urinib ko'ring.</p><button className="btn full" onClick={onClose}>Yopish</button></div>}
    {!bad && !m && !wait && <div className="pk-home">
      <h1>Penalti 3D</h1><p>Bepul o'yin. Yutsangiz, kubok olasiz.</p>
      {info && <div className="pk-stat"><div><b>{`🏆 ${info.cups}`}</b><small>kubok</small></div><div><b>{info.place ? `#${info.place}` : '—'}</b><small>bu hafta</small></div><div><b>{info.wins}</b><small>g'alaba</small></div></div>}
      <div className="pk-lv">{([[1, 'Oson', 3], [2, "O'rta", 6], [3, 'Qiyin', 10]] as const).map(([l, n, c]) => <button key={l} disabled={busy} onClick={() => post('/game/bot', { lvl: l })}><span>🤖</span><b>{n}</b><small>{`+${c} 🏆`}</small></button>)}</div>
      <button className="btn full" disabled={busy} onClick={share}>Do'stni chaqirish</button><button className="btn full pk-sec" disabled={busy} onClick={() => setWait('find')}>Tasodifiy raqib</button>
      {info && info.botLeft === 0 && <p className="pk-note">Bugun robotdan 60 ta kubok oldingiz. Odamlar bilan o'ynasangiz, yana qo'shiladi.</p>}
      {!!info?.top.length && <div className="pk-list"><h3>Hafta reytingi</h3>{info.top.map((x, i) => <div key={i} className={x.me ? 'me' : ''}><i>{i + 1}</i><b data-raw="1">{x.name}</b><span>{`${x.cups} 🏆`}</span></div>)}</div>}
    </div>}
    {wait && <div className="pk-panel"><h2>{wait === 'find' ? 'Raqib qidiryapmiz…' : "Do'stingizni kutyapmiz…"}</h2>
      {wait === 'find' ? (secs > 9 ? <><p>Hozir onlayn raqib yo'q. Robot bilan o'ynab turing.</p><button className="btn full" disabled={busy} onClick={() => { setWait(null); void post('/game/bot', { lvl: 2 }); }}>Robot bilan o'ynash</button></> : <p>Bir necha soniya kuting.</p>) : <><p>Havola 30 daqiqa ishlaydi. Do'stingiz kirsa, botdan xabar keladi.</p><button className="btn full" onClick={() => tg?.openTelegramLink ? tg.openTelegramLink(link) : window.open(link)}>Havolani yana yuborish</button></>}
      <button className="btn full pk-sec" onClick={() => setWait(null)}>Bekor qilish</button></div>}
    {turn && size > 0 && st.current && <div className="pk-zones">{[0, 1, 2, 3, 4, 5].map(z => <button key={z} aria-label={`Joy ${z + 1}`} data-z={z} className={zone === z ? 'on' : ''} disabled={busy} style={st.current!.spot(z)} onClick={() => pick(z)} />)}</div>}
    {flash && <div className={'pk-flash ' + (flash.good ? 'ok' : 'no')}>{flash.t}</div>}
    {m && !m.end && !playing && <div className="pk-dock">
      {m.sent ? <p>Raqib tanlayapti…</p> : m.role === 'dive' ? <p><b>Siz darvozadasiz.</b> Qayerga sakraysiz?</p> : zone === null ? <p><b>Siz tepasiz.</b> Darvozadan joy tanlang.</p> : <><p>Belgi yashilda turganda bosing.</p><div className="pk-bar"><i ref={bar as any} /></div><button className="btn full pk-kick" disabled={busy} onClick={() => move(zone, power.current)}>ZARBA</button></>}
      {poll && left > 0 && <small>{`${left} soniya`}</small>}</div>}
    {m && m.end && !playing && <div className="pk-panel"><h2 className={m.res}>{m.res === 'win' ? 'Yutdingiz!' : m.res === 'draw' ? 'Durang' : 'Yutqazdingiz'}</h2><strong className="pk-big">{`${m.score[0]} : ${m.score[1]}`}</strong>
      {m.why === 'left' ? <p>{m.res === 'win' ? "Raqib o'yindan chiqdi." : "O'yindan chiqdingiz."}</p> : m.why === 'time' && <p>{m.res === 'win' ? 'Raqib vaqtida yurmadi.' : 'Vaqtida yurmadingiz.'}</p>}
      <p className="pk-cup">{m.cups > 0 ? `+${m.cups} 🏆` : m.cups < 0 ? `${m.cups} 🏆` : "Kubok o'zgarmadi"}</p>
      <button className="btn full" disabled={busy} onClick={() => m.bot ? post('/game/bot', { lvl: m.bot }) : (home(), setWait('find'))}>{m.bot ? "Yana o'ynash" : 'Yangi raqib'}</button><button className="btn full pk-sec" onClick={home}>Bosh menyu</button></div>}
    {ask && <div className="pk-panel"><h2>Chiqasizmi?</h2><p>O'yin tugamagan. Chiqsangiz, yutqazgan hisoblanasiz.</p><button className="btn full" onClick={() => setAsk(false)}>O'yinga qaytish</button><button className="btn full pk-sec" onClick={quit}>Chiqish</button></div>}
  </div>, document.body);
}

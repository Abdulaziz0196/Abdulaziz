import { useCallback, useEffect, useRef, useState } from 'react';
import { Icon } from './Icon';

export interface Msg { id: number; from_admin: number; kind: 'text' | 'image' | 'voice' | 'video'; body: string; media_url: string | null; created_at: number }
export interface ChatData { messages: Msg[]; adminOnline: boolean }
type Payload = { text?: string; mime?: string; data?: string };

const hm = (t: number) => { const d = new Date(t * 1000); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
const toB64 = (b: Blob) => new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] || ''); r.onerror = () => no(new Error('Fayl o\'qilmadi')); r.readAsDataURL(b); });
async function shrink(f: File): Promise<{ mime: string; data: string }> {
  const url = URL.createObjectURL(f);
  try {
    const img = await new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('Rasm ochilmadi')); i.src = url; });
    const k = Math.min(1, 1280 / Math.max(img.width, img.height)), c = document.createElement('canvas');
    c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
    return { mime: 'image/jpeg', data: c.toDataURL('image/jpeg', 0.82).split(',')[1] };
  } finally { URL.revokeObjectURL(url); }
}

/** Shared chat window: the Mini App talks to admin, the admin panel talks to one user. `mine` says which side the viewer is. */
export function ChatView({ load, send, mine, title, online, toast }: { load: () => Promise<ChatData>; send: (p: Payload) => Promise<ChatData>; mine: (m: Msg) => boolean; title?: string; online?: boolean; toast: (t: string) => void }) {
  const [msgs, setMsgs] = useState<Msg[]>([]), [on, setOn] = useState(false), [text, setText] = useState(''), [busy, setBusy] = useState(false);
  const [rec, setRec] = useState<{ t: number } | null>(null);
  const end = useRef<HTMLDivElement>(null), mr = useRef<{ r: MediaRecorder; chunks: Blob[]; stream: MediaStream; cancel: boolean } | null>(null), tick = useRef(0);
  const apply = (d: ChatData) => { setMsgs(d.messages); setOn(d.adminOnline); };
  const refresh = useCallback(() => { if (!document.hidden) load().then(apply).catch(() => {}); }, [load]);
  useEffect(() => { refresh(); const t = setInterval(refresh, 4000); return () => clearInterval(t); }, [refresh]);
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [msgs.length]);
  useEffect(() => () => { mr.current?.stream.getTracks().forEach(t => t.stop()); clearInterval(tick.current); }, []);

  const post = async (p: Payload) => { setBusy(true); try { apply(await send(p)); } catch (e: any) { toast(e.message || 'Yuborilmadi'); } finally { setBusy(false); } };
  const sendText = async () => { const t = text.trim(); if (!t || busy) return; setText(''); await post({ text: t }); };
  const pickImage = async (f?: File) => { if (!f) return; try { await post(await shrink(f)); } catch (e: any) { toast(e.message); } };
  const pickMedia = async (f: File | undefined, max: number, what: string) => {
    if (!f) return;
    if (f.size > max) return toast(`${what} juda katta (${max >> 20} MB gacha). Qisqaroq yuboring`);
    try { await post({ mime: f.type || 'video/mp4', data: await toB64(f) }); } catch (e: any) { toast(e.message); }
  };

  const startRec = async () => {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') return toast('Bu qurilmada ovoz yozib bo\'lmaydi');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'].find(m => MediaRecorder.isTypeSupported(m));
      const r = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined), chunks: Blob[] = [];
      const h = { r, chunks, stream, cancel: false }; mr.current = h;
      r.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
      r.onstop = async () => {
        stream.getTracks().forEach(t => t.stop()); clearInterval(tick.current); setRec(null);
        if (h.cancel || !chunks.length) return;
        const blob = new Blob(chunks, { type: r.mimeType || mime || 'audio/webm' });
        await post({ mime: blob.type, data: await toB64(blob) });
      };
      r.start(); setRec({ t: 0 });
      tick.current = window.setInterval(() => setRec(s => { if (s && s.t >= 119) r.state === 'recording' && r.stop(); return s ? { t: s.t + 1 } : s; }), 1000);
    } catch { toast('Mikrofonga ruxsat bering'); }
  };
  const stopRec = (cancel: boolean) => { const h = mr.current; if (!h || h.r.state !== 'recording') return; h.cancel = cancel; h.r.stop(); };

  const bubble = (m: Msg) => (<div key={m.id} className={'msg ' + (mine(m) ? 'me' : 'them')}>
    {m.kind === 'image' && m.media_url && <a href={m.media_url} target="_blank" rel="noreferrer"><img src={m.media_url} loading="lazy" alt="" /></a>}
    {m.kind === 'voice' && m.media_url && <audio controls preload="none" src={m.media_url} />}
    {m.kind === 'video' && m.media_url && <video controls playsInline preload="metadata" src={m.media_url} />}
    {m.body && <p>{m.body}</p>}<small>{hm(m.created_at)}</small></div>);

  return (<div className="chat">
    <div className="chead"><b>{title || 'Admin bilan chat'}</b>{online === undefined ? <span className={'dot' + (on ? ' on' : '')}>{on ? 'Online' : 'Oflayn'}</span> : null}</div>
    <div className="cbody">{msgs.length === 0 ? <p className="sub" style={{ textAlign: 'center', margin: 'auto' }}>Savolingizni yozing, admin javob beradi.</p> : msgs.map(bubble)}<div ref={end} /></div>
    {rec ? <div className="cbar rec"><button className="ib bad" onClick={() => stopRec(true)} title="Bekor"><Icon n="trash" size={18} /></button>
      <span className="recdot" /> <b>{Math.floor(rec.t / 60)}:{String(rec.t % 60).padStart(2, '0')}</b><span className="sub" style={{ flex: 1 }}>Yozilmoqda…</span>
      <button className="ib send" onClick={() => stopRec(false)} title="Yuborish"><Icon n="send" size={18} /></button></div>
    : <div className="cbar">
      <label className="ib" title="Rasm"><Icon n="image" size={18} /><input type="file" accept="image/*" hidden onChange={e => { pickImage(e.target.files?.[0]); e.target.value = ''; }} /></label>
      <label className="ib" title="Video"><Icon n="video" size={18} /><input type="file" accept="video/*" hidden onChange={e => { pickMedia(e.target.files?.[0], 12 << 20, 'Video'); e.target.value = ''; }} /></label>
      <input className="cin" value={text} placeholder="Xabar yozing…" maxLength={1000} onChange={e => setText(e.target.value)} onKeyDown={e => e.key === 'Enter' && sendText()} />
      {text.trim() ? <button className="ib send" disabled={busy} onClick={sendText} title="Yuborish"><Icon n="send" size={18} /></button>
        : <button className="ib" disabled={busy} onClick={startRec} title="Ovozli xabar"><Icon n="mic" size={18} /></button>}
    </div>}
  </div>);
}

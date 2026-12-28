// Chat: har kim o'z tilida yozadi yoki gapiradi, boshqalar uni o'z tilida o'qiydi. Tarjima bepul va o'chiriladi.
import { tr, lang, LANGS, phrase } from './i18n.js';
const VOICE = { uz: 'uz-UZ', ru: 'ru-RU', en: 'en-US' }, memo = new Map(), SR = window.SpeechRecognition || window.webkitSpeechRecognition;
const $ = id => document.getElementById(id), esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`), known = l => LANGS.some(x => x[0] === l);
export const clean = s => String(s ?? '').replace(/[\p{Cc}\u202a-\u202e\u2066-\u2069]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 160);
// Yozuvga qarab tilni topamiz: interfeysi o'zbekcha odam ruscha yozishi ham mumkin.
export const guess = (t, ui) => /[а-яё]/i.test(t) ? /[ўқғҳ]/i.test(t) ? 'uz' : 'ru' : ui !== 'ru' ? ui : /[og]['‘’ʻʼ`]|q(?!u)|\b(men|sen|bu|va|ha|qani|kel|bor|nima|salom)\b/i.test(t) ? 'uz' : 'en';
const ask = (u, o) => fetch(u, { ...o, signal: AbortSignal.timeout(6000) }).then(r => r.ok ? r.json() : {}).catch(() => ({}));
const plain = s => new DOMParser().parseFromString(String(s || ''), 'text/html').documentElement.textContent;
// Tartib: o'yin lug'ati (internetsiz), o'z serverimiz (kaliti bo'lsa), MyMemory bepul xizmati. Bo'lmasa bo'sh satr.
export async function translate(t, from, to, own) { if (from === to) return t; const k = from + to + t; if (memo.has(k)) return memo.get(k); let r = phrase(t, from, to);
  if (!r && own) r = (await ask('translate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ t, from, to }) })).t;
  if (!r) { const j = await ask('https://api.mymemory.translated.net/get?' + new URLSearchParams({ q: t, langpair: from + '|' + to })); if (+j.responseStatus === 200) r = plain(j.responseData?.translatedText); if (/^MYMEMORY WARNING/i.test(r)) r = ''; }
  r = clean(r); if (r) { if (memo.size > 400) memo.clear(); memo.set(k, r); } return r; }

export function initChat({ N, Net, store, say, toast }) {
  let log = [], unread = 0, rec = null, sentAt = 0; const last = new Map(), auto = () => store.get('tarjima') !== false, open = () => !$('chat').hidden;
  const badge = () => { for (const b of [$('bComm'), $('lChat')]) b.classList.toggle('new', unread > 0); };
  function draw() { $('chT').setAttribute('aria-pressed', auto()); $('chT').textContent = tr(auto() ? 'Tarjima: yoqiq' : "Tarjima: o'chiq"); $('chV').hidden = !SR; $('chV').classList.toggle('live', !!rec); $('chV').textContent = tr(rec ? 'Gapiring...' : 'Gapirish');
    $('chL').innerHTML = log.map(e => { const two = auto() && !e.own && e.out && e.out !== e.t; return `<li class="${e.own ? 'own' : ''}"><b>${esc(e.n)}</b> ${esc(two ? e.out : e.t)}${two ? `<small>${esc(e.t)}</small>` : e.fail && auto() ? `<small>${tr("Tarjima bo'lmadi, asl matn")}</small>` : ''}</li>`; }).join('') || `<li>${tr("Hali xabar yo'q. Birinchi bo'lib yozing!")}</li>`; }
  async function fill(e) { if (e.own || !auto()) return; const to = lang(); if (e.to === to) return; e.to = to; e.fail = false; const own = (await Net.conf()).translate, r = await translate(e.t, e.l, to, own); if (e.to !== to) return; e.out = r; e.fail = !r; }
  async function show(d, own) { const e = { p: d.p, n: d.n, t: d.t, l: d.l, own }; log.unshift(e); log.length = Math.min(log.length, 40); draw(); if (own) return; if (!open()) { unread++; badge(); } await fill(e); draw(); const good = auto() && e.out; say(e.p, e.n, good || e.t, good || e.l === lang()); }
  function send(v) { const t = clean(v), now = performance.now(); if (!t || now - sentAt < 700 || N.mode === 'solo') return false; sentAt = now; const l = guess(t, lang()), me = N.players[N.me], d = { k: 'chat', p: me?.pid, n: me?.name, t, l }; if (N.mode === 'host') Net.cast(d); else Net.toHost({ k: 'chat', t, l }); show(d, true); return true; }
  // Gapirish: brauzer nutqni yozuvga aylantiradi. Telefonda mikrofon bitta, shuning uchun ovozli aloqa shu payt to'xtab turadi.
  async function dictate() { if (rec) return rec.stop(); const r = rec = new SR(), mic = N.mic; r.lang = VOICE[lang()]; r.interimResults = true; draw(); let done = false; if (mic) await Net.setMic(false, true);
    r.onresult = e => { const a = [...e.results]; $('chI').value = clean(a.map(x => x[0].transcript).join('')); if (!done && a.length && a.every(x => x.isFinal)) { done = true; if (send($('chI').value)) $('chI').value = ''; } };
    r.onerror = e => { if (!['aborted', 'no-speech'].includes(e.error)) toast(e.error === 'not-allowed' ? "Mikrofonga ruxsat berilmadi. Brauzer sozlamasidan yoqing" : "Bu telefonda nutqni yozuvga aylantirib bo'lmadi. Yozib yuboring"); }; r.onend = async () => { rec = null; draw(); if (mic) await Net.setMic(true).catch(() => { }); }; try { r.start(); } catch { r.onend(); } }
  $('chF').onsubmit = e => { e.preventDefault(); if (send($('chI').value)) $('chI').value = ''; }; $('chV').onclick = dictate; $('chX').onclick = () => close();
  $('chT').onclick = async () => { store.set('tarjima', !auto()); draw(); await Promise.all(log.map(fill)); draw(); };
  const close = () => { rec?.abort(); $('chat').hidden = true; $('chI').blur(); };
  return { open() { unread = 0; badge(); draw(); $('chat').hidden = false; }, close, isOpen: open, clear() { log = []; unread = 0; badge(); close(); }, relang() { log.forEach(e => e.to = null); draw(); Promise.all(log.map(fill)).then(draw); },
    // xost: mijozdan kelgan xabarni tekshirib, hammaga tarqatadi
    relay(d, i) { const p = N.players[i], now = performance.now(); if (!p || now - (last.get(p.pid) || -1e4) < 500) return; last.set(p.pid, now); const t = clean(d.t), l = known(d.l) ? d.l : 'en'; if (!t) return; const v = { k: 'chat', p: p.pid, n: p.name, t, l }; Net.cast(v); if (!Net.muted.has(p.pid)) show(v); },
    receive(d) { if (d.p === N.players[N.me]?.pid || Net.muted.has(d.p)) return; const t = clean(d.t); if (t) show({ p: d.p, n: clean(d.n).slice(0, 14), t, l: known(d.l) ? d.l : 'en' }); } }; }

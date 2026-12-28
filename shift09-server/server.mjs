// SHIFT 09 serveri: o'yin fayllari + WebRTC signal serveri + TURN uchun vaqtinchalik parol.
import http from 'node:http'; import crypto from 'node:crypto'; import path from 'node:path'; import express from 'express'; import { ExpressPeerServer } from 'peer';
const { PORT = 8080, GAME_DIR = path.resolve(import.meta.dirname, '../docs/shift09'), TURN_HOST = '', TURN_SECRET = '', AZURE_TRANSLATOR_KEY = '', AZURE_TRANSLATOR_REGION = '' } = process.env;
const app = express(), srv = http.createServer(app); app.disable('x-powered-by'); app.set('trust proxy', 1);
app.get('/health', (_, r) => r.send('ok'));
app.get('/config.json', (_, r) => { const ice = [{ urls: 'stun:stun.l.google.com:19302' }]; if (TURN_HOST && TURN_SECRET) { const username = Math.floor(Date.now() / 1000 + 6 * 3600) + ':s9', credential = crypto.createHmac('sha1', TURN_SECRET).update(username).digest('base64'); ice.push({ urls: [`turn:${TURN_HOST}:3478?transport=udp`, `turn:${TURN_HOST}:3478?transport=tcp`], username, credential }); } r.set('Cache-Control', 'no-store').json({ peer: '/peer', ice, translate: !!AZURE_TRANSLATOR_KEY }); });
// Chat tarjimasi (ixtiyoriy). Azure F0 bepul tarifi: limit tugasa pul yechmaydi, xato qaytaradi, o'yin esa MyMemory'ga o'tadi.
const cache = new Map(), hits = new Map(), L = ['uz', 'ru', 'en']; setInterval(() => hits.clear(), 60000).unref();
app.post('/translate', express.json({ limit: '2kb' }), async (q, r) => {
  const { t, from, to } = q.body || {}; if (!AZURE_TRANSLATOR_KEY || typeof t !== 'string' || !t.trim() || t.length > 160 || !L.includes(from) || !L.includes(to)) return r.status(400).json({});
  const key = from + to + t; if (cache.has(key)) return r.json({ t: cache.get(key) }); const n = (hits.get(q.ip) || 0) + 1; hits.set(q.ip, n); if (n > 40) return r.status(429).json({});
  try { const a = await fetch(`https://api.cognitive.microsofttranslator.com/translate?api-version=3.0&from=${from}&to=${to}`, { method: 'POST', signal: AbortSignal.timeout(5000), headers: { 'Content-Type': 'application/json', 'Ocp-Apim-Subscription-Key': AZURE_TRANSLATOR_KEY, ...(AZURE_TRANSLATOR_REGION && { 'Ocp-Apim-Subscription-Region': AZURE_TRANSLATOR_REGION }) }, body: JSON.stringify([{ Text: t }]) }); if (!a.ok) throw new Error('azure ' + a.status);
    const out = (await a.json())[0].translations[0].text; if (cache.size > 5000) cache.clear(); cache.set(key, out); r.json({ t: out }); } catch (e) { console.error('translate:', e.message); r.status(503).json({}); } });
app.use('/peer', ExpressPeerServer(srv, { path: '/', allow_discovery: false, concurrent_limit: 5000, alive_timeout: 60000 }));
app.use(express.static(GAME_DIR, { setHeaders: (r, f) => r.set('Cache-Control', /\.(glb|jpg|woff2)$/.test(f) ? 'public, max-age=604800' : 'no-cache') }));
srv.listen(PORT, () => console.log(`SHIFT 09: http://localhost:${PORT}`));

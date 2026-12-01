'use strict';
// Qobiq bridge: browser (WebSocket) <-> SSH. Run it on a machine you control, behind TLS (wss).
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { WebSocketServer } = require('ws');
const { Client } = require('ssh2');

const TOKEN = process.env.BRIDGE_TOKEN || '';
const PORT = +(process.env.PORT || 8022);
const BIND = process.env.BIND || '127.0.0.1';
const ALLOW_HOSTS = (process.env.ALLOW_HOSTS || '').split(',').map(s => s.trim()).filter(Boolean);
const ALLOW_ORIGINS = (process.env.ALLOW_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);
const TRUST_PROXY = process.env.TRUST_PROXY === '1';
const KEY_FILE = process.env.SSH_KEY_FILE || '';
const KNOWN_HOSTS = process.env.KNOWN_HOSTS_FILE || path.join(__dirname, 'known_hosts.json');
const MAX_SESSIONS = +(process.env.MAX_SESSIONS || 8);

if (require.main === module) {
  if (TOKEN.length < 16) { console.error('BRIDGE_TOKEN kamida 16 belgi bo\'lishi kerak. Masalan: BRIDGE_TOKEN=$(openssl rand -hex 24)'); process.exit(1); }
  if (!ALLOW_HOSTS.length) { console.error('ALLOW_HOSTS belgilang (vergul bilan): masalan ALLOW_HOSTS=example.com,10.0.0.5  (hammasi uchun: *)'); process.exit(1); }
}

const sha = s => crypto.createHash('sha256').update(String(s)).digest();
function tokenOk(t) { return typeof t === 'string' && crypto.timingSafeEqual(sha(t), sha(TOKEN)); }
function hostAllowed(h) { return ALLOW_HOSTS.includes('*') || ALLOW_HOSTS.includes(h); }

// Trust-on-first-use host key pinning between the bridge and the SSH server.
let known = {};
try { known = JSON.parse(fs.readFileSync(KNOWN_HOSTS, 'utf8')); } catch (e) {}
function hostKeyOk(id, fp) {
  if (!known[id]) { known[id] = fp; try { fs.writeFileSync(KNOWN_HOSTS, JSON.stringify(known, null, 2), { mode: 0o600 }); } catch (e) {} return true; }
  return known[id] === fp;
}

// Brute-force throttle: 5 bad tokens per 10 minutes per client address.
const fails = new Map();
function banned(ip) { const f = fails.get(ip); return f && f.n >= 5 && Date.now() - f.t < 600000; }
function noteFail(ip) { const f = fails.get(ip); if (!f || Date.now() - f.t >= 600000) fails.set(ip, { n: 1, t: Date.now() }); else { f.n++; f.t = Date.now(); } }

// ---- static web app (the same origin serves the page and the wss endpoint) ----
const WEB_ROOT = process.env.WEB_ROOT === undefined ? ([path.join(__dirname, '..', 'web'), path.join(__dirname, '..', 'docs', 'terminal')].find(d => fs.existsSync(d)) || '') : process.env.WEB_ROOT;
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml' };
function serveStatic(req, res) {
  const headers = { 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'x-frame-options': 'DENY' };
  let pathname = '/';
  try { pathname = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch (e) { res.writeHead(400, headers); return res.end('bad request'); }
  if (pathname === '/healthz') { res.writeHead(200, Object.assign({ 'content-type': 'text/plain' }, headers)); return res.end('qobiq bridge ok\n'); }
  if (!WEB_ROOT || !fs.existsSync(WEB_ROOT)) { res.writeHead(200, Object.assign({ 'content-type': 'text/plain' }, headers)); return res.end('qobiq bridge ok\n'); }
  if (pathname.endsWith('/')) pathname += 'index.html';
  const file = path.join(WEB_ROOT, path.normalize(pathname));
  if (file !== WEB_ROOT && !file.startsWith(WEB_ROOT + path.sep)) { res.writeHead(403, headers); return res.end('forbidden'); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404, headers); return res.end('not found'); }
    const ext = path.extname(file).toLowerCase();
    res.writeHead(200, Object.assign({ 'content-type': MIME[ext] || 'application/octet-stream', 'cache-control': ext === '.html' || file.endsWith('sw.js') ? 'no-cache' : 'public, max-age=3600' }, headers));
    res.end(data);
  });
}

// ---- persistent SSH sessions: they survive the browser going away ----
const SESSION_TTL = (+(process.env.SESSION_TTL_MIN || 1440)) * 60000;   // default: 24 hours
const BUF_CAP = 512 * 1024;
const sessions = new Map();
function killSession(S, why) {
  if (S.dead) return; S.dead = true; clearTimeout(S.timer); sessions.delete(S.sid);
  try { S.ssh.end(); } catch (e) {}
  if (S.ws && S.ws.readyState === 1) { try { S.ws.send(JSON.stringify({ t: 'closed', msg: why || '' })); } catch (e) {} S.ws.close(); }
}
function pushOut(S, d) {
  S.chunks.push(d); S.size += d.length; S.total += d.length;
  while (S.size > BUF_CAP && S.chunks.length > 1) S.size -= S.chunks.shift().length;
  if (S.ws && S.ws.readyState === 1) S.ws.send(d, { binary: true });
}
function replay(S, ws, rx) {
  const base = S.total - S.size, start = Math.max(rx | 0, base);
  if ((rx | 0) < base) ws.send(JSON.stringify({ t: 'status', msg: '[ulanish uzilgan paytdagi eski chiqishning bir qismi qirqilgan]' }));
  if (start >= S.total) return;
  ws.send(Buffer.concat(S.chunks).subarray(start - base), { binary: true });
}
function attach(S, ws) {
  if (S.ws && S.ws !== ws) { const old = S.ws; S.ws = null; try { old.close(4000, 'replaced'); } catch (e) {} }
  S.ws = ws; clearTimeout(S.timer);
  ws.on('close', () => { if (S.ws === ws) { S.ws = null; if (!S.dead) S.timer = setTimeout(() => killSession(S, 'vaqt tugadi'), SESSION_TTL); } });
}

const server = http.createServer(serveStatic);
const wss = new WebSocketServer({ server, maxPayload: 1 << 20 });

wss.on('connection', (ws, req) => {
  const ip = (TRUST_PROXY && String(req.headers['x-forwarded-for'] || '').split(',')[0].trim()) || req.socket.remoteAddress;
  const origin = req.headers.origin || '';
  const send = o => { if (ws.readyState === 1) ws.send(JSON.stringify(o)); };
  const die = (msg, code) => { send({ t: 'error', msg, code }); ws.close(); };
  if (ALLOW_ORIGINS.length && !ALLOW_ORIGINS.includes(origin)) return ws.close(1008, 'origin');
  if (banned(ip)) return die('Juda ko\'p xato urinish. Keyinroq qayta urining.', 'banned');
  let S = null, started = false;
  const first = setTimeout(() => { if (!started) die('Vaqt tugadi'); }, 15000);
  ws.isAlive = true; ws.on('pong', () => { ws.isAlive = true; });
  const hb = setInterval(() => { if (!ws.isAlive) return ws.terminate(); ws.isAlive = false; try { ws.ping(); } catch (e) {} }, 25000);
  ws.on('close', () => { clearTimeout(first); clearInterval(hb); });
  ws.on('error', () => {});

  ws.on('message', (data, isBinary) => {
    if (isBinary) { if (S && !S.dead) S.stream.write(data); return; }
    let m; try { m = JSON.parse(data.toString()); } catch (e) { return; }
    if (m.t === 'ping') return send({ t: 'pong' });
    if (m.t === 'resize' && S) { S.cols = Math.max(1, m.cols | 0); S.rows = Math.max(1, m.rows | 0); try { S.stream.setWindow(S.rows, S.cols, 0, 0); } catch (e) {} return; }
    if (m.t === 'close' && S) { killSession(S, 'yopildi'); return; }

    if (m.t === 'resume' && !started) {
      started = true; clearTimeout(first);
      if (!tokenOk(m.token)) { noteFail(ip); return die('Token noto\'g\'ri', 'auth'); }
      const T = sessions.get(String(m.sid || ''));
      if (!T || T.dead) return die('Sessiya topilmadi (muddati tugagan yoki serverda yopilgan)', 'nosession');
      S = T; attach(S, ws);
      if (m.cols) { S.cols = Math.max(1, m.cols | 0); S.rows = Math.max(1, m.rows | 0); try { S.stream.setWindow(S.rows, S.cols, 0, 0); } catch (e) {} }
      send({ t: 'ready', sid: S.sid, resumed: true });
      replay(S, ws, m.rx);
      if (!(m.rx | 0)) { try { S.stream.setWindow(S.rows, S.cols + 1, 0, 0); setTimeout(() => { try { S.stream.setWindow(S.rows, S.cols, 0, 0); } catch (e) {} }, 80); } catch (e) {} }  // nudge full-screen apps (tmux, vim) to redraw
      return;
    }

    if (m.t !== 'open' || started) return;
    started = true; clearTimeout(first);
    if (!tokenOk(m.token)) { noteFail(ip); return die('Token noto\'g\'ri', 'auth'); }
    if (sessions.size >= MAX_SESSIONS) return die('Bridge band, keyinroq urining', 'busy');
    const host = String(m.host || ''), port = +m.port || 22, user = String(m.user || '');
    if (!host || !user) return die('Server yoki foydalanuvchi ko\'rsatilmagan');
    if (!hostAllowed(host)) return die('Bu server (' + host + ") bridge ruxsat ro'yxatida yo'q. Bridge serverida /etc/qobiq.env dagi ALLOW_HOSTS ga qo'shing (yoki *), so'ng: systemctl restart qobiq-bridge", 'host');
    const auth = { host, port, username: user, readyTimeout: 15000, keepaliveInterval: 15000, keepaliveCountMax: 6, hostHash: 'sha256',
      hostVerifier: fp => hostKeyOk(host + ':' + port, fp) };
    if (m.useKey) { if (!KEY_FILE) return die('Bridge\'da SSH_KEY_FILE sozlanmagan'); try { auth.privateKey = fs.readFileSync(KEY_FILE); } catch (e) { return die('SSH kalitni o\'qib bo\'lmadi'); } }
    else if (m.password) auth.password = String(m.password);
    else return die('Parol kiritilmagan');
    send({ t: 'status', msg: 'Bridge: ' + host + ':' + port + ' ga ulanilmoqda...' });
    const ssh = new Client();
    ssh.on('ready', () => {
      const cols = Math.max(1, m.cols | 0) || 80, rows = Math.max(1, m.rows | 0) || 24;
      ssh.shell({ term: 'xterm-256color', cols, rows }, (err, st) => {
        if (err) { ssh.end(); return die('Qobiq ochilmadi: ' + err.message); }
        const T = { sid: crypto.randomBytes(16).toString('hex'), ssh, stream: st, ws: null, chunks: [], size: 0, total: 0, timer: null, dead: false, cols, rows };
        sessions.set(T.sid, T); S = T; attach(S, ws);
        st.on('data', d => pushOut(T, d)); st.stderr.on('data', d => pushOut(T, d));
        st.on('close', () => killSession(T, 'Qobiq tugadi'));
        send({ t: 'ready', sid: T.sid });
      });
    });
    ssh.on('error', e => { if (S) killSession(S, 'SSH xato'); else die(e.level === 'client-authentication' ? 'Login yoki parol noto\'g\'ri' : 'SSH xato: ' + e.message, 'ssh'); });
    ssh.on('close', () => { if (S) killSession(S, 'SSH ulanish yopildi'); else ws.close(); });
    ssh.connect(auth);
  });
});

module.exports = { server, wss, sessions };
if (require.main === module) server.listen(PORT, BIND, () => console.log('qobiq bridge ' + BIND + ':' + PORT + ' (hosts: ' + ALLOW_HOSTS.join(',') + ')'));

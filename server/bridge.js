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

const server = http.createServer((req, res) => { res.writeHead(200, { 'content-type': 'text/plain' }); res.end('qobiq bridge ok\n'); });
const wss = new WebSocketServer({ server, maxPayload: 1 << 20 });
let active = 0;

wss.on('connection', (ws, req) => {
  const ip = (TRUST_PROXY && String(req.headers['x-forwarded-for'] || '').split(',')[0].trim()) || req.socket.remoteAddress;
  const origin = req.headers.origin || '';
  const send = o => { if (ws.readyState === 1) ws.send(JSON.stringify(o)); };
  const die = msg => { send({ t: 'error', msg }); ws.close(); };
  if (ALLOW_ORIGINS.length && !ALLOW_ORIGINS.includes(origin)) return ws.close(1008, 'origin');
  if (banned(ip)) return die('Juda ko\'p xato urinish. Keyinroq qayta urining.');
  let ssh = null, stream = null, opened = false;
  const timer = setTimeout(() => { if (!opened) die('Vaqt tugadi'); }, 15000);

  ws.on('message', (data, isBinary) => {
    if (isBinary) { if (stream) stream.write(data); return; }
    let m; try { m = JSON.parse(data.toString()); } catch (e) { return; }
    if (m.t === 'resize' && stream) { stream.setWindow(Math.max(1, m.rows | 0), Math.max(1, m.cols | 0), 0, 0); return; }
    if (m.t !== 'open' || opened) return;
    opened = true; clearTimeout(timer);
    if (!tokenOk(m.token)) { noteFail(ip); return die('Token noto\'g\'ri'); }
    if (active >= MAX_SESSIONS) return die('Bridge band, keyinroq urining');
    const host = String(m.host || ''), port = +m.port || 22, user = String(m.user || '');
    if (!host || !user) return die('Server yoki foydalanuvchi ko\'rsatilmagan');
    if (!hostAllowed(host)) return die('Bu server bridge ruxsat ro\'yxatida yo\'q (ALLOW_HOSTS)');
    const auth = { host, port, username: user, readyTimeout: 15000, keepaliveInterval: 20000, hostHash: 'sha256',
      hostVerifier: fp => hostKeyOk(host + ':' + port, fp) };
    if (m.useKey) { if (!KEY_FILE) return die('Bridge\'da SSH_KEY_FILE sozlanmagan'); try { auth.privateKey = fs.readFileSync(KEY_FILE); } catch (e) { return die('SSH kalitni o\'qib bo\'lmadi'); } }
    else if (m.password) auth.password = String(m.password);
    else return die('Parol kiritilmagan');
    active++;
    send({ t: 'status', msg: 'Bridge: ' + host + ':' + port + ' ga ulanilmoqda...' });
    ssh = new Client();
    ssh.on('ready', () => {
      ssh.shell({ term: 'xterm-256color', cols: Math.max(1, m.cols | 0) || 80, rows: Math.max(1, m.rows | 0) || 24 }, (err, st) => {
        if (err) return die('Qobiq ochilmadi: ' + err.message);
        stream = st; send({ t: 'ready' });
        st.on('data', d => { if (ws.readyState === 1) ws.send(d, { binary: true }); });
        st.stderr.on('data', d => { if (ws.readyState === 1) ws.send(d, { binary: true }); });
        st.on('close', () => { send({ t: 'closed' }); ws.close(); });
      });
    });
    ssh.on('error', e => die(e.level === 'client-authentication' ? 'Login yoki parol noto\'g\'ri' : 'SSH xato: ' + e.message));
    ssh.on('close', () => { ws.close(); });
    ssh.connect(auth);
  });
  ws.on('close', () => { clearTimeout(timer); if (ssh) { if (!ssh._qc) { ssh._qc = 1; active = Math.max(0, active - 1); } try { ssh.end(); } catch (e) {} } });
  ws.on('error', () => {});
});

module.exports = { server, wss };
if (require.main === module) server.listen(PORT, BIND, () => console.log('qobiq bridge ' + BIND + ':' + PORT + ' (hosts: ' + ALLOW_HOSTS.join(',') + ')'));

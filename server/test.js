'use strict';
// Self-test: fake SSH server + bridge + WebSocket client.
process.env.BRIDGE_TOKEN = 'test-token-0123456789abcdef';
process.env.ALLOW_HOSTS = '127.0.0.1';
process.env.KNOWN_HOSTS_FILE = require('os').tmpdir() + '/qobiq-test-known-' + process.pid + '.json';
const assert = require('assert');
const { Server, utils } = require('ssh2');
const WebSocket = require('ws');
const { server, sessions } = require('./bridge');

const hostKey = utils.generateKeyPairSync('ed25519').private;
const fake = new Server({ hostKeys: [hostKey] }, c => {
  c.on('authentication', ctx => ctx.method === 'password' && ctx.username === 'user' && ctx.password === 'pw' ? ctx.accept() : ctx.reject());
  c.on('ready', () => c.on('session', acc => {
    const s = acc();
    s.on('pty', a => a()); s.on('window-change', a => a && a());
    s.on('shell', a => { const st = a(); st.write('welcome\r\n'); st.on('data', d => st.write('echo:' + d)); });
  }));
});

function talk(openMsg, wantReady, input) {
  return new Promise(res => {
    const ws = new WebSocket('ws://127.0.0.1:' + server.address().port); ws.binaryType = 'arraybuffer';
    const out = { text: '', msgs: [] };
    ws.on('open', () => ws.send(JSON.stringify(openMsg)));
    ws.on('message', (d, bin) => {
      if (!bin) { const m = JSON.parse(d.toString()); out.msgs.push(m); if (m.t === 'ready' && input) ws.send(Buffer.from(input)); if (m.t === 'error') ws.close(); }
      else { out.text += Buffer.from(d).toString(); if (input && out.text.includes('echo:')) ws.close(); }
    });
    ws.on('close', () => res(out));
    setTimeout(() => ws.close(), 6000);
  });
}

fake.listen(0, '127.0.0.1', () => server.listen(0, '127.0.0.1', async () => {
  const sp = fake.address().port;
  const base = { t: 'open', token: process.env.BRIDGE_TOKEN, host: '127.0.0.1', port: sp, user: 'user', password: 'pw', cols: 80, rows: 24 };
  let r = await talk(base, true, 'hello');
  assert(r.msgs.some(m => m.t === 'ready'), 'ready expected'); assert(r.text.includes('welcome') && r.text.includes('echo:hello'), 'shell io: ' + r.text);
  console.log('ok  shell session works');
  r = await talk(Object.assign({}, base, { token: 'wrong-token-wrong-token' }));
  assert(r.msgs.some(m => m.t === 'error' && /Token/.test(m.msg))); console.log('ok  wrong token rejected');
  r = await talk(Object.assign({}, base, { host: 'evil.example' }));
  assert(r.msgs.some(m => m.t === 'error' && /ruxsat/.test(m.msg))); console.log('ok  host outside ALLOW_HOSTS rejected');
  r = await talk(Object.assign({}, base, { password: 'bad' }));
  assert(r.msgs.some(m => m.t === 'error' && /parol/i.test(m.msg))); console.log('ok  wrong ssh password rejected');

  // --- persistence: session survives a dropped WebSocket and is resumed ---
  function conn() { return new Promise(res => { const ws = new WebSocket('ws://127.0.0.1:' + server.address().port); ws.binaryType = 'arraybuffer'; ws.text = ''; ws.msgs = []; ws.on('message', (d, bin) => { if (bin) ws.text += Buffer.from(d).toString(); else ws.msgs.push(JSON.parse(d.toString())); }); ws.on('open', () => res(ws)); }); }
  const wait = (f, ms = 4000) => new Promise((res, rej) => { const t0 = Date.now(); (function k() { if (f()) return res(); if (Date.now() - t0 > ms) return rej(new Error('timeout: ' + f)); setTimeout(k, 30); })(); });
  let a = await conn(); a.send(JSON.stringify(base));
  await wait(() => a.msgs.some(m => m.t === 'ready')); const sid = a.msgs.find(m => m.t === 'ready').sid; assert(sid && sid.length === 32);
  await wait(() => a.text.includes('welcome')); const rx = Buffer.byteLength(a.text);
  a.terminate(); await new Promise(r => setTimeout(r, 200));
  assert(sessions.has(sid), 'session must outlive the socket'); console.log('ok  session kept alive after socket drop');
  let b = await conn(); b.send(JSON.stringify({ t: 'resume', token: base.token, sid, rx, cols: 80, rows: 24 }));
  await wait(() => b.msgs.some(m => m.t === 'ready' && m.resumed));
  b.send(Buffer.from('again')); await wait(() => b.text.includes('echo:again'));
  assert(!b.text.includes('welcome'), 'no duplicate replay when rx is current'); console.log('ok  resumed, no duplicate output, input works');
  let c2 = await conn(); c2.send(JSON.stringify({ t: 'resume', token: base.token, sid, rx: 0, cols: 80, rows: 24 }));
  await wait(() => c2.msgs.some(m => m.t === 'ready')); await wait(() => c2.text.includes('welcome'));
  console.log('ok  full replay when rx=0 (page reloaded)');
  const big = ('x'.repeat(99) + '\n').repeat(2000);   // 200 KB paste
  c2.text = ''; c2.send(Buffer.from(big));
  await wait(() => c2.text.length >= big.length + 5, 8000);
  assert(c2.text.replace(/echo:/g, '').length >= big.length, 'large paste must arrive in full'); console.log('ok  200 KB paste passes through in full');
  let d2 = await conn(); d2.send(JSON.stringify({ t: 'resume', token: 'wrong-token-wrong-token', sid, rx: 0 }));
  await wait(() => d2.msgs.some(m => m.t === 'error')); assert(d2.msgs[0].code === 'auth'); console.log('ok  resume needs the token');
  c2.send(JSON.stringify({ t: 'close' })); await new Promise(r => setTimeout(r, 300));
  assert(!sessions.has(sid)); console.log('ok  explicit close ends the session');
  let e2 = await conn(); e2.send(JSON.stringify({ t: 'resume', token: base.token, sid })); await wait(() => e2.msgs.some(m => m.t === 'error'));
  assert(e2.msgs[0].code === 'nosession'); console.log('ok  closed session cannot be resumed');
  const http = require('http');
  const get = p => new Promise(res => http.get({ port: server.address().port, host: '127.0.0.1', path: p }, r => { let t = ''; r.on('data', x => t += x); r.on('end', () => res({ s: r.statusCode, t })); }));
  let g = await get('/'); assert(g.s === 200 && /Qobiq Terminal/.test(g.t)); g = await get('/../server/bridge.js'); assert(g.s !== 200 || !/BRIDGE_TOKEN/.test(g.t)); g = await get('/%2e%2e/server/bridge.js'); assert(!/BRIDGE_TOKEN/.test(g.t));
  console.log('ok  web app served, path traversal blocked');
  process.exit(0);
}));

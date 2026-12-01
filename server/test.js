'use strict';
// Self-test: fake SSH server + bridge + WebSocket client.
process.env.BRIDGE_TOKEN = 'test-token-0123456789abcdef';
process.env.ALLOW_HOSTS = '127.0.0.1';
process.env.KNOWN_HOSTS_FILE = require('os').tmpdir() + '/qobiq-test-known-' + process.pid + '.json';
const assert = require('assert');
const { Server, utils } = require('ssh2');
const WebSocket = require('ws');
const { server } = require('./bridge');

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
  process.exit(0);
}));

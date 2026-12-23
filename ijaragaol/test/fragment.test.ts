import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Fragment, telegramLogin } from '../server/fragment.ts';

function site(o: { error?: string } = {}) {
  const st = { tg: false, wallet: '' as string, calls: [] as any[], pend: 1 };
  const page = () => `<script>ajInit({"apiUrl":"\\/api?hash=ab","unauth":${!st.tg}});Login.init({"client_id":77,"x":1});Wallet.init({"address":${st.wallet ? `"${st.wallet}"` : 'false'},"ton_proof":"pp","version":2});</script>`;
  const f = (async (u: string, i: any) => {
    if (i.method === 'GET') return new Response(page(), { headers: { 'set-cookie': 'stel_ssid=s1; path=/' } });
    assert.match(i.headers.cookie, /stel_ssid=s1/); assert.match(u, /\/api\?hash=ab$/);
    const b = Object.fromEntries(i.body); st.calls.push(b);
    if (b.method === 'logIn') { assert.deepEqual(JSON.parse(decodeURIComponent(Buffer.from(b.auth, 'base64').toString())), { id_token: 'a.b.c' }); st.tg = true; }
    if (b.method === 'checkTonProofAuth') { if (st.pend-- > 0) return Response.json({ pending: true }); assert.equal(JSON.parse(b.proof), 'pp'); st.wallet = 'w'; return Response.json({ verified: true }); }
    if (b.method === 'tonLogOut') st.wallet = '';
    if (b.method === 'assignToTgAccount') { assert.ok(st.tg && st.wallet); if (o.error) return Response.json({ error: o.error }); }
    return Response.json({ ok: true });
  }) as any;
  return { st, fr: new Fragment(f, 1) };
}
const sign = (p: string) => ({ account: {}, device: {}, proof: p });

test("fragment: kiradi, hamyonni ulaydi, faqat bitta username'ni yechadi va hamyonni uzadi", async () => {
  const { st, fr } = site(); let logins = 0; const login = async (id: number) => { assert.equal(id, 77); logins++; return { id_token: 'a.b.c' }; };
  await fr.unassign('Vip_iiv', sign, login);
  const a = st.calls.filter(c => c.method === 'assignToTgAccount'); assert.deepEqual(a, [{ type: '1', username: 'vip_iiv', assign_to: '', method: 'assignToTgAccount' }]);
  assert.equal(st.wallet, ''); await fr.unassign('x1234', sign, login); assert.equal(logins, 1, 'Telegram kirishi saqlanadi');
});
test('fragment: xato va qayta ijara', async () => {
  const e = site({ error: 'Access denied' }); await assert.rejects(e.fr.unassign('a', sign, async () => ({ id_token: 'a.b.c' })), /Access denied/); assert.equal(e.st.wallet, '');
  const r = site(); await assert.rejects(r.fr.unassign('a', sign, async () => ({ id_token: 'a.b.c' }), () => false), /qayta ijaraga/); assert.ok(!r.st.calls.some(c => c.method === 'assignToTgAccount'));
});
test('telegram kirish: faqat rasmiy havola qabul qilinadi', async () => {
  const tok = 'h.' + Buffer.from('{"id":9}').toString('base64url') + '.s';
  const mk = (url: string) => (async (u: string) => Response.json(new URL(u).searchParams.get('code') === 'T' ? { result: tok } : { url })) as any;
  assert.deepEqual(await telegramLogin(77, async () => 'https://oauth.telegram.org/x?token=T', mk('tg://resolve?domain=oauth&startapp=1')), { id_token: tok, user: { id: 9 } });
  await assert.rejects(telegramLogin(77, async () => assert.fail(), mk('https://evil.example')), /kelmadi/);
  await assert.rejects(telegramLogin(77, async () => 'https://oauth.telegram.org/x', mk('tg://resolve?domain=oauth&startapp=1')), /tasdiqlanmadi/);
});

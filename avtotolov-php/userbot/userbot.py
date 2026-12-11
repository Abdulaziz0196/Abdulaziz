#!/usr/bin/env python3
"""AvtoTolov Userbot xizmati.

Foydalanuvchi rozi bo'lib telefon raqami orqali ulangan Telegram hisobini tinglaydi, lekin FAQAT
HUMO Card / CardXabar botlaridan kelgan xabarlarni oladi (boshqa yozishmalar umuman o'qilmaydi va saqlanmaydi).
Sessiya Fernet bilan shifrlanib saqlanadi. Botdan buyruqlar bazadagi ub_jobs jadvali orqali keladi.
"""
import asyncio, json, logging, os, re, sqlite3, subprocess, time, urllib.parse, urllib.request

from cryptography.fernet import Fernet
from telethon import TelegramClient, events, errors
from telethon.sessions import StringSession

CFG = json.load(open(os.environ.get('UB_CONFIG', '/var/lib/avtotolov/ub.json')))
DB_PATH = CFG['db']
FERNET = Fernet(CFG['key'].encode())
BOTS = [b.lstrip('@') for b in CFG.get('bots', ['HUMOcardbot', 'CardXabarBot'])]
log = logging.getLogger('ub')

clients = {}     # uid -> ulangan (ishlayotgan) klient
pending = {}     # uid -> {client, phone, hash} login jarayonida


def db():
    c = sqlite3.connect(DB_PATH, timeout=10)
    c.row_factory = sqlite3.Row
    return c


def bot_api(method, **p):
    try:
        data = urllib.parse.urlencode(p).encode()
        with urllib.request.urlopen(urllib.request.Request(f"https://api.telegram.org/bot{CFG['token']}/{method}", data), timeout=15) as r:
            return json.load(r)
    except Exception as e:  # tarmoq xatosi xizmatni to'xtatmasin
        log.warning('bot_api %s: %s', method, e)


def say(uid, text):
    bot_api('sendMessage', chat_id=uid, text=text, parse_mode='HTML')


def set_user(uid, **kv):
    with db() as c:
        c.execute(f"UPDATE users SET {', '.join(k + '=?' for k in kv)} WHERE id=?", [*kv.values(), uid])


def norm_code(s):
    return re.sub(r'\D', '', s or '')


def mask_phone(p):
    return p[:5] + '***' + p[-2:] if len(p) > 8 else p


async def new_client(session=''):
    return TelegramClient(StringSession(session), int(CFG['api_id']), CFG['api_hash'], device_model='AvtoTolov', app_version='1.0', system_version='Server')


async def start_listener(uid, client):
    """Faqat HUMO Card / CardXabar botlaridan kelgan kiruvchi xabarlarni tinglaydi."""
    ids = []
    for b in BOTS:
        try:
            ids.append((await client.get_entity(b)).id)
        except Exception as e:
            log.warning('bot topilmadi %s: %s', b, e)
    if not ids:
        log.error('uid=%s: tinglanadigan bot yo\'q', uid)
        return

    @client.on(events.NewMessage(incoming=True, from_users=ids))
    async def on_msg(event):
        text = event.raw_text or ''
        if not text:
            return
        try:
            sender = await event.get_sender()
            uname = getattr(sender, 'username', '') or ''
            subprocess.run([CFG.get('php', 'php'), CFG['internal'], str(uid), str(event.chat_id), str(event.id), uname], input=text.encode(), timeout=30, check=False)
        except Exception as e:
            log.warning('internal xato: %s', e)
    clients[uid] = client


async def finish_login(uid, client, phone):
    sess = client.session.save()
    enc = FERNET.encrypt(sess.encode()).decode()
    with db() as c:
        c.execute('INSERT OR REPLACE INTO ub_sessions(user_id,enc,phone,created) VALUES(?,?,?,?)', (uid, enc, phone, int(time.time())))
    set_user(uid, ub_on=1, ub_phone=mask_phone(phone), state='', sdata='{}')
    pending.pop(uid, None)
    await start_listener(uid, client)
    say(uid, "✅ <b>Telegram hisob muvaffaqiyatli ulandi!</b>\nEndi HUMO Card / CardXabar xabarlari kuzatiladi.")


async def job_phone(uid, phone):
    old = pending.pop(uid, None)
    if old:
        await old['client'].disconnect()
    client = await new_client()
    await client.connect()
    try:
        sent = await client.send_code_request(phone)
    except errors.FloodWaitError as e:
        await client.disconnect()
        say(uid, f"⏳ <b>Telegram cheklovi:</b> iltimos, {e.seconds} soniyadan so'ng qayta urinib ko'ring.")
        return
    except (errors.PhoneNumberInvalidError, errors.PhoneNumberBannedError):
        await client.disconnect()
        say(uid, "❌ Telefon raqami noto'g'ri.\n\n📱 Qaytadan kiriting:")
        return
    pending[uid] = {'client': client, 'phone': phone, 'hash': sent.phone_code_hash, 'ts': time.time()}
    set_user(uid, state='ubcode')
    say(uid, f"📩 <b>Tasdiqlash kodi yuborildi!</b>\n({phone})\n\n⚠️ <b>DIQQAT:</b> kod SMS emas, <b>Telegram ilovangiz ichidagi rasmiy «Telegram» (777000) chatiga</b> keladi.\n\n"
             "🔐 Kelgan 5 xonali kodni kiriting. Telegram bloklamasligi uchun raqamlar orasiga nuqta yoki bo'sh joy qo'ying (masalan: <code>1.2.3.4.5</code>).")


async def job_code(uid, code):
    p = pending.get(uid)
    if not p:
        set_user(uid, state='')
        return say(uid, "Jarayon topilmadi. Qaytadan boshlang: 🏦 Kassalarim → Telegram ulash.")
    try:
        await p['client'].sign_in(phone=p['phone'], code=norm_code(code), phone_code_hash=p['hash'])
    except errors.SessionPasswordNeededError:
        set_user(uid, state='ubpass')
        return say(uid, "🔐 Hisobingizda 2 bosqichli parol bor. Parolni kiriting (xabar avtomatik o'chiriladi):")
    except errors.PhoneCodeInvalidError:
        return say(uid, "❌ Kod noto'g'ri. Qaytadan kiriting:")
    except (errors.PhoneCodeExpiredError, errors.PhoneCodeEmptyError):
        await p['client'].disconnect(); pending.pop(uid, None)
        set_user(uid, state='ubphone')
        return say(uid, "⌛ Kod muddati tugadi.\n\n📱 Telefon raqamini qaytadan kiriting:")
    except errors.FloodWaitError as e:
        return say(uid, f"⏳ Telegram cheklovi: {e.seconds} soniyadan so'ng urinib ko'ring.")
    await finish_login(uid, p['client'], p['phone'])


async def job_pass(uid, pwd):
    p = pending.get(uid)
    if not p:
        set_user(uid, state='')
        return say(uid, "Jarayon topilmadi. Qaytadan boshlang.")
    try:
        await p['client'].sign_in(password=pwd)
    except errors.PasswordHashInvalidError:
        return say(uid, "❌ Parol noto'g'ri. Qaytadan kiriting:")
    except errors.FloodWaitError as e:
        return say(uid, f"⏳ Telegram cheklovi: {e.seconds} soniyadan so'ng urinib ko'ring.")
    await finish_login(uid, p['client'], p['phone'])


async def job_stop(uid):
    c = clients.pop(uid, None)
    if c:
        try:
            await c.log_out()          # Telegram tomonda ham sessiyani o'chiradi
        except Exception as e:
            log.warning('log_out: %s', e)
            try: await c.disconnect()
            except Exception: pass
    with db() as cx:
        cx.execute('DELETE FROM ub_sessions WHERE user_id=?', (uid,))
    set_user(uid, ub_on=0, ub_phone='', state='')
    say(uid, "🔌 Telegram uzildi. Sessiya o'chirildi.")


async def job_cancel(uid):
    p = pending.pop(uid, None)
    if p:
        try: await p['client'].disconnect()
        except Exception: pass


HANDLERS = {'phone': job_phone, 'code': job_code, 'pass': job_pass, 'stop': lambda u, d: job_stop(u), 'cancel': lambda u, d: job_cancel(u)}


async def process_jobs():
    with db() as c:
        jobs = c.execute('SELECT * FROM ub_jobs WHERE done=0 ORDER BY id LIMIT 20').fetchall()
        for j in jobs:
            c.execute('UPDATE ub_jobs SET done=1, data=? WHERE id=?', ('', j['id']))     # parol/kod bazada qolmasin
    for j in jobs:
        try:
            await HANDLERS[j['kind']](j['user_id'], j['data'])
        except Exception as e:
            log.exception('job %s uid=%s', j['kind'], j['user_id'])
            say(j['user_id'], "❌ Xatolik yuz berdi. Keyinroq qayta urinib ko'ring.")
            set_user(j['user_id'], state='')


async def health():
    """Foydalanuvchi sessiyani telefondan o'chirib yuborgan bo'lsa, xabar berib tozalaymiz."""
    for uid, c in list(clients.items()):
        try:
            ok = await c.is_user_authorized()
        except Exception:
            continue
        if not ok:
            clients.pop(uid, None)
            with db() as cx:
                cx.execute('DELETE FROM ub_sessions WHERE user_id=?', (uid,))
            set_user(uid, ub_on=0, ub_phone='')
            say(uid, "⚠️ Telegram ulanishi uzilgan (sessiya o'chirilgan). Qayta ulang: 🏦 Kassalarim → Telegram ulash.")
    for uid, p in list(pending.items()):          # eskirgan login jarayonlari
        if time.time() - p['ts'] > 900:
            pending.pop(uid, None)
            try: await p['client'].disconnect()
            except Exception: pass
            set_user(uid, state='')


async def main():
    logging.basicConfig(level=logging.INFO, format='%(asctime)s %(name)s %(message)s')
    with db() as c:
        rows = c.execute('SELECT * FROM ub_sessions').fetchall()
    for r in rows:
        try:
            cl = await new_client(FERNET.decrypt(r['enc'].encode()).decode())
            await cl.connect()
            if await cl.is_user_authorized():
                await start_listener(r['user_id'], cl)
            else:
                set_user(r['user_id'], ub_on=0)
        except Exception:
            log.exception('sessiya yuklanmadi uid=%s', r['user_id'])
    log.info('tayyor, faol sessiyalar: %d', len(clients))
    last = 0
    while True:
        await process_jobs()
        if time.time() - last > 300:
            await health(); last = time.time()
        await asyncio.sleep(1)


if __name__ == '__main__':
    asyncio.run(main())

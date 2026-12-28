"""Humo bot xabarlarini o'qib, IjaragaOl avto-to'lov manziliga yuboradi.

Faqat shu vazifa uchun alohida (bo'sh) Telegram akkaunt uchun mo'ljallangan. Sessiya fayli shu serverda qoladi.
Ishga tushirish:  python humo_reader.py login   (bir marta, telefon raqami va kod bilan)
                  python humo_reader.py         (doimiy ishlash)
"""
import asyncio, json, os, sys, urllib.request
from telethon import TelegramClient, events

API_ID = int(os.environ['TG_API_ID'])
API_HASH = os.environ['TG_API_HASH']
URL = os.environ['SMS_URL']
BOT = os.environ.get('HUMO_BOT', 'HUMOCARDSBOT')
SESSION = os.environ.get('TG_SESSION', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'humo'))

client = TelegramClient(SESSION, API_ID, API_HASH)


def post(text: str) -> None:
    req = urllib.request.Request(URL, data=json.dumps({'text': text}).encode(), headers={'content-type': 'application/json'})
    try:
        with urllib.request.urlopen(req, timeout=15) as r:
            print('->', r.status, r.read().decode()[:200], flush=True)
    except Exception as e:  # noqa: BLE001
        print('xato:', e, flush=True)


@client.on(events.NewMessage(incoming=True, from_users=BOT))
async def on_msg(e):
    await asyncio.to_thread(post, e.raw_text or '')


async def main():
    await client.start()  # birinchi marta: telefon, kod (va 2FA parol) so'raydi
    os.chmod(SESSION + '.session', 0o600)
    me = await client.get_me()
    print('Ulandi:', me.first_name, '| kuzatilmoqda:', BOT, flush=True)
    if len(sys.argv) > 1 and sys.argv[1] == 'login':
        return
    await client.run_until_disconnected()

asyncio.run(main())

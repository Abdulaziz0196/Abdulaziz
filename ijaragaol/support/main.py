"""IjaragaOL support akkaunti. `python main.py login` — bir martalik kirish; `python main.py` — ishlash."""
import asyncio, base64, io, json, os, random, re, sys, time, urllib.error, urllib.request
from telethon import TelegramClient, events, functions, types, errors, utils

DIR = os.environ.get("UA_DIR", "/support")
URL = os.environ.get("APP_URL", "http://app:3000").rstrip("/") + "/api/ua"
CONF, SESSION = os.path.join(DIR, "acc.json"), os.path.join(DIR, "acc")
HUMO = {x.strip().lower() for x in os.environ.get("HUMO_BOT", "HUMOcardbot").split(",") if x.strip()}  # kartaga tushgan pul xabari. Faqat rasmiy (tasdiqlangan) bot: band bo'lmagan nomni yozmang, uni begona olib soxta kirim yuborishi mumkin
SERVICE = {777000, 42777, 333000}  # Telegram'ning o'zi: kirish kodlari hech qayerga yuborilmaydi


def log(*a):
    print(time.strftime("%H:%M:%S"), *a, flush=True)


def client():
    c = json.load(open(CONF))
    return TelegramClient(SESSION, int(c["api_id"]), c["api_hash"], device_model="IjaragaOL Support", system_version="Linux", app_version="1.0")


async def login():
    os.umask(0o077)
    os.makedirs(DIR, exist_ok=True)
    print("\n1) my.telegram.org saytiga SUPPORT akkaunt raqami bilan kiring -> API development tools.\n2) U yerdagi api_id va api_hash ni shu yerga yozing.\n")
    api_id = input("api_id: ").strip()
    if not api_id.isdigit():
        sys.exit("api_id faqat raqam bo'ladi. Qaytadan urinib ko'ring.")
    api_hash = input("api_hash: ").strip()
    if len(api_hash) != 32:
        sys.exit("api_hash 32 ta belgi bo'lishi kerak. Qaytadan urinib ko'ring.")
    json.dump({"api_id": api_id, "api_hash": api_hash}, open(CONF, "w"))
    c = client()
    try:
        await c.start(phone=lambda: input("Support akkaunt raqami (+998...): ").strip(), code_callback=lambda: input("Telegram'ga kelgan kod: ").strip(), password=lambda: __import__("getpass").getpass("Ikki bosqichli parol (yozganingiz ko'rinmaydi): "))
        me = await c.get_me()
        print(f"\nKIRDI: {me.first_name} (ID {me.id}, @{me.username or '-'})")
    finally:
        await c.disconnect()


def post(path, body, timeout=60):
    key = open(os.path.join(DIR, "ua.key")).read().strip()
    r = urllib.request.Request(URL + path, json.dumps(body).encode(), {"content-type": "application/json", "x-ua-key": key})
    with urllib.request.build_opener(urllib.request.ProxyHandler({})).open(r, timeout=timeout) as f:
        return json.loads(f.read() or b"{}")


async def api(path, body, timeout=60):
    return await asyncio.to_thread(post, path, body, timeout)


def unpack(r):
    return {**r, "wav": base64.b64decode(r["wav"]) if r.get("wav") else None}


async def to_ogg(wav: bytes) -> bytes:
    p = await asyncio.create_subprocess_exec("ffmpeg", "-loglevel", "error", "-i", "pipe:0", "-c:a", "libopus", "-b:a", "32k", "-f", "ogg", "pipe:1", stdin=asyncio.subprocess.PIPE, stdout=asyncio.subprocess.PIPE)
    out, _ = await p.communicate(wav)
    if p.returncode or not out:
        raise RuntimeError("ovoz tayyorlanmadi")
    return out


async def card(bot, m):
    """Humo bot xabari: serverga yuboriladi, u faqat kirim summasi va vaqtini oladi"""
    if m.raw_text:
        for n in range(4):
            try:
                return await api("/card", {"ref": f"{bot.lower()}:{m.id}", "text": m.raw_text, "at": int(m.date.timestamp())})
            except Exception as x:
                log("humo:", type(x).__name__); await asyncio.sleep(5 * (n + 1))


async def card_old(tg):
    """O'chib turgan paytda kelgan kirimlar"""
    for b in HUMO:
        try:
            for m in await tg.get_messages(b, limit=20):
                if not m.out and time.time() - m.date.timestamp() < 86400:
                    await card(b, m)
        except Exception as x:
            log("humo bot:", b, type(x).__name__)


def kind_of(m):
    """Xabardagi fayl turi (havola ko'rinishi fayl hisoblanmaydi)"""
    if not isinstance(m.media, (types.MessageMediaPhoto, types.MessageMediaDocument)):
        return None
    k = "rasm" if m.photo else "stiker" if m.sticker else "gif" if m.gif else "ovozli xabar" if m.voice else "video" if m.video or m.video_note else "musiqa" if m.audio else "fayl"
    return {"id": m.id, "kind": k, "emoji": (m.file.emoji or "") if m.sticker else ""}


async def fwd_of(m):
    """Forvard qilingan xabar: kanal posti bo'lsa qaysi kanal va post, oddiy odamniki bo'lsa bo'sh"""
    f = m.fwd_from
    if not f:
        return None
    if not isinstance(f.from_id, types.PeerChannel) or not f.channel_post:
        return {}
    try:
        c = await m.forward.get_chat()
    except Exception:
        c = None
    return {"ch": utils.get_peer_id(f.from_id), "post": f.channel_post, "msg": m.id, "username": getattr(c, "username", None) or "", "title": getattr(c, "title", None) or ""}


class Support:
    def __init__(self, tg, calls=None):
        self.tg, self.calls, self.me, self.stars, self.mine = tg, calls, {}, 0, set()
        self.talks, self.tasks = {}, set()  # talks: uid -> Talk (None = ulanyapti)
        self.used, self.shown = time.monotonic(), None  # oxirgi ish vaqti; ko'rinib turgan holat

    def spawn(self, co):
        t = asyncio.ensure_future(co); self.tasks.add(t); t.add_done_callback(self.tasks.discard)
        return t

    # ---------- onlayn holati ----------
    async def status(self, online):
        if online:
            self.used = time.monotonic()
            if self.shown is True:
                return
        self.shown = online
        try:
            await self.tg(functions.account.UpdateStatusRequest(offline=not online))
        except Exception as x:
            log("holat:", type(x).__name__, x)

    async def rest(self, after=30, again=300, step=5):
        """Doim onlayn turmaydi: ish tugagach yarim daqiqada oflayn bo'ladi. Guruhlardagi yozishma onlayn qilmaydi"""
        t = 0.0
        while True:
            now = time.monotonic()
            if not self.talks and now - self.used >= after and (self.shown is not False or now - t >= again):
                t = now
                await self.status(False)
            await asyncio.sleep(step)

    # ---------- xabarlar ----------
    async def deliver(self, body):
        """Server yangilanayotgan bo'lsa xabar yo'qolmasin: 3 daqiqagacha qayta uriniladi (faqat server olmagani aniq bo'lsa)"""
        for i in range(36):
            try:
                return await api("/msg", body)
            except urllib.error.HTTPError as x:
                if x.code not in (401, 502, 503) or i == 35:  # 401: kalit yangilanyapti
                    raise
            except urllib.error.URLError as x:
                if not isinstance(x.reason, (ConnectionRefusedError, OSError)) or isinstance(x.reason, TimeoutError) or i == 35:
                    raise
            await asyncio.sleep(5)

    async def on_message(self, e):
        try:
            if not e.is_private or e.chat_id in SERVICE:
                return
            u = await e.get_chat()
            if isinstance(u, types.User) and u.bot and not e.out and (u.username or "").lower() in HUMO:
                return await card(u.username, e.message)
            if not isinstance(u, types.User) or u.bot or u.is_self or u.support:
                return
            if e.out:  # egasi telefondan o'zi yozdimi?
                await asyncio.sleep(2)
                if e.id not in self.mine:
                    await api("/human", {"uid": u.id, "text": e.raw_text or ""})
                return
            body = {"from": {"id": u.id, "first_name": u.first_name or "Mijoz", "username": u.username}, "text": e.raw_text or ""}
            if e.voice:
                if (e.file.duration or 0) > 120:
                    return await self.send({"uid": u.id, "text": "Ovozli xabar 2 daqiqadan oshmasin."})
                body["audio"], body["mime"] = base64.b64encode(await e.download_media(bytes)).decode(), "audio/ogg"
            else:
                body["media"] = kind_of(e.message)
                if e.photo and (e.file.size or 0) < 4 << 20:
                    body["image"] = base64.b64encode(await e.download_media(bytes)).decode()
            body["fwd"] = await fwd_of(e.message)
            if e.is_reply:
                q = await e.get_reply_message(); body["reply"] = (q.raw_text or "")[:300] if q else ""
                body["media"] = body.get("media") or (kind_of(q) if q else None)
                body["rfwd"] = await fwd_of(q) if q else None
            if not body["text"] and not e.voice and not body.get("media"):
                return
            if e.grouped_id and not body["text"]:  # albom: matnli rasm bo'lsa o'sha gapiradi, bo'lmasa faqat birinchisi
                await asyncio.sleep(1)
                near = [x for x in await self.tg.get_messages(await e.get_input_chat(), ids=list(range(max(1, e.id - 10), e.id + 11))) if x and x.grouped_id == e.grouped_id]
                if any(x.raw_text for x in near) or any(x.id < e.id for x in near):
                    return
            await asyncio.sleep(random.uniform(0.6, 1.6))
            await self.status(True)
            await e.mark_read()
            await self.tg(functions.messages.SetTypingRequest(await e.get_input_chat(), types.SendMessageRecordAudioAction() if e.voice else types.SendMessageTypingAction()))
            await self.deliver(body)
        except Exception as x:
            log("xabar:", type(x).__name__, x)

    async def peer(self, job):
        """Faqat aynan shu ID egasi: username boshqa odamga o'tib ketgan bo'lsa yubormaymiz"""
        uid = int(job["uid"])
        try:
            return await self.tg.get_input_entity(uid)
        except ValueError:
            if job.get("username"):
                try:
                    u = await self.tg.get_entity(job["username"])
                    if getattr(u, "id", 0) == uid:
                        return await self.tg.get_input_entity(u)
                except (ValueError, errors.UsernameInvalidError, errors.UsernameNotOccupiedError):
                    pass
            raise ValueError("mijoz topilmadi (akkauntga yozmagan va username yo'q)")

    async def cold(self, job):
        """Ega buyurgan, botda yo'q odam: @username yoki support chatlaridagi ism. Faqat bitta aniq odam bo'lsa yoziladi"""
        who, u = str(job["who"]).strip(), None
        if re.fullmatch(r"[A-Za-z]\w{3,31}", who):
            try:
                u = await self.tg.get_entity(who)
            except (ValueError, errors.UsernameInvalidError, errors.UsernameNotOccupiedError):
                pass
            if u and (not isinstance(u, types.User) or u.bot):
                raise ValueError("bu odam emas, kanal, guruh yoki bot")
        if not u:
            q, found = who.casefold(), {}
            async for d in self.tg.iter_dialogs(limit=300):
                e = d.entity
                if isinstance(e, types.User) and not e.bot and not e.is_self and not e.support:
                    name = f"{e.first_name or ''} {e.last_name or ''}".strip().casefold()
                    if q == name or q in name.split():
                        found[e.id] = e
            if len(found) != 1:
                raise ValueError("bunday username yoki chat topilmadi" if not found else "bu ismli bir nechta odam bor, @username ayting")
            u = next(iter(found.values()))
        if u.is_self or u.deleted:
            raise ValueError("bu akkauntga yozib bo'lmaydi")
        j = {**job, "uid": u.id, "username": u.username}
        await (self.media(j) if job.get("msg") else self.send(j))
        return {"uid": u.id, "name": u.first_name or "", "username": u.username or ""}

    async def send(self, job):
        p = await self.peer(job)
        if job.get("wav"):
            try:
                f = io.BytesIO(await to_ogg(base64.b64decode(job["wav"]))); f.name = "javob.ogg"
                m = await self.tg.send_file(p, f, voice_note=True, caption=job["text"][:1000], parse_mode=None)
                self.mine.add(m.id); return {}
            except errors.RPCError as x:  # mijoz ovozli xabarni yopgan bo'lishi mumkin
                log("ovoz ketmadi:", x)
        m = await self.tg.send_message(p, job["text"][:4000], parse_mode=None, link_preview=False)
        self.mine.add(m.id)
        if len(self.mine) > 5000:
            self.mine = set(sorted(self.mine)[-1000:])
        return {}

    async def fun(self, job):
        """Stiker (avval akkauntning sevimlilaridan) yoki GIF (@gif, tayyor so'z bilan)"""
        p = await self.peer(job)
        if job.get("gif"):
            r = await self.tg.inline_query("gif", str(job["gif"]), entity=p)
            if not r:
                raise ValueError("GIF topilmadi")
            m = await random.choice(r[:12]).click(p, hide_via=True)
        else:
            e = str(job["emoji"]).replace("\ufe0f", "")
            f = await self.tg(functions.messages.GetFavedStickersRequest(hash=0))
            ids = {i for k in getattr(f, "packs", []) if k.emoticon.replace("\ufe0f", "") == e for i in k.documents}
            docs = [d for d in getattr(f, "stickers", []) if d.id in ids]
            if not docs:
                docs = list(getattr(await self.tg(functions.messages.GetStickersRequest(emoticon=e, hash=0)), "stickers", []))[:10]
            if not docs:
                raise ValueError("stiker topilmadi")
            m = await self.tg.send_file(p, random.choice(docs))
        if m:
            self.mine.add(m.id)
        return {}

    async def media(self, job):
        """Egasi yuborgan rasm/video/ovoz/faylni (albom bo'lsa hammasini) mijozga yoki guruhga o'z nomidan yuboradi"""
        src, mid = await self.tg.get_input_entity(int(job["from"])), int(job["msg"])
        m = await self.tg.get_messages(src, ids=mid)
        if not m or not kind_of(m):
            raise ValueError("rasm yoki fayl topilmadi, qaytadan tashlang")
        ms = [m]
        if m.grouped_id:
            near = await self.tg.get_messages(src, ids=list(range(max(1, mid - 10), mid + 11)))
            ms = [x for x in near if x and x.grouped_id == m.grouped_id and kind_of(x)]
        p = int(job["chat"]) if job.get("chat") else await self.peer(job)
        text = job.get("text") or ""
        files = [x.media for x in ms]
        r = await self.tg.send_file(p, files if len(files) > 1 else files[0], caption=text[:1000], parse_mode=None)
        for x in r if isinstance(r, list) else [r]:
            self.mine.add(x.id)
        if len(text) > 1000:
            self.mine.add((await self.tg.send_message(p, text[1000:5000], parse_mode=None, link_preview=False)).id)
        return {}

    # ---------- guruhlar ----------
    async def groups(self, job):
        return {"groups": [{"id": d.id, "title": d.name, "username": getattr(d.entity, "username", None) or ""} async for d in self.tg.iter_dialogs(limit=300) if d.is_group and not getattr(d.entity, "left", False)]}

    async def join(self, job):
        link = str(job["link"]).rstrip("/"); tail = link.split("/")[-1].lstrip("@")
        try:
            if tail.startswith("+") or "/joinchat/" in link:
                h = tail.lstrip("+")
                try:
                    c = (await self.tg(functions.messages.ImportChatInviteRequest(h))).chats[0]
                except errors.UserAlreadyParticipantError:
                    c = (await self.tg(functions.messages.CheckChatInviteRequest(h))).chat
            else:
                c = await self.tg.get_entity(tail)
                if isinstance(c, types.User):
                    raise ValueError("bu guruh emas, odam yoki bot")
                if isinstance(c, types.Channel):
                    await self.tg(functions.channels.JoinChannelRequest(c))
        except errors.InviteRequestSentError:
            return {"wait": True}
        if getattr(c, "broadcast", False):
            raise ValueError("bu kanal, guruh emas (kanalga a'zo bo'ldim, lekin yoza olmayman)")
        return {"id": utils.get_peer_id(c), "title": c.title}

    async def sent(self, job):
        """Guruhlarga oxirgi ketgan o'z xabarlarimiz (o'chirilgani ko'rinmaydi)"""
        out = []
        for c in job["chats"][:15]:
            r, seen = {"chat": c, "msgs": []}, set()
            try:
                async for m in self.tg.iter_messages(int(c), from_user="me", limit=12):
                    if isinstance(m, types.MessageService) or (m.grouped_id and m.grouped_id in seen):
                        continue
                    seen.add(m.grouped_id)
                    r["msgs"].append({"id": m.id, "t": int(m.date.timestamp())})
                    if len(r["msgs"]) >= int(job.get("n") or 3):
                        break
            except Exception as x:
                r["error"] = type(x).__name__
            out.append(r)
        return {"sent": out}

    async def channel(self, job):
        """Maxfiy kanal: ochadi (bor bo'lsa o'shani topadi), botni yozadigan, egasini to'liq admin qiladi"""
        c, out = None, {"bot": False, "admin": False, "error": ""}
        if job.get("chat"):
            try:
                c = await self.tg.get_entity(int(job["chat"]))
            except (ValueError, errors.ChannelPrivateError, errors.ChannelInvalidError):
                pass
        if c is None:  # oldingi urinishda ochilib, javobi yo'qolgan bo'lishi mumkin
            async for d in self.tg.iter_dialogs(limit=300):
                if d.is_channel and not d.is_group and getattr(d.entity, "creator", False) and d.name == job["title"] and not getattr(d.entity, "username", None):
                    c = d.entity; break
        if c is None:
            c = (await self.tg(functions.channels.CreateChannelRequest(title=job["title"], about="Bot hisoboti va baza nusxasi. Begona odam qo'shmang.", broadcast=True))).chats[0]
        out["chat"] = utils.get_peer_id(c)
        try:
            b = await self.tg.get_entity(str(job["bot"]))
            if not getattr(b, "bot", False):
                raise ValueError("bot topilmadi")
            await self.tg(functions.channels.EditAdminRequest(c, b, types.ChatAdminRights(post_messages=True, edit_messages=True), rank=""))
            out["bot"] = True
        except errors.ChatNotModifiedError:
            out["bot"] = True
        except Exception as x:
            out["error"] = f"bot admin bo'lmadi: {type(x).__name__}"
        try:
            p = await self.peer(job)
            try:
                w = (await self.tg(functions.channels.GetParticipantRequest(c, p))).participant
            except errors.UserNotParticipantError:
                w = None
                if not job.get("link"):
                    raise ValueError("ega havoladan hali kirmagan")
                await self.tg(functions.channels.InviteToChannelRequest(c, [p]))
            if not isinstance(w, types.ChannelParticipantAdmin):
                await self.tg(functions.channels.EditAdminRequest(c, p, types.ChatAdminRights(change_info=True, post_messages=True, edit_messages=True, delete_messages=True, ban_users=True, invite_users=True, pin_messages=True, add_admins=True, manage_call=True, other=True), rank="Egasi"))
            out["admin"] = True
        except Exception as x:  # maxfiylik sozlamasi qo'shishga yo'l bermasa, bir martalik havola beramiz
            log("kanal, ega:", type(x).__name__, x)
            if job.get("link"):
                r = await self.tg(functions.messages.ExportChatInviteRequest(c, expire_date=int(time.time()) + 86400, usage_limit=1))
                out["link"] = r.link
        return out

    async def post(self, job):
        m = await self.tg.send_message(int(job["chat"]), job["text"][:4000], parse_mode=None, link_preview=False)
        self.mine.add(m.id); return {}

    async def forward(self, job):
        """Kanal postini (albom bo'lsa hammasini) guruhga forvard qiladi. Kanal ochilmasa, egasi tashlagan nusxadan: u ham kanal nomi bilan ketadi"""
        last = ValueError("post topilmadi")
        for src, mid in ((job.get("username") or job.get("ch"), job.get("post")), (job.get("uid"), job.get("msg"))):
            if not src or not mid:
                continue
            try:
                p, mid = await self.tg.get_input_entity(src), int(mid)
                m = await self.tg.get_messages(p, ids=mid)
            except (ValueError, errors.ChannelPrivateError, errors.ChannelInvalidError, errors.UsernameInvalidError, errors.UsernameNotOccupiedError):
                continue
            if not m or isinstance(m, types.MessageService):
                continue
            ids = [mid]
            if m.grouped_id:
                near = await self.tg.get_messages(p, ids=list(range(max(1, mid - 10), mid + 11)))
                ids = [x.id for x in near if x and x.grouped_id == m.grouped_id]
            try:
                r = await self.tg.forward_messages(int(job["chat"]), ids, p)
            except errors.ChatForwardsRestrictedError as x:
                last = x; continue
            self.mine.update(x.id for x in (r if isinstance(r, list) else [r]) if x)
            return {}
        raise last

    # ---------- username hozir kimda ----------
    async def holder(self, job):
        try:
            r = await self.tg(functions.contacts.ResolveUsernameRequest(job["username"]))
        except errors.UsernameNotOccupiedError:
            return {"holder": 0}
        p = r.peer
        return {"holder": getattr(p, "user_id", 0) or getattr(p, "channel_id", 0) or getattr(p, "chat_id", 0)}

    async def giftwhere(self, job):
        """Har bir gift hozir kimning profilida ko'rinib turibdi (0 = hech kimda). Javob kelmagani ro'yxatga kirmaydi"""
        out = {}
        for slug in job["slugs"][:40]:
            try:
                r = await asyncio.wait_for(self.tg(functions.payments.GetUniqueStarGiftRequest(slug=str(slug))), 10)
            except errors.FloodWaitError as x:
                log("gift holati:", x); break
            except Exception as x:
                log("gift holati:", slug, type(x).__name__, x); continue
            p = getattr(r.gift, "host_id", None) or getattr(r.gift, "owner_id", None)
            out[slug] = utils.get_peer_id(p) if p else 0
            await asyncio.sleep(0.25)
        return {"where": out}

    # ---------- Fragment saytiga kirish (faqat shu sayt, faqat uning rasmiy boti) ----------
    async def fraglogin(self, job):
        url, site = str(job["url"]), "https://fragment.com"
        if not url.startswith("tg://resolve?domain=oauth&"):
            raise ValueError("begona havola")
        r = await self.tg(functions.messages.RequestUrlAuthRequest(url=url, in_app_origin=site))
        if isinstance(r, types.UrlAuthResultRequest):
            if r.domain.removeprefix("https://").strip("/") != "fragment.com" or r.bot.id != int(job["client"]) or r.request_phone_number:
                raise ValueError(f"kutilmagan kirish so'rovi: {r.domain}")
            if r.match_codes:
                raise ValueError("Telegram qo'shimcha kod so'radi")
            r = await self.tg(functions.messages.AcceptUrlAuthRequest(url=url, write_allowed=bool(r.request_write_access)))
        if not isinstance(r, types.UrlAuthResultAccepted) or not r.url:
            raise ValueError("Telegram kirishga ruxsat bermadi")
        return {"url": r.url}

    # ---------- sovg'a ----------
    async def gift(self, job):
        inv = types.InputInvoiceStarGift(peer=await self.peer(job), gift_id=int(job["gift"]))
        form = await self.tg(functions.payments.GetPaymentFormRequest(invoice=inv))
        try:
            r = await self.tg(functions.payments.SendStarsFormRequest(form_id=form.form_id, invoice=inv))
        except (errors.ServerError, errors.TimedOutError) as x:
            return {"unknown": True, "error": str(x)}
        except errors.RPCError:
            raise  # Telegram rad etdi: aniq ketmagan
        except Exception as x:
            return {"unknown": True, "error": f"{type(x).__name__} {x}"}
        if not isinstance(r, types.payments.PaymentResult):
            raise ValueError("Telegram qo'shimcha tasdiq so'radi")
        self.spawn(self.refresh())
        return {}

    async def refresh(self):
        m = await self.tg.get_me()
        self.me = {"id": m.id, "name": m.first_name or "", "username": m.username or ""}
        try:
            self.stars = int((await self.tg(functions.payments.GetStarsStatusRequest(peer=types.InputPeerSelf()))).balance.amount)
        except Exception as x:
            log("stars:", x)

    # ---------- telefon ----------
    async def call(self, job, incoming=False):
        from pytgcalls.types import Device, ExternalMedia, MediaStream, RecordStream, CallConfig
        from pytgcalls.types.raw import AudioParameters
        from voice import RATE, Talk
        if not self.calls:
            raise RuntimeError("telefon moduli ishlamayapti")
        uid, talk = int(job["uid"]), None
        if uid in self.talks:
            raise RuntimeError("shu odam bilan suhbat ketyapti")
        self.talks[uid] = None
        try:
            if not incoming:
                await self.peer(job)
            u = None
            if incoming:
                try:
                    u = await self.tg.get_entity(uid)
                except ValueError:
                    pass  # ismi noma'lum, ID yetadi
            s = await api("/call/start", {"uid": uid, "customer": job.get("customer") or 0, "busy": len(self.talks) - 1, "from": {"first_name": getattr(u, "first_name", "") or "", "username": getattr(u, "username", None)} if incoming else None}, 160)
            if not s.get("ok"):
                if s.get("text"):
                    self.spawn(self.send({"uid": uid, "text": s["text"]}))
                raise RuntimeError("ruxsat yo'q")

            async def ask(wav):
                r = await api("/call/say", {"uid": uid, "audio": base64.b64encode(wav).decode()}, 200)
                if r.get("text") and not r.get("wav"):
                    await self.send({"uid": uid, "text": r["text"]})
                if r.get("fill"):
                    talk.voice([base64.b64decode(x) for x in r["fill"]])
                if r.get("bye"):
                    talk.bye = base64.b64decode(r["bye"])
                return unpack(r)

            async def more(r):
                for i in range(1, r["n"] if r.get("more") else 0):
                    x = await api("/call/more", {"uid": uid, "id": r["more"], "i": i}, 170)
                    if x.get("wav"):
                        yield base64.b64decode(x["wav"])

            talk = Talk(lambda f: self.calls.send_frame(uid, Device.MICROPHONE, f), ask, more, [base64.b64decode(x) for x in s.get("fill") or []], limit=float(s.get("limit") or 600))
            talk.bye = base64.b64decode(s["bye"]) if s.get("bye") else None
            self.talks[uid] = talk
            await self.calls.play(uid, MediaStream(ExternalMedia.AUDIO, AudioParameters(RATE, 1)), CallConfig(timeout=45))
            await self.calls.record(uid, RecordStream(True, AudioParameters(RATE, 1)))
        except BaseException:
            self.talks.pop(uid, None)
            raise
        self.spawn(self.converse(uid, job, s, talk))
        return {}

    async def converse(self, uid, job, s, talk):
        try:
            if job.get("customer"):
                await api("/call/answered", {"customer": job["customer"]})
            if not s.get("wav"):
                await self.send({"uid": uid, "text": s["text"]})
            await talk.run(unpack(s))
        except Exception as x:
            log("suhbat:", type(x).__name__, x)
        finally:
            talk.closed.set()
            try:
                await self.calls.leave_call(uid)
            except Exception:
                pass
            self.talks.pop(uid, None)
            try:
                await api("/call/end", {"uid": uid})
            except Exception:
                pass

    def attach_calls(self):
        from pytgcalls.types import ChatUpdate, Direction, StreamFrames

        @self.calls.on_update()
        async def upd(_, u):
            if isinstance(u, StreamFrames):
                t = self.talks.get(u.chat_id)
                if t and u.direction == Direction.INCOMING:
                    for f in u.frames:
                        t.heard(f.frame)
            elif isinstance(u, ChatUpdate):
                if u.status & ChatUpdate.Status.INCOMING_CALL:
                    self.spawn(self.incoming(u.chat_id))
                elif u.status & ChatUpdate.Status.LEFT_CALL and self.talks.get(u.chat_id):
                    self.talks[u.chat_id].closed.set()

    async def incoming(self, uid):
        """Ko'tarish-ko'tarmaslikni server hal qiladi (egasi, mijoz, limit)"""
        if uid in self.talks:
            return
        try:
            await self.call({"uid": uid}, incoming=True)
        except Exception as x:
            log("kiruvchi:", x)
            try:
                await self.calls.leave_call(uid)
            except Exception:
                pass

    # ---------- serverdan ish olish ----------
    async def do(self, job):
        try:
            if job["type"] in ("send", "cold", "post", "forward", "media", "fun", "gift", "call"):
                await self.status(True)
            r = await {"send": self.send, "cold": self.cold, "gift": self.gift, "call": self.call, "holder": self.holder, "giftwhere": self.giftwhere, "fraglogin": self.fraglogin, "groups": self.groups, "join": self.join, "post": self.post, "forward": self.forward, "fun": self.fun, "sent": self.sent, "channel": self.channel, "media": self.media}[job["type"]](job)
        except Exception as x:
            name = type(x).__name__
            txt = "go'shakni qo'yib yubordi (rad etdi)" if name == "CallDeclined" else "javob bermadi (go'shak ko'tarilmadi)" if name == "TimedOutAnswer" else "Telegram maxfiyligi qo'ng'iroqqa ruxsat bermadi" if "PRIVACY" in str(x).upper() and job["type"] == "call" else f"{name}: {x}"
            log(job["type"], txt)
            r = {"error": txt}
        for _ in range(5):  # natija yo'qolmasin
            try:
                return await api("/done", {"id": job["id"], "ok": "error" not in r, **r})
            except Exception:
                await asyncio.sleep(2)

    async def loop(self):
        t = 0.0
        while True:
            try:
                if time.monotonic() - t > 600 or not self.me:
                    await self.refresh(); t = time.monotonic()
                for job in (await api("/next", {"me": {**self.me, "stars": self.stars}}, 40)).get("jobs", []):
                    self.spawn(self.do(job))
            except (errors.AuthKeyUnregisteredError, errors.UserDeactivatedBanError, errors.SessionRevokedError):
                raise
            except Exception as x:
                log("server:", type(x).__name__, x); await asyncio.sleep(5)


async def main():
    while not (os.path.exists(CONF) and os.path.exists(SESSION + ".session")):
        await asyncio.sleep(20)  # hali kirilmagan
    tg = client()
    await tg.connect()
    if not await tg.is_user_authorized():
        log("Akkauntga kirilmagan yoki sessiya tugagan: bash deploy/akkaunt.sh ni ishga tushiring")
        await tg.disconnect(); await asyncio.sleep(300); return
    calls = None
    try:
        from pytgcalls import PyTgCalls
        calls = PyTgCalls(tg)
    except Exception as x:
        log("telefon moduli:", x)
    s = Support(tg, calls)
    if calls:
        s.attach_calls(); await calls.start()
    tg.add_event_handler(s.on_message, events.NewMessage())
    await s.refresh()
    log("ISHLAYAPTI:", s.me, "stars", s.stars)
    s.spawn(s.rest())
    s.spawn(card_old(tg))
    await s.loop()


if __name__ == "__main__":
    asyncio.run(login() if "login" in sys.argv else main())

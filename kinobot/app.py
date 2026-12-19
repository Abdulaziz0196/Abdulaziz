import os, hmac, hashlib, json, sqlite3, time, asyncio, datetime
from urllib.parse import parse_qsl, quote
from aiohttp import web
from dotenv import load_dotenv
from pyrogram import Client, filters, idle
from pyrogram.types import InlineKeyboardMarkup, InlineKeyboardButton, WebAppInfo, MenuButtonWebApp

load_dotenv()
TOKEN = os.environ["BOT_TOKEN"]
ADMINS = {int(x) for x in os.getenv("ADMIN_IDS", "").split(",") if x.strip()}
STORAGE = int(os.environ["STORAGE_CHANNEL"])
SUB = os.environ["SUB_CHANNEL"]
BASE = os.environ["BASE_URL"].rstrip("/")
PORT = int(os.getenv("PORT", 8080))
CHUNK = 1024 * 1024
PAID_MODE = os.getenv("PAID_MODE", "0") == "1"   # 1 = 2-qismdan boshlab obuna kerak
PRICES = [int(x) for x in os.getenv("PRICES", "29000,75000,140000,250000").split(",")]
PLAN_MONTHS = [1, 3, 6, 12]

os.makedirs("data", exist_ok=True)
db = sqlite3.connect("data/kino.db", check_same_thread=False)
db.execute("""CREATE TABLE IF NOT EXISTS videos(
 id INTEGER PRIMARY KEY AUTOINCREMENT, code TEXT, title TEXT, part INTEGER DEFAULT 1,
 msg_id INTEGER, size INTEGER, mime TEXT)""")
db.execute("""CREATE TABLE IF NOT EXISTS progress(user INTEGER, video INTEGER, pos REAL, PRIMARY KEY(user,video))""")
db.execute("CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, name TEXT, username TEXT, joined INTEGER)")
db.execute("CREATE TABLE IF NOT EXISTS subs(user INTEGER, months INTEGER, until INTEGER, at INTEGER)")
db.commit()

app_tg = Client("kinobot", api_id=int(os.environ["API_ID"]), api_hash=os.environ["API_HASH"],
                bot_token=TOKEN, workdir="data")

def check_user(init: str):
    """Mini App initData ni tekshiradi, user dict qaytaradi."""
    try:
        d = dict(parse_qsl(init, keep_blank_values=True))
        h = d.pop("hash")
        s = "\n".join(f"{k}={v}" for k, v in sorted(d.items()))
        key = hmac.new(b"WebAppData", TOKEN.encode(), hashlib.sha256).digest()
        if not hmac.compare_digest(hmac.new(key, s.encode(), hashlib.sha256).hexdigest(), h):
            return None
        if time.time() - int(d["auth_date"]) > 86400:
            return None
        return json.loads(d["user"])
    except Exception:
        return None

def check_init(init: str):
    u = check_user(init)
    return u["id"] if u else None

def sub_until(uid):
    r = db.execute("SELECT MAX(until) FROM subs WHERE user=?", (uid,)).fetchone()
    return r[0] or 0

def has_access(uid):
    return (not PAID_MODE) or uid in ADMINS or sub_until(uid) > time.time()

def is_locked(uid, part):
    return PAID_MODE and part > 1 and not has_access(uid)

_sub_cache = {}
async def is_member(uid):
    t, ok = _sub_cache.get(uid, (0, False))
    if ok and time.time() - t < 300:
        return True
    try:
        m = await app_tg.get_chat_member(SUB, uid)
        ok = m.status.name in ("MEMBER", "ADMINISTRATOR", "OWNER")
    except Exception:
        ok = False
    _sub_cache[uid] = (time.time(), ok)
    return ok

# ---------- BOT ----------
@app_tg.on_message(filters.private & filters.command("start"))
async def start(c, m):
    await m.reply(f"Salom, {m.from_user.first_name}! 🎬 Drama va seriallar.\nKod yoki nomini yozing yoki pastdagi tugmani bosing.",
        reply_markup=InlineKeyboardMarkup([[InlineKeyboardButton("🎬 Dramani ochish", web_app=WebAppInfo(url=BASE))]]))

@app_tg.on_message(filters.private & (filters.video | filters.document) & filters.user(list(ADMINS) or [0]))
async def add_video(c, m):
    parts = [p.strip() for p in (m.caption or "").split("|")]
    if len(parts) < 2:
        return await m.reply("Izoh: kod | Nomi | qism")
    code, title = parts[0], parts[1]
    part = int(parts[2]) if len(parts) > 2 and parts[2].isdigit() else 1
    f = m.video or m.document
    sent = await m.copy(STORAGE)
    db.execute("INSERT INTO videos(code,title,part,msg_id,size,mime) VALUES(?,?,?,?,?,?)",
               (code, title, part, sent.id, f.file_size, f.mime_type or "video/mp4"))
    db.commit()
    await m.reply(f"✅ Qo'shildi: {title} ({code}) qism {part}")

@app_tg.on_message(filters.private & filters.command("grant") & filters.user(list(ADMINS) or [0]))
async def grant(c, m):
    try:
        uid, months = int(m.command[1]), int(m.command[2])
    except Exception:
        return await m.reply("Foydalanish: /grant <user_id> <oy>")
    base = max(sub_until(uid), time.time())
    until = int(base + months * 30 * 86400)
    db.execute("INSERT INTO subs VALUES(?,?,?,?)", (uid, months, until, int(time.time())))
    db.commit()
    await m.reply(f"✅ {uid} ga {months} oylik obuna berildi ({datetime.date.fromtimestamp(until)} gacha)")
    try:
        await c.send_message(uid, f"🎉 Obunangiz faollashtirildi: {months} oy.")
    except Exception:
        pass

@app_tg.on_message(filters.private & filters.text & ~filters.command(["start", "grant"]))
async def search(c, m):
    q = m.text.strip()
    row = db.execute("SELECT code,title FROM videos WHERE code=? OR title LIKE ? LIMIT 1", (q, f"%{q}%")).fetchone()
    if not row:
        return await m.reply("Topilmadi 😕")
    await m.reply(f"🎬 {row[1]}", reply_markup=InlineKeyboardMarkup(
        [[InlineKeyboardButton("▶️ Ko'rish", web_app=WebAppInfo(url=f"{BASE}/?code={quote(row[0])}"))]]))

# ---------- WEB ----------
async def index(r):
    return web.FileResponse("static/index.html", headers={"Cache-Control": "no-store, max-age=0"})

async def api_me(r):
    u = check_user(r.query.get("init", ""))
    if not u:
        return web.json_response({"error": "auth"}, status=401)
    db.execute("INSERT OR REPLACE INTO users(id,name,username,joined) VALUES(?,?,?,COALESCE((SELECT joined FROM users WHERE id=?),?))",
               (u["id"], u.get("first_name", ""), u.get("username", ""), u["id"], int(time.time())))
    db.commit()
    until = sub_until(u["id"])
    return web.json_response({"id": u["id"], "name": u.get("first_name", ""), "username": u.get("username", ""),
        "admin": u["id"] in ADMINS, "until": until, "active": until > time.time() or u["id"] in ADMINS,
        "paid_mode": PAID_MODE, "plans": [{"months": m, "price": p} for m, p in zip(PLAN_MONTHS, PRICES)]})

async def api_list(r):
    uid = check_init(r.query.get("init", ""))
    if not uid:
        return web.json_response({"error": "auth"}, status=401)
    if not await is_member(uid):
        return web.json_response({"error": "sub", "channel": SUB})
    q = r.query.get("q", "").strip()
    if q:
        rows = db.execute("SELECT id,code,title,part FROM videos WHERE code=? OR title LIKE ? ORDER BY title,part", (q, f"%{q}%")).fetchall()
    else:
        rows = db.execute("SELECT id,code,title,part FROM videos ORDER BY id DESC LIMIT 100").fetchall()
    return web.json_response({"items": [dict(id=a, code=b, title=c, part=d, locked=is_locked(uid, d)) for a, b, c, d in rows]})

async def api_progress(r):
    uid = check_init(r.query.get("init", ""))
    if not uid:
        return web.json_response({}, status=401)
    vid = int(r.query["v"])
    if "pos" in r.query:
        db.execute("INSERT OR REPLACE INTO progress VALUES(?,?,?)", (uid, vid, float(r.query["pos"])))
        db.commit()
        return web.json_response({"ok": 1})
    row = db.execute("SELECT pos FROM progress WHERE user=? AND video=?", (uid, vid)).fetchone()
    return web.json_response({"pos": row[0] if row else 0})

async def stream(r):
    uid = check_init(r.query.get("init", ""))
    if not uid or not await is_member(uid):
        return web.Response(status=403)
    row = db.execute("SELECT msg_id,size,mime,part FROM videos WHERE id=?", (int(r.match_info["id"]),)).fetchone()
    if not row:
        return web.Response(status=404)
    msg_id, size, mime, part = row
    if is_locked(uid, part):
        return web.Response(status=402)
    start, end = 0, size - 1
    rng = r.headers.get("Range")
    if rng and rng.startswith("bytes="):
        a, _, b = rng[6:].partition("-")
        start = int(a) if a else 0
        end = int(b) if b else size - 1
    end = min(end, size - 1)
    status = 206 if rng else 200
    resp = web.StreamResponse(status=status, headers={
        "Content-Type": mime, "Accept-Ranges": "bytes", "Content-Length": str(end - start + 1),
        **({"Content-Range": f"bytes {start}-{end}/{size}"} if rng else {})})
    await resp.prepare(r)
    msg = await app_tg.get_messages(STORAGE, msg_id)
    skip = start % CHUNK
    left = end - start + 1
    try:
        async for chunk in app_tg.stream_media(msg, offset=start // CHUNK):
            if skip:
                chunk, skip = chunk[skip:], 0
            chunk = chunk[:left]
            await resp.write(chunk)
            left -= len(chunk)
            if left <= 0:
                break
    except (ConnectionResetError, asyncio.CancelledError):
        pass
    return resp

async def main():
    await app_tg.start()
    try:
        await app_tg.set_chat_menu_button(menu_button=MenuButtonWebApp(text="Drama", web_app=WebAppInfo(url=BASE)))
    except Exception as e:
        print("menu button:", e)
    web_app = web.Application()
    web_app.add_routes([web.get("/", index), web.get("/health", lambda r: web.Response(text="ok")), web.get("/api/list", api_list),
                        web.get("/api/progress", api_progress), web.get("/api/me", api_me), web.get("/stream/{id}", stream)])
    runner = web.AppRunner(web_app)
    await runner.setup()
    await web.TCPSite(runner, "0.0.0.0", PORT).start()
    print("OK: bot va web ishga tushdi")
    await idle()

if __name__ == "__main__":
    app_tg.run(main())

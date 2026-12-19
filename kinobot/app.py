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
ADMIN_PASSWORD = os.getenv("ADMIN_PASSWORD", "")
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
db.execute("CREATE TABLE IF NOT EXISTS reels(id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT, msg_id INTEGER, size INTEGER, mime TEXT, at INTEGER)")
db.execute("CREATE TABLE IF NOT EXISTS likes(user INTEGER, reel INTEGER, PRIMARY KEY(user,reel))")
db.execute("CREATE TABLE IF NOT EXISTS titles(id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT UNIQUE, kind TEXT DEFAULT 'series', poster INTEGER, descr TEXT DEFAULT '', at INTEGER)")
db.execute("INSERT OR IGNORE INTO titles(title,at) SELECT DISTINCT title, strftime('%s','now') FROM videos")
db.execute("CREATE TABLE IF NOT EXISTS inbox(msg_id INTEGER PRIMARY KEY, size INTEGER, mime TEXT, name TEXT, dur INTEGER, at INTEGER)")
db.commit()

def add_video_row(code, title, part, msg_id, size, mime, kind=None, poster=None, descr=None):
    db.execute("INSERT INTO videos(code,title,part,msg_id,size,mime) VALUES(?,?,?,?,?,?)", (code, title, part, msg_id, size, mime))
    db.execute("INSERT OR IGNORE INTO titles(title,at) VALUES(?,?)", (title, int(time.time())))
    if kind: db.execute("UPDATE titles SET kind=? WHERE title=?", (kind, title))
    if poster: db.execute("UPDATE titles SET poster=? WHERE title=?", (poster, title))
    if descr: db.execute("UPDATE titles SET descr=? WHERE title=?", (descr, title))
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
    f0 = m.video or m.document
    if parts[0].lower() == "reel":
        sent = await m.copy(STORAGE)
        db.execute("INSERT INTO reels(title,msg_id,size,mime,at) VALUES(?,?,?,?,?)",
                   (parts[1], sent.id, f0.file_size, f0.mime_type or "video/mp4", int(time.time())))
        db.commit()
        return await m.reply(f"✅ Reels qo'shildi: {parts[1]}")
    code, title = parts[0], parts[1]
    kind = "movie" if len(parts) > 2 and parts[2].lower() in ("kino", "movie") else None
    part = int(parts[2]) if len(parts) > 2 and parts[2].isdigit() else 1
    f = m.video or m.document
    sent = await m.copy(STORAGE)
    add_video_row(code, title, part, sent.id, f.file_size, f.mime_type or "video/mp4", kind)
    await m.reply(f"✅ Qo'shildi: {title} ({code}) qism {part}")

@app_tg.on_message(filters.chat(STORAGE) & (filters.video | filters.document))
async def on_storage(_, m):
    md = m.video or m.document
    mime = getattr(md, "mime_type", "") or ""
    if not mime.startswith("video"):
        return
    if db.execute("SELECT 1 FROM videos WHERE msg_id=? UNION SELECT 1 FROM reels WHERE msg_id=?", (m.id, m.id)).fetchone():
        return
    db.execute("INSERT OR IGNORE INTO inbox VALUES(?,?,?,?,?,?)", (m.id, md.file_size, mime, (m.caption or getattr(md, "file_name", "") or "")[:80], getattr(md, "duration", 0) or 0, int(time.time())))
    db.commit()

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
        "admin": u["id"] in ADMINS, "photo": u.get("photo_url", ""), "until": until, "active": until > time.time() or u["id"] in ADMINS,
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
    return await serve_media(r, msg_id, size, mime)

async def serve_media(r, msg_id, size, mime):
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

def admin_token():
    return hmac.new(TOKEN.encode(), ("adm:" + ADMIN_PASSWORD).encode(), hashlib.sha256).hexdigest()

def need_admin(r):
    if ADMIN_PASSWORD and hmac.compare_digest(r.cookies.get("adm", ""), admin_token()):
        return {"id": 0}
    u = check_user(r.query.get("init", ""))
    return u if u and u["id"] in ADMINS else None

async def api_reels(r):
    uid = check_init(r.query.get("init", ""))
    if not uid:
        return web.json_response({"error": "auth"}, status=401)
    if not await is_member(uid):
        return web.json_response({"error": "sub", "channel": SUB})
    rows = db.execute("""SELECT r.id,r.title,(SELECT COUNT(*) FROM likes WHERE reel=r.id),
        EXISTS(SELECT 1 FROM likes WHERE reel=r.id AND user=?) FROM reels r ORDER BY r.id DESC LIMIT 50""", (uid,)).fetchall()
    return web.json_response({"items": [dict(id=a, title=b, likes=c, liked=bool(d)) for a, b, c, d in rows]})

async def api_like(r):
    uid = check_init(r.query.get("init", ""))
    if not uid:
        return web.json_response({}, status=401)
    rid = int(r.query["id"])
    if db.execute("SELECT 1 FROM likes WHERE user=? AND reel=?", (uid, rid)).fetchone():
        db.execute("DELETE FROM likes WHERE user=? AND reel=?", (uid, rid)); liked = False
    else:
        db.execute("INSERT INTO likes VALUES(?,?)", (uid, rid)); liked = True
    db.commit()
    n = db.execute("SELECT COUNT(*) FROM likes WHERE reel=?", (rid,)).fetchone()[0]
    return web.json_response({"liked": liked, "likes": n})

async def rstream(r):
    uid = check_init(r.query.get("init", ""))
    if not uid or not await is_member(uid):
        return web.Response(status=403)
    row = db.execute("SELECT msg_id,size,mime FROM reels WHERE id=?", (int(r.match_info["id"]),)).fetchone()
    if not row:
        return web.Response(status=404)
    return await serve_media(r, *row)

async def api_admin_stats(r):
    if not need_admin(r):
        return web.json_response({"error": "forbidden"}, status=403)
    q = lambda s: db.execute(s).fetchone()[0]
    now = int(time.time())
    return web.json_response({"users": q("SELECT COUNT(*) FROM users"), "videos": q("SELECT COUNT(*) FROM videos"),
        "dramas": q("SELECT COUNT(DISTINCT title) FROM videos"), "reels": q("SELECT COUNT(*) FROM reels"),
        "active": q(f"SELECT COUNT(DISTINCT user) FROM subs WHERE until>{now}"),
        "new24": q(f"SELECT COUNT(*) FROM users WHERE joined>{now-86400}"),
        "recent": [dict(id=i, name=n, username=u) for i, n, u in db.execute("SELECT id,name,username FROM users ORDER BY joined DESC LIMIT 8")],
        "videos_list": [dict(id=i, code=c, title=t, part=p) for i, c, t, p in db.execute("SELECT id,code,title,part FROM videos ORDER BY id DESC LIMIT 60")],
        "titles": [dict(id=i, title=t, kind=k, poster=bool(p), parts=n) for i, t, k, p, n in db.execute("SELECT t.id,t.title,t.kind,t.poster,(SELECT COUNT(*) FROM videos v WHERE v.title=t.title) FROM titles t ORDER BY t.id DESC LIMIT 100")],
        "subs": [dict(user=u, months=m, until=x) for u, m, x in db.execute("SELECT user,months,until FROM subs ORDER BY at DESC LIMIT 20")],
        "inbox": [dict(id=i, size=z, name=n, dur=u) for i, z, n, u in db.execute("SELECT msg_id,size,name,dur FROM inbox ORDER BY msg_id DESC LIMIT 60")],
        "reels_list": [dict(id=i, title=t) for i, t in db.execute("SELECT id,title FROM reels ORDER BY id DESC LIMIT 60")]})

async def api_admin_del(r):
    if not need_admin(r):
        return web.json_response({"error": "forbidden"}, status=403)
    kind, i = r.query["kind"], int(r.query["id"])
    if kind == "title":
        tr = db.execute("SELECT title,poster FROM titles WHERE id=?", (i,)).fetchone()
        if tr:
            ids = [x[0] for x in db.execute("SELECT msg_id FROM videos WHERE title=?", (tr[0],))] + ([tr[1]] if tr[1] else [])
            db.execute("DELETE FROM videos WHERE title=?", (tr[0],)); db.execute("DELETE FROM titles WHERE id=?", (i,)); db.commit()
            try:
                await app_tg.delete_messages(STORAGE, ids)
            except Exception:
                pass
        return web.json_response({"ok": 1})
    t = "videos" if kind == "video" else "reels"
    row = db.execute(f"SELECT msg_id FROM {t} WHERE id=?", (i,)).fetchone()
    db.execute(f"DELETE FROM {t} WHERE id=?", (i,)); db.commit()
    if row:
        try:
            await app_tg.delete_messages(STORAGE, row[0])
        except Exception:
            pass
    return web.json_response({"ok": 1})

async def api_admin_grant(r):
    if not need_admin(r):
        return web.json_response({"error": "forbidden"}, status=403)
    uid, months = int(r.query["uid"]), int(r.query["months"])
    until = int(max(sub_until(uid), time.time()) + months * 30 * 86400)
    db.execute("INSERT INTO subs VALUES(?,?,?,?)", (uid, months, until, int(time.time()))); db.commit()
    try:
        await app_tg.send_message(uid, f"🎉 Obunangiz faollashtirildi: {months} oy.")
    except Exception:
        pass
    return web.json_response({"ok": 1, "until": until})

POSTERS = {}
async def api_catalog(r):
    uid = check_init(r.query.get("init", ""))
    if not uid:
        return web.json_response({"error": "auth"}, status=401)
    if not await is_member(uid):
        return web.json_response({"error": "sub", "channel": SUB})
    q = r.query.get("q", "").strip()
    rows = db.execute("""SELECT t.id,t.title,t.kind,t.poster,t.descr,t.at,MAX(v.id) m,MIN(v.code) FROM titles t
        JOIN videos v ON v.title=t.title WHERE (?='' OR t.title LIKE ? OR v.code=?) GROUP BY t.id ORDER BY m DESC""", (q, f"%{q}%", q)).fetchall()
    items = []
    for tid, title, kind, poster, descr, at, _, code in rows:
        parts = db.execute("SELECT id,part FROM videos WHERE title=? ORDER BY part", (title,)).fetchall()
        items.append(dict(tid=tid, title=title, kind=kind or "series", poster=bool(poster), descr=descr or "", code=code,
            new=time.time() - (at or 0) < 3 * 86400, parts=[dict(id=i, part=p, locked=is_locked(uid, p)) for i, p in parts]))
    return web.json_response({"items": items})

async def poster(r):
    tid = int(r.match_info["id"])
    if tid not in POSTERS:
        row = db.execute("SELECT poster FROM titles WHERE id=?", (tid,)).fetchone()
        if not row or not row[0]:
            return web.Response(status=404)
        msg = await app_tg.get_messages(STORAGE, row[0])
        POSTERS[tid] = (await app_tg.download_media(msg, in_memory=True)).getvalue()
    return web.Response(body=POSTERS[tid], content_type="image/jpeg", headers={"Cache-Control": "public, max-age=86400"})

async def admin_page(r):
    return web.FileResponse("static/admin.html", headers={"Cache-Control": "no-store"})

async def admin_login(r):
    d = await r.json()
    if not ADMIN_PASSWORD or not hmac.compare_digest(str(d.get("password", "")), ADMIN_PASSWORD):
        return web.json_response({"error": "parol noto'g'ri"}, status=401)
    resp = web.json_response({"ok": 1})
    resp.set_cookie("adm", admin_token(), max_age=30 * 86400, httponly=True, secure=True, samesite="Lax")
    return resp

async def admin_upload(r):
    if not need_admin(r):
        return web.json_response({"error": "forbidden"}, status=403)
    os.makedirs("data/tmp", exist_ok=True)
    f, paths, stamp = {}, {}, int(time.time() * 1000)
    try:
        async for p in await r.multipart():
            if p.name in ("file", "poster"):
                if not p.filename:
                    continue
                path = f"data/tmp/{stamp}_{p.name}"
                with open(path, "wb") as fh:
                    while True:
                        ch = await p.read_chunk(1 << 20)
                        if not ch:
                            break
                        fh.write(ch)
                paths[p.name] = path
            else:
                f[p.name] = (await p.text()).strip()
        kind, title = f.get("kind", "series"), f.get("title", "")
        if not title:
            return web.json_response({"error": "nom kerak"}, status=400)
        pm = None
        if "poster" in paths:
            pm = (await app_tg.send_photo(STORAGE, paths["poster"])).id
        if "file" in paths:
            msg = await app_tg.send_video(STORAGE, paths["file"], supports_streaming=True)
            media = msg.video or msg.document
            mime = getattr(media, "mime_type", None) or "video/mp4"
            if kind == "reel":
                db.execute("INSERT INTO reels(title,msg_id,size,mime,at) VALUES(?,?,?,?,?)", (title, msg.id, media.file_size, mime, int(time.time())))
                db.commit()
            else:
                part = 1 if kind == "movie" else int(f.get("part") or 1)
                add_video_row(f.get("code") or title[:12], title, part, msg.id, media.file_size, mime, kind, pm, f.get("descr"))
        elif pm or f.get("descr"):
            if pm: db.execute("UPDATE titles SET poster=? WHERE title=?", (pm, title)); POSTERS.clear()
            if f.get("descr"): db.execute("UPDATE titles SET descr=? WHERE title=?", (f["descr"], title))
            db.commit()
        return web.json_response({"ok": 1})
    except Exception as e:
        return web.json_response({"error": str(e)}, status=500)
    finally:
        for p in paths.values():
            try: os.remove(p)
            except Exception: pass

async def admin_import(r):
    if not need_admin(r):
        return web.json_response({"error": "forbidden"}, status=403)
    import re
    try:
        d = await r.json()
        kind, title = d.get("kind", "series"), (d.get("title") or "").strip()
        if not title:
            return web.json_response({"error": "nom kerak"}, status=400)
        ids = [int(x) for x in d.get("ids", [])]
        for ln in (d.get("links") or "").split():
            m = re.search(r"t\.me/c/(\d+)/(?:\d+/)?(\d+)", ln)
            if m:
                if int("-100" + m.group(1)) != STORAGE:
                    return web.json_response({"error": "bu havola boshqa kanaldan: " + ln}, status=400)
                ids.append(int(m.group(2)))
            elif ln.isdigit():
                ids.append(int(ln))
        if not ids:
            return web.json_response({"error": "havola yoki video tanlang"}, status=400)
        msgs = await app_tg.get_messages(STORAGE, ids)
        part = int(d.get("part") or 1)
        n = 0
        for msg in msgs:
            md = getattr(msg, "video", None) or getattr(msg, "document", None)
            if not md:
                continue
            mime = getattr(md, "mime_type", None) or "video/mp4"
            if kind == "reel":
                db.execute("INSERT INTO reels(title,msg_id,size,mime,at) VALUES(?,?,?,?,?)", (title, msg.id, md.file_size, mime, int(time.time())))
            else:
                add_video_row(d.get("code") or title[:12], title, 1 if kind == "movie" else part, msg.id, md.file_size, mime, kind, None, d.get("descr"))
                part += 1
            db.execute("DELETE FROM inbox WHERE msg_id=?", (msg.id,))
            n += 1
        db.commit()
        if not n:
            return web.json_response({"error": "kanalda video topilmadi (bot kanalda admin ekanini tekshiring)"}, status=400)
        return web.json_response({"ok": n})
    except Exception as e:
        return web.json_response({"error": str(e)}, status=500)

async def admin_inbox_del(r):
    if not need_admin(r):
        return web.json_response({"error": "forbidden"}, status=403)
    db.execute("DELETE FROM inbox WHERE msg_id=?", (int(r.query["id"]),)); db.commit()
    return web.json_response({"ok": 1})

async def main():
    await app_tg.start()
    try:
        await app_tg.set_chat_menu_button(menu_button=MenuButtonWebApp(text="Drama", web_app=WebAppInfo(url=BASE)))
    except Exception as e:
        print("menu button:", e)
    web_app = web.Application(client_max_size=0)
    web_app.add_routes([web.get("/", index), web.get("/health", lambda r: web.Response(text="ok")), web.get("/api/list", api_list),
                        web.get("/api/progress", api_progress), web.get("/api/me", api_me), web.get("/api/catalog", api_catalog), web.get("/poster/{id}", poster),
                        web.get("/admin", admin_page), web.post("/admin/login", admin_login), web.post("/admin/api/upload", admin_upload), web.post("/admin/api/import", admin_import), web.get("/admin/api/inbox_del", admin_inbox_del),
                        web.get("/admin/api/stats", api_admin_stats), web.get("/admin/api/del", api_admin_del), web.get("/admin/api/grant", api_admin_grant), web.get("/api/reels", api_reels), web.get("/api/like", api_like),
                        web.get("/rstream/{id}", rstream), web.get("/api/admin/stats", api_admin_stats),
                        web.get("/api/admin/del", api_admin_del), web.get("/api/admin/grant", api_admin_grant), web.get("/stream/{id}", stream)])
    runner = web.AppRunner(web_app)
    await runner.setup()
    await web.TCPSite(runner, "0.0.0.0", PORT).start()
    print("OK: bot va web ishga tushdi")
    await idle()

if __name__ == "__main__":
    app_tg.run(main())

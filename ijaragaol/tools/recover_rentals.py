#!/usr/bin/env python3
"""O'chib ketgan ijaralarni SQLite fayl ichidan qidirib tiklaydi (bir martalik).
Foydalanish: recover_rentals.py <baza.db> [--apply]
  --apply bo'lmasa faqat topilganini ko'rsatadi. --apply: topilgan tugallanmagan ijaralarni bazaga qaytaradi.
Baza faylini avval to'xtatilgan holatda nusxalab oling (deploy/recover_rentals.sh shuni qiladi)."""
import sys, struct, sqlite3, os, time

STAT = {'pending', 'active', 'ended', 'returned', 'cancelled'}

def varint(b, i):
    v = 0
    for k in range(9):
        c = b[i + k]
        if k == 8: return (v << 8) | c, i + 9
        v = (v << 7) | (c & 0x7f)
        if not c & 0x80: return v, i + k + 1
    raise ValueError

def pages(path):
    data = open(path, 'rb').read()
    ps = struct.unpack('>H', data[16:18])[0]; ps = 65536 if ps == 1 else ps
    for i in range(0, len(data) - ps + 1, ps): yield data[i:i + ps]
    wal = path + '-wal'
    if os.path.exists(wal):
        w = open(wal, 'rb').read(); i = 32
        while i + 24 + ps <= len(w):
            yield w[i + 24:i + 24 + ps]; i += 24 + ps

def serial_len(t):
    if t < 5: return [0, 1, 2, 3, 4][t]
    if t == 5: return 6
    if t in (6, 7): return 8
    if t in (8, 9): return 0
    if t >= 12: return (t - 12) // 2 if t % 2 == 0 else (t - 13) // 2
    raise ValueError

def decode(b, t, body):
    if t == 0: return None
    if t in (8, 9): return t - 8
    if 1 <= t <= 7: return int.from_bytes(body, 'big', signed=True) if t != 7 else struct.unpack('>d', body)[0]
    return body if t % 2 == 0 else body.decode('utf8', 'replace')

def carve(page):
    out = []
    for off in range(0, len(page) - 20):
        try:
            plen, i = varint(page, off)
            if not 20 <= plen <= 400: continue
            rowid, i = varint(page, i)
            hstart = i; hlen, i = varint(page, i)
            if not 14 <= hlen <= 30: continue
            types = []
            while i < hstart + hlen:
                t, i = varint(page, i); types.append(t)
            if i != hstart + hlen or not 13 <= len(types) <= 20 or types[0] != 0: continue
            if not (types[8] >= 13 and types[8] % 2 == 1 and (types[8] - 13) // 2 in (6, 5, 7, 8, 9)): continue
            pos = hstart + hlen; vals = []
            for t in types:
                n = serial_len(t); vals.append(decode(page, t, page[pos:pos + n])); pos += n
            if vals[8] not in STAT: continue
            if not all(isinstance(vals[k], int) and vals[k] > 0 for k in (1, 2, 3, 4)): continue
            if not (isinstance(vals[9], int) and 1.6e9 < vals[9] < 2.5e9): continue
            vals[0] = rowid; out.append(vals)
        except Exception:
            continue
    return out

def main():
    path = sys.argv[1]; apply = '--apply' in sys.argv
    found = {}
    for pg in pages(path):
        for v in carve(pg): found[(v[1], v[2], v[9])] = v
    rows = sorted(found.values(), key=lambda v: v[9])
    live = [v for v in rows if v[8] in ('pending', 'active', 'ended')]
    print(f"Topilgan ijaralar: {len(rows)} ta, shundan tugallanmagan: {len(live)} ta")
    db = sqlite3.connect(path); db.row_factory = sqlite3.Row
    cols = [r[1] for r in db.execute('PRAGMA table_info(rentals)')]
    restored = 0
    for v in live:
        l = db.execute('SELECT title,status FROM listings WHERE id=?', (v[1],)).fetchone()
        u = db.execute('SELECT first_name,username FROM users WHERE id=?', (v[2],)).fetchone()
        busy = db.execute("SELECT 1 FROM rentals WHERE listing_id=? AND status IN ('pending','active','ended')", (v[1],)).fetchone()
        left = (v[11] - time.time()) / 86400 if len(v) > 11 and isinstance(v[11], int) else None
        print(f" #{v[0]} {u['first_name'] if u else v[2]} @{u['username'] if u and u['username'] else '-'} -> {l['title'] if l else 'e\'lon ' + str(v[1])} | {v[8]} | qoldi: {'%.1f kun' % left if left is not None else '?'}{' | BAND' if busy else ''}")
        if apply and l and not busy:
            row = dict(zip(cols, v + [None] * (len(cols) - len(v))))
            for k in ('minutes', 'deposit', 'auto_renew', 'ext_days'):
                if row.get(k) is None: row[k] = 0
            row = {k: x for k, x in row.items() if x is not None or k in ('starts_at', 'ends_at', 'closed_at')}
            try:
                db.execute(f"INSERT INTO rentals({','.join(row)}) VALUES({','.join('?' * len(row))})", list(row.values()))
            except sqlite3.IntegrityError:
                row.pop('id', None); db.execute(f"INSERT INTO rentals({','.join(row)}) VALUES({','.join('?' * len(row))})", list(row.values()))
            db.execute("UPDATE listings SET status='rented' WHERE id=?", (v[1],)); restored += 1
    if apply: db.commit(); print(f"Tiklandi: {restored} ta")
    elif live: print("Tiklash uchun --apply qo'shing")

main()

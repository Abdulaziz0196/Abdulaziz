"""Userbot xizmatining Telegram'siz sinovi: soxta mijoz bilan ulanish oqimi, shifrlash, tozalash."""
import asyncio, json, os, sqlite3, subprocess, sys, tempfile, types

tmp = tempfile.mkdtemp()
dbp = os.path.join(tmp, 'app.db')
from cryptography.fernet import Fernet
key = Fernet.generate_key().decode()
json.dump({'api_id': '1', 'api_hash': 'x', 'key': key, 'token': 'T', 'db': dbp, 'php': 'php', 'internal': os.path.abspath('internal.php'), 'bots': ['HUMOcardbot']}, open(os.path.join(tmp, 'ub.json'), 'w'))
os.environ['UB_CONFIG'] = os.path.join(tmp, 'ub.json')
# bazani PHP yaratadi (haqiqiy sxema)
subprocess.run(['php', '-r', 'define("AT_TEST",1);putenv("AT_DB=' + dbp + '");$GLOBALS["AT_CFG"]=["admin"=>1];require "inc/lib.php";db();ensure_user(["id"=>66,"first_name"=>"N"]);'], check=True)
sys.path.insert(0, 'userbot')
import userbot as ub
from telethon import errors

sent = []
ub.bot_api = lambda method, **p: sent.append((method, p))

class Sess:
    def save(self): return 'SESSIONSTRING'
class Sent: phone_code_hash = 'H'
class FakeClient:
    def __init__(self): self.session = Sess(); self.handlers = []; self.calls = []; self.need_pass = False; self.logged_out = False
    async def connect(self): pass
    async def disconnect(self): pass
    async def send_code_request(self, phone): self.calls.append(('send', phone)); return Sent()
    async def sign_in(self, phone=None, code=None, phone_code_hash=None, password=None):
        self.calls.append(('sign', phone, code, password))
        if code and self.need_pass: raise errors.SessionPasswordNeededError(None)
        if code and code != '12345': raise errors.PhoneCodeInvalidError(None)
        if password is not None and password != 'pw': raise errors.PasswordHashInvalidError(None)
    async def get_entity(self, b): return types.SimpleNamespace(id=555)
    def on(self, ev):
        def deco(fn): self.handlers.append(fn); return fn
        return deco
    async def log_out(self): self.logged_out = True
    async def is_user_authorized(self): return True

fc = FakeClient()
async def fake_new(session=''): return fc
ub.new_client = fake_new
def job(kind, data=''):
    c = sqlite3.connect(dbp); c.execute("INSERT INTO ub_jobs(user_id,kind,data,created) VALUES(66,?,?,0)", (kind, data)); c.commit(); c.close()
def user():
    c = sqlite3.connect(dbp); c.row_factory = sqlite3.Row; r = c.execute("SELECT * FROM users WHERE id=66").fetchone(); c.close(); return r
fails = 0
def t(name, cond):
    global fails
    if not cond: fails += 1; print('FAIL:', name)

async def run():
    job('phone', '+998901234567'); await ub.process_jobs()
    t('state ubcode', user()['state'] == 'ubcode' and fc.calls[0] == ('send', '+998901234567'))
    job('code', '9.9.9.9.9'); await ub.process_jobs()
    t('wrong code reprompt', user()['state'] == 'ubcode' and 'noto' in sent[-1][1]['text'])
    fc.need_pass = True; job('code', '1.2.3.4.5'); await ub.process_jobs()
    t('2FA asked', user()['state'] == 'ubpass')
    fc.need_pass = False; job('pass', 'bad'); await ub.process_jobs()
    t('wrong pass reprompt', user()['state'] == 'ubpass')
    job('pass', 'pw'); await ub.process_jobs()
    u = user(); t('connected', u['ub_on'] == 1 and u['state'] == '' and '***' in u['ub_phone'] and u['ub_phone'] != '+998901234567')
    c = sqlite3.connect(dbp); enc = c.execute("SELECT enc FROM ub_sessions WHERE user_id=66").fetchone()[0]
    t('session encrypted', 'SESSION' not in enc and Fernet(key.encode()).decrypt(enc.encode()).decode() == 'SESSIONSTRING')
    t('no secrets left in jobs', c.execute("SELECT COUNT(*) FROM ub_jobs WHERE data!=''").fetchone()[0] == 0)
    t('listener registered', 66 in ub.clients and len(fc.handlers) == 1)
    job('stop'); await ub.process_jobs()
    c = sqlite3.connect(dbp)
    t('stopped + logged out', fc.logged_out and user()['ub_on'] == 0 and c.execute("SELECT COUNT(*) FROM ub_sessions").fetchone()[0] == 0 and 66 not in ub.clients)
asyncio.run(run())
print('FAILED' if fails else 'ub OK')
sys.exit(1 if fails else 0)

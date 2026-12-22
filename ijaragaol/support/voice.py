"""Telefon suhbati: ovozni kadrlarga bo'lib yuborish va gap tugaganini aniqlash. Telegram'ga bog'liq emas (alohida sinaladi)."""
import asyncio, io, time, wave
import numpy as np

RATE = 48000            # Telegram qo'ng'iroqlari
FRAME = RATE // 100     # 10 ms


def wav_to_pcm(data: bytes) -> bytes:
    """Har qanday 16-bit WAV -> 48 kHz mono PCM"""
    with wave.open(io.BytesIO(data)) as w:
        if w.getsampwidth() != 2:
            raise ValueError("faqat 16-bit WAV")
        x, sr, ch = np.frombuffer(w.readframes(w.getnframes()), np.int16), w.getframerate(), w.getnchannels()
    if ch > 1:
        x = x[: len(x) // ch * ch].reshape(-1, ch).mean(axis=1)
    if sr != RATE and len(x):
        x = np.interp(np.arange(int(len(x) * RATE / sr)) * sr / RATE, np.arange(len(x)), x)
    return np.asarray(x).astype(np.int16).tobytes()


def pcm_to_wav(pcm: bytes, rate: int) -> bytes:
    b = io.BytesIO()
    with wave.open(b, "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(rate); w.writeframes(pcm)
    return b.getvalue()


class Listener:
    """Kelayotgan ovozdan bitta gapni ajratadi: shovqin darajasiga moslashadi, 0,9 s jimlikda gap tugagan hisoblanadi."""

    def __init__(self, rate: int, silence=0.9, min_speech=0.25, max_len=25.0):
        self.rate, self.silence, self.min_speech, self.max_len = rate, silence, min_speech, max_len
        self.noise = 120.0
        self.reset()

    def reset(self):
        self.buf, self.pre, self.speech, self.quiet, self.talking = bytearray(), bytearray(), 0.0, 0.0, False

    def feed(self, pcm: bytes) -> bytes | None:
        x = np.frombuffer(pcm[: len(pcm) // 2 * 2], np.int16).astype(np.float32)
        if not len(x):
            return None
        dt, level = len(x) / self.rate, float(np.sqrt(np.mean(x * x)))
        loud = level > max(350.0, self.noise * 3)
        if not self.talking:
            self.pre += pcm
            keep = int(self.rate * 0.4) * 2
            if len(self.pre) > keep:
                del self.pre[: len(self.pre) - keep]
            if loud:
                self.speech += dt
                if self.speech >= 0.08:
                    self.talking, self.quiet, self.buf = True, 0.0, bytearray(self.pre)
            else:
                self.speech, self.noise = 0.0, self.noise * 0.98 + level * 0.02
            return None
        self.buf += pcm
        if loud:
            self.speech += dt; self.quiet = 0.0
        else:
            self.quiet += dt
        if self.quiet >= self.silence or len(self.buf) / 2 / self.rate >= self.max_len:
            out, ok = bytes(self.buf), self.speech >= self.min_speech
            self.reset()
            return out if ok else None
        return None


class Talk:
    """Bitta qo'ng'iroq. send(kadr) — chiquvchi 10 ms kadr; heard(pcm) — kiruvchi ovoz; ask(wav) -> {'wav', 'end'}."""

    def __init__(self, send, ask, rate=RATE, limit=600.0, idle=60.0):
        self.send, self.ask, self.rate, self.limit, self.idle = send, ask, rate, limit, idle
        self.ear, self.said, self.closed, self.speaking = Listener(rate), asyncio.Queue(), asyncio.Event(), False

    def heard(self, pcm: bytes):
        if self.speaking or self.closed.is_set():
            return  # AI gapirayotganda o'z aks-sadosini eshitmasin
        out = self.ear.feed(pcm)
        if out:
            self.said.put_nowait(out)

    async def say(self, pcm: bytes):
        self.speaking = True
        try:
            step, t0, n = FRAME * 2, time.monotonic(), 0
            pcm += b"\0" * (-len(pcm) % step)
            for i in range(0, len(pcm), step):
                if self.closed.is_set():
                    return
                await self.send(pcm[i: i + step])
                n += 1
                late = t0 + n * 0.01 - time.monotonic()
                if late > 0:
                    await asyncio.sleep(late)
            await asyncio.sleep(0.35)  # tarmoqdagi quyruq
        finally:
            self.ear.reset(); self.speaking = False

    async def run(self, greeting: bytes | None):
        start = time.monotonic()
        await asyncio.sleep(0.6)
        if greeting:
            await self.say(wav_to_pcm(greeting))
        while not self.closed.is_set() and time.monotonic() - start < self.limit:
            get, end = asyncio.ensure_future(self.said.get()), asyncio.ensure_future(self.closed.wait())
            done, _ = await asyncio.wait({get, end}, timeout=self.idle, return_when=asyncio.FIRST_COMPLETED)
            for f in (get, end):
                if f not in done:
                    f.cancel()
            if get not in done or self.closed.is_set():
                return
            self.speaking = True  # javob tayyorlanayotganda yangi gap olinmaydi
            try:
                r = await self.ask(pcm_to_wav(get.result(), self.rate))
            finally:
                self.ear.reset(); self.speaking = False
            if r and r.get("wav"):
                await self.say(wav_to_pcm(r["wav"]))
            if r and r.get("end"):
                return

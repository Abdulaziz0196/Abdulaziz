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


def tight(pcm: bytes, gap=0.0) -> bytes:
    """Ovoz xizmati qo'shgan bosh va oxiridagi jimlikni kesadi, oxiriga `gap` soniya tabiiy pauza qo'yadi"""
    x = np.frombuffer(pcm[: len(pcm) // 2 * 2], np.int16)
    n = len(x) // FRAME
    if n:
        level = np.sqrt((x[: n * FRAME].reshape(n, FRAME).astype(np.float32) ** 2).mean(axis=1))
        loud = np.flatnonzero(level > max(60.0, float(level.max()) * 0.015))
        if len(loud):  # so'z boshi va oxiri yeyilib qolmasin
            x = x[max(0, loud[0] - 5) * FRAME: (loud[-1] + 13) * FRAME]
    return x.tobytes() + b"\0" * (int(gap * RATE) * 2)


def pcm_to_wav(pcm: bytes, rate: int) -> bytes:
    b = io.BytesIO()
    with wave.open(b, "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(rate); w.writeframes(pcm)
    return b.getvalue()


def for_stt(pcm: bytes, rate: int) -> bytes:
    """Nutqni tanish uchun 16 kHz yetadi: fayl 3 baravar kichik, tezroq ketadi"""
    k = rate // 16000
    if k < 2 or rate % 16000:
        return pcm_to_wav(pcm, rate)
    x = np.frombuffer(pcm[: len(pcm) // 2 * 2], np.int16).astype(np.float32)
    x = x[: len(x) // k * k].reshape(-1, k).mean(axis=1)
    return pcm_to_wav(x.astype(np.int16).tobytes(), 16000)


class Listener:
    """Kelayotgan ovozdan bitta gapni ajratadi: shovqin darajasiga moslashadi, 0,65 s jimlikda gap tugagan hisoblanadi."""

    def __init__(self, rate: int, silence=0.65, min_speech=0.25, max_len=25.0):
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
    """Bitta qo'ng'iroq. send(kadr) — chiquvchi 10 ms kadr; heard(pcm) — kiruvchi ovoz; ask(wav) -> {'wav', 'more', 'end'}.
    more(javob) — javobning qolgan gaplari (asinxron generator). fill — javob kechiksa aytiladigan tayyor gaplar."""

    def __init__(self, send, ask, more=None, fill=(), rate=RATE, limit=600.0, idle=120.0):
        self.more, self.fill, self.turn = more, [], 0
        self.voice(fill); self.bye = None
        self.send, self.ask, self.rate, self.limit, self.idle = send, ask, rate, limit, idle
        self.ear, self.said, self.closed, self.speaking = Listener(rate), asyncio.Queue(), asyncio.Event(), False

    def voice(self, fill):
        self.fill = [tight(wav_to_pcm(f), 0.1) for f in fill]

    def heard(self, pcm: bytes):
        if self.speaking or self.closed.is_set():
            return  # AI gapirayotganda o'z aks-sadosini eshitmasin
        out = self.ear.feed(pcm)
        if out:
            self.said.put_nowait(out)

    async def say(self, pcm: bytes):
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

    async def play(self, r):
        """Javobni gapma-gap aytadi: bittasi aytilayotganda keyingisi olib kelinadi"""
        q = asyncio.Queue()

        async def fetch():
            try:
                if r.get("wav"):
                    q.put_nowait(r["wav"])
                if self.more:
                    async for w in self.more(r):
                        q.put_nowait(w)
            finally:
                q.put_nowait(None)

        t = asyncio.ensure_future(fetch())
        try:
            while (w := await q.get()) and not self.closed.is_set():
                await self.say(tight(wav_to_pcm(w), 0.12))
            await asyncio.sleep(0.3)  # tarmoqdagi quyruq
        finally:
            t.cancel()

    async def answer(self, pcm: bytes):
        t = asyncio.ensure_future(self.ask(for_stt(pcm, self.rate)))
        end = asyncio.ensure_future(self.closed.wait())
        try:
            done, _ = await asyncio.wait({t, end}, timeout=1.1, return_when=asyncio.FIRST_COMPLETED)
            if not done and self.fill:
                self.turn += 1
                await self.say(self.fill[self.turn % len(self.fill)])
            await asyncio.wait({t, end}, return_when=asyncio.FIRST_COMPLETED)
            return t.result() if t.done() else None
        finally:
            t.cancel(); end.cancel()

    async def run(self, greeting: dict | None):
        start = time.monotonic()
        self.speaking = True  # AI gapirayotganda va javob tayyorlanayotganda yangi gap olinmaydi
        await asyncio.sleep(0.4)
        if greeting:
            await self.play(greeting)
        last = time.monotonic()  # oxirgi gap; shovqin bu hisobni yangilamaydi
        while not self.closed.is_set() and time.monotonic() - start < self.limit:
            self.ear.reset(); self.speaking = False
            get, end = asyncio.ensure_future(self.said.get()), asyncio.ensure_future(self.closed.wait())
            done, _ = await asyncio.wait({get, end}, timeout=max(0.0, last + self.idle - time.monotonic()), return_when=asyncio.FIRST_COMPLETED)
            for f in (get, end):
                if f not in done:
                    f.cancel()
            if get not in done or self.closed.is_set():
                if not done and self.bye:  # 2 daqiqa jimlik: aytib, keyin qo'yadi
                    self.speaking = True
                    await self.play({"wav": self.bye})
                return
            self.speaking = True
            try:
                r = await self.answer(get.result())
                if r:
                    await self.play(r)
                    if r.get("wav") or r.get("text"):
                        last = time.monotonic()
            except Exception as x:  # bitta javob xatosi suhbatni uzmasin
                print("javob:", type(x).__name__, x, flush=True)
                continue
            if r and r.get("end"):
                return

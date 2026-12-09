const { guard, vl, uuid, sleep } = require("./_lib");

module.exports = async (req, res) => {
  if (req.method !== "POST") return res.status(405).json({ error: "method" });
  if (!guard(req, res)) return;
  try {
    const b = req.body || {};
    const text = String(b.text || "").slice(0, 400);
    const voice = String(b.voice_id || "");
    if (!text || !/^voice_[\w-]+$/.test(voice)) return res.status(400).json({ error: "bad_request" });
    const key = uuid();
    let r = await vl("/v1/tts", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Idempotency-Key": key },
      body: JSON.stringify({ text, language: "uz", voice_id: voice, speed: 1 }),
    });
    if (r.status === 202) {
      const job = await r.json();
      const url = job.status_url && job.status_url.replace(/^https:\/\/api\.voicelab\.uz/, "");
      for (let i = 0; url && i < 20; i++) {
        await sleep(1000);
        const p = await vl(url);
        const ct = p.headers.get("content-type") || "";
        if (p.ok && ct.includes("audio")) { r = p; break; }
        if (p.ok && ct.includes("json")) {
          const j = await p.json();
          if (j.status === "failed") return res.status(502).json({ error: "tts_failed" });
          const audioUrl = j.audio_url || j.url;
          if (j.status === "completed" && audioUrl) {
            const a = await fetch(audioUrl);
            if (a.ok) { r = a; break; }
          }
        }
      }
    }
    if (!r.ok || !(r.headers.get("content-type") || "").includes("audio")) {
      let code = "tts_error";
      try { const j = await r.json(); code = (j.error && (j.error.code || j.error.message)) || code; } catch (e) {}
      return res.status(r.ok ? 502 : r.status).json({ error: code });
    }
    const buf = Buffer.from(await r.arrayBuffer());
    res.setHeader("Content-Type", "audio/wav");
    res.status(200).send(buf);
  } catch (e) {
    res.status(500).json({ error: "server_error" });
  }
};

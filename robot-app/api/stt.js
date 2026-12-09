const { guard, vl, uuid, sleep } = require("./_lib");

module.exports = async (req, res) => {
  if (req.method !== "POST") return res.status(405).json({ error: "method" });
  if (!guard(req, res)) return;
  try {
    const b = req.body || {};
    const mime = String(b.mime || "audio/webm").split(";")[0];
    if (!/^audio\/|^video\/(mp4|webm)$/.test(mime) || typeof b.audio_base64 !== "string") {
      return res.status(400).json({ error: "bad_request" });
    }
    const bytes = Buffer.from(b.audio_base64, "base64");
    if (bytes.length < 500 || bytes.length > 3_000_000) return res.status(400).json({ error: "bad_audio" });
    const ext = mime.includes("mp4") ? "m4a" : mime.includes("ogg") ? "ogg" : mime.includes("wav") ? "wav" : "webm";
    const form = new FormData();
    form.append("audio", new Blob([bytes], { type: mime }), "clip." + ext);
    form.append("language", "uz");
    form.append("include_speakers", "false");
    const r = await vl("/v1/stt", { method: "POST", headers: { "Idempotency-Key": uuid() }, body: form });
    const job = await r.json().catch(() => ({}));
    if (!r.ok) return res.status(r.status).json({ error: (job.error && (job.error.code || job.error.message)) || "stt_error" });
    if (job.status === "completed" && job.transcript !== undefined) return res.status(200).json({ text: textOf(job.transcript) });
    for (let i = 0; i < 25; i++) {
      await sleep(1000);
      const p = await vl("/v1/stt/transcriptions/" + encodeURIComponent(job.id));
      const j = await p.json().catch(() => ({}));
      if (!p.ok) return res.status(p.status).json({ error: "stt_poll_error" });
      if (j.status === "completed") return res.status(200).json({ text: textOf(j.transcript) });
      if (j.status === "failed") return res.status(502).json({ error: "stt_failed" });
    }
    res.status(504).json({ error: "stt_timeout" });
  } catch (e) {
    res.status(500).json({ error: "server_error" });
  }
};

function textOf(t) {
  if (typeof t === "string") return t.trim();
  if (Array.isArray(t)) return t.map((s) => (s && s.text) || "").join(" ").trim();
  if (t && typeof t.text === "string") return t.text.trim();
  return "";
}

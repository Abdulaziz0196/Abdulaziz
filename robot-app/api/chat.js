const { guard, vl, uuid } = require("./_lib");

const SYSTEM = `Sen kichik, quvnoq desktop robotsan (EMO kabi). Foydalanuvchi bilan faqat o'zbek tilida (lotin) gaplash. Javobing juda qisqa: 1-2 gap, samimiy, ba'zan hazil. Faqat JSON qaytar: {"emotion":"neutral|happy|sad|surprised|angry|love|sleepy|thinking","text":"javob"}. Matnda emoji ishlatma.`;
const EMOTIONS = ["neutral", "happy", "sad", "surprised", "angry", "love", "sleepy", "thinking"];

module.exports = async (req, res) => {
  if (req.method !== "POST") return res.status(405).json({ error: "method" });
  if (!guard(req, res)) return;
  try {
    const hist = Array.isArray(req.body && req.body.messages) ? req.body.messages : [];
    const messages = [{ role: "system", content: SYSTEM }].concat(
      hist
        .slice(-8)
        .filter((m) => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
        .map((m) => ({ role: m.role, content: m.content.slice(0, 500) }))
    );
    if (messages.length < 2) return res.status(400).json({ error: "empty" });
    const r = await vl("/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Idempotency-Key": uuid() },
      body: JSON.stringify({
        model: process.env.LLM_MODEL || "aisha-comet",
        messages,
        max_tokens: 300,
        temperature: 0.8,
      }),
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) return res.status(r.status).json({ error: (data.error && (data.error.code || data.error.message)) || "llm_error" });
    const raw = (data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content) || "";
    let emotion = "neutral";
    let text = String(raw).trim();
    const m = text.match(/\{[\s\S]*\}/);
    if (m) {
      try {
        const j = JSON.parse(m[0]);
        if (j.text) text = String(j.text);
        if (EMOTIONS.includes(j.emotion)) emotion = j.emotion;
      } catch (e) {}
    }
    res.status(200).json({ emotion, text: text.slice(0, 400) });
  } catch (e) {
    res.status(500).json({ error: "server_error" });
  }
};

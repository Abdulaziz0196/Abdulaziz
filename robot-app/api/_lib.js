// Umumiy yordamchilar: kalit tekshiruvi, oddiy tezlik cheklovi, VoiceLab so'rovi.
const BASE = "https://api.voicelab.uz";
const hits = new Map();

function guard(req, res) {
  const code = process.env.ACCESS_CODE;
  if (code && req.headers["x-access-code"] !== code) {
    res.status(401).json({ error: "access_code_required" });
    return false;
  }
  if (!process.env.VOICELAB_API_KEY) {
    res.status(500).json({ error: "server_not_configured" });
    return false;
  }
  // Best-effort: bir IP uchun daqiqasiga 30 ta so'rov (serverless instansiya ichida).
  const ip = (req.headers["x-forwarded-for"] || "").split(",")[0].trim() || "local";
  const now = Date.now();
  const arr = (hits.get(ip) || []).filter((t) => now - t < 60000);
  arr.push(now);
  hits.set(ip, arr);
  if (arr.length > 30) {
    res.status(429).json({ error: "too_many_requests" });
    return false;
  }
  return true;
}

function vl(path, init = {}) {
  return fetch(BASE + path, {
    ...init,
    headers: { Authorization: "Bearer " + process.env.VOICELAB_API_KEY, ...(init.headers || {}) },
  });
}

const uuid = () => require("crypto").randomUUID();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

module.exports = { guard, vl, uuid, sleep };

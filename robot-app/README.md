# Robot do'st

O'zbek tilida gaplashadigan robot: mikrofon → VoiceLab STT → VoiceLab LLM → VoiceLab TTS.

## Vercel'ga joylash
1. Vercel → Add New → Project → shu repo → **Root Directory: `robot-app`**.
2. Environment Variables:
   - `VOICELAB_API_KEY` — VoiceLab → Dasturchi → API kalitlar (kerakli ruxsat: `tts:write`, `stt:write`, `stt:read`, `llm:write`; yoki cheklanmagan kalit).
   - `ACCESS_CODE` (ixtiyoriy) — qo'ysangiz, ilovadan foydalanish uchun shu kod kerak bo'ladi (kreditingizni begonalar sarflamasligi uchun).
   - `LLM_MODEL` (ixtiyoriy) — standart `aisha-comet`. Ishlamasa, VoiceLab `GET /v1/models` dagi biror ID ni qo'ying.
3. Deploy. HTTPS manzilda mikrofon ishlaydi.

Kalitni hech qachon kodga yoki chatga yozmang.

# Qorli hovli

Brauzerda (Claude artifakt) ishlaydigan realistik 3D o‘yin: uy qurish, qor kurash, to‘rt fasl, sheriklar va onlayn. Three.js, build bosqichisiz.

- `index.html`, `style.css`, `js/` — o‘yin kodi
- `hum/` — odam modellari: MakeHuman ma’lumotlari (`makehuman-data` npm), `tools/build_humans.py` va `tools/build_human_textures.py` bilan yig‘iladi
- `tex/` — Poly Haven teksturalari (CC0); `snd/` — vidIQ ovoz kutubxonasidan kesilgan yozuvlar

Lokal ishga tushirish: `npx http-server qorli-hovli` va brauzerda oching. Onlayn qism faqat artifaktda ishlaydi.

## Ochiq dunyo (2-bosqich)

- Cheksiz xarita, dengiz, davlatlar, xarita va belgi qo‘yish
- Transport: GEGO mashina, vertolyot, samolyot (`mdl/`), qayiq, kema, tank, jangovar vertolyot
- Akkaunt va bulutga saqlash, bitta umumiy dunyo, do‘stlar va chat
- Rivojlanish bosqichlari, ferma, urush
- `js/gltf.js`: three.js r160 `GLTFLoader` (MIT)

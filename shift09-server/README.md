# SHIFT 09 serveri

O'yin fayllari, onlayn xonalar (signal) va TURN bitta joyda. Mikrofon faqat HTTPS'da ishlaydi, shuning uchun domen kerak.

1. Domenning A yozuvini VPS IP manziliga yo'naltiring.
2. Portlarni oching: `80/tcp`, `443/tcp`, `3478/tcp`, `3478/udp`, `49160-49300/udp`.
3. Sozlang va ishga tushiring:

```bash
cd shift09-server
cp .env.example .env      # DOMAIN, PUBLIC_IP, TURN_SECRET ni to'ldiring
docker compose --profile https up -d --build
```

VPS'da 80/443 port band bo'lsa (Nginx yoki Caddy bor), `--profile https` ni yozmang. Mavjud Caddy'ga qo'shing:

```
oyin.sizning-domen.uz {
  reverse_proxy 127.0.0.1:8099
}
```

Nginx bo'lsa WebSocket sarlavhalari shart: `proxy_http_version 1.1; proxy_set_header Upgrade $http_upgrade; proxy_set_header Connection "upgrade";`

Yangilash: `git pull && docker compose --profile https up -d --build`

## Chat tarjimasi (bepul)

Hech narsa sozlamasangiz ham ishlaydi: o'yin lug'atidagi gaplar internetsiz tarjima bo'ladi, qolgani o'yinchining brauzeridan MyMemory bepul xizmatiga boradi. Uning kunlik limiti bor (har IP uchun). Limit tugasa, xabar asl tilida ko'rinadi.

Limitni oshirish uchun Azure Translator'ning F0 (bepul) tarifidan kalit oling va `.env` ga yozing: `AZURE_TRANSLATOR_KEY`, `AZURE_TRANSLATOR_REGION`. Kalit faqat serverda turadi.

Lokal sinov: `npm install && npm start`, keyin http://localhost:8080

# Qobiq bridge

Brauzer (iPhone Safari) SSH'ni o'zi ocha olmaydi. Bridge — sizning serveringizda ishlaydigan kichik dastur:
brauzerdan WebSocket (`wss://`) qabul qiladi va SSH orqali kerakli serverga ulaydi.

```
iPhone (Qobiq sayti) --wss--> bridge --ssh--> sizning server
```

## Ishga tushirish

```bash
cd server
npm install
BRIDGE_TOKEN=$(openssl rand -hex 24) \
ALLOW_HOSTS=example.com,10.0.0.5 \
node bridge.js
```

Tokenni saqlab qo'ying: uni saytdagi *Serverlar* oynasiga kiritasiz.

| O'zgaruvchi | Ma'nosi |
| --- | --- |
| `BRIDGE_TOKEN` | Majburiy, kamida 16 belgi. Bridge'ga kirish kaliti. |
| `ALLOW_HOSTS` | Majburiy. Ulanish mumkin bo'lgan serverlar ro'yxati (vergul bilan). Hammasi: `*` |
| `ALLOW_ORIGINS` | Ixtiyoriy. Faqat shu saytlardan ulanishga ruxsat, masalan `https://abdulaziz0196.github.io` |
| `PORT`, `BIND` | Standart `8022` va `127.0.0.1` |
| `SSH_KEY_FILE` | Ixtiyoriy. Parolsiz kirish uchun bridge'dagi shaxsiy kalit yo'li |
| `TRUST_PROXY=1` | Caddy/Nginx orqasida ishlasa, haqiqiy IP uchun |

## TLS (wss) majburiy

GitHub Pages sayti `https`, shuning uchun brauzer faqat `wss://` ga ulanadi. Eng oson yo'llar:

- **Caddy** (avtomatik sertifikat): `bridge.sizning-domen.uz { reverse_proxy 127.0.0.1:8022 }`
- **Cloudflare Tunnel**: `cloudflared tunnel --url http://127.0.0.1:8022`
- **Tailscale Funnel**: `tailscale funnel 8022`

Saytda bridge manzili: `wss://bridge.sizning-domen.uz`.

## Xavfsizlik

- Token kuchli bo'lsin va hech kimga bermang. Noto'g'ri token 5 marta kiritilsa, IP 10 daqiqaga bloklanadi.
- `ALLOW_HOSTS` ni faqat o'zingiz ishlatadigan serverlar bilan cheklang.
- Parol brauzerda saqlanmaydi, bridge orqali bir marta SSH'ga uzatiladi. Bridge'ni faqat o'zingiz nazorat qiladigan mashinada ishga tushiring: u parolingizni ko'radi.
- Birinchi ulanishda server kaliti `known_hosts.json` ga yoziladi. Keyin u o'zgarsa, ulanish rad etiladi.

## Tekshirish

`npm test` soxta SSH server bilan bridge'ni sinaydi.

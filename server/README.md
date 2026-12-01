# Qobiq bridge

Bridge ikki ish qiladi: **veb-ilovani o'zi tarqatadi** (`../docs/terminal`) va **SSH sessiyalarini ushlab turadi**.
Bitta manzil: `https://qobiq.sizning-domen.uz` — GitHub Pages kerak emas.

Brauzer (iPhone Safari) SSH'ni o'zi ocha olmaydi. Bridge — sizning serveringizda ishlaydigan kichik dastur:
brauzerdan WebSocket (`wss://`) qabul qiladi va SSH orqali kerakli serverga ulaydi.

```
iPhone (Qobiq sayti) --wss--> bridge --ssh--> sizning server
```

## Tez o'rnatish (VPS, Ubuntu/Debian)

```bash
sudo apt install -y nodejs npm caddy
sudo useradd -r -m qobiq && sudo git clone https://github.com/Abdulaziz0196/Abdulaziz /opt/qobiq
cd /opt/qobiq/server && sudo npm install --omit=dev
# qobiq-bridge.service ichidagi CHANGE_ME qiymatlarni almashtiring, so'ng:
sudo cp qobiq-bridge.service /etc/systemd/system/ && sudo systemctl enable --now qobiq-bridge
# Caddyfile ichida domenni yozing, so'ng:
sudo cp Caddyfile /etc/caddy/Caddyfile && sudo systemctl reload caddy
```

Telefonda `https://qobiq.sizning-domen.uz` ni oching, Serverlar → Server qo'shish. Bridge manzili avtomatik to'ldiriladi.

## Sessiya uzilmasligi

- SSH sessiya **bridge'da saqlanadi**. Telefon uxlasa, internet uzilsa, ilovani yopsangiz ham sessiya ochiq qoladi (standart 24 soat, `SESSION_TTL_MIN` bilan o'zgartiring).
- Sayt aloqa uzilganini sezsa, o'zi qayta ulanadi va uzilish paytidagi chiqishni ham qaytaradi.
- Sahifani qayta yuklasangiz yoki ilovani qayta ochsangiz, ochiq sessiyalar o'zi tiklanadi.
- Sessiya faqat `exit`, tabdagi `×` (ikki marta bosiladi) yoki muddat tugaganda yopiladi.
- Eng ishonchli variant: serverda `tmux` ishlating. Bridge uzilsa ham (masalan, qayta ishga tushsa) ishingiz saqlanadi: `tmux new -As ish`.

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
| `SESSION_TTL_MIN` | Uzilgan sessiya necha daqiqa saqlanadi (standart 1440 = 24 soat) |
| `WEB_ROOT` | Veb-ilova papkasi (standart `../docs/terminal`). O'chirish: `WEB_ROOT=` |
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

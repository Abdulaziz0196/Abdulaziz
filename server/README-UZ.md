# Qobiq — o'zingizning VPS uchun

Telefonda (iPhone) VPS'ingizga SSH orqali kirasiz. Joylash (copy-paste) to'liq ishlaydi, sessiya chiqib kirsangiz ham saqlanadi.

## Kerak bo'ladi
- VPS (Ubuntu yoki Debian) va unga **root** bilan kirish imkoni.
- Domen yoki subdomen (masalan `terminal.sizning-domen.uz`), uning **A-yozuvi VPS IP'siga** qaratilgan bo'lsin.
- VPS'da SSH **parol bilan kirish yoqilgan** bo'lsin (aks holda pastdagi «Kalit bilan» bo'limiga qarang).

## O'rnatish (bir marta, 2–3 daqiqa)
VPS'ga boshqa SSH ilova bilan kiring (Termius, Blink Shell va h.k.), keyin:

**A) Zip orqali.** Zipni VPS'ga yuklang (ilovadagi SFTP bilan), so'ng:
```bash
apt-get install -y unzip
unzip qobiq-vps.zip && cd qobiq-vps
sudo bash install.sh terminal.sizning-domen.uz
```

**B) GitHub orqali** (PR #13 merge qilingandan keyin):
```bash
git clone https://github.com/Abdulaziz0196/Abdulaziz
sudo bash Abdulaziz/server/install.sh terminal.sizning-domen.uz
```

Oxirida ekranda **manzil** va **token** chiqadi. Tokenni saqlab qo'ying (u `/etc/qobiq.env` faylida ham bor).

## Telefonda
1. Safari'da `https://terminal.sizning-domen.uz` ni oching.
2. VPS formasi tayyor turadi. **Bridge tokeni** ni kiriting, «Saqlash» ni bosing.
3. Serverni bosing, **SSH parolingizni** kiriting, «Ulanish».
4. *Ulashish → Bosh ekranga qo'shish*: ilova kabi ochiladi.

## Terminaldan to'g'ridan-to'g'ri: `ssh root@IP`
Bir marta: **Serverlar tugmasi → Bridge sozlamasi** ga bridge manzili (`wss://terminal.sizning-domen.uz`) va tokenni kiriting. Shundan keyin terminalda yozing:
```
ssh root@123.45.67.89
ssh lazizboyde2@sizning-server.uz
ssh -p 2222 root@123.45.67.89
```
Parolni so'raydi va ulaydi. Bridge **boshqa** server'ga ulanishi uchun VPS'dagi `/etc/qobiq.env` faylida `ALLOW_HOSTS` ga o'sha server manzilini qo'shing (yoki `ALLOW_HOSTS=*`), keyin `systemctl restart qobiq-bridge`.
Ulanish bridge ishlayotgan VPS'dan chiqadi, shuning uchun u VPS'dan o'sha serverning 22-porti ochiq bo'lishi kerak.

## Joylash
Pastdagi **JOYLASH** tugmasini bosing, yoki ekranni uzoq bosib turing, «Joylash» chiqadi. Katta matnlar ham to'liq o'tadi.

## Chiqib kirsangiz
- Ilovani yopsangiz, telefon uxlasa yoki internet uzilsa, sessiya serverda ochiq qoladi (7 kun).
- Qayta ochsangiz, o'zi tiklanadi: tablar, ekran va papka joyida.
- Sessiyani tugatish: `exit` yoki tabdagi `×` ni ikki marta bosish.
- Ish uzilmasligi uchun serverda `tmux new -As ish` ishlating.

## Xavfsizlik (o'zingiz uchun)
- Bridge faqat `127.0.0.1` (shu VPS) ga ulanadi (`ALLOW_HOSTS=127.0.0.1`). Boshqa serverga ulanish uchun `/etc/qobiq.env` ga qo'shing.
- Tokenni hech kimga bermang. 5 marta noto'g'ri kiritilsa, IP 10 daqiqaga bloklanadi.
- SSH parolingiz qat'iy bo'lsin. `--insecure` rejimi (domensiz) faqat sinash uchun: parol ochiq ketadi.

## Kalit bilan (parolsiz) kirish
```bash
ssh-keygen -t ed25519 -f /var/lib/qobiq/id_ed25519 -N ""
cat /var/lib/qobiq/id_ed25519.pub >> /root/.ssh/authorized_keys
chown qobiq:qobiq /var/lib/qobiq/id_ed25519
echo "SSH_KEY_FILE=/var/lib/qobiq/id_ed25519" >> /etc/qobiq.env
systemctl restart qobiq-bridge
```
Saytda serverni tahrirlab «Parolsiz» katakchasini belgilang. Shunda **token** egasi serverga kira oladi, shuning uchun token juda kuchli va yashirin bo'lsin.

## Yangilash va o'chirish
- Yangilash: `install.sh` ni yangi fayllar bilan qayta ishga tushiring (token saqlanadi).
- Holat: `systemctl status qobiq-bridge`, log: `journalctl -u qobiq-bridge -n 50`
- O'chirish: `systemctl disable --now qobiq-bridge && rm -rf /opt/qobiq /etc/qobiq.env /etc/systemd/system/qobiq-bridge.service`

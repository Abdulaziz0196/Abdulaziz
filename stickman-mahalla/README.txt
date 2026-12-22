STICKMAN MAHALLA v2.8 -> narda.gegonet.uz (VPS)

1) DNS: gegonet.uz paneliga kiring, A yozuv qo'shing:
      narda   A   <VPS IP manzilingiz>
   (bir necha daqiqa kutiladi)

2) Shu zipni VPS ga yuklang va oching (masalan SSH orqali):
      scp narda_vps.zip root@VPS_IP:/root/
      ssh root@VPS_IP
      apt install -y unzip && unzip narda_vps.zip && cd narda_vps
      sudo bash server/deploy.sh

3) HTTPS (PWA va mikrofon uchun shart):
      sudo certbot --nginx -d narda.gegonet.uz

4) Eski saytdagi (ktobm.uz) akkaunt va pullarni olib o'tish uchun:
   eski serverdagi  data/  papkasini (ichidagi sm_*.sqlite) shu VPS dagi
   /var/www/narda/data/  ga ko'chiring, so'ng:
      chown -R www-data:www-data /var/www/narda/data
   Ko'chirmasangiz - toza baza boshlanadi, birinchi "abu_oka" nik admin bo'ladi.

Yangi: 5 ta haqiqiy mashina modeli (Chevrolet Malibu, AMG Project One, 2x AMG GT3, Red Bull AMG)
eski barcha mashinalar o'rniga; markaziy maydonda Amir Temur haykali.

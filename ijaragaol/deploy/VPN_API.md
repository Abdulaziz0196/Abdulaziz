VPN botimga IjaragaOl botini ula. IjaragaOl VPN sotadi, kalitni (havolani) esa sening boting beradi. Ikkala bot bitta Humo kartaga pul oladi.

Sozlama (.env): IJARAGAOL_KEY=<IjaragaOl admin panelidan olingan kalit>. Kalitni kodga, GitHub'ga va chatga yozma.

1) Sening botingda bitta manzil och: POST https://<domen>/ijaragaol
Sarlavha: X-Api-Key. IJARAGAOL_KEY bilan solishtir (timing-safe), mos kelmasa 401.
Javob doim JSON.
- {"action":"ping"} → {"ok":true}
- {"action":"plans"} → {"ok":true,"plans":[{"days":30,"gb":0,"price":14850}]}
  Botingda mijozga ko'rinadigan hozirgi narxlar (1 qurilma), butun so'mda, chegirma bo'lsa chegirmali. IjaragaOl har 10 daqiqada so'raydi, shu narxda sotadi.
- {"action":"create","order_id":"ijaragaol-12","days":30,"gb":0,"renew":"ijaragaol-5"}
  gb 0 = cheksiz. "renew" bo'lsa yangi foydalanuvchi ochma, o'sha buyurtmadagi VPN'ni shuncha kunga uzaytir.
  → {"ok":true,"link":"https://… yoki vless://…","expires_at":<unix sekund>}
  → bera olmasang va hech narsa yaratilmagan bo'lsa: {"ok":false,"error":"sababi"} (mijozga pul qaytadi)
  MUHIM: bir xil order_id qayta kelishi mumkin. Yangisini yaratma, avval bergan havolani qaytar. order_id bazada UNIQUE bo'lsin.
  Vaqtinchalik xatoda 500 qaytar, IjaragaOl 30 soniyada qayta so'raydi. Javob 20 soniyadan oshmasin.
- {"action":"cancel","order_id":"ijaragaol-12"} → o'sha VPN'ni o'chir, {"ok":true}. Keyin shu order_id bilan create kelsa {"ok":false}.

2) Sening boting kartaga tushgan to'lovni qabul qilganda darhol IjaragaOl'ga yoz (bitta chek ikki botda ishlatilmasin):
POST https://nft.gegonet.uz/api/card-used
Sarlavha: X-Api-Key: IJARAGAOL_KEY
{"id":"<to'lovning o'zgarmas raqami>","amount":<kartaga tushgan butun so'm>,"at":<unix sekund>}
Javob {"ok":true} bo'lmaguncha 30 soniyada qayta yubor.

3) Har 30 daqiqada o'sha manzilga {"ping":true} yubor. 2 soat jim qolsang, IjaragaOl cheklarni o'zi tasdiqlashni to'xtatadi.

Test yoz: noto'g'ri kalit, takror order_id, uzaytirish, bekor qilish, card-used qayta yuborish.

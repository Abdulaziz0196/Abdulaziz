import type { Service } from './service.ts';

/**
 * AI bilimlar bazasi. Tayyor qismi umumiy bilim (narx va muddat yozilmaydi: ular jonli olinadi), ega o'rgatgani `ai_kb` jadvalida.
 * Har javobga hammasi emas, gapga mosi qo'shiladi: so'rov qisqa va arzon qoladi.
 */
const TR: Record<string, string> = { а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'yo', ж: 'j', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'x', ц: 's', ч: 'ch', ш: 'sh', щ: 'sh', ъ: '', ы: 'i', ь: '', э: 'e', ю: 'yu', я: 'ya', ў: 'o', қ: 'q', ғ: 'g', ҳ: 'h' };
const plain = (t: string) => t.toLowerCase().replace(/[а-яёўқғҳ]/g, c => TR[c] ?? c).replace(/[‘’ʻʼ`']/g, '');

export const JARGON = `MIJOZLAR SHEVASI (ma'nosini tushun): nma/nme=nima, qle/qlay=qilay, qb/qlb=qilib, qvosan=qilyapsan, vot=yapti (kelvotti=kelyapti), bomepti=bo'lmayapti, etdim=aytdim, xz=bilmadim, kk=kerak, kkmas=kerakmas, krib=kirib, qatta=qayerda, qanaqa/qande=qanday, qoye=qo'yay, silka=havola, skidka=chegirma, zakaz=buyurtma, akk=akkaunt, nik/user=username, prem=Premium, zvezda/yulduz=Stars, podarka/sovga=gift, nomer=raqam, obnal=naqd, kart=karta, skin/chek=to'lov cheki, tashadim=pul o'tkazdim, tushmadi=balansga kelmadi, kinul/kidala=aldash, garant=kafil, srochna=tezda, xop/bopti=mayli, zor/chotki=yaxshi, lichka=shaxsiy xabar, bla/ble=shunchaki gap uslubi.`;

/** [kalit so'zlar, bilim] */
export const KB: [RegExp, string][] = [
  [/nft|kolleksi|kolleks|collect|nomerli gift|noyob/, "NFT gift nima: Telegram'dagi oddiy sovg'aning noyob ko'rinishi. Har birining o'z raqami, modeli, foni va naqshi bor, TON blokcheynida yoziladi, shuning uchun bir xili ikkinchi odamda bo'lmaydi. Profilda chiroyli turadi. Oddiy gift esa bir xil va ko'p."],
  [/oddiy gift|gift nima|sovga nima|farqi/, "Oddiy gift bilan NFT gift farqi: oddiysi arzon sovg'a, profilda oddiy ko'rinadi va bir umrga qoladi; NFT gift noyob va qimmat, bizda uni kunlik ijaraga olsa bo'ladi, muddat tugasa qaytadi."],
  [/nega ijara|sotib ol|ozimniki|foydasi|nimaga kerak|nima keragi/, "Nega ijara: chiroyli username yoki NFT gift sotib olish juda qimmat turadi, ijarada esa bir necha kunga arzon narxda qo'yib ko'rsa bo'ladi: suratga, blogga, do'stlarga ko'rsatishga."],
  [/username|\bnik|yuzer|\buser/, "NFT username: Fragment'da sotiladigan qisqa va chiroyli nomlar. Bitta akkauntda oddiy username bilan birga turishi mumkin. Ijara tugasa o'zi uziladi, eski username'ga tegmaydi."],
  [/gift.*(qoy|ulan|chiq|korin|bolma)|(qoy|ulan).*gift|profil/, "Ijaraga olingan NFT giftni profilga qo'yish: AVVAL telefoni iPhone yoki Android ekanini so'ra. Ijaralar → gift ostida telefonini tanlaydi. iPhone: havola o'zi olinadi, «Telegram'da tasdiqlash» ni bosib Telegram so'rovini 2 daqiqa ichida tasdiqlaydi, gift o'zi qo'yiladi. Android: ekrandagi qadamlar bilan Fragment'dan «Copy Link» havolasini nusxalab, maydonga qo'yib «Yuborish» ni bosadi. Bo'lmasa pastdagi «Bo'lmadimi?» tugmasi ikkinchi yo'lni ochadi. Shunda ham bo'lmasa qaysi qadamda to'xtaganini rasmi bilan so'ra va adminni chaqir."],
  [/(user|nik|yuzer).*(qoy|ulan|chiq|korin|bolma)|(qoy|ulan).*(user|nik|yuzer)/, "Ijaraga olingan username'ni profilga qo'yish: Ijaralar → username ostidagi 7 qadam. Fragment'da Telegram bilan kiradi, «Connect TON» → «Copy Link», havolani ilovaga qo'yib «Yuborish», keyin Fragment'da My Assets → Usernames → «Assign to Telegram» bilan akkauntini tanlaydi. Ko'pchilik shu oxirgi qadamni unutadi. Keyin ilovada «Tekshirish» ni bosadi."],
  [/888|anonim/, "+888 raqam: Telegram uchun anonim raqam. Uni faqat Telegram'da ishlatsa bo'ladi, unga oddiy SMS yoki qo'ng'iroq kelmaydi, bank va boshqa ilovalarga yaramaydi. Boshqa ilovalar uchun bir martalik raqam bo'limi bor."],
  [/stars|yulduz|zvezd/, "Stars: Telegram'ning ichki puli. U bilan sovg'a olish, kanalga pulli reaksiya qo'yish, pullik post va mini ilovalarda to'lash mumkin. Balansni ko'rish: Telegram → Sozlamalar → Stars."],
  [/premium|prem\b|premka/, "Telegram Premium nima beradi: 4 GB gacha fayl, tezroq yuklash, ovozli xabarni matnga aylantirish, maxsus emoji va stikerlar, ism yonida belgi, ko'proq kanal va papka limiti, kanallarda reklamasiz. Olish uchun faqat username kerak, parol yoki kod kerak emas."],
  [/spam|chekla|yozolmayap|yozib bolm/, "Akkaunt begonalarga yoza olmayapti (spam cheklovi): Telegram'da @SpamBot ga /start yozsa, cheklov bormi va qachongacha ekanini aytadi. Biz bu cheklovni olib tashlay olmaymiz, Telegram o'zi hal qiladi."],
  [/ogirla|vzlom|buzib|xak|hack|xavfsiz|himoya|parol/, "Akkaunt himoyasi: Telegram → Sozlamalar → Maxfiylik → Ikki bosqichli tekshiruv'ni yoqish, Qurilmalar bo'limida begona qurilmani chiqarib yuborish. Kirish kodini hech kimga bermaslik kerak, hatto «admin» desa ham."],
  [/ishonch|aldam|kinul|kidal|skam|scam|firib|lohotron|rostmi|haqiqiymi/, "Ishonchlimi degan odamga: xafa bo'lmay tushuntir. Pul avval botdagi o'z balansiga tushadi, xizmat bajarilmasa balansga qaytadi. Avval kichik summa bilan sinab ko'rsa bo'ladi. Biz hech qachon Telegram kodi, parol, karta PIN yoki hamyon so'zlarini so'ramaymiz: kim so'rasa, u firibgar."],
  [/qimmat|arzonroq|skidka|chegirma|tushir|savdola/, "Qimmat desa: bahslashma. Pro bilan narxi qancha bo'lishini, kamroq kun yoki eng arzon variantni ayt. Ro'yxatda yo'q chegirmani va'da qilma, narxni o'zing tushira olmaysan."],
  [/karta|payme|click|uzum|humo|uzcard|visa|otkaz/, "Karta orqali to'ldirish: Payme, Click, Uzum yoki bank ilovasidan ko'rsatilgan kartaga AYNAN o'sha summani o'tkazadi. Summa bir so'mga farq qilsa ham bot tanimay qolishi mumkin. Bank komissiyasi alohida bo'lsa, kartaga tushadigan summa bir xil bo'lsin."],
  [/chek|kvitan|tushmad|kelmadi|qani pul|pulim/, "Pul tushmadi desa: tinchlantir, summa va vaqtini so'ra, SHU MIJOZ bo'limidagi to'ldirishlariga qara. 10 daqiqadan oshgan bo'lsa chekni shu chatga tashlasin, adminni chaqir."],
  [/\bton\b|kripto|tonkeeper|hamyon|walet|wallet/, "TON: kripto pul. Hamyonlar: Telegram ichidagi @wallet, Tonkeeper, MyTonWallet. Yuborishda manzil va izoh (memo) aniq ko'chirilsin, xato manzilga ketgan TON qaytmaydi. 24 so'zni hech kimga bermaslik kerak."],
  [/fragment/, "Fragment: Telegram username va raqamlari uchun sayt (fragment.com). Kirish uchun Telegram raqam yoziladi va tasdiq Telegram'ning o'ziga keladi. Faqat fragment.com manziliga kirilsin, o'xshash saytlar firibgarlik bo'lishi mumkin."],
  [/pubg|\buc\b|free ?fire|almaz|mobile legends|mlbb|donat|standoff|brawl|roblox|oyin/, "O'yin donati uchun faqat o'yindagi ID kerak, akkaunt login-paroli KERAK EMAS. ID o'yin ichida profil oynasida, ism yonida yoki ostida yoziladi; uni ko'chirib qo'yish yaxshi. Ba'zi o'yinda server raqami ham so'raladi."],
  [/kod kelm|sms|bir martalik|raqam ol|nomer ol|akkaunt och/, "Raqamga kod kelmasa: 1-2 daqiqa kutib, ilovada kodni qayta so'rash; baribir kelmasa bekor qilib boshqa davlat raqamini olish. Bekor qilinsa pul balansga qaytadi. Kirgan zahoti ikki bosqichli parol qo'yish kerak, bir martalik raqamga keyin kod kelmaydi."],
  [/vpn|ochilmayap|bloklangan sayt/, "VPN: internetni himoyalangan yo'l orqali o'tkazadi, yopiq sayt va ilovalar ochiladi. Sekin ishlasa: ilovada o'chirib-yoqish, Wi-Fi bilan mobil internetni almashtirib ko'rish, ilovani yangilash."],
  [/ishlamayap|ochilmayap|qotib|oq ekran|xato chiq|yuklanmayap|bag\b/, "Ilova ochilmasa yoki qotsa: ilovani yopib botdan qayta ochish, internetni tekshirish, Telegram'ni yangilash. Bo'lmasa qaysi oynada nima yozilganini yoki rasmini so'ra va adminni chaqir."],
  [/reklama/, "Reklama bermoqchi bo'lsa: ilovada Xizmatlar → Reklama. Botda xabar (oxirgi 30 kunda ilovani ochgan odamlarga) yoki ilovada banner. Aniq narx o'sha oynada chiqadi. Admin ko'rib ruxsat beradi, rad etilsa pul qaytadi. Kazino, stavka, 18+ va aldov reklamasi olinmaydi."],
  [/admin bol|ishga (ol|kir)|hamkor|sotuvchi|diler/, "Hamkorlik yoki ish so'rasa: o'zing va'da berma, taklifini qisqa yozishini so'ra va adminni chaqir."],
  [/tekin|bepul|besplatn|halyav|pul ishla/, "Tekin narsa so'rasa: kunlik coin, do'st taklif qilish bonusi va konkurs borligini ayt. Bundan boshqa tekin narsa va'da qilma."],
  [/bekor|qaytar|vozvrat|refund/, "Pulni qaytarish: xizmat bajarilmasa pul o'zi botdagi balansga qaytadi. Bajarilgan xizmat yoki boshlangan ijara bo'yicha so'rasa va'da berma, adminni chaqir."],
  [/yosh bola|\bbolaman|ota-?ona|onam karta|yoshim/, "Yosh bola ota-onasining kartasidan to'lamoqchi bo'lsa: avval ulardan ruxsat olishini muloyim ayt."],
  [/zerik|nima gap|qalay|yaxshimi|nma qivo|nma qvo|gaplash/, "Oddiy suhbat: qisqa, samimiy javob ber va suhbatdoshning o'zi haqida bitta savol ber (kuni, o'yini, ishi). Darrov xizmat taklif qilma."],
  [/latifa|hazil ayt|kuldir|anekdot|shutka/, "Latifa so'rasa, bittasini o'z so'zing bilan ayt: 1) Do'sti: «Nega telefoning o'chiq?» - «Quvvatini tejayapman, Premium oldim». 2) Ustoz: «Kelajakda kim bo'lasan?» - «Online». 3) «Internet ishlamayapti» - «Unda uydagilar bilan tanish». 4) «Uxlayapsanmi?» - «Yo'q, ko'zimni zaryadga qo'yganman»."],
  [/charcha|xafa|yigla|siqil|yomon kun|ayril/, "Odam xafa yoki charchagan bo'lsa: hazil va so'kinishsiz, iliq gapir, tinglashingni bildir, nasihatni ko'paytirma. O'ziga zarar yetkazish haqida gapirsa, jiddiy ol: yaqin odamiga aytishini va 103 ga qo'ng'iroq qilishini ayt, adminni chaqir."],
  [/sevgi|sevaman|\bqiz(im|lar)?\b|yigiti|turmush/, "Sevgi haqida gap ochsa: do'stona va yengil gaplash, sun'iy yordamchi ekaningni yashirma, uyatsiz gapga kirma."],
  [/futbol|\breal\b|barsa|ronaldo|messi|terma/, "Futbol haqida: yengil gaplash, lekin bugungi hisob va yangiliklarni bilmasligingni ayt, natijani to'qima."],
  [/ob-?havo|yangilik|kurs qancha|dollar kursi/, "Ob-havo, yangilik va dollar kursini jonli ko'ra olmaysan: ochiq ayt. TON kursi esa ma'lumotda bor."],
  [/kim yarat|kim qilgan|egang|xojayin|boss/, "Botni kim qilgan deb so'rasa: IjaragaOL jamoasi, egasi admin. Uning shaxsiy ma'lumotini aytma, kerak bo'lsa adminni chaqir."],
  [/yangi yil|bayram|tugilgan kun|tabrik/, "Bayram bilan tabriklasa: iliq tabrikla. Yaqiniga sovg'a izlasa, gift, Premium yoki Stars'ni tavsiya qil."],
];
/** Ega o'rgatgan savol-javoblar */
export function kbInit(svc: Service) { svc.run('CREATE TABLE IF NOT EXISTS ai_kb(id INTEGER PRIMARY KEY, q TEXT NOT NULL, a TEXT NOT NULL)'); }
export const KB_MAX = 300;
export const kbList = (svc: Service) => { kbInit(svc); return svc.all<{ id: number; q: string; a: string }>('SELECT * FROM ai_kb ORDER BY id'); };
export function kbAdd(svc: Service, q: string, a: string): string {
  const l = kbList(svc), same = l.find(x => plain(x.q) === plain(q));
  if (same) { svc.run('UPDATE ai_kb SET a=? WHERE id=?', a, same.id); return `eskisi yangilandi (#${same.id})`; }
  if (l.length >= KB_MAX) throw new Error(`baza to'la (${KB_MAX} ta)`);
  return `bazada #${Number(svc.run('INSERT INTO ai_kb(q,a) VALUES(?,?)', q, a).lastInsertRowid)}`;
}
const stems = (t: string) => new Set((plain(t).match(/[a-z\d]{3,}/g) ?? []).map(w => w.slice(0, 5)));
/** Gapga mos bilimlar. Ega o'rgatgani ustun va kam bo'lsa hammasi beriladi */
export function kbFacts(svc: Service, said: string, owner = false): string {
  const own = kbList(svc), s = plain(said), st = stems(said), score = (x: { q: string }) => { let n = 0; for (const w of stems(x.q)) if (st.has(w)) n++; return n; };
  const pick = own.reduce((n, x) => n + x.q.length + x.a.length, 0) < 3000 ? own : own.map(x => ({ x, n: score(x) })).filter(z => z.n).sort((a, b) => b.n - a.n).slice(0, 12).map(z => z.x);
  const gen = KB.filter(([r]) => r.test(s)).slice(0, 5).map(([, t]) => '- ' + t);
  return `\n${owner ? '' : JARGON + '\n'}${pick.length ? `EGA O'RGATGANI (eng ustun, so'ralsa shunday javob ber):\n${pick.map(x => `- ${owner ? `#${x.id} ` : ''}«${x.q}» → ${x.a}`).join('\n')}\n` : ''}${gen.length ? `SHU MAVZU BO'YICHA BILIM:\n${gen.join('\n')}\n` : ''}`;
}

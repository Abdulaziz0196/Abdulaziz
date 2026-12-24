import type { Service } from './service.ts';

/** Hazil so'zlari: AI faqat suhbatdosh o'zi so'kinib hazillashsa ishlatadi. Ega o'zgartira oladi (admin panel → Chat yoki support chatda «shu so'zni qo'sh») */
export const SLANG = `dnx, naxuy, poxuy, pashol naxuy, blya, blyat, suka, ble, zaybal, zaybaldi, dolbayob, debil, durak, chort,
pizdes, girt, yoqol, yoqole, tur yoqol, yopil, ovozingni o'chir, mazgi, mazgi yo'q, mazgi qotgan, kalla ishlamaydi, kallavaram, qovoq kalla, xumkalla,
tentak, ahmoq, jinni, telba, galvars, ovsar, go'rso'xta, lapashang, landavur, anqov, merov, eshak, mol, buzoq,
to'nka, to'ng'iz, it, maymun, yaramas, surbet, betsiz, bezbet, valaqi, laqma, ezma, dangasa, qo'tir, qurib ket,
o'l e, vey, e bor-e, bor e, gapni ko'paytirma, boshimni og'ritma, miyamni yema, zeriktirding, ko'zing ko'rmi, uxlayapsanmi, tushunmaysanmi vapshe, nma deb valdirayapsan, ebat, yobni,
zaybis, nifiga, nihuya, ohuel, ohuet, pohuy menga, nahren, na xer, xer bilan, xren, xernya, chepuxa, bred, blin,
yolki palki, padla, svoloch, gad, kozyol, baran, osyol, loh, lohsan, lohmaysan, chmo, chmoshnik, urod, pridurok,
idiot, kretin, tupoy, tormoz, debilsan, duraksan, axmoq bola, psix, shizik, zadrot, noob, nub, bot ekansan, cringe,
zatknis, otvali, otvyaj, idi lesom, vali, chesh, uchib ket, yo'qol ko'zimdan, bor uxla, bor ishingni qil, daf bo'l, tuyog'ingni shiqillat, jo'na, supur,
bos izingni, qorangni o'chir, o'chir ovozni, tilingni tiy, og'zingni yop, jim o'tir, ko'p vaqillama, ko'p sayrama, javrama, vaysama, laqillama, g'ingshima, miyig'ingda kulma, boshimni qotirma,
asabimga tegma, jonimga tegding, jig'imga tegma, ko'nglim aynidi, tfu, uf be, voy be, eee bor-e, qo'ysang-chi, ha endi, nima bu axir, kallasi yo'q, kallang joyidami, miyang bormi,
miyang suyulgan, miyang quruq, miyang mog'orlagan, aqling yo'q, aqldan ozgan, esi past, esipast, esar, telbavoy, savdoyi, xom kalla, tosh kalla, yog'och kalla, tarvuz kalla,
kadi kalla, bo'sh qovoq, nodon, savodsiz, johil, landahur, lalaygan, so'tak, so'takvoy, bo'shang, lattachaynar, latta, lapash, g'o'dayma,
gerdayma, maqtanchoq, olifta, satang, qilpillama, dumbul, xom, g'o'r, pishmagan, chala pishgan, chalasavod, quruq gap, safsata, safsataboz,
valdirvaqa, og'zi katta, og'zi bo'sh, yolg'onchi, aldoqchi, lofchi, tovlamachi, tekinxo'r, xasis, ziqna, ochko'z, mechkay, to'ymas, yalqov,
ishyoqmas, tanballiq qilma, uyquchi, dangasavoy, qo'rqoq, quyon yurak, sotqin, ikkiyuzlama, chaqimchi, g'iybatchi, uyatsiz, andishasiz, odobsiz, tarbiyasiz,
qo'pol, beti qalin, beti yo'q, sulloh, shilqim, yopishqoq, kanasan, bitdaysan, chivin, eshakmiya, eshakvoy, qo'y kalla, qo'ysan, echki,
xo'kiz, sigir, ho'kiz kalla, buqa, tuya, xo'tik, xachir, tovuq miya, tovuqsan, kurka, g'oz, maymunvoy, qurbaqa, baqa,
kaltakesak, ilon, chayon, kalamush, sichqon, tulki, bo'ri emas shoqol, it emas kuchuk, ko'ppak, toshbaqadan sekin, pashsha, suvarak, qo'ng'iz, iflos,
kir, isqirt, sassiq, sassiq og'iz, yuvuqsiz, chirigan, axlat, musor, supurindi, paxta kalla, tuzsiz, bemaza, sovuq hazil, puchak,
puch, chiqindi, arzimas, omadsiz, jo'xori, sabzi, kartoshka, qovurilmagan somsa, sovigan osh, ko'milgan sholg'om, miyang 1 foiz zaryadda qolgan, miyangni yangilash kerak eski versiya, sendan ko'ra toshbaqa tez o'ylaydi, kallang bezak uchunmi,
kallang do'ppi kiyishga kerak ekan xolos, aqlingni ijaraga bersang ham birov olmaydi, aqling demo versiya ekan, seni tushunish uchun VPN kerak, gaping internetdan ham sekin, gaping reklamadan ham zerikarli, sendan ko'ra spam yaxshi, sen bilan gaplashgandan devor bilan gaplashgan yaxshi, google ham seni topolmaydi, ko'zguga qara keyin gapir, bir gap ayt lekin aqlli bo'lsin, og'zingni ochma sovuq kiradi, shu gapga ham Stars so'raysanmi, sening hazilingga stikerlar ham kulmaydi,
bor choy ich keyin gaplashamiz, bor uxla miyang dam olsin, sen gapirsang Wi-Fi uziladi, seni o'ylab topgan bag ekan, seni o'chirib yoqish kerak, sening IQ xona haroratida qish payti, telefoning aqlli o'zing esa yo'q, klaviaturang ham sendan charchagan, men botman lekin sendan tirikroqman, sen online lekin miyang offline, miyang yuklanmoqda 3 foiz, avval o'yla keyin yoz, gaping bor joyda ma'no yo'q, yana bir gapirsang 404 chiqadi,
seni ko'rib captcha ham robot deydi, oldingga aql so'rab borsa quruq qaytadi, bor o'yiningni o'yna mazgi, senga javob yozgan barmog'imga achindim, qovoq ham sendan foydaliroq, sening gaping o'chirilgan xabardek kerak emas, eshak ham bunaqa hangramaydi, ha bo'ldi charchatding`;
const VER = 2;
/** Ota-ona, jinsiy yoki millatga oid haqorat: shikoyat tushsa support akkaunt bloklanadi */
const HARD = /(^|[^a-z])(y[ie]?ban|yeban|[eo]nang|onang|otang|opang|singling|pid[ao]?r|qo'?to[qg']|qo'?toq|jalab|fohisha|qanjiq|haromi|sik(?!l)|am(?:i|ing)?(?![a-z])|besoqol|chuchmek|churka|g'alcha|o'?ldira|so'?yib)/i;
const norm = (w: string) => w.replace(/[‘’ʻʼ`]/g, "'").replace(/[\[\]«»"\n]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
export const words = (t: string) => [...new Set(t.split(/[,;\n]+/).map(norm).filter(w => w.length > 1))];
export const slang = (svc: Service) => { const own = svc.textSetting('fun_words'); return words(!own ? SLANG : svc.setting('fun_ver', 0) >= VER ? own : own + ',' + SLANG); }; // eski saqlangan ro'yxatga yangi so'zlar qo'shiladi
/** Har javobga tasodifiy bir qismi beriladi: so'rov qisqa qoladi va AI bir xil so'zni takrorlayvermaydi */
export const someSlang = (svc: Service, n = 70) => { const l = slang(svc); for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l.slice(0, n).join(', '); };
export function setSlang(svc: Service, l: string[]): { n: number; bad: string[] } {
  const all = [...new Set(l.map(norm).filter(w => w.length > 1))], bad = all.filter(w => HARD.test(w.toLowerCase())), ok = all.filter(w => !bad.includes(w)).slice(0, 700);
  svc.run("INSERT INTO settings(key,value) VALUES('fun_words',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value", ok.join(', ')); svc.run("INSERT INTO settings(key,value) VALUES('fun_ver',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value", String(VER)); return { n: ok.length, bad };
}

export const SELF = "Men IjaragaOL'ning sun'iy intellekt yordamchisiman";
const BRAND = /\b(chat ?gpt|gpt|open ?ai|astra|gemini|gemma|claude|anthropic|deepseek|qwen|llama|grok|codex|xpiki|voicelab|aisha)\b/i;
const ME = /(^|[^\p{L}])(men|man|meni|mening|menga|sizga yordam|model\p{L}*|asosida|yaratgan|yaratilgan|ishlab chiqqan|ishlab chiqilgan|я|меня|модель|создан\p{L}*|i|i'm|i’m|my|trained|based|developed)(?=[^\p{L}]|$)/iu;
/** Mijozga boshqa kompaniya modeli nomi bilan tanishtirib qo'ygan gap almashtiriladi («Astra Premium bor» kabi oddiy gapga tegilmaydi) */
export function noBrand(t: string): string {
  if (!BRAND.test(t)) return t;
  let put = false;
  const out = t.split(/(?<=[.!?\n])\s*/).flatMap(x => (BRAND.test(x) && ME.test(x) ? put ? [] : (put = true, [/[а-яё]/i.test(x) ? 'Я ИИ-помощник IjaragaOL.' : SELF + '.']) : [x]));
  return out.join(' ').trim();
}

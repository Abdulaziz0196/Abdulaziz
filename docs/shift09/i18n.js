// Tillar. O'zbekcha matnning o'zi kalit: "uz¦ru¦en". Tarjimasi yo'qlarini tools/shift09/strings.py ko'rsatadi.
// Xabar satr yoki [format, qiymat...] ko'rinishida uzatiladi, shuning uchun onlaynda har kim o'z tilida o'qiydi.
const D = `
Yordam¦Помощь¦Help
Aloqa¦Связь¦Talk
Chastota skaneri¦Сканер частот¦Frequency scanner
To'lqinlar soni¦Число волн¦Number of waves
Balandligi¦Высота волны¦Wave height
O'ngga suring →¦Двигайте вправо →¦Drag right →
← Chapga suring¦← Двигайте влево¦← Drag left
To'g'ri¦Верно¦Correct
Keyin¦Потом¦Next
1-qadam. Moviy chiziqdagi to'lqinlar soni sariq chiziqdagidek bo'lsin.¦Шаг 1. Число волн на голубой линии должно быть как на оранжевой.¦Step 1. Give the blue line as many waves as the orange line.
2-qadam. Moviy chiziq sariq chiziq bilan bir xil balandlikda bo'lsin.¦Шаг 2. Голубая линия должна стать такой же высоты, как оранжевая.¦Step 2. Make the blue line as tall as the orange line.
Zo'r! Qimirlatmang, signal ushlanmoqda.¦Отлично! Не двигайте, сигнал захватывается.¦Great! Hold still, locking the signal.
Chastota¦Частота¦Frequency
Kuch¦Сила¦Strength
Yopish¦Закрыть¦Close
Kvant qulfi¦Квантовый замок¦Quantum lock
O'chirish¦Стереть¦Clear
Seyf kodi¦Код сейфа¦Safe code
Daftar¦Блокнот¦Notebook
Qaysi simni kesamiz?¦Какой провод режем?¦Which wire do we cut?
Faqat bittasi xavfsiz. Xato bo'lsa, guvohlar gapini o'zgartiradi.¦Безопасен только один. При ошибке свидетели сменят показания.¦Only one is safe. If you miss, the witnesses change their story.
Quvvat paneli¦Панель питания¦Power panel
Yoqilgan richaglar yig'indisi aynan shu songa teng bo'lsin.¦Сумма включённых рычагов должна точно равняться этому числу.¦The levers you switch on must add up to exactly this number.
Quvvat berish¦Подать питание¦Send power
Xavfsiz yo'l¦Безопасный путь¦Safe path
Chapdan o'ngga. Pastki qator devorga yaqin. Raqamlar qadam tartibini ko'rsatadi.¦Слева направо. Нижний ряд ближе к стене. Числа показывают порядок шагов.¦Left to right. The bottom row is nearest the wall. Numbers show the step order.
Yodladim¦Запомнил¦Got it memorised
Tushundim¦Понятно¦Got it
Maslahatlar¦Подсказки¦Hints
5 ta sektor, bitta kapsula. Jumboqlarni birga yeching va kim aldayotganini toping.¦5 секторов, одна капсула. Решайте загадки вместе и найдите того, кто врёт.¦5 sectors, one capsule. Solve the puzzles together and find out who is lying.
Yuklanmoqda¦Загрузка¦Loading
Do'stlar bilan¦С друзьями¦With friends
Dunyo bo'ylab¦Со всем миром¦Play worldwide
Chap barmoq: yurish. O'ng barmoq: qarash. Kompyuterda: WASD, sichqoncha, E.¦Левый палец: ходьба. Правый: обзор. На компьютере: WASD, мышь, E.¦Left thumb: walk. Right thumb: look. On a computer: WASD, mouse, E.
Do'stlar bilan o'yin¦Игра с друзьями¦Play with friends
Ismingiz¦Ваше имя¦Your name
Xona ochish¦Создать комнату¦Create a room
Xona kodi¦Код комнаты¦Room code
Xonaga kirish¦Войти в комнату¦Join the room
Mikrofonni yoqish¦Включить микрофон¦Turn on microphone
Havola yuborish¦Отправить ссылку¦Share link
Boshlash¦Начать¦Start
Orqaga¦Назад¦Back
Sun'iy intellekt qo'shish¦Добавить ИИ¦Add an AI player
Sun'iy intellektni olish¦Убрать ИИ¦Remove an AI player
Pauza¦Пауза¦Pause
Grafika¦Графика¦Graphics
Davom etish¦Продолжить¦Resume
Menyuga chiqish¦Выйти в меню¦Quit to menu
Oxirgi tahlil¦Разбор раунда¦What really happened
Yana bir raund¦Ещё раунд¦Play again
Menyu¦Меню¦Menu
Tilni tanlang¦Выберите язык¦Choose your language
Выберите язык · Choose your language¦O'zbekcha · English¦O'zbekcha · Русский
Telefonni yotqizing¦Поверните телефон¦Turn your phone sideways
Yonboshlatib o'ynasangiz, bunker kengroq ko'rinadi.¦В горизонтальном положении бункер видно лучше.¦You see more of the bunker in landscape.
Tik holatda o'ynayman¦Играть вертикально¦Keep playing upright
Mikrofon¦Микрофон¦Microphone
Ovoz¦Звук¦Sound
Til¦Язык¦Language
Operator¦Оператор¦Operator
Signalni osonroq tutadi¦Легче ловит сигнал¦Locks signals more easily
Tahlilchi¦Аналитик¦Analyst
Muhandis¦Инженер¦Engineer
Nur tekkan oynani ko'radi¦Видит, куда попал луч¦Sees which mirrors the beam hits
Kuzatuvchi¦Дешифровщик¦Decoder
dalillar faqat qorong'ida ko'rinadi (richag o'ng devorda)¦улики видны только в темноте (рычаг у правой стены)¦clues show only in the dark (lever by the right wall)
shovqin vaqtni yeydi, sekin yuring¦шум съедает время, идите медленно¦noise eats time, walk slowly
ketma-ket ikki marta bossangiz tok o'chadi¦двойное нажатие отключает свет¦pressing something twice in a row cuts the power
Hamma bilan birga chiqing¦Выберитесь все вместе¦Escape together with everyone
Bunkerdan yolg'iz chiqing¦Выберитесь в одиночку¦Escape alone
Ko'pi bilan 1 ta xato qilib chiqing¦Выберитесь, ошибившись не больше 1 раза¦Escape with no more than 1 mistake
Siz XOINSIZ. Kapsulaga kiring, lekin kamida bir kishi bunkerda qolsin¦Вы ПРЕДАТЕЛЬ. Займите капсулу, но хотя бы один должен остаться¦You are the TRAITOR. Get in the capsule and leave at least one person behind
Signal¦Сигнал¦Signal
Seyf¦Сейф¦The safe
Guvohlar¦Свидетели¦Witnesses
Ko'r yo'l¦Слепой путь¦Blind path
Energiya¦Энергия¦Power
Eshik 4 ta belgi bilan ochiladi. Belgilar ikki joyda yashiringan.¦Дверь открывают 4 символа. Они спрятаны в двух местах.¦The door opens with 4 symbols, hidden in two places.
Skaner bilan signalni tuting: 1 va 2-belgi ochiladi. Asbob bilan oynalarni burib, lazerni ulang: 3 va 4-belgi ochiladi.¦Поймайте сигнал сканером: откроются символы 1 и 2. Поверните зеркала и соедините лазер: откроются 3 и 4.¦Catch the signal with the scanner to reveal symbols 1 and 2. Turn the mirrors to connect the laser and reveal 3 and 4.
Tartibni yadro aytadi: zarralar tepaga oqsa 1 dan 4 ga, pastga oqsa 4 dan 1 ga.¦Порядок подскажет ядро: частицы летят вверх, значит от 1 к 4, вниз, значит от 4 к 1.¦The core gives the order: particles rising means 1 to 4, falling means 4 to 1.
Sherigingiz ham tartibni aytadi. U aldashi mumkin, tekshiring!¦Напарник тоже назовёт порядок. Он может врать, проверьте!¦Your partner will tell you the order too. They may lie, so check!
Har belgini faqat bitta odam ko'radi. Gaplashib birlashtiring!¦Каждый символ видит только один игрок. Поговорите и сложите их!¦Each symbol is visible to one player only. Talk and put them together!
Eshikda 3 xonali kod bor. Raqamlar takrorlanmaydi.¦На двери код из 3 цифр. Цифры не повторяются.¦The door has a 3-digit code. No digit repeats.
Har dalil bitta noto'g'ri kodni ko'rsatadi va unda nechta raqam to'g'riligini aytadi.¦Каждая улика показывает неверный код и говорит, сколько цифр в нём правильные.¦Each clue shows a wrong code and says how many of its digits are right.
«O'z joyida» degani: raqam ham, turgan o'rni ham to'g'ri.¦«На своём месте» значит: верна и цифра, и её позиция.¦"In place" means both the digit and its position are right.
4 ta terminal 2–3 ta kod qoldiradi. Beshinchi dalil sherikda. Agar u boshqalariga zid bo'lsa, u yolg'on!¦4 терминала оставят 2–3 кода. Пятая улика у напарника. Если она противоречит остальным, это ложь!¦The 4 terminals leave 2 or 3 codes. Your partner has the fifth clue. If it contradicts the others, it is a lie!
5 ta dalil orangizda bo'lingan (beshinchisi chap devorda). Ovoz chiqarib o'qing va birga hisoblang.¦5 улик разделены между вами (пятая на левой стене). Читайте вслух и думайте вместе.¦The 5 clues are split between you (the fifth is on the left wall). Read them aloud and work it out together.
4 ta simdan bittasi xavfsiz. Uchta guvoh bor.¦Из 4 проводов безопасен один. Есть три свидетеля.¦One of the 4 wires is safe. There are three witnesses.
Rostgo'y doim rost gapiradi, yolg'onchi doim yolg'on gapiradi. Nechtasi rostgo'yligi «Qoida» terminalida.¦Правдивый всегда говорит правду, лжец всегда врёт. Сколько правдивых, сказано на терминале «Правило».¦A truth-teller always tells the truth and a liar always lies. The "Rule" terminal says how many tell the truth.
Faraz qiling: «Alfa rostgo'y bo'lsa-chi?» Zid chiqsa, demak u yolg'onchi.¦Предположите: «А если Альфа говорит правду?» Вышло противоречие, значит он лжец.¦Suppose: "What if Alpha tells the truth?" If that leads to a contradiction, Alpha is a liar.
Sherigingiz javobni aytadi, lekin o'zingiz ham hisoblang.¦Напарник назовёт ответ, но проверьте сами.¦Your partner will give an answer, but work it out yourself too.
Har guvohni bitta odam eshitadi. Uning gapini jamoaga aniq yetkazing.¦Каждого свидетеля слышит один игрок. Передайте его слова команде точно.¦Each witness is heard by one player. Pass on their exact words.
Polda ko'rinmas xavfsiz yo'l bor. Xato plita sizni boshiga qaytaradi.¦На полу есть невидимый безопасный путь. Неверная плита вернёт вас в начало.¦There is an invisible safe path on the floor. A wrong tile sends you back to the start.
Yo'l chapdan o'ngga ketadi. Oxiridagi qizil tugmani bosing.¦Путь идёт слева направо. В конце нажмите красную кнопку.¦It runs from left to right. Press the red button at the end.
Xarita chap devordagi pultda. Yodlab oling, keyin yuring.¦Карта на пульте у левой стены. Запомните её, потом идите.¦The map is on the console by the left wall. Memorise it, then walk.
Xaritani faqat bitta odam ko'radi. U yo'l aytadi, boshqasi yuradi.¦Карту видит только один игрок. Он ведёт, другой идёт.¦Only one player can see the map. They give directions, someone else walks.
Topilgan plitalar yashil bo'lib qoladi.¦Найденные плиты остаются зелёными.¦Tiles you have found stay green.
Eshikka aynan kerakli quvvat berish kerak. 8 ta richag bor (A dan H gacha), har birining quvvati har xil.¦Двери нужна точная мощность. Есть 8 рычагов (от A до H), у каждого своя мощность.¦The door needs an exact amount of power. There are 8 levers (A to H), each with a different output.
4 ta o'lchagichni o'qing: har biri ikkita richagning quvvatini ko'rsatadi.¦Прочитайте 4 датчика: каждый показывает мощность двух рычагов.¦Read the 4 meters: each shows the output of two levers.
Qaysi richaglar qo'shilsa kerakli son chiqadi? Faqat o'shalarni yoqing.¦Какие рычаги дают в сумме нужное число? Включите только их.¦Which levers add up to the number you need? Switch on only those.
Sherigingiz bitta richagni aytadi. Avval o'zingiz qo'shib tekshiring.¦Напарник назовёт один рычаг. Сначала проверьте сложением.¦Your partner will name one lever. Check it with your own sums first.
Har o'lchagichni bitta odam o'qiydi. Sonlarni ovoz chiqarib ayting.¦Каждый датчик читает один игрок. Называйте числа вслух.¦Each meter can be read by one player. Say the numbers aloud.
Kapsulada joy yetmaydi.¦В капсуле не хватает мест.¦The capsule does not have enough seats.
Yadrodagi batareyani yechib (5 soniya), kapsulaga o'rnatsangiz (3,5 soniya), yana bitta joy ochiladi.¦Снимите батарею с ядра (5 секунд) и вставьте в капсулу (3,5 секунды): откроется ещё одно место.¦Take the battery from the core (5 seconds) and fit it to the capsule (3.5 seconds) to open one more seat.
Yolg'iz kirsangiz, sherik qoladi. Kechiksangiz, xoin sherik birinchi kiradi.¦Войдёте один, напарник останется. Замешкаетесь, предатель займёт место первым.¦Go in alone and your partner stays behind. Wait too long and a traitor gets in first.
Joy to'lishi bilan kapsula yopiladi. Kimga ishonasiz?¦Капсула закроется, как только места займут. Кому вы верите?¦The capsule closes as soon as it is full. Who do you trust?
Lazer burchaklarda 90° buriladi. Oyna nurga nisbatan qiya (45°) turishi kerak. Avval chap tomondagi ikki oynani to'g'rilang.¦Лазер поворачивает на углах на 90°. Зеркало должно стоять под 45° к лучу. Сначала настройте два левых зеркала.¦The laser turns 90° at each corner, so a mirror must sit at 45° to the beam. Set the two left mirrors first.
Bitta oyna o'zi bilan boshqasini ham buradi. Avval shuni sozlang, juftini oxirida to'g'rilang.¦Одно зеркало поворачивает и другое. Настройте сначала его, а парное в конце.¦One mirror turns another one with it. Set that one first and its partner last.
Yadro zarralari tepaga oqyapti: 1 dan 4 ga tering.¦Частицы ядра летят вверх: вводите от 1 к 4.¦The core particles are rising: enter 1 to 4.
Yadro zarralari pastga oqyapti: 4 dan 1 ga tering.¦Частицы ядра летят вниз: вводите от 4 к 1.¦The core particles are falling: enter 4 to 1.
Kerakli son 3 ta richagdan yig'iladi.¦Нужное число складывается из 3 рычагов.¦The number is made from 3 levers.
Eng katta richagdan boshlang: kerakli sondan ayiring va qolganini ikkita richagdan toping.¦Начните с самого мощного: вычтите его и найдите остаток двумя рычагами.¦Start with the biggest lever: subtract it and find the rest with two others.
Bitta richagni aytaman: {0} yoqilishi kerak.¦Назову один рычаг: {0} нужно включить.¦Here is one lever: {0} must be on.
«Hech biri to'g'ri emas» yoki kam raqamli dalildan boshlang va ortiqcha raqamlarni o'chiring.¦Начните с улики, где верных цифр меньше всего, и вычеркните лишние.¦Start with the clue that has the fewest right digits and cross out what cannot be there.
Har nomzod kodni barcha dalillarga solishtiring. Bittasiga ham zid bo'lsa, u kod emas.¦Сверьте каждый вариант со всеми уликами. Не сошлось хотя бы с одной, значит не он.¦Test each candidate against every clue. If it breaks even one, it is not the code.
Kodning birinchi raqami {0}, oxirgisi {1}.¦Первая цифра кода {0}, последняя {1}.¦The first digit is {0} and the last is {1}.
Kimdir boshqasi haqida gapirgan bo'lsa, undan boshlang: ikkalasi bir vaqtda rostgo'y bo'la olmasligi mumkin.¦Начните с того, кто говорит о другом: возможно, оба сразу не могут быть правдивы.¦Start with a witness who talks about another: they may not both be truthful.
Simlarni birma-bir faraz qiling va shu holatda nechta guvoh rost gapirganini sanang. Son «Qoida»ga teng chiqishi kerak.¦Предположите каждый провод по очереди и посчитайте правдивых. Число должно совпасть с «Правилом».¦Suppose each wire in turn and count who is telling the truth. The count must match the "Rule".
Rostgo'ylar: {0}. Endi xavfsiz simni topish oson.¦Говорят правду: {0}. Теперь найти провод легко.¦Telling the truth: {0}. Now the safe wire is easy to find.
Xaritani bo'laklab yodlang: avval 5 ta plita, keyin qolgani. Yashil plitalar o'chmaydi.¦Запоминайте частями: сначала 5 плит, потом остальные. Зелёные не гаснут.¦Memorise it in parts: 5 tiles first, then the rest. Green tiles stay lit.
Xaritaning pastki qatori siz turgan devorga eng yaqin qator.¦Нижний ряд карты ближе всего к стене.¦The bottom row of the map is the one nearest the wall.
Qatorlar (har ustunda, yuqoridan sanaganda): {0}.¦Ряды по столбцам, считая сверху: {0}.¦Rows for each column, counting from the top: {0}.
Nega unday deysan?.. Rost gapirdim.¦Почему ты так говоришь?.. Я сказал правду.¦Why would you say that?.. I told the truth.
Vaqt ketyapti, menga ishon-da.¦Время уходит, просто поверь мне.¦We are losing time, just trust me.
Men... aniq ko'rdim shekilli.¦Я... вроде точно видел.¦I... I am pretty sure I saw it.
Ishonmasang, yadro zarralariga va chapdagi lavhaga qara.¦Не веришь, посмотри на частицы ядра и табличку слева.¦If you doubt me, look at the core particles and the sign on the left.
Dalilimni terminallar bilan solishtir, zid chiqmaydi.¦Сравни мою улику с терминалами, противоречия нет.¦Check my clue against the terminals, it fits.
Guvohlarni o'zing tekshir, shu sim chiqadi.¦Проверь свидетелей сам, выйдет этот провод.¦Check the witnesses yourself, you will get the same wire.
Xaritaga qara, birinchi plita o'sha yerda.¦Посмотри на карту, первая плита там.¦Look at the map, the first tile is right there.
Qo'shib ko'r: o'sha richagsiz son chiqmaydi.¦Сложи сам: без этого рычага число не выйдет.¦Do the sums: you cannot reach the number without it.
hech bir raqam to'g'ri emas¦ни одной верной цифры¦no digit is right
bitta raqam to'g'ri va o'z joyida¦одна цифра верна и на своём месте¦one digit is right and in place
bitta raqam to'g'ri, lekin joyi boshqa¦одна цифра верна, но не на своём месте¦one digit is right but in the wrong place
ikkita raqam to'g'ri, ikkalasining joyi boshqa¦две цифры верны, обе не на своих местах¦two digits are right, both in the wrong place
bitta raqam o'z joyida, yana bittasi to'g'ri, lekin joyi boshqa¦одна цифра на своём месте, ещё одна верна, но не на месте¦one digit is in place, another is right but misplaced
ikkita raqam to'g'ri va o'z joyida¦две цифры верны и на своих местах¦two digits are right and in place
qizil¦красный¦red
ko'k¦синий¦blue
sariq¦жёлтый¦yellow
oq¦белый¦white
Alfa¦Альфа¦Alpha
Beta¦Бета¦Beta
Gamma¦Гамма¦Gamma
Xavfsiz sim: {0}.¦Безопасный провод: {0}.¦The safe wire is {0}.
Xavfsiz sim {0} emas.¦Безопасный провод не {0}.¦The safe wire is not {0}.
{0} yolg'on gapiryapti.¦{0} врёт.¦{0} is lying.
Men va {0} bir xilmiz: yo ikkimiz rostgo'y, yo ikkimiz yolg'onchi.¦Я и {0} одинаковы: оба правдивы или оба лжецы.¦{0} and I are the same: both truthful or both liars.
O'yinchi¦Игрок¦Player
O'yin boshlanib bo'lgan¦Игра уже началась¦The game has already started
Xona to'la¦Комната заполнена¦The room is full
{0}-sektor: {1}¦Сектор {0}: {1}¦Sector {0}: {1}
Maxfiy vazifangiz: {0}¦Ваше тайное задание: {0}¦Your secret task: {0}
{0} −{1} soniya¦{0} −{1} секунд¦{0} −{1} seconds
xato kod {0}¦неверный код {0}¦wrong code {0}
{0} sim kesildi, to'g'ri¦провод ({0}) перерезан верно¦{0} wire cut, correct
{0} sim kesildi, xato¦провод ({0}) перерезан зря¦{0} wire cut, wrong
quvvat {0} kVt chiqdi¦вышло {0} кВт¦power came to {0} kW
{0} kVt: juda ko'p¦{0} кВт: слишком много¦{0} kW: too much
{0} kVt: yetmayapti¦{0} кВт: не хватает¦{0} kW: not enough
Bunker qulayapti! {0} kishisiz, joy {1} ta¦Бункер рушится! Вас {0}, мест {1}¦The bunker is collapsing! {0} of you, {1} seats
Kapsulada {0} joy. Yadro batareyasi yana bitta joy ochadi¦Мест в капсуле: {0}. Батарея ядра откроет ещё одно¦Capsule seats: {0}. The core battery opens one more
Qoida: {0}¦Правило: {0}¦Rule: {0}
Buni faqat {0} ko'radi¦Это видит только {0}¦Only {0} can see this
{0}-SEKTOR¦СЕКТОР {0}¦SECTOR {0}
Buni faqat {0} ko'radi. Undan so'rang!¦Это видит только {0}. Спросите!¦Only {0} can see this. Ask them!
{0}-o'lchagich¦Датчик {0}¦Meter {0}
{0} richag: {1} kVt. {2} richag: {3} kVt.¦Рычаг {0}: {1} кВт. Рычаг {2}: {3} кВт.¦Lever {0}: {1} kW. Lever {2}: {3} kW.
{0}-dalil¦Улика {0}¦Clue {0}
Guvoh {0}¦Свидетель {0}¦Witness {0}
Buni faqat {0} o'qiy oladi¦Это может прочитать только {0}¦Only {0} can read this
{0}-sektor¦Сектор {0}¦Sector {0}
{0}-sektor · SHIFT {1}/{2}¦Сектор {0} · SHIFT {1}/{2}¦Sector {0} · SHIFT {1}/{2}
Menda beshinchi dalil bor. {0}.¦У меня пятая улика. {0}.¦I have the fifth clue. {0}.
Hisoblab chiqdim: {0} simni kes.¦Я посчитал: режь провод ({0}).¦I worked it out: cut the {0} wire.
{0} richag albatta yoqilishi kerak.¦Рычаг {0} точно нужно включить.¦Lever {0} definitely has to be on.
Birinchi plita devordan sanaganda {0}-qatorda.¦Первая плита в ряду {0}, считая от стены.¦The first tile is in row {0}, counting from the wall.
Sherik: «{0}»¦Напарник: «{0}»¦Partner: "{0}"
Siz: {0}¦Вы: {0}¦You: {0}
Xaritani faqat {0} ko'radi. U sizga yo'l aytsin¦Карту видит только {0}. Пусть ведёт вас¦Only {0} can see the map. Let them guide you
Buni faqat {0} o'qiy oladi. Undan so'rang¦Это может прочитать только {0}. Спросите¦Only {0} can read this. Ask them
Maslahat {0}/3¦Подсказка {0}/3¦Hint {0}/3
Oranizdagi xoin: {0}.¦Предатель среди вас: {0}.¦The traitor among you: {0}.
Maxfiy vazifa: {0} — {1}. Vaqt {2}, xato {3} ta, maslahat {4} ta.¦Тайное задание: {0} — {1}. Время {2}, ошибок {3}, подсказок {4}.¦Secret task: {0} — {1}. Time {2}, mistakes {3}, hints {4}.
bajarildi¦выполнено¦done
bajarilmadi¦не выполнено¦not done
{0}-sektordan davom¦Продолжить с сектора {0}¦Continue from sector {0}
{0} yo'l aytadi, siz yuring¦{0} ведёт, вы идёте¦{0} gives directions, you walk
{0} o'yindan chiqdi¦{0} вышел из игры¦{0} left the game
Oson¦Легко¦Easy
O'rta¦Средне¦Medium
Qiyin¦Сложно¦Hard
Raund boshlandi¦Раунд начался¦Round started
Skaner olindi. Pult chap devorda¦Сканер взят. Пульт у левой стены¦Scanner picked up. The console is by the left wall
Asbob olindi. Endi oynalarni burish mumkin¦Инструмент взят. Теперь можно крутить зеркала¦Toolkit picked up. You can turn the mirrors now
Fusion kalit olindi. Eshikka boring¦Ключ взят. Идите к двери¦Fusion key picked up. Go to the door
signal tutildi¦сигнал пойман¦signal caught
Signal ochildi! 1 va 2-belgi chap devorda¦Сигнал раскрыт! Символы 1 и 2 на левой стене¦Signal decoded! Symbols 1 and 2 are on the left wall
Bu oyna yana bitta oynani ham burdi!¦Это зеркало повернуло и другое!¦That mirror turned another one too!
lazer ulandi¦лазер подключён¦laser connected
Lazer ulandi! 3 va 4-belgi o'ng devorda¦Лазер подключён! Символы 3 и 4 на правой стене¦Laser connected! Symbols 3 and 4 are on the right wall
ketma-ket bosish tokni o'chirdi¦двойное нажатие отключило свет¦pressing twice cut the power
Shoshildingiz: tok 6 soniyaga o'chdi¦Поспешили: света нет 6 секунд¦Too hasty: the power is out for 6 seconds
shovqin 15 soniyani yedi¦шум отнял время¦noise cost time
Juda shovqin!¦Слишком шумно!¦Too noisy!
belgili qulf ochildi¦замок с символами открыт¦symbol lock opened
xato belgilar¦неверные символы¦wrong symbols
seyf ochildi¦сейф открыт¦safe opened
Xato sim! Guvohlar gapini o'zgartirdi¦Не тот провод! Свидетели сменили показания¦Wrong wire! The witnesses changed their story
energiya ulandi¦питание подано¦power connected
xato plita¦неверная плита¦wrong tile
Xato plita! Boshidan yuring.¦Не та плита! Идите с начала.¦Wrong tile! Start again.
ko'r yo'ldan o'tdi¦слепой путь пройден¦crossed the blind path
Batareyani kapsulaga olib boring!¦Несите батарею к капсуле!¦Take the battery to the capsule!
qo'shimcha joy ochildi¦открыто ещё одно место¦extra seat opened
Yana bitta joy ochildi! Kapsulaga kiring¦Открыто ещё одно место! Входите в капсулу¦One more seat is open! Get in the capsule
Rahmat! Ketdik!¦Спасибо! Уходим!¦Thank you! Let's go!
kapsulaga kirdi¦вошёл в капсулу¦got in the capsule
Yechim ochildi.¦Решение открыто.¦Solution shown.
Yadro yonida Fusion kalit chiqdi¦У ядра появился ключ¦The fusion key appeared by the core
Zo'r! Endi asbobni olib, oynalarni bur.¦Отлично! Теперь возьми инструмент и поверни зеркала.¦Great! Now grab the toolkit and turn the mirrors.
Lazer tayyor. Endi signalni tut.¦Лазер готов. Теперь поймай сигнал.¦The laser is ready. Now catch the signal.
(sherik aldagan edi)¦(напарник соврал)¦(your partner lied)
Xato!¦Ошибка!¦Wrong!
Bunker qulayapti! Kapsulada faqat 1 joy bor¦Бункер рушится! В капсуле только 1 место¦The bunker is collapsing! The capsule has only 1 seat
Men kapsulani tekshirib turaman...¦Я пока проверю капсулу...¦I will go and check the capsule...
Yadrodagi batareya bilan ikkimiz ham sig'amiz!¦С батареей из ядра поместимся оба!¦With the core battery we both fit!
Hamma kapsulada¦Все в капсуле¦Everyone is in the capsule
Siz sherikni qoldirdingiz¦Вы бросили напарника¦You left your partner behind
Sherik kapsulani egalladi¦Напарник занял капсулу¦Your partner took the capsule
Bunker quladi¦Бункер рухнул¦The bunker collapsed
Kapsula yopildi, hamma sig'madi¦Капсула закрылась, поместились не все¦The capsule closed, not everyone fit
Batareya¦Батарея¦Battery
Skaner¦Сканер¦Scanner
Asbob¦Набор¦Toolkit
Kalit¦Ключ¦Key
Yorug'lik xalaqit beryapti¦Свет мешает¦Too much light
LAZER KERAK¦НУЖЕН ЛАЗЕР¦LASER NEEDED
SIGNAL KERAK¦НУЖЕН СИГНАЛ¦SIGNAL NEEDED
Qoida¦Правило¦Rule
Uchtadan faqat 1 guvoh rostgo'y. Qolgan 2 tasi yolg'onchi.¦Из трёх правдив только 1 свидетель. Остальные 2 лжецы.¦Only 1 of the three witnesses tells the truth. The other 2 are liars.
Uchtadan 2 guvoh rostgo'y. Faqat 1 tasi yolg'onchi.¦Из трёх правдивы 2 свидетеля. Лжец только 1.¦2 of the three witnesses tell the truth. Only 1 is a liar.
YADRO OQIMI¦ПОТОК ЯДРА¦CORE FLOW
HECH KIMGA¦НИКОМУ¦TRUST
ISHONMA¦НЕ ВЕРЬ¦NO ONE
QULASH¦ОБВАЛ¦COLLAPSE
Kapsulaga!¦В капсулу!¦To the capsule!
Oqimni ko'rdim: belgilarni 1 dan 4 ga ter.¦Я видел поток: вводи символы от 1 к 4.¦I saw the flow: enter the symbols 1 to 4.
Oqimni ko'rdim: belgilarni teskari ter, 4 dan 1 ga.¦Я видел поток: вводи наоборот, от 4 к 1.¦I saw the flow: enter them backwards, 4 to 1.
Sherikning dalili¦Улика напарника¦Partner's clue
(yolg'on edi, ko'zini olib qochdi)¦(это была ложь, он отводил взгляд)¦(a lie, they looked away)
(rost edi)¦(это была правда)¦(it was true)
Menga ishon¦Поверь мне¦Trust me
Albatta... ishonaman.¦Конечно... верю.¦Of course... I trust you.
Ishonaman. Davom etamiz.¦Верю. Идём дальше.¦I trust you. Let's keep going.
U aldayaptimi?¦Ты не врёшь?¦Are you lying?
Hali hech narsa demadim-ku!¦Я же ещё ничего не сказал!¦I have not said anything yet!
Siz sherikni qayta-qayta aybladingiz¦Вы снова и снова обвиняли напарника¦You kept accusing your partner
Birga qolamiz¦Держимся вместе¦Stay together
Batareyani ol, ikkinchi joyni ochamiz!¦Бери батарею, откроем второе место!¦Grab the battery, we will open the second seat!
Kelishdik. Hech kim qolib ketmaydi.¦Договорились. Никого не бросим.¦Deal. Nobody gets left behind.
Qaytar¦Повтори¦Say that again
Hozircha aytadigan gapim yo'q.¦Пока мне нечего сказать.¦I have nothing to say yet.
Menda dalil bor¦У меня есть улика¦I have a clue
Oldimga kel¦Подойди ко мне¦Come to me
Kutib tur¦Подожди¦Wait
Batareyani o'rnat¦Вставить батарею¦Fit battery
Birga kirish¦Войти вместе¦Go in together
Yolg'iz kirish¦Войти одному¦Go in alone
Kapsulaga kirish¦Войти в капсулу¦Enter capsule
Batareyani yech¦Снять батарею¦Take battery
Chiroq¦Свет¦Lights
Skanerni ol¦Взять сканер¦Take scanner
Asbobni ol¦Взять набор¦Take toolkit
Signalni tut¦Поймать сигнал¦Catch signal
Avval skaner kerak¦Сначала нужен сканер¦You need the scanner first
Oynani bur¦Повернуть¦Turn mirror
Avval asbob kerak¦Сначала нужен набор¦You need the toolkit first
Kalitni ol¦Взять ключ¦Take key
Qulfni och¦Открыть замок¦Open lock
Fusion kalit kerak¦Нужен ключ¦You need the fusion key
Tingla¦Слушать¦Listen
O'qi¦Читать¦Read
Kod ter¦Ввести код¦Enter code
Sim kes¦Резать провод¦Cut wire
Quvvat ber¦Подать питание¦Send power
Avval chiroqni o'chiring¦Сначала выключите свет¦Turn off the lights first
Xaritani ko'r¦Карта¦View map
Tugmani bos¦Нажать¦Press button
Avval plitalar ustidan yurib keling¦Сначала пройдите по плитам¦Cross the tiles first
Yorug'lik xalaqit beryapti. Chiroqni o'chiring¦Свет мешает. Выключите его¦Too much light. Turn it off
Daftaringizga yozildi.¦Записано в блокнот.¦Saved in your notebook.
Tok yo'q, kuting¦Нет света, ждите¦No power, wait
Yo'l chap chetdan boshlanadi¦Путь начинается с левого края¦The path starts at the left edge
3 ta raqam kerak¦Нужно 3 цифры¦Enter 3 digits
Hali bo'sh. Terminallarni o'qing.¦Пока пусто. Прочитайте терминалы.¦Still empty. Read the terminals.
Final: qutqaruv kapsulasi¦Финал: спасательная капсула¦Finale: the escape capsule
Hammangiz qutuldingiz¦Вы все спаслись¦You all escaped
Batareya yetmagan joyni ochdi. Bunker orqangizda quladi.¦Батарея открыла недостающее место. Бункер рухнул за вами.¦The battery opened the missing seat. The bunker fell behind you.
Yolg'iz qutuldingiz¦Вы спаслись в одиночку¦You escaped alone
Sherik sizni tashlab ketdi¦Напарник вас бросил¦Your partner left you behind
U kapsulaga sizdan oldin kirdi.¦Он вошёл в капсулу раньше вас.¦They got into the capsule before you.
Bunker qulab tushdi¦Бункер рухнул¦The bunker collapsed
Vaqt tugadi. Oxirgi sektordan qayta boshlashingiz mumkin.¦Время вышло. Можно начать с последнего сектора.¦Time ran out. You can restart from the last sector.
Kapsula to'ldi¦Капсула заполнена¦The capsule is full
KOD TO'G'RI¦КОД ПРЯМОЙ¦CODE FORWARDS
1 DAN 4 GA¦ОТ 1 К 4¦1 TO 4
KOD TESKARI¦КОД НАОБОРОТ¦CODE BACKWARDS
4 DAN 1 GA¦ОТ 4 К 1¦4 TO 1
U YERDA¦ТАМ МЕСТ¦NOT ENOUGH
JOY YETMAYDI¦НЕ ХВАТИТ¦SEATS THERE
Siz qutuldingiz¦Вы спаслись¦You escaped
Siz bunkerda qoldingiz¦Вы остались в бункере¦You were left in the bunker
U sizni tashlab ketmoqchi edi, siz oldinroq bo'ldingiz.¦Он хотел вас бросить, но вы успели раньше.¦They were going to leave you, but you got there first.
U sizga ishongan edi.¦Он вам верил.¦They trusted you.
Sherigingiz halol edi, lekin ayblovlaringizdan ranjidi.¦Напарник был честен, но обиделся на ваши обвинения.¦Your partner was honest but was hurt by your accusations.
Sherigingiz xoin edi.¦Напарник был предателем.¦Your partner was a traitor.
Sherigingiz halol edi.¦Напарник был честен.¦Your partner was honest.
Oranizda xoin yo'q edi.¦Предателя среди вас не было.¦There was no traitor among you.
Xostni kuting¦Ждите хоста¦Wait for the host
Boshqalarni kuting¦Ждите остальных¦Wait for the others
Batareyani kapsulaga o'rnating¦Вставьте батарею в капсулу¦Fit the battery to the capsule
Kapsulaga kiring!¦Входите в капсулу!¦Get in the capsule!
Kapsulaga kiring yoki batareyani oling¦Войдите в капсулу или возьмите батарею¦Enter the capsule or take the battery
Skanerni toping¦Найдите сканер¦Find the scanner
Pultda signalni tuting¦Поймайте сигнал на пульте¦Catch the signal at the console
Asbobni toping¦Найдите набор инструментов¦Find the toolkit
Lazerni qabul qilgichga yo'naltiring¦Направьте лазер в приёмник¦Guide the laser to the receiver
Fusion kalitni oling¦Возьмите ключ¦Take the fusion key
Belgilar va yadro oqimini tekshirib, qulfni oching¦Сверьте символы и поток ядра, откройте замок¦Check the symbols and the core flow, then open the lock
Terminallardagi dalillarni o'qing¦Прочитайте улики на терминалах¦Read the clues on the terminals
Guvohlarni tinglang¦Выслушайте свидетелей¦Listen to the witnesses
Richaglar quvvatini o'qing¦Прочитайте мощность рычагов¦Read the lever outputs
Kodni toping va eshikda tering¦Найдите код и введите у двери¦Work out the code and enter it at the door
Xavfsiz simni toping va kesing¦Найдите безопасный провод и перережьте¦Find the safe wire and cut it
Yig'indini toping va eshikda yoqing¦Найдите сумму и включите у двери¦Find the sum and switch it on at the door
Tugmani bosing!¦Нажмите кнопку!¦Press the button!
Xaritani yodlang, plitalardan o'ting¦Запомните карту и пройдите по плитам¦Memorise the map and cross the tiles
Yakka o'yin¦Одиночная игра¦Play solo
Bu oldindan ko'rish oynasida onlayn va mikrofon yopiq. Do'stlar bilan o'ynash uchun o'yinni o'z saytidan oching.¦В этом окне предпросмотра онлайн и микрофон недоступны. Чтобы играть вместе, откройте игру на её сайте.¦Online play and the microphone are blocked in this preview. Open the game on its own site to play together.
Bunday xona topilmadi. Kodni tekshiring.¦Комната не найдена. Проверьте код.¦No such room. Check the code.
Ulanib bo'lmadi. Internetni tekshirib, qayta urining.¦Не удалось подключиться. Проверьте интернет и попробуйте снова.¦Could not connect. Check your internet and try again.
Brauzer ovozni ochmadi.¦Браузер не включил звук.¦Your browser did not allow sound.
Ulanmoqda...¦Подключение...¦Connecting...
Kod 5 ta belgidan iborat.¦Код состоит из 5 знаков.¦The code has 5 characters.
Do'stlaringizni kuting (2–4 kishi)¦Ждите друзей (2–4 человека)¦Waiting for friends (2 to 4 players)
O'yinchilarni kuting yoki sun'iy intellekt qo'shib boshlang¦Ждите игроков или добавьте ИИ и начинайте¦Wait for players, or add an AI player and start
Ochiq xona qidirilmoqda...¦Ищем открытую комнату...¦Looking for an open room...
Hozir hamma xonalar band. Birozdan keyin urining.¦Сейчас все комнаты заняты. Попробуйте чуть позже.¦All rooms are busy right now. Try again shortly.
Hamma tayyor bo'lsa, boshlang¦Когда все готовы, начинайте¦Start when everyone is ready
Xost boshlashini kuting¦Ждите, пока хост начнёт¦Waiting for the host to start
Havola nusxalandi¦Ссылка скопирована¦Link copied
Mikrofon yoqiq¦Микрофон включён¦Microphone is on
Mikrofon yoqildi. Yaqin turganlar yaxshi eshitadi¦Микрофон включён. Ближние слышат лучше¦Microphone on. Players near you hear you best
Mikrofon o'chirildi¦Микрофон выключен¦Microphone off
Mikrofonga ruxsat berilmadi. Brauzer sozlamasidan yoqing¦Нет доступа к микрофону. Разрешите его в настройках браузера¦Microphone access was refused. Allow it in your browser settings
Xost chiqib ketdi, xona yopildi.¦Хост вышел, комната закрыта.¦The host left and the room closed.
{0} ovozi o'chirildi¦Звук игрока {0} выключен¦{0} is muted
{0} ovozi yoqildi¦Звук игрока {0} включён¦{0} is unmuted
Sherik kapsulaga otildi¦Напарник бросился к капсуле¦Your partner ran for the capsule
Kechir. Bittamiz chiqamiz.¦Прости. Выйдет только один.¦Sorry. Only one of us gets out.
Kechiringlar. Men ketdim.¦Простите. Я ухожу.¦Sorry, everyone. I am leaving.
Belgilarim: {0} va {1}¦Мои символы: {0} и {1}¦My symbols: {0} and {1}
{0} va {1}-belgi¦Символы {0} и {1}¦Symbols {0} and {1}
{0} va {1}¦{0} и {1}¦{0} and {1}
doira va xoch¦круг с крестом¦circle with a cross
qum soati¦песочные часы¦hourglass
quyosh¦солнце¦sun
uchburchak¦треугольник¦triangle
to'lqinlar¦волны¦waves
ko'z¦глаз¦eye
olti burchak¦шестиугольник¦hexagon
yulduz¦звезда¦star
Yuklanmadi. Sahifani yangilang¦Не загрузилось. Обновите страницу¦Loading failed. Refresh the page
Avto¦Авто¦Auto
Tez¦Быстро¦Fast
Chiroyli¦Красиво¦Best looks
siz¦вы¦you
xost¦хост¦host
Qanday o'ynaladi?¦Как играть?¦How to play
Maqsad: 5 ta eshikni ochib, bunkerdan qochish¦Цель: открыть 5 дверей и сбежать из бункера¦Goal: open 5 doors and escape the bunker
Internet sekin. Ulanish kutilmoqda...¦Медленный интернет. Ждём соединение...¦Slow internet. Waiting for the connection...
3 ta har xil raqam tering.¦Введите 3 разные цифры.¦Enter 3 different digits.
Qayerga borishni ko'rsat¦Показать, куда идти¦Show me where to go
Har sektorda 1 ta maslahat ochiq¦1 подсказка открыта в каждом секторе¦1 hint is open in every sector
Birinchi xatosi hisobga kirmaydi¦Первая ошибка не считается¦First mistake does not count
vaqt cheksiz, shoshilmang¦время не ограничено, не спешите¦no time limit, take it easy
Qulfning 4 ta belgisini va tartibini toping¦Найдите 4 символа замка и их порядок¦Find the 4 lock symbols and their order
3 xonali kodni toping¦Найдите код из 3 цифр¦Find the 3-digit code
Xavfsiz simni toping¦Найдите безопасный провод¦Find the safe wire
Ko'rinmas yo'ldan o'ting¦Пройдите по невидимому пути¦Cross the invisible path
Eshikka aynan kerakli quvvatni bering¦Дайте двери ровно нужную мощность¦Give the door the exact power it needs
Qiynalsangiz, «Yordam»ni bosing: tushuntirish, maslahat va yo'l belgisi o'sha yerda.¦Если трудно, нажмите «Помощь»: там объяснение, подсказки и метка пути.¦If you get stuck, press Help: it has the explanation, hints and a waypoint.
Eshikda 4 ta belgili qulf bor. Belgilar ham, ularning tartibi ham shu xonada yashiringan.¦На двери замок с 4 символами. И символы, и их порядок спрятаны в этой комнате.¦The door has a 4-symbol lock. Both the symbols and their order are hidden in this room.
Xonani kezing va hamma narsani sinab ko'ring. Devordagi lavhalar bejiz emas, reklamadan tashqari.¦Обойдите комнату и пробуйте всё. Таблички на стенах висят не просто так, кроме рекламы.¦Walk around and try everything. The signs on the walls are there for a reason, except the ads.
Chiqish yo'lidan boshqa hamma narsa¦Всё, кроме выхода¦Everything but the way out
Qochib chiqqan odam och bo'ladi¦После побега хочется есть¦Escaping makes you hungry
Hatto bunkerga ham yetkazamiz¦Доставим даже в бункер¦We deliver even to a bunker
Bugun yetkazib beramiz¦Доставим сегодня¦Delivered today
Bu yerda sizning reklamangiz bo'lishi mumkin edi¦Здесь могла быть ваша реклама¦Your ad could have been here
2-MAVSUM¦СЕЗОН 2¦SEASON 2
Kapsulagacha yetkazmaymiz¦До капсулы не доставляем¦We do not deliver to the capsule
Yo'l xaritasi shu xonada yashiringan.¦Карта пути спрятана в этой комнате.¦The map of the path is hidden in this room.
Narigi tomonda tugma bor.¦На другой стороне есть кнопка.¦There is a button on the far side.
Qaysilarini yoqishni xonadagi asboblardan bilib oling.¦Какие включить, подскажут приборы в комнате.¦The gauges in the room tell you which ones to turn on.
Xonani kezing. Biror narsaga yaqin borsangiz, to'q sariq tugma yonadi.¦Обойдите комнату. Рядом с предметом загорится оранжевая кнопка.¦Walk around the room. The orange button lights up when you are near something.
Zo'r! Maqsad chap tepada yozilgan, yo'lini o'zingiz topasiz. Qiynalsangiz, «Yordam»ni bosing.¦Отлично! Цель написана слева вверху, а путь найдёте сами. Если трудно, нажмите «Помощь».¦Great! The goal is at the top left. How to reach it is up to you. If you get stuck, press Help.
Nima qilishni o'zingiz topasiz. Faqat «Oson» darajada to'q sariq belgi yo'l ko'rsatadi.¦Что делать, вы находите сами. Только на уровне «Легко» оранжевая метка показывает путь.¦You work out what to do yourself. Only on Easy does an orange marker show the way.
Vaqt cheksiz. «Qiyin»da har xato SHIFT qiladi: bunker qoidasi o'zgaradi. «Vaqtga»da vaqt tugasa ham SHIFT bo'ladi.¦Время не ограничено. На «Сложно» каждая ошибка вызывает SHIFT: правило бункера меняется. В режиме «На время» SHIFT наступает и по таймеру.¦There is no time limit. On Hard, every mistake causes a SHIFT: the bunker rule changes. In Timed mode, running out of time causes a SHIFT too.
Tushunmay qolsangiz, «Yordam»ni bosing. U yerda tushuntirish, daftar, 3 ta maslahat va yo'l belgisi bor.¦Если непонятно, нажмите «Помощь». Там объяснение, блокнот, 3 подсказки и метка пути.¦If you are lost, press Help. It has the explanation, your notebook, 3 hints and a waypoint.
Vaqtga¦На время¦Timed
Skaner olindi. U signal tutadi¦Сканер взят. Он ловит сигналы¦Scanner picked up. It catches signals
Asbob olindi. U bilan nimanidir burish mumkin¦Инструмент взят. Им можно что-то повернуть¦Toolkit picked up. It can turn something
Fusion kalit olindi¦Ключ взят¦Fusion key picked up
Signal ochildi! Bitta ekran yondi¦Сигнал раскрыт! Один экран загорелся¦Signal decoded! A screen lit up
Lazer ulandi! Bitta ekran yondi¦Лазер подключён! Один экран загорелся¦Laser connected! A screen lit up
Kapsula 90 soniyadan keyin yopiladi¦Капсула закроется через 90 секунд¦The capsule closes in 90 seconds
Xonada yangi narsa paydo bo'ldi¦В комнате появилось что-то новое¦Something new appeared in the room
Zo'r! Yarmi tayyor.¦Отлично! Половина готова.¦Great! Half done.
Xato, lekin Kuzatuvchi buni hisobdan o'chirdi¦Ошибка, но Дешифровщик её списал¦Wrong, but the Decoder wiped it off the record
Yozib ol¦Записать¦Note it down
2 ta belgi daftaringizga yozildi¦2 символа записаны в блокнот¦2 symbols written in your notebook
Yaqin¦Близко¦Close
Uzoq¦Далеко¦Far
Doiradagi 4 ta belgini kerakli tartibda bosing.¦Нажмите 4 символа на круге в нужном порядке.¦Press 4 symbols on the ring in the right order.
Belgilar to'g'ri, lekin tartibi xato. Yadro oqimiga qarang.¦Символы верные, но порядок неправильный. Посмотрите на поток ядра.¦The symbols are right, but the order is wrong. Look at the core flow.
4 tadan {0} ta belgi to'g'ri. Qolganini almashtiring.¦Верных символов: {0} из 4. Замените остальные.¦{0} of 4 symbols are right. Change the others.
Hali topilmagan¦Ещё не найдены¦Not found yet
Tartib¦Порядок¦Order
Yadro zarralari tepaga oqsa 1 dan 4 ga, pastga oqsa 4 dan 1 ga bosing.¦Если частицы ядра текут вверх, нажимайте от 1 к 4, если вниз, от 4 к 1.¦If the core particles flow up, press 1 to 4. If they flow down, press 4 to 1.
Eshik yonidagi lavhani yadro oqimi bilan solishtiring.¦Сравните табличку у двери с потоком ядра.¦Compare the sign by the door with the core flow.
Yechimni ko'rsat¦Показать решение¦Show the solution
Chiroqni o'chiring: dalillar qorong'ida ko'rinadi¦Выключите свет: улики видны в темноте¦Turn off the lights: clues show in the dark
Yongan ekrandagi belgilarni yozib oling¦Запишите символы с загоревшегося экрана¦Note down the symbols on the lit screen
Onlaynda o'yin to'xtamaydi¦Онлайн игра не останавливается¦The game keeps running online
O'tkazib yuborish¦Пропустить¦Skip
Chat¦Чат¦Chat
Yuborish¦Отправить¦Send
Xabar yozing¦Напишите сообщение¦Type a message
Gapirish¦Сказать¦Speak
Gapiring...¦Говорите...¦Listening...
Tarjima: yoqiq¦Перевод: вкл¦Translation: on
Tarjima: o'chiq¦Перевод: выкл¦Translation: off
Tarjima bo'lmadi, asl matn¦Перевод не удался, показан оригинал¦Translation failed, showing the original
Hali xabar yo'q. Birinchi bo'lib yozing!¦Сообщений пока нет. Напишите первым!¦No messages yet. Be the first to write!
Yozish yoki gapirish¦Написать или сказать¦Write or speak
Bu telefonda nutqni yozuvga aylantirib bo'lmadi. Yozib yuboring¦На этом телефоне не удалось распознать речь. Напишите текстом¦Speech recognition didn't work on this phone. Please type instead
Har kim o'z tilida yozadi, siz o'z tilingizda o'qiysiz. Tarjima bepul: matn MyMemory xizmatiga yuboriladi, parol yoki telefon raqami yozmang. Kerak bo'lmasa, tarjimani o'chiring.¦Каждый пишет на своём языке, а вы читаете на своём. Перевод бесплатный: текст отправляется в сервис MyMemory, не пишите пароли и номера телефонов. Если перевод не нужен, выключите его.¦Everyone writes in their own language and you read it in yours. Translation is free: the text goes to the MyMemory service, so don't write passwords or phone numbers. Turn translation off if you don't need it.
Mashq bilan boshlash¦Начать с обучения¦Start with a guided round
Boshqaruv¦Управление¦Controls
Final¦Финал¦Finale
Birga¦Вместе¦Together
Chap barmog'ingizni doiraga qo'yib suring. Shunday yurasiz.¦Поставьте левый палец на круг и двигайте. Так вы ходите.¦Put your left thumb on the circle and drag. That is how you walk.
W A S D tugmalari bilan yuring.¦Ходите клавишами W A S D.¦Walk with the W A S D keys.
O'ng tomonda barmog'ingizni suring. Shunday atrofga qaraysiz.¦Проведите пальцем по правой стороне. Так вы осматриваетесь.¦Drag a finger on the right side. That is how you look around.
Sichqonchani bosib turib suring. Shunday atrofga qaraysiz.¦Зажмите мышь и двигайте. Так вы осматриваетесь.¦Hold the mouse button and drag. That is how you look around.
Yaqin keldingiz! Endi to'q sariq tugmani bosing.¦Вы рядом! Теперь нажмите оранжевую кнопку.¦You are close! Now press the orange button.
Yaqin keldingiz! Endi E tugmasini bosing.¦Вы рядом! Теперь нажмите клавишу E.¦You are close! Now press E.
Nima qilishni bilmasangiz, «Yordam»ni bosing¦Не знаете, что делать? Нажмите «Помощь»¦Not sure what to do? Press Help
Chap barmoq: yurish. O'ng barmoq: atrofga qarash.¦Левый палец: ходьба. Правый палец: осмотр.¦Left thumb: walk. Right thumb: look around.
W A S D: yurish. Sichqoncha: atrofga qarash. E: ishlatish.¦W A S D: ходьба. Мышь: осмотр. E: действие.¦W A S D: walk. Mouse: look around. E: use.
Biror narsaga yaqin borsangiz, to'q sariq tugma yonadi va nima qilishini yozadi.¦Подойдите к предмету, и оранжевая кнопка загорится и напишет, что она сделает.¦Get close to something and the orange button lights up and says what it will do.
Masalan: zarralar pastga oqyapti. Demak avval 4-belgini, keyin 3, 2 va 1-belgini bosing.¦Пример: частицы текут вниз. Значит, сначала нажмите символ 4, потом 3, 2 и 1.¦Example: the particles flow down. So press symbol 4 first, then 3, 2 and 1.
Masalan: 60 kVt kerak. A = 30, D = 20, F = 10 bo'lsa, 30 + 20 + 10 = 60. A, D va F ni yoqing.¦Пример: нужно 60 кВт. Если A = 30, D = 20, F = 10, то 30 + 20 + 10 = 60. Включите A, D и F.¦Example: you need 60 kW. If A = 30, D = 20 and F = 10, then 30 + 20 + 10 = 60. Switch on A, D and F.
Masalan: «5 7 2: hech biri to'g'ri emas» desa, kodda 5, 7 va 2 yo'q. Keyingi dalil «5 8 2: bitta raqam to'g'ri va o'z joyida» desa, o'rtadagi raqam 8.¦Пример: «5 7 2: ни одна не верна» значит, что в коде нет 5, 7 и 2. Если следующая улика «5 8 2: одна цифра верна и на своём месте», то в середине стоит 8.¦Example: "5 7 2: none is right" means 5, 7 and 2 are not in the code. If the next clue is "5 8 2: one digit is right and in its place", the middle digit is 8.
Masalan: Beta «Alfa yolg'on gapiryapti» deydi. Ikkalasi birga rostgo'y bo'la olmaydi, demak bittasi yolg'onchi.¦Пример: Бета говорит «Альфа лжёт». Оба сразу правдивыми быть не могут, значит, один из них лжец.¦Example: Beta says "Alpha is lying". They can't both be truthful, so one of them is a liar.
Masalan: 1 va 2-qadam pastki qatorda, 3-qadam bitta tepada. Demak ikki plita oldinga, keyin bitta plita chapga yuring.¦Пример: шаги 1 и 2 в нижнем ряду, шаг 3 на ряд выше. Значит, две плиты вперёд, потом одна плита влево.¦Example: steps 1 and 2 are in the bottom row and step 3 is one row up. So walk two tiles forward, then one tile left.
Batareyani o'rnatsangiz, hamma sig'adi. Eng yaxshi yakun shu.¦Если установить батарею, места хватит всем. Это лучший финал.¦If you install the battery, everyone fits. That is the best ending.
Har kim boshqa dalilni ko'radi. Mikrofonni yoqing va ko'rganingizni ayting.¦Каждый видит свою улику. Включите микрофон и расскажите, что видите.¦Everyone sees a different clue. Turn on your microphone and say what you see.
«Aloqa» tugmasida tayyor gaplar va chat bor. Har kim ularni o'z tilida o'qiydi.¦В кнопке «Связь» есть готовые фразы и чат. Каждый читает их на своём языке.¦The Talk button has ready phrases and the chat. Everyone reads them in their own language.
«Dunyo bo'ylab»ni bossangiz, ochiq xonaga kirasiz. Odam kam bo'lsa, xost sun'iy intellekt qo'shadi yoki kutadi.¦Кнопка «Со всем миром» ведёт в открытую комнату. Если людей мало, хост добавит ИИ-игроков или подождёт.¦Play worldwide puts you in an open room. If there are few people, the host can add AI players or wait.
Birovning ovozi yoki xabari yoqmasa, chap tepada ismini bosing: u jim bo'ladi.¦Если чей-то голос или сообщения мешают, нажмите на имя слева вверху, и игрок замолчит.¦If someone's voice or messages bother you, tap their name at the top left to mute them.
Oranizda bitta xoin bo'lishi mumkin. Uning vazifasi boshqa.¦Среди вас может быть один предатель. У него другая задача.¦One of you may be a traitor with a different mission.
`;
// Chatda ko'p yoziladigan gaplar: bular internetsiz, aniq va bepul tarjima bo'ladi.
const TALK = `
Salom¦Привет¦Hi
Assalomu alaykum¦Здравствуйте¦Hello
Qalaysan¦Как дела¦How are you
Yaxshi¦Хорошо¦Good
Ha¦Да¦Yes
Yo'q¦Нет¦No
Rahmat¦Спасибо¦Thank you
Iltimos¦Пожалуйста¦Please
Kechirasiz¦Извините¦Sorry
Tushunmadim¦Не понял¦I don't understand
Tushundim, rahmat¦Понял, спасибо¦Got it, thanks
Bilmayman¦Не знаю¦I don't know
Kel¦Иди сюда¦Come here
Kutib tur¦Подожди¦Wait
Kutaylik¦Давайте подождём¦Let's wait
Ketdik¦Поехали¦Let's go
Boshlaymizmi¦Начинаем¦Shall we start
Tayyorman¦Я готов¦I'm ready
Qayerdasan¦Где ты¦Where are you
Nima qilamiz¦Что делаем¦What do we do
Yordam ber¦Помоги¦Help me
Senda qaysi dalil bor¦Какая у тебя улика¦Which clue do you have
Ko'rdim¦Вижу¦I see it
Topdim¦Нашёл¦Found it
Chiroqni o'chir¦Выключи свет¦Turn off the light
Chiroqni yoq¦Включи свет¦Turn on the light
Tez bo'l¦Быстрее¦Hurry up
Sekinroq¦Помедленнее¦Slow down
Chapga¦Налево¦Left
O'ngga¦Направо¦Right
Oldinga¦Вперёд¦Forward
Orqaga qayt¦Вернись назад¦Go back
To'xta¦Стой¦Stop
Eshikka kel¦Иди к двери¦Come to the door
Batareyani ol¦Возьми батарею¦Take the battery
Kapsulaga kir¦Заходи в капсулу¦Get in the capsule
Sen xoinsan¦Ты предатель¦You are the traitor
Men xoin emasman¦Я не предатель¦I'm not the traitor
Zo'r o'yin¦Отличная игра¦Good game
Yana o'ynaymizmi¦Сыграем ещё¦Play again
Xayr¦Пока¦Bye
`;
const MAP = new Map(D.trim().split('\n').map(l => { const [k, ...v] = l.split('¦'); return [k, v]; }));
export const LANGS = [['uz', "O'zbekcha"], ['ru', 'Русский'], ['en', 'English']];
let cur = 'uz'; export const lang = () => cur; export const setLang = l => { if (LANGS.some(x => x[0] === l)) cur = l; };
export const m = (s, ...v) => [s.reduce((a, b, i) => a + `{${i - 1}}` + b), ...v];
export function tr(x) {
  if (Array.isArray(x)) { const f = tr(x[0]), r = x.slice(1); return f.includes('{0}') ? f.replace(/\{(\d)\}/g, (_, i) => tr(r[i])) : [f, ...r.map(tr)].filter(Boolean).join(' '); }
  if (typeof x !== 'string' || cur === 'uz') return String(x ?? '');
  const v = MAP.get(x); return v ? v[cur === 'ru' ? 0 : 1] : x; }
const norm = s => s.toLowerCase().replace(/[‘’ʻʼ`´]/g, "'").replace(/[.,!?…\s]+/g, ' ').trim(); let BOOK;
export function phrase(t, from, to) { const at = l => LANGS.findIndex(x => x[0] === l); if (!BOOK) { BOOK = new Map(); for (const l of (D + TALK).trim().split('\n')) { const v = l.split('¦'); if (v.length === 3 && !v[0].includes('{')) v.forEach((x, i) => { const k = i + norm(x); if (!BOOK.has(k)) BOOK.set(k, v); }); } } return BOOK.get(at(from) + norm(t))?.[at(to)] || ''; }

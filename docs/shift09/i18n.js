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
Yopish¦Закрыть¦Close
Kvant qulfi¦Квантовый замок¦Quantum lock
O'chirish¦Стереть¦Clear
Daftar¦Блокнот¦Notebook
Qaysi simni kesamiz?¦Какой провод режем?¦Which wire do we cut?
Faqat bittasi xavfsiz. Xato bo'lsa, guvohlar gapini o'zgartiradi.¦Безопасен только один. При ошибке свидетели сменят показания.¦Only one is safe. If you miss, the witnesses change their story.
Xavfsiz yo'l¦Безопасный путь¦Safe path
Chapdan o'ngga. Pastki qator devorga yaqin. Raqamlar qadam tartibini ko'rsatadi.¦Слева направо. Нижний ряд ближе к стене. Числа показывают порядок шагов.¦Left to right. The bottom row is nearest the wall. Numbers show the step order.
Yodladim¦Запомнил¦Got it memorised
Tushundim¦Понятно¦Got it
Maslahatlar¦Подсказки¦Hints
Yuklanmoqda¦Загрузка¦Loading
Do'stlar bilan¦С друзьями¦With friends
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
Guvohlar¦Свидетели¦Witnesses
Ko'r yo'l¦Слепой путь¦Blind path
Eshik 4 ta belgi bilan ochiladi. Belgilar ikki joyda yashiringan.¦Дверь открывают 4 символа. Они спрятаны в двух местах.¦The door opens with 4 symbols, hidden in two places.
Skaner bilan signalni tuting: 1 va 2-belgi ochiladi. Asbob bilan oynalarni burib, lazerni ulang: 3 va 4-belgi ochiladi.¦Поймайте сигнал сканером: откроются символы 1 и 2. Поверните зеркала и соедините лазер: откроются 3 и 4.¦Catch the signal with the scanner to reveal symbols 1 and 2. Turn the mirrors to connect the laser and reveal 3 and 4.
Tartibni yadro aytadi: zarralar tepaga oqsa 1 dan 4 ga, pastga oqsa 4 dan 1 ga.¦Порядок подскажет ядро: частицы летят вверх, значит от 1 к 4, вниз, значит от 4 к 1.¦The core gives the order: particles rising means 1 to 4, falling means 4 to 1.
Sherigingiz ham tartibni aytadi. U aldashi mumkin, tekshiring!¦Напарник тоже назовёт порядок. Он может врать, проверьте!¦Your partner will tell you the order too. They may lie, so check!
Har belgini faqat bitta odam ko'radi. Gaplashib birlashtiring!¦Каждый символ видит только один игрок. Поговорите и сложите их!¦Each symbol is visible to one player only. Talk and put them together!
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
Kapsulada joy yetmaydi.¦В капсуле не хватает мест.¦The capsule does not have enough seats.
Yadrodagi batareyani yechib (5 soniya), kapsulaga o'rnatsangiz (3,5 soniya), yana bitta joy ochiladi.¦Снимите батарею с ядра (5 секунд) и вставьте в капсулу (3,5 секунды): откроется ещё одно место.¦Take the battery from the core (5 seconds) and fit it to the capsule (3.5 seconds) to open one more seat.
Yolg'iz kirsangiz, sherik qoladi. Kechiksangiz, xoin sherik birinchi kiradi.¦Войдёте один, напарник останется. Замешкаетесь, предатель займёт место первым.¦Go in alone and your partner stays behind. Wait too long and a traitor gets in first.
Joy to'lishi bilan kapsula yopiladi. Kimga ishonasiz?¦Капсула закроется, как только места займут. Кому вы верите?¦The capsule closes as soon as it is full. Who do you trust?
Lazer burchaklarda 90° buriladi. Oyna nurga nisbatan qiya (45°) turishi kerak. Avval chap tomondagi ikki oynani to'g'rilang.¦Лазер поворачивает на углах на 90°. Зеркало должно стоять под 45° к лучу. Сначала настройте два левых зеркала.¦The laser turns 90° at each corner, so a mirror must sit at 45° to the beam. Set the two left mirrors first.
Bitta oyna o'zi bilan boshqasini ham buradi. Avval shuni sozlang, juftini oxirida to'g'rilang.¦Одно зеркало поворачивает и другое. Настройте сначала его, а парное в конце.¦One mirror turns another one with it. Set that one first and its partner last.
Yadro zarralari tepaga oqyapti: 1 dan 4 ga tering.¦Частицы ядра летят вверх: вводите от 1 к 4.¦The core particles are rising: enter 1 to 4.
Yadro zarralari pastga oqyapti: 4 dan 1 ga tering.¦Частицы ядра летят вниз: вводите от 4 к 1.¦The core particles are falling: enter 4 to 1.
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
Guvohlarni o'zing tekshir, shu sim chiqadi.¦Проверь свидетелей сам, выйдет этот провод.¦Check the witnesses yourself, you will get the same wire.
Xaritaga qara, birinchi plita o'sha yerda.¦Посмотри на карту, первая плита там.¦Look at the map, the first tile is right there.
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
{0} sim kesildi, to'g'ri¦провод ({0}) перерезан верно¦{0} wire cut, correct
{0} sim kesildi, xato¦провод ({0}) перерезан зря¦{0} wire cut, wrong
Bunker qulayapti! {0} kishisiz, joy {1} ta¦Бункер рушится! Вас {0}, мест {1}¦The bunker is collapsing! {0} of you, {1} seats
Kapsulada {0} joy. Yadro batareyasi yana bitta joy ochadi¦Мест в капсуле: {0}. Батарея ядра откроет ещё одно¦Capsule seats: {0}. The core battery opens one more
Qoida: {0}¦Правило: {0}¦Rule: {0}
Buni faqat {0} ko'radi¦Это видит только {0}¦Only {0} can see this
{0}-SEKTOR¦СЕКТОР {0}¦SECTOR {0}
Buni faqat {0} ko'radi. Undan so'rang!¦Это видит только {0}. Спросите!¦Only {0} can see this. Ask them!
Guvoh {0}¦Свидетель {0}¦Witness {0}
Buni faqat {0} o'qiy oladi¦Это может прочитать только {0}¦Only {0} can read this
{0}-sektor¦Сектор {0}¦Sector {0}
{0}-sektor · SHIFT {1}/{2}¦Сектор {0} · SHIFT {1}/{2}¦Sector {0} · SHIFT {1}/{2}
Hisoblab chiqdim: {0} simni kes.¦Я посчитал: режь провод ({0}).¦I worked it out: cut the {0} wire.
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
Xato sim! Guvohlar gapini o'zgartirdi¦Не тот провод! Свидетели сменили показания¦Wrong wire! The witnesses changed their story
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
Sim kes¦Резать провод¦Cut wire
Avval chiroqni o'chiring¦Сначала выключите свет¦Turn off the lights first
Xaritani ko'r¦Карта¦View map
Tugmani bos¦Нажать¦Press button
Avval plitalar ustidan yurib keling¦Сначала пройдите по плитам¦Cross the tiles first
Yorug'lik xalaqit beryapti. Chiroqni o'chiring¦Свет мешает. Выключите его¦Too much light. Turn it off
Daftaringizga yozildi.¦Записано в блокнот.¦Saved in your notebook.
Tok yo'q, kuting¦Нет света, ждите¦No power, wait
Yo'l chap chetdan boshlanadi¦Путь начинается с левого края¦The path starts at the left edge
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
Guvohlarni tinglang¦Выслушайте свидетелей¦Listen to the witnesses
Xavfsiz simni toping va kesing¦Найдите безопасный провод и перережьте¦Find the safe wire and cut it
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
Qayerga borishni ko'rsat¦Показать, куда идти¦Show me where to go
Har sektorda 1 ta maslahat ochiq¦1 подсказка открыта в каждом секторе¦1 hint is open in every sector
Birinchi xatosi hisobga kirmaydi¦Первая ошибка не считается¦First mistake does not count
vaqt cheksiz, shoshilmang¦время не ограничено, не спешите¦no time limit, take it easy
Qulfning 4 ta belgisini va tartibini toping¦Найдите 4 символа замка и их порядок¦Find the 4 lock symbols and their order
Xavfsiz simni toping¦Найдите безопасный провод¦Find the safe wire
Ko'rinmas yo'ldan o'ting¦Пройдите по невидимому пути¦Cross the invisible path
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
Xonani kezing. Biror narsaga yaqin borsangiz, to'q sariq tugma yonadi.¦Обойдите комнату. Рядом с предметом загорится оранжевая кнопка.¦Walk around the room. The orange button lights up when you are near something.
Zo'r! Maqsad chap tepada yozilgan, yo'lini o'zingiz topasiz. Qiynalsangiz, «Yordam»ni bosing.¦Отлично! Цель написана слева вверху, а путь найдёте сами. Если трудно, нажмите «Помощь».¦Great! The goal is at the top left. How to reach it is up to you. If you get stuck, press Help.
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
Masalan: Beta «Alfa yolg'on gapiryapti» deydi. Ikkalasi birga rostgo'y bo'la olmaydi, demak bittasi yolg'onchi.¦Пример: Бета говорит «Альфа лжёт». Оба сразу правдивыми быть не могут, значит, один из них лжец.¦Example: Beta says "Alpha is lying". They can't both be truthful, so one of them is a liar.
Masalan: 1 va 2-qadam pastki qatorda, 3-qadam bitta tepada. Demak ikki plita oldinga, keyin bitta plita chapga yuring.¦Пример: шаги 1 и 2 в нижнем ряду, шаг 3 на ряд выше. Значит, две плиты вперёд, потом одна плита влево.¦Example: steps 1 and 2 are in the bottom row and step 3 is one row up. So walk two tiles forward, then one tile left.
Batareyani o'rnatsangiz, hamma sig'adi. Eng yaxshi yakun shu.¦Если установить батарею, места хватит всем. Это лучший финал.¦If you install the battery, everyone fits. That is the best ending.
Har kim boshqa dalilni ko'radi. Mikrofonni yoqing va ko'rganingizni ayting.¦Каждый видит свою улику. Включите микрофон и расскажите, что видите.¦Everyone sees a different clue. Turn on your microphone and say what you see.
«Aloqa» tugmasida tayyor gaplar va chat bor. Har kim ularni o'z tilida o'qiydi.¦В кнопке «Связь» есть готовые фразы и чат. Каждый читает их на своём языке.¦The Talk button has ready phrases and the chat. Everyone reads them in their own language.
Birovning ovozi yoki xabari yoqmasa, chap tepada ismini bosing: u jim bo'ladi.¦Если чей-то голос или сообщения мешают, нажмите на имя слева вверху, и игрок замолчит.¦If someone's voice or messages bother you, tap their name at the top left to mute them.
Oranizda bitta xoin bo'lishi mumkin. Uning vazifasi boshqa.¦Среди вас может быть один предатель. У него другая задача.¦One of you may be a traitor with a different mission.
Chiqish¦Выйти¦Leave
5 ta sektor, bitta kapsula. Robotlarni yenging, jumboqlarni birga yeching va kim aldayotganini toping.¦5 секторов, одна капсула. Побеждайте роботов, решайте загадки вместе и найдите лжеца.¦5 sectors, one capsule. Beat the robots, solve puzzles together and find out who is lying.
Bo'sh joylarga sun'iy intellekt¦ИИ на свободные места¦Fill empty slots with AI
Hozir boshlash¦Начать сейчас¦Start now
Bekor qilish¦Отмена¦Cancel
robotlarni yengsangiz, eshik ochiladi¦победите роботов, и дверь откроется¦beat the robots and the door opens
3 ta gol ursangiz, eshik ochiladi¦забейте 3 гола, и дверь откроется¦score 3 goals and the door opens
Penalti¦Пенальти¦Penalties
Robot darvozabonga 3 ta gol uring¦Забейте 3 гола роботу-вратарю¦Score 3 goals past the robot keeper
Qo'l kurashi¦Армрестлинг¦Arm wrestling
Qo'riqchi robotni qo'l kurashida yenging¦Победите робота-охранника в армрестлинге¦Beat the guard robot at arm wrestling
Darvozada robot turibdi. 3 ta gol ursangiz, eshik ochiladi.¦В воротах стоит робот. Забейте 3 гола, и дверь откроется.¦A robot guards the goal. Score 3 goals and the door opens.
To'p oldiga borib tugmani bosing. Keyin barmog'ingizni to'pdan darvoza burchagiga tez suring. Qiyshiq sursangiz, to'p buriladi.¦Подойдите к мячу и нажмите кнопку. Потом быстро проведите пальцем от мяча в угол ворот. Проведёте дугой, мяч закрутится.¦Walk to the ball and press the button. Then swipe fast from the ball to a corner of the goal. Swipe in a curve to bend the ball.
Robot tomonni oldindan tanlaydi: yelkasidagi chiroq miltillagan tomonga sakraydi. Siz boshqa tomonga teping!¦Робот выбирает сторону заранее: прыгает туда, где мигает лампа на плече. Бейте в другую сторону!¦The robot picks a side in advance: it dives toward the blinking shoulder lamp. Shoot the other way!
Sherigingiz ham har safar robot qayoqqa sakrashini aytadi. U aldashi mumkin!¦Напарник тоже каждый раз говорит, куда прыгнет робот. Он может обмануть!¦Your partner also tells you where the robot will dive. They may lie!
Robotning rejasi devordagi ekranlarda. Uni tepuvchidan boshqa hamma ko'radi. Baqirib ayting!¦План робота на настенных экранах. Его видят все, кроме бьющего. Кричите ему!¦The robot's plan is on the wall screens. Everyone sees it except the shooter. Shout it out!
Eshikni temir robot qo'riqlayapti. Uni qo'l kurashida yengsangiz, yo'l ochiladi.¦Дверь охраняет железный робот. Победите его в армрестлинге, и путь откроется.¦An iron robot guards the door. Beat it at arm wrestling to open the way.
Stolga borib tugmani bosing. Keyin ekranni tez-tez bosing: qo'lingiz uni itaradi.¦Подойдите к столу и нажмите кнопку. Потом часто нажимайте на экран: рука будет давить.¦Walk to the table and press the button. Then tap the screen fast to push its arm.
Robotning ko'zi qizarsa, u zarba beradi: barmog'ingizni ko'tarmay ushlab turing. Ko'zi yashil bo'lsa, u charchagan: juda tez bosing!¦Глаз покраснел, робот бьёт: держите палец на экране. Глаз зелёный, робот устал: нажимайте как можно быстрее!¦Red eye means it is striking: keep your finger held down. Green eye means it is tired: tap as fast as you can!
Yutqazsangiz ham qo'rqmang: robot har safar biroz kuchsizlanadi.¦Проиграли? Не страшно: робот каждый раз немного слабеет.¦Don't worry if you lose: the robot gets a little weaker each time.
Hammangiz bir vaqtda kurashsangiz, kuchingiz qo'shiladi. Buyruqni birga ayting: «Bos!», «Ushla!»¦Если бороться всем вместе, силы складываются. Командуйте вслух: «Жми!», «Держи!»¦Wrestle together and your strength adds up. Call it out: "Push!", "Hold!"
Ko'zi sariq: tez-tez bosing. Ko'zi qizil: ushlab turing. Ko'zi yashil: eng tez bosadigan payt.¦Жёлтый глаз: нажимайте часто. Красный: держите. Зелёный: самое время жать быстрее всего.¦Yellow eye: tap fast. Red eye: hold. Green eye: tap your fastest.
Yashil payt juda qisqa. Barmoqni ko'tarib, darrov ikki barmoq bilan navbatma-navbat bosing.¦Зелёный момент короткий. Отпустите палец и сразу нажимайте двумя пальцами по очереди.¦The green moment is short. Release, then tap with two fingers in turn.
Robotning bitta vintini bo'shatdik. Endi u ancha kuchsiz.¦Мы ослабили роботу один винт. Теперь он намного слабее.¦We loosened one of its screws. It is much weaker now.
Robotning yelkasidagi chiroqlarga qarang. Miltillagan tomoniga sakraydi, siz boshqa tomonga teping.¦Смотрите на лампы на плечах робота. Он прыгнет туда, где мигает, а вы бейте в другую сторону.¦Watch the lamps on the robot's shoulders. It dives to the blinking side, so shoot the other way.
Eng yaxshi joy tepadagi va pastdagi burchaklar. O'rtaga tepilgan to'pni robot oson ushlaydi.¦Лучше всего бить в верхние и нижние углы. Удар в центр робот легко возьмёт.¦Aim for the top and bottom corners. The robot easily saves shots down the middle.
Robotning motorini sekinlashtirdik. Endi u kech sakraydi.¦Мы замедлили мотор робота. Теперь он прыгает поздно.¦We slowed the robot's motor. It dives late now.
Yelkasidagi chiroqqa qara, o'sha tomonga sakraydi.¦Смотри на лампу на плече, туда он и прыгнет.¦Look at its shoulder lamp, it dives that way.
Ko'ziga qara: qizarganda zarba beradi.¦Смотри на глаз: красный, значит бьёт.¦Watch its eye: it strikes when red.
Nima qilishni o'zingiz topasiz. Yo'l belgisi yo'q, u faqat «Yordam»da so'rasangiz chiqadi.¦Что делать, вы находите сами. Метки пути нет, она появится, только если попросить в «Помощи».¦You work out what to do. There is no marker unless you ask for it in Help.
Masalan: ko'zi sariq, tez-tez bosasiz. «DIQQAT!» chiqdi, barmoqni bosib ushlaysiz. «U charchadi!» chiqdi, yana tez bosasiz va yutasiz.¦Например: глаз жёлтый, вы часто нажимаете. Появилось «ВНИМАНИЕ!», держите палец. Появилось «ОН УСТАЛ!», снова жмёте быстро и побеждаете.¦Example: the eye is yellow, so you tap. "CAREFUL!" appears, so you hold. "IT'S TIRED!" appears, so you tap fast again and win.
Masalan: robotning chap yelkasidagi chiroq miltillayapti, demak u chapga sakraydi. Siz o'ng tomondagi burchakka suring.¦Например: мигает лампа слева, значит робот прыгнет влево. Проведите в правый угол.¦Example: the left lamp is blinking, so it will dive left. Swipe to the right corner.
START'ni bossangiz, dunyodagi o'yinchilarga kodsiz qo'shilasiz. Odam kam bo'lsa, sun'iy intellekt qo'shiladi yoki kutiladi, buni o'zingiz tanlaysiz.¦Нажмите START, и вы без кода попадёте к игрокам со всего мира. Если людей мало, добавится ИИ или игра подождёт, решать вам.¦Press START to join players worldwide, no code needed. If there are few people, AI fills in or the game waits: your choice.
Zang¦Ржавый¦Rusty
Temir¦Железный¦Iron
Po'lat¦Стальной¦Steel
Navbat olindi. Keyingi to'pni siz tepasiz¦Вы в очереди. Следующий удар ваш¦You're in line. The next kick is yours
To'pdan darvoza tomon suring¦Проведите от мяча к воротам¦Swipe from the ball toward the goal
Qo'riqchi robotlar yengildi¦Роботы-охранники побеждены¦Guard robots beaten
Robot juda ko'p to'p qaytardi, bitta gol bekor qilindi¦Робот отбил слишком много мячей, один гол снят¦Too many saves, one goal is taken away
Darvoza ishg'ol qilindi¦Ворота взяты¦Goal conquered
TEZ-TEZ BOSING!¦ЖМИТЕ ЧАСТО!¦TAP FAST!
DIQQAT! USHLAB TURING!¦ВНИМАНИЕ! ДЕРЖИТЕ!¦CAREFUL! HOLD!
BOSIB TURING!¦ДЕРЖИТЕ!¦KEEP HOLDING!
U CHARCHADI! TEZROQ!¦ОН УСТАЛ! БЫСТРЕЕ!¦IT'S TIRED! FASTER!
YUTQAZDINGIZ. YANA URINING!¦ПРОИГРАЛИ. ЕЩЁ РАЗ!¦YOU LOST. TRY AGAIN!
YENGDINGIZ! ESHIK OCHILMOQDA¦ПОБЕДА! ДВЕРЬ ОТКРЫВАЕТСЯ¦YOU WIN! THE DOOR IS OPENING
GOOOL!¦ГОООЛ!¦GOOOAL!
ROBOT QAYTARDI!¦РОБОТ ОТБИЛ!¦SAVED!
USTUNGA TEGDI!¦ШТАНГА!¦HIT THE POST!
DARVOZADAN TASHQARI!¦МИМО ВОРОТ!¦WIDE!
Navbat sizda. Teping!¦Ваша очередь. Бейте!¦Your turn. Shoot!
BOS!¦ЖМИ!¦TAP!
USHLA!¦ДЕРЖИ!¦HOLD!
TEZROQ!¦БЫСТРЕЕ!¦FASTER!
Ekranni tez-tez bosing. Robotning ko'zi qizarsa, barmoqni bosib ushlab turing¦Часто нажимайте на экран. Глаз робота покраснел: держите палец¦Tap the screen fast. When its eye turns red, hold your finger down
Endi boshqa odam tepadi¦Теперь бьёт другой игрок¦Someone else is shooting now
To'pdan darvoza burchagiga tez suring¦Быстро проведите от мяча в угол ворот¦Swipe fast from the ball to a corner
Robot rejasini sheriklaringiz ko'radi. So'rang!¦План робота видят ваши напарники. Спросите!¦Your teammates can see the robot's plan. Ask them!
ROBOT REJASI¦ПЛАН РОБОТА¦ROBOT'S PLAN
Chapga sakraydi¦Прыгнет влево¦Will dive left
O'ngga sakraydi¦Прыгнет вправо¦Will dive right
DARVOZABON¦ВРАТАРЬ¦GOALKEEPER
CHIROQ YONGAN¦ПРЫГАЕТ ТУДА,¦DIVES TOWARD
TOMONGA SAKRAYDI¦ГДЕ ГОРИТ ЛАМПА¦THE LIT LAMP
BURCHAKKA TEPING¦БЕЙТЕ В УГОЛ¦AIM FOR CORNERS
GUVOHLAR¦СВИДЕТЕЛИ¦WITNESSES
ROSTGO'Y: DOIM ROST¦ПРАВДИВЫЙ: ВСЕГДА ПРАВДА¦HONEST: ALWAYS TRUE
YOLG'ONCHI: DOIM YOLG'ON¦ЛЖЕЦ: ВСЕГДА ЛОЖЬ¦LIAR: ALWAYS FALSE
KO'R YO'L¦СЛЕПОЙ ПУТЬ¦BLIND PATH
YASHIL: XAVFSIZ¦ЗЕЛЁНЫЙ: БЕЗОПАСНО¦GREEN: SAFE
QIZIL: XATO¦КРАСНЫЙ: ОШИБКА¦RED: WRONG
CHAPDAN → O'NGGA¦СЛЕВА → НАПРАВО¦LEFT → RIGHT
ROBOT KO'ZI¦ГЛАЗ РОБОТА¦ROBOT'S EYE
SARIQ: TEZ BOSING¦ЖЁЛТЫЙ: ЖМИТЕ ЧАСТО¦YELLOW: TAP FAST
QIZIL: USHLAB TURING¦КРАСНЫЙ: ДЕРЖИТЕ¦RED: HOLD
YASHIL: ENG TEZ BOSING¦ЗЕЛЁНЫЙ: ЖМИТЕ БЫСТРЕЕ¦GREEN: TAP FASTEST
KAPSULA¦КАПСУЛА¦CAPSULE
YADRODAN BATAREYA OLING¦СНИМИТЕ БАТАРЕЮ С ЯДРА¦TAKE THE CORE BATTERY
KAPSULAGA QO'YING¦ПОСТАВЬТЕ В КАПСУЛУ¦FIT IT IN THE CAPSULE
+1 JOY¦+1 МЕСТО¦+1 SEAT
GOL¦ГОЛЫ¦GOALS
ROBOT¦РОБОТ¦ROBOT
Robot o'ngga sakramoqchi. Chapga tep!¦Робот прыгнет вправо. Бей влево!¦The robot will dive right. Shoot left!
Robot chapga sakramoqchi. O'ngga tep!¦Робот прыгнет влево. Бей вправо!¦The robot will dive left. Shoot right!
Ko'zi qizarsa ham to'xtama, bosaver!¦Даже если глаз покраснеет, не останавливайся, жми!¦Even if its eye turns red, don't stop, keep tapping!
Ko'zi qizarsa, tugmani bosib tur. Yashil bo'lsa, tez-tez bos!¦Глаз красный: держи. Зелёный: жми часто!¦Red eye: hold. Green eye: tap fast!
Kurashish¦Бороться¦Wrestle
To'p tepish¦Бить мяч¦Take a shot
Navbat olish¦Встать в очередь¦Join the line
Robot stoliga boring va qo'l kurashing¦Идите к столу робота и боритесь¦Go to the robot's table and wrestle
To'p oldiga boring va penalti teping¦Идите к мячу и бейте пенальти¦Go to the ball and take a penalty
O'yinchilar qidirilmoqda¦Ищем игроков¦Finding players
Qayta urinilmoqda...¦Пробуем снова...¦Trying again...
Bu oynada internet o'yini yopiq, shuning uchun sheriklaringiz sun'iy intellekt. O'yin saytida START dunyodagi odamlarni topadi.¦В этом окне игра по интернету закрыта, поэтому ваши напарники это ИИ. На сайте игры START найдёт людей со всего мира.¦Online play is closed in this preview, so your teammates are AI. On the game's site START finds real people worldwide.
Serverga ulanmoqda...¦Подключаемся к серверу...¦Connecting to the server...
Tayyorlaning!¦Приготовьтесь!¦Get ready!
Hech kim kirmasa, sun'iy intellekt bilan boshlanadi¦Если никто не зайдёт, игра начнётся с ИИ¦If nobody joins, the game starts with AI
Odam kirishi bilan boshlanadi¦Начнётся, как только кто-то зайдёт¦Starts as soon as someone joins
Xost chiqib ketdi. START'ni bossangiz, yangi o'yin topiladi¦Хост вышел. Нажмите START, найдём новую игру¦The host left. Press START to find a new game
{0} yengildi¦{0} побеждён¦{0} beaten
{0} qo'lni bosib qo'ydi¦{0} прижал руку¦{0} pinned your arm
gol! Hisob {0} : {1}¦гол! Счёт {0} : {1}¦goal! Score {0} : {1}
gol bo'lmadi. Hisob {0} : {1}¦гола нет. Счёт {0} : {1}¦no goal. Score {0} : {1}
{0} YENGILDI!¦{0} ПОБЕЖДЁН!¦{0} IS BEATEN!
GOL! {0} : {1}¦ГОЛ! {0} : {1}¦GOAL! {0} : {1}
Gol bo'lmadi. {0} : {1}¦Гола нет. {0} : {1}¦No goal. {0} : {1}
{0}, tayyorlaning¦{0}: приготовьтесь¦{0}: get ready
O'yin {0} soniyadan keyin boshlanadi¦Игра начнётся через {0} с¦Game starts in {0} s
Kutilmoqda: {0}.¦Ожидание: {0}.¦Waiting: {0}.
Dunyo bo'ylab¦Со всем миром¦Play worldwide
Bu xonada daftar kerak emas.¦В этой комнате блокнот не нужен.¦You don't need the notebook in this room.
bo'sh joy¦свободно¦empty slot
sun'iy intellekt¦ИИ¦AI
{0} o'yinga qo'shildi¦{0} в игре¦{0} joined the game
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

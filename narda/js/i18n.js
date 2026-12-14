/* Matnlar: o'zbekcha (uz) va inglizcha (en) */
(function (root) {
  'use strict';
  const T = {
    uz: {
      appName: 'Narda', newGame: 'Yangi o\'yin', resume: 'Davom ettirish', learn: 'O\'rganish',
      rating: 'Reyting', settings: 'Sozlamalar', admin: 'Admin', back: 'Orqaga', start: 'Boshlash',
      variant: 'Narda turi', vShort: 'Qisqa narda', vLong: 'Uzun narda',
      vShortD: 'Urish bor, toshlar qarama-qarshi yuradi', vLongD: 'Urish yo\'q, hammasi bitta "bosh"dan',
      opponent: 'Raqib', cpu: 'Kompyuter', twoP: '2 kishi (bitta telefonda)',
      easy: 'Oson', medium: 'O\'rtacha', hard: 'Qiyin',
      mode: 'Rejim', rated: 'Reytingli', unrated: 'Reytingsiz',
      ratedD: 'Ball yig\'iladi. Maslahat va murabbiy yo\'q.', unratedD: 'Ball yo\'q. Admin uchun maslahat va murabbiy bor.',
      roll: 'Zarni tashlash', done: 'Tayyor', undo: 'Bekor qilish', hint: 'Maslahat', arrows: 'Strelka',
      you: 'Siz', white: 'Oq', black: 'Qora', cpuTurn: 'Kompyuter o\'ylayapti…',
      yourTurn: 'Sizning navbatingiz — zarni tashlang', pickChecker: 'Toshni tanlang ({n} ta yurish qoldi)',
      pickTarget: 'Qayerga? Yashil joyni bosing', noMoves: 'Yurish yo\'q — navbat o\'tadi',
      finished: 'Yurish tugadi — «Tayyor»ni bosing', turnOf: '{p} navbati',
      opening: 'Kim boshlashini aniqlash: siz {a}, raqib {b}', youStart: 'Siz boshlaysiz!', cpuStarts: 'Raqib boshlaydi',
      win: 'Siz yutdingiz! 🎉', lose: 'Siz yutqazdingiz', wins: '{p} yutdi!',
      mars: 'Mars (2 ochko)', koks: 'Koks (3 ochko)', single: 'Oddiy g\'alaba (1 ochko)',
      ratingChange: 'Reyting: {d}', again: 'Yana o\'ynash', menu: 'Menyu',
      pips: 'Masofa', winChance: 'Yutish ehtimoli',
      ranks: ['Yangi boshlovchi', 'Havaskor', 'Tajribali', 'Usta', 'Grossmeyster'],
      points: 'ball', games: 'O\'yinlar', winsL: 'G\'alaba', lossL: 'Mag\'lubiyat', resetRating: 'Reytingni nolga tushirish',
      confirmReset: 'Reyting va statistika o\'chirilsinmi?', name: 'Ismingiz', lang: 'Til',
      autoRoll: 'Zarni avtomatik tashlash', sound: 'Tebranish (vibratsiya)',
      adminTitle: 'Admin kirish', setPin: 'Yangi PIN o\'ylab toping (kamida 4 raqam)', enterPin: 'PIN kodni kiriting',
      wrongPin: 'PIN noto\'g\'ri', enter: 'Kirish', logout: 'Chiqish', adminOn: 'Admin rejimi yoqilgan',
      coach: 'Murabbiy (har yurishdan keyin baho)', hints: 'Maslahat tugmasi', showProb: 'Yutish ehtimolini ko\'rsatish',
      changePin: 'PIN ni o\'zgartirish', adminOnly: 'Bu bo\'lim faqat admin uchun. Sozlamalar → Admin orqali kiring.',
      coachBest: 'Zo\'r! Bu eng yaxshi yurish. ✅', coachGood: 'Yaxshi yurish 👍 (eng yaxshisiga juda yaqin)',
      coachOk: 'Yomon emas, lekin yaxshiroq yurish bor edi.', coachBad: 'Xato yurish ❌',
      coachBetter: 'Yaxshiroq: {m}', coachWhy: 'Nega: {r}',
      hintTitle: 'Eng yaxshi yurishlar', hintFor: 'Doskada yashil strelka — 1-o\'rin',
      noHintRated: 'Reytingli o\'yinda maslahat yo\'q', noHintNow: 'Avval zarni tashlang',
      r_hit: 'raqib toshini uradi (u boshidan boshlaydi)', r_safer: 'yolg\'iz toshlaringiz kamroq xavf ostida qoladi',
      r_home: 'uyingizda yangi "uy" (2+ tosh) yasaydi', r_prime: 'ketma-ket "devor" quradi — raqib o\'tolmaydi',
      r_points: 'ko\'proq nuqtani egallaydi', r_anchor: 'raqib uyida mustahkam joy (yakor) yasaydi',
      r_block: 'uzunroq blok (to\'siq) quradi', r_blocking: 'raqib yo\'lini ko\'proq to\'sadi',
      r_spread: 'toshlarni yoyib, ko\'proq joy egallaydi', r_nostack: 'toshlarni bitta joyga uyib qo\'ymaydi',
      r_off: 'ko\'proq tosh chiqaradi', r_race: 'poygada oldinga o\'tadi', r_position: 'umumiy holat yaxshiroq',
      d_hit: 'urdingiz!', d_home: 'uy yasadingiz', d_prime: 'devor qurdingiz', d_safe: 'hamma toshlar xavfsiz',
      d_block: 'blok qurdingiz', d_off: 'tosh chiqardingiz',
      resumeQ: 'Tugallanmagan o\'yin bor', lessons: 'Darslar', practice: 'Murabbiy bilan mashq',
      next: 'Keyingi', prev: 'Oldingi', install: 'Telefonga o\'rnatish',
      installHint: 'iPhone: Safari → Ulashish → «Bosh ekranga qo\'shish». Android: menyu → «Ilovani o\'rnatish».',
      rules: 'Qoidalar', surrender: 'Taslim bo\'lish', confirmSurrender: 'Taslim bo\'lasizmi? (reytingli bo\'lsa — mag\'lubiyat)',
      lessonOf: 'Dars {a}/{b}', bar: 'BAR', off: 'CHIQDI'
    },
    en: {
      appName: 'Narda', newGame: 'New game', resume: 'Resume', learn: 'Learn',
      rating: 'Rating', settings: 'Settings', admin: 'Admin', back: 'Back', start: 'Start',
      variant: 'Game type', vShort: 'Short narda', vLong: 'Long narda',
      vShortD: 'Hitting allowed, checkers move in opposite directions', vLongD: 'No hitting, all start from the "head"',
      opponent: 'Opponent', cpu: 'Computer', twoP: '2 players (one phone)',
      easy: 'Easy', medium: 'Medium', hard: 'Hard',
      mode: 'Mode', rated: 'Rated', unrated: 'Unrated',
      ratedD: 'Earn points. No hints, no coach.', unratedD: 'No points. Hints and coach for admin.',
      roll: 'Roll dice', done: 'Done', undo: 'Undo', hint: 'Hint', arrows: 'Arrows',
      you: 'You', white: 'White', black: 'Black', cpuTurn: 'Computer is thinking…',
      yourTurn: 'Your turn — roll the dice', pickChecker: 'Pick a checker ({n} moves left)',
      pickTarget: 'Where to? Tap a green spot', noMoves: 'No legal moves — turn passes',
      finished: 'Moves done — tap «Done»', turnOf: '{p} to move',
      opening: 'Opening roll: you {a}, opponent {b}', youStart: 'You start!', cpuStarts: 'Opponent starts',
      win: 'You won! 🎉', lose: 'You lost', wins: '{p} wins!',
      mars: 'Gammon (2 points)', koks: 'Backgammon (3 points)', single: 'Single win (1 point)',
      ratingChange: 'Rating: {d}', again: 'Play again', menu: 'Menu',
      pips: 'Pips', winChance: 'Win chance',
      ranks: ['Beginner', 'Amateur', 'Experienced', 'Master', 'Grandmaster'],
      points: 'pts', games: 'Games', winsL: 'Wins', lossL: 'Losses', resetRating: 'Reset rating to zero',
      confirmReset: 'Delete rating and statistics?', name: 'Your name', lang: 'Language',
      autoRoll: 'Auto-roll dice', sound: 'Vibration',
      adminTitle: 'Admin login', setPin: 'Choose a new PIN (at least 4 digits)', enterPin: 'Enter PIN',
      wrongPin: 'Wrong PIN', enter: 'Enter', logout: 'Log out', adminOn: 'Admin mode is on',
      coach: 'Coach (grades every move)', hints: 'Hint button', showProb: 'Show win chance',
      changePin: 'Change PIN', adminOnly: 'This section is for admin only. Go to Settings → Admin.',
      coachBest: 'Great! That is the best move. ✅', coachGood: 'Good move 👍 (very close to the best)',
      coachOk: 'Not bad, but there was a better move.', coachBad: 'Mistake ❌',
      coachBetter: 'Better: {m}', coachWhy: 'Why: {r}',
      hintTitle: 'Best moves', hintFor: 'Green arrows on the board — #1',
      noHintRated: 'No hints in rated games', noHintNow: 'Roll the dice first',
      r_hit: 'hits an opponent checker (it starts over)', r_safer: 'leaves your single checkers less exposed',
      r_home: 'makes a new point (2+ checkers) in your home', r_prime: 'builds a wall of points the opponent cannot pass',
      r_points: 'occupies more points', r_anchor: 'makes an anchor in the opponent\'s home',
      r_block: 'builds a longer block', r_blocking: 'blocks more of the opponent\'s path',
      r_spread: 'spreads checkers to hold more points', r_nostack: 'avoids stacking checkers on one point',
      r_off: 'bears off more checkers', r_race: 'gets ahead in the race', r_position: 'better overall position',
      d_hit: 'you hit!', d_home: 'you made a point', d_prime: 'you built a wall', d_safe: 'all checkers safe',
      d_block: 'you built a block', d_off: 'you bore off',
      resumeQ: 'There is an unfinished game', lessons: 'Lessons', practice: 'Practice with coach',
      next: 'Next', prev: 'Previous', install: 'Install on phone',
      installHint: 'iPhone: Safari → Share → «Add to Home Screen». Android: menu → «Install app».',
      rules: 'Rules', surrender: 'Resign', confirmSurrender: 'Resign? (counts as a loss if rated)',
      lessonOf: 'Lesson {a}/{b}', bar: 'BAR', off: 'OFF'
    }
  };

  /* Darslar. board: doskada ko'rsatiladigan holat (oq = siz). arrows: [pl, from, to] nisbiy nuqtalar. */
  const LESSONS = [
    {
      v: 'short', arrowsMode: 'path',
      uz: ['Doska va maqsad',
        'Doskada 24 ta uchburchak (nuqta) bor. Har kimda 15 ta tosh. <b>Siz — oq toshlar</b>, pastda.<br><br>' +
        '<b>Maqsad:</b> 15 ta toshingizni ham o\'z <b>uyingizga</b> (pastki o\'ng chorak, 1–6 nuqtalar) olib kelib, keyin doskadan <b>chiqarish</b>. Kim birinchi hammasini chiqarsa — yutadi.<br><br>' +
        'Doskadagi <b>strelka</b> sizning yo\'lingizni ko\'rsatadi: yuqori o\'ngdan (24) chapga, pastga tushib, o\'ngga — uyga (1). Raqib (qora) teskari yo\'nalishda yuradi.'],
      en: ['Board and goal',
        'The board has 24 triangles (points). Each side has 15 checkers. <b>You are White</b>, at the bottom.<br><br>' +
        '<b>Goal:</b> bring all 15 checkers into your <b>home</b> (bottom-right quarter, points 1–6), then <b>bear them off</b>. First to bear off all checkers wins.<br><br>' +
        'The <b>arrows</b> show your path: from top-right (24) to the left, down, then right into home (1). Black moves the opposite way.']
    },
    {
      v: 'short', arrows: [[0, 13, 8], [0, 8, 5]],
      uz: ['Zar va yurish',
        'Ikkita zar tashlanadi. Har bir zar — bitta yurish: toshni shuncha nuqta oldinga surasiz.<br><br>' +
        'Masalan <b>5 va 3</b> tushdi: bitta toshni 13 dan 8 ga (5), keyin 8 dan 5 ga (3) — yoki ikki xil toshni yurish mumkin.<br><br>' +
        '<b>Dubl</b> (masalan 4–4) tushsa — 4 marta yurasiz!<br>' +
        'Raqibning <b>2 va undan ko\'p</b> toshi turgan joyga tushib bo\'lmaydi. Ilova faqat mumkin bo\'lgan joylarni yashil qilib ko\'rsatadi.'],
      en: ['Dice and moves',
        'You roll two dice. Each die is one move: move a checker that many points forward.<br><br>' +
        'E.g. <b>5 and 3</b>: move one checker 13→8 (5) then 8→5 (3) — or move two different checkers.<br><br>' +
        '<b>Doubles</b> (e.g. 4–4) means you move 4 times!<br>' +
        'You cannot land on a point with <b>2 or more</b> opponent checkers. The app shows legal spots in green.']
    },
    {
      v: 'short', setup: 'blot', arrows: [[0, 13, 9]],
      uz: ['Urish (faqat qisqa nardada)',
        'Bitta yolg\'iz tosh — <b>"ochiq tosh"</b>. Agar raqibning ochiq toshiga tushsangiz, uni <b>urasiz</b>: u <b>BAR</b>ga (o\'rtaga) chiqadi va yo\'lni boshidan boshlashi kerak.<br><br>' +
        'Barda toshi bor o\'yinchi avval uni qaytarib kiritishi shart, boshqa yurish yo\'q.<br><br>' +
        '<b>Qoida:</b> o\'z toshlaringizni iloji boricha <b>juft</b> (2+) qoldiring — shunda ularni urib bo\'lmaydi.'],
      en: ['Hitting (short narda only)',
        'A single checker is a <b>"blot"</b>. Land on an opponent blot and you <b>hit</b> it: it goes to the <b>BAR</b> and must start over.<br><br>' +
        'A player with a checker on the bar must bring it back in before any other move.<br><br>' +
        '<b>Rule of thumb:</b> keep your checkers in <b>pairs</b> (2+) — they cannot be hit.']
    },
    {
      v: 'short', setup: 'bearoff', arrows: [[0, 6, 0], [0, 4, 0]],
      uz: ['Uyga yig\'ish va chiqarish',
        'Hamma 15 tosh uyda (1–6) bo\'lgandagina chiqarishni boshlaysiz.<br><br>' +
        'Zar 6 — 6-nuqtadagi toshni chiqaradi, zar 4 — 4-nuqtadagini va h.k. Agar zar kattaroq bo\'lsa va undan uzoqda tosh bo\'lmasa — eng uzoqdagi toshni chiqarasiz.<br><br>' +
        '<b>Mars</b>: raqib bitta ham tosh chiqarmasdan yutqazsa — 2 ochko. <b>Koks</b>: raqib toshi hali sizning uyingizda yoki barda bo\'lsa — 3 ochko.'],
      en: ['Bearing off',
        'You may bear off only when all 15 checkers are home (1–6).<br><br>' +
        'A 6 bears off from point 6, a 4 from point 4, etc. If the die is higher than your farthest checker, you bear off the farthest one.<br><br>' +
        '<b>Gammon</b>: opponent has borne off nothing — 2 points. <b>Backgammon</b>: they still have a checker in your home or on the bar — 3 points.']
    },
    {
      v: 'short', setup: 'prime',
      uz: ['Qanday yutish kerak (strategiya)',
        '<b>1. Uy yasang.</b> Uyingizdagi har bir juft nuqta raqib toshining qaytib kirishini qiyinlashtiradi. Eng qimmat nuqtalar: <b>5, 4 va 7 (bar nuqtasi)</b>.<br><br>' +
        '<b>2. Devor (prime) quring.</b> Ketma-ket 4–6 ta juft nuqta — raqib orqa toshlari o\'tolmaydi.<br><br>' +
        '<b>3. Ochiq tosh qoldirmang</b>, ayniqsa raqib toshlariga 1–6 masofada.<br><br>' +
        '<b>4. Urish yaxshi</b> — raqib vaqt yo\'qotadi. Ayniqsa uyingiz kuchli bo\'lsa.<br><br>' +
        '<b>5. Poyga:</b> toshlar bir-biridan o\'tib ketsa — faqat tezlik muhim. Pastdagi «Masofa» (pip) kam bo\'lgan oldinda.<br><br>' +
        'Yaxshi ochilish yurishlari: <b>3-1</b>: 8/5 6/5 · <b>4-2</b>: 8/4 6/4 · <b>6-1</b>: 13/7 8/7 · <b>5-3</b>: 8/3 6/3'],
      en: ['How to win (strategy)',
        '<b>1. Make points at home.</b> Each pair in your home makes it harder for hit checkers to come back. Best points: <b>5, 4 and 7 (bar point)</b>.<br><br>' +
        '<b>2. Build a prime.</b> 4–6 points in a row — the opponent\'s back checkers cannot pass.<br><br>' +
        '<b>3. Avoid blots</b>, especially within 1–6 of opponent checkers.<br><br>' +
        '<b>4. Hitting is good</b> — the opponent loses time. Especially when your home is strong.<br><br>' +
        '<b>5. Race:</b> once the checkers have passed each other only speed matters. Lower «Pips» = ahead.<br><br>' +
        'Good opening moves: <b>3-1</b>: 8/5 6/5 · <b>4-2</b>: 8/4 6/4 · <b>6-1</b>: 13/7 8/7 · <b>5-3</b>: 8/3 6/3']
    },
    {
      v: 'long', arrowsMode: 'path',
      uz: ['Uzun narda: farqlari',
        'Hamma 15 tosh bitta joyda — <b>"bosh"</b>da turadi (siz: yuqori o\'ng). Ikkala o\'yinchi <b>bir xil yo\'nalishda</b> (soat strelkasiga teskari) yuradi.<br><br>' +
        '• <b>Urish yo\'q.</b> Raqibning hatto <b>bitta</b> toshi turgan joyga ham tushib bo\'lmaydi.<br>' +
        '• Har yurishda <b>boshdan faqat 1 ta</b> tosh olinadi (birinchi yurishda 6-6, 4-4, 3-3 tushsa — 2 ta).<br>' +
        '• <b>6 ta ketma-ket</b> joyni egallab blok qilish mumkin emas, agar raqibning birorta toshi undan oldinda bo\'lmasa.<br>' +
        '• Uyingiz — pastki o\'ng chorak (1–6). Chiqarish qisqa nardadagidek.'],
      en: ['Long narda: differences',
        'All 15 checkers start on one point — the <b>"head"</b> (yours: top-right). Both players move in the <b>same direction</b> (counter-clockwise).<br><br>' +
        '• <b>No hitting.</b> You cannot land on a point with even <b>one</b> opponent checker.<br>' +
        '• Only <b>1 checker</b> may leave the head per turn (2 on the first turn with 6-6, 4-4 or 3-3).<br>' +
        '• You may not build a block of <b>6 points in a row</b> unless an opponent checker is already past it.<br>' +
        '• Your home is the bottom-right quarter (1–6). Bearing off is like short narda.']
    },
    {
      v: 'long', setup: 'longmid',
      uz: ['Uzun narda: qanday yutish',
        '<b>1. Boshdan tez chiqing</b> — har yurishda bitta tosh boshdan tushsin, aks holda keyin tiqilib qolasiz.<br><br>' +
        '<b>2. Raqib yo\'lini to\'sing.</b> Raqib toshlari oldidagi joylarni egallang (ayniqsa sizning 13–18 nuqtalar — raqib uyidan oldingi joylar). 3–5 ta ketma-ket joy — kuchli blok.<br><br>' +
        '<b>3. Yoyib turing</b> — bitta joyga 5–6 ta tosh uymang, ko\'proq joy egallang.<br><br>' +
        '<b>4. Oxirida poyga</b> — toshlarni tez uyga olib kelib chiqaring. Masofa (pip) kamroq bo\'lgan oldinda.'],
      en: ['Long narda: how to win',
        '<b>1. Leave the head quickly</b> — move one checker off the head every turn or you get stuck later.<br><br>' +
        '<b>2. Block the opponent\'s path.</b> Occupy points in front of their checkers (especially your points 13–18). 3–5 points in a row is a strong block.<br><br>' +
        '<b>3. Spread out</b> — do not pile 5–6 checkers on one point; hold more points.<br><br>' +
        '<b>4. Race at the end</b> — bring checkers home fast and bear off. Lower pips = ahead.']
    },
    {
      v: 'short', practice: true,
      uz: ['Endi o\'ynab ko\'ring!',
        'Eng yaxshi o\'rganish — o\'ynash. <b>«Murabbiy bilan mashq»</b> tugmasini bosing: oson kompyuterga qarshi reytingsiz o\'yin boshlanadi.<br><br>' +
        '• <b>💡 Maslahat</b> — eng yaxshi 3 ta yurish va doskada yashil strelka.<br>' +
        '• Har yurishdan keyin <b>murabbiy</b> baho beradi: zo\'r / yaxshi / xato — va nega.<br>' +
        '• <b>Strelka</b> tugmasi — yurish yo\'nalishini ko\'rsatadi.<br><br>' +
        'Reytingli o\'yinda maslahat yo\'q — u yerda o\'zingiz o\'ynaysiz.'],
      en: ['Now play!',
        'The best way to learn is to play. Tap <b>«Practice with coach»</b>: an unrated game against the easy computer starts.<br><br>' +
        '• <b>💡 Hint</b> — top 3 moves and a green arrow on the board.<br>' +
        '• After each move the <b>coach</b> grades it: great / good / mistake — and why.<br>' +
        '• The <b>Arrows</b> button shows the direction of movement.<br><br>' +
        'Rated games have no hints — there you play on your own.']
    }
  ];

  root.NardaI18n = { T, LESSONS };
})(typeof self !== 'undefined' ? self : this);

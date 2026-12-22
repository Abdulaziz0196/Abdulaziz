export type Lang = 'uz' | 'ru' | 'en';
export const LANGS: [Lang, string][] = [['uz', "O'zbekcha"], ['en', 'English'], ['ru', 'Русский']];
let cur: Lang = (() => { try { const v = localStorage.getItem('lang'); return v === 'ru' || v === 'en' ? v : 'uz'; } catch { return 'uz'; } })();
export const getLang = () => cur;
export const setLang = (l: Lang) => { cur = l; try { localStorage.setItem('lang', l); } catch { /* ignore */ } };

/** Uzbek text is the key; value = [Russian, English]. Anything missing falls back to Uzbek. */
const D: Record<string, [string, string]> = {
  'Bozor': ['Рынок', 'Market'], 'Ijaralar': ['Аренды', 'Rentals'], 'Top': ['Рейтинг', 'Top'], 'SALOM,': ['ПРИВЕТ,', 'HELLO,'],
  'Admin bilan chat': ['Чат с админом', 'Chat with admin'],
  'Qidirish…': ['Поиск…', 'Search…'], 'Saralash': ['Сортировка', 'Sort'], 'Yangilari': ['Новые', 'Newest'], 'Arzonlari': ['Дешёвые', 'Cheapest'], 'Qimmatlari': ['Дорогие', 'Most expensive'],
  "Yana ko'rsatish": ['Показать ещё', 'Show more'], 'Tozalash': ['Очистить', 'Clear'], 'Model': ['Модель', 'Model'], 'Fon': ['Фон', 'Backdrop'], 'Belgi': ['Символ', 'Symbol'], "Atribut bo'yicha qidirish": ['Поиск по атрибуту', 'Search by attribute'], 'Ijaradagilar': ['В аренде', 'Rented'], 'Hech narsa topilmadi': ['Ничего не найдено', 'Nothing found'], 'Yuklanmoqda…': ['Загрузка…', 'Loading…'], 'Ijarada': ['В аренде', 'Rented'],
  'Raqam': ['Номер', 'Number'], 'Boshqa': ['Другое', 'Other'], 'Gift': ['Подарок', 'Gift'], 'Username': ['Юзернейм', 'Username'], "Bo'shaydi:": ['Освободится:', 'Free at:'], 'Yangi': ['Новое', 'New'],
  'Olganlarim': ['Я арендую', 'I rent'], 'Berganlarim': ['Я сдаю', 'I lend'], 'Narx': ['Цена', 'Price'], "Tez tugaydi": ['Скоро закончатся', 'Ending soon'],
  "Hali ijara yo'q": ['Аренд пока нет', 'No rentals yet'], 'Topshirdim': ['Передал', 'Handed over'], 'Qaytib oldim': ['Получил обратно', 'Got it back'], 'Bekor qilish': ['Отменить', 'Cancel'],
  "Ball qanday yig'iladi": ['Как получить баллы', 'How to earn points'], "Do'st chaqirish": ['Пригласить друга', 'Invite a friend'],
  "Hali hech kim yo'q. Birinchi bo'ling!": ['Пока никого. Станьте первым!', 'Nobody yet. Be the first!'],
  Qoidalar: ['Правила', 'Rules'],
  'Yangi yil konkursi': ['Новогодний конкурс', 'New Year contest'], 'Yangi yil': ['Новый год', 'New Year'], "Ijara qiling, ball yig'ing, sovrin oling": ['Арендуйте, копите баллы, получайте призы', 'Rent, earn points, win prizes'], 'Konkurs tugadi': ['Конкурс завершён', 'Contest ended'],
  "Narsangni ijaraga ber, pul ishla": ['Сдавай в аренду и зарабатывай', 'Rent out your items and earn'], 'Ijara pulining': ['Ваша доля аренды:', 'Your share of rent:'], 'sizniki': ['', ''], 'Hammasi': ['Все', 'All'], 'Bizniki': ['Наши', 'Ours'], 'Odamlarniki': ['От людей', 'From users'], 'Hamkorlar': ['Партнёры', 'Partners'],
  'Boshlandi:': ['Начало:', 'Started:'], 'Tugaydi:': ['Окончание:', 'Ends:'], "Mening e'lonlarim": ['Мои объявления', 'My listings'], "E'lon qo'shish": ['Добавить объявление', 'Add listing'],
  'Faol': ['Активные', 'Active'], 'Reyting': ['Рейтинг', 'Ranking'], 'Haftalik': ['Неделя', 'Weekly'], 'Oylik': ['Месяц', 'Monthly'],
  'Haftalik reyting': ['Недельный рейтинг', 'Weekly ranking'], "Ko'proq ijara qiling, hafta g'oliblari sovrin oladi!": ['Арендуйте больше — победители недели получат приз!', 'Rent more — weekly winners get a prize!'],
  'TUGASHIGA': ['ДО КОНЦА', 'ENDS IN'], "SOVRIN JAMG'ARMASI": ['ПРИЗОВОЙ ФОНД', 'PRIZE POOL'], "SIZNING O'RNINGIZ": ['ВАШЕ МЕСТО', 'YOUR RANK'], 'BALL': ['БАЛЛЫ', 'POINTS'],
  "Reyting hozircha bo'sh": ['Рейтинг пока пуст', 'Ranking is empty'], 'ta xarid': ['покупок', 'purchases'],
  "To'ldirish": ['Пополнить', 'Top up'], 'Pul yechish': ['Вывести деньги', 'Withdraw'], "Balansni to'ldirish": ['Пополнение баланса', 'Top up balance'],
  "So'rov yuborish": ['Отправить запрос', 'Send request'], 'Kuting…': ['Подождите…', 'Please wait…'], 'Summa': ['Сумма', 'Amount'], 'Karta raqami': ['Номер карты', 'Card number'],
  'Tarix': ['История', 'History'], 'Balans': ['Баланс', 'Balance'], 'BALANS': ['БАЛАНС', 'BALANCE'], 'Referal': ['Рефералы', 'Referrals'],
  "E'lonlar": ['Объявления', 'Listings'], 'Taklif qilinganlar': ['Приглашённые', 'Invited'], 'Faol ijaralar': ['Активные аренды', 'Active rentals'], 'Jami xaridlar': ['Всего покупок', 'Total spent'], "Haftalik o'rin": ['Место за неделю', 'Weekly rank'],
  'Sozlamalar': ['Настройки', 'Settings'], 'Til': ['Язык', 'Language'], 'Tilni tanlang': ['Выберите язык', 'Choose language'], 'Admin panel': ['Админ-панель', 'Admin panel'],
  "Do'stlarga yuborish": ['Отправить друзьям', 'Share with friends'], "Do'stlaringizni taklif qiling": ['Приглашайте друзей', 'Invite your friends'], 'Mening e\'lonlarim ': ['Мои объявления', 'My listings'],
  "Pul ijara tugaguncha platformada ushlab turiladi. Muammo bo'lsa — administratorga yozing.": ['Деньги удерживаются на платформе до конца аренды. Если проблема — напишите администратору.', 'Money is held by the platform until the rental ends. If there is a problem, write to the admin.'],
  'Yechish mumkin': ['Доступно для вывода', 'Available to withdraw'], 'minimal': ['минимум', 'minimum'],
  'Kutilmoqda': ['Ожидает', 'Pending'], "O'tkazildi": ['Переведено', 'Paid'], 'Rad etildi': ['Отклонено', 'Rejected'],
  'Bildirish': ['Уведомление', 'Notice'], 'Kanalga obuna bo\'ling': ['Подпишитесь на канал', 'Subscribe to the channel'], "Obuna bo'lish": ['Подписаться', 'Subscribe'], 'Obunani tekshirish': ['Проверить подписку', 'Check subscription'],
  'Bajarildi': ['Готово', 'Done'], 'Xatolik': ['Ошибка', 'Error'], 'Tushunarli': ['Понятно', 'Got it'],
  'Aniq summa': ['Точная сумма', 'Exact amount'], 'Karta': ['Карта', 'Card'], 'Egasi': ['Владелец', 'Owner'], 'Ijarachi': ['Арендатор', 'Renter'],
};
export const t = (s: string): string => { if (cur === 'uz') return s; const v = D[s]; return v ? v[cur === 'ru' ? 0 : 1] : s; };

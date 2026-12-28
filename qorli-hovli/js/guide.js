// Qo‘llanma: nima qilish kerak va transportni qanday olish
Object.assign(L10N, {
  help: ["Qanday o‘ynaladi?", "Как играть?", "How to play"], gok: ["Tushunarli, o‘ynayman", "Понятно, играть", "Got it, play"], ride: ["Minish", "Сесть", "Ride"],
  gfree: ["Hamma transportni ochish (sinov, bepul)", "Открыть весь транспорт (проба, бесплатно)", "Unlock all vehicles (free trial)"], gfreeOn: ["Sinov rejimi yoqilgan: hammasi ochiq", "Пробный режим: всё открыто", "Trial mode on: everything unlocked"],
  gcars: ["Mashina va tanklarni ko‘rish", "Машины и танки", "See cars and tanks"], gmap: ["Xaritani ochish", "Открыть карту", "Open the map"],
  gh1: ["Boshida: uy quring", "Сначала: постройте дом", "First: build your house"],
  gt1: ["Bolg‘a asbobini tanlang, ramka ko‘rinayotgan joyga yaqin borib, katta tugmani bosib turing. Qorni kurak bilan kuraysiz.", "Выберите молоток, подойдите к каркасу и держите большую кнопку. Снег убирайте лопатой.", "Pick the hammer, walk to the frame and hold the big button. Clear snow with the shovel."],
  gh2: ["Keyin: pul toping va rivojlaning", "Затем: заработок и развитие", "Then: earn and progress"],
  gt2: ["Vazifalarni bajaring va tom qorini kurang: pul keladi. Lampochka tugmasida ferma, mashina, tank, vertolyot va samolyotni ketma-ket o‘rganasiz.", "Выполняйте задания и чистите крышу. В разделе с лампочкой по очереди открываются ферма, машина, танк, вертолёт и самолёт.", "Do tasks and clear the roof for money. The bulb button unlocks farm, car, tank, helicopter and plane in turn."],
  gh3: ["Transportni boshqarish", "Управление транспортом", "Driving"],
  gt3: ["Telefonda: chapdagi doira — yurish, ekranni surish — qarash, katta tugma — otish, ↑ va ↓ — ko‘tarilish va tushish. Kompyuterda: WASD, sichqoncha, F, bo‘shliq va C. Tushish: chiqqan tugma yoki E. Samolyot: oldinga tezlashing va tepaga qarang.", "Телефон: круг слева — движение, свайп — обзор, большая кнопка — огонь, ↑ ↓ — высота. ПК: WASD, мышь, F, пробел и C. Выйти: кнопка на экране или E. Самолёт: разгонитесь и посмотрите вверх.", "Phone: left circle moves, swipe looks, big button fires, ↑ ↓ for height. PC: WASD, mouse, F, Space and C. Exit: the on-screen button or E. Plane: speed up, then look up."],
  gh4: ["Urush va do‘stlar", "Война и друзья", "War and friends"],
  gt4: ["Xaritada dumaloq belgilar — davlatlar. Tank yoki jangovar vertolyotda borib, poytaxtini yiqiting. Do‘stlar uchun globus yonidagi odamcha tugmalaridan foydalaning.", "Кружки на карте — государства. Приезжайте на танке или боевом вертолёте и разрушьте столицу. Друзья — в разделе игроков.", "Circles on the map are states. Arrive by tank or attack helicopter and destroy the capital. Friends are in the players panel."]
});
function rideNow(k) {
  if (RIDE) rideLeave(true); const v = addRide(k); ui.close(); save();
  ui.fade(() => { goto(v.x + ORG, v.z); v.y = v.d.sea ? SEAY : groundAt(v.x, v.z, 999); rideEnter(v); });
}
PANELS.help = b => {
  for (const i of [1, 2, 3, 4]) b.append(el('h3', { textContent: T('gh' + i) }), el('p', { className: 'help', textContent: T('gt' + i) }));
  const btn = (t, f, cls = '') => el('button', { type: 'button', className: 'opt ' + cls, textContent: T(t), on: { click: f } });
  b.append(el('div', { className: 'opts' }, btn('gcars', () => ui.panel('garage'), 'on'), btn('gmap', () => { ui.close(); mapOpen(); }), btn('gok', () => ui.close())));
};
EXTRA.push([() => ({ free: !!G.free }), s => { G.free = s.free === true; }]);

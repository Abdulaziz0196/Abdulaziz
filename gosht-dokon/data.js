/* Go'shtBor — ma'lumotlar qatlami.
   HOZIRCHA: hammasi brauzer xotirasida (localStorage) saqlanadi.
   Shu sababli admin panelda qilingan o'zgarishlar faqat o'sha qurilmada ko'rinadi.
   Keyin bu faylni ma'lumotlar bazasiga (masalan Supabase/Firebase) ulash kerak —
   qolgan kod DB.get()/DB.set() orqali ishlagani uchun faqat shu fayl o'zgaradi. */

const DEFAULTS = {
  shop: {
    name: "Go'shtBor",
    slogan: "Sifatli go'sht – sog'lom hayot!",
    phone: "+998901234567",
    telegram: "",            // do'kon Telegram username (@ belgisisiz) — buyurtmalar shu yerga keladi
    address: "Manzilni admin panel → Sozlamalar'da yozing",
    hours: "08:00 – 21:00",
    delivery: true,          // yetkazib berish yoqilgan (admin panelda o'chirib qo'yish mumkin)
    deliveryFee: 15000,      // yetkazib berish narxi (so'm)
    perKm: 0,                // har km uchun qo'shimcha (0 = yo'q)
    freeFrom: 300000,        // shu summadan oshsa — yetkazib berish bepul (0 = hech qachon)
    maxKm: 15,               // eng uzoq yetkazib berish masofasi, km (0 = cheklanmagan)
    lat: 41.311081,          // do'kon joylashuvi (admin → Sozlamalar → xaritada belgilanadi)
    lng: 69.240562,
    pin: "1234",             // admin panelga kirish PIN-kodi (albatta o'zgartiring)
    adminName: "Admin",
    heroImg: "img/hero.jpg"  // bosh sahifadagi katta rasm (admin panelda almashtiriladi)
  },
  cats: [
    { id: "mol", name: "Mol go'shti", img: "img/mol.jpg" },
    { id: "qoy", name: "Qo'y go'shti", img: "img/qoy.jpg" },
    { id: "tovuq", name: "Tovuq go'shti", img: "img/tovuq.jpg" },
    { id: "qiyma", name: "Qiyma go'sht", img: "img/qiyma.jpg" },
    { id: "suyak", name: "Suyaklar", img: "img/suyak.svg" }
  ],
  products: [
    { id: 1, cat: "mol", name: "Mol go'shti (son)", price: 89000, old: 110000, img: "img/hero.jpg", stock: 40, desc: "Yumshoq, yog'siz — qovurish va dimlama uchun", active: true, cuts: ["Butun", "Bo'laklab", "Qiyma qilib", "Shashlikbop"] },
    { id: 2, cat: "mol", name: "Mol go'shti (lahm)", price: 95000, old: 0, img: "img/t1.jpg", stock: 30, desc: "Sof lahm, suyaksiz", active: true, cuts: ["Butun", "Bo'laklab", "Qiyma qilib", "Shashlikbop"] },
    { id: 3, cat: "mol", name: "Mol qovurg'asi", price: 78000, old: 0, img: "img/t2.jpg", stock: 25, desc: "Sho'rva va shashlik uchun", active: true, cuts: ["Butun", "Bo'laklab"] },
    { id: 4, cat: "qoy", name: "Qo'y go'shti (sof)", price: 95000, old: 0, img: "img/t2.jpg", stock: 30, desc: "Palov va shashlik uchun", active: true, cuts: ["Butun", "Bo'laklab", "Palovbop", "Shashlikbop"] },
    { id: 5, cat: "qoy", name: "Qo'y qovurg'asi", price: 85000, old: 0, img: "img/t1.jpg", stock: 20, desc: "Dimlama va tandir uchun", active: true, cuts: ["Butun", "Bo'laklab"] },
    { id: 6, cat: "tovuq", name: "Tovuq go'shti", price: 45000, old: 0, img: "img/t3.jpg", stock: 50, desc: "Yangi, tozalangan", active: true, cuts: ["Butun", "Bo'laklab"] },
    { id: 7, cat: "tovuq", name: "Tovuq filesi", price: 55000, old: 0, img: "img/t3.jpg", stock: 35, desc: "Yog'siz, dietaga mos", active: true, cuts: [] },
    { id: 8, cat: "qiyma", name: "Mol qiymasi", price: 92000, old: 0, img: "img/qiyma.jpg", stock: 25, desc: "Yangi tortilgan — kotlet, manti uchun", active: true, cuts: [] },
    { id: 9, cat: "suyak", name: "Mol ilik suyagi", price: 30000, old: 0, img: "img/suyak.svg", stock: 20, desc: "Sho'rva va xolodets uchun — ilikli", active: true, cuts: ["Butun", "Maydalab"] },
    { id: 10, cat: "suyak", name: "Sho'rvabop go'shtli suyak", price: 48000, old: 0, img: "img/suyak.svg", stock: 25, desc: "Go'shtli, sho'rva va qaynatma uchun", active: true, cuts: ["Butun", "Maydalab"] },
    { id: 11, cat: "suyak", name: "Qo'y suyagi", price: 38000, old: 0, img: "img/suyak.svg", stock: 15, desc: "Shurpa va lag'mon sho'rvasi uchun", active: true, cuts: ["Butun", "Maydalab"] }
  ],
  promo: { pid: 1 },         // Aksiyada ko'rsatiladigan mahsulot
  orders: [],
  seq: 1000,
  ver: 2
};

const PAYMENTS = { naqd: "Naqd pul", karta: "Karta (Click / Payme)" };

const STATUSES = {
  yangi: "Yangi", jarayonda: "Jarayonda", tayyor: "Tayyor", berildi: "Berildi", bekor: "Bekor"
};

const DB = {
  KEY: "goshtbor_v1",
  get() {
    let d = null;
    try { d = JSON.parse(localStorage.getItem(this.KEY)); } catch (e) {}
    if (!d) d = JSON.parse(JSON.stringify(DEFAULTS));
    d.shop = Object.assign({}, DEFAULTS.shop, d.shop);
    if ((d.ver || 1) < 2) {   // eski saqlangan ma'lumotga yangi bo'lim va mahsulotlarni qo'shish
      DEFAULTS.cats.forEach(c => { if (!d.cats.some(x => x.id === c.id)) d.cats.push({ ...c }); });
      DEFAULTS.products.forEach(p => {
        const ex = d.products.find(x => x.id === p.id);
        if (!ex) d.products.push({ ...p }); else if (!ex.cuts) ex.cuts = p.cuts.slice();
      });
      d.shop.delivery = true; d.ver = 2;
    }
    d.products.forEach(p => { if (!Array.isArray(p.cuts)) p.cuts = []; });
    return d;
  },
  set(d) {
    try { localStorage.setItem(this.KEY, JSON.stringify(d)); return true; }
    catch (e) { toast("Xotira to'ldi — eski rasmlarni o'chiring yoki kichikroq rasm yuklang"); return false; }
  },
  reset() { try { localStorage.removeItem(this.KEY); } catch (e) {} }
};

/* yordamchilar */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const som = n => Math.round(n).toLocaleString("ru-RU").replace(/ |,/g, " ") + " so'm";
const kg = q => (Math.round(q * 10) / 10).toString().replace(".", ",") + " kg";
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const hhmm = t => new Date(t).toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" });
const dmy = t => new Date(t).toLocaleDateString("ru-RU");
const sameDay = (a, b) => new Date(a).toDateString() === new Date(b).toDateString();

function toast(msg) {
  let t = $("#toast");
  if (!t) { t = document.createElement("div"); t.id = "toast"; t.className = "toast"; document.body.appendChild(t); }
  t.textContent = msg; t.classList.add("on");
  clearTimeout(t._t); t._t = setTimeout(() => t.classList.remove("on"), 2000);
}

/* kunduzgi / tungi rejim */
const Theme = {
  key: "goshtbor_theme",
  init(def) {
    let t; try { t = localStorage.getItem(this.key); } catch (e) {}
    if (!t) t = def || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
    document.documentElement.dataset.theme = t;
  },
  toggle() {
    const t = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = t;
    try { localStorage.setItem(this.key, t); } catch (e) {}
    return t;
  },
  isDark() { return document.documentElement.dataset.theme === "dark"; }
};

/* ikonlar (inline SVG) */
const I = {
  bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
  cart: '<circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.7 13.4a2 2 0 0 0 2 1.6h9.7a2 2 0 0 0 2-1.6L23 6H6"/>',
  home: '<path d="m3 10 9-7 9 7v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M9 22V12h6v10"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  bag: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18M9 15h6"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21v-1a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v1"/>',
  users: '<circle cx="9" cy="8" r="4"/><path d="M2 21v-1a6 6 0 0 1 6-6h2a6 6 0 0 1 6 6v1M16 4a4 4 0 0 1 0 8M22 21v-1a6 6 0 0 0-4-5.6"/>',
  shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/>',
  bolt: '<path d="M13 2 3 14h9l-1 8 10-12h-9z"/>',
  head: '<path d="M3 18v-6a9 9 0 0 1 18 0v6"/><path d="M21 19a2 2 0 0 1-2 2h-1v-6h3zM3 19a2 2 0 0 0 2 2h1v-6H3z"/>',
  star: '<path d="m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  fire: '<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.4-.5-2-1-3-1.1-2.1-.2-4 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.2.4-2.3 1-3.3.4 1.6 1.5 2.8 2.5 2.8z"/>',
  clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  moon: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  cal: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  money: '<rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6 12h.01M18 12h.01"/>',
  box: '<path d="M21 8 12 3 3 8v8l9 5 9-5z"/><path d="m3 8 9 5 9-5M12 13v8"/>',
  store: '<path d="M3 9 5 3h14l2 6"/><path d="M3 9h18v2a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0z"/><path d="M5 13v8h14v-8M10 21v-5h4v5"/>',
  chart: '<path d="M3 3v18h18"/><path d="M8 17v-5M13 17V8M18 17v-9"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
  trash: '<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/>',
  phone: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z"/>',
  camera: '<path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/>',
  image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/>',
  heart: '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1.1L12 21l7.8-7.5 1-1.1a5.5 5.5 0 0 0 0-7.8z"/>',
  pin: '<path d="M12 22s8-7.5 8-13a8 8 0 0 0-16 0c0 5.5 8 13 8 13z"/><circle cx="12" cy="9" r="3"/>',
  nav: '<path d="M3 11 22 2l-9 19-2-8z"/>',
  locate: '<circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="8"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2"/>',
  truck: '<path d="M1 4h14v12H1zM15 9h4l3 3v4h-7"/><circle cx="6" cy="18" r="2"/><circle cx="18" cy="18" r="2"/>',
  card: '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20"/>',
  repeat: '<path d="M17 1l4 4-4 4"/><path d="M3 11V9a4 4 0 0 1 4-4h14M7 23l-4-4 4-4"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/>',
  knife: '<path d="M3 21 15.5 8.5"/><path d="M14 4l6 6-4.5 4.5c-1.5-.5-3-2-4-3S10 9 9.5 7.5z"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>'
};
const ico = (n, cls = "") => `<svg class="ico ${cls}" viewBox="0 0 24 24" aria-hidden="true">${I[n] || ""}</svg>`;

/* Xarita (Leaflet + OpenStreetMap) */
const MapKit = {
  ok() { return typeof L !== "undefined"; },
  make(el, lat, lng, o = {}) {
    if (!this.ok()) { el.innerHTML = '<div class="map-off">Xarita yuklanmadi — internetni tekshiring</div>'; return null; }
    const st = !!o.static;
    const m = L.map(el, { zoomControl: !st, dragging: !st, touchZoom: !st, doubleClickZoom: !st, scrollWheelZoom: false, boxZoom: false, keyboard: !st, tap: !st })
      .setView([lat, lng], o.z || 15);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "&copy; OpenStreetMap" }).addTo(m);
    m.attributionControl.setPrefix('<a href="https://leafletjs.com" target="_blank" rel="noopener">Leaflet</a>');
    setTimeout(() => m.invalidateSize(), 300);
    return m;
  },
  icon(kind) {
    const c = kind === "shop" ? "#e10600" : "#2f6bff";
    const inner = kind === "shop" ? '<path d="M8 10h8v5H8z" fill="#fff"/><path d="M7 10l1.2-3h7.6L17 10z" fill="#fff"/>' : '<circle cx="12" cy="10" r="3.2" fill="#fff"/>';
    return L.divIcon({ className: "pin", iconSize: [38, 46], iconAnchor: [19, 44],
      html: `<svg viewBox="0 0 24 29" width="38" height="46"><path d="M12 28s9-8.3 9-16a9 9 0 0 0-18 0c0 7.7 9 16 9 16z" fill="${c}" stroke="#fff" stroke-width="1.6"/>${inner}</svg>` });
  },
  km(a, b) {
    const R = 6371, r = x => x * Math.PI / 180, dLa = r(b[0] - a[0]), dLo = r(b[1] - a[1]);
    const h = Math.sin(dLa / 2) ** 2 + Math.cos(r(a[0])) * Math.cos(r(b[0])) * Math.sin(dLo / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h)) * 1.25;   // yo'l to'g'ri chiziqdan ~25% uzunroq
  },
  async address(lat, lng) {
    try {
      const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}&zoom=18&accept-language=uz,ru`);
      const j = await r.json(), a = j.address || {};
      const parts = [a.road || a.pedestrian || a.neighbourhood, a.house_number, a.suburb || a.city_district || a.quarter, a.city || a.town || a.village].filter(Boolean);
      return parts.join(", ") || j.display_name || "";
    } catch (e) { return ""; }
  },
  yandex: (lat, lng) => `https://yandex.uz/maps/?rtext=~${lat},${lng}&rtt=auto`,
  google: (lat, lng) => `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`,
  view: (lat, lng) => `https://yandex.uz/maps/?pt=${lng},${lat}&z=17&l=map`,
  locate() {
    return new Promise((ok, fail) => {
      if (!navigator.geolocation) return fail(new Error("Telefoningiz joylashuvni aniqlay olmaydi"));
      navigator.geolocation.getCurrentPosition(p => ok([p.coords.latitude, p.coords.longitude]),
        e => fail(new Error(e.code === 1 ? "Joylashuvga ruxsat bering (brauzer sozlamalarida)" : "Joylashuv aniqlanmadi — xaritadan belgilang")),
        { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 });
    });
  }
};

/* Yetkazib berish narxi: [narx, km, ruxsat] */
function deliveryCost(shop, sum, pos) {
  const km = pos ? MapKit.km([shop.lat, shop.lng], pos) : 0;
  if (shop.maxKm && km > shop.maxKm) return { fee: 0, km, ok: false };
  if (shop.freeFrom && sum >= shop.freeFrom) return { fee: 0, km, ok: true };
  return { fee: Math.round((shop.deliveryFee + shop.perKm * km) / 500) * 500, km, ok: true };
}

/* Telefondan tanlangan rasmni kichraytirib (max 900px), siqib, saqlashga tayyorlaydi */
function pickImage(file, max = 900) {
  return new Promise((ok, fail) => {
    if (!file || !file.type.startsWith("image/")) return fail(new Error("Rasm emas"));
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      const g = c.getContext("2d"); g.imageSmoothingQuality = "high";
      g.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      ok(c.toDataURL("image/jpeg", 0.8));
    };
    img.onerror = () => { URL.revokeObjectURL(url); fail(new Error("Rasmni o'qib bo'lmadi")); };
    img.src = url;
  });
}

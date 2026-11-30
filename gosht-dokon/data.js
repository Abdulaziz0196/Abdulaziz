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
    delivery: false,         // dostavka hozircha o'chiq — keyin admin panelda yoqiladi
    pin: "1234",             // admin panelga kirish PIN-kodi (albatta o'zgartiring)
    adminName: "Admin",
    heroImg: "img/hero.jpg"  // bosh sahifadagi katta rasm (admin panelda almashtiriladi)
  },
  cats: [
    { id: "mol", name: "Mol go'shti", img: "img/mol.jpg" },
    { id: "qoy", name: "Qo'y go'shti", img: "img/qoy.jpg" },
    { id: "tovuq", name: "Tovuq go'shti", img: "img/tovuq.jpg" },
    { id: "qiyma", name: "Qiyma go'sht", img: "img/qiyma.jpg" }
  ],
  products: [
    { id: 1, cat: "mol", name: "Mol go'shti (son)", price: 89000, old: 110000, img: "img/hero.jpg", stock: 40, desc: "Yumshoq, yog'siz — qovurish va dimlama uchun", active: true },
    { id: 2, cat: "mol", name: "Mol go'shti (lahm)", price: 95000, old: 0, img: "img/t1.jpg", stock: 30, desc: "Sof lahm, suyaksiz", active: true },
    { id: 3, cat: "mol", name: "Mol qovurg'asi", price: 78000, old: 0, img: "img/t2.jpg", stock: 25, desc: "Sho'rva va shashlik uchun", active: true },
    { id: 4, cat: "qoy", name: "Qo'y go'shti (sof)", price: 95000, old: 0, img: "img/t2.jpg", stock: 30, desc: "Palov va shashlik uchun", active: true },
    { id: 5, cat: "qoy", name: "Qo'y qovurg'asi", price: 85000, old: 0, img: "img/t1.jpg", stock: 20, desc: "Dimlama va tandir uchun", active: true },
    { id: 6, cat: "tovuq", name: "Tovuq go'shti", price: 45000, old: 0, img: "img/t3.jpg", stock: 50, desc: "Yangi, tozalangan", active: true },
    { id: 7, cat: "tovuq", name: "Tovuq filesi", price: 55000, old: 0, img: "img/t3.jpg", stock: 35, desc: "Yog'siz, dietaga mos", active: true },
    { id: 8, cat: "qiyma", name: "Mol qiymasi", price: 92000, old: 0, img: "img/qiyma.jpg", stock: 25, desc: "Yangi tortilgan — kotlet, manti uchun", active: true }
  ],
  promo: { pid: 1 },         // Aksiyada ko'rsatiladigan mahsulot
  orders: [],
  seq: 1000
};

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
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>'
};
const ico = (n, cls = "") => `<svg class="ico ${cls}" viewBox="0 0 24 24" aria-hidden="true">${I[n] || ""}</svg>`;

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

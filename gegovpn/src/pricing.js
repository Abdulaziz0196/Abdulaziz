'use strict';
// Narxlar rublda (butun). Pul ichkarida tiyin (kopeyka) = rubl*100 ko'rinishida saqlanadi.
const MONTHLY = { 1: 99, 2: 83, 3: 75 };   // 1 ta qurilma uchun oyiga
const EXTRA_DEVICE = 50;                    // har bir qo'shimcha qurilma, oyiga
const REFERRAL_BONUS = 10;                  // rubl
const TRIAL_DAYS = 3;
const MAX_DEVICES = 5;
const PLANS = [1, 2, 3];

function monthlyRate(months) {
  if (!MONTHLY[months]) throw new Error('Noto\'g\'ri muddat');
  return MONTHLY[months];
}
// Jami narx rublda
function priceRub(months, devices) {
  if (!Number.isInteger(devices) || devices < 1 || devices > MAX_DEVICES) throw new Error('Noto\'g\'ri qurilma soni');
  return months * monthlyRate(months) + (devices - 1) * EXTRA_DEVICE * months;
}
const kop = (rub) => Math.round(rub * 100);
const uzsToKop = (uzs, rate) => Math.floor((uzs * 100) / rate);
const kopToUzs = (k, rate) => Math.round((k / 100) * rate);

module.exports = { MONTHLY, EXTRA_DEVICE, REFERRAL_BONUS, TRIAL_DAYS, MAX_DEVICES, PLANS, monthlyRate, priceRub, kop, uzsToKop, kopToUzs };

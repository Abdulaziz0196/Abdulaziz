/** Bank SMS (Humo/Uzcard) parsing for automatic card top-ups. */

/** All "amount currency" pairs in the text, as whole so'm. */
export function smsAmounts(text: string): number[] {
  const out: number[] = [];
  const re = /([+\-−]?)\s*(\d[\d\s\u00a0.,']*)\s*(?:UZS|uzs|sum|so'?m|сум|сўм)/g;
  for (const m of text.matchAll(re)) {
    let n = m[2].replace(/[\s\u00a0']/g, '');
    // "10047.00" / "10047,00" -> drop decimals; "10.047" / "10,047" (thousands) -> drop separators
    if (/[.,]\d{2}$/.test(n)) n = n.slice(0, -3);
    n = n.replace(/[.,]/g, '');
    const v = Number(n);
    if (Number.isFinite(v) && v > 0) out.push(m[1] === '-' || m[1] === '−' ? -v : v);
  }
  return out;
}

/** Looks like money coming in (not a purchase or withdrawal). */
export function smsIsIncoming(text: string): boolean {
  if (/➖/.test(text) && !/➕/.test(text)) return false;
  if (/➕/.test(text)) return true;
  if (/(списани|оплата|покупк|снят|harid|to'lov|tolov|yechil|spisanie|purchase|payment|withdraw|ATM|оплат)/i.test(text)) return false;
  return /(пополнени|поступлени|зачислени|перевод|kirim|to'ldirish|toldirish|o'tkazma|otkazma|perevod|popolnenie|credit|\+\s*\d)/i.test(text);
}

/** Positive amount of an incoming transfer, or null. */
export function smsIncoming(text: string): number | null {
  if (!smsIsIncoming(text)) return null;
  const a = smsAmounts(text).filter(v => v > 0);
  return a.length ? a[0] : null;
}

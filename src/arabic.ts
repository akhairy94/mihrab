const EASTERN_DIGITS = "٠١٢٣٤٥٦٧٨٩";
const PERSIAN_DIGITS = "۰۱۲۳۴۵۶۷۸۹";

/** Convert Eastern Arabic (٠-٩) and Persian (۰-۹) digits to Western ASCII digits (0-9). */
export function toWesternDigits(value: string): string {
  return value.replace(/[٠-٩۰-۹]/g, (char) => {
    const eastern = EASTERN_DIGITS.indexOf(char);
    if (eastern !== -1) return String(eastern);
    const persian = PERSIAN_DIGITS.indexOf(char);
    return persian !== -1 ? String(persian) : char;
  });
}

/**
 * Normalize Arabic text for tolerant substring search:
 * strips tashkeel/tatweel, unifies alef/hamza/taa-marbuta/alef-maksura variants,
 * and normalizes Arabic numerals to ASCII digits.
 */
export function normalizeArabic(value: string): string {
  return toWesternDigits(value)
    .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ي")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

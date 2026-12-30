// Currencies the page offers, and how numbers are written. No exchange rates live here: the student types today's.

export const CURRENCIES = [
  ['INR', 'Indian rupee', 'en-IN'], ['CNY', 'Chinese yuan', 'en-US'], ['NPR', 'Nepali rupee', 'en-IN'],
  ['BDT', 'Bangladeshi taka', 'en-IN'], ['PKR', 'Pakistani rupee', 'en-IN'], ['LKR', 'Sri Lankan rupee', 'en-US'],
  ['NGN', 'Nigerian naira', 'en-US'], ['GHS', 'Ghanaian cedi', 'en-US'], ['KES', 'Kenyan shilling', 'en-US'],
  ['ETB', 'Ethiopian birr', 'en-US'], ['ZAR', 'South African rand', 'en-US'], ['EGP', 'Egyptian pound', 'en-US'],
  ['VND', 'Vietnamese dong', 'en-US'], ['IDR', 'Indonesian rupiah', 'en-US'], ['PHP', 'Philippine peso', 'en-US'],
  ['THB', 'Thai baht', 'en-US'], ['MYR', 'Malaysian ringgit', 'en-US'], ['KRW', 'South Korean won', 'en-US'],
  ['TWD', 'Taiwan dollar', 'en-US'], ['JPY', 'Japanese yen', 'en-US'], ['SAR', 'Saudi riyal', 'en-US'],
  ['TRY', 'Turkish lira', 'en-US'], ['KZT', 'Kazakhstani tenge', 'en-US'], ['BRL', 'Brazilian real', 'en-US'],
  ['MXN', 'Mexican peso', 'en-US'], ['COP', 'Colombian peso', 'en-US'], ['EUR', 'Euro', 'en-US'],
  ['GBP', 'British pound', 'en-US'], ['CAD', 'Canadian dollar', 'en-US'], ['AUD', 'Australian dollar', 'en-US'],
].map(([code, name, locale]) => ({ code, name, locale }));

const localeOf = (code) => CURRENCIES.find((c) => c.code === code)?.locale ?? 'en-US';

/** Money in full, without cents: ₹10,48,500 or $124,745. */
export function money(value, code = 'USD') {
  return format(value, code, { maximumFractionDigits: 0 });
}

/** Money made short for headlines: ₹81.8 lakh, ₹1.05 crore, $117K. */
export function shortMoney(value, code = 'USD') {
  return format(value, code, { notation: 'compact', maximumSignificantDigits: 3 })
    .replace(/\s*LCr$/, ' lakh crore').replace(/\s*Cr$/, ' crore').replace(/(\d)\s*L$/, '$1 lakh');
}

function format(value, code, options) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 'not known';
  return new Intl.NumberFormat(localeOf(code), {
    style: 'currency', currency: code, currencyDisplay: 'narrowSymbol', ...options,
  }).format(Object.is(value, -0) ? 0 : value);
}

/** 0.115 becomes 11.5%. */
export function percent(part, digits = 1) {
  if (typeof part !== 'number' || !Number.isFinite(part)) return 'not known';
  return `${Number((part * 100).toFixed(digits))}%`;
}

/**
 * Reads what a person types: "12,00,000", "₹ 85.4", "11.5 %". Returns null when it is not a number.
 * A comma used as a decimal point ("0,92") is refused, never read as 92.
 */
export function readNumber(text) {
  if (/,\s*\d{1,2}\s*%?\s*$/.test(String(text ?? ''))) return null;
  if (/^\D*0\s*,/.test(String(text ?? ''))) return null; // "0,925" is a decimal comma too
  const clean = String(text ?? '').replace(/[\s,_%]/g, '').replace(/^[^\d.+-]+/, '');
  return /^[+-]?(\d+\.?\d*|\.\d+)$/.test(clean) ? Number(clean) : null;
}

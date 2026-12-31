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

/** The other currency shown next to the loan amount. */
export function borrowedEquivalent(loan, homeCurrency, initialRate) {
  return loan.currency === 'home'
    ? money(loan.borrowedUsd, 'USD')
    : shortMoney(loan.borrowed * initialRate, homeCurrency);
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

function groupedDigits(text, separator) {
  const groups = text.split(separator);
  const [first, ...rest] = groups;
  if (!/^[1-9]\d{0,2}$/.test(first) || !rest.length || !/^\d{3}$/.test(rest.at(-1))) return false;
  const middle = rest.slice(0, -1);
  return middle.every((group) => /^\d{3}$/.test(group))
    || (first.length <= 2 && middle.every((group) => /^\d{2}$/.test(group)));
}

/** Interpret a typed amount, or return both meanings when one mark could group or separate digits. */
export function parseNumberEntry(text) {
  let clean = String(text ?? '').trim()
    .replace(/[०-९]/g, (digit) => String(digit.charCodeAt(0) - 0x0966))
    .replace(/\p{Zs}+/gu, ' ');
  if ((clean.match(/\p{Sc}/gu) ?? []).length > 1) return null;
  clean = clean.replace(/ *%$/, '').replace(/^([+-]?) *\p{Sc} */u, '$1').replace(/ *\p{Sc}$/u, '');
  const [, sign, body] = /^([+-]?)(.*)$/.exec(clean) ?? [];
  if (!body) return null;
  const singleMark = /^([1-9]\d{0,2})([.,])(\d{3})$/.exec(body);
  if (singleMark) {
    const [, first, , last] = singleMark;
    return { choices: [Number(`${sign}${first}.${last}`), Number(`${sign}${first}${last}`)] };
  }

  if (body.split('.').length > 2) {
    return groupedDigits(body, '.') ? numberValue(sign + body.replaceAll('.', '')) : null;
  }

  const [whole, fraction] = body.split('.');
  const separator = whole.includes(',') ? ',' : whole.includes(' ') ? ' ' : null;
  if (separator ? !groupedDigits(whole, separator) : !/^\d*$/.test(whole)) return null;
  if (fraction !== undefined && !/^\d*$/.test(fraction)) return null;
  if (!whole && !fraction) return null;
  const digits = separator ? whole.replaceAll(separator, '') : whole;
  return numberValue(sign + digits + (fraction === undefined ? '' : `.${fraction}`));
}

function numberValue(text) {
  const value = Number(text);
  return Number.isFinite(value) ? { value } : null;
}

export function readNumber(text) {
  return parseNumberEntry(text)?.value ?? null;
}

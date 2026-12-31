import { familyCopy } from './family-copy.js';
import { MAX_WORK_YEARS } from './lib/loan.js';
import { borrowedEquivalent, money, percent } from './lib/money.js';
import { resultAmounts, resultSummary } from './lib/result-summary.js';

export function familySheetText(g, lang, date) {
  const copy = familyCopy[lang];
  const { input, cur, facts, own } = g;
  const summary = resultSummary(g);
  const amounts = resultAmounts(summary);
  const { noLoan, safeAfterYears: years } = summary;
  const t = (key, values = {}) => copy[key].replace(/\{(\w+)\}/g, (_, name) => String(values[name]));
  const locale = lang === 'hi' ? 'hi-IN' : 'en-GB';
  const fullDate = new Intl.DateTimeFormat(locale, { dateStyle: 'long' });
  const month = new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const monthText = ({ year, month: m }) => month.format(new Date(Date.UTC(year, m - 1)));
  const number = new Intl.NumberFormat(cur === 'INR' ? 'en-IN' : locale, { maximumFractionDigits: 4 });
  const fx = new Intl.NumberFormat(cur === 'INR' ? 'en-IN' : locale, {
    style: 'currency', currency: cur, currencyDisplay: 'narrowSymbol', minimumFractionDigits: 0, maximumFractionDigits: 4,
  });
  const pct = (n) => number.format(n * 100);
  const pagePct = (n) => percent(n, 2).slice(0, -1);
  const localUnits = (amount) => amount.replace(/\b(?:lakh|crore)\b/g, (unit) => copy[unit]);
  const equivalent = borrowedEquivalent(g.out.loan, cur, input.fxToday);
  const change = (n) => t(n === 0 ? 'flat' : n < 0 ? 'falls' : 'rises', { rate: pct(Math.abs(n)) });
  const verdict = (path, gap) => t(path.kind, { gap, date: path.date ? monthText(path.date) : '' });
  const gaps = (path) => path.shortMonths
    ? t('shortCount', { short: path.shortMonths, term: path.termMonths }) : '';
  const typedCosts = ['years', 'yearCost', 'costRise'].filter((name) => own.has(name)).length;
  const sourcedPay = facts && !own.has('usPay');
  const paySource = sourcedPay
    ? { college: 'payCollege', estimate: 'payEstimate', average: 'payAverage' }[facts.payFrom] ?? 'payAverage'
    : 'payOwn';
  const sources = [
    t(!facts || typedCosts === 3 ? 'costOwn' : typedCosts ? 'costMixed' : 'costGrad'),
    t(paySource),
    sourcedPay && facts.dataYear && facts.payYear ? t('payYears', facts) : '',
    sourcedPay ? t('aid') : '',
    t('inputs'),
  ].filter(Boolean).join(' ');

  return {
    title: copy.title, close: copy.close, print: copy.print,
    example: g.example ? copy.example : '',
    dated: t('dated', { date: fullDate.format(date) }),
    context: [g.college?.name, g.subject?.name].filter(Boolean).join('. '),
    borrowedLabel: t('borrowed', summary), borrowed: localUnits(amounts.borrowed),
    borrowedOther: noLoan ? '' : t('about', { amount: localUnits(equivalent) }),
    paymentLabel: copy.payment, payment: amounts.payment,
    terms: noLoan ? '' : [
      t(input.termYears === 1 ? 'oneYearTerm' : 'terms', { rate: pagePct(input.rate), years: input.termYears }),
      t('first', { date: monthText(summary.firstPayment) }),
    ].join(' '),
    stay: copy.stay, stayVerdict: verdict(summary.stay, amounts.stayGap), stayGaps: gaps(summary.stay),
    return: copy.return, returnVerdict: verdict(summary.return, amounts.returnGap), returnGaps: gaps(summary.return),
    work: copy.work,
    workYears: t(years === null ? 'never' : years === 1 ? 'oneYear' : 'years', { years: years ?? MAX_WORK_YEARS }),
    workNote: [
      noLoan ? copy.noLoan : years === null ? '' : years === 0 ? copy.zero : summary.repaidBeforeReturn ? copy.repaid : copy.covered,
      summary.laterGap ? copy.laterGap : '',
    ].filter(Boolean).join(' '),
    permission: copy.permission, usual: copy.usual, opt: `${copy.opt} ${copy.visa}`,
    assumptions: copy.assumptions,
    pay: t('pay', { us: money(input.usPay), home: money(input.homePay, cur), usShare: pagePct(input.usShare), homeShare: pagePct(input.homeShare) }),
    rise: t('rise', { usChange: change(input.usRise), homeChange: change(input.homeRise) }),
    exchange: t('exchange', { rate: fx.format(input.fxToday), rise: pct(input.fxRise) }),
    jobs: copy.jobs,
    paymentRule: t(input.keepPayment ? 'keeps' : 'lowers'),
    questions: copy.questions, lenderRate: copy.lenderRate, lenderPayment: copy.lenderPayment,
    familyGap: copy.familyGap, familyCurrency: copy.familyCurrency,
    sourcesLabel: copy.sources, sources, optSource: copy.optSource,
    optRead: t('optRead', { date: fullDate.format(new Date(2026, 11, 24)) }),
    advice: copy.advice,
  };
}

export function wireFamilySheet(button, dialog, getCurrentResult) {
  const heading = dialog.querySelector('h2');
  const language = dialog.querySelector('[data-family-language]');
  let lang = 'en';
  let result;
  let date;
  const paint = () => {
    const lines = familySheetText(result, lang, date);
    dialog.lang = lang;
    const target = lang === 'en' ? 'hi' : 'en';
    language.lang = target;
    language.textContent = familyCopy[target].language;
    for (const node of dialog.querySelectorAll('[data-family]')) {
      node.textContent = lines[node.dataset.family];
      node.hidden = !node.textContent;
    }
  };
  button.addEventListener('click', () => {
    result = getCurrentResult();
    if (!result) return;
    date = new Date();
    paint();
    dialog.showModal();
    document.body.classList.add('family-open');
    heading.focus();
  });
  language.addEventListener('click', () => {
    lang = language.lang;
    paint();
  });
  dialog.querySelector('[data-family="print"]').addEventListener('click', () => window.print());
  dialog.querySelector('[data-family="close"]').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => {
    document.body.classList.remove('family-open');
    result = null;
    button.focus({ preventScroll: true });
  });
}

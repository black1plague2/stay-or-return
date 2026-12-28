import { calendar } from './loan.js';
import { money, shortMoney } from './money.js';

// Read the completed result once for both the page and the family sheet.
export function resultSummary({ out, cur, startYear }) {
  const { loan, stay, goHome, safeAfterYears, byWorkYears } = out;
  const code = loan.currency === 'home' ? cur : 'USD';
  const noLoan = !(loan.payment > 0);
  const firstMonth = loan.waitMonths + 1;
  const outcome = (path) => ({
    kind: noLoan ? 'noLoan' : path.clears ? 'paid' : path.firstShort.month === firstMonth ? 'shortFirst' : 'shortLater',
    date: noLoan ? null : calendar(startYear, path.firstShort?.month ?? path.clearedMonth),
    gap: path.firstShort?.gap ?? 0,
    shortMonths: path.shortMonths,
    termMonths: loan.termMonths,
  });
  return {
    code, noLoan, borrowed: loan.borrowed, payment: loan.payment,
    firstPayment: calendar(startYear, firstMonth),
    stay: outcome(stay), return: outcome(goHome), safeAfterYears,
    repaidBeforeReturn: safeAfterYears > 0 && !byWorkYears[safeAfterYears].home,
    laterGap: safeAfterYears !== null && byWorkYears.slice(safeAfterYears).some((path) => !path.clears),
  };
}

// These are the same display amounts used in the page headline and its ledgers.
export function resultAmounts(summary) {
  const { code, borrowed, payment, stay } = summary;
  return {
    borrowed: shortMoney(borrowed, code),
    payment: money(payment, code),
    stayGap: money(stay.gap, code),
    returnGap: money(summary.return.gap, code),
  };
}

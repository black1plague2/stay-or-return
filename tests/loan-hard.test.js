import assert from 'node:assert/strict';
import test from 'node:test';
import { buildLoan, compare, followLoan, fxAt, levelPayment, MAX_WORK_YEARS, monthlyBudget } from '../web/lib/loan.js';
import { money } from '../web/lib/money.js';
import { resultSummary } from '../web/lib/result-summary.js';

const basic = {
  years: 1, yearCost: 1200, costRise: 0, covered: 0,
  rate: 0, termYears: 1, graceMonths: 0, loanCurrency: 'home',
  fxToday: 1, fxRise: 0,
  usPay: 1200, usRise: 0, usShare: 1,
  homePay: 1200, homeRise: 0, homeShare: 1,
};
const near = (actual, expected, tolerance = 0.000001) => {
  assert.ok(Math.abs(actual - expected) < tolerance, `${actual} should be ${expected}`);
};

test('no interest splits 1200 into twelve payments of 100', () => {
  const result = compare({ ...basic, homePay: 600 });
  near(result.loan.payment, 100);
  near(result.stay.totalPaid, 1200);
  // Home budgets 600 / 12 = 50. Each of twelve months needs another 50.
  assert.equal(result.goHome.shortMonths, 12);
  near(result.goHome.gapTotal, 600);
});

test('interest at or above the whole budget cannot shrink the debt', () => {
  // 1200 plus one year at 12 percent is 1344. Its first month costs
  // 1344 / 100 = 13.44 in interest. Paying only 13.44 cannot reduce 1344.
  const result = compare({ ...basic, rate: 0.12, usPay: 161.28, homePay: 161.28 });
  near(result.loan.owed, 1344);
  near(result.stay.firstShort.have, 13.44);
  assert.equal(result.stay.shortMonths, 12);
  assert.equal(result.stay.clears, false);
  assert.equal(result.safeAfterYears, null);
});

test('zero current wage still has a calculable first year wage target', () => {
  // The budget is zero and the bill is 100. A quarter of 4800 / 12 is 100.
  const result = compare({ ...basic, homePay: 0, homeShare: 0.25 });
  near(result.goHome.firstShort.gap, 100);
  near(result.goHome.home.payNeeded, 4800);
  assert.equal(compare({ ...basic, homePay: 0, homeShare: 0 }).goHome.home.payNeeded, null);
});

test('a one month term pays all 1344 plus that month of interest', () => {
  // One year of simple interest takes 1200 to 1344. The only bill is
  // 1344 times 1.01 = 1357.44, with no second bill.
  const input = { ...basic, rate: 0.12, termYears: 1 / 12 };
  const loan = buildLoan(input);
  assert.equal(loan.termMonths, 1);
  near(loan.payment, 1357.44);
  const path = followLoan(input, 0, loan);
  near(path.totalPaid, 1357.44);
  assert.equal(path.clearedMonth, 13);
});

test('grace can last longer than the course', () => {
  // One year of study plus 18 months of grace gives 2.5 years at 12 percent.
  // 1200 times .12 times 2.5 = 360. Work year one ends at month 24.
  // The 30 month wait ends before bill 31, so both paths first pay at home.
  const input = { ...basic, rate: 0.12, graceMonths: 18 };
  const loan = buildLoan(input);
  near(loan.interestBefore, 360);
  near(loan.owed, 1560);
  assert.equal(loan.waitMonths, 30);
  assert.equal(followLoan(input, 1, loan).home.month, 31);
  assert.deepEqual(followLoan(input, 1, loan).balances, followLoan(input, 0, loan).balances);
});

test('a yen display rounds the amount once and leaves the arithmetic alone', () => {
  // 1201 yen divided by twelve is 100 and one twelfth. The label says 100 yen.
  // Twelve bills add back to 1201, rather than twelve rounded bills of 100.
  const { loan, goHome } = compare({ ...basic, yearCost: 1201, homePay: 1201 });
  near(loan.payment, 100 + 1 / 12);
  assert.equal(money(loan.payment, 'JPY'), new Intl.NumberFormat('en-US', {
    style: 'currency', currency: 'JPY', maximumFractionDigits: 0,
  }).format(100));
  near(goHome.totalPaid, 1201);
});

test('a home currency that loses half its value buys half as many dollars', () => {
  // Two years of growth by sqrt(2) doubles 80 home units per dollar to 160.
  // The home budget is 9600 / 12 = 800 units. It buys $10 at 80 and $5 at 160.
  const input = { ...basic, loanCurrency: 'usd', homePay: 9600, fxToday: 80, fxRise: Math.SQRT2 - 1 };
  near(fxAt(input, 24), 160);
  near(800 / fxAt(input, 0), 10);
  near(monthlyBudget(input, 'home', 24), 5);
});

test('five work years can be needed, and the search stops at ten', () => {
  // With home pay zero the whole loan must be paid before going home.
  // A US budget of 100 a month retires 6000 in 60 months, which is five years.
  const input = { ...basic, yearCost: 6000, termYears: 10, homePay: 0 };
  const out = compare(input);
  assert.equal(out.safeAfterYears, 5);
  assert.ok(out.safeAfterYears > 3);
  assert.equal(resultSummary({ out, cur: 'INR', startYear: 2027 }).repaidBeforeReturn, true);
  // 9000 / 50 = 180 months. Fifteen years is outside the ten year search.
  const long = compare({ ...input, yearCost: 9000, termYears: 15, usPay: 600 });
  assert.equal(long.byWorkYears.length, MAX_WORK_YEARS + 1);
  assert.equal(long.safeAfterYears, null);
});

test('a tiny positive interest rate stays close to the zero interest payment', () => {
  // 1,200,000 divided by 12 is 100,000. At an annual rate of 10 to the
  // minus 16 or 10 to the minus 12 the added interest is less than one cent.
  for (const rate of [1e-16, 1e-12]) near(levelPayment(1200000, rate, 12), 100000, 0.01);
});

test('home pay can clear a larger loan by paying ahead before a drop in income', () => {
  // With one month of grace, eleven bills get a 100 budget and the last
  // gets 90. Paying ahead covers up to 11 times 100 plus 90 = 1190.
  // 1191 leaves 91 at the last bill and falls short by 1.
  const input = { ...basic, graceMonths: 1, homeRise: -0.1 };
  near(compare(input).homeCarries.amount, 1190);
  assert.equal(compare({ ...input, yearCost: 1190 }).goHome.clears, true);
  near(compare({ ...input, yearCost: 1191 }).goHome.firstShort.gap, 1);
});

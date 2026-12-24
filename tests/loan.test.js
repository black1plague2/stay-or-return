import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { buildLoan, calendar, checkInputs, compare, followLoan, fxAt, homeCarries, levelPayment, MAX_WORK_YEARS } from '../web/lib/loan.js';

const near = (got, want, slack = 0.01) => assert.ok(Math.abs(got - want) <= slack, `${got} is not within ${slack} of ${want}`);

// Case A in docs/HAND_CHECK.md: round numbers that fit on paper.
const A = {
  years: 1, yearCost: 10000, costRise: 0, covered: 0,
  loanCurrency: 'home', rate: 0.12, termYears: 1, graceMonths: 0,
  fxToday: 100, fxRise: 0,
  usPay: 60000, usRise: 0, usShare: 0.2, homePay: 600000, homeRise: 0, homeShare: 0.2,
};
// Case B in docs/HAND_CHECK.md: two years of study, a falling home currency, one year of US work, then home.
const B = {
  years: 2, yearCost: 50000, costRise: 0.03, covered: 0,
  loanCurrency: 'home', rate: 0.115, termYears: 15, graceMonths: 6,
  fxToday: 90, fxRise: 0.05,
  usPay: 120000, usRise: 0.03, usShare: 0.3, homePay: 1500000, homeRise: 0.08, homeShare: 0.4,
};

test('case A: the loan matches the paper sums', () => {
  const loan = buildLoan(A);
  near(loan.borrowed, 1000000);
  near(loan.interestBefore, 120000);
  near(loan.payment, 99510.64);
});

test('case A: staying clears it, going home does not', () => {
  const r = compare(A);
  assert.equal(r.stay.clears, true);
  near(r.stay.totalPaid, 1193793.73);
  assert.equal(r.goHome.clears, false);
  near(r.goHome.firstShort.gap, 89510.64);
  assert.equal(r.goHome.shortMonths, 12);
  near(r.goHome.totalPaid, 12 * 99510.64, 0.1);
  near(r.homeCarries.amount, 1000000 * 10000 / 99510.64, 1);
  assert.equal(r.safeAfterYears, 1);
});

test('case B: matches the separate sums in docs/HAND_CHECK.md', () => {
  const loan = buildLoan(B);
  near(loan.borrowed, 9366750);
  near(loan.interestBefore, 2133264.38);
  near(loan.payment, 134342.00);
  const one = followLoan(B, 1, loan);
  near(one.home.balance, 10276045.62);
  assert.equal(one.home.monthsLeft, 174);
  near(one.home.need, 121612.14);
  near(one.home.have, 54000);
});

for (const file of readdirSync(new URL('../docs/kill-test/', import.meta.url))) {
  test(`agrees with GradBuddy's own answer: ${file}`, (t) => {
    const { asked, answer } = JSON.parse(readFileSync(new URL(`../docs/kill-test/${file}`, import.meta.url)));
    if (!answer.minimum?.success) return t.skip('GradBuddy found no plan, so there are no sums to compare');
    const p = answer.person;
    const offer = asked.person.loan_offers[0];
    const loan = buildLoan({
      ...B, loanCurrency: 'usd', years: p.graduation_time, costRise: p.tuition_increase_rate,
      yearCost: p.tuition + p.room_and_board + p.other_expenses,
      rate: offer.rate, termYears: offer.term_years, graceMonths: 3,
    });
    near(loan.borrowed, answer.minimum.total_borrowed, 1);
    near(loan.payment, answer.minimum.total_monthly_payments[0], 0.05);
    near(loan.payment * loan.termMonths, answer.minimum.total_cost, 5);
  });
}

test('a loan with no interest is only divided by its months', () => {
  assert.equal(levelPayment(1200, 0, 12), 100);
  const r = compare({ ...A, rate: 0 });
  near(r.goHome.totalPaid, 1000000);
  near(r.goHome.interest, 0);
});

test('level payments bring the balance to nothing exactly at the end of the term', () => {
  const r = compare({ ...B, usShare: 0, homeShare: 0 });
  assert.equal(r.goHome.balances.at(-1), 0);
  assert.equal(r.goHome.balances.length, 181);
  near(r.goHome.totalPaid, r.loan.payment * 180, 0.1);
  assert.equal(r.goHome.shortMonths, 180);
  assert.equal(r.goHome.home.payNeeded, null);
});

test('covering everything means there is no loan', () => {
  const r = compare({ ...B, covered: 500000 });
  assert.equal(r.loan.borrowed, 0);
  assert.equal(r.stay.clears, true);
  assert.equal(r.safeAfterYears, 0);
  assert.equal(r.homeCarries, null);
  assert.equal(compare({ ...B, yearCost: 0 }).loan.borrowed, 0);
});

test('what home pay alone can carry really is the edge', () => {
  const { part, usd } = homeCarries(B);
  assert.ok(part > 0 && part < 1);
  const total = buildLoan(B).totalCostUsd;
  assert.equal(compare({ ...B, covered: total - usd + 50 }).goHome.clears, true);
  assert.equal(compare({ ...B, covered: total - usd - 50 }).goHome.clears, false);
});

test('a dearer dollar helps the one who stays and does nothing for home pay on a home loan', () => {
  const flat = compare({ ...B, years: 1, fxRise: 0 });
  const dearer = compare({ ...B, years: 1, fxRise: 0.08 });
  assert.ok(dearer.stay.totalPaid < flat.stay.totalPaid);
  near(dearer.goHome.home.need, flat.goHome.home.need);
});

test('a dearer dollar makes a dollar loan harder from home and changes nothing for the one who stays', () => {
  const usd = { ...B, loanCurrency: 'usd' };
  const flat = compare({ ...usd, fxRise: 0 });
  const dearer = compare({ ...usd, fxRise: 0.08 });
  near(dearer.stay.totalPaid, flat.stay.totalPaid);
  assert.ok(dearer.goHome.gapTotal > flat.goHome.gapTotal);
});

test('going home before the first payment is the same as going straight home', () => {
  const late = { ...B, graceMonths: 12 };
  near(followLoan(late, 1).totalPaid, followLoan(late, 0).totalPaid);
  assert.equal(followLoan(late, 1).home.balance, buildLoan(late).owed);
});

test('years of US work only ever shrink what is left on a home loan', () => {
  const { byWorkYears } = compare(B);
  assert.equal(byWorkYears.length, MAX_WORK_YEARS + 1);
  const left = byWorkYears.map((p) => p.home?.balance ?? 0);
  left.reduce((a, b) => (assert.ok(b <= a), b));
  const n = compare(B).safeAfterYears;
  assert.equal(byWorkYears[n].clears, true);
  assert.equal(byWorkYears[n - 1].clears, false);
});

test('US pay that cannot meet the payment is never called safe', () => {
  const r = compare({ ...B, usPay: 30000 });
  assert.equal(r.stay.clears, false);
  assert.equal(r.stay.firstShort.place, 'us');
  assert.equal(r.safeAfterYears, null);
});

test('odd input is named, never calculated', () => {
  assert.deepEqual(checkInputs(B), {});
  assert.deepEqual(checkInputs({ ...B, rate: NaN, fxToday: 0, years: 1.5, homePay: null, termYears: 99, loanCurrency: 'x' }), {
    rate: 'missing', fxToday: 'low', years: 'whole', homePay: 'missing', termYears: 'high', loanCurrency: 'missing',
  });
  assert.equal(compare({}).ok, false);
});

test('every mix of edge values gives finite figures', () => {
  let seen = 0;
  for (const rate of [0, 0.4]) for (const termYears of [1, 30]) for (const graceMonths of [0, 24]) for (const years of [1, 4])
    for (const fxRise of [-0.2, 0.5]) for (const loanCurrency of ['home', 'usd']) for (const homePay of [0, 1e12]) for (const usPay of [0, 2e6]) {
      const r = compare({ ...B, rate, termYears, graceMonths, years, fxRise, loanCurrency, homePay, usPay });
      for (const p of [r.stay, ...r.byWorkYears]) {
        assert.ok([p.totalPaid, p.gapTotal, p.interest, ...p.balances].every(Number.isFinite));
        assert.equal(p.balances.at(-1), 0);
        assert.equal(p.clears, p.shortMonths === 0);
      }
      seen++;
    }
  assert.equal(seen, 256);
});

test('calendar starts in September', () => {
  assert.deepEqual(calendar(2027, 1), { year: 2027, month: 9 });
  assert.deepEqual(calendar(2027, 5), { year: 2028, month: 1 });
  assert.deepEqual(calendar(2027, 24), { year: 2029, month: 8 });
  assert.equal(fxAt(B, 12), 94.5);
});

test('a lender who keeps the same payment never makes going home easier', () => {
  const kept = compare({ ...B, keepPayment: true });
  const lowered = compare(B);
  near(kept.byWorkYears[2].home.need, kept.loan.payment);
  assert.ok(kept.byWorkYears[2].home.need > lowered.byWorkYears[2].home.need);
  assert.ok((kept.safeAfterYears ?? 99) >= lowered.safeAfterYears);
  assert.ok(kept.byWorkYears.every((p) => p.balances.at(-1) === 0));
});

test('home pay needed is exactly enough for the first payment', () => {
  const { payNeeded } = compare(B).goHome.home;
  assert.equal(compare({ ...B, homePay: payNeeded + 1 }).goHome.clears, true);
  assert.equal(compare({ ...B, homePay: payNeeded - 100 }).goHome.clears, false);
});

test('when home pay clears the loan early, it covers the whole loan', () => {
  const r = compare({ ...B, loanCurrency: 'usd', fxRise: 0.06, homePay: 9000000, homeRise: 0 });
  assert.equal(r.goHome.clears, true);
  assert.ok(r.homeCarries.part >= 1);
});

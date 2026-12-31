// All the sums behind Stay or Return. Pure functions: no network, no page, no dates from the clock.
//
// Months are counted from the first day of the course: month 1 is the first month of study.
// Money inside a loan is in the loan's own currency, "home" or "usd".
// Rates and shares are fractions: 0.115 is 11.5 percent.

/** Longest stretch of US work the page looks at before going home. */
export const MAX_WORK_YEARS = 10;

// Half a cent: stops rounding noise from calling a month short.
const TINY = 0.005;

/** What each input may be. The page uses the same limits for its fields. */
export const LIMITS = {
  years: { min: 1, max: 4, whole: true },
  yearCost: { min: 0, max: 500000 },
  costRise: { min: 0, max: 0.2 },
  covered: { min: 0, max: 2000000 },
  rate: { min: 0, max: 0.4 },
  termYears: { min: 1, max: 30, whole: true },
  graceMonths: { min: 0, max: 24, whole: true },
  fxToday: { min: 0.0001, max: 1000000 },
  fxRise: { min: -0.2, max: 0.5 },
  usPay: { min: 0, max: 2000000 },
  usRise: { min: -0.1, max: 0.2 },
  usShare: { min: 0, max: 1 },
  homePay: { min: 0, max: 1e12 },
  homeRise: { min: -0.1, max: 0.5 },
  homeShare: { min: 0, max: 1 },
};

/** Names of the inputs that are missing or out of range, with the reason. Empty when all is well. */
export function checkInputs(input) {
  const problems = {};
  for (const [name, limit] of Object.entries(LIMITS)) {
    const value = input[name];
    if (typeof value !== 'number' || !Number.isFinite(value)) problems[name] = 'missing';
    else if (value < limit.min) problems[name] = 'low';
    else if (value > limit.max) problems[name] = 'high';
    else if (limit.whole && !Number.isInteger(value)) problems[name] = 'whole';
  }
  if (input.loanCurrency !== 'home' && input.loanCurrency !== 'usd') problems.loanCurrency = 'missing';
  return problems;
}

/** Home money for one dollar, `month` months after the course starts. */
export function fxAt(input, month) {
  return input.fxToday * (1 + input.fxRise) ** (month / 12);
}

/** The level monthly payment that clears `balance` in `months` payments. */
export function levelPayment(balance, yearlyRate, months) {
  if (balance <= 0) return 0;
  const r = yearlyRate / 12;
  if (r === 0) return balance / months;
  // Preserve the small difference from one when interest is near zero.
  const denominator = -Math.expm1(-months * Math.log1p(r));
  return balance * (r / denominator);
}

/** What is borrowed, what it has grown to by the first payment, and the lender's monthly payment. */
export function buildLoan(input) {
  const { years, yearCost, costRise, covered, rate, termYears, graceMonths, loanCurrency } = input;
  const waitMonths = years * 12 + graceMonths;
  const costs = Array.from({ length: years }, (_, y) => yearCost * (1 + costRise) ** y);
  const totalCostUsd = costs.reduce((a, b) => a + b, 0);
  // Money the student already has is spread over the years in step with the cost.
  const borrowedPart = totalCostUsd > 0 ? Math.max(0, 1 - covered / totalCostUsd) : 0;

  const parts = costs.map((cost, y) => {
    const usd = cost * borrowedPart;
    const amount = loanCurrency === 'home' ? usd * fxAt(input, y * 12) : usd;
    return { year: y + 1, usd, amount, interest: amount * rate * ((waitMonths - y * 12) / 12) };
  });
  const borrowed = parts.reduce((a, p) => a + p.amount, 0);
  const interestBefore = parts.reduce((a, p) => a + p.interest, 0);
  const owed = borrowed + interestBefore;
  const termMonths = termYears * 12;
  return {
    currency: loanCurrency,
    totalCostUsd,
    borrowedUsd: totalCostUsd * borrowedPart,
    parts,
    borrowed,
    interestBefore,
    owed,
    waitMonths,
    termMonths,
    payment: levelPayment(owed, rate, termMonths),
  };
}

/** The part of one month's pay the student would put to the loan, in the loan's currency. */
export function monthlyBudget(input, place, month) {
  const yearsWorked = Math.floor((month - input.years * 12 - 1) / 12);
  if (place === 'us') {
    const usd = (input.usPay * (1 + input.usRise) ** yearsWorked * input.usShare) / 12;
    return input.loanCurrency === 'home' ? usd * fxAt(input, month) : usd;
  }
  const home = (input.homePay * (1 + input.homeRise) ** yearsWorked * input.homeShare) / 12;
  return input.loanCurrency === 'home' ? home : home / fxAt(input, month);
}

/**
 * Follows the loan month by month for someone who works in the US for `workYears` after the course
 * and then goes home. 0 is going straight home. Infinity is staying.
 *
 * Each month they pay the share of pay they chose, and never less than the lender asks. When the
 * share is less than the lender asks, the month is short: the gap is counted, and the loan is still
 * followed as if someone filled it, so the totals stay the lender's own.
 *
 * On going home the lender lowers the payment to fit what is left, unless `input.keepPayment` is true.
 */
export function followLoan(input, workYears, loan = buildLoan(input)) {
  const r = input.rate / 12;
  const lastUsMonth = input.years * 12 + workYears * 12;
  const path = {
    workYears,
    clears: true,
    clearedMonth: null,
    totalPaid: 0,
    shortMonths: 0,
    gapTotal: 0,
    firstShort: null,
    lastShortMonth: null,
    home: null,
    balances: [],
  };
  let balance = loan.owed;
  let payment = loan.payment;
  if (balance <= TINY) return { ...path, clearedMonth: 0, balances: [0] };
  path.balances.push(balance);

  for (let k = 1; k <= loan.termMonths; k++) {
    const month = loan.waitMonths + k;
    const place = month <= lastUsMonth ? 'us' : 'home';

    if (place === 'home' && !path.home) {
      const monthsLeft = loan.termMonths - k + 1;
      if (!input.keepPayment) payment = levelPayment(balance, input.rate, monthsLeft);
      const have = monthlyBudget(input, 'home', month);
      const perUnitOfFirstYearPay = monthlyBudget({ ...input, homePay: 1 }, 'home', month);
      path.home = {
        month,
        balance,
        monthsLeft,
        need: payment,
        have,
        gap: Math.max(0, payment - have),
        // First year home pay that would cover this payment at the chosen share.
        payNeeded: perUnitOfFirstYearPay > 0 ? payment / perUnitOfFirstYearPay : null,
      };
    }

    const have = monthlyBudget(input, place, month);
    const interest = balance * r;
    // The last month can ask for less than the level payment.
    const need = k === loan.termMonths ? balance + interest : Math.min(payment, balance + interest);
    if (have + TINY < need) {
      path.clears = false;
      path.shortMonths++;
      path.gapTotal += need - have;
      path.lastShortMonth = month;
      path.firstShort ??= { month, place, need, have, gap: need - have };
    }
    const paid = Math.min(Math.max(have, need), balance + interest);
    balance = balance + interest - paid;
    path.totalPaid += paid;
    if (balance <= TINY) balance = 0;
    path.balances.push(balance);
    if (balance === 0) {
      path.clearedMonth = month;
      break;
    }
  }
  path.interest = path.totalPaid - loan.borrowed;
  return path;
}

/** Everything the page shows for one set of inputs. Call `checkInputs` first. */
export function compare(input) {
  const problems = checkInputs(input);
  if (Object.keys(problems).length) return { ok: false, problems };

  const loan = buildLoan(input);
  const stay = followLoan(input, Infinity, loan);
  const byWorkYears = Array.from({ length: MAX_WORK_YEARS + 1 }, (_, n) => followLoan(input, n, loan));
  const safe = byWorkYears.find((p) => p.clears);
  return {
    ok: true,
    loan,
    stay,
    goHome: byWorkYears[0],
    byWorkYears,
    /** Fewest whole years of US work after which no month is short. Null when none up to the limit. */
    safeAfterYears: safe ? safe.workYears : null,
    homeCarries: homeCarries(input, loan),
  };
}

/**
 * The size of loan whose lender payment the chosen share of home pay covers in every month.
 * When going straight home clears the loan, that is the whole loan, even if pay would fall short after it is gone.
 */
export function homeCarries(input, loan = buildLoan(input)) {
  if (loan.payment <= 0) return null;
  const discount = 1 / (1 + input.rate / 12);
  let budgetValue = 0;
  let covered = Infinity;
  for (let k = 1; k <= loan.termMonths; k++) {
    const budget = monthlyBudget(input, 'home', loan.waitMonths + k);
    budgetValue += budget * discount ** k;
    // This month fits if the budget covers the level payment or if payments
    // through this month can retire the entire loan.
    covered = Math.min(covered, Math.max(budget / loan.payment, budgetValue / loan.owed));
  }
  const part = followLoan(input, 0, loan).clears ? Math.max(1, covered) : covered;
  return { part, amount: loan.borrowed * part, usd: loan.borrowedUsd * part };
}

/** Calendar month for a month count, when the course starts in September of `startYear`. */
export function calendar(startYear, month) {
  const index = 8 + Math.max(0, month - 1);
  return { year: startYear + Math.floor(index / 12), month: (index % 12) + 1 };
}

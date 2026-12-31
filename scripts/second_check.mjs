// Only maps the reference's cases and fields to the production calculator.
import { createInterface } from 'node:readline';
import { buildLoan, followLoan, monthlyBudget } from '../web/lib/loan.js';

const lines = createInterface({ input: process.stdin, crlfDelay: Infinity });
for await (const line of lines) {
  const c = JSON.parse(line);
  const input = {
    years: c.course_years,
    yearCost: Number(c.yearly_cost),
    costRise: Number(c.cost_growth),
    covered: 0,
    loanCurrency: 'home',
    rate: Number(c.annual_interest),
    termYears: c.term_months / 12,
    graceMonths: c.grace_months,
    fxToday: Number(c.exchange),
    fxRise: Number(c.exchange_growth),
    usPay: Number(c.us_pay),
    usRise: Number(c.us_raise),
    usShare: Number(c.us_share),
    homePay: Number(c.home_pay),
    homeRise: Number(c.home_raise),
    homeShare: Number(c.home_share),
  };
  const loan = buildLoan(input);
  const stay = followLoan(input, Infinity, loan);
  const home = followLoan(input, 0, loan);
  const exit = followLoan(input, c.work_years, loan);
  const firstMonth = loan.waitMonths + 1;
  process.stdout.write(JSON.stringify({
    borrowed: loan.borrowed,
    interest: loan.interestBefore,
    first_due: loan.payment,
    first_home_budget: monthlyBudget(input, 'home', firstMonth),
    first_home_gap: home.firstShort?.month === firstMonth ? home.firstShort.gap : 0,
    first_us_budget: monthlyBudget(input, 'us', firstMonth),
    first_us_gap: stay.firstShort?.month === firstMonth ? stay.firstShort.gap : 0,
    stay_total: stay.totalPaid,
    landing_balance: exit.home?.balance ?? 0,
    landing_due: exit.home?.need ?? 0,
  }) + '\n');
}

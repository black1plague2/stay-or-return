// One live pass through the API part with a made up student: five calls, with a pause between them. Run: node scripts/live_check.mjs
import { subjectsAt, collegeFacts, secondOpinion } from '../web/lib/gradbuddy.js';
import { compare, calendar } from '../web/lib/loan.js';
const wait = () => new Promise((r) => setTimeout(r, 2500));
const where = { collegeId: '104151', collegeState: 'AZ', subjectCode: '14.10' };

const subjects = await subjectsAt(where.collegeId);
console.log('subjects', subjects.length, 'estimates', subjects.filter((s) => s.estimate).length);
await wait();
const facts = await collegeFacts(where);
console.log(facts);
const input = {
  years: facts.years, yearCost: facts.yearCost, costRise: facts.costRise, covered: 20000,
  loanCurrency: 'home', rate: 0.115, termYears: 15, graceMonths: 6, fxToday: 90, fxRise: 0,
  usPay: facts.usPay, usRise: facts.usRise, usShare: 0.2, homePay: 1500000, homeRise: 0.08, homeShare: 0.4,
};
const r = compare(input);
console.log('ours: stay clears', r.stay.clears, calendar(facts.startYear, r.stay.clearedMonth), '| home short by', r.goHome.firstShort?.gap, '| safe after', r.safeAfterYears);
for (const place of ['us', 'home']) {
  await wait();
  const o = await secondOpinion({ input, place, facts, ...where });
  console.log('GradBuddy', place, '|', o.kind, '|', o.title, '|', o.lead, '|', o.url?.slice(0, 50));
}
await wait();
await collegeFacts({ ...where, subjectCode: '99.99' }).catch((e) => console.log('bad subject:', e.kind, '|', e.message));

// Asks the GradBuddy Plan API for ten college and subject pairs, one at a time, and saves every raw answer.
// The student is made up. Makes ten live calls. Run: node scripts/ask_ten_colleges.mjs
// It stops before the first call when saved answers exist. Add --overwrite to replace them.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';

const PAIRS = [
  ['01-northeastern-cs', 167358, '11.07', 'NY'],
  ['02-utdallas-mis', 228787, '52.12', 'NY'],
  ['03-asu-ee', 104151, '14.10', 'NY'],
  ['04-usc-cs', 123961, '11.07', 'NY'],
  ['05-nyu-analytics', 193900, '52.13', 'CA'],
  ['06-purdue-me', 243780, '14.19', 'NY'],
  ['07-buffalo-ie', 196088, '14.35', 'CA'],
  ['08-columbia-or', 190150, '14.37', 'CA'],
  ['09-iit-cs', 145725, '11.07', 'NY'],
  ['10-jhu-public-health', 162928, '51.22', 'NY'],
];
const GOOD = ['school_major', 'school_major_modeled'];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const folder = new URL('../docs/kill-test/', import.meta.url);
const fileFor = (slug) => new URL(`${slug}.json`, folder);
let fails = 0;

if (!process.argv.includes('--overwrite') && PAIRS.some(([slug]) => existsSync(fileFor(slug)))) {
  console.error('Saved answers already exist in docs/kill-test. Nothing was asked and nothing changed. Add --overwrite to replace them.');
  process.exit(1);
}
mkdirSync(folder, { recursive: true });

for (const [slug, college, major, state] of PAIRS) {
  const body = {
    person: {
      college, major, state, degree_type: 'masters', family_income: 25000,
      scholarships: [], show_federal_loans: false, show_private_loans: true,
      loan_offers: [{ provider_name: 'Home bank', rate: 0.115, term_years: 15 }],
      max_dti: 0.5,
    },
  };
  const res = await fetch('https://plan.gradbuddy.io/v1/plan', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'user-agent': 'student-loan-check/1.0' },
    body: JSON.stringify(body), signal: AbortSignal.timeout(40000),
  });
  const text = await res.text();
  let answer; try { answer = JSON.parse(text); } catch { answer = { unreadable: text.slice(0, 500) }; }
  writeFileSync(fileFor(slug), JSON.stringify({ asked: body, status: res.status, answer }, null, 1));
  const s = answer.defaults?.salary, c = answer.defaults?.costs;
  const ok = res.ok && GOOD.includes(s?.basis?.source) && ['reported', 'modeled'].includes(s?.offering);
  if (!ok) fails++;
  console.log([ok ? 'PASS' : 'FAIL', slug, res.status, s?.amount, s?.basis?.source, s?.offering, s?.basis?.data_year, s?.basis?.projected_to_year, 'cost', c?.tuition, c?.room_and_board, c?.other_expenses, 'yrs', c?.years, answer.outcome?.kind, answer.error ?? ''].join(' | '));
  await wait(3000);
}
console.log(`fails: ${fails} of ${PAIRS.length}. ${fails > 3 ? 'STOP' : 'GO'}`);

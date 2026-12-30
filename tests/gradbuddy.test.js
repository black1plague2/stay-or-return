import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { collegeFacts, outsideState, secondOpinion, subjectsAt } from '../web/lib/gradbuddy.js';
import { money, percent, readNumber, shortMoney } from '../web/lib/money.js';

const saved = (name) => JSON.parse(readFileSync(new URL(`../docs/kill-test/${name}.json`, import.meta.url))).answer;
const reply = (status, data, headers = {}) => async () => new Response(typeof data === 'string' ? data : JSON.stringify(data), { status, headers });
const where = { collegeId: 104151, collegeState: 'AZ', subjectCode: '14.10' };
const kind = (k) => (e) => (assert.equal(e.kind, k), true);

test('reads cost, pay and their source from a real saved answer', async () => {
  const f = await collegeFacts(where, { fetcher: reply(200, saved('03-asu-ee')) });
  assert.equal(f.yearCost, 54534);
  assert.equal(f.usPay, 138844);
  assert.equal(f.payFrom, 'college');
  assert.equal(f.startYear, 2027);
  assert.equal((await collegeFacts(where, { fetcher: reply(200, saved('08-columbia-or')) })).payFrom, 'estimate');
  assert.equal((await collegeFacts(where, { fetcher: reply(200, saved('01-northeastern-cs')) })).payFrom, 'average');
});

test('lists only subjects the college files', async () => {
  const majors = [
    { cip_code: '2', name: 'Zoology', offering: 'reported', pay: { amount: 5 } },
    { cip_code: '1', name: 'Art', offering: 'modeled', pay: { amount: 5 } },
    { cip_code: '3', name: 'Law', offering: 'not_offered', pay: { amount: 5 } },
    { cip_code: '4', name: 'No pay', offering: 'reported' },
  ];
  assert.deepEqual((await subjectsAt(1, { fetcher: reply(200, { majors }) })).map((m) => [m.name, m.estimate]), [['Art', true], ['Zoology', false]]);
});

test('every failure has its own name', async () => {
  const facts = (fetcher) => collegeFacts(where, { fetcher });
  await assert.rejects(facts(async () => { throw new TypeError('Failed to fetch'); }), kind('offline'));
  await assert.rejects(facts(reply(429, { error: 'slow down' }, { 'retry-after': '30' })), (e) => e.kind === 'busy' && e.retryAfter === 30);
  await assert.rejects(facts(reply(503, { error: 'x', reason: 'overloaded', retry_after: 5 })), (e) => e.kind === 'busy' && e.retryAfter === 5);
  await assert.rejects(facts(reply(503, { error: 'x', reason: 'solver_timeout' })), kind('slow'));
  await assert.rejects(facts(reply(503, { error: 'loading' })), kind('down'));
  await assert.rejects(facts(reply(400, { error: 'bad college' })), kind('refused'));
  await assert.rejects(facts(reply(404, { error: 'unknown college' })), kind('refused'));
  await assert.rejects(facts(reply(502, '<html>bad gateway</html>')), kind('down'));
  await assert.rejects(facts(reply(200, '<html>not json</html>')), kind('down'));
  await assert.rejects(facts(reply(200, { defaults: { costs: { total: 5 } } })), kind('noanswer'));
});

test('a cancelled call stays a cancel, not a failure to show', async () => {
  const stop = new AbortController();
  stop.abort();
  await assert.rejects(collegeFacts(where, { signal: stop.signal, fetcher: async (_, o) => { o.signal.throwIfAborted(); } }), { name: 'AbortError' });
});

test('second opinion sends home pay in dollars, and only trusts GradBuddy links', async () => {
  const input = { years: 2, yearCost: 60000, costRise: 0.03, covered: 10000, rate: 0.11, termYears: 10, fxToday: 100, usPay: 9, usRise: 0, usShare: 0.2, homePay: 1200000, homeRise: 0.05, homeShare: 0.4 };
  const facts = { yearCost: 60000, tuition: 40000, housing: 15000, other: 5000 };
  let sent;
  let body;
  const answer = (url) => async (_, o) => { body = JSON.parse(o.body); sent = body.person; return reply(200, { explanation: { kind: 'no-plan', title: 'T' }, link: { url } })(); };
  const ask = (url) => secondOpinion({ input, place: 'home', facts, ...where }, { fetcher: answer(url) });
  assert.equal((await ask('https://uat.gradbuddy.io/x')).url, 'https://uat.gradbuddy.io/x');
  assert.equal(body.partner, 'stay-or-return');
  assert.equal(sent.starting_income, 12000);
  assert.equal(sent.max_dti, 0.4);
  assert.equal(sent.parent_contribution, 5000);
  await secondOpinion({ input, place: 'us', facts: null, ...where }, { fetcher: answer('') });
  assert.deepEqual([sent.tuition, sent.room_and_board, sent.other_expenses], [60000, 0, 0]);
  for (const bad of ['https://gradbuddy.io.evil.com/', 'javascript:alert(1)', 'http://gradbuddy.io/', undefined]) assert.equal((await ask(bad)).url, null);
  await assert.rejects(secondOpinion({ input: { ...input, homePay: 0 }, place: 'home', facts, ...where }), kind('noanswer'));
});

test('tuition is always asked for at the outsider price', () => {
  assert.equal(outsideState('NY'), 'CA');
  assert.equal(outsideState('AZ'), 'NY');
});

test('numbers read and write the way people type them', () => {
  assert.equal(readNumber(' ₹12,00,000 '), 1200000);
  assert.equal(readNumber('11.5 %'), 11.5);
  assert.equal(readNumber('-3'), -3);
  for (const odd of ['0,92', '0,925', '₹ 0,1155', '1.234,56', '12,5 %', '', 'abc', '1.2.3', '12k', null, '1e9']) assert.equal(readNumber(odd), null);
  assert.equal(money(1048500, 'INR'), '₹10,48,500');
  assert.equal(money(124744.6), '$124,745');
  assert.equal(shortMoney(117109), '$117K');
  assert.equal(shortMoney(1e12, 'INR'), '₹1 lakh crore');
  assert.equal(percent(0.115), '11.5%');
  assert.equal(money(NaN), 'not known');
});

test('college lookup can run without the newer AbortSignal methods', async (t) => {
  const { any, timeout } = AbortSignal;
  t.after(() => Object.assign(AbortSignal, { any, timeout }));
  Object.assign(AbortSignal, { any: undefined, timeout: undefined });
  const stop = new AbortController();
  const answer = await collegeFacts(where, { signal: stop.signal, fetcher: reply(200, saved('03-asu-ee')) });
  assert.equal(answer.yearCost, 54534);
  stop.abort();
  await assert.rejects(collegeFacts(where, {
    signal: stop.signal,
    fetcher: async (_, options) => options.signal.throwIfAborted(),
  }), { name: 'AbortError' });
});

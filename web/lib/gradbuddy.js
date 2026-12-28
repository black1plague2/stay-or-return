// Talks to the GradBuddy Plan API (https://plan.gradbuddy.io/docs) straight from the browser.
// Nothing about who the student is goes out: this app's name, a college, a subject and figures, never a person's name.
// Every failure comes back as a named state, so the page always has something true to say.

const API = 'https://plan.gradbuddy.io';
// GradBuddy asks apps to say who is calling. It never changes the plan.
const APP_NAME = 'stay-or-return';
const FILED = ['reported', 'modeled'];
const TIMEOUT_MS = 25000;

/** A failure the page knows how to explain. `kind`: offline, slow, busy, down, refused or noanswer. */
export class PlanError extends Error {
  constructor(kind, detail = '', retryAfter = null) {
    super(detail || kind);
    this.name = 'PlanError';
    this.kind = kind;
    this.retryAfter = retryAfter;
  }
}

/** A signal that stops when either one does. Browsers from before 2024 have no AbortSignal.any. */
function either(a, b) {
  if (AbortSignal.any) return AbortSignal.any([a, b]);
  const both = new AbortController();
  for (const s of [a, b]) {
    if (s.aborted) both.abort(s.reason);
    else s.addEventListener('abort', () => both.abort(s.reason), { once: true });
  }
  return both.signal;
}

async function call(path, { body, signal, fetcher = fetch } = {}) {
  const timer = new AbortController();
  const limit = timer.signal;
  const timeout = setTimeout(() => timer.abort(), TIMEOUT_MS);
  let res;
  let data;
  try {
    res = await fetcher(API + path, {
      ...(body && { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }),
      signal: signal ? either(signal, limit) : limit,
    });
    data = await res.json().catch(() => null);
  } catch (error) {
    if (signal?.aborted) throw error; // the page moved on; nothing to show
    throw new PlanError(limit.aborted ? 'slow' : 'offline', String(error?.message ?? ''));
  } finally {
    clearTimeout(timeout);
  }
  if (res.ok && data) return data;
  const wait = Number(res.headers?.get?.('retry-after')) || data?.retry_after || null;
  if (res.status === 429 || data?.reason === 'overloaded') throw new PlanError('busy', data?.error, wait);
  if (data?.reason === 'solver_timeout') throw new PlanError('slow', data.error, wait);
  if (res.status >= 400 && res.status < 500) throw new PlanError('refused', data?.error);
  throw new PlanError('down', data?.error, wait);
}

/** Master's subjects this college really files, by name. Left out: subjects priced on a US average. */
export async function subjectsAt(collegeId, options) {
  const data = await call(`/v1/colleges/${encodeURIComponent(collegeId)}/majors?degree_type=masters`, options);
  return (data.majors ?? [])
    .filter((m) => FILED.includes(m.offering) && m.pay?.amount > 0)
    .map((m) => ({ code: m.cip_code, name: m.name, pay: m.pay.amount, estimate: m.offering === 'modeled' }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** The API wants a US home state to price tuition. Any state but the college's own gives the outsider price. */
export const outsideState = (collegeState) => (collegeState === 'NY' ? 'CA' : 'NY');

/** Yearly cost and first year pay for one subject at one college. */
export async function collegeFacts({ collegeId, collegeState, subjectCode }, options) {
  const answer = await call('/v1/plan', {
    ...options,
    body: {
      partner: APP_NAME,
      person: {
        college: String(collegeId), major: subjectCode, degree_type: 'masters', state: outsideState(collegeState),
        // Needed by the API to guess US grants. The empty scholarships list switches that guess off.
        family_income: 0, scholarships: [],
        show_federal_loans: false,
        loan_offers: [{ provider_name: 'Home lender', rate: 0.1, term_years: 15 }],
      },
    },
  });
  const costs = answer.defaults?.costs;
  const salary = answer.defaults?.salary;
  if (!(costs?.total > 0) || !(salary?.amount > 0)) throw new PlanError('noanswer');
  const { source, data_year: dataYear, projected_to_year: payYear } = salary.basis ?? {};
  return {
    collegeName: answer.context?.college_name,
    subjectName: salary.major,
    years: costs.years,
    yearCost: costs.total,
    tuition: costs.tuition,
    housing: costs.room_and_board,
    other: costs.other_expenses,
    costRise: costs.growth_rate,
    usPay: salary.amount,
    usRise: answer.person?.income_appreciation ?? 0.03,
    payFrom: source === 'school_major' ? 'college' : source === 'school_major_modeled' ? 'estimate' : 'average',
    dataYear: dataYear ?? null,
    payYear: payYear ?? null,
    startYear: payYear ? payYear - costs.years : null,
    leftAfterLiving: answer.payment_limit?.practical_share ?? null,
    livingArea: answer.payment_limit?.living_metro ?? null,
    notes: answer.defaults.notes ?? [],
  };
}

/**
 * GradBuddy's own answer to the same question, with a link that opens it on their site.
 * `place` is "us" or "home". They work in dollars, so home pay goes over at today's exchange rate.
 */
export async function secondOpinion({ input, place, collegeId, collegeState, subjectCode, facts }, options) {
  const pay = place === 'us' ? input.usPay : input.homePay / input.fxToday;
  const share = place === 'us' ? input.usShare : input.homeShare;
  if (!(pay > 0) || !(share > 0)) throw new PlanError('noanswer');
  const costShare = facts ? input.yearCost / facts.yearCost : 1;
  const answer = await call('/v1/plan', {
    ...options,
    body: {
      partner: APP_NAME,
      person: {
        college: String(collegeId), major: subjectCode, degree_type: 'masters', state: outsideState(collegeState),
        family_income: 0, scholarships: [],
        graduation_time: input.years, tuition_increase_rate: input.costRise,
        // Without a split from GradBuddy, the student's own yearly cost goes over as one figure.
        tuition: round(facts ? facts.tuition * costShare : input.yearCost),
        room_and_board: round(facts ? facts.housing * costShare : 0),
        other_expenses: round(facts ? facts.other * costShare : 0),
        parent_contribution: round(input.covered / input.years),
        starting_income: round(pay), income_appreciation: place === 'us' ? input.usRise : input.homeRise,
        show_federal_loans: false,
        loan_offers: [{ provider_name: 'Home lender', rate: input.rate, term_years: input.termYears }],
        // Sending our own share also switches off the US living budget, which would be wrong for someone at home.
        max_dti: share,
      },
    },
  });
  const { kind, title, lead } = answer.explanation ?? {};
  if (!kind || !title) throw new PlanError('noanswer');
  return { kind, title, lead: lead ?? '', url: safeLink(answer.link?.url) };
}

const round = (n) => Math.round(n * 100) / 100;

/** Only ever send the student to GradBuddy's own site. */
function safeLink(url) {
  try {
    const { protocol, hostname } = new URL(url);
    return protocol === 'https:' && (hostname === 'gradbuddy.io' || hostname.endsWith('.gradbuddy.io')) ? url : null;
  } catch {
    return null;
  }
}

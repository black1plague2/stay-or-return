// The page. It reads what the student typed, asks lib/loan.js for every sum, and writes the answers.
// Text from the API or the student is only ever placed with textContent.

import { compare, checkInputs, calendar, fxAt, monthlyBudget, LIMITS, MAX_WORK_YEARS } from './lib/loan.js';
import { subjectsAt, collegeFacts, secondOpinion, PlanError } from './lib/gradbuddy.js';
import { CURRENCIES, money, shortMoney, borrowedEquivalent, percent, parseNumberEntry } from './lib/money.js';
import { resultAmounts, resultSummary } from './lib/result-summary.js';
import { wireFamilySheet } from './family-sheet.js';

const $ = (id) => document.getElementById(id);
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const plain = new Intl.NumberFormat('en-US', { maximumFractionDigits: 4 });
const USUAL_YEARS = 1; // US work permission after a degree: usually up to 12 months,
const MOST_YEARS = 3; // and up to 24 more for some science and engineering degrees.

function el(tag, className = '', text = '') {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}
const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const span = (months) => {
  const parts = [];
  if (months >= 12) parts.push(count(Math.floor(months / 12), 'year'));
  if (months % 12) parts.push(count(months % 12, 'month'));
  return parts.join(' and ');
};

// ---------------------------------------------------------------------------------------------
// The example student. College figures were read from GradBuddy on 23 Dec 2026 and are built in,
// so the page opens with no network call.

const EXAMPLE = {
  college: { id: '104151', name: 'Arizona State University Campus Immersion', city: 'Tempe', state: 'AZ', alias: 'ASU Tempe' },
  subject: { code: '14.10', name: 'Electrical, Electronics and Communications Engineering', estimate: false },
  facts: {
    collegeName: 'Arizona State University Campus Immersion',
    subjectName: 'Electrical, Electronics and Communications Engineering',
    years: 2, yearCost: 54534, tuition: 30336, housing: 18422, other: 5776, costRise: 0.033,
    usPay: 138844, usRise: 0.03, payFrom: 'college', dataYear: 2022, payYear: 2029, startYear: 2027,
    leftAfterLiving: 0.486, livingArea: 'Phoenix, Mesa and Chandler', notes: [],
  },
  text: { rate: '11.5', termYears: '15', graceMonths: '6', covered: '20 000', fxToday: '90', homePay: '15,00,000', homeRise: '8' },
  currency: 'INR',
  homeShare: 0.4,
};

const FIELDS = [
  { name: 'years', box: 'collegeFields', label: 'Length of the course', post: 'years', college: true },
  { name: 'yearCost', box: 'collegeFields', label: 'Cost of the first year', pre: '$', college: true },
  { name: 'costRise', box: 'collegeFields', label: 'Cost rises each year by', post: '%', pct: true, college: true },
  { name: 'usPay', box: 'collegeFields', label: 'First year pay in the US, for a year', pre: '$', college: true },
  { name: 'usRise', box: 'collegeFields', label: 'US pay rises each year by', post: '%', pct: true, college: true },
  { name: 'rate', box: 'lenderFields', label: 'Interest rate for a year', post: '%', pct: true },
  { name: 'termYears', box: 'lenderFields', label: 'Years to repay', post: 'years' },
  { name: 'graceMonths', box: 'lenderFields', label: 'Months after the course before the first payment', post: 'months' },
  { name: 'covered', box: 'ownFieldsA', label: 'Money you already have for the whole course', pre: '$', hint: 'In US dollars. Count savings, family help and scholarships together.' },
  { name: 'fxToday', box: 'ownFieldsB', label: 'One US dollar in your home currency today', cur: true, hint: 'Type the rate you see today. It is yours to set.' },
  { name: 'homePay', box: 'ownFieldsB', label: 'Pay you expect at home, for a year', cur: true, hint: 'Before tax, in your home currency.' },
  { name: 'homeRise', box: 'ownFieldsB', label: 'Home pay rises each year by', post: '%', pct: true },
];
const FIELD = Object.fromEntries(FIELDS.map((f) => [f.name, f]));

const FAILS = {
  offline: ['GradBuddy could not be reached.', 'Check your internet connection, then try again.'],
  slow: ['GradBuddy took too long to answer.', 'Nothing is wrong with your figures. Try again in a moment.'],
  busy: ['GradBuddy is busy right now.', 'Too many questions reached it at once. Wait a little, then try again.'],
  down: ['GradBuddy is not answering right now.', 'The fault is on its side, not yours.'],
  refused: ['GradBuddy did not accept this question.', 'It may not know this college or subject.'],
  noanswer: ['GradBuddy has no cost or pay figure for this.', 'It answered, but without the figures this page needs.'],
};

// ---------------------------------------------------------------------------------------------
// State

const state = {
  mode: 'example',
  college: null,
  subject: null,
  subjects: [],
  facts: null,
  own: new Set(), // college figures the student typed over
  text: {},
  currency: '',
  loanCurrency: 'home',
  usShare: 0.2,
  homeShare: 0.4,
  fxRise: 0,
  work: 1,
  workMoved: false, // until the student moves the slider it stands on the answer
  keepPayment: false,
  problems: {},
  good: null, // the last complete result
  lookup: null, // what the college lookup has to say
  opinion: { us: null, home: null },
};

let colleges = null;
let collegesRequest;
let flight = null; // the one call to GradBuddy that may be running
const subjectCache = new Map();
const factsCache = new Map();
const opinionCache = new Map();
const inputs = {};

// ---------------------------------------------------------------------------------------------
// Building the form

function buildFields() {
  for (const f of FIELDS) {
    const id = `f-${f.name}`;
    const wrap = el('div', 'field');
    wrap.dataset.field = f.name;
    const label = el('label', '', f.label);
    label.htmlFor = id;
    const box = el('div', 'field__box');
    if (f.pre || f.cur) {
      const pre = el('span', 'field__pre', f.pre ?? '');
      if (f.cur) pre.dataset.cur = '';
      box.append(pre);
    }
    const input = el('input');
    Object.assign(input, { type: 'text', id, inputMode: 'decimal', autocomplete: 'off', spellcheck: false });
    input.setAttribute('aria-describedby', `${id}-hint ${id}-err`);
    box.append(input);
    if (f.post) box.append(el('span', 'field__post', f.post));
    const hint = el('p', 'field__hint', f.hint ?? '');
    hint.id = `${id}-hint`;
    const err = el('p', 'field__err');
    err.id = `${id}-err`;
    err.setAttribute('aria-live', 'polite');
    wrap.append(label, box);
    if (f.college) wrap.append(el('p', 'tag'));
    const choices = el('div', 'field__choices');
    choices.hidden = true;
    for (const index of [0, 1]) {
      const button = el('button', 'btn btn--line');
      button.type = 'button';
      button.addEventListener('click', () => {
        const value = parseNumberEntry(input.value)?.choices?.[index];
        if (value === undefined) return;
        setText(f.name, unambiguousText(String(value)));
        update();
        input.focus({ preventScroll: true });
      });
      choices.append(button);
    }
    wrap.append(hint, err, choices);
    $(f.box).append(wrap);
    inputs[f.name] = input;

    input.addEventListener('input', () => {
      if (state.text[f.name] !== input.value) markOwnPlan();
      state.text[f.name] = input.value;
      if (f.college) state.own.add(f.name);
      update();
    });
  }

  const currency = $('currency');
  currency.append(new Option('Choose your currency', ''));
  for (const c of CURRENCIES) currency.append(new Option(`${c.code}  ${c.name}`, c.code));
  currency.addEventListener('change', () => {
    if (state.currency === currency.value) return;
    markOwnPlan();
    state.currency = currency.value;
    setText('fxToday', '');
    setText('homePay', '');
    paintCurrency();
    update();
  });

  for (const radio of document.querySelectorAll('input[name="loanCurrency"]')) {
    radio.addEventListener('change', () => {
      if (radio.checked && state.loanCurrency !== radio.value) {
        markOwnPlan();
        state.loanCurrency = radio.value;
        update();
      }
    });
  }

  const axis = $('axis');
  const cols = $('cols');
  for (let n = 0; n <= MAX_WORK_YEARS; n++) {
    const tick = el('li', '', String(n));
    tick.style.setProperty('--n', n);
    axis.append(tick);
    const col = el('div', 'col');
    col.style.setProperty('--n', n);
    col.append(el('i', 'stem'), el('i', 'dot dot--need'), el('i', 'dot dot--have'), el('i', 'dot dot--done'));
    cols.append(col);
  }
}

function setText(name, value) {
  state.text[name] = value;
  inputs[name].value = value;
}

function paintCurrency() {
  const code = state.currency;
  for (const pre of document.querySelectorAll('[data-cur]')) pre.textContent = code || '';
  $('loanCurHome').textContent = code ? `Your home currency, ${code}` : 'Your home currency';
}

// ---------------------------------------------------------------------------------------------
// Reading and checking what was typed

function readInput() {
  const input = { loanCurrency: state.loanCurrency, usShare: state.usShare, homeShare: state.homeShare, fxRise: state.fxRise, keepPayment: state.keepPayment };
  const typos = {};
  const ambiguities = {};
  for (const f of FIELDS) {
    const text = state.text[f.name] ?? '';
    const entry = parseNumberEntry(text);
    if (entry?.choices) {
      typos[f.name] = 'ambiguous';
      ambiguities[f.name] = entry.choices;
    } else if (entry) {
      input[f.name] = f.pct ? entry.value / 100 : entry.value;
    } else if (text.trim()) {
      typos[f.name] = 'text';
    }
  }
  return { input, typos, ambiguities };
}

function why(name, reason, amounts) {
  const f = FIELD[name];
  const limit = LIMITS[name];
  const show = (n) => (f.pct ? `${plain.format(n * 100)}%` : plain.format(n));
  if (amounts) return `Did you mean ${plain.format(amounts[0])} or ${plain.format(amounts[1])}? Choose the amount below.`;
  if (reason === 'text') return 'Use digits, with a point for decimals, for example 11.5.';
  if (reason === 'whole') return 'Use a whole number, with no decimal point.';
  if (reason === 'low') return name === 'fxToday' ? 'This must be more than zero.' : `This cannot be less than ${show(limit.min)}.`;
  if (reason === 'high') return `This is more than the page can work with. The most is ${show(limit.max)}.`;
  return 'A number is needed here.';
}

function nextSeptember() {
  const now = new Date();
  return now.getMonth() >= 8 ? now.getFullYear() + 1 : now.getFullYear();
}

function update() {
  const { input, typos, ambiguities } = readInput();
  const problems = { ...checkInputs(input), ...typos };
  if (!state.currency) problems.currency = 'missing';
  state.problems = problems;
  const ok = Object.keys(problems).length === 0 && !state.lookup?.busy;
  if (ok) {
    const out = compare(input);
    if (out.ok) {
      state.good = {
        input, out, cur: state.currency, facts: state.facts, own: new Set(state.own),
        college: state.college, subject: state.subject, startYear: state.facts?.startYear ?? nextSeptember(), example: state.mode === 'example',
      };
      if (!state.workMoved) state.work = out.safeAfterYears ?? MOST_YEARS;
    }
  }
  paintFields(problems, ambiguities);
  document.body.classList.toggle('is-empty', !state.good);
  document.body.classList.toggle('is-stale', Boolean(state.good) && !ok);
  $('makeFamilySheet').disabled = !ok || !state.good;
  $('collegeChosen').textContent = state.college?.name ?? '';
  $('collegeChosen').hidden = !state.college;
  paintNotice(ok, problems);
  if (state.good) paintResult(state.good);
  else paintEmpty();
  paintAsk();
  paintStub();
}

// ---------------------------------------------------------------------------------------------
// Form paint: errors, source tags, hints

function unambiguousText(text) {
  return parseNumberEntry(text)?.choices ? `${text}0` : text;
}

function factText(name) {
  const value = state.facts?.[name];
  if (typeof value !== 'number') return '';
  const number = FIELD[name].pct ? Number((value * 100).toFixed(4)) : value;
  return unambiguousText(plain.format(number).replaceAll(',', ' '));
}

const PAY_FROM = {
  college: 'graduates of this college',
  estimate: 'estimate for this college',
  average: 'US average, not this college',
};

function tagText(name) {
  const facts = state.facts;
  if (name === 'usPay') return `GradBuddy, ${PAY_FROM[facts.payFrom] ?? 'this college'}`;
  if (name === 'yearCost') return 'GradBuddy, price for students from outside the state';
  if (name === 'years') return 'GradBuddy, this college';
  return 'GradBuddy, its yearly rise';
}

function paintFields(problems, ambiguities) {
  for (const f of FIELDS) {
    const wrap = inputs[f.name].closest('.field');
    const reason = problems[f.name];
    const text = (state.text[f.name] ?? '').trim();
    const bad = Boolean(reason) && (text !== '' || reason !== 'missing');
    wrap.classList.toggle('is-bad', bad);
    const amounts = ambiguities[f.name];
    const error = wrap.querySelector('.field__err');
    const message = bad ? why(f.name, reason, amounts) : '';
    if (error.textContent !== message) error.textContent = message;
    const choices = wrap.querySelector('.field__choices');
    choices.hidden = !amounts;
    if (amounts) {
      for (const [index, button] of [...choices.children].entries()) {
        button.textContent = `Use ${plain.format(amounts[index])}`;
        button.setAttribute('aria-label', `Use ${plain.format(amounts[index])} for ${f.label}`);
      }
    }
    if (bad) inputs[f.name].setAttribute('aria-invalid', 'true');
    else inputs[f.name].removeAttribute('aria-invalid');

    if (!f.college) continue;
    const tag = wrap.querySelector('.tag');
    const own = state.own.has(f.name);
    tag.className = `tag${own ? ' is-own' : state.facts ? '' : ' is-none'}`;
    tag.replaceChildren();
    if (own) {
      tag.append('Your figure');
      if (state.facts) {
        const back = el('button', '', "Use GradBuddy's");
        back.type = 'button';
        back.addEventListener('click', () => {
          setText(f.name, factText(f.name));
          state.own.delete(f.name);
          update();
        });
        tag.append(back);
      }
    } else if (state.facts) {
      tag.append(tagText(f.name));
    } else {
      tag.append('Not filled yet');
    }
    if (f.name === 'yearCost') {
      const facts = state.facts;
      wrap.querySelector('.field__hint').textContent = facts && !own
        ? `Tuition ${money(facts.tuition)}, housing ${money(facts.housing)}, other costs ${money(facts.other)}.`
        : 'Tuition, housing and other costs together, in US dollars.';
    }
    if (f.name === 'usPay') {
      const facts = state.facts;
      wrap.querySelector('.field__hint').textContent = facts && !own && facts.dataYear && facts.payYear
        ? `Pay data from ${facts.dataYear}, moved forward to ${facts.payYear}.`
        : 'Before tax, in US dollars.';
    }
  }
}

function focusField(name) {
  const target = name === 'currency' ? $('currency') : name === 'college' ? $('college') : inputs[name];
  target?.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  target?.focus({ preventScroll: true });
}

let noticeSignature = '';
function paintNotice(ok, problems) {
  const notice = $('notice');
  const busy = state.lookup?.busy;
  const signature = JSON.stringify([ok, Boolean(busy), Boolean(state.good), state.mode, state.good?.example, Object.keys(problems)]);
  if (signature === noticeSignature) return;
  noticeSignature = signature;
  const status = $('noticeAnnounce');
  const jump = $('noticeJump');
  jump.hidden = true;
  notice.classList.remove('has-jump');
  if (ok && !busy) {
    notice.hidden = true;
    status.textContent = '';
    return;
  }
  notice.hidden = false;
  const list = $('noticeList');
  list.replaceChildren();
  if (busy) {
    status.textContent = $('noticeText').textContent = state.good
      ? 'Looking up the college at GradBuddy. The results below are from the figures before.'
      : 'Looking up the college at GradBuddy. This often takes 1 to 3 seconds.';
    return;
  }
  $('noticeText').textContent = state.good
    ? state.good.example && state.mode === 'own'
      ? 'These results still show the example. To see your plan, check these figures.'
      : 'These results are from your last complete figures. To bring them up to date, check:'
    : 'Nothing is worked out yet. Still needed:';
  const names = Object.keys(problems);
  const collegeNames = FIELDS.filter((f) => f.college).map((f) => f.name);
  const allCollegeEmpty = !state.facts && collegeNames.every((n) => problems[n] === 'missing');
  const chips = [];
  if (allCollegeEmpty) chips.push(['college', 'College and subject']);
  for (const f of FIELDS) {
    if (!names.includes(f.name) || (allCollegeEmpty && f.college)) continue;
    chips.push([f.name, f.label]);
  }
  if (problems.currency) chips.push(['currency', 'Home currency']);
  jump.textContent = `${count(chips.length, 'item')} still needed. Go to your figures`;
  jump.hidden = false;
  notice.classList.add('has-jump');
  status.textContent = `${$('noticeText').textContent} ${chips.map(([, label]) => label).join(', ')}.`;
  for (const [name, label] of chips) {
    const item = el('li');
    const chip = el('button', 'chip', label);
    chip.type = 'button';
    chip.addEventListener('click', () => focusField(name));
    item.append(chip);
    list.append(item);
  }
}

// ---------------------------------------------------------------------------------------------
// Results

function ledger(dl, rows) {
  dl.replaceChildren(...rows.filter(Boolean).map(([label, value, note]) => {
    const row = el('div');
    row.append(el('dt', '', label), el('dd', 'v', value));
    if (note) row.append(el('dd', 'n', note));
    return row;
  }));
}

const BRIDGE = 'work in the US first, then go home';

function paintEmpty() {
  $('lede').textContent = 'Fill in your figures below to see the same loan two ways.';
  for (const side of ['stay', 'return']) {
    $(`${side}Verdict`).textContent = 'Waiting for your figures';
    $(`${side}Sub`).textContent = '';
    $(`${side}Line`).textContent = '';
  }
  $('needBig').textContent = '?';
  $('bridgeText').textContent = BRIDGE;
  $('needText').textContent = 'years of US work before home pay covers every payment. This appears once your figures are complete.';
  $('distanceLine').textContent = '';
  $('needBasis').textContent = '';
  $('needLine').setAttribute('d', '');
  $('haveLine').setAttribute('d', '');
  $('cols').hidden = true;
  $('endNeed').hidden = true;
  $('endHave').hidden = true;
  $('safeMark').hidden = true;
  $('dim').hidden = true;
  $('tip').hidden = true;
  $('cursor').hidden = true;
  $('chartEmpty').hidden = false;
  $('chartEmpty').textContent = 'The picture appears here once your figures are complete.';
  $('chartAlt').textContent = 'Chart of US work years. Nothing is drawn yet.';
  for (const tick of $('axis').children) tick.className = '';
  $('workLabel').textContent = 'Years of US work before going home';
  $('work').setAttribute('aria-valuetext', 'Not worked out yet');
  $('sumsStart').textContent = 'The course starts in September.';
  paintSources(null);
  paintSliders(null);
}

function paintResult(g) {
  const { input, out, cur, facts } = g;
  const { loan, stay, goHome, byWorkYears, safeAfterYears: safe } = out;
  const summary = resultSummary(g);
  const amounts = resultAmounts(summary);
  const homeLoan = input.loanCurrency === 'home';
  const loanCode = summary.code;
  const otherCode = homeLoan ? 'USD' : cur;
  const L = (v) => money(v, loanCode);
  const Ls = (v) => shortMoney(v, loanCode);
  // The same money in the other currency, at the student's rate for that month.
  const flip = (v, month = 0) => (homeLoan ? v / fxAt(input, month) : v * fxAt(input, month));
  const O = (v, month) => money(flip(v, month), otherCode);
  const Os = (v, month) => shortMoney(flip(v, month), otherCode);
  const monthText = (c) => `${MONTHS[c.month - 1]} ${c.year}`;
  const when = (month) => monthText(calendar(g.startYear, month));
  const { noLoan } = summary;
  const first = loan.waitMonths + 1;
  const last = loan.waitMonths + loan.termMonths;
  const usPct = percent(input.usShare, 2);
  const homePct = percent(input.homeShare, 0);

  // Share of a full month's pay that the lender's payment takes at the first payment.
  const fullUs = monthlyBudget({ ...input, usShare: 1 }, 'us', first);
  const fullHome = monthlyBudget({ ...input, homeShare: 1 }, 'home', first);
  const takeUs = fullUs > 0 ? loan.payment / fullUs : null;
  const takeHome = fullHome > 0 ? loan.payment / fullHome : null;

  // Lede
  const who = g.college && g.subject
    ? `${facts?.collegeName ?? g.college.name}, ${facts?.subjectName ?? g.subject.name}. `
    : 'Your own cost and pay figures. ';
  $('lede').textContent = noLoan
    ? `${who}The whole cost of ${shortMoney(loan.totalCostUsd)} is covered by what you already have.`
    : `${who}A loan of ${amounts.borrowed} (about ${borrowedEquivalent(loan, cur, input.fxToday)}) at ${percent(input.rate, 2)} over ${count(input.termYears, 'year')}. First payment ${monthText(summary.firstPayment)}.`;

  // The two verdicts
  const verdict = (path, gap, payName, pct) => {
    if (noLoan) return ['No loan needed', 'What you already have covers the whole cost.', 'No loan'];
    if (path.kind === 'paid') {
      return [
        `Paid off by ${monthText(path.date)}`,
        `${pct} of ${payName} covers every payment.`,
        `Paid off ${monthText(path.date)}`,
      ];
    }
    return [
      path.kind === 'shortFirst' ? `Short by ${gap} a month at first` : `First gap is ${gap} in ${monthText(path.date)}`,
      `${pct} of ${payName} is less than the lender asks in ${path.shortMonths} of ${path.termMonths} months.`,
      `Gap of ${shortMoney(path.gap, loanCode)}`,
    ];
  };
  const [stayV, staySub, stayShort] = verdict(summary.stay, amounts.stayGap, 'US pay', usPct);
  const [homeV, homeSub, homeShort] = verdict(summary.return, amounts.returnGap, 'home pay', homePct);
  $('stayVerdict').textContent = stayV;
  const usMonths = stay.clearedMonth - input.years * 12;
  $('staySub').textContent = !noLoan && stay.clears ? `${staySub} That takes ${span(usMonths)} of US work after the degree.` : staySub;
  $('returnVerdict').textContent = homeV;
  $('returnSub').textContent = homeSub;
  const asks = (take, payName) => (noLoan ? '' : `The lender asks ${amounts.payment} a month (about ${O(loan.payment, first)}). ${take === null ? `There is no ${payName} to set against it.` : `That is ${percent(take)} of ${payName} at the first payment.`}`);
  $('stayLine').textContent = asks(takeUs, 'US pay');
  $('returnLine').textContent = asks(takeHome, 'home pay');

  // Ledgers
  const rowsFor = (path, take, payName, pct) => {
    if (noLoan) return [['Loan', 'None', `What you already have covers the whole cost of ${money(loan.totalCostUsd)}.`]];
    const early = last - path.clearedMonth;
    return [
      ['Lender asks each month', amounts.payment, `About ${O(loan.payment, first)} at your rate. First payment ${when(first)}.`],
      [`Share of ${payName} it takes`, take === null ? 'No pay' : percent(take), `At the first payment. You put ${pct} of ${payName} to the loan.`],
      !path.clears && ['Months that are short', `${path.shortMonths} of ${loan.termMonths}`, `First gap ${L(path.firstShort.gap)}, in ${when(path.firstShort.month)}. All gaps together come to ${Ls(path.gapTotal)}.${path.lastShortMonth < last ? ` From ${when(path.lastShortMonth + 1)} the share covers the payment.` : ' The gap lasts to the end of the loan.'}`],
      ['Last payment', when(path.clearedMonth), path.clears
        ? (early > 0 ? `${span(early)} before the lender's last month, because your share pays extra.` : "The lender's last month.")
        : 'If every gap is filled from somewhere else.'],
      ['Total repaid', Ls(path.totalPaid), `About ${Os(path.totalPaid)} at today's rate. ${Ls(path.interest)} of it is interest.`],
    ];
  };
  const stayRows = rowsFor(stay, takeUs, 'US pay', usPct);
  const homeRows = rowsFor(goHome, takeHome, 'home pay', homePct);
  const carries = out.homeCarries;
  if (!noLoan && goHome.home) {
    if (goHome.home.gap > 0 && goHome.home.payNeeded) {
      homeRows.splice(2, 0, ['Home pay needed to cover it', `${money(goHome.home.payNeeded, cur)} a year`, `First year pay, with ${homePct} of it going to the loan. You typed ${money(input.homePay, cur)}.`]);
    }
    homeRows.splice(2, 0, ['Gap each month at first', goHome.home.gap > 0 ? L(goHome.home.gap) : 'None',
      `${L(goHome.home.have)} from home pay against ${L(goHome.home.need)} asked.`]);
  }
  if (!noLoan && carries) {
    const inOther = homeLoan ? shortMoney(carries.usd) : Os(carries.amount);
    homeRows.push(carries.part >= 1
      ? ['Home pay alone can cover', 'This whole loan', 'Your share of home pay covers every payment.']
      : ['Home pay alone can cover', Ls(carries.amount), `About ${inOther}, which is ${percent(carries.part, 0)} of the ${Ls(loan.borrowed)} borrowed. With a loan of this size, your share of home pay covers the lender's payment in every month.`]);
  }
  ledger($('stayLedger'), stayRows);
  ledger($('returnLedger'), homeRows);

  // The distance
  const stayShortToo = !noLoan && !stay.clears;
  let big;
  let needText;
  let line;
  if (noLoan) {
    big = '0';
    needText = 'years of US work needed. There is no loan.';
    line = 'With no loan, US work permission does not change the answer.';
  } else if (safe === 0) {
    big = '0';
    needText = 'years of US work needed. Your share of home pay covers every payment from the first one.';
    line = stayShortToo
      ? 'The share of US pay leaves a gap on the Stay path.'
      : 'With these figures the loan does not depend on US work permission.';
  } else if (safe === null) {
    big = `${MAX_WORK_YEARS}+`;
    needText = `No number of years up to ${MAX_WORK_YEARS} is enough with these figures.`;
    line = stayShortToo
      ? 'The share of US pay is less than the lender asks, so more years of US work do not close the gap.'
      : `That is more than the ${USUAL_YEARS} to ${MOST_YEARS} years of US work permission usually given after a degree.`;
  } else {
    big = String(safe);
    needText = summary.repaidBeforeReturn
      ? `${safe === 1 ? 'year' : 'years'} of US work, enough to repay the whole loan before going home.`
      : `${safe === 1 ? 'year' : 'years'} of US work before your share of home pay covers every payment.`;
    if (safe <= USUAL_YEARS) line = 'That fits inside the 12 months of US work permission usually given after a degree.';
    else if (safe <= MOST_YEARS) line = 'That is more than the usual 12 months. It fits only where the 24 more months for some science and engineering degrees apply.';
    else line = `That is ${count(safe - MOST_YEARS, 'year')} more than the longest US work permission usually given after a degree.`;
  }
  $('needBig').textContent = big;
  $('bridgeText').textContent = safe > 0 ? `work ${count(safe, 'year')} in the US first, then go home` : BRIDGE;
  $('needText').textContent = needText;
  if (summary.laterGap) line += ' With these figures a longer stay can leave a gap again. Move the slider to see it.';
  $('distanceLine').textContent = line;
  $('needBasis').textContent = noLoan ? '' : `Counted with ${usPct} of US pay, ${homePct} of home pay, and a lender who ${input.keepPayment ? 'keeps the same payment' : 'lowers the payment to fit what is left'} when you go home.`;

  // Chart
  const points = byWorkYears.map((p) => (p.home ? { need: p.home.need, have: p.home.have } : null));
  const top = Math.max(0, ...points.filter(Boolean).flatMap((p) => [p.need, p.have])) * 1.02 || 1;
  const y = (v) => Math.min(100, (v / top) * 100);
  const cols = $('cols');
  cols.hidden = noLoan;
  const d = { need: '', have: '' };
  points.forEach((pt, n) => {
    const col = cols.children[n];
    col.classList.toggle('is-done', !pt);
    if (!pt) return;
    const [lo, hi] = [Math.min(pt.need, pt.have), Math.max(pt.need, pt.have)];
    col.classList.toggle('is-over', pt.have >= pt.need);
    col.children[0].style.bottom = `${y(lo)}%`;
    col.children[0].style.height = `${y(hi) - y(lo)}%`;
    col.children[1].style.bottom = `${y(pt.need)}%`;
    col.children[2].style.bottom = `${y(pt.have)}%`;
    for (const key of ['need', 'have']) d[key] += `${d[key] ? 'L' : 'M'}${n * 10} ${(100 - y(pt[key])).toFixed(2)} `;
  });
  $('needLine').setAttribute('d', noLoan ? '' : d.need.trim());
  $('haveLine').setAttribute('d', noLoan ? '' : d.have.trim());
  // Name each line at its end, where there is room and the moving label is not in the way.
  const lastAt = points.map(Boolean).lastIndexOf(true);
  const end = points[lastAt];
  const showEnds = !noLoan && lastAt > 0 && lastAt <= 6 && state.work < lastAt;
  for (const [id, key, other, text] of [['endNeed', 'need', 'have', 'lender asks'], ['endHave', 'have', 'need', 'home pay gives']]) {
    const tag = $(id);
    tag.hidden = !showEnds;
    if (!showEnds) continue;
    tag.textContent = `${text} ${Ls(end[key])}`;
    tag.style.setProperty('--n', lastAt);
    tag.style.bottom = `${y(end[key])}%`;
    const close = Math.abs(y(end.need) - y(end.have)) < 12;
    tag.style.transform = `translateY(${close ? (end[key] > end[other] || (end[key] === end[other] && key === 'have') ? 0 : 100) : 50}%)`;
  }
  $('chartEmpty').hidden = !noLoan;
  $('chartEmpty').textContent = noLoan ? 'There is no loan, so there is nothing to show.' : '';

  const safeMark = $('safeMark');
  safeMark.hidden = noLoan || safe === null;
  if (safe !== null) safeMark.style.setProperty('--n', safe);
  const dim = $('dim');
  dim.hidden = noLoan || (safe !== null && safe <= MOST_YEARS);
  dim.classList.toggle('is-open', safe === null);
  dim.style.setProperty('--w', safe === null ? MAX_WORK_YEARS - MOST_YEARS : safe - MOST_YEARS);
  $('dimText').textContent = dim.hidden ? '' : safe === null ? `more than ${MAX_WORK_YEARS} years` : `${count(safe - MOST_YEARS, 'year')} more`;

  const n = state.work;
  const path = byWorkYears[n];
  const pt = points[n];
  const tip = $('tip');
  tip.hidden = noLoan;
  $('cursor').hidden = noLoan;
  $('cursor').style.setProperty('--n', n);
  tip.classList.toggle('is-done', !pt);
  $('tipNeed').textContent = pt ? `lender asks ${Ls(pt.need)}` : '';
  $('tipHave').textContent = pt ? `home pay gives ${Ls(pt.have)}` : '';
  if (!pt) $('tipNeed').textContent = 'repaid in the US';
  [...$('axis').children].forEach((tick, i) => {
    tick.className = `${i === n ? 'is-on' : ''}${!noLoan && i === safe ? ' is-safe' : ''}`;
  });

  // Readout for the chosen number of years
  const cells = [];
  let label;
  let result;
  let foot = '';
  const goIn = when((input.years + n) * 12 + 1);
  const workThenHome = `Work ${count(n, 'year')} in the US, then go home in ${goIn}`;
  if (noLoan) {
    label = n === 0 ? `Go home straight after the degree in ${goIn}` : workThenHome;
    result = 'There is no loan, so no month is short on any path.';
  } else if (!path.home) {
    label = workThenHome;
    result = `The loan is repaid in the US by ${when(path.clearedMonth)}, before you go home.`;
    foot = `Total repaid ${Ls(path.totalPaid)} (about ${Os(path.totalPaid)} at today's rate).`;
  } else {
    const h = path.home;
    label = n === 0
      ? `Go home straight after the degree, with the first payment in ${when(h.month)}`
      : workThenHome;
    cells.push(
      ['Left to repay by then', Ls(h.balance), `About ${Os(h.balance, h.month)} at your rate.`],
      ['The lender then asks', `${L(h.need)} a month`, input.keepPayment ? 'The same payment as before.' : `Spread over the ${count(h.monthsLeft, 'month')} that remain.`],
      [`${homePct} of home pay gives`, `${L(h.have)} a month`, h.gap > 0 ? `Short by ${L(h.gap)} a month.` : 'Enough for the payment.'],
    );
    if (path.clears) result = 'No month is short on this path. Pay covers every payment, in the US and at home.';
    else if (h.gap > 0) result = `When you go home the payment is ${L(h.gap)} a month more than your share of home pay. ${count(path.shortMonths, 'month is', 'months are')} short on this path.`;
    else result = `${count(path.shortMonths, 'month is', 'months are')} short on this path. The first is ${when(path.firstShort.month)}, while ${path.firstShort.place === 'us' ? 'in the US' : 'at home'}.`;
    foot = `Last payment ${when(path.clearedMonth)}${path.clears ? '' : ', if every gap is filled'}. Total repaid ${Ls(path.totalPaid)} (about ${Os(path.totalPaid)} at today's rate).`;
  }
  $('workLabel').textContent = label;
  ledger($('readoutCells'), cells);
  $('readoutResult').textContent = result;
  $('readoutFoot').textContent = foot;
  $('work').setAttribute('aria-valuetext', `${count(n, 'year')}. ${result}`);
  $('chartAlt').textContent = `Chart. For each number of US work years from 0 to ${MAX_WORK_YEARS} it shows what the lender asks each month after going home, and your share of home pay. ${big} ${needText}`;

  $('sumsStart').textContent = `The course starts in September ${g.startYear}.`;
  paintSources(g);
  paintSliders(g);

  // Summary stub and the polite announcement
  $('stubStay').textContent = stayShort;
  $('stubReturn').textContent = homeShort;
  $('stubNeed').textContent = noLoan ? 'None' : safe === null ? `More than ${MAX_WORK_YEARS} years` : count(safe, 'year');
  const phoneVerdict = (path) => noLoan ? 'No loan' : path.kind === 'paid' ? monthText(path.date) : 'Pay gap';
  $('stubStayPhone').textContent = phoneVerdict(summary.stay);
  $('stubReturnPhone').textContent = phoneVerdict(summary.return);
  $('stubNeedPhone').textContent = safe === null ? `None by ${MAX_WORK_YEARS}` : count(safe, 'year');
  if (!$('makeFamilySheet').disabled) announceResult(`Stay. ${stayV}. Return. ${homeV}. US work needed. ${big} ${needText}`);
}

function paintSliders(g) {
  $('usShare').value = Math.round(state.usShare * 100);
  $('homeShare').value = Math.round(state.homeShare * 100);
  $('keepPayment').checked = state.keepPayment;
  $('fxRise').value = state.fxRise * 100;
  $('work').value = state.work;
  $('usShareOut').textContent = percent(state.usShare, 2);
  $('usShare').setAttribute('aria-valuetext', $('usShareOut').textContent);
  $('homeShareOut').textContent = percent(state.homeShare, 0);
  $('fxOut').textContent = state.fxRise === 0 ? 'No change' : `${percent(state.fxRise)} a year`;
  $('fxRise').setAttribute('aria-valuetext', $('fxOut').textContent);

  const left = state.facts?.leftAfterLiving;
  const mark = $('livingMark');
  mark.hidden = !(left > 0 && left <= 1);
  if (!mark.hidden) mark.style.setProperty('--at', left);
  const area = state.facts?.livingArea ? ` in ${state.facts.livingArea}` : '';
  if (typeof left === 'number' && left <= 0) $('livingNote').textContent = `You choose this share. GradBuddy estimates that nothing is left of this pay after tax and basic living${area}.`;
  else $('livingNote').textContent = mark.hidden
    ? 'You choose this share. GradBuddy gave no estimate of living costs here.'
    : `The dotted mark at ${percent(left)} is GradBuddy's estimate of what is left after tax and basic living${area}.`;

  const cur = state.currency;
  const rate = (v) => `${new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(v)} ${cur}`;
  if (!g || !cur) $('fxNote').textContent = '';
  else if (state.fxRise === 0) $('fxNote').textContent = `${rate(fxAt(g.input, 0))} for one dollar in every year.`;
  else $('fxNote').textContent = `${rate(fxAt(g.input, 0))} for one dollar today, ${rate(fxAt(g.input, 60))} in five years, ${rate(fxAt(g.input, 120))} in ten.`;
}

function paintSources(g) {
  const facts = g?.facts ?? state.facts;
  const own = g?.own ?? state.own;
  const typed = (names) => names.some((n) => own.has(n));
  if (!facts) {
    $('srcCost').textContent = 'From GradBuddy for the college you pick: tuition at the price for students from outside the state, housing and other costs, and a yearly rise. Until then, or if you type over them, the figures are yours.';
    $('srcPay').textContent = 'From GradBuddy, which reads the US College Scorecard. The pay is for graduates who received US federal aid, which most foreign students cannot get. Until you pick a college, or if you type over it, the figure is yours.';
    $('srcLiving').textContent = "GradBuddy's estimate for the area around the college, shown as a mark on the US share slider.";
    $('staySrc').textContent = 'US pay: your figure.';
  } else {
    const where = facts.collegeName ?? 'this college';
    $('srcCost').textContent = `${typed(['years', 'yearCost', 'costRise']) ? 'Partly your own figures. The rest is from' : 'From'} GradBuddy for ${where}: tuition at the price for students from outside the state, housing and other costs, rising ${percent(facts.costRise)} a year.`;
    const basis = { college: 'reported for graduates of this college in this subject', estimate: 'an estimate for this college, because the public figure is hidden', average: 'a US average, not a figure for this college' }[facts.payFrom] ?? 'from GradBuddy';
    const years = facts.dataYear && facts.payYear ? ` The data is from ${facts.dataYear}, moved forward to ${facts.payYear}.` : '';
    const payText = `GradBuddy, from the US College Scorecard: ${basis}. It counts graduates who received US federal aid, which most foreign students cannot get.${years}`;
    $('srcPay').textContent = own.has('usPay') ? `Your figure. GradBuddy's own figure was ${money(facts.usPay)}.` : payText;
    $('srcLiving').textContent = facts.leftAfterLiving > 0
      ? `GradBuddy estimates that ${percent(facts.leftAfterLiving)} of pay is left after tax and basic living${facts.livingArea ? ` in ${facts.livingArea}` : ''}. It is the dotted mark on the US share slider.`
      : typeof facts.leftAfterLiving === 'number'
        ? `GradBuddy estimates that nothing is left of this pay after tax and basic living${facts.livingArea ? ` in ${facts.livingArea}` : ''}.`
        : 'GradBuddy gave no estimate for the area around this college.';
    $('staySrc').textContent = own.has('usPay')
      ? 'US pay: your figure.'
      : `US pay: GradBuddy, ${PAY_FROM[facts.payFrom] ?? 'this college'}. It counts graduates who received US federal aid, which most foreign students cannot get.${years}`;
  }
  $('returnSrc').textContent = 'Home pay and the exchange rate: your figures. GradBuddy has no pay figure for other countries.';
}

let resultTimer;
function announceResult(text) {
  clearTimeout(resultTimer);
  resultTimer = setTimeout(() => {
    const status = $('resultAnnounce');
    if (!$('makeFamilySheet').disabled && status.textContent !== text) status.textContent = text;
  }, 900);
}

let heroAway = false;
function paintStub() {
  const show = heroAway && Boolean(state.good);
  $('stub').hidden = !show;
  document.body.classList.toggle('has-stub', show);
}

// ---------------------------------------------------------------------------------------------
// GradBuddy: one call at a time, only on a pick or a click

function cancelFlight() {
  flight?.abort();
  flight = null;
}
function begin() {
  cancelFlight();
  flight = new AbortController();
  return flight;
}
function end(controller) {
  if (flight === controller) flight = null;
}

function failText(error, collegeOnly = false) {
  const kind = error instanceof PlanError && FAILS[error.kind] ? error.kind : 'down';
  const more = collegeOnly && kind === 'refused' ? 'It may not know this college.' : FAILS[kind][1];
  return { kind, text: FAILS[kind][0], more, wait: Number(error?.retryAfter) > 0 ? Math.ceil(Number(error.retryAfter)) : 0 };
}

/** Holds a retry button shut for the seconds GradBuddy asked for. */
function coolDown(button, seconds, label) {
  clearInterval(button.timer);
  if (!(seconds > 0)) {
    button.disabled = false;
    button.textContent = label;
    return;
  }
  let left = Math.min(seconds, 120);
  const tick = () => {
    button.disabled = left > 0;
    button.textContent = left > 0 ? `Try again in ${count(left, 'second')}` : label;
    if (left-- <= 0) clearInterval(button.timer);
  };
  tick();
  button.timer = setInterval(tick, 1000);
}

function setLookup(lookup) {
  state.lookup = lookup;
  const box = $('lookup');
  box.hidden = !lookup;
  if (!lookup) return;
  box.classList.toggle('is-busy', Boolean(lookup.busy));
  $('lookupText').textContent = lookup.text;
  $('lookupMore').textContent = lookup.more ?? '';
  const retry = $('lookupRetry');
  retry.hidden = !lookup.retry;
  retry.onclick = lookup.retry ?? null;
  coolDown(retry, lookup.wait ?? 0, 'Try again');
  $('lookupManual').hidden = !lookup.manual;
}

function fillSubjects(placeholder, list = [], chosen = '') {
  const select = $('subject');
  select.replaceChildren(new Option(placeholder, ''));
  for (const s of list) select.append(new Option(s.estimate ? `${s.name} (estimate)` : s.name, s.code));
  if (state.mode === 'example' && state.college?.id === EXAMPLE.college.id && list.length === 1) {
    select.append(new Option('Load every subject at this college', 'load'));
  }
  select.value = chosen;
  select.disabled = list.length === 0;
}

function pickCollege(college) {
  markOwnPlan();
  cancelFlight(); // an older answer must never land under the new college, even when this one is already known
  state.college = college;
  state.subject = null;
  state.subjects = [];
  state.facts = null;
  $('college').value = college.name;
  for (const f of FIELDS) if (f.college && !state.own.has(f.name)) setText(f.name, '');
  loadSubjects();
}

async function loadSubjects() {
  const college = state.college;
  const cached = subjectCache.get(college.id);
  if (cached) return gotSubjects(cached);
  const controller = begin();
  fillSubjects('Looking up the subjects');
  setLookup({ busy: true, text: `Asking GradBuddy which subjects ${college.name} has pay figures for.`, more: 'This often takes 1 to 3 seconds.' });
  update();
  try {
    const list = await subjectsAt(college.id, { signal: controller.signal });
    if (controller.signal.aborted) return;
    subjectCache.set(college.id, list);
    gotSubjects(list);
  } catch (error) {
    if (controller.signal.aborted) return;
    fillSubjects('The subjects did not load');
    setLookup({ ...failText(error, true), retry: loadSubjects, manual: true });
    update();
  } finally {
    end(controller);
    paintAsk();
  }
}

function gotSubjects(list) {
  state.subjects = list;
  if (list.length === 0) {
    fillSubjects('No subject with pay figures');
    setLookup({ text: `GradBuddy has no pay figures for any master's subject at ${state.college.name}.`, more: 'Pick another college, or type the cost and US pay yourself.', manual: true });
  } else {
    fillSubjects(`Pick a subject (${list.length} listed)`, list);
    setLookup(null);
  }
  update();
}

function pickSubject(code) {
  markOwnPlan();
  cancelFlight();
  if (code === 'load') {
    subjectCache.delete(state.college.id);
    state.subject = null;
    state.facts = null;
    for (const f of FIELDS) if (f.college && !state.own.has(f.name)) setText(f.name, '');
    return loadSubjects();
  }
  state.subject = state.subjects.find((s) => s.code === code) ?? null;
  state.facts = null;
  for (const f of FIELDS) if (f.college && !state.own.has(f.name)) setText(f.name, '');
  if (!state.subject) {
    setLookup(null);
    return update();
  }
  return loadFacts();
}

async function loadFacts() {
  const { college, subject } = state;
  const key = `${college.id}|${subject.code}`;
  const cached = factsCache.get(key);
  if (cached) return gotFacts(cached);
  const controller = begin();
  setLookup({ busy: true, text: `Asking GradBuddy for the cost and pay for ${subject.name}.`, more: 'This often takes 1 to 3 seconds.' });
  update();
  try {
    const facts = await collegeFacts({ collegeId: college.id, collegeState: college.state, subjectCode: subject.code }, { signal: controller.signal });
    if (controller.signal.aborted) return;
    factsCache.set(key, facts);
    gotFacts(facts);
  } catch (error) {
    if (controller.signal.aborted) return;
    setLookup({ ...failText(error), retry: loadFacts, manual: true });
    update();
  } finally {
    end(controller);
    paintAsk();
  }
}

function gotFacts(facts) {
  state.facts = facts;
  for (const f of FIELDS) if (f.college && !state.own.has(f.name)) setText(f.name, factText(f.name));
  const left = facts.leftAfterLiving;
  state.usShare = left > 0 && left < 0.2 ? left : 0.2;
  setLookup(null);
  update();
}

// Second opinion
const opinionKey = (place, g) => JSON.stringify([place, g.college?.id, g.subject?.code, g.input]);

async function ask(place) {
  const g = state.good;
  if (!g || flight || $('makeFamilySheet').disabled || !g.college || !g.subject) return;
  const key = opinionKey(place, g);
  const cached = opinionCache.get(key);
  if (cached) {
    state.opinion[place] = { status: 'done', key, data: cached };
    return paintAsk();
  }
  const controller = begin();
  state.opinion[place] = { status: 'busy', key };
  paintAsk();
  try {
    const data = await secondOpinion({
      input: g.input, place, collegeId: g.college.id, collegeState: g.college.state, subjectCode: g.subject.code, facts: g.facts,
    }, { signal: controller.signal });
    if (controller.signal.aborted) return;
    opinionCache.set(key, data);
    state.opinion[place] = { status: 'done', key, data };
  } catch (error) {
    if (controller.signal.aborted) {
      state.opinion[place] = null;
      return;
    }
    state.opinion[place] = { status: 'error', key, ...failText(error) };
    if (error instanceof PlanError && error.kind === 'noanswer') {
      state.opinion[place].more = 'It needs pay above zero and a share above zero for this side, and it could not make a plan from these figures.';
    }
  } finally {
    end(controller);
    paintAsk();
  }
}

function paintAsk() {
  const g = state.good;
  const stale = document.body.classList.contains('is-stale');
  for (const place of ['us', 'home']) {
    const box = $(place === 'us' ? 'askUs' : 'askHome');
    const button = box.querySelector('button[data-ask]');
    const out = box.querySelector('.ask__out');
    const opinion = state.opinion[place];
    const named = Boolean(g?.college && g?.subject);
    const noLoan = g && !(g.out.loan.payment > 0);
    button.disabled = !g || !named || stale || noLoan || Boolean(flight);
    // Rebuild only when something changed, so a running countdown is left alone.
    const sig = JSON.stringify([Boolean(g), named, opinion?.status, opinion?.key, Boolean(g && opinion && opinion.key !== opinionKey(place, g)), Boolean(flight)]);
    if (out.dataset.sig === sig) continue;
    out.dataset.sig = sig;
    out.replaceChildren();
    if (!g) continue;
    if (!named) {
      out.append(el('p', '', 'GradBuddy answers for a named college and subject. Pick both in your figures to ask.'));
      continue;
    }
    if (!opinion) continue;
    if (opinion.status === 'busy') {
      out.append(el('p', 'ask__by', 'Asking GradBuddy'), el('p', '', 'This often takes 1 to 3 seconds.'));
    } else if (opinion.status === 'error') {
      out.append(el('p', 'ask__title', opinion.text), el('p', '', opinion.more));
      const retry = el('button', 'btn btn--line', 'Try again');
      retry.type = 'button';
      retry.addEventListener('click', () => ask(place));
      out.append(retry);
      if (opinion.wait && !opinion.waited) {
        opinion.waited = true;
        opinion.until = Date.now() + opinion.wait * 1000;
      }
      const left = opinion.until ? Math.ceil((opinion.until - Date.now()) / 1000) : 0;
      coolDown(retry, left, 'Try again');
      if (flight) retry.disabled = true;
    } else {
      const { title, lead, url } = opinion.data;
      out.append(el('p', 'ask__by', 'GradBuddy says'), el('p', 'ask__title', title));
      if (lead) out.append(el('p', '', lead));
      if (opinion.key !== opinionKey(place, g)) out.append(el('p', 'ask__old', 'This answer was for earlier figures. Ask again to bring it up to date.'));
      out.append(el('p', '', 'GradBuddy works in dollars and counts the first payment earlier, so its years can differ slightly from the ones here.'));
      if (url) {
        const link = el('a', '', 'Open this plan at GradBuddy');
        link.href = url;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        const p = el('p');
        p.append(link);
        out.append(p);
        if (new URL(url).hostname === 'uat.gradbuddy.io') out.append(el('p', '', "This link opens on GradBuddy's test site."));
      }
    }
  }
}

// ---------------------------------------------------------------------------------------------
// College search

function loadColleges() {
  if (colleges) return Promise.resolve(colleges);
  collegesRequest ??= fetch('data/colleges.json').then(async (res) => {
    if (!res.ok) return null;
    const data = await res.json();
    colleges = data.colleges.map(([id, name, city, st, alias]) => ({
      id, name, city, state: st, alias, hay: `${name} ${alias} ${city} ${st}`.toLowerCase(), low: name.toLowerCase(),
    }));
    return colleges;
  }).catch(() => null).finally(() => { collegesRequest = null; });
  return collegesRequest;
}

function searchColleges(query) {
  const q = query.trim().toLowerCase();
  const words = q.split(/\s+/).filter(Boolean);
  const found = [];
  for (const c of colleges) {
    if (!words.every((w) => c.hay.includes(w))) continue;
    const exact = c.low === q || c.low === `${q} university` || c.low === `university of ${q}` || c.low === `${q} college` || (c.low.startsWith(q) && c.low.endsWith('main campus'));
    const rank = exact ? 0 : c.low.startsWith(q) || c.alias.toLowerCase() === q ? 1 : words.every((w) => c.low.includes(w)) ? 2 : 3;
    found.push([rank, c]);
  }
  found.sort((a, b) => a[0] - b[0] || a[1].name.localeCompare(b[1].name));
  return found.map(([, c]) => c);
}

function setUpCollegeSearch() {
  const input = $('college');
  const list = $('collegeList');
  let options = [];
  let active = -1;
  let request = 0;
  let searchTimer;
  const status = $('announce');
  const say = (text) => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => { status.textContent = text; }, 250);
  };

  const close = () => {
    request++;
    clearTimeout(searchTimer);
    status.textContent = '';
    list.hidden = true;
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
    active = -1;
  };
  const note = (text, announcement = text) => {
    options = [];
    const item = el('li', 'is-none', text);
    item.setAttribute('role', 'presentation');
    list.replaceChildren(item);
    say(announcement);
    list.hidden = false;
    input.setAttribute('aria-expanded', 'true');
  };
  const mark = (index) => {
    active = index;
    [...list.querySelectorAll('[role="option"]')].forEach((item, i) => {
      item.setAttribute('aria-selected', String(i === active));
      if (i === active) item.scrollIntoView({ block: 'nearest' });
    });
    if (active >= 0) input.setAttribute('aria-activedescendant', `college-${active}`);
    else input.removeAttribute('aria-activedescendant');
  };
  const choose = (college) => {
    close();
    pickCollege(college);
  };
  const open = async () => {
    const query = input.value;
    if (query.trim().length < 2) return close();
    close();
    const version = request;
    if (!colleges) note('Loading the list of colleges.');
    const loaded = await loadColleges();
    if (version !== request || input.value !== query) return undefined;
    if (!loaded) return note('The list of colleges did not load. Check your connection and type again.');
    const all = searchColleges(query);
    if (all.length === 0) return note('No college in the list matches. Check the spelling or try the city. You can also type the cost and US pay yourself below.', 'No college matches.');
    options = all.slice(0, 8);
    list.replaceChildren(...options.map((c, i) => {
      const item = el('li', '', c.name);
      item.id = `college-${i}`;
      item.setAttribute('role', 'option');
      item.setAttribute('aria-selected', 'false');
      const also = c.alias.split('|').map((a) => a.trim()).filter(Boolean).slice(0, 2).join(', ');
      item.append(el('small', '', `${c.city}, ${c.state}${also ? `. Also called ${also}` : ''}`));
      item.addEventListener('click', () => choose(c));
      return item;
    }));
    if (all.length > options.length) {
      const more = el('li', 'is-none', `${all.length - options.length} more. Keep typing to narrow the list.`);
      more.setAttribute('role', 'presentation');
      list.append(more);
    }
    const shown = all.length > options.length ? ` Showing the first ${options.length}.` : '';
    say(`${count(all.length, 'college matches', 'colleges match')}.${shown} Use the up and down arrows to choose.`);
    list.hidden = false;
    input.setAttribute('aria-expanded', 'true');
    mark(-1);
    return undefined;
  };

  input.addEventListener('focus', () => { loadColleges(); });
  input.addEventListener('input', open);
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') return close();
    if (list.hidden && event.key === 'ArrowDown') {
      event.preventDefault();
      return void open();
    }
    if (list.hidden || options.length === 0) return undefined;
    if (event.key === 'ArrowDown') { event.preventDefault(); mark((active + 1) % options.length); }
    else if (event.key === 'ArrowUp') { event.preventDefault(); mark((active - 1 + options.length) % options.length); }
    else if (event.key === 'Enter') { event.preventDefault(); choose(options[Math.max(active, 0)]); }
    return undefined;
  });
  list.addEventListener('pointerdown', (event) => event.preventDefault()); // keep focus in the field
  input.addEventListener('blur', () => {
    close();
    if (state.college) input.value = state.college.name;
  });
}

// ---------------------------------------------------------------------------------------------
// Starting points

function resetCommon() {
  cancelFlight();
  state.own.clear();
  state.loanCurrency = 'home';
  state.usShare = 0.2;
  state.fxRise = 0;
  state.keepPayment = false;
  state.work = 1;
  state.workMoved = false;
  state.good = null;
  state.opinion = { us: null, home: null };
  setLookup(null);
  document.querySelector('input[name="loanCurrency"][value="home"]').checked = true;
}

function loadExample() {
  resetCommon();
  state.mode = 'example';
  state.college = EXAMPLE.college;
  state.subject = EXAMPLE.subject;
  state.subjects = [EXAMPLE.subject];
  state.facts = EXAMPLE.facts;
  state.currency = EXAMPLE.currency;
  state.homeShare = EXAMPLE.homeShare;
  const left = EXAMPLE.facts.leftAfterLiving;
  state.usShare = left > 0 && left < 0.2 ? left : 0.2;
  for (const f of FIELDS) setText(f.name, f.college ? factText(f.name) : EXAMPLE.text[f.name]);
  $('college').value = EXAMPLE.college.name;
  $('currency').value = EXAMPLE.currency;
  fillSubjects('Pick a subject', state.subjects, EXAMPLE.subject.code);
  $('flagText').textContent = 'Example student, made up figures';
  $('startOwn').hidden = false;
  $('backExample').hidden = true;
  $('figuresIntro').textContent = 'These are the example student\'s made up figures. The exchange rate of 90 is not today\'s rate. Change any figure to see both outcomes move, or start with your own.';
  paintCurrency();
  update();
}

function paintOwnMode(intro) {
  state.mode = 'own';
  $('flagText').textContent = 'Your own figures';
  $('startOwn').hidden = true;
  $('backExample').hidden = false;
  $('figuresIntro').textContent = intro;
}

function markOwnPlan() {
  if (state.mode === 'example') {
    paintOwnMode('Your plan started with the example figures. Replace them with your lender’s offer and the pay and exchange rate you expect.');
  }
}

function startOwn() {
  resetCommon();
  state.college = null;
  state.subject = null;
  state.subjects = [];
  state.facts = null;
  state.currency = '';
  state.homeShare = 0.4;
  for (const f of FIELDS) setText(f.name, '');
  $('college').value = '';
  $('currency').value = '';
  fillSubjects('Pick a college first');
  paintOwnMode('Take these from your lender’s offer and your own plans. Your name is never asked for, and nothing is stored.');
  paintCurrency();
  update();
  focusField('college');
}

// ---------------------------------------------------------------------------------------------
// Wiring

function wire() {
  const makeSheet = $('makeFamilySheet');
  wireFamilySheet(makeSheet, $('familySheet'), () => makeSheet.disabled ? null : state.good);
  $('startOwn').addEventListener('click', startOwn);
  $('backExample').addEventListener('click', () => {
    loadExample();
    $('title').focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
  });
  const theme = $('theme');
  const deviceTheme = matchMedia('(prefers-color-scheme: dark)');
  const root = document.documentElement;
  const isDark = () => root.dataset.theme ? root.dataset.theme === 'dark' : deviceTheme.matches;
  const reportTheme = () => theme.setAttribute('aria-pressed', String(isDark()));
  reportTheme();
  deviceTheme.addEventListener?.('change', reportTheme);
  theme.addEventListener('click', () => {
    root.dataset.theme = isDark() ? 'light' : 'dark';
    reportTheme();
  });
  $('subject').addEventListener('change', (event) => pickSubject(event.target.value));
  $('lookupManual').addEventListener('click', () => focusField(FIELDS.find((f) => f.college && !(state.text[f.name] ?? '').trim())?.name ?? 'yearCost'));
  $('form').addEventListener('submit', (event) => event.preventDefault());

  $('usShare').addEventListener('input', (event) => { markOwnPlan(); state.usShare = Number(event.target.value) / 100; update(); });
  $('homeShare').addEventListener('input', (event) => { markOwnPlan(); state.homeShare = Number(event.target.value) / 100; update(); });
  $('fxRise').addEventListener('input', (event) => { markOwnPlan(); state.fxRise = Number(event.target.value) / 100; update(); });
  $('work').addEventListener('input', (event) => { markOwnPlan(); state.work = Number(event.target.value); state.workMoved = true; update(); });
  $('keepPayment').addEventListener('change', (event) => { markOwnPlan(); state.keepPayment = event.target.checked; update(); });
  $('plot').addEventListener('click', (event) => {
    markOwnPlan();
    state.workMoved = true;
    const box = $('plot').getBoundingClientRect();
    state.work = Math.max(0, Math.min(MAX_WORK_YEARS, Math.round(((event.clientX - box.left) / box.width) * MAX_WORK_YEARS)));
    update();
  });
  for (const button of document.querySelectorAll('button[data-ask]')) {
    button.addEventListener('click', () => ask(button.dataset.ask));
  }

  new IntersectionObserver(([entry]) => {
    heroAway = !entry.isIntersecting;
    paintStub();
  }).observe($('diptych'));
}

buildFields();
setUpCollegeSearch();
wire();
loadExample();

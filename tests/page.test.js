import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { setTimeout as wait } from 'node:timers/promises';
import { familyCopy } from '../web/family-copy.js';
import { familySheetText } from '../web/family-sheet.js';
import { compare } from '../web/lib/loan.js';
import { money, shortMoney } from '../web/lib/money.js';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const html = read('web/index.html');

// Only the DOM operations this static page uses. Layout and print are browser checks.
class Element {
  constructor(tag, attrs = {}) {
    this.tag = tag;
    this.attrs = attrs;
    this.id = attrs.id ?? '';
    this.className = attrs.class ?? '';
    this.hidden = 'hidden' in attrs;
    this.disabled = 'disabled' in attrs;
    this.value = attrs.value ?? '';
    this.children = [];
    this.textContent = '';
    this.style = { setProperty(name, value) { this[name] = value; } };
    this.dataset = {};
    if ('data-family' in attrs) this.dataset.family = attrs['data-family'];
    if ('data-ask' in attrs) this.dataset.ask = attrs['data-ask'];
    this.events = {};
  }
  get classList() {
    const classes = new Set(this.className.split(/\s+/).filter(Boolean));
    const write = () => { this.className = [...classes].join(' '); };
    return {
      contains: (name) => classes.has(name),
      add: (name) => { classes.add(name); write(); },
      remove: (name) => { classes.delete(name); write(); },
      toggle: (name, on = !classes.has(name)) => {
        if (on) classes.add(name);
        else classes.delete(name);
        write();
      },
    };
  }
  append(...nodes) {
    for (const node of nodes) {
      if (typeof node === 'string') this.textContent += node;
      else { node.parent = this; this.children.push(node); }
    }
  }
  replaceChildren(...nodes) {
    this.children = [];
    this.textContent = '';
    this.append(...nodes);
  }
  matches(selector) {
    if (selector.startsWith('#')) return this.id === selector.slice(1);
    if (selector.startsWith('.')) return this.classList.contains(selector.slice(1));
    const [tag] = selector.split('[');
    return (!tag || this.tag === tag) && [...selector.matchAll(/\[([\w-]+)(?:="([^"]*)")?\]/g)].every(([, key, value]) =>
      value === undefined ? key in this.attrs || (key === 'data-cur' && 'cur' in this.dataset) : this.attrs[key] === value);
  }
  querySelectorAll(selector) {
    return this.children.flatMap((child) => [...(child.matches(selector) ? [child] : []), ...child.querySelectorAll(selector)]);
  }
  querySelector(selector) { return this.querySelectorAll(selector)[0]; }
  closest(selector) { return this.matches(selector) ? this : this.parent?.closest(selector); }
  setAttribute(name, value) { this.attrs[name] = value; }
  removeAttribute(name) { delete this.attrs[name]; }
  addEventListener(name, handler) { this.events[name] = handler; }
  fire(name, details = {}) { return this.events[name]?.({ target: this, preventDefault() {}, ...details }); }
  focus() { this.focused = true; }
  scrollIntoView() {}
  showModal() { this.open = true; }
  close() { this.open = false; this.fire('close'); }
}

function documentForPage() {
  const root = new Element('root');
  const stack = [root];
  for (const [, end, tag, attrs] of html.replace(/<!--[\s\S]*?-->/g, '').matchAll(/<(\/?)([a-z][\w-]*)([^>]*)>/gi)) {
    if (end) { stack.pop(); continue; }
    const node = new Element(tag, Object.fromEntries([...attrs.matchAll(/([\w-]+)(?:="([^"]*)")?/g)]
      .map(([, name, value]) => [name, value ?? ''])));
    stack.at(-1).append(node);
    if (!['meta', 'link', 'input', 'br'].includes(tag) && !attrs.endsWith('/')) stack.push(node);
  }
  root.body = root.querySelector('body');
  root.documentElement = root.querySelector('html');
  root.createElement = (tag) => new Element(tag);
  root.getElementById = (id) => root.querySelector(`#${id}`);
  return root;
}

test('the live page and family sheet show the same results in five loan states', async (t) => {
  const document = documentForPage();
  const names = ['document', 'window', 'Option', 'matchMedia', 'IntersectionObserver', 'fetch'];
  const original = Object.fromEntries(names.map((name) => [name, globalThis[name]]));
  t.after(() => Object.assign(globalThis, original));
  let prints = 0;
  const fetched = [];
  let allowSavedAnswer = false;
  Object.assign(globalThis, {
    document,
    window: { scrollTo() {}, print() { prints++; } },
    Option: function (text, value) { return new Element('option', { text, value }); },
    matchMedia: () => ({ matches: false }),
    IntersectionObserver: class { observe() {} },
    fetch: async (url) => {
      fetched.push(url);
      if (allowSavedAnswer && url === 'https://plan.gradbuddy.io/v1/plan') {
        return Response.json(JSON.parse(read('docs/kill-test/03-asu-ee.json')).answer);
      }
      assert.equal(url, 'data/colleges.json');
      return new Response(read('web/data/colleges.json'));
    },
  });
  await import('../web/ui.js');
  const $ = (id) => document.getElementById(id);
  const dialog = $('familySheet');
  const sheet = (key) => dialog.querySelector(`[data-family="${key}"]`);
  assert.equal($('theme').attrs['aria-pressed'], 'false');
  $('theme').fire('click');
  assert.equal($('theme').attrs['aria-pressed'], 'true');
  $('theme').fire('click');
  assert.equal($('theme').attrs['aria-pressed'], 'false');
  const field = (id, value) => {
    $(id).value = value;
    $(id).fire('input');
  };
  const own = (name, value) => field(`f-${name}`, value);
  const setLoan = (value) => {
    const radio = document.querySelector(`input[name="loanCurrency"][value="${value}"]`);
    radio.checked = true;
    radio.fire('change');
  };
  const verify = (title, expected) => {
    t.diagnostic(title);
    const make = $('makeFamilySheet');
    assert.equal(make.disabled, false);
    make.fire('click');
    assert.equal(dialog.open, true);
    assert.equal(dialog.lang, 'en');
    assert.equal(sheet('borrowed').textContent, expected.borrowed);
    assert.equal(sheet('payment').textContent, expected.payment);
    assert.equal(sheet('workYears').textContent, expected.work);
    assert.equal(sheet('example').textContent, expected.example ? 'Example student, made up figures' : '');
    if (expected.other) {
      assert.equal(sheet('borrowedOther').textContent, expected.other);
      assert.ok($('lede').textContent.includes(expected.other.replace('About ', 'about ')));
    }
    if (expected.borrowed === '₹0') {
      assert.equal(sheet('borrowedOther').hidden, true);
      assert.equal($('stayVerdict').textContent, 'No loan needed');
      assert.equal($('returnVerdict').textContent, 'No loan needed');
      assert.equal(sheet('terms').hidden, true);
    } else {
      assert.ok($('lede').textContent.includes(sheet('borrowed').textContent));
      assert.ok($('stayLine').textContent.includes(sheet('payment').textContent));
      assert.equal($('stayLedger').children[0].children[1].textContent, sheet('payment').textContent);
      assert.equal($('returnLedger').children[0].children[1].textContent, sheet('payment').textContent);
    }
    for (const place of ['stay', 'return']) {
      const line = sheet(`${place}Verdict`).textContent.replace(/\.$/, '');
      const longMonth = line.replace(/(January|February|March|April|June|July|August|September|October|November|December)(?= \d{4})/g, (m) => m.slice(0, 3));
      assert.equal(longMonth, $(`${place}Verdict`).textContent);
    }
    assert.equal($('needBig').textContent, expected.big);
    const language = dialog.querySelector('[data-family-language]');
    assert.equal(language.lang, 'hi');
    language.fire('click');
    assert.equal(dialog.lang, 'hi');
    if (expected.example) assert.match(sheet('example').textContent, /[\u0900-\u097f]/);
    else assert.equal(sheet('example').hidden, true);
    assert.equal(sheet('payment').textContent, expected.payment);
    assert.equal(sheet('borrowed').textContent.replace('लाख', 'lakh').replace('करोड़', 'crore'), expected.borrowed);
    for (const node of dialog.querySelectorAll('[data-family]')) {
      assert.equal(typeof node.textContent, 'string');
      assert.doesNotMatch(node.textContent, /undefined|null|NaN|\{\w+\}/);
      if (!node.hidden) assert.ok(node.textContent.trim());
    }
    language.fire('click');
    sheet('print').fire('click');
    sheet('close').fire('click');
    assert.equal(dialog.open, false);
    assert.equal(document.body.classList.contains('family-open'), false);
    assert.equal(make.focused, true);
  };

  assert.equal($('flagText').textContent, 'Example student, made up figures');
  own('homePay', '१.५०१');
  assert.equal($('flagText').textContent, 'Your own figures');
  assert.equal($('makeFamilySheet').disabled, true);
  assert.match($('noticeText').textContent, /still show the example/);
  assert.match($('f-homePay-err').textContent, /Did you mean 1.501 or 1,501/);
  const choices = $('f-homePay').closest('.field').querySelector('.field__choices');
  assert.equal(choices.hidden, false);
  choices.children[0].fire('click');
  assert.equal($('f-homePay').value, '1.5010');
  assert.equal($('makeFamilySheet').disabled, false);
  own('homePay', '1,500');
  choices.children[1].fire('click');
  assert.equal($('f-homePay').value, '1500');
  assert.equal(choices.hidden, true);

  $('backExample').fire('click');
  assert.equal($('flagText').textContent, 'Example student, made up figures');
  assert.equal($('f-homePay').value, '15,00,000');
  assert.equal($('backExample').hidden, true);
  assert.equal($('title').focused, true);
  verify('example student', { example: true, borrowed: '₹81.8 lakh', other: 'About $90,868', payment: '₹1,17,420', work: '4 years', big: '4' });
  setLoan('usd');
  assert.equal($('flagText').textContent, 'Your own figures');
  const dollar = compare({ years: 2, yearCost: 54534, costRise: 0.033, covered: 20000, rate: 0.115, termYears: 15, graceMonths: 6, loanCurrency: 'usd', fxToday: 90, fxRise: 0, usPay: 138844, usRise: 0.03, usShare: 0.2, homePay: 1500000, homeRise: 0.08, homeShare: 0.4 });
  verify('dollar loan', { borrowed: shortMoney(dollar.loan.borrowed), payment: money(dollar.loan.payment), work: '4 years', big: '4' });
  setLoan('home');
  own('covered', '120000');
  verify('no loan', { borrowed: '₹0', payment: '₹0', work: '0 years', big: '0' });
  own('covered', '20000');
  own('homePay', '0');
  field('usShare', '0');
  verify('never within ten years', { borrowed: '₹81.8 lakh', payment: '₹1,17,420', work: 'None within 10 years', big: '10+' });
  own('homePay', '5000000');
  field('usShare', '20');
  verify('zero years', { borrowed: '₹81.8 lakh', payment: '₹1,17,420', work: '0 years', big: '0' });
  assert.equal(prints, 5);
  assert.deepEqual(fetched, []);
  for (const year of ['0', '1']) {
    field('work', year);
    assert.equal($('tip').parent.id, 'chart');
    assert.match($('tipNeed').textContent, /lender asks/);
    assert.equal($('stubStayPhone').textContent, 'Feb 2035');
  }
  field('work', '10');
  assert.match($('workLabel').textContent, /go home in Sep 2039/);
  own('rate', '0,92');
  assert.equal($('makeFamilySheet').disabled, true);
  assert.equal($('f-rate').attrs['aria-invalid'], 'true');
  $('makeFamilySheet').fire('click');
  assert.equal(dialog.open, false);

  const college = $('college');
  college.value = 'university';
  await college.fire('input');
  await wait(280);
  assert.match($('announce').textContent, /\d+ colleges match\. Showing the first 8/);
  assert.equal($('collegeList').children.at(-1).attrs.role, 'presentation');
  college.fire('keydown', { key: 'ArrowDown' });
  assert.equal(college.attrs['aria-activedescendant'], 'college-0');
  college.value = 'xyzzzzxyz';
  await college.fire('input');
  await wait(280);
  assert.equal($('announce').textContent, 'No college matches.');
  assert.equal($('collegeList').children[0].attrs.role, 'presentation');
  assert.deepEqual(fetched, ['data/colleges.json']);

  college.fire('blur');
  $('subject').value = '';
  await $('subject').fire('change');
  assert.equal($('f-yearCost').value, '');
  assert.equal($('makeFamilySheet').disabled, true);
  own('yearCost', '49000');
  own('rate', '11.5');
  allowSavedAnswer = true;
  $('subject').value = '14.10';
  await $('subject').fire('change');
  assert.equal($('f-yearCost').value, '49000');
  assert.equal($('makeFamilySheet').disabled, false);
  $('makeFamilySheet').fire('click');
  assert.match(sheet('sources').textContent, /Course costs use your figures and GradBuddy figures/);
  sheet('close').fire('click');
  assert.deepEqual(fetched, ['data/colleges.json', 'https://plan.gradbuddy.io/v1/plan']);
  await wait(900);
});

test('each English key has a Hindi line with the same figures to fill', () => {
  const placeholders = (line) => [...line.matchAll(/\{\w+\}/g)].map(([key]) => key).sort();
  assert.deepEqual(Object.keys(familyCopy.hi), Object.keys(familyCopy.en));
  for (const [key, line] of Object.entries(familyCopy.en)) {
    assert.ok(line.trim(), key);
    assert.doesNotMatch(line, /[-–—]/);
    const hindi = familyCopy.hi[key];
    assert.match(hindi, /[\u0900-\u097f]/);
    assert.deepEqual(placeholders(hindi), placeholders(line), key);
  }
  const input = { years: 1, yearCost: 100000, costRise: 0, covered: 0, rate: 0.08, termYears: 1, graceMonths: 0, loanCurrency: 'home', fxToday: 1000, fxRise: 0, usPay: 100000, usRise: -0.05, usShare: 0.2, homePay: 1000, homeRise: 0, homeShare: 0.4 };
  const plan = { input, cur: 'INR', out: compare(input), own: new Set(), startYear: 2027 };
  const date = new Date(2026, 11, 28);
  const en = familySheetText(plan, 'en', date);
  const hi = familySheetText(plan, 'hi', date);
  assert.equal(en.borrowed, '₹10 crore');
  assert.equal(hi.borrowed, '₹10 करोड़');
  assert.equal(en.borrowedOther, 'About $100,000');
  assert.equal(hi.borrowedOther, 'लगभग $100,000');
  assert.equal(en.example, '');
  assert.match(en.rise, /US pay falls by 5%/);
  assert.doesNotMatch(JSON.stringify(en), /undefined|null|NaN|\{\w+\}/);
  assert.doesNotMatch(JSON.stringify(hi), /undefined|null|NaN|\{\w+\}/);
  for (const [, key] of html.matchAll(/data-family="([^"]+)"/g)) {
    assert.equal(typeof en[key], 'string', key);
    assert.equal(typeof hi[key], 'string', key);
  }
  assert.match(html, /Content-Security-Policy" content="default-src 'self'; connect-src 'self' https:\/\/plan\.gradbuddy\.io;/);
  assert.match(html, /id="familyTitle"[\s\S]*data-family-language[\s\S]*data-family="print"[\s\S]*data-family="close"/);
  assert.match(read('web/style.css'), /@page family\s*\{\s*size: A4/);
});

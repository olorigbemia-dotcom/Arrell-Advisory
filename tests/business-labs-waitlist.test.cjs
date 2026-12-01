const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const folder = path.resolve(__dirname, '../ai-workshops-springfield');
const source = fs.readFileSync(path.join(folder, 'waitlist.js'), 'utf8');
const page = fs.readFileSync(path.join(folder, 'index.html'), 'utf8');
const action = page.match(/<form[^>]* action="([^"]+)"/)[1];

function setup({ checked, captcha, success = true }) {
  const values = [
    ['fields[name]', ' Example Visitor '],
    ['fields[email]', 'visitor@example.test'],
    ['fields[lab_price]', '$100–$189'],
    ['fields[lab_consent]', 'Agreed to Q1 2027 Business Labs email updates'],
    ['g-recaptcha-response', captcha],
  ];
  const fields = { 'fields[name]': { value: values[0][1], addEventListener() {} },
    'fields[lab_consent]': { checked } };
  const status = { textContent: '' };
  const button = { disabled: false };
  const form = {
    action,
    hidden: false,
    elements: { namedItem: (key) => fields[key] },
    addEventListener: (event, handler) => { if (event === 'submit') form.submit = handler; },
    querySelector: () => button,
    reportValidity: () => true,
    reset() { form.wasReset = true; },
    setAttribute() {},
    removeAttribute() {},
  };
  const requests = [];
  vm.runInNewContext(source, {
    document: { querySelector: (selector) => selector === '#interest-form' ? form : status },
    window: { grecaptcha: { reset() {} } },
    FormData: function () { return values; },
    URLSearchParams, AbortController, setTimeout, clearTimeout,
    fetch: async (url, options) => {
      requests.push({ url, options });
      return { ok: true, json: async () => ({ success }) };
    },
  });
  return { form, status, requests, submit: () => form.submit({ preventDefault() {} }) };
}

test('the signup is for the series, with required consent and optional price bands', () => {
  assert.match(page, /updates about all three labs/);
  assert.match(page, /name="fields\[lab_consent\]"[^>]* required/);
  assert.match(page, /<select[^>]*name="fields\[lab_price\]"[^>]*>/);
  assert.doesNotMatch(page, /<select[^>]*name="fields\[lab_price\]"[^>]* required/);
  assert.match(page, /<option>\$100–\$189<\/option>\s*<option>\$189–\$399<\/option>/);
  assert.doesNotMatch(page, /name="topics"|name="task"|sign.?up is not available/i);
});

test('no signup request is made before consent and spam verification', async () => {
  const noConsent = setup({ checked: false, captcha: 'token' });
  await noConsent.submit();
  assert.equal(noConsent.requests.length, 0);
  const noCaptcha = setup({ checked: true, captcha: '' });
  await noCaptcha.submit();
  assert.equal(noCaptcha.requests.length, 0);
  assert.match(noCaptcha.status.textContent, /Complete the verification/);
});

test('successful signup posts form fields and waits for email confirmation', async () => {
  const example = setup({ checked: true, captcha: 'token' });
  await example.submit();
  const [{ url, options }] = example.requests;
  assert.match(url, /^https:\/\/assets\.mailerlite\.com\/jsonp\/1271838\/forms\/205672304752986108\/subscribe$/);
  assert.equal(options.method, 'POST');
  assert.equal(options.body.get('fields[name]'), 'Example Visitor');
  assert.equal(options.body.get('fields[lab_price]'), '$100–$189');
  assert.equal(options.body.get('fields[lab_consent]'), 'Agreed to Q1 2027 Business Labs email updates');
  assert.equal(example.form.hidden, true);
  assert.match(example.status.textContent, /confirm your email/);
});

test('a provider rejection keeps the form and entered details available', async () => {
  const example = setup({ checked: true, captcha: 'token', success: false });
  await example.submit();
  assert.equal(example.form.hidden, false);
  assert.equal(example.form.wasReset, undefined);
  assert.match(example.status.textContent, /try again/);
});

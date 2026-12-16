/* The Business Labs priority waiting-list page and its submit handler.
 * No network is used: the endpoint is stubbed, so nothing is written anywhere. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const folder = path.resolve(__dirname, '../ai-workshops-springfield');
const source = fs.readFileSync(path.join(folder, 'waitlist.js'), 'utf8');
const page = fs.readFileSync(path.join(folder, 'index.html'), 'utf8');
const api = require(path.resolve(__dirname, '../api/register.js'));

const LAB_GROUP = '205820544640092095';
const AIUSI_ACCOUNT = '1271838';

/* ---- what ships on the page ------------------------------------------- */

const siteFile = file => fs.readFileSync(path.resolve(folder, '..', file), 'utf8');
const overview = siteFile('ai-for-small-businesses/index.html');

test('the homepage, training page and shared menu lead to services before the workshop waitlist', () => {
  for (const file of ['index.html', 'training.html']) {
    const main = siteFile(file).match(/<main\b[^>]*>([\s\S]*?)<\/main>/)[1];
    assert(main.includes('href="/ai-for-small-businesses/"'), file);
    assert(!main.includes('href="/ai-workshops-springfield/'), file);
  }
  const menu = siteFile('navigation.js').split('function aaNavPath')[0];
  assert(menu.includes("['AI for Small Businesses','/ai-for-small-businesses/']"));
  assert(!menu.includes('/ai-workshops-springfield/'));
  for (const slug of ['ai-for-small-businesses', 'ai-workshops-springfield']) {
    const url = 'https://www.arrelladvisory.com/' + slug + '/';
    assert(siteFile('sitemap.xml').includes('<loc>' + url + '</loc>'));
    assert(siteFile(slug + '/index.html').includes('rel="canonical" href="' + url + '"'));
  }
});

test('owners have online and in-person options separate from the in-person series', () => {
  const hero = overview.match(/<section class="business-hero"[\s\S]*?<\/section>/)[0];
  assert.match(hero, /small business owners/i);
  assert.match(hero, /consulting, coaching and training/i);
  assert.match(hero, /online or in person/i);
  assert.doesNotMatch(hero, /Springfield businesses|in Springfield/i);
  assert(overview.includes('id="services"'));
  assert(overview.includes('href="/strategy"'));
  assert(overview.includes('href="mailto:hello@arrelladvisory.com?subject='));
  assert(overview.includes('href="/book"'));
  assert(overview.includes('href="/ai-workshops-springfield/"'));
  assert(!overview.includes('id="interest-form"'));
  assert(page.includes('href="/ai-for-small-businesses/#services"'));
  assert(page.includes('href="/book"'));
  for (const id of ['workshops', 'requirements', 'waitlist']) assert(page.includes('id="' + id + '"'));
  assert.match(page, /in person in Springfield/i);
  assert.match(page, /these are in-person workshops/);
});

test('the page posts to the registration function, by slug and never by group', () => {
  assert.match(page, /data-wl-endpoint="https:\/\/arrelladvisory\.vercel\.app\/api\/register"/);
  assert.match(page, /data-wl-slug="business-labs-waiting-list"/);
  assert(!page.includes(LAB_GROUP), 'the group id must not appear on the page');
  assert(!page.includes(AIUSI_ACCOUNT), 'the old AIUSI account must not appear on the page');
  assert(!page.includes('assets.mailerlite.com'), 'the page must not post to MailerLite directly');
});

test('the slug the page sends is the one the endpoint knows', () => {
  const slug = page.match(/data-wl-slug="([^"]+)"/)[1];
  assert(api.WORKSHOPS[slug], 'the endpoint does not know this slug');
  assert.equal(api.WORKSHOPS[slug].groupId, LAB_GROUP);
});

test('the form cannot submit without JavaScript, and says what to do instead', () => {
  const form = page.match(/<form[^>]*id="interest-form"[^>]*>/)[0];
  assert(!/\saction=/.test(form), 'the form still has an action');
  assert(!/\smethod=/.test(form), 'the form still has a method');
  assert.match(page, /<button[^>]*type="submit"[^>]*\sdisabled/);
  assert.match(page, /<noscript>[\s\S]*?hello@arrelladvisory\.com[\s\S]*?<\/noscript>/);
  assert.match(source, /button\.disabled = false/);
});

test('the honeypot is the anti-bot measure, and no captcha remains', () => {
  assert.match(page, /name="website"/);
  assert.match(page, /<input id="wl-trap"[^>]*tabindex="-1"/);
  assert(!/recaptcha|turnstile|hcaptcha/i.test(page), 'a captcha remains on the page');
  assert(!/recaptcha|turnstile|hcaptcha/i.test(source), 'a captcha remains in the script');
  assert.match(source, /elements\.website/);
});

test('every intake field and both required consents are preserved', () => {
  for (const field of ['fields[name]', 'fields[email]', 'fields[lab_business]',
    'fields[lab_role]', 'fields[lab_wednesday]', 'fields[lab_price]', 'fields[lab_task]',
    'fields[lab_requirements]', 'fields[lab_consent]',
    'choice_topics', 'choice_days', 'choice_times']) {
    assert(page.includes('name="' + field + '"'), field + ' is missing from the page');
  }
  for (const key of ['lab_requirements', 'lab_consent']) {
    const needle = 'name="fields[' + key + ']"';
    const at = page.indexOf(needle);
    assert(at > -1, key + ' is missing');
    const tag = page.slice(page.lastIndexOf('<input', at), page.indexOf('>', at) + 1);
    assert(/\srequired/.test(tag), key + ' must stay required: ' + tag);
    assert(!/\schecked/.test(tag), key + ' must not be pre-checked: ' + tag);
  }
  assert.match(page, /<select[^>]*name="fields\[lab_price\]"[^>]*required/);
  assert.match(page, /id="wl-other-price"/);
});

test('the page wording matches the consent wording the endpoint records', () => {
  const src = fs.readFileSync(path.resolve(__dirname, '../api/register.js'), 'utf8');
  const requirements = page.match(/name="fields\[lab_requirements\]" value="([^"]+)"/)[1];
  const consent = page.match(/name="fields\[lab_consent\]" value="([^"]+)"/)[1];
  assert(src.includes(requirements), 'the endpoint records different requirements wording');
  assert(src.includes(consent), 'the endpoint records different consent wording');
});

test('the unapproved early-access promise is gone', () => {
  assert(!/48[- ]hour/i.test(page), 'the 48-hour promise is still on the page');
  assert(!/early access/i.test(page), 'an early-access promise is still on the page');
  // The genuine, approved constraints stay.
  assert.match(page, /Limited to 15 participants per lab/);
});

test('the status message sits outside the form and can take focus', () => {
  const status = page.match(/<p class="waitlist-status"[^>]*>/)[0];
  assert(status.includes('role="status"'));
  assert(status.includes('aria-live="polite"'));
  assert(status.includes('tabindex="-1"'));
  assert(page.indexOf('<p class="waitlist-status"') > page.indexOf('</form>'),
    'the status is inside the form and would be hidden with it');
  assert.match(source, /status\.focus\(\)/);
});

test('the cached script version was bumped with the script', () => {
  const refs = [...page.matchAll(/waitlist\.js\?v=(\d+)/g)].map(m => Number(m[1]));
  assert.equal(refs.length, 1);
  assert(refs[0] >= 4, 'the cache-busting version was not bumped');
});

test('the orphaned scripts are gone', () => {
  for (const name of ['registration.js', 'workshops.js']) {
    assert(!fs.existsSync(path.join(folder, name)), name + ' is still present');
  }
  assert(!/formsubmit\.co/.test(source), 'the script still references the old mail relay');
  assert(!page.includes('registration.js') && !page.includes('workshops.js'));
});

/* ---- the submit handler ----------------------------------------------- */

function setup({ consent = true, requirements = true, topics = true, captchaless = true,
                 response = { ok: true, status: 'registered', emailSent: true },
                 httpOk = true, honeypot = '' } = {}) {
  void captchaless;
  const made = {};
  const input = (value, extra = {}) => Object.assign({
    value, checked: false, disabled: false, required: false,
    addEventListener() {}, setCustomValidity() {}
  }, extra);
  const checkbox = (value, isChecked) => input(value, { checked: isChecked, type: 'checkbox' });

  const topicInputs = [checkbox('Build Your AI-Powered Business Assistant', topics),
                       checkbox('Other AI business workflows', false)];
  const dayInputs = [checkbox('Monday', true), checkbox('Friday', false)];
  const timeInputs = [checkbox('Morning', true)];
  const wednesday = [input('Yes', { checked: true }), input('No', { checked: false })];

  const fields = {
    'fields[name]': input(' Sam Trader '),
    'fields[email]': input(' sam@example.com '),
    'fields[lab_business]': input(' Trader & Co '),
    'fields[lab_role]': input('Small business owner'),
    'fields[lab_price]': input('$100–$189'),
    'fields[lab_task]': input(' Chasing invoices '),
    'fields[lab_consent]': checkbox('consent', consent),
    'fields[lab_requirements]': checkbox('requirements', requirements)
  };
  const status = { textContent: '', focused: false, focus() { this.focused = true; } };
  const button = { disabled: true };
  const otherWrap = { hidden: true };
  const otherPrice = input('');

  const fieldsets = [
    { dataset: { requiredGroup: 'topics' }, querySelectorAll: () => topicInputs },
    { dataset: { requiredGroup: 'days' }, querySelectorAll: () => dayInputs },
    { dataset: { requiredGroup: 'times' }, querySelectorAll: () => timeInputs }
  ];
  const form = {
    hidden: false,
    dataset: { wlEndpoint: 'https://arrelladvisory.vercel.app/api/register',
               wlSlug: 'business-labs-waiting-list' },
    elements: Object.assign({ namedItem: key => fields[key] },
      { website: honeypot === null ? undefined : input(honeypot) }),
    addEventListener(event, handler) { if (event === 'submit') form.submit = handler; },
    querySelector: sel => sel.includes('button') ? button : null,
    querySelectorAll: sel => sel.includes('data-required-group') ? fieldsets
      : sel.includes('lab_wednesday') ? wednesday : [],
    reportValidity: () => true,
    reset() { form.wasReset = true; },
    setAttribute() {}, removeAttribute() {}
  };
  const requests = [];
  vm.runInNewContext(source, {
    document: {
      querySelector: sel => sel === '#interest-form' ? form
        : sel === '#waitlist-status' ? status
        : sel === '#wl-other-price-wrap' ? otherWrap
        : sel === '#wl-other-price' ? otherPrice : null
    },
    window: {},
    AbortController, setTimeout, clearTimeout, JSON,
    fetch: async (url, options) => {
      requests.push({ url, body: JSON.parse(options.body) });
      return { ok: httpOk, json: async () => response };
    }
  });
  made.form = form; made.status = status; made.button = button; made.requests = requests;
  made.submit = () => form.submit({ preventDefault() {} });
  return made;
}

test('the handler enables the button once the form is wired up', () => {
  const s = setup();
  assert.equal(s.button.disabled, false);
});

test('a signup sends the slug, the answers and no group id', async () => {
  const s = setup();
  await s.submit();
  assert.equal(s.requests.length, 1);
  const body = s.requests[0].body;
  assert.equal(body.workshop, 'business-labs-waiting-list');
  assert.equal(body.name, 'Sam Trader', 'values should be trimmed');
  assert.equal(body.email, 'sam@example.com');
  assert.equal(body.lab_business, 'Trader & Co');
  assert.equal(body.lab_task, 'Chasing invoices');
  assert.equal(body.consent, true);
  assert.equal(body.requirements, true);
  assert.deepEqual(body.lab_topics, ['Build Your AI-Powered Business Assistant']);
  assert.deepEqual(body.lab_days, ['Monday']);
  assert.deepEqual(body.lab_times, ['Morning']);
  assert.equal(body.lab_wednesday, 'Yes');
  for (const key of ['groups', 'groupId', 'group']) {
    assert(!(key in body), key + ' must never be sent from the browser');
  }
});

test('consent wording is not sent from the browser', async () => {
  const s = setup();
  await s.submit();
  const body = JSON.stringify(s.requests[0].body);
  assert(!/Agreed to Q1 2027/.test(body), 'the browser should send only whether consent was given');
  assert(!/Acknowledged in-person/.test(body));
});

test('nothing is sent without email consent', async () => {
  const s = setup({ consent: false });
  await s.submit();
  assert.equal(s.requests.length, 0);
  assert.match(s.status.textContent, /agree to receive email updates/i);
});

test('a filled honeypot is dropped silently', async () => {
  const s = setup({ honeypot: 'bot' });
  await s.submit();
  assert.equal(s.requests.length, 0);
});

test('a successful signup confirms it, and says it is not a place in a lab', async () => {
  const s = setup();
  await s.submit();
  assert.equal(s.form.hidden, true);
  assert.equal(s.form.wasReset, true);
  assert.match(s.status.textContent, /on the Business Labs priority waiting list/i);
  assert.match(s.status.textContent, /not a place in a lab/i);
  assert.match(s.status.textContent, /when registration opens/i);
  assert.equal(s.status.focused, true, 'focus should move to the message');
});

test('an already-listed visitor is told, without a second acknowledgement', async () => {
  const s = setup({ response: { ok: true, status: 'already_registered', emailSent: false } });
  await s.submit();
  assert.match(s.status.textContent, /already on the Business Labs priority waiting list/i);
  assert(!/could not/i.test(s.status.textContent), 'this is not a failure');
  assert.equal(s.status.focused, true);
});

test('a failed acknowledgement email still reports the signup as successful', async () => {
  const s = setup({ response: { ok: true, status: 'registered', emailSent: false } });
  await s.submit();
  assert.match(s.status.textContent, /You are on the waiting list/i);
  assert.match(s.status.textContent, /could not send your acknowledgement/i);
  assert.match(s.status.textContent, /hello@arrelladvisory\.com/);
  assert.equal(s.form.hidden, true, 'the signup must not be undone');
});

test('a rejected signup is reported honestly and the details are kept', async () => {
  const s = setup({ httpOk: false, response: { error: 'registration_failed' } });
  await s.submit();
  assert.match(s.status.textContent, /could not add you to the waiting list/i);
  assert.equal(s.form.hidden, false, 'the form must stay available');
  assert.equal(s.form.wasReset, undefined, 'typed details must be preserved');
  assert.equal(s.button.disabled, false, 'the visitor must be able to try again');
});

test('the script holds no credential and no group id', () => {
  assert(!/eyJ[A-Za-z0-9_-]{20,}/.test(source));
  assert(!/re_[A-Za-z0-9]{10,}/.test(source));
  assert(!/Authorization|Bearer /.test(source));
  assert(!source.includes(LAB_GROUP));
  assert(!source.includes(AIUSI_ACCOUNT));
});

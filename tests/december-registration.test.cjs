/* Static guarantees for the December 11 and December 15 registration pages.
 * These assert the shape of what ships, independently of any browser run. */
const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');

const PAGES = [
  { slug: 'ai-powered-thought-leader', closes: '2026-12-11T20:00:00Z' },
  { slug: 'linkedin-profile-discovery', closes: '2026-12-15T20:00:00Z' }
];
const pagePath = slug => `ai-ready-leaders/${slug}/index.html`;
const AIUSI_ACCOUNT = '1271838';
const ENDPOINT = 'https://arrelladvisory.vercel.app/api/register';

test('each page posts to the registration function and carries its own slug and cutoff', () => {
  for (const { slug, closes } of PAGES) {
    const html = read(pagePath(slug));
    assert(html.includes(`data-arl-endpoint="${ENDPOINT}"`), `${slug}: endpoint missing`);
    assert(html.includes(`data-arl-workshop="${slug}"`), `${slug}: workshop slug missing`);
    assert(html.includes(`data-arl-closes="${closes}"`), `${slug}: cutoff missing or wrong`);
    const others = PAGES.filter(p => p.slug !== slug);
    for (const other of others) {
      assert(!html.includes(`data-arl-workshop="${other.slug}"`),
        `${slug}: carries another workshop's slug`);
    }
  }
});

test('no page talks to MailerLite directly any more', () => {
  for (const { slug } of PAGES) {
    const html = read(pagePath(slug));
    assert(!html.includes('assets.mailerlite.com'), `${slug}: still posts to MailerLite`);
    assert(!html.includes('connect.mailerlite.com'), `${slug}: references the MailerLite API`);
  }
  const js = read('ai-ready-leaders/arl-register.js');
  assert(!js.includes('mailerlite.com'), 'the frontend script references MailerLite');
});

test('a group id never appears in anything the browser downloads', () => {
  const sources = [read('ai-ready-leaders/arl-register.js'),
    ...PAGES.map(p => read(pagePath(p.slug)))];
  for (const src of sources) {
    assert(!src.includes('205820542965516161'), 'Thought Leader group id is exposed');
    assert(!src.includes('205820543329372044'), 'LinkedIn discovery group id is exposed');
  }
});

test('the frontend holds no credential of any kind', () => {
  const sources = [read('ai-ready-leaders/arl-register.js'),
    ...PAGES.map(p => read(pagePath(p.slug)))];
  for (const src of sources) {
    assert(!/eyJ[A-Za-z0-9_-]{20,}/.test(src), 'a JWT-shaped literal is present');
    assert(!/re_[A-Za-z0-9]{10,}/.test(src), 'a Resend key literal is present');
    assert(!/0x4[A-Za-z0-9]{20,}/.test(src), 'a Turnstile secret literal is present');
    assert(!/Authorization|Bearer /.test(src), 'an authorization header is present');
    assert(!/MAILERLITE_API_TOKEN|RESEND_API_KEY/.test(src),
      'a secret environment name is referenced in browser code');
  }
});

test('no Cloudflare or Turnstile dependency remains anywhere', () => {
  const sources = [read('ai-ready-leaders/arl-register.js'), read('api/register.js'),
    ...PAGES.map(p => read(pagePath(p.slug)))];
  for (const src of sources) {
    assert(!/turnstile/i.test(src), 'Turnstile is still referenced');
    assert(!/cloudflare/i.test(src), 'Cloudflare is still referenced');
    assert(!/challenges\./i.test(src), 'the Cloudflare challenge host is still referenced');
    assert(!/0x4[A-Za-z0-9]{10,}/.test(src), 'a Turnstile site key is present');
  }
  for (const { slug } of PAGES) {
    assert(!read(pagePath(slug)).includes('data-arl-turnstile'),
      `${slug}: a widget container remains`);
  }
});

test('with JavaScript off the form cannot be submitted, and says what to do', () => {
  for (const { slug } of PAGES) {
    const html = read(pagePath(slug));
    const form = html.match(/<form class="register[^>]*>/)[0];
    assert(!/\saction=/.test(form), `${slug}: form still has an action`);
    assert(!/\smethod=/.test(form), `${slug}: form still has a method`);
    assert(/<button[^>]*type="submit"[^>]*\sdisabled/.test(html),
      `${slug}: submit button does not ship disabled`);
    assert(html.includes('<noscript>'), `${slug}: no noscript guidance`);
    assert(/noscript>[\s\S]*?hello@arrelladvisory\.com[\s\S]*?<\/noscript>/.test(html),
      `${slug}: noscript guidance gives no contact route`);
  }
  const js = read('ai-ready-leaders/arl-register.js');
  assert(js.includes('button.disabled = false'), 'JavaScript never enables the button');
});

test('registration consent is required and unchecked; marketing consent is optional', () => {
  for (const { slug } of PAGES) {
    const html = read(pagePath(slug));
    const consent = html.match(/<input type="checkbox" name="consent"[^>]*>/)[0];
    const marketing = html.match(/<input type="checkbox" name="marketing"[^>]*>/)[0];
    assert(/\srequired/.test(consent), `${slug}: registration consent is not required`);
    assert(!/\schecked/.test(consent), `${slug}: registration consent is pre-checked`);
    assert(!/\srequired/.test(marketing), `${slug}: marketing consent is required`);
    assert(!/\schecked/.test(marketing), `${slug}: marketing consent is pre-checked`);
    assert(consent.includes('Agreed to the processing of these details'),
      `${slug}: consent wording missing from the page`);
  }
});

test('the page wording matches the wording the function records', () => {
  const handler = require(path.join(root, 'api/register.js'));
  for (const { slug } of PAGES) {
    const html = read(pagePath(slug));
    assert(html.includes(handler.CONSENT_WORDING),
      `${slug}: the recorded consent wording is not what the page shows`);
    assert(html.includes(handler.MARKETING_WORDING_YES),
      `${slug}: the recorded marketing wording is not what the page shows`);
  }
});

test('the registration fields are unchanged', () => {
  for (const { slug } of PAGES) {
    const html = read(pagePath(slug));
    for (const field of ['name="name"', 'name="email"', 'name="arl_role"', 'name="arl_goal"']) {
      assert(html.includes(field), `${slug}: ${field} is missing`);
    }
    assert(html.includes('name="website"'), `${slug}: the honeypot is missing`);
    assert(/<input id="reg-trap"[^>]*tabindex="-1"/.test(html),
      `${slug}: the honeypot is reachable by keyboard`);
  }
});

test('the status message sits outside the form and can take focus', () => {
  for (const { slug } of PAGES) {
    const html = read(pagePath(slug));
    const status = html.match(/<p class="status"[^>]*>/)[0];
    assert(status.includes('role="status"'), `${slug}: no status role`);
    assert(status.includes('aria-live="polite"'), `${slug}: not announced`);
    assert(status.includes('tabindex="-1"'), `${slug}: cannot take focus`);
    const formEnd = html.indexOf('</form>');
    assert(html.indexOf('<p class="status"') > formEnd,
      `${slug}: the status message is inside the form and would be hidden with it`);
  }
  const js = read('ai-ready-leaders/arl-register.js');
  assert(js.includes('status.focus()'), 'focus is never moved to the message');
});

test('the form stays wired into the post-workshop shutdown', () => {
  for (const { slug } of PAGES) {
    const html = read(pagePath(slug));
    const wrapper = html.indexOf('<div data-aa-register-fallback>');
    const form = html.indexOf('<form class="register');
    const status = html.indexOf('<p class="status"');
    assert(wrapper !== -1, `${slug}: shutdown marker missing`);
    assert(wrapper < form && form < status, `${slug}: form and status are not inside the wrapper`);
  }
  const js = read('ai-ready-leaders/arl-register.js');
  assert(js.includes('data-arl-closes') || js.includes('arlCloses'),
    'the script ignores the event cutoff');
});

test('the cached script version was bumped with the script', () => {
  for (const { slug } of PAGES) {
    const html = read(pagePath(slug));
    const refs = [...html.matchAll(/arl-register\.js\?v=(\d+)/g)].map(m => Number(m[1]));
    assert(refs.length === 1, `${slug}: expected one versioned reference, found ${refs.length}`);
    assert(refs[0] >= 4, `${slug}: cache-busting version was not bumped`);
  }
});

test('the AIUSI integration and account are untouched by this work', () => {
  for (const { slug } of PAGES) {
    const html = read(pagePath(slug));
    assert(!html.includes(AIUSI_ACCOUNT), `${slug}: references the AIUSI account`);
    assert(!/newsletter\.js/.test(html), `${slug}: loads the AIUSI newsletter script`);
  }
  // The newsletter keeps pointing at the AIUSI account on purpose.
  assert(read('newsletter.js').includes(AIUSI_ACCOUNT),
    'the newsletter integration was changed');
  const changed = execFileSync('git',
    ['diff', '--name-only', 'origin/main', '--',
     'newsletter.js', 'subscribe.html', 'training.html', 'book.html'],
    { cwd: root, encoding: 'utf8' }).trim();
  assert.equal(changed, '', `AIUSI files changed:\n${changed}`);
  /* Business Labs is now in scope and has been moved to the Arrell account, so
     the stronger guarantee is that it no longer reaches for AIUSI at all. */
  const labs = read('ai-workshops-springfield/index.html');
  assert(!labs.includes(AIUSI_ACCOUNT), 'the Business Labs page still references AIUSI');
  assert(!labs.includes('assets.mailerlite.com'),
    'the Business Labs page still posts to MailerLite directly');
});

test('the December catalogue and detail pages agree on the revised dates and CST start time', () => {
  const schedule = [
    { slug: 'ai-powered-thought-leader', date: '2026-12-11', label: 'Friday, December 11, 2026', time: '1:00–2:00 p.m. CST' },
    { slug: 'linkedin-profile-discovery', date: '2026-12-15', label: 'Tuesday, December 15, 2026', time: '1:00–2:00 p.m. CST' },
    { slug: 'ai-for-linkedin', date: '2026-12-23', label: 'Wednesday, December 23, 2026', time: '1:00–4:00 p.m. CST' }
  ];
  const catalogue = read('ai-ready-leaders/index.html');
  const cards = [...catalogue.matchAll(/<article\b[^>]*\bdata-workshop\b[^>]*>[\s\S]*?<\/article>/g)].map(match => match[0]);
  for (const { slug, date, label, time } of schedule) {
    const card = cards.find(source => source.includes(`/ai-ready-leaders/${slug}/`));
    assert(card, `${slug}: catalogue card missing`);
    for (const source of [card, read(pagePath(slug))]) {
      assert(source.includes(`data-date="${date}"`), `${slug}: date-based visibility is stale`);
      assert(source.includes(label), `${slug}: displayed date or weekday differs`);
      assert(source.includes(time), `${slug}: displayed start time/timezone differs`);
    }
  }
  const handler = require(path.join(root, 'api/register.js'));
  for (const { slug, closes } of PAGES) {
    assert.equal(handler.WORKSHOPS[slug].closesAt, Date.parse(closes), `${slug}: server and form cutoffs differ`);
  }
});

test('the checkout return reports what happens next and never confirms a place', () => {
  const js = read('ai-ready-leaders/registration.js');
  /* The URL parameter is not evidence. It says where the participant came
     back from; only the verified webhook confirms a registration. */
  assert(js.includes("get('checkout')"), 'the return is not handled');
  assert(js.includes('Your payment has been received. We are confirming your registration.'),
    'success wording changed');
  assert(js.includes('you have not been charged'), 'cancelled wording must say no charge was taken');
  assert(js.includes('Your place is not reserved'), 'cancelled must not imply a held place');

  /* Nothing in the return path may assert a confirmed registration, and the
     parameter must never be allowed to stand in for payment verification. */
  for (const forbidden of ['registration is confirmed', 'Your place is confirmed',
                           'You are registered', 'successfully registered']) {
    assert(!js.includes(forbidden), `return path claims confirmation: ${forbidden}`);
  }
  const ret = js.slice(js.indexOf("get('checkout')"), js.indexOf("form.addEventListener('submit'"));
  assert(!/mailerlite|fetch\(/i.test(ret), 'the return path must not call anything');

  /* Matching is exact, so an unexpected value shows nothing rather than a
     reassuring message. */
  assert(js.includes("back==='success'") && js.includes("back==='cancelled'"),
    'return values must be matched exactly');
});

test('the December 23 paid workshop keeps its approved details and gains only the paid checkout', () => {
  const html = read('ai-ready-leaders/ai-for-linkedin/index.html');
  /* The owner authorized the paid checkout journey on this page. What stays
     protected is the approved presentation and the separation from the free
     registration flow. */
  assert(html.includes('AI for LinkedIn: Optimize Your Professional Brand'), 'Headline changed');
  assert(html.includes('Wednesday, December 23, 2026'), 'Date changed');
  assert(html.includes('1:00\u20134:00 p.m. CST'), 'Time changed');
  assert.equal((html.match(/\$99 early bird \u00b7 \$149 regular/g) || []).length, 2,
    'Two-tier price display changed');
  assert(!html.includes('data-arl-register'), 'Paid workshop gained a free registration form');
  assert(!html.includes('arl-register.js'), 'Paid workshop loads the free registration script');

  /* The page may only talk to the dedicated December 23 endpoint, and must
     never carry a Stripe key or decide an amount. */
  const config = read('ai-ready-leaders/registration-config.js');
  const js = read('ai-ready-leaders/registration.js');
  assert(config.includes('arl-ai-for-linkedin-2026-12-23'), 'Event identifier missing');
  assert(!/sk_(test|live)_/.test(config + js), 'Stripe secret key in the public repository');
  assert(!/unit_amount|amount\s*:\s*\d/.test(js), 'Browser must never send an amount');
  assert(js.includes('result.checkoutUrl'), 'Checkout URL must come from the server');

  /* Other paid workshop pages must not have been dragged into this change. */
  const others = execFileSync('git', ['diff', '--name-only', 'origin/main', '--', 'ai-ready-leaders/'],
    { cwd: root, encoding: 'utf8' }).trim().split('\n').filter(Boolean)
    .filter(f => f.endsWith('/index.html') && f !== 'ai-ready-leaders/ai-for-linkedin/index.html');
  assert.deepEqual(others, [], `Other AI Ready Leaders pages changed: ${others.join(', ')}`);
});

test('shared styles are unchanged outside the authorized workshop presentation files', () => {
  const tracked = execFileSync('git', ['diff', '--name-only', 'origin/main'],
    { cwd: root, encoding: 'utf8' }).trim().split('\n').filter(Boolean);
  const untracked = execFileSync('git', ['ls-files', '--others', '--exclude-standard'],
    { cwd: root, encoding: 'utf8' }).trim().split('\n').filter(Boolean);
  // The owner authorized catalogue styling and clearer workshop back navigation.
  const presentation = ['ai-ready-leaders/workshop-cards.css', 'ai-ready-leaders/leaders.css',
    // Page-scoped stylesheet for the December 23 checkout form. Loaded only by
    // that page, and every selector in it is new, so nothing else can change.
    'ai-ready-leaders/checkout.css'];
  const css = [...tracked, ...untracked].filter(f => f.endsWith('.css') && !presentation.includes(f));
  assert.deepEqual(css, [], `shared stylesheets changed: ${css.join(', ')}`);
});

test('implementation changes stay within the authorized website wording and navigation areas', () => {
  const tracked = execFileSync('git', ['diff', '--name-only', 'origin/main'],
    { cwd: root, encoding: 'utf8' }).trim().split('\n').filter(Boolean);
  const untracked = execFileSync('git', ['ls-files', '--others', '--exclude-standard'],
    { cwd: root, encoding: 'utf8' }).trim().split('\n').filter(Boolean);
  const changed = [...new Set([...tracked, ...untracked])].sort();
  /* An allowlist rather than an exact list: this work spans more than one
     branch, so the set legitimately narrows, but nothing outside it may move. */
  const allowed = [
    'ai-ready-leaders/index.html',
    'ai-ready-leaders/workshop-cards.css',
    'ai-ready-leaders/leaders.css',
    'ai-ready-leaders/ai-for-linkedin/index.html',
    'ai-ready-leaders/ai-powered-thought-leader/index.html',
    'ai-ready-leaders/arl-register.js',
    'ai-ready-leaders/linkedin-profile-discovery/index.html',
    'api/register.js',
    'docs/AI_READY_LEADERS_RELEASE.md',
    'tests/december-registration.test.cjs',
    'tests/photography.test.cjs',
    'tests/registration-api.test.cjs',
    // Business Labs waiting list, Stage 1.
    'ai-workshops-springfield/index.html',
    'ai-workshops-springfield/waitlist.js',
    'ai-workshops-springfield/registration.js',
    'ai-workshops-springfield/workshops.js',
    'tests/business-labs-waitlist.test.cjs',
    /* Open Graph / social sharing metadata. These carry no December workshop
       detail: only the head's social tags and the shared section image change.
       The three December workshop pages are deliberately NOT in this set. */
    'img/og-ai-ready-leaders.png',
    'mpbp-framework.html',
    'risk-tiering.html',
    'ai-ready-leaders/agentic-ai-workflows/index.html',
    'ai-ready-leaders/ai-thinking-partner/index.html',
    'ai-ready-leaders/assistant-to-agent/index.html',
    'ai-ready-leaders/chatgpt-subscription-discovery/index.html',
    'ai-ready-leaders/claude-discovery/index.html',
    'ai-ready-leaders/coaching/index.html',
    'ai-ready-leaders/consistent-content-discovery/index.html',
    'ai-ready-leaders/expertise-as-an-asset/index.html',
    'ai-ready-leaders/linkedin-content-workflow/index.html',
    'ai-ready-leaders/maximize-chatgpt/index.html',
    'ai-ready-leaders/maximize-claude-pro/index.html',
    'ai-ready-leaders/prompt-context-engineering/index.html',
    'ai-ready-leaders/research-idea-development/index.html',
    'ai-ready-leaders/signature-framework/index.html',
    'ai-ready-leaders/thought-leadership-studio/index.html',
    'ai-ready-leaders/thought-leadership-team/index.html',
    'ai-ready-leaders/why-your-ai-results-are-average/index.html',
    /* December 23 paid workshop: the page's checkout panel, the shared
       registration script's paid branch, its public config and the new
       page-scoped stylesheet. No backend code is in this repository. */
    'ai-ready-leaders/registration.js',
    'ai-ready-leaders/registration-config.js',
    'ai-ready-leaders/checkout.css'
  ];
  // The current request explicitly authorizes wording edits across public pages.
  const publicHtml = file => file.endsWith('.html') && !/^(?:docs|research|tests|\.)\//.test(file);
  const unexpected = changed.filter(f => !allowed.includes(f) && !publicHtml(f));
  assert.deepEqual(unexpected, [], `files outside this work changed: ${unexpected.join(', ')}`);
});

test('both new scripts parse (the repository syntax test only scans the root)', () => {
  const vm = require('node:vm');
  for (const file of ['ai-ready-leaders/arl-register.js', 'api/register.js']) {
    assert.doesNotThrow(() => new vm.Script(read(file), { filename: file }),
      `${file} does not parse`);
  }
});

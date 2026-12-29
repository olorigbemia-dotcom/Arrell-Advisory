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
     'newsletter.js', 'subscribe.html', 'book.html'],
    { cwd: root, encoding: 'utf8' }).trim();
  assert.equal(changed, '', `AIUSI files changed:\n${changed}`);
  // Training copy can change. Preserve its newsletter embed and account configuration.
  const previous = execFileSync('git', ['show', 'origin/main:training.html'], { cwd: root, encoding: 'utf8' });
  const newsletterMarkup = html => html.match(/<[^>]*(?:newsletter|mailerlite|1271838)[^>]*>/gi) || [];
  assert(newsletterMarkup(previous).some(tag => tag.includes('newsletter.js')));
  assert.deepEqual(newsletterMarkup(read('training.html')), newsletterMarkup(previous));
  /* Business Labs is now in scope and has been moved to the Arrell account, so
     the stronger guarantee is that it no longer reaches for AIUSI at all. */
  const labs = read('ai-workshops-springfield/index.html');
  assert(!labs.includes(AIUSI_ACCOUNT), 'the Business Labs page still references AIUSI');
  assert(!labs.includes('assets.mailerlite.com'),
    'the Business Labs page still posts to MailerLite directly');
});

test('the December catalogue and detail pages agree on the revised dates and CST start time', () => {
  const schedule = [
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

test('the December 29 workshop is listed as past and offers no registration', () => {
  const catalogue = read('ai-ready-leaders/index.html');
  const link = '/ai-ready-leaders/ai-powered-thought-leader/';
  const split = catalogue.indexOf('id="past-workshops"');
  assert(split !== -1, 'past workshops list missing');
  assert(!catalogue.slice(0, split).includes(link), 'still listed as upcoming');
  const card = catalogue.slice(split).match(/<article\b[\s\S]*?<\/article>/)[0];
  assert(card.includes(link) && card.includes('Tuesday, December 29, 2026'));
  assert(card.includes('Registration closed'));
  // registration.js hides dated data-workshop cards once their day passes.
  assert(!/\bdata-workshop\b|\bdata-date=|\shidden\b/.test(card), 'the past card would be hidden');
  const html = read(pagePath('ai-powered-thought-leader'));
  assert(!/<form\b|data-arl-|registration\.js|arl-register\.js|href="#register"/.test(html),
    'the page still offers registration');
  assert(html.includes('This workshop has concluded.'));
  const handler = require(path.join(root, 'api/register.js'));
  assert.equal(handler.WORKSHOPS['ai-powered-thought-leader'].closesAt, Date.parse('2026-12-29T20:00:00Z'));
});

test('the LinkedIn workshop keeps its existing checkout journey during presentation changes', () => {
  const changed = execFileSync('git',
    ['diff', '--name-only', 'origin/main', '--',
     'ai-ready-leaders/registration-config.js',
     'ai-ready-leaders/registration.js'],
    { cwd: root, encoding: 'utf8' }).trim();
  assert.equal(changed, '', `Shared registration config changed:\n${changed}`);
  const html = read('ai-ready-leaders/ai-for-linkedin/index.html');
  const before = execFileSync('git', ['show', 'origin/main:ai-ready-leaders/ai-for-linkedin/index.html'], { cwd: root, encoding: 'utf8' });
  const expected = before.replaceAll('2026-12-19', '2026-12-23')
    .replaceAll('Saturday, December 19, 2026', 'Wednesday, December 23, 2026')
    .replaceAll('p.m. Central time', 'p.m. CST');
  const registration = source => source.match(/<section id="register"[\s\S]*?<\/section>/)[0].replaceAll('\r\n', '\n');
  assert.equal(registration(html), registration(expected), 'Checkout panel changed during the wording/navigation update');
  assert(!html.includes('data-arl-register'), 'Paid workshop gained a free registration form');
  assert(!html.includes('arl-register.js'), 'Paid workshop loads the free registration script');
});

const smallBusinessStyles = ['ai-for-small-businesses/page.css', 'ai-workshops-springfield/waitlist.css'];

test('shared styles are unchanged outside the workshop and small business pages', () => {
  const tracked = execFileSync('git', ['diff', '--name-only', 'origin/main'],
    { cwd: root, encoding: 'utf8' }).trim().split('\n').filter(Boolean);
  const untracked = execFileSync('git', ['ls-files', '--others', '--exclude-standard'],
    { cwd: root, encoding: 'utf8' }).trim().split('\n').filter(Boolean);
  // The owner authorized catalogue styling and clearer workshop back navigation.
  const presentation = ['ai-ready-leaders/workshop-cards.css', 'ai-ready-leaders/leaders.css', ...smallBusinessStyles];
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
    'img/photography/thought-leader-portrait-480.webp',
    'img/photography/thought-leader-portrait-960.webp',
    'img/photography/thought-leader-portrait-1440.webp',
    'ai-ready-leaders/arl-register.js',
    'ai-ready-leaders/linkedin-profile-discovery/index.html',
    'api/register.js',
    'docs/AI_READY_LEADERS_RELEASE.md',
    'tests/december-registration.test.cjs',
    'tests/photography.test.cjs',
    'tests/registration-api.test.cjs',
    'tests/art-of-directing-ai.test.cjs',
    'ai-ready-leaders/attendee-invitation/index.html',
    'tests/attendee-invitation.test.cjs',
    // Phone layout fix: compact cookie banner on small screens.
    'scripts.js',
    // The small business overview, its links and the public workshop series.
    ...smallBusinessStyles,
    'navigation.js',
    'sitemap.xml',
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
    'ai-ready-leaders/why-your-ai-results-are-average/index.html'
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

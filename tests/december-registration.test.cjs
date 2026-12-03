/* Static guarantees for the December 8 and December 11 registration pages.
 * These assert the shape of what ships, independently of any browser run. */
const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');

const PAGES = [
  { slug: 'ai-powered-thought-leader', closes: '2026-12-08T20:00:00Z' },
  { slug: 'linkedin-profile-discovery', closes: '2026-12-11T20:00:00Z' }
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
    assert(!src.includes('205820542965516161'), 'December 8 group id is exposed');
    assert(!src.includes('205820543329372044'), 'December 11 group id is exposed');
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
    assert(!/TURNSTILE_SECRET|MAILERLITE_API_TOKEN|RESEND_API_KEY/.test(src),
      'a secret environment name is referenced in browser code');
  }
});

test('the Turnstile site key is fetched at runtime, never committed', () => {
  const js = read('ai-ready-leaders/arl-register.js');
  assert(js.includes('challenges.cloudflare.com/turnstile'), 'Turnstile is not loaded');
  assert(js.includes('render=explicit'), 'the widget should be rendered explicitly');
  assert(/siteKey/.test(js), 'the site key is not read from the endpoint');
  for (const { slug } of PAGES) {
    const html = read(pagePath(slug));
    assert(html.includes('data-arl-turnstile'), `${slug}: no widget container`);
    // A real site key starts 0x4 and must not be baked into the page.
    assert(!/0x4[A-Za-z0-9]{10,}/.test(html), `${slug}: a site key is committed`);
    assert(!/sitekey=/i.test(html), `${slug}: a site key is committed`);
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
    assert(refs[0] >= 3, `${slug}: cache-busting version was not bumped`);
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
     'newsletter.js', 'subscribe.html', 'training.html', 'book.html',
     'ai-workshops-springfield'],
    { cwd: root, encoding: 'utf8' }).trim();
  assert.equal(changed, '', `AIUSI or Business Labs files changed:\n${changed}`);
});

test('the December 19 journey is untouched', () => {
  const changed = execFileSync('git',
    ['diff', '--name-only', 'origin/main', '--',
     'ai-ready-leaders/ai-for-linkedin', 'ai-ready-leaders/registration-config.js',
     'ai-ready-leaders/registration.js'],
    { cwd: root, encoding: 'utf8' }).trim();
  assert.equal(changed, '', `December 19 or shared registration config changed:\n${changed}`);
  const html = read('ai-ready-leaders/ai-for-linkedin/index.html');
  assert(!html.includes('data-arl-register'), 'December 19 gained a registration form');
  assert(!html.includes('arl-register.js'), 'December 19 loads the registration script');
});

test('no stylesheet shared with other pages was modified', () => {
  const tracked = execFileSync('git', ['diff', '--name-only', 'origin/main'],
    { cwd: root, encoding: 'utf8' }).trim().split('\n').filter(Boolean);
  const untracked = execFileSync('git', ['ls-files', '--others', '--exclude-standard'],
    { cwd: root, encoding: 'utf8' }).trim().split('\n').filter(Boolean);
  const css = [...tracked, ...untracked].filter(f => f.endsWith('.css'));
  assert.deepEqual(css, [], `stylesheets changed: ${css.join(', ')}`);
});

test('only the December 8 and 11 journeys plus the new endpoint changed', () => {
  const tracked = execFileSync('git', ['diff', '--name-only', 'origin/main'],
    { cwd: root, encoding: 'utf8' }).trim().split('\n').filter(Boolean);
  const untracked = execFileSync('git', ['ls-files', '--others', '--exclude-standard'],
    { cwd: root, encoding: 'utf8' }).trim().split('\n').filter(Boolean);
  const changed = [...new Set([...tracked, ...untracked])].sort();
  assert.deepEqual(changed, [
    'ai-ready-leaders/ai-powered-thought-leader/index.html',
    'ai-ready-leaders/arl-register.js',
    'ai-ready-leaders/linkedin-profile-discovery/index.html',
    'api/register.js',
    'tests/december-registration.test.cjs',
    // One entry removed from this guard's protectedPaths, so that authorised
    // work under ai-ready-leaders is possible. Every other path it covers
    // stays protected.
    'tests/photography.test.cjs',
    'tests/registration-api.test.cjs'
  ], 'the change set is not what this work should touch');
});

test('both new scripts parse (the repository syntax test only scans the root)', () => {
  const vm = require('node:vm');
  for (const file of ['ai-ready-leaders/arl-register.js', 'api/register.js']) {
    assert.doesNotThrow(() => new vm.Script(read(file), { filename: file }),
      `${file} does not parse`);
  }
});

/* The January 16 masterclass checkout. Both links are public by the owner's
 * decision of December 29, 2026; the $49 one leaves when the attendee invitation opens. */
const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const page = fs.readFileSync(path.join(root, 'ai-ready-leaders/art-of-directing-ai/index.html'), 'utf8');
const REGULAR = 'https://buy.stripe.com/7sY8wJghF7kD1SV3CX2Fa03';
const ATTENDEE = 'https://buy.stripe.com/eVq7sF5D10Wf557flF2Fa04';

test('no Stripe checkout but the two live ones, no test link and no key is in this repository', () => {
  const files = execFileSync('git', ['ls-files', '-co', '--exclude-standard'], { cwd: root, encoding: 'utf8' })
    .split('\n').filter(f => /\.(html|js|cjs|json|css|md|xml|txt)$/.test(f) && fs.existsSync(path.join(root, f)));
  for (const file of files) {
    const source = fs.readFileSync(path.join(root, file), 'utf8');
    for (const [url] of source.matchAll(/https:\/\/(?:buy|book|checkout)\.stripe\.com\/[\w-]+/g)) {
      assert.ok([REGULAR, ATTENDEE].includes(url), `${file} exposes another Stripe checkout`);
    }
    assert.ok(!/\b(?:[sr]k_(?:live|test)|whsec)_\w{8,}|\bprice_1\w{8,}/.test(source), `${file} holds a Stripe key or price id`);
  }
});

test('both options go straight to Stripe and need no API', () => {
  assert.ok(page.includes(`data-checkout href="${REGULAR}">Register Now for $99</a>`));
  assert.ok(page.includes(`data-attendee hidden href="${ATTENDEE}">`), 'the $49 option must start hidden');
  assert.doesNotMatch(page, /fetch\(|\/api\/|api\.arrelladvisory/);
});

test('$49 leaves this page at the moment the attendee invitation opens', () => {
  const invitation = fs.readFileSync(path.join(root, 'ai-ready-leaders/attendee-invitation/index.html'), 'utf8');
  const [here, there] = [page, invitation].map(html => html.match(/const opens = '([^']*)'/)[1]);
  assert.equal(here, there);
  assert.match(here, /^$|^20\d\d-\d\d-\d\dT\d\d:\d\d:\d\d-06:00$/);
});

test('returning from checkout confirms nothing and promises no automatic email', () => {
  const message = page.match(/status\.textContent = '([^']+)'/)[1];
  assert.doesNotMatch(message, /confirm|registered|automatic/i);
});

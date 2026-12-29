/* The unlisted $49 invitation for participants of the December 29, 2026 masterclass. */
const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const FILE = 'ai-ready-leaders/attendee-invitation/index.html';
const page = fs.readFileSync(path.join(root, FILE), 'utf8');

test('no page, menu or sitemap points to the invitation', () => {
  const files = execFileSync('git', ['ls-files', '-co', '--exclude-standard'], { cwd: root, encoding: 'utf8' })
    .split('\n').filter(f => /\.(html|js|json|xml|txt)$/.test(f) && f !== FILE && fs.existsSync(path.join(root, f)));
  for (const file of files) {
    assert.ok(!fs.readFileSync(path.join(root, file), 'utf8').includes('attendee-invitation'), `${file} lists the invitation`);
  }
  assert.match(page, /<meta name="robots" content="noindex, nofollow/);
});

test('the invitation starts hidden and carries only the existing $49 link', () => {
  assert.ok(page.includes('data-invitation hidden>'));
  assert.deepEqual(page.match(/https:\/\/buy\.stripe\.com\/\w+/g), ['https://buy.stripe.com/eVq7sF5D10Wf557flF2Fa04']);
  assert.doesNotMatch(page.match(/<a class="cta"[^>]*>/)[0], /href/, 'the checkout is attached only while the offer is open');
});

test('the offer lasts exactly 24 hours from its opening time', () => {
  assert.ok(page.includes('const ends = starts + 24 * 60 * 60 * 1000;'));
});

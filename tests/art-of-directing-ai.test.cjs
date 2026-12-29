/* The January 16 masterclass checkout. This repository is public, so the check
 * that matters most is that the private attendee checkout is not in it. */
const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const page = fs.readFileSync(path.join(root, 'ai-ready-leaders/art-of-directing-ai/index.html'), 'utf8');
const PUBLIC = 'https://buy.stripe.com/7sY8wJghF7kD1SV3CX2Fa03';

test('the only Stripe checkout anywhere in this repository is the public $99 one', () => {
  const files = execFileSync('git', ['ls-files', '-co', '--exclude-standard'], { cwd: root, encoding: 'utf8' })
    .split('\n').filter(f => /\.(html|js|cjs|json|css|md|xml|txt)$/.test(f) && fs.existsSync(path.join(root, f)));
  for (const file of files) {
    const source = fs.readFileSync(path.join(root, file), 'utf8');
    for (const [url] of source.matchAll(/https:\/\/(?:buy|book|checkout)\.stripe\.com\/[\w-]+/g)) {
      assert.equal(url, PUBLIC, `${file} exposes another Stripe checkout`);
    }
    assert.ok(!/\b(?:[sr]k_(?:live|test)|whsec)_\w{8,}|\bprice_1\w{8,}/.test(source), `${file} holds a Stripe key or price id`);
  }
});

test('the $99 checkout opens only from the published site, and email remains without it', () => {
  assert.ok(page.includes(`const checkout = live ? '${PUBLIC}' : '';`));
  assert.ok(page.includes("/^(www\\.)?arrelladvisory\\.com$/.test(location.hostname)"));
  assert.match(page, /data-checkout href="mailto:hello@arrelladvisory\.com/);
});

test('returning from checkout never claims a confirmed place', () => {
  const message = page.match(/status\.textContent = '([^']+)'/)[1];
  assert.match(message, /Once your payment is verified/);
  assert.doesNotMatch(message, /is confirmed|are registered|are confirmed/i);
});

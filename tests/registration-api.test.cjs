/* Tests for the December workshop registration function (api/register.js).
 * Every upstream call is mocked: no MailerLite subscriber is created, no Resend
 * email is sent and no Cloudflare request is made. */
const assert = require('node:assert/strict');
const test = require('node:test');
const path = require('node:path');

const handlerPath = path.resolve(__dirname, '../api/register.js');
const handler = require(handlerPath);

const DEC8_GROUP = '205820542965516161';
const DEC11_GROUP = '205820543329372044';
const AIUSI_ACCOUNT = '1271838';

const ENV = {
  MAILERLITE_API_TOKEN: 'test-ml-token',
  RESEND_API_KEY: 'test-resend-key',
  REGISTRATION_FROM: 'Arrell Advisory <hello@arrelladvisory.com>',
  REGISTRATION_REPLY_TO: 'hello@arrelladvisory.com',
  TURNSTILE_SECRET_KEY: 'test-turnstile-secret',
  TURNSTILE_SITE_KEY: 'test-turnstile-sitekey',
  ALLOWED_ORIGINS: 'https://www.arrelladvisory.com,https://arrelladvisory.com'
};

function makeRes() {
  return {
    statusCode: 0, headers: {}, body: null, ended: false,
    setHeader(k, v) { this.headers[k.toLowerCase()] = v; },
    end(payload) { this.ended = true; this.body = payload ? JSON.parse(payload) : null; }
  };
}

function makeReq(method, body, headers) {
  return { method, body, headers: Object.assign({ origin: 'https://www.arrelladvisory.com' }, headers || {}) };
}

const VALID = {
  workshop: 'ai-powered-thought-leader',
  name: 'Jane Doe', email: 'jane@example.com',
  role: 'Director', goal: 'Grow my influence',
  consent: true, marketing: false, turnstileToken: 'tok'
};

/* Runs the handler with a mocked network and a frozen clock.
 * opts: { turnstile, existingGroups, mlOk, resendOk, now, env } */
async function run(req, opts = {}) {
  const o = Object.assign({ turnstile: true, existingGroups: null, mlOk: true, resendOk: true,
                            now: Date.UTC(2026, 11, 3, 12, 0, 0) }, opts);
  const calls = [];
  const realFetch = globalThis.fetch;
  const realNow = Date.now;
  const realEnv = process.env;
  const logs = [];
  const realWarn = console.warn, realError = console.error;
  console.warn = (...a) => logs.push(a.join(' '));
  console.error = (...a) => logs.push(a.join(' '));
  process.env = Object.assign({}, realEnv, ENV, o.env || {});
  Date.now = () => o.now;
  globalThis.fetch = async (url, init = {}) => {
    const u = String(url);
    calls.push({ url: u, init, headers: init.headers || {},
                 body: typeof init.body === 'string' ? init.body : String(init.body || '') });
    if (u.includes('challenges.cloudflare.com')) {
      return { ok: true, status: 200, json: async () => ({ success: o.turnstile }) };
    }
    if (u.includes('/api/subscribers/')) {                      // duplicate lookup
      if (o.existingGroups === null) return { ok: false, status: 404, json: async () => ({}) };
      return { ok: true, status: 200,
               json: async () => ({ data: { groups: o.existingGroups.map(id => ({ id })) } }) };
    }
    if (u.endsWith('/api/subscribers')) {                       // the registration write
      return { ok: o.mlOk, status: o.mlOk ? 201 : 422,
               json: async () => (o.mlOk ? { data: { id: '1' } } : { message: 'upstream detail' }) };
    }
    if (u.includes('api.resend.com')) {
      return { ok: o.resendOk, status: o.resendOk ? 200 : 500,
               json: async () => (o.resendOk ? { id: 'e1' } : { message: 'resend detail' }) };
    }
    throw new Error('unexpected call ' + u);
  };
  const res = makeRes();
  try { await handler(req, res); }
  finally {
    globalThis.fetch = realFetch; Date.now = realNow; process.env = realEnv;
    console.warn = realWarn; console.error = realError;
  }
  return { res, calls, logs,
           ml: calls.find(c => c.url.endsWith('/api/subscribers')),
           resend: calls.find(c => c.url.includes('api.resend.com')),
           turnstile: calls.find(c => c.url.includes('challenges.cloudflare.com')) };
}

test('December 8 registration lands in the December 8 group only', async () => {
  const { res, ml } = await run(makeReq('POST', VALID));
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body, { ok: true, status: 'registered', emailSent: true });
  const sent = JSON.parse(ml.body);
  assert.deepEqual(sent.groups, [DEC8_GROUP]);
  assert.equal(sent.groups.length, 1);
});

test('December 11 registration lands in the December 11 group only', async () => {
  const { ml } = await run(makeReq('POST',
    Object.assign({}, VALID, { workshop: 'linkedin-profile-discovery' })));
  const sent = JSON.parse(ml.body);
  assert.deepEqual(sent.groups, [DEC11_GROUP]);
});

test('a group id supplied by the caller is ignored; only the slug decides', async () => {
  const { ml } = await run(makeReq('POST',
    Object.assign({}, VALID, { groups: ['999'], groupId: '999', group: '999' })));
  const sent = JSON.parse(ml.body);
  assert.deepEqual(sent.groups, [DEC8_GROUP]);
});

test('the AIUSI account and its ids are never used', async () => {
  const { calls } = await run(makeReq('POST', VALID));
  for (const c of calls) {
    assert(!c.url.includes(AIUSI_ACCOUNT), 'AIUSI id in a request URL');
    assert(!c.body.includes(AIUSI_ACCOUNT), 'AIUSI id in a request body');
  }
  const src = require('node:fs').readFileSync(handlerPath, 'utf8');
  assert(!src.includes(AIUSI_ACCOUNT), 'AIUSI account id present in the function source');
});

test('registration is written to MailerLite as active, so no double opt-in is required', async () => {
  const { ml } = await run(makeReq('POST', VALID));
  assert.equal(JSON.parse(ml.body).status, 'active');
});

test('the custom field payload is complete and correctly named', async () => {
  const { ml } = await run(makeReq('POST', VALID));
  const f = JSON.parse(ml.body).fields;
  assert.equal(f.name, 'Jane Doe');
  assert.equal(f.arl_role, 'Director');
  assert.equal(f.arl_goal, 'Grow my influence');
  assert.equal(f.arl_consent, handler.CONSENT_WORDING);
  assert.equal(JSON.parse(ml.body).email, 'jane@example.com');
});

test('the managed accepts_marketing field is never written', async () => {
  for (const marketing of [true, false]) {
    const { ml } = await run(makeReq('POST', Object.assign({}, VALID, { marketing })));
    assert(!ml.body.includes('accepts_marketing'), 'managed field present in payload');
    assert(!ml.body.includes('httpsmailerlitecom'), 'managed namespace present in payload');
  }
});

test('marketing consent is optional and recorded separately from registration consent', async () => {
  const yes = await run(makeReq('POST', Object.assign({}, VALID, { marketing: true })));
  const no = await run(makeReq('POST', Object.assign({}, VALID, { marketing: false })));
  assert.equal(JSON.parse(yes.ml.body).fields.arl_marketing, handler.MARKETING_WORDING_YES);
  assert.equal(JSON.parse(no.ml.body).fields.arl_marketing, handler.MARKETING_WORDING_NO);
  // Registration consent is unaffected by the marketing choice.
  assert.equal(JSON.parse(yes.ml.body).fields.arl_consent, handler.CONSENT_WORDING);
  assert.equal(JSON.parse(no.ml.body).fields.arl_consent, handler.CONSENT_WORDING);
});

test('consent wording is not taken from the request', async () => {
  const { ml } = await run(makeReq('POST', Object.assign({}, VALID,
    { consentWording: 'INJECTED', arl_consent: 'INJECTED', marketing: true,
      marketingWording: 'INJECTED' })));
  assert(!ml.body.includes('INJECTED'));
});

test('registration consent is required', async () => {
  for (const consent of [false, undefined, 'yes', 1, null]) {
    const { res, ml } = await run(makeReq('POST', Object.assign({}, VALID, { consent })));
    assert.equal(res.statusCode, 400);
    assert.equal(res.body.error, 'consent_required');
    assert.equal(ml, undefined, 'nothing written without consent');
  }
});

test('an unknown or missing workshop slug is rejected before anything else happens', async () => {
  for (const workshop of ['ai-for-linkedin', 'nope', '', undefined, '../etc']) {
    const { res, calls } = await run(makeReq('POST', Object.assign({}, VALID, { workshop })));
    assert.equal(res.statusCode, 400);
    assert.equal(res.body.error, 'unknown_workshop');
    assert.equal(calls.length, 0, 'no upstream call for an unknown workshop');
  }
});

test('an invalid email address is rejected and nothing is written', async () => {
  for (const email of ['not-an-email', 'a@b', '', 'a b@c.com', undefined]) {
    const { res, ml } = await run(makeReq('POST', Object.assign({}, VALID, { email })));
    assert.equal(res.statusCode, 400);
    assert.equal(res.body.error, 'invalid_email');
    assert.equal(ml, undefined);
  }
});

test('a missing name is rejected', async () => {
  const { res } = await run(makeReq('POST', Object.assign({}, VALID, { name: '   ' })));
  assert.equal(res.statusCode, 400);
  assert.equal(res.body.error, 'name_required');
});

test('Turnstile is verified server-side before any registration', async () => {
  const { turnstile, ml } = await run(makeReq('POST', VALID));
  assert(turnstile, 'Turnstile was not verified');
  assert(turnstile.body.includes('test-turnstile-secret'), 'secret not sent to Cloudflare');
  assert(turnstile.body.includes('tok'), 'token not sent to Cloudflare');
  assert(ml, 'registration should proceed once verification passes');
});

test('a rejected Turnstile token blocks the registration', async () => {
  const { res, ml, resend } = await run(makeReq('POST', VALID), { turnstile: false });
  assert.equal(res.statusCode, 403);
  assert.equal(res.body.error, 'verification_failed');
  assert.equal(ml, undefined);
  assert.equal(resend, undefined);
});

test('a missing Turnstile token blocks the registration', async () => {
  const { res, ml } = await run(makeReq('POST',
    Object.assign({}, VALID, { turnstileToken: '' })));
  assert.equal(res.statusCode, 403);
  assert.equal(ml, undefined);
});

test('verification cannot be bypassed when the secret is not configured', async () => {
  const { res, ml } = await run(makeReq('POST', VALID), { env: { TURNSTILE_SECRET_KEY: '' } });
  assert.equal(res.statusCode, 403, 'must fail closed, never open');
  assert.equal(ml, undefined);
});

test('a client-claimed verification result is not trusted', async () => {
  const { res } = await run(makeReq('POST',
    Object.assign({}, VALID, { turnstileVerified: true, success: true })), { turnstile: false });
  assert.equal(res.statusCode, 403);
});

test('a MailerLite rejection reports failure and sends no email', async () => {
  const { res, resend } = await run(makeReq('POST', VALID), { mlOk: false });
  assert.equal(res.statusCode, 502);
  assert.equal(res.body.error, 'registration_failed');
  assert.equal(res.body.ok, undefined, 'must never claim success');
  assert.equal(resend, undefined, 'no confirmation for a failed registration');
});

test('a Resend failure preserves the registration and reports the delivery problem', async () => {
  const { res, ml } = await run(makeReq('POST', VALID), { resendOk: false });
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.ok, true);
  assert.equal(res.body.status, 'registered');
  assert.equal(res.body.emailSent, false);
  assert(ml, 'the registration itself must still have been written');
});

test('the confirmation is sent only after MailerLite accepts, with the right sender and subject', async () => {
  const { calls, resend } = await run(makeReq('POST', VALID));
  const order = calls.map(c => c.url.includes('resend') ? 'resend'
    : c.url.endsWith('/api/subscribers') ? 'mailerlite' : 'other');
  assert(order.indexOf('mailerlite') < order.indexOf('resend'), 'email sent before registration');
  const sent = JSON.parse(resend.body);
  assert.equal(sent.from, ENV.REGISTRATION_FROM);
  assert.equal(sent.reply_to, ENV.REGISTRATION_REPLY_TO);
  assert.equal(sent.subject, 'Your workshop registration is confirmed');
  assert.deepEqual(sent.to, ['jane@example.com']);
});

test('the confirmation names the right workshop and promises no joining details', async () => {
  const dec8 = await run(makeReq('POST', VALID));
  const dec11 = await run(makeReq('POST',
    Object.assign({}, VALID, { workshop: 'linkedin-profile-discovery' })));
  const a = JSON.parse(dec8.resend.body), b = JSON.parse(dec11.resend.body);
  assert(a.text.includes("The AI-Powered Thought Leader: What's Now Possible?"));
  assert(b.text.includes('Is Your LinkedIn Profile Working for You?'));
  assert(!a.text.includes('Is Your LinkedIn Profile'), 'workshop names crossed over');
  // Nothing unapproved: no link, platform or time in the confirmation.
  for (const body of [a.text, a.html, b.text, b.html]) {
    assert(!/zoom|teams|meet\.google|webinar|https?:\/\/(?!www\.w3)/i.test(
      body.replace(/mailto:hello@arrelladvisory\.com/g, '')), 'unapproved joining detail present');
  }
  assert(a.text.includes('closer to the session'));
});

test('an already-registered participant is told, and gets no second email', async () => {
  const { res, resend, ml } = await run(makeReq('POST', VALID),
    { existingGroups: [DEC8_GROUP] });
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body, { ok: true, status: 'already_registered', emailSent: false });
  assert.equal(resend, undefined, 'duplicate confirmation sent');
  assert.equal(ml, undefined, 'duplicate record written');
});

test('being in another workshop group does not count as already registered', async () => {
  const { res, ml } = await run(makeReq('POST', VALID), { existingGroups: [DEC11_GROUP] });
  assert.equal(res.body.status, 'registered');
  assert.deepEqual(JSON.parse(ml.body).groups, [DEC8_GROUP]);
});

test('repeated submissions reuse one idempotency key, per workshop and address', async () => {
  const a = await run(makeReq('POST', VALID));
  const b = await run(makeReq('POST', VALID));
  const keyA = a.resend.headers['Idempotency-Key'];
  const keyB = b.resend.headers['Idempotency-Key'];
  assert(keyA, 'no idempotency key sent to Resend');
  assert.equal(keyA, keyB, 'the same registration produced different keys');
  const other = await run(makeReq('POST',
    Object.assign({}, VALID, { workshop: 'linkedin-profile-discovery' })));
  assert.notEqual(keyA, other.resend.headers['Idempotency-Key'], 'keys collide across workshops');
  const someoneElse = await run(makeReq('POST',
    Object.assign({}, VALID, { email: 'someone@example.com' })));
  assert.notEqual(keyA, someoneElse.resend.headers['Idempotency-Key'], 'keys collide across people');
  assert(!keyA.includes('jane@example.com'), 'the key leaks the address verbatim');
});

test('the email address is matched case-insensitively for idempotency', async () => {
  const a = await run(makeReq('POST', VALID));
  const b = await run(makeReq('POST', Object.assign({}, VALID, { email: 'JANE@example.com' })));
  assert.equal(a.resend.headers['Idempotency-Key'], b.resend.headers['Idempotency-Key']);
});

test('registration closes at 2:00 p.m. Central on the day of each workshop', async () => {
  const cases = [
    ['ai-powered-thought-leader', Date.UTC(2026, 11, 8, 19, 59, 0), true,  'one minute before'],
    ['ai-powered-thought-leader', Date.UTC(2026, 11, 8, 20, 1, 0),  false, 'one minute after'],
    ['linkedin-profile-discovery', Date.UTC(2026, 11, 11, 19, 59, 0), true,  'one minute before'],
    ['linkedin-profile-discovery', Date.UTC(2026, 11, 11, 20, 1, 0),  false, 'one minute after']
  ];
  for (const [workshop, now, open, label] of cases) {
    const { res, ml } = await run(makeReq('POST', Object.assign({}, VALID, { workshop })), { now });
    if (open) {
      assert.equal(res.statusCode, 200, `${workshop} ${label} should be open`);
    } else {
      assert.equal(res.statusCode, 410, `${workshop} ${label} should be closed`);
      assert.equal(res.body.error, 'registration_closed');
      assert.equal(ml, undefined, 'registered after the cutoff');
    }
  }
});

test('the cutoff does not depend on the server timezone', async () => {
  const saved = process.env.TZ;
  const results = [];
  for (const tz of ['UTC', 'America/Chicago', 'Asia/Tokyo', 'Pacific/Kiritimati']) {
    process.env.TZ = tz;
    const { res } = await run(makeReq('POST', VALID), { now: Date.UTC(2026, 11, 8, 20, 1, 0) });
    results.push(res.statusCode);
  }
  process.env.TZ = saved;
  assert.deepEqual(results, [410, 410, 410, 410], 'cutoff shifted with the timezone');
});

test('OPTIONS preflight is answered for an allowed origin', async () => {
  const res = makeRes();
  process.env.ALLOWED_ORIGINS = ENV.ALLOWED_ORIGINS;
  await handler(makeReq('OPTIONS', null), res);
  assert.equal(res.statusCode, 204);
  assert.equal(res.headers['access-control-allow-origin'], 'https://www.arrelladvisory.com');
  assert(res.headers['access-control-allow-methods'].includes('POST'));
  assert.equal(res.headers['vary'], 'Origin');
});

test('both production origins are allowed and others are not', async () => {
  for (const origin of ['https://www.arrelladvisory.com', 'https://arrelladvisory.com']) {
    const { res } = await run(makeReq('POST', VALID, { origin }));
    assert.equal(res.statusCode, 200, origin + ' should be allowed');
    assert.equal(res.res === undefined ? res.headers['access-control-allow-origin'] : null,
      origin, 'origin not echoed');
  }
  for (const origin of ['https://evil.example', 'http://www.arrelladvisory.com']) {
    const { res, ml } = await run(makeReq('POST', VALID, { origin }));
    assert.equal(res.statusCode, 403, origin + ' should be refused');
    assert.equal(ml, undefined);
  }
});

test('GET serves the public site key and nothing else', async () => {
  const res = makeRes();
  process.env.TURNSTILE_SITE_KEY = ENV.TURNSTILE_SITE_KEY;
  process.env.ALLOWED_ORIGINS = ENV.ALLOWED_ORIGINS;
  await handler(makeReq('GET', null), res);
  assert.equal(res.statusCode, 200);
  assert.deepEqual(Object.keys(res.body), ['siteKey']);
  assert.equal(res.body.siteKey, ENV.TURNSTILE_SITE_KEY);
});

test('other methods are refused', async () => {
  for (const method of ['PUT', 'DELETE', 'PATCH']) {
    const { res } = await run(makeReq(method, VALID));
    assert.equal(res.statusCode, 405);
  }
});

test('no secret, token or upstream detail ever reaches the response', async () => {
  const secrets = Object.values(ENV).filter(v => /token|key|secret/i.test(v) || v.length > 30);
  const scenarios = [
    [makeReq('POST', VALID), {}],
    [makeReq('POST', VALID), { mlOk: false }],
    [makeReq('POST', VALID), { resendOk: false }],
    [makeReq('POST', VALID), { turnstile: false }],
    [makeReq('POST', Object.assign({}, VALID, { email: 'bad' })), {}],
    [makeReq('GET', null), {}]
  ];
  for (const [req, opts] of scenarios) {
    const { res } = await run(req, opts);
    const text = JSON.stringify(res.body || {});
    for (const s of ['test-ml-token', 'test-resend-key', 'test-turnstile-secret']) {
      assert(!text.includes(s), 'secret in response: ' + text);
    }
    assert(!text.includes('upstream detail'), 'upstream body leaked: ' + text);
    assert(!text.includes('resend detail'), 'upstream body leaked: ' + text);
    assert(!/Bearer/i.test(text), 'authorization header leaked');
  }
  void secrets;
});

test('logs carry no secret and no full email address', async () => {
  for (const opts of [{ mlOk: false }, { resendOk: false }, { turnstile: false }]) {
    const { logs } = await run(makeReq('POST', VALID), opts);
    const text = logs.join('\n');
    for (const s of ['test-ml-token', 'test-resend-key', 'test-turnstile-secret', 'tok']) {
      assert(!text.split(/\s+/).includes(s), 'secret in logs: ' + text);
    }
    assert(!text.includes('jane@example.com'), 'full address logged: ' + text);
  }
});

test('the function source contains no credential', async () => {
  const src = require('node:fs').readFileSync(handlerPath, 'utf8');
  assert(!/eyJ[A-Za-z0-9_-]{20,}/.test(src), 'a JWT-shaped literal is present');
  assert(!/re_[A-Za-z0-9]{10,}/.test(src), 'a Resend key literal is present');
  assert(!/0x4[A-Za-z0-9]{20,}/.test(src), 'a Turnstile secret literal is present');
  for (const name of ['MAILERLITE_API_TOKEN', 'RESEND_API_KEY', 'TURNSTILE_SECRET_KEY']) {
    assert(src.includes('process.env.' + name), name + ' should come from the environment');
  }
});

test('a malformed body is refused without touching anything upstream', async () => {
  for (const body of [null, 'not json', 42, []]) {
    const { res, calls } = await run(makeReq('POST', body));
    assert(res.statusCode >= 400 && res.statusCode < 500, 'expected a client error');
    assert.equal(calls.length, 0);
  }
});

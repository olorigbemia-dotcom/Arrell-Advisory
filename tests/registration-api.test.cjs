/* Tests for the December workshop registration function (api/register.js).
 * Every upstream call is mocked: no MailerLite subscriber is created, no Resend
 * email is sent and no Cloudflare request is made. */
const assert = require('node:assert/strict');
const test = require('node:test');
const path = require('node:path');

const handlerPath = path.resolve(__dirname, '../api/register.js');
const handler = require(handlerPath);

const THOUGHT_LEADER_GROUP = '205820542965516161';
const LINKEDIN_PROFILE_GROUP = '205820543329372044';
const AIUSI_ACCOUNT = '1271838';

const ENV = {
  MAILERLITE_API_TOKEN: 'test-ml-token',
  RESEND_API_KEY: 'test-resend-key',
  REGISTRATION_FROM: 'Arrell Advisory <hello@arrelladvisory.com>',
  REGISTRATION_REPLY_TO: 'hello@arrelladvisory.com',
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
  consent: true, marketing: false
};

/* Runs the handler with a mocked network and a frozen clock.
 * opts: { existingGroups, mlOk, resendOk, now, env } */
async function run(req, opts = {}) {
  const o = Object.assign({ existingGroups: null, mlOk: true, resendOk: true,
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
      if (o.resendThrows) {
        const e = new Error('socket hang up'); e.name = 'TypeError'; throw e;
      }
      if (o.resendOk) return { ok: true, status: 200, json: async () => ({ id: 'e1' }) };
      const status = o.resendStatus || 500;
      return {
        ok: false, status,
        json: async () => {
          if (o.resendBodyInvalid) throw new Error('not json');
          return o.resendBody || { message: 'resend detail' };
        }
      };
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
           resend: calls.find(c => c.url.includes('api.resend.com')) };
}

test('Thought Leader registration lands in its original group only', async () => {
  const { res, ml } = await run(makeReq('POST', VALID));
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body, { ok: true, status: 'registered', emailSent: true });
  const sent = JSON.parse(ml.body);
  assert.deepEqual(sent.groups, [THOUGHT_LEADER_GROUP]);
  assert.equal(sent.groups.length, 1);
});

test('LinkedIn profile registration lands in its original group only', async () => {
  const { ml } = await run(makeReq('POST',
    Object.assign({}, VALID, { workshop: 'linkedin-profile-discovery' })));
  const sent = JSON.parse(ml.body);
  assert.deepEqual(sent.groups, [LINKEDIN_PROFILE_GROUP]);
});

test('a group id supplied by the caller is ignored; only the slug decides', async () => {
  const { ml } = await run(makeReq('POST',
    Object.assign({}, VALID, { groups: ['999'], groupId: '999', group: '999' })));
  const sent = JSON.parse(ml.body);
  assert.deepEqual(sent.groups, [THOUGHT_LEADER_GROUP]);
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
  const thoughtLeader = await run(makeReq('POST', VALID));
  const linkedinProfile = await run(makeReq('POST',
    Object.assign({}, VALID, { workshop: 'linkedin-profile-discovery' })));
  const a = JSON.parse(thoughtLeader.resend.body), b = JSON.parse(linkedinProfile.resend.body);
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
    { existingGroups: [THOUGHT_LEADER_GROUP] });
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body, { ok: true, status: 'already_registered', emailSent: false });
  assert.equal(resend, undefined, 'duplicate confirmation sent');
  assert.equal(ml, undefined, 'duplicate record written');
});

test('being in another workshop group does not count as already registered', async () => {
  const { res, ml } = await run(makeReq('POST', VALID), { existingGroups: [LINKEDIN_PROFILE_GROUP] });
  assert.equal(res.body.status, 'registered');
  assert.deepEqual(JSON.parse(ml.body).groups, [THOUGHT_LEADER_GROUP]);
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

test('rescheduled registrations stay open beyond the old dates and close at the new session ends', async () => {
  const cases = [
    ['ai-powered-thought-leader', Date.UTC(2026, 11, 8, 20, 1, 0), true, 'after the former December 8 cutoff'],
    ['ai-powered-thought-leader', Date.UTC(2026, 11, 11, 20, 1, 0), true, 'after the former December 11 cutoff'],
    ['ai-powered-thought-leader', Date.UTC(2026, 11, 29, 19, 59, 0), true, 'one minute before the December 29 cutoff'],
    ['ai-powered-thought-leader', Date.UTC(2026, 11, 29, 20, 0, 0), true, 'exactly at the December 29 cutoff'],
    ['ai-powered-thought-leader', Date.UTC(2026, 11, 29, 20, 0, 0) + 1, false, 'immediately after the December 29 cutoff'],
    ['linkedin-profile-discovery', Date.UTC(2026, 11, 11, 20, 1, 0), true, 'after the former December 11 cutoff'],
    ['linkedin-profile-discovery', Date.UTC(2026, 11, 15, 19, 59, 0), true, 'one minute before the December 15 cutoff'],
    ['linkedin-profile-discovery', Date.UTC(2026, 11, 15, 20, 0, 0), true, 'exactly at the December 15 cutoff'],
    ['linkedin-profile-discovery', Date.UTC(2026, 11, 15, 20, 0, 0) + 1, false, 'immediately after the December 15 cutoff']
  ];
  for (const [workshop, now, open, label] of cases) {
    const { res, ml, calls } = await run(makeReq('POST', Object.assign({}, VALID, { workshop })), { now });
    if (open) {
      assert.equal(res.statusCode, 200, `${workshop} ${label} should be open`);
      assert(ml, `${workshop} ${label} should record the registration`);
    } else {
      assert.equal(res.statusCode, 410, `${workshop} ${label} should be closed`);
      assert.equal(res.body.error, 'registration_closed');
      assert.equal(calls.length, 0, 'a closed registration must not call either upstream service');
    }
  }
});

test('the rescheduled cutoffs do not depend on the server timezone', async () => {
  const saved = process.env.TZ;
  const cases = [
    ['ai-powered-thought-leader', Date.UTC(2026, 11, 11, 20, 1, 0), 200],
    ['ai-powered-thought-leader', Date.UTC(2026, 11, 29, 20, 0, 0) + 1, 410],
    ['linkedin-profile-discovery', Date.UTC(2026, 11, 11, 20, 1, 0), 200],
    ['linkedin-profile-discovery', Date.UTC(2026, 11, 15, 20, 0, 0) + 1, 410]
  ];
  try {
    for (const tz of ['UTC', 'America/Chicago', 'Asia/Tokyo', 'Pacific/Kiritimati']) {
      process.env.TZ = tz;
      for (const [workshop, now, expected] of cases) {
        const { res } = await run(makeReq('POST', Object.assign({}, VALID, { workshop })), { now });
        assert.equal(res.statusCode, expected, `${workshop}: cutoff shifted in ${tz}`);
      }
    }
  } finally {
    if (saved === undefined) delete process.env.TZ;
    else process.env.TZ = saved;
  }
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

test('there is no bot-verification dependency left', async () => {
  const src = require('node:fs').readFileSync(handlerPath, 'utf8');
  assert(!/turnstile/i.test(src), 'Turnstile is still referenced');
  assert(!/cloudflare/i.test(src), 'Cloudflare is still referenced');
  assert(!/TURNSTILE_SECRET_KEY|TURNSTILE_SITE_KEY/.test(src),
    'a Turnstile environment variable is still read');
  // A request carrying no verification token registers normally.
  const { res, ml } = await run(makeReq('POST', VALID));
  assert.equal(res.statusCode, 200);
  assert(ml, 'registration should proceed without any verification step');
});

test('the function needs exactly five environment variables', async () => {
  const src = require('node:fs').readFileSync(handlerPath, 'utf8');
  const used = [...new Set([...src.matchAll(/process\.env\.([A-Z_]+)/g)].map(m => m[1]))].sort();
  assert.deepEqual(used, ['ALLOWED_ORIGINS', 'MAILERLITE_API_TOKEN', 'REGISTRATION_FROM',
    'REGISTRATION_REPLY_TO', 'RESEND_API_KEY']);
});

test('GET is no longer a supported method', async () => {
  const { res } = await run(makeReq('GET', null));
  assert.equal(res.statusCode, 405);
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
    [makeReq('POST', Object.assign({}, VALID, { email: 'bad' })), {}],
    [makeReq('GET', null), {}]
  ];
  for (const [req, opts] of scenarios) {
    const { res } = await run(req, opts);
    const text = JSON.stringify(res.body || {});
    for (const s of ['test-ml-token', 'test-resend-key']) {
      assert(!text.includes(s), 'secret in response: ' + text);
    }
    assert(!text.includes('upstream detail'), 'upstream body leaked: ' + text);
    assert(!text.includes('resend detail'), 'upstream body leaked: ' + text);
    assert(!/Bearer/i.test(text), 'authorization header leaked');
  }
  void secrets;
});

test('logs carry no secret and no full email address', async () => {
  for (const opts of [{ mlOk: false }, { resendOk: false }]) {
    const { logs } = await run(makeReq('POST', VALID), opts);
    const text = logs.join('\n');
    for (const s of ['test-ml-token', 'test-resend-key']) {
      assert(!text.split(/\s+/).includes(s), 'secret in logs: ' + text);
    }
    assert(!text.includes('jane@example.com'), 'full address logged: ' + text);
  }
});

test('the function source contains no credential', async () => {
  const src = require('node:fs').readFileSync(handlerPath, 'utf8');
  assert(!/eyJ[A-Za-z0-9_-]{20,}/.test(src), 'a JWT-shaped literal is present');
  assert(!/re_[A-Za-z0-9]{10,}/.test(src), 'a Resend key literal is present');
  for (const name of ['MAILERLITE_API_TOKEN', 'RESEND_API_KEY']) {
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

/* ---- Resend failure instrumentation ---------------------------------- */

test('a missing Resend variable is reported as not configured, and Resend is never called', async () => {
  for (const [unset, name] of [['RESEND_API_KEY', 'RESEND_API_KEY'],
                               ['REGISTRATION_FROM', 'REGISTRATION_FROM']]) {
    const { res, resend, ml, logs } = await run(makeReq('POST', VALID), { env: { [unset]: '' } });
    const text = logs.join('\n');
    assert.equal(res.statusCode, 200, name + ': the registration must still succeed');
    assert.deepEqual(res.body, { ok: true, status: 'registered', emailSent: false });
    assert(ml, name + ': the registration itself must still have been written');
    assert.equal(resend, undefined, name + ': Resend must not be called when unconfigured');
    assert(text.includes('reason=not_configured'), name + ': reason not logged: ' + text);
    assert(text.includes(name), name + ': the unset variable is not named: ' + text);
  }
});

test('both missing variables are named together', async () => {
  const { logs } = await run(makeReq('POST', VALID),
    { env: { RESEND_API_KEY: '', REGISTRATION_FROM: '' } });
  const text = logs.join('\n');
  assert(text.includes('RESEND_API_KEY') && text.includes('REGISTRATION_FROM'), text);
  assert(text.includes('reason=not_configured'), text);
});

test('a rejected Resend request logs the status, name and message', async () => {
  const { res, logs } = await run(makeReq('POST', VALID), {
    resendOk: false, resendStatus: 403,
    resendBody: { name: 'restricted_api_key', message: 'This API key is restricted to only send emails.' }
  });
  const text = logs.join('\n');
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.emailSent, false);
  assert(text.includes('reason=rejected'), 'reason not logged: ' + text);
  assert(text.includes('status=403'), 'status not logged: ' + text);
  assert(text.includes('name=restricted_api_key'), 'error name not logged: ' + text);
  assert(text.includes('This API key is restricted'), 'error message not logged: ' + text);
});

test('a rejected request is reported for each status Resend documents', async () => {
  const cases = [
    [401, 'missing_api_key', 'Missing API Key'],
    [403, 'suspended_api_key', 'This API key is suspended'],
    [400, 'validation_error', 'An error was found with one or more fields in the request.'],
    [400, 'invalid_idempotency_key', 'Idempotency keys, if present, must have between 1 and 256 characters.'],
    [422, 'missing_required_field', 'The request body is missing one or more required fields.']
  ];
  for (const [status, name, message] of cases) {
    const { res, logs } = await run(makeReq('POST', VALID),
      { resendOk: false, resendStatus: status, resendBody: { name, message } });
    const text = logs.join('\n');
    assert.equal(res.body.emailSent, false, status + ': emailSent should be false');
    assert.equal(res.body.status, 'registered', status + ': registration must stand');
    assert(text.includes('status=' + status), status + ': status missing from log');
    assert(text.includes('name=' + name), status + ': name missing from log');
  }
});

test('an error wrapped in an error envelope is still read', async () => {
  const { logs } = await run(makeReq('POST', VALID), {
    resendOk: false, resendStatus: 403,
    resendBody: { error: { name: 'invalid_permission', message: 'Access token is missing required scopes.' } }
  });
  const text = logs.join('\n');
  assert(text.includes('name=invalid_permission'), text);
  assert(text.includes('missing required scopes'), text);
});

test('a non-JSON error body still reports the status', async () => {
  const { res, logs } = await run(makeReq('POST', VALID),
    { resendOk: false, resendStatus: 502, resendBodyInvalid: true });
  const text = logs.join('\n');
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.emailSent, false);
  assert(text.includes('reason=rejected') && text.includes('status=502'), text);
});

test('a thrown Resend request is reported as request_failed, not as a failed registration', async () => {
  const { res, ml, logs } = await run(makeReq('POST', VALID), { resendThrows: true });
  const text = logs.join('\n');
  assert.equal(res.statusCode, 200, 'a transport failure must not fail the registration');
  assert.deepEqual(res.body, { ok: true, status: 'registered', emailSent: false });
  assert(ml, 'the registration must still have been written');
  assert(text.includes('reason=request_failed'), 'reason not logged: ' + text);
  assert(text.includes('TypeError'), 'error name not logged: ' + text);
});

test('an overlong Resend message is truncated in the log', async () => {
  const { logs } = await run(makeReq('POST', VALID), {
    resendOk: false, resendStatus: 400,
    resendBody: { name: 'validation_error', message: 'x'.repeat(5000) }
  });
  const line = logs.join('\n');
  const run_ = line.match(/x+/);
  assert(run_ && run_[0].length <= 200, 'message was not truncated: ' + (run_ ? run_[0].length : 0));
});

test('no Resend failure path ever logs a credential or a full address', async () => {
  const scenarios = [
    { env: { RESEND_API_KEY: '' } },
    { env: { REGISTRATION_FROM: '' } },
    { resendOk: false, resendStatus: 401, resendBody: { name: 'missing_api_key', message: 'Missing API Key' } },
    { resendOk: false, resendStatus: 502, resendBodyInvalid: true },
    { resendThrows: true }
  ];
  for (const opts of scenarios) {
    const { res, logs } = await run(makeReq('POST', VALID), opts);
    const text = logs.join('\n');
    for (const secret of ['test-ml-token', 'test-resend-key']) {
      assert(!text.includes(secret), 'secret in log: ' + text);
    }
    assert(!text.includes('jane@example.com'), 'full address in log: ' + text);
    assert(text.includes('j***@example.com'), 'address should be redacted, not absent: ' + text);
    assert(!/Bearer/.test(text), 'authorization header in log: ' + text);
    // The visitor still learns nothing internal.
    const body = JSON.stringify(res.body);
    assert(!/status=|reason=|name=|Missing API Key|TypeError/.test(body),
      'internal detail leaked to the visitor: ' + body);
  }
});

test('a successful send logs nothing and reports emailSent true', async () => {
  const { res, logs } = await run(makeReq('POST', VALID));
  assert.deepEqual(res.body, { ok: true, status: 'registered', emailSent: true });
  assert.equal(logs.length, 0, 'a successful registration should log nothing: ' + logs.join('|'));
});

test('the participant-facing response shape is unchanged across every delivery outcome', async () => {
  const outcomes = [
    [{}, { ok: true, status: 'registered', emailSent: true }],
    [{ resendOk: false }, { ok: true, status: 'registered', emailSent: false }],
    [{ resendThrows: true }, { ok: true, status: 'registered', emailSent: false }],
    [{ env: { RESEND_API_KEY: '' } }, { ok: true, status: 'registered', emailSent: false }],
    [{ existingGroups: [THOUGHT_LEADER_GROUP] }, { ok: true, status: 'already_registered', emailSent: false }]
  ];
  for (const [opts, expected] of outcomes) {
    const { res } = await run(makeReq('POST', VALID), opts);
    assert.equal(res.statusCode, 200);
    assert.deepEqual(res.body, expected);
  }
});

test('the idempotency key is still sent, and is computed inside the guarded path', async () => {
  const { resend } = await run(makeReq('POST', VALID));
  assert(resend.headers['Idempotency-Key'], 'idempotency key missing');
  assert(resend.headers['Idempotency-Key'].length <= 256, 'key exceeds the documented 256 characters');
  const src = require('node:fs').readFileSync(handlerPath, 'utf8');
  assert(/^const crypto = require\('node:crypto'\);$/m.test(src),
    'crypto should be imported at the top level');
  const fn = src.slice(src.indexOf('async function sendConfirmation'));
  const tryAt = fn.indexOf('try {');
  const idemAt = fn.indexOf('const idem =');
  assert(tryAt !== -1 && idemAt > tryAt, 'the idempotency key is computed outside the try block');
});

test('MailerLite failure handling is untouched by the instrumentation', async () => {
  const { res, resend, logs } = await run(makeReq('POST', VALID), { mlOk: false });
  assert.equal(res.statusCode, 502);
  assert.deepEqual(res.body, { error: 'registration_failed' });
  assert.equal(resend, undefined, 'no confirmation for a failed registration');
  assert(!logs.join('\n').includes('reason='), 'a delivery reason should not be logged when nothing was registered');
});

/* ---- Business Labs priority waiting list ------------------------------ */

const LAB_GROUP = '205820544640092095';
const LAB_VALID = {
  workshop: 'business-labs-waiting-list',
  name: 'Sam Trader', email: 'sam@example.com',
  consent: true, requirements: true,
  lab_business: 'Trader & Co',
  lab_role: 'Small business owner',
  lab_topics: ['Build Your AI-Powered Business Assistant', 'Other AI business workflows'],
  lab_wednesday: 'Yes',
  lab_days: ['Monday', 'Thursday'],
  lab_times: ['Morning'],
  lab_price: '$100–$189',
  lab_task: 'Chasing invoices'
};
const labFields = ml => JSON.parse(ml.body).fields;

test('a waiting-list signup joins the Business Labs waiting list and nothing else', async () => {
  const { res, ml } = await run(makeReq('POST', LAB_VALID));
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body, { ok: true, status: 'registered', emailSent: true });
  const sent = JSON.parse(ml.body);
  assert.deepEqual(sent.groups, [LAB_GROUP]);
  assert.equal(sent.email, 'sam@example.com');
});

test('a waiting-list signup is active, so no confirmation link is required', async () => {
  const { ml } = await run(makeReq('POST', LAB_VALID));
  assert.equal(JSON.parse(ml.body).status, 'active');
});

test('a caller cannot steer a waiting-list signup into another group', async () => {
  const { ml } = await run(makeReq('POST',
    Object.assign({}, LAB_VALID, { groups: [THOUGHT_LEADER_GROUP], groupId: THOUGHT_LEADER_GROUP })));
  assert.deepEqual(JSON.parse(ml.body).groups, [LAB_GROUP]);
});

test('the old AIUSI account is never referenced by a waiting-list signup', async () => {
  const { calls } = await run(makeReq('POST', LAB_VALID));
  for (const c of calls) {
    assert(!c.url.includes(AIUSI_ACCOUNT), 'AIUSI id in a request URL');
    assert(!c.body.includes(AIUSI_ACCOUNT), 'AIUSI id in a request body');
  }
});

test('every waiting-list answer is recorded, with multi-selects joined', async () => {
  const { ml } = await run(makeReq('POST', LAB_VALID));
  const f = labFields(ml);
  assert.equal(f.name, 'Sam Trader');
  assert.equal(f.lab_business, 'Trader & Co');
  assert.equal(f.lab_role, 'Small business owner');
  assert.equal(f.lab_topics,
    'Build Your AI-Powered Business Assistant; Other AI business workflows');
  assert.equal(f.lab_wednesday, 'Yes');
  assert.equal(f.lab_days, 'Monday; Thursday');
  assert.equal(f.lab_times, 'Morning');
  assert.equal(f.lab_price, '$100–$189');
  assert.equal(f.lab_task, 'Chasing invoices');
});

test('the two waiting-list consents are recorded separately, with wording from the server', async () => {
  const { ml } = await run(makeReq('POST', LAB_VALID));
  const f = labFields(ml);
  assert.equal(f.lab_requirements,
    'Acknowledged in-person attendance, laptop and AI subscription fee requirements');
  assert.equal(f.lab_consent, 'Agreed to Q1 2027 Business Labs email updates');
  assert.notEqual(f.lab_requirements, f.lab_consent, 'the two consents must not be conflated');
});

test('waiting-list consent wording cannot be supplied by the caller', async () => {
  const { ml } = await run(makeReq('POST', Object.assign({}, LAB_VALID, {
    lab_consent: 'INJECTED', lab_requirements: 'INJECTED', consentWording: 'INJECTED'
  })));
  assert(!ml.body.includes('INJECTED'));
});

test('a custom investment amount is normalised to USD', async () => {
  for (const [input, expected] of [['250', '$250.00'], [189.5, '$189.50'], ['0', '$0.00']]) {
    const { ml } = await run(makeReq('POST',
      Object.assign({}, LAB_VALID, { lab_price: 'other', lab_price_other: input })));
    assert.equal(labFields(ml).lab_price, expected, 'for input ' + input);
  }
});

test('a nonsensical custom amount is refused and nothing is written', async () => {
  for (const bad of ['abc', '', -5, null, undefined, 1e9]) {
    const { res, ml } = await run(makeReq('POST',
      Object.assign({}, LAB_VALID, { lab_price: 'other', lab_price_other: bad })));
    assert.equal(res.statusCode, 400, 'for ' + bad);
    assert.equal(res.body.error, 'price_required');
    assert.equal(ml, undefined);
  }
});

test('an answer outside the published options is refused', async () => {
  const cases = [
    [{ lab_role: 'Chief Wizard' }, 'role_required'],
    [{ lab_topics: ['Something else entirely'] }, 'topics_required'],
    [{ lab_days: ['Sunday'] }, 'days_required'],
    [{ lab_times: ['Midnight'] }, 'times_required'],
    [{ lab_wednesday: 'Maybe' }, 'wednesday_required'],
    [{ lab_price: '$1–$2' }, 'price_required']
  ];
  for (const [patch, code] of cases) {
    const { res, ml } = await run(makeReq('POST', Object.assign({}, LAB_VALID, patch)));
    assert.equal(res.statusCode, 400, JSON.stringify(patch));
    assert.equal(res.body.error, code, JSON.stringify(patch));
    assert.equal(ml, undefined, 'nothing may be written for ' + code);
  }
});

test('every required waiting-list answer is enforced server-side', async () => {
  const cases = [
    [{ lab_business: '   ' }, 'business_required'],
    [{ lab_role: '' }, 'role_required'],
    [{ lab_topics: [] }, 'topics_required'],
    [{ lab_wednesday: '' }, 'wednesday_required'],
    [{ lab_days: [] }, 'days_required'],
    [{ lab_times: [] }, 'times_required'],
    [{ lab_price: '' }, 'price_required'],
    [{ lab_task: '  ' }, 'task_required'],
    [{ requirements: false }, 'requirements_required'],
    [{ consent: false }, 'consent_required'],
    [{ name: '' }, 'name_required'],
    [{ email: 'nope' }, 'invalid_email']
  ];
  for (const [patch, code] of cases) {
    const { res, ml, resend } = await run(makeReq('POST', Object.assign({}, LAB_VALID, patch)));
    assert.equal(res.statusCode, 400, JSON.stringify(patch));
    assert.equal(res.body.error, code, JSON.stringify(patch));
    assert.equal(ml, undefined, 'nothing written for ' + code);
    assert.equal(resend, undefined, 'no email for ' + code);
  }
});

test('a single-value multi-select answer is still accepted', async () => {
  const { res, ml } = await run(makeReq('POST', Object.assign({}, LAB_VALID,
    { lab_topics: 'Build Your Automated Marketing System', lab_days: 'Friday' })));
  assert.equal(res.statusCode, 200);
  assert.equal(labFields(ml).lab_topics, 'Build Your Automated Marketing System');
  assert.equal(labFields(ml).lab_days, 'Friday');
});

test('duplicate answers in a multi-select are not repeated', async () => {
  const { ml } = await run(makeReq('POST',
    Object.assign({}, LAB_VALID, { lab_days: ['Monday', 'Monday', 'Friday'] })));
  assert.equal(labFields(ml).lab_days, 'Monday; Friday');
});

test('the waiting-list and workshop journeys do not leak fields into each other', async () => {
  const lab = await run(makeReq('POST', LAB_VALID));
  for (const key of ['arl_role', 'arl_goal', 'arl_consent', 'arl_marketing']) {
    assert(!(key in labFields(lab.ml)), key + ' should not appear on a waiting-list signup');
  }
  const workshop = await run(makeReq('POST', VALID));
  for (const key of Object.keys(labFields(lab.ml))) {
    if (key === 'name') continue;
    assert(!(key in labFields(workshop.ml)), key + ' should not appear on a workshop registration');
  }
});

test('the managed accepts_marketing field is not written by a waiting-list signup', async () => {
  const { ml } = await run(makeReq('POST', LAB_VALID));
  assert(!ml.body.includes('accepts_marketing'));
  assert(!ml.body.includes('httpsmailerlitecom'));
});

test('the waiting list has no cutoff', async () => {
  for (const now of [Date.UTC(2027, 5, 1), Date.UTC(2030, 0, 1)]) {
    const { res } = await run(makeReq('POST', LAB_VALID), { now });
    assert.equal(res.statusCode, 200, 'the waiting list should not close');
  }
});

test('the acknowledgement says the waiting list is not a place, and promises nothing unapproved', async () => {
  const { resend } = await run(makeReq('POST', LAB_VALID));
  const sent = JSON.parse(resend.body);
  assert.equal(sent.subject, 'You are on the Business Labs priority waiting list');
  assert.notEqual(sent.subject, 'Your workshop registration is confirmed');
  for (const body of [sent.text, sent.html]) {
    assert(/not a confirmed place/i.test(body), 'must state it is not a place in a lab');
    assert(/registration has not opened/i.test(body), 'must say registration has not opened');
    assert(/when registration opens/i.test(body), 'must say what happens next');
    // Nothing invented: no price, date, priority window or eligibility rule.
    assert(!/48[- ]hour|early access|priority registration window/i.test(body), 'priority promise present');
    assert(!/\$\d/.test(body), 'a price appears in the acknowledgement');
    assert(!/January|February|March|2027/.test(body), 'a date appears in the acknowledgement');
    assert(!/zoom|teams|meet\.google/i.test(body), 'a platform appears in the acknowledgement');
  }
});

test('a workshop registration still gets the workshop email, not the waiting-list one', async () => {
  const { resend } = await run(makeReq('POST', VALID));
  const sent = JSON.parse(resend.body);
  assert.equal(sent.subject, 'Your workshop registration is confirmed');
  assert(!/waiting list/i.test(sent.text));
});

test('someone already on the waiting list is told, and gets no second email', async () => {
  const { res, ml, resend } = await run(makeReq('POST', LAB_VALID),
    { existingGroups: [LAB_GROUP] });
  assert.deepEqual(res.body, { ok: true, status: 'already_registered', emailSent: false });
  assert.equal(ml, undefined, 'duplicate record written');
  assert.equal(resend, undefined, 'duplicate acknowledgement sent');
});

test('being registered for a December workshop does not count as being on the waiting list', async () => {
  const { res, ml } = await run(makeReq('POST', LAB_VALID), { existingGroups: [THOUGHT_LEADER_GROUP] });
  assert.equal(res.body.status, 'registered');
  assert.deepEqual(JSON.parse(ml.body).groups, [LAB_GROUP]);
});

test('a waiting-list signup has its own idempotency key', async () => {
  const a = await run(makeReq('POST', LAB_VALID));
  const b = await run(makeReq('POST', LAB_VALID));
  assert.equal(a.resend.headers['Idempotency-Key'], b.resend.headers['Idempotency-Key']);
  const workshop = await run(makeReq('POST', Object.assign({}, VALID, { email: 'sam@example.com' })));
  assert.notEqual(a.resend.headers['Idempotency-Key'],
    workshop.resend.headers['Idempotency-Key'], 'keys collide across journeys');
});

test('a MailerLite failure on a waiting-list signup sends no acknowledgement', async () => {
  const { res, resend } = await run(makeReq('POST', LAB_VALID), { mlOk: false });
  assert.equal(res.statusCode, 502);
  assert.deepEqual(res.body, { error: 'registration_failed' });
  assert.equal(resend, undefined);
});

test('a Resend failure on a waiting-list signup keeps the signup', async () => {
  const { res, ml, logs } = await run(makeReq('POST', LAB_VALID), { resendOk: false });
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body, { ok: true, status: 'registered', emailSent: false });
  assert(ml, 'the signup itself must stand');
  assert(logs.join('\n').includes('reason=rejected'));
  assert(!logs.join('\n').includes('sam@example.com'), 'full address logged');
});

test('CORS applies to the waiting list too', async () => {
  const good = await run(makeReq('POST', LAB_VALID, { origin: 'https://arrelladvisory.com' }));
  assert.equal(good.res.statusCode, 200);
  const bad = await run(makeReq('POST', LAB_VALID, { origin: 'https://evil.example' }));
  assert.equal(bad.res.statusCode, 403);
  assert.equal(bad.ml, undefined);
});

test('the allowlist holds exactly the three approved destinations', () => {
  assert.deepEqual(Object.keys(handler.WORKSHOPS).sort(),
    ['ai-powered-thought-leader', 'business-labs-waiting-list', 'linkedin-profile-discovery']);
  assert.equal(handler.WORKSHOPS['business-labs-waiting-list'].groupId, LAB_GROUP);
  assert.equal(handler.WORKSHOPS['business-labs-waiting-list'].kind, 'waiting-list');
  assert.equal(handler.WORKSHOPS['business-labs-waiting-list'].closesAt, undefined);
});

/* ---- consent separation ----------------------------------------------- */

test('a waiting-list signup records no marketing consent, even if one is injected', async () => {
  for (const injected of [true, 'true', 1]) {
    const { ml } = await run(makeReq('POST',
      Object.assign({}, LAB_VALID, { marketing: injected, accepts_marketing: injected })));
    const body = ml.body;
    const f = labFields(ml);
    assert(!('arl_marketing' in f), 'arl_marketing must not appear on a waiting-list signup');
    assert(!('marketing' in f), 'a marketing field must not appear on a waiting-list signup');
    assert(!body.includes('accepts_marketing'), 'the managed field must not be written');
    assert(!body.includes(handler.MARKETING_WORDING_YES),
      'December marketing wording must not reach a waiting-list signup');
    /* The only consents recorded are the two the page asks for. */
    const consentKeys = Object.keys(f).filter(k => /consent|marketing|requirements/.test(k));
    assert.deepEqual(consentKeys.sort(), ['lab_consent', 'lab_requirements']);
  }
});

test('the required waiting-list consent authorises Business Labs communications specifically', async () => {
  const { ml } = await run(makeReq('POST', LAB_VALID));
  const wording = labFields(ml).lab_consent;
  assert.match(wording, /Business Labs/, 'the consent must name Business Labs');
  assert.equal(wording, 'Agreed to Q1 2027 Business Labs email updates');
  // It is not a general marketing permission.
  assert(!/all Arrell Advisory|any Arrell Advisory|general/i.test(wording));
});

test('the two waiting-list consents are never granted by default', async () => {
  // Neither can be inferred: each must be explicitly true in the request.
  const withoutConsent = await run(makeReq('POST',
    Object.assign({}, LAB_VALID, { consent: undefined })));
  assert.equal(withoutConsent.res.body.error, 'consent_required');
  assert.equal(withoutConsent.ml, undefined);
  const withoutRequirements = await run(makeReq('POST',
    Object.assign({}, LAB_VALID, { requirements: undefined })));
  assert.equal(withoutRequirements.res.body.error, 'requirements_required');
  assert.equal(withoutRequirements.ml, undefined);
  // A truthy-but-not-true value is not consent either.
  for (const sloppy of ['yes', 1, 'true', {}]) {
    const a = await run(makeReq('POST', Object.assign({}, LAB_VALID, { consent: sloppy })));
    assert.equal(a.res.body.error, 'consent_required', 'consent accepted from ' + JSON.stringify(sloppy));
    const b = await run(makeReq('POST', Object.assign({}, LAB_VALID, { requirements: sloppy })));
    assert.equal(b.res.body.error, 'requirements_required',
      'requirements accepted from ' + JSON.stringify(sloppy));
  }
});

test('December marketing consent stays optional, separate and off unless given', async () => {
  const off = await run(makeReq('POST', Object.assign({}, VALID, { marketing: false })));
  const on = await run(makeReq('POST', Object.assign({}, VALID, { marketing: true })));
  const omitted = await run(makeReq('POST', (() => {
    const b = Object.assign({}, VALID); delete b.marketing; return b;
  })()));
  assert.equal(JSON.parse(off.ml.body).fields.arl_marketing, handler.MARKETING_WORDING_NO);
  assert.equal(JSON.parse(on.ml.body).fields.arl_marketing, handler.MARKETING_WORDING_YES);
  assert.equal(JSON.parse(omitted.ml.body).fields.arl_marketing, handler.MARKETING_WORDING_NO,
    'an omitted marketing choice must never count as granted');
  // Registration consent is unaffected by the marketing answer in every case.
  for (const r of [off, on, omitted]) {
    assert.equal(JSON.parse(r.ml.body).fields.arl_consent, handler.CONSENT_WORDING);
  }
  // And no lab consent leaks into a December registration.
  assert(!off.ml.body.includes('lab_consent'));
});

test('the waiting-list acknowledgement describes the list, not a marketing subscription', async () => {
  const { resend } = await run(makeReq('POST', LAB_VALID));
  const sent = JSON.parse(resend.body);
  for (const body of [sent.text, sent.html]) {
    assert(/priority waiting list/i.test(body), 'must name the waiting list');
    assert(/not a confirmed place/i.test(body));
    // It must not describe itself as a newsletter or marketing subscription.
    assert(!/newsletter|unsubscribe from marketing|marketing list/i.test(body));
  }
});

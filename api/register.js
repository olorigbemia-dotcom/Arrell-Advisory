/* Server-side registration endpoint for the December 2026 AI Ready Leaders workshops.
 *
 * Runs as a Vercel Function. The public website is static (GitHub Pages) and calls
 * this cross-origin. Every secret stays here, in Vercel environment variables:
 * nothing in this file, the repository, the browser, or any response body.
 *
 * Serves two journeys, told apart by the slug the browser sends:
 *   workshop     - a December AI Ready Leaders workshop registration
 *   waiting-list - the Business Labs priority waiting list
 *
 * Flow: validate the request -> resolve the group from a fixed allowlist -> add
 * the subscriber to MailerLite -> send the Resend confirmation. A failure before
 * MailerLite accepts the registration never sends an email, and a Resend failure
 * never undoes a registration that MailerLite already accepted.
 */
'use strict';

const crypto = require('node:crypto');

const ML_API = 'https://connect.mailerlite.com/api';
const RESEND_API = 'https://api.resend.com/emails';

/* The browser sends a workshop slug. The group id is resolved only from this
 * table, so a caller cannot register anyone into a group of its choosing.
 * closesAt is an absolute instant (2:00 p.m. Central = 20:00 UTC in December,
 * CST being UTC-6), so the cutoff does not depend on the server's timezone. */
const WORKSHOPS = {
  'ai-powered-thought-leader': {
    kind: 'workshop',
    groupId: '205820542965516161',
    name: "The AI-Powered Thought Leader: What's Now Possible?",
    /* Rescheduled from 11 to 29 December 2026. Same hour: 20:00 UTC is
       2:00 p.m. CST, an hour after the session starts, as before. Without
       this the server would refuse every registration as past its cutoff. */
    closesAt: Date.UTC(2026, 11, 29, 20, 0, 0)
  },
  'linkedin-profile-discovery': {
    kind: 'workshop',
    groupId: '205820543329372044',
    name: 'Is Your LinkedIn Profile Working for You?',
    closesAt: Date.UTC(2026, 11, 15, 20, 0, 0)
  },
  /* Joining this list is not a place in a lab. No cutoff: the list stays open
     until registration opens, and that date is not set here. */
  'business-labs-waiting-list': {
    kind: 'waiting-list',
    groupId: '205820544640092095',
    name: 'AI Business Implementation Labs'
  }
};

/* The wording recorded against each consent. Held here, not taken from the
 * request, so a caller cannot write arbitrary text into the consent record.
 * These must stay identical to the labels on the registration pages. */
const CONSENT_WORDING =
  'Agreed to the processing of these details to respond to my request under the Privacy Policy';
const MARKETING_WORDING_YES =
  'Agreed to occasional email updates from Arrell Advisory';
const MARKETING_WORDING_NO = 'Not requested';

/* Business Labs. Both checkboxes are required and recorded separately: one is
 * acknowledgement of what taking part demands, the other is email consent.
 * These must stay identical to the labels on the waiting-list page. */
const LAB_REQUIREMENTS_WORDING =
  'Acknowledged in-person attendance, laptop and AI subscription fee requirements';
const LAB_CONSENT_WORDING =
  'Agreed to Q1 2027 Business Labs email updates';

/* Answers are accepted only from these sets, so a caller cannot write
 * arbitrary text into a field. They mirror the options on the page. */
const LAB_ROLES = ['Small business owner', 'Entrepreneur or independent professional',
  'Business manager or team leader', 'Business employee', 'Aspiring business owner', 'Other'];
const LAB_TOPICS = ['Build Your AI-Powered Business Assistant',
  'Build Your Automated Marketing System', 'Turn More Inquiries into Customers with AI',
  'Other AI business workflows'];
const LAB_DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
const LAB_TIMES = ['Morning', 'Afternoon', 'Evening'];
const LAB_PRICE_BANDS = ['$100\u2013$189', '$189\u2013$399'];
const LAB_WEDNESDAY = ['Yes', 'No'];

const MAX = { name: 120, email: 254, role: 160, goal: 600, business: 160, task: 1000 };
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i;

function allowedOrigins() {
  return String(process.env.ALLOWED_ORIGINS || '')
    .split(',').map(s => s.trim()).filter(Boolean);
}

function corsHeaders(origin) {
  const list = allowedOrigins();
  const headers = {
    'Vary': 'Origin',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400'
  };
  if (origin && list.includes(origin)) headers['Access-Control-Allow-Origin'] = origin;
  return headers;
}

/* Never log a full address or anything that came back from an upstream API. */
function redact(email) {
  const at = String(email || '').indexOf('@');
  if (at < 1) return '(none)';
  return String(email)[0] + '***' + String(email).slice(at);
}

function send(res, status, headers, body) {
  res.statusCode = status;
  for (const [k, v] of Object.entries(headers)) res.setHeader(k, v);
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

function readBody(req) {
  if (req.body && typeof req.body === 'object') return Promise.resolve(req.body);
  if (typeof req.body === 'string') {
    try { return Promise.resolve(JSON.parse(req.body)); } catch { return Promise.resolve(null); }
  }
  /* No parsed body and nothing to read from: treat it as an empty request
     rather than assuming req is a readable stream. */
  if (!req || typeof req.on !== 'function') return Promise.resolve(null);
  return new Promise(resolve => {
    let raw = '';
    req.on('data', c => { raw += c; if (raw.length > 100000) req.destroy(); });
    req.on('end', () => { try { resolve(JSON.parse(raw)); } catch { resolve(null); } });
    req.on('error', () => resolve(null));
  });
}

function mlHeaders() {
  return {
    'Content-Type': 'application/json',
    'Accept': 'application/json',
    'Authorization': 'Bearer ' + process.env.MAILERLITE_API_TOKEN
  };
}

/* true when this email is already in this workshop's group. */
async function alreadyRegistered(email, groupId) {
  const r = await fetch(`${ML_API}/subscribers/${encodeURIComponent(email)}`, {
    headers: mlHeaders()
  });
  if (r.status === 404) return false;
  if (!r.ok) return false;              // treat as not-registered; the add is idempotent
  const data = await r.json().catch(() => null);
  const groups = (data && data.data && data.data.groups) || [];
  return groups.some(g => String(g.id) === String(groupId));
}

/* Accepts only members of `allowed`, joined with '; ' as the existing waiting
   list has always recorded them. Returns null when nothing valid was sent. */
function pickMany(value, allowed) {
  const list = Array.isArray(value) ? value : (value == null ? [] : [value]);
  const chosen = [];
  for (const v of list) {
    const str = String(v);
    if (allowed.includes(str) && !chosen.includes(str)) chosen.push(str);
  }
  return chosen.length ? chosen.join('; ') : null;
}

/* A band as shown on the page, or a custom amount normalised to USD exactly as
   the page has always sent it. */
function labPrice(body) {
  const band = String(body.lab_price == null ? '' : body.lab_price);
  if (LAB_PRICE_BANDS.includes(band)) return band;
  if (band === 'other') {
    /* Blank must not become $0.00: Number('') is 0, and an unanswered amount
       is not an answer. An explicit 0 is accepted. */
    const raw = String(body.lab_price_other == null ? '' : body.lab_price_other).trim();
    if (!raw) return null;
    const amount = Number(raw);
    if (!Number.isFinite(amount) || amount < 0 || amount > 1000000) return null;
    return '$' + amount.toFixed(2);
  }
  return null;
}

/* Returns { error } or { fields }. Every answer is checked here, not trusted. */
function validateWaitingList(body) {
  const business = String(body.lab_business || '').trim().slice(0, MAX.business);
  const task = String(body.lab_task || '').trim().slice(0, MAX.task);
  const role = String(body.lab_role || '');
  const wednesday = String(body.lab_wednesday || '');
  if (!business) return { error: 'business_required' };
  if (!LAB_ROLES.includes(role)) return { error: 'role_required' };
  const topics = pickMany(body.lab_topics, LAB_TOPICS);
  if (!topics) return { error: 'topics_required' };
  if (!LAB_WEDNESDAY.includes(wednesday)) return { error: 'wednesday_required' };
  const days = pickMany(body.lab_days, LAB_DAYS);
  if (!days) return { error: 'days_required' };
  const times = pickMany(body.lab_times, LAB_TIMES);
  if (!times) return { error: 'times_required' };
  const price = labPrice(body);
  if (!price) return { error: 'price_required' };
  if (!task) return { error: 'task_required' };
  if (body.requirements !== true) return { error: 'requirements_required' };
  return {
    fields: {
      lab_business: business,
      lab_role: role,
      lab_topics: topics,
      lab_wednesday: wednesday,
      lab_days: days,
      lab_times: times,
      lab_price: price,
      lab_task: task,
      /* Wording held here, never taken from the request. */
      lab_requirements: LAB_REQUIREMENTS_WORDING,
      lab_consent: LAB_CONSENT_WORDING
    }
  };
}

function workshopFields(entry) {
  return {
    name: entry.name,
    arl_role: entry.role,
    arl_goal: entry.goal,
    arl_consent: CONSENT_WORDING,
    arl_marketing: entry.marketing ? MARKETING_WORDING_YES : MARKETING_WORDING_NO
  };
}

async function addToMailerLite(entry, workshop) {
  const r = await fetch(`${ML_API}/subscribers`, {
    method: 'POST',
    headers: mlHeaders(),
    body: JSON.stringify({
      email: entry.email,
      status: 'active',                 // no double opt-in on an API registration
      groups: [workshop.groupId],
      fields: Object.assign({ name: entry.name }, entry.fields)
    })
  });
  return r.ok;
}

function confirmationText(name, workshopName) {
  return `Hello ${name},

Thank you for registering for ${workshopName} with Arrell Advisory.

Your registration has been successfully received, and we're looking forward to having you join us.

What happens next?

We'll send the workshop joining link and attendance instructions to this email address closer to the session. Please keep an eye on your inbox so you don't miss any updates.

If you have questions about your registration, simply reply to this email or contact hello@arrelladvisory.com.

We look forward to seeing you!

Warm regards,
Arrell Advisory
Build AI capability. Keep your judgment.`;
}

/* The waiting list is not a place in a lab, and this says so. It promises no
   date, price, priority window or eligibility, because none is approved. */
function waitingListText(name, programme) {
  return `Hello ${name},

Thank you for joining the priority waiting list for the Arrell Advisory ${programme}.

Your details and preferences have been recorded, and your answers help shape the day and time of each lab.

Please note that joining the waiting list is not a confirmed place in a lab. Places are limited and registration has not opened yet.

What happens next?

We will email you at this address when registration opens, with what you need to take part.

If you have questions, simply reply to this email or contact hello@arrelladvisory.com.

Warm regards,
Arrell Advisory
Build AI capability. Keep your judgment.`;
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function confirmationHtml(name, workshopName) {
  const n = escapeHtml(name);
  const w = escapeHtml(workshopName);
  return `<!doctype html><html><body style="margin:0;padding:0;background:#f6f5f1">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f6f5f1">
<tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:4px">
<tr><td style="padding:32px 32px 8px;background:#172239">
<p style="margin:0;font:600 18px/1.3 Georgia,'Times New Roman',serif;color:#ffffff">Arrell Advisory</p>
<p style="margin:4px 0 0;font:400 13px/1.4 Arial,Helvetica,sans-serif;color:#c8ab6e">AI Ready Leaders</p>
</td></tr>
<tr><td style="padding:28px 32px;font:400 15px/1.6 Arial,Helvetica,sans-serif;color:#222">
<p style="margin:0 0 16px">Hello ${n},</p>
<p style="margin:0 0 16px">Thank you for registering for <strong>${w}</strong> with Arrell Advisory.</p>
<p style="margin:0 0 20px">Your registration has been successfully received, and we&rsquo;re looking forward to having you join us.</p>
<p style="margin:0 0 8px;font-weight:600">What happens next?</p>
<p style="margin:0 0 16px">We&rsquo;ll send the workshop joining link and attendance instructions to this email address closer to the session. Please keep an eye on your inbox so you don&rsquo;t miss any updates.</p>
<p style="margin:0 0 20px">If you have questions about your registration, simply reply to this email or contact <a href="mailto:hello@arrelladvisory.com" style="color:#172239">hello@arrelladvisory.com</a>.</p>
<p style="margin:0 0 20px">We look forward to seeing you!</p>
<p style="margin:0">Warm regards,<br>Arrell Advisory</p>
<p style="margin:16px 0 0;font-size:13px;color:#555">Build AI capability. Keep your judgment.</p>
</td></tr></table></td></tr></table></body></html>`;
}

/* Sends the confirmation. Returns { sent, reason, detail }:
 *   reason 'sent'           - Resend accepted it
 *   reason 'not_configured' - a required variable is unset, so Resend was never called
 *   reason 'rejected'       - Resend answered with an error status
 *   reason 'request_failed' - the request itself threw or timed out
 * detail is written for the log and never contains a credential: it carries
 * variable NAMES when configuration is missing, and Resend's own status, name
 * and message when a request is refused. */
function waitingListHtml(name, programme) {
  const n = escapeHtml(name);
  const p = escapeHtml(programme);
  return `<!doctype html><html><body style="margin:0;padding:0;background:#f6f5f1">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f6f5f1">
<tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:4px">
<tr><td style="padding:32px 32px 8px;background:#172239">
<p style="margin:0;font:600 18px/1.3 Georgia,'Times New Roman',serif;color:#ffffff">Arrell Advisory</p>
<p style="margin:4px 0 0;font:400 13px/1.4 Arial,Helvetica,sans-serif;color:#c8ab6e">AI Business Implementation Labs</p>
</td></tr>
<tr><td style="padding:28px 32px;font:400 15px/1.6 Arial,Helvetica,sans-serif;color:#222">
<p style="margin:0 0 16px">Hello ${n},</p>
<p style="margin:0 0 16px">Thank you for joining the priority waiting list for the Arrell Advisory <strong>${p}</strong>.</p>
<p style="margin:0 0 16px">Your details and preferences have been recorded, and your answers help shape the day and time of each lab.</p>
<p style="margin:0 0 20px;padding:12px 14px;background:#f6f5f1;border-left:3px solid #c8ab6e">Please note that joining the waiting list is <strong>not a confirmed place</strong> in a lab. Places are limited and registration has not opened yet.</p>
<p style="margin:0 0 8px;font-weight:600">What happens next?</p>
<p style="margin:0 0 16px">We&rsquo;ll email you at this address when registration opens, with what you need to take part.</p>
<p style="margin:0 0 20px">If you have questions, simply reply to this email or contact <a href="mailto:hello@arrelladvisory.com" style="color:#172239">hello@arrelladvisory.com</a>.</p>
<p style="margin:0">Warm regards,<br>Arrell Advisory</p>
<p style="margin:16px 0 0;font-size:13px;color:#555">Build AI capability. Keep your judgment.</p>
</td></tr></table></td></tr></table></body></html>`;
}

async function sendConfirmation(entry, workshop) {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.REGISTRATION_FROM;
  const replyTo = process.env.REGISTRATION_REPLY_TO;

  /* Distinguish "never attempted" from "refused". Only names are reported. */
  const missing = [];
  if (!key) missing.push('RESEND_API_KEY');
  if (!from) missing.push('REGISTRATION_FROM');
  if (missing.length) {
    return { sent: false, reason: 'not_configured',
             detail: 'unset: ' + missing.join(', ') };
  }

  try {
    /* Inside the try: a failure here must not escape and must not be mistaken
       for a failed registration. The same key for a repeat of the same
       registration, so Resend itself will not send the confirmation twice. */
    const idem = 'arl-' + entry.slug + '-' +
      crypto.createHash('sha256').update(entry.email.toLowerCase()).digest('hex').slice(0, 32);
    const r = await fetch(RESEND_API, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ' + key,
        'Idempotency-Key': idem
      },
      body: JSON.stringify({
        from,
        to: [entry.email],
        ...(replyTo ? { reply_to: replyTo } : {}),
        subject: workshop.kind === 'waiting-list'
          ? 'You are on the Business Labs priority waiting list'
          : 'Your workshop registration is confirmed',
        text: workshop.kind === 'waiting-list'
          ? waitingListText(entry.name, workshop.name)
          : confirmationText(entry.name, workshop.name),
        html: workshop.kind === 'waiting-list'
          ? waitingListHtml(entry.name, workshop.name)
          : confirmationHtml(entry.name, workshop.name)
      })
    });
    if (r.ok) return { sent: true, reason: 'sent', status: r.status };

    /* Resend names the reason in the body. Neither field carries a credential. */
    let name = '', message = '';
    try {
      const body = await r.json();
      const err = (body && body.error) || body || {};
      name = String(err.name || '');
      message = String(err.message || '');
    } catch { /* the body was not JSON; the status alone has to do */ }
    return {
      sent: false, reason: 'rejected', status: r.status,
      detail: 'status=' + r.status +
              (name ? ' name=' + name : '') +
              (message ? ' message=' + message.slice(0, 200) : '')
    };
  } catch (err) {
    return {
      sent: false, reason: 'request_failed',
      detail: ((err && err.name) || 'Error') +
              (err && err.message ? ': ' + String(err.message).slice(0, 200) : '')
    };
  }
}

module.exports = async function handler(req, res) {
  const origin = req.headers && req.headers.origin;
  const cors = corsHeaders(origin);

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    for (const [k, v] of Object.entries(cors)) res.setHeader(k, v);
    return res.end();
  }

  if (req.method !== 'POST') return send(res, 405, cors, { error: 'method_not_allowed' });

  /* A browser request must come from a known origin. */
  if (origin && !allowedOrigins().includes(origin)) {
    return send(res, 403, cors, { error: 'forbidden' });
  }

  const body = await readBody(req);
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return send(res, 400, cors, { error: 'bad_request' });
  }

  const workshop = WORKSHOPS[String(body.workshop || '')];
  if (!workshop) return send(res, 400, cors, { error: 'unknown_workshop' });

  /* Only a dated workshop closes. The waiting list has no cutoff. */
  if (typeof workshop.closesAt === 'number' && Date.now() > workshop.closesAt) {
    return send(res, 410, cors, { error: 'registration_closed' });
  }

  const name = String(body.name || '').trim().slice(0, MAX.name);
  const email = String(body.email || '').trim().slice(0, MAX.email);
  const role = String(body.role || '').trim().slice(0, MAX.role);
  const goal = String(body.goal || '').trim().slice(0, MAX.goal);
  const marketing = body.marketing === true;

  if (!name) return send(res, 400, cors, { error: 'name_required' });
  if (!EMAIL_RE.test(email)) return send(res, 400, cors, { error: 'invalid_email' });
  if (body.consent !== true) return send(res, 400, cors, { error: 'consent_required' });

  /* Each journey has its own answers. Both are validated here, and the values
     written are built here, so nothing from the request reaches a field
     unchecked. */
  let fields;
  if (workshop.kind === 'waiting-list') {
    const checked = validateWaitingList(body);
    if (checked.error) return send(res, 400, cors, { error: checked.error });
    fields = checked.fields;
  } else {
    fields = workshopFields({ name, role, goal, marketing });
  }

  if (!process.env.MAILERLITE_API_TOKEN) {
    console.error('[register] MAILERLITE_API_TOKEN is not configured');
    return send(res, 500, cors, { error: 'registration_failed' });
  }

  const entry = { name, email, slug: String(body.workshop), fields };

  try {
    if (await alreadyRegistered(email, workshop.groupId)) {
      return send(res, 200, cors, { ok: true, status: 'already_registered', emailSent: false });
    }
  } catch (err) {
    console.error('[register] duplicate check failed:', err && err.name);
    return send(res, 502, cors, { error: 'registration_failed' });
  }

  let accepted = false;
  try {
    accepted = await addToMailerLite(entry, workshop);
  } catch (err) {
    console.error('[register] MailerLite request failed:', err && err.name);
  }
  if (!accepted) {
    /* Nothing was recorded, so no confirmation is sent and no success claimed. */
    console.error('[register] MailerLite rejected the registration for', redact(email));
    return send(res, 502, cors, { error: 'registration_failed' });
  }

  /* MailerLite has accepted the registration by this point. Nothing that
     happens while sending the confirmation may turn that into a failure, so
     even an unexpected throw is caught here and reported as a delivery
     problem rather than a failed registration. */
  let delivery;
  try {
    delivery = await sendConfirmation(entry, workshop);
  } catch (err) {
    delivery = { sent: false, reason: 'request_failed',
                 detail: ((err && err.name) || 'Error') + ' (uncaught)' };
  }
  if (!delivery || delivery.sent !== true) {
    /* The registration stands. Only the confirmation failed. */
    const reason = (delivery && delivery.reason) || 'request_failed';
    const detail = (delivery && delivery.detail) || 'no detail';
    console.error('[register] confirmation email not delivered for', redact(email),
      'workshop', entry.slug, '| reason=' + reason, '|', detail);
  }
  return send(res, 200, cors,
    { ok: true, status: 'registered', emailSent: delivery ? delivery.sent === true : false });
};

/* Exported for tests. Not part of the HTTP surface. */
module.exports.WORKSHOPS = WORKSHOPS;
module.exports.CONSENT_WORDING = CONSENT_WORDING;
module.exports.MARKETING_WORDING_YES = MARKETING_WORDING_YES;
module.exports.MARKETING_WORDING_NO = MARKETING_WORDING_NO;

/* Server-side registration endpoint for the December 2026 AI Ready Leaders workshops.
 *
 * Runs as a Vercel Function. The public website is static (GitHub Pages) and calls
 * this cross-origin. Every secret stays here, in Vercel environment variables:
 * nothing in this file, the repository, the browser, or any response body.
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
    groupId: '205820542965516161',
    name: "The AI-Powered Thought Leader: What's Now Possible?",
    closesAt: Date.UTC(2026, 11, 11, 20, 0, 0)
  },
  'linkedin-profile-discovery': {
    groupId: '205820543329372044',
    name: 'Is Your LinkedIn Profile Working for You?',
    closesAt: Date.UTC(2026, 11, 15, 20, 0, 0)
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

const MAX = { name: 120, email: 254, role: 160, goal: 600 };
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

async function addToMailerLite(entry, workshop) {
  const r = await fetch(`${ML_API}/subscribers`, {
    method: 'POST',
    headers: mlHeaders(),
    body: JSON.stringify({
      email: entry.email,
      status: 'active',                 // no double opt-in on an API registration
      groups: [workshop.groupId],
      fields: {
        name: entry.name,
        arl_role: entry.role,
        arl_goal: entry.goal,
        arl_consent: CONSENT_WORDING,
        arl_marketing: entry.marketing ? MARKETING_WORDING_YES : MARKETING_WORDING_NO
      }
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
        subject: 'Your workshop registration is confirmed',
        text: confirmationText(entry.name, workshop.name),
        html: confirmationHtml(entry.name, workshop.name)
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

  if (Date.now() > workshop.closesAt) {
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

  if (!process.env.MAILERLITE_API_TOKEN) {
    console.error('[register] MAILERLITE_API_TOKEN is not configured');
    return send(res, 500, cors, { error: 'registration_failed' });
  }

  const entry = { name, email, role, goal, marketing, slug: String(body.workshop) };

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

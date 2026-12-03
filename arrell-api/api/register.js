// AI Ready Leaders workshop registration.
//
// Runs on a separate Vercel project so the MailerLite token stays server
// side; the website itself stays on GitHub Pages and no DNS changes.
// The browser never sees the token: it posts here, this posts to MailerLite.

const WORKSHOPS = {
  // workshop date -> the MailerLite group created for it
  '2026-12-08': { group: '205662997078606987', title: 'The AI-Powered Thought Leader: What’s Now Possible?' },
  '2026-12-11': { group: '205662997407860221', title: 'Is Your LinkedIn Profile Working for You?' },
  '2026-12-19': { group: '205662997754939302', title: 'AI for LinkedIn: Optimize Your Professional Brand' }
};

const ALLOWED_ORIGINS = ['https://www.arrelladvisory.com', 'https://arrelladvisory.com'];
const MIN_FILL_MS = 3000;          // a human does not complete this instantly
const RATE_LIMIT = 5;              // per window, per IP, per warm instance
const RATE_WINDOW_MS = 60_000;
const hits = new Map();            // best effort only; see README

function rateLimited(ip) {
  const now = Date.now();
  const rec = hits.get(ip) || { n: 0, start: now };
  if (now - rec.start > RATE_WINDOW_MS) { rec.n = 0; rec.start = now; }
  rec.n += 1; hits.set(ip, rec);
  if (hits.size > 5000) hits.clear();
  return rec.n > RATE_LIMIT;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export default async function handler(req, res) {
  const origin = req.headers.origin || '';
  if (ALLOWED_ORIGINS.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'method_not_allowed' });
  if (origin && !ALLOWED_ORIGINS.includes(origin))
    return res.status(403).json({ ok: false, error: 'origin_not_allowed' });

  const token = process.env.MAILERLITE_API_TOKEN;
  if (!token) return res.status(503).json({ ok: false, error: 'not_configured' });

  const ip = (req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'unknown';
  if (rateLimited(ip)) return res.status(429).json({ ok: false, error: 'rate_limited' });

  const body = typeof req.body === 'string' ? safeParse(req.body) : (req.body || {});
  if (!body) return res.status(400).json({ ok: false, error: 'bad_request' });

  // spam traps: a filled honeypot or an instant submit is discarded, but the
  // caller is told everything is fine so a bot learns nothing
  if (body._gotcha) return res.status(200).json({ ok: true });
  const elapsed = Number(body.elapsed_ms);
  if (Number.isFinite(elapsed) && elapsed < MIN_FILL_MS) return res.status(200).json({ ok: true });

  const name = String(body.name || '').trim().slice(0, 120);
  const email = String(body.email || '').trim().toLowerCase().slice(0, 254);
  const role = String(body.role || '').trim().slice(0, 160);
  const date = String(body.workshop_date || '').trim();

  const errors = [];
  if (!name) errors.push('name');
  if (!EMAIL.test(email)) errors.push('email');
  if (body.consent !== true && body.consent !== 'true' && body.consent !== 'Agreed') errors.push('consent');
  if (!WORKSHOPS[date]) errors.push('workshop');
  if (errors.length) return res.status(400).json({ ok: false, error: 'validation_failed', fields: errors });

  const workshop = WORKSHOPS[date];
  // Registration group always. The marketing group is only ever touched on an
  // explicit opt-in, and only once an approved group id is configured; with
  // the variable unset, declining and opting in behave identically.
  const marketingGroup = process.env.MAILERLITE_ARL_MARKETING_GROUP_ID || '';
  const optedIn = body.marketing_consent === true || body.marketing_consent === 'true';
  const groups = [workshop.group];
  if (optedIn && marketingGroup) groups.push(marketingGroup);

  try {
    // MailerLite upserts on email, so a repeat submission updates the same
    // subscriber and adds the group rather than creating a duplicate
    const r = await fetch('https://connect.mailerlite.com/api/subscribers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json',
                 Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        email,
        fields: { name, company: role || undefined },
        groups,
        status: 'active'
      })
    });
    if (!r.ok) {
      console.error('mailerlite_status', r.status);   // status only, never the body or the token
      return res.status(502).json({ ok: false, error: 'provider_error' });
    }
    return res.status(200).json({ ok: true, workshop: workshop.title, marketing_opt_in: Boolean(optedIn && marketingGroup) });
  } catch (e) {
    console.error('mailerlite_exception', e && e.name);
    return res.status(502).json({ ok: false, error: 'provider_unreachable' });
  }
}

function safeParse(s) { try { return JSON.parse(s); } catch { return null; } }

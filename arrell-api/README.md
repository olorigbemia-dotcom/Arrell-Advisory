# Arrell API — AI Ready Leaders workshop registration

A separate Vercel project. The website stays on GitHub Pages; only this
endpoint runs server side, so the MailerLite token is never in the browser.

## Why a separate project

`arrelladvisory.com` is served by GitHub Pages, which cannot run server-side
code. The token must not reach the browser, so registrations post to this
endpoint, which talks to MailerLite. No DNS change and no move of the
production site.

## Deploying it (needs an account owner)

1. New Vercel project from this repository, **Root Directory `arrell-api`**.
2. Keep the default `*.vercel.app` hostname.
3. Add environment variables:

   | Name | Value | Notes |
   |---|---|---|
   | `MAILERLITE_API_TOKEN` | the MailerLite API token | **required**; server side only |
   | `MAILERLITE_ARL_MARKETING_GROUP_ID` | a group id | **optional**; leave unset until a marketing group is agreed |

   While `MAILERLITE_ARL_MARKETING_GROUP_ID` is unset, opting in and
   declining behave identically: nobody is added to a marketing audience.

4. Point the workshop forms at `https://<project>.vercel.app/api/register`.

## Endpoint

`POST /api/register` · JSON · CORS limited to `www.arrelladvisory.com` and
`arrelladvisory.com`, `POST` and `OPTIONS` only.

```json
{ "name": "...", "email": "...", "role": "optional",
  "consent": true, "marketing_consent": false,
  "workshop_date": "2026-12-08", "elapsed_ms": 9000, "_gotcha": "" }
```

| Response | Meaning |
|---|---|
| `200 {ok:true}` | registered, or silently discarded as spam |
| `400 validation_failed` | with the offending `fields` |
| `403 origin_not_allowed` | posted from another site |
| `405 method_not_allowed` | not POST |
| `429 rate_limited` | more than 5 per minute from one IP |
| `503 not_configured` | the token env var is missing |
| `502 provider_error` / `provider_unreachable` | MailerLite failed |

## Workshop groups

| Date | Group | Id |
|---|---|---|
| 2026-12-08 | ARL \| Dec 8 2026 \| AI-Powered Thought Leader | 205662997078606987 |
| 2026-12-11 | ARL \| Dec 11 2026 \| LinkedIn Profile | 205662997407860221 |
| 2026-12-19 | ARL \| Dec 19 2026 \| AI for LinkedIn | 205662997754939302 |

A date outside this map is rejected, so an unpublished January to April
workshop cannot be registered for even if someone posts its date directly.

## Consent

`consent` is the required registration and privacy acknowledgement; without
it the request fails. `marketing_consent` is separate, optional and defaults
to false. Registration succeeds when it is declined. Only an explicit opt-in,
*and* a configured marketing group, adds anyone to a marketing audience.

## Known limits

Rate limiting is in-memory, so it is per warm instance rather than global.
It raises the cost of casual abuse but is not a hard guarantee; a durable
store would be needed for that. The honeypot and the minimum fill time are
the primary spam defences.

Transactional confirmation behaviour is unchanged: this endpoint sends no
email. The existing confirmation path still applies.

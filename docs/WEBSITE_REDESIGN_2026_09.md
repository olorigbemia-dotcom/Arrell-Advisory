# September 2026 website redesign

The public positioning now addresses business owners and organizational leaders who want to understand where AI creates value and how to adopt it responsibly. The principal title is Responsible AI Transformation Consultant. Existing principal credentials, employer references, publications, and experience claims are retained at the owner's direction; they were not independently reverified.

## Service architecture

The former three-pillar service model is replaced by a connected journey: Learn, Assess, Align, Design, Adopt, Enable, Govern, Improve. Governance is considered throughout, and clients may enter at any appropriate stage. Services cover literacy, strategic alignment, workflow design, pilot advisory, workforce capability, and organizational governance. Assessment is the separate diagnostic entry point. Technical implementation is explicitly excluded.

## Assessment behavior

The primary assessment has 12 questions across six dimensions. Answers live only in page memory; they are not sent to an endpoint or stored in browser storage. Results are ungated and provide direction for each dimension, not a total score or certification. A low response controls its dimension's recommendation; strengths elsewhere cannot offset it. Unknown responses prompt clarification.

The original 15-question, three-pillar assessment is preserved at `/advanced-governance-assessment`, including its original scoring and email-gated flow. It is labeled as an advanced diagnostic, not a description of technical services Arrell delivers.

## Introductory conversation

Update 2026-12: the site-wide CTA reads "Book an Intro Call". `/strategy` asks for four details (name, work email, organization, what to discuss) plus inquiry-processing consent, sends them through FormSubmit, and an accepted submission shows the Calendly link to choose a time. On phones the form sits directly under the hero. The earlier nine-field version asked for role, team size, AI use, timing and desired support as well.

Since #56 the success message links the Calendly event `arrelladvisory/strategy`. Confirm that event is set up as the intro call (length, price, intake questions) whenever the offer changes.

## URL preservation

| URL | Treatment |
| --- | --- |
| `/` | Redesigned homepage |
| `/methodology` | Outcome-first approach at the same URL |
| `/ai-transformation-readiness-assessment` | New broad adoption assessment |
| `/advanced-governance-assessment` | Preserved original diagnostic |
| `/governance-readiness-assessment` | Existing redirect to primary assessment retained |
| `/principal`, `/training`, `/book`, `/insights` | Preserved with updated navigation and context |
| `/nested-governance-architecture`, `/nga-white-paper` | Preserved IP and research; entry/conversion context updated |
| `/strategy`, `/contact` | Introductory conversation and inquiry flow |
| `/start` | Redirect to unified `/how-we-help` journey |
| `/debrief`, `/speaking` | Existing redirects retained |
| Existing published articles | Preserved; missing ROI article links removed |

GitHub Pages remains the host. Static redirect pages use HTML refresh plus canonical metadata; these are not HTTP 301 responses. Hosting changes would be needed for server-side 301 rules.

## Editing and measurement

This remains a static HTML/CSS/JavaScript site with no build step. Service content is edited in its dedicated HTML file; no CMS was added. Existing training data remains in `data/`. `sitemap.xml` and `robots.txt` cover indexable pages.

Consent-gated analytics hooks cover assessment starts/completions, assessment-to-strategy clicks, resource opens, white-paper entry, and introductory inquiries. `AA_GA_ID` in `scripts.js` remains unset, as in the original site: no analytics destination is active until the owner supplies one. No booking-completed event is emitted for an inquiry. Existing providers and accounts were not reconfigured.

## Validation and limits

Run `node tests/assessment.test.cjs`, `node tests/javascript-syntax.test.cjs`, and `node tests/intake.test.cjs`. The delivery check also scans page links, duplicate IDs, new-page H1s, structured data, and local HTTP routes. Browser visual inspection and real external form delivery were not performed in this session. No test inquiry was sent to the business inbox.

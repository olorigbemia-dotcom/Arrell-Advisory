# About page content and images

The About page introduces Arrell Advisory before Dr. Gbemisola Adetayo. Its founding narrative is based on the owner's December 3, 2026 answers: AI disruption raised questions about autonomy, risk, governance and people; the work began with investment in finding answers, solutions, frameworks and architecture. The owner supplied the agentic-workflow explanation and the chosen meaning of Arrell, “valiant protection.” No founding date or independent etymology is asserted.

The four biography paragraphs are reproduced exactly as supplied by the owner, including names, credentials, publication titles and recognition. These are owner-provided statements; this change does not claim independent credential verification. The supplied banner and question-grid screenshot informed the brief; neither is published as a new image or endorsement strip.

The older duplicate biography, technical-implementation disclaimer, regional session-promise section and credential strip were removed. Published work and one speaking invitation remain. `principal.css` is loaded only by this page; training and workshop pages and their shared presentation are unchanged.

## Existing photographs

- The facilitated discussion photograph reuses the local responsive `arrell-work-session-card-*` files. The owner selected and supplied the original retained at `img/our-work-session.png` for the earlier homepage update. See `docs/photography-manifest.json`, asset `arrell-work-session`, for its existing source exception: photographer, licensing and authenticity were not independently established. No new stock or identity claim is made.
- The portrait retains the existing `img/gbemisola-adetayo-headshot.jpg` (1024 × 1024). Its original photographer and rights record are not supplied in the repository. `img/about/dr-adetayo-{480,800}.{avif,webp}` are ordinary resized/encoded derivatives of that existing site photograph; no crop, enlargement, AI generation or generative edit is used. The original is retained.

The discussion photograph loads eagerly at high priority. The portrait and existing book cover load lazily; all images have explicit dimensions and descriptive alternative text.

## Validation

- `node --test tests/photography.test.cjs tests/javascript-syntax.test.cjs`: 8 passing tests, including the protected-page check.
- Local headless Edge review at 360, 390, 768, 1024, 1440 and 1920 pixels: exact four-paragraph biography match, one H1, valid Organization/Person JSON-LD, all local resources and images loaded, no horizontal overflow or page JavaScript errors. Mobile navigation opened and closed successfully.
- Desktop (1440 px) and phone (390 px) screenshots inspected. The biography stays left-aligned; company and principal sections stack naturally on smaller screens.
- This static site has no build command. No production deployment is asserted by these checks.

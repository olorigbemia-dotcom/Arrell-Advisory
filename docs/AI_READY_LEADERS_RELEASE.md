# AI Ready Leaders release checklist (administrative)

PR #51 is stacked on PR #49. Merge #49 first after its own verification, then update the base of #51 to main. Do not alter the Springfield Business Labs page or its MailerLite form.

December 2026 workshops only: Dec 11 and Dec 15 (free), Dec 23 (paid), all starting at 1:00 p.m. CST. The remaining 2027 workshop pages remain noindex and registration-closed.

Populate public HTTPS form and checkout URLs in ai-ready-leaders/registration-config.js. Use dedicated MailerLite forms for the two free workshops; configure subscriber groups and confirmation/joining emails in MailerLite. For the paid workshop, create or provide approved payment links for $99 early bird and $149 regular; confirm the inclusive Central-time cutoff date. Verify checkout collects attendee details, captures payment successfully and adds the attendee to the appropriate MailerLite group through the approved provider integration. Do not add secrets to the repository. No payment provider, checkout link, form ID or early-bird cutoff was supplied. The draft intentionally does not simulate checkout, accept card details or report registration/payment success. Until configured, the preview offers contact by email; do not release that fallback as the approved registration experience.

Verify actual free registration, paid checkout (sandbox where available), confirmations, correct price and date handling, requirements, keyboard and mobile layout, and consent. Update payment privacy disclosures for the chosen payment provider before release. Do not send campaign mail or publish without approval.

## December schedule update

The owner requested these revised dates on December 3, 2026:

| Workshop | Date | Time (CST) |
| --- | --- | --- |
| The AI-Powered Thought Leader: What's Now Possible? | Friday, December 11, 2026 | 1:00–2:00 p.m. |
| Is Your LinkedIn Profile Working for You? | Tuesday, December 15, 2026 | 1:00–2:00 p.m. |
| AI for LinkedIn: Optimize Your Professional Brand | Wednesday, December 23, 2026 | 1:00–4:00 p.m. |

The original durations are preserved. Catalogue and detail-page dates, date-based visibility and the two free-registration closing times match the revised schedule. Free registration still closes at session end (2:00 p.m. CST / 20:00 UTC), with unchanged workshop slugs and subscriber-group IDs. Existing registration and checkout configuration, confirmation wording, prices, and 2027 workshop dates are unchanged. No announcement or attendee email is sent by this repository update.

Validation: 65 automated checks passed across the December page, server-registration and JavaScript suites. Local Edge reviews at 390 and 1440 pixels confirmed the catalogue/detail dates and times; six browser cutoff checks confirmed availability after the former dates and closure at the new session ends, including a visitor in a different timezone. Server tests cover exact cutoff boundaries and multiple server timezones with all upstream requests mocked. No live registrations or emails were sent.

## Workshop card readability

At the owner's request, the three December catalogue cards no longer show the “Free discovery session” or “Paid Learn & Build lab” labels. Their existing photographs occupy separate 4:3 frames; dates and times appear directly beneath them in normal flow on light backgrounds, followed by the existing titles, descriptions, price where applicable, and workshop links. Revised December 11/15/23 dates, CST times, durations, metadata and registration behavior are preserved. Only the catalogue loads `ai-ready-leaders/workshop-cards.css`; shared training styles and workshop detail pages are unchanged.

Validation: 19 December-page/JavaScript checks passed. Local Edge review at 360, 390, 768, 1024, 1440 and 1920 pixels confirmed all dates below their photographs, no removed labels, no horizontal overflow or missing local assets, aligned desktop buttons and a minimum date-text contrast of 7.49:1. Desktop and phone screenshots were inspected. No registration was submitted.

## Site-wide wording and return navigation

The owner subsequently requested removal of visible “free” and “paid” wording across the entire website. A copy audit of 77 public HTML pages found no remaining visitor-facing occurrences after updates to 23 pages. Workshop headings now use “Discovery” or “Learn & Build”; registration buttons use “Register.” Existing prices remain visible, and eligibility copy still states that subscription fees apply. The Business Labs requirement acknowledgement and its server-recorded text were updated together. One terms sentence uses equivalent wording about interruptions, errors and harmful components. Internal `data-kind` values and registration routing retain their existing identifiers.

All 19 AI Ready Leaders workshop detail pages now have a white/navy “Back to workshops” link with an arrow, a minimum 44-pixel target and visible keyboard focus. The destination remains the catalogue's workshop section, with a larger anchor offset to keep its heading below the fixed navigation. The shared AI Ready Leaders stylesheet is versioned to refresh the new presentation.

Validation: 122 registration, waiting-list, photography and JavaScript checks passed. A contract comparison of all 23 changed HTML pages verified unchanged link destinations, images/scripts, dates, registration metadata, form controls and prices, except the intended matching requirement acknowledgement. Local Edge checks on all 19 detail pages at 390 and 1440 pixels confirmed readable back buttons (15.86:1 text contrast), visible focus, no overflow, correct return navigation and no old wording. Catalogue, Business Labs and terms were also checked in the browser. Screenshots were inspected. No live registrations, messages or emails were sent.

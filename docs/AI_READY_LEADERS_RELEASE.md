# AI Ready Leaders release checklist (administrative)

PR #51 is stacked on PR #49. Merge #49 first after its own verification, then update the base of #51 to main. Do not alter the Springfield Business Labs page or its MailerLite form.

December 2026 workshops only: Dec 8, Dec 11 (free), Dec 19 (paid). The remaining 2027 workshop pages remain noindex and registration-closed.

Populate public HTTPS form and checkout URLs in ai-ready-leaders/registration-config.js. Use dedicated MailerLite forms for the two free workshops; configure subscriber groups and confirmation/joining emails in MailerLite. For the paid workshop, create or provide approved payment links for $99 early bird and $149 regular; confirm the inclusive Central-time cutoff date. Verify checkout collects attendee details, captures payment successfully and adds the attendee to the appropriate MailerLite group through the approved provider integration. Do not add secrets to the repository. No payment provider, checkout link, form ID or early-bird cutoff was supplied. The draft intentionally does not simulate checkout, accept card details or report registration/payment success. Until configured, the preview offers contact by email; do not release that fallback as the approved registration experience.

Verify actual free registration, paid checkout (sandbox where available), confirmations, correct price and date handling, requirements, keyboard and mobile layout, and consent. Update payment privacy disclosures for the chosen payment provider before release. Do not send campaign mail or publish without approval.

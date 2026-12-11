/* Public URLs only. Never include credentials.

   The December 23 paid workshop posts to the private Arrell Advisory
   registration API, which creates the Stripe Checkout Session server-side and
   returns its URL. The amount is never decided here: these labels are display
   only, and the server picks the tier from the same America/Chicago cutoff. */
window.AA_LEADER_REGISTRATION = {
  "ai-powered-thought-leader": { formUrl: "" },
  "linkedin-profile-discovery": { formUrl: "" },
  "ai-for-linkedin": {
    slug: "arl-ai-for-linkedin-2026-12-23",
    endpoint: "https://api.arrelladvisory.com/api/register/arl-ai-for-linkedin-2026-12-23",
    earlyBirdUntil: "2026-12-22",
    earlyBirdLabel: "$99 early bird",
    regularLabel: "$149 regular"
  }
};

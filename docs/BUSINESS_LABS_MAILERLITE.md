# MailerLite activation — Q1 2027 Business Labs
Use existing account 1271838. Do not reuse newsletter form 189648362613507643: its group and consent purpose differ.
1. Create group Arrell Advisory — Q1 2027 Business Labs Waitlist.
2. Create text custom fields with exact keys lab_business, lab_role, lab_topics, lab_days, lab_times, lab_price, lab_task, lab_consent. Use built-in name and email. Multi-select answers are joined with semicolons. Topic values: assistant, marketing, sales, other.
3. Create dedicated embedded form assigned only to the new group; add all fields and configure consent, confirmation and double opt-in as appropriate. Copy its public numeric form ID into FORM in waitlist.js. Do not add API tokens to the public repo.
4. Verify POST support against the actual embed and that every field is retained; the existing newsletter uses GET for email only. If POST is unsupported, use the provider's supported native embedded form rather than placing free-text business details in query URLs.
5. Configure a welcome email after confirmed subscription; announce January registration and the 48-hour exclusive window. Configure actual priority registration separately before opening it.
6. Test with an authorized test address, verify group membership and every custom field, repeat submission behavior, mobile layout and QR route, then merge. Keep existing newsletter untouched. No database service needed.

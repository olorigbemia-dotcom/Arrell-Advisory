# Q1 2027 Business Labs waitlist

The public page at /ai-workshops-springfield/ uses MailerLite account 1271838 and dedicated form 205672304752986108. The form adds people only to the Arrell Advisory | Springfield AI Business Labs | Priority Waiting List group.

- A signup covers the series. All visible questions are required. Custom text field keys: lab_business, lab_role, lab_topics, lab_wednesday, lab_days, lab_times, lab_price, lab_task, lab_requirements, lab_consent. Name and email use built-in fields. The required lab_requirements checkbox records acknowledgment of in-person attendance, laptop and eligible paid AI subscription requirements, separately from email consent. The proposed second-week Wednesday 11 AM–2 PM Central slot is recorded as Yes or No in lab_wednesday. Multi-select answers are joined with semicolons; custom investment amounts are sent in lab_price as USD. Confirm all these keys exist and are retained by the dedicated MailerLite form before deploying.
- The site posts to the provider's public form endpoint. Google reCAPTCHA loads when a visitor engages with the form. The hosted form link is no longer displayed to visitors.
- Each former workshop URL redirects to the waitlist. Restore workshop content from Git history when registration is ready to open and confirm the priority window before announcing it.

To verify a full signup with an authorized test inbox, confirm the email and check that the subscriber and every submitted field appear in the dedicated group. The newsletter uses a separate form.

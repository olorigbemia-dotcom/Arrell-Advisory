/* December workshop registration. Posts to a MailerLite embedded form endpoint.
   No credentials here: the endpoint is a public form URL, exactly as the
   Springfield Business Labs waiting list already works.

   The status element lives OUTSIDE the form on purpose. A successful
   registration hides the form, and anything inside it would be hidden too,
   so the confirmation would never be seen or announced. */
(() => {
  'use strict';
  const form = document.querySelector('form[data-arl-register]');
  if (!form) return;
  const status = document.querySelector('[data-arl-status]');
  if (!status) return;
  const button = form.querySelector('button[type=submit]');
  const consent = form.elements.consent;
  const marketing = form.elements.marketing;

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (button.disabled) return;
    if (!form.reportValidity()) return;
    if (consent && !consent.checked) {
      status.textContent = 'Please agree to the processing of your details to continue.';
      return;
    }
    if (form.elements.website && form.elements.website.value) return;   // honeypot

    const fd = new FormData(form);
    const body = new URLSearchParams();
    body.set('fields[name]', String(fd.get('name') || '').trim());
    body.set('fields[email]', String(fd.get('email') || '').trim());
    body.set('fields[arl_role]', String(fd.get('arl_role') || '').trim());
    body.set('fields[arl_goal]', String(fd.get('arl_goal') || '').trim());
    /* Registration consent and marketing consent are recorded separately, each in
       its own text field, with the wording the registrant actually agreed to.
       The wording is read from the checkbox so the record cannot drift from the
       label on the page. MailerLite's own accepts_marketing field is left alone:
       it is a number field that MailerLite manages itself. */
    body.set('fields[arl_consent]', consent && consent.checked ? consent.value : '');
    body.set('fields[arl_marketing]',
             marketing && marketing.checked ? marketing.value : 'Not requested');
    body.set('ml-submit', '1');
    body.set('anticsrf', 'true');
    body.set('ajax', '1');

    button.disabled = true;
    form.setAttribute('aria-busy', 'true');
    status.textContent = 'Submitting your registration…';
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20000);
    try {
      const res = await fetch(form.action, { method: 'POST', body, signal: controller.signal });
      const result = await res.json().catch(() => ({}));
      if (!res.ok || (result.success !== true && result.success !== 'true')) throw new Error('rejected');
      form.reset();
      form.hidden = true;
      status.textContent = form.dataset.successMessage ||
        'Thank you. Your registration has been received.';
    } catch (err) {
      // Never claim success when the registration was not recorded.
      status.textContent = 'We could not record your registration. Your details are still here. ' +
        'Please try again, or email hello@arrelladvisory.com.';
    } finally {
      clearTimeout(timer);
      button.disabled = false;
      form.removeAttribute('aria-busy');
    }
  });
})();

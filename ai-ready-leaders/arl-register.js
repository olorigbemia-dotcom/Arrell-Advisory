/* December workshop registration.
 *
 * Posts to the Arrell Advisory registration function, which holds every
 * credential. Nothing secret reaches this file.
 *
 * The submit button ships disabled in the HTML and is enabled only here, so
 * with JavaScript off the form cannot be submitted at all and the noscript
 * guidance is the only route. The status element lives outside the form,
 * because a successful registration hides the form and anything inside it
 * would be hidden with it.
 */
(() => {
  'use strict';
  const form = document.querySelector('form[data-arl-register]');
  if (!form) return;
  const status = document.querySelector('[data-arl-status]');
  const button = form.querySelector('button[type=submit]');
  const consent = form.elements.consent;
  const marketing = form.elements.marketing;
  const endpoint = form.dataset.arlEndpoint;
  const workshop = form.dataset.arlWorkshop;
  const closesAt = Date.parse(form.dataset.arlCloses || '');
  if (!status || !button || !endpoint || !workshop) return;

  const say = (text, focus) => {
    status.textContent = text;
    if (focus) status.focus();
  };

  /* Registration closes at the end of the session itself. closesAt is an
     absolute instant, so this does not depend on the visitor's timezone. */
  const closed = () => Number.isFinite(closesAt) && Date.now() > closesAt;
  if (closed()) {
    form.hidden = true;
    say('Registration for this workshop has closed. For future workshops, see ' +
        'the AI Ready Leaders programme or email hello@arrelladvisory.com.');
    return;
  }

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (button.disabled) return;
    if (closed()) {
      form.hidden = true;
      say('Registration for this workshop has closed.', true);
      return;
    }
    if (!form.reportValidity()) return;
    if (consent && !consent.checked) {
      say('Please agree to the processing of your details to continue.');
      return;
    }
    if (form.elements.website && form.elements.website.value) return;   // honeypot

    const fd = new FormData(form);
    const payload = {
      workshop,
      name: String(fd.get('name') || '').trim(),
      email: String(fd.get('email') || '').trim(),
      role: String(fd.get('arl_role') || '').trim(),
      goal: String(fd.get('arl_goal') || '').trim(),
      // Registration consent and marketing consent are separate and never conflated.
      consent: !!(consent && consent.checked),
      marketing: !!(marketing && marketing.checked)
    };

    button.disabled = true;
    form.setAttribute('aria-busy', 'true');
    say('Submitting your registration…');
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20000);
    let result = null, ok = false;
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: controller.signal
      });
      result = await res.json().catch(() => ({}));
      ok = res.ok;
    } catch {
      result = null;
    } finally {
      clearTimeout(timer);
      form.removeAttribute('aria-busy');
    }

    if (ok && result && result.ok === true) {
      form.reset();
      form.hidden = true;
      if (result.status === 'already_registered') {
        say('You are already registered for this workshop, so we have not sent ' +
            'another confirmation. If you cannot find the first one, email ' +
            'hello@arrelladvisory.com.', true);
      } else if (result.emailSent === false) {
        // The registration stands; only the confirmation failed. Say so plainly.
        say('You are registered. We could not send your confirmation email, ' +
            'but your place is recorded and we will be in touch with joining ' +
            'details. If you would like written confirmation now, email ' +
            'hello@arrelladvisory.com.', true);
      } else {
        say(form.dataset.successMessage ||
            'You are registered. A confirmation email is on its way, and joining ' +
            'details will follow closer to the session.', true);
      }
      return;
    }

    button.disabled = false;
    if (result && result.error === 'registration_closed') {
      form.hidden = true;
      say('Registration for this workshop has closed.', true);
    } else if (result && result.error === 'invalid_email') {
      say('That email address does not look right. Please check it and try again.');
    } else if (result && result.error === 'consent_required') {
      say('Please agree to the processing of your details to continue.');
    } else {
      // Never claim success when the registration was not recorded.
      say('We could not record your registration. Your details are still here. ' +
          'Please try again, or email hello@arrelladvisory.com.');
    }
  });

  /* The form is ready. Enabling the button here is what makes JavaScript a
     precondition for submitting at all. */
  button.disabled = false;
})();

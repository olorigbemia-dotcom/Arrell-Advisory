(() => {
  'use strict';

  const form = document.querySelector('#interest-form');
  if (!form) return;

  const status = document.querySelector('#waitlist-status');
  const button = form.querySelector('button[type="submit"]');
  const consent = form.elements.namedItem('fields[lab_consent]');
  const name = form.elements.namedItem('fields[name]');

  // Load the provider's spam check when visitors start using the form.
  // No MailerLite visitor-tracking script is needed for this POST.
  form.addEventListener('focusin', () => {
    const script = document.createElement('script');
    script.src = 'https://www.google.com/recaptcha/api.js';
    script.async = true;
    script.addEventListener('error', () => {
      status.textContent = 'The verification could not load. Please use the hosted form below.';
    });
    document.head.append(script);
  }, { once: true });

  name.addEventListener('input', () => name.setCustomValidity(''));

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (button.disabled || !consent.checked || !form.reportValidity()) return;

    if (!name.value.trim()) {
      name.setCustomValidity('Enter your name.');
      name.reportValidity();
      return;
    }

    const body = new URLSearchParams(new FormData(form));
    if (!body.get('g-recaptcha-response')) {
      status.textContent = 'Complete the verification above, then try again.';
      return;
    }

    body.set('fields[name]', name.value.trim());
    body.set('fields[email]', body.get('fields[email]').trim());
    body.set('ajax', '1');
    button.disabled = true;
    form.setAttribute('aria-busy', 'true');
    status.textContent = 'Submitting…';

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    try {
      const response = await fetch(form.action, { method: 'POST', body, signal: controller.signal });
      const result = await response.json();
      if (!response.ok || (result.success !== true && result.success !== 'true')) {
        throw new Error('Signup was not accepted');
      }
      form.reset();
      form.hidden = true;
      status.textContent = 'Thanks for signing up. Check your inbox to confirm your email.';
    } catch {
      status.textContent = 'We couldn’t confirm your signup. Please try again or open the hosted form below.';
      window.grecaptcha?.reset();
    } finally {
      clearTimeout(timeout);
      button.disabled = false;
      form.removeAttribute('aria-busy');
    }
  });
})();

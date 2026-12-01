(() => {
  'use strict';
  const form = document.querySelector('#interest-form');
  if (!form) return;
  const status = document.querySelector('#waitlist-status');
  const button = form.querySelector('button[type="submit"]');
  const field = key => form.elements.namedItem('fields[' + key + ']');
  const consent = field('lab_consent'), name = field('name'), business = field('lab_business'), task = field('lab_task'), price = field('lab_price');
  const otherWrap = document.querySelector('#wl-other-price-wrap'), otherPrice = document.querySelector('#wl-other-price');
  const groups = [...form.querySelectorAll('[data-required-group]')].map(fieldset => ({
    key: fieldset.dataset.requiredGroup,
    inputs: [...fieldset.querySelectorAll('input[type=checkbox]')]
  }));
  const selected = group => group.inputs.filter(input => input.checked).map(input => input.value);
  const syncGroup = group => group.inputs[0].setCustomValidity(selected(group).length ? '' : 'Select at least one option.');
  const syncPrice = () => {
    const isOther = price.value === 'other';
    otherWrap.hidden = !isOther;
    otherPrice.disabled = !isOther;
    otherPrice.required = isOther;
    if (!isOther) otherPrice.value = '';
  };
  groups.forEach(group => {
    group.inputs.forEach(input => input.addEventListener('change', () => syncGroup(group)));
    syncGroup(group);
  });
  price.addEventListener('change', syncPrice);
  syncPrice();
  [name, business, task].forEach(input => input.addEventListener('input', () => input.setCustomValidity('')));
  form.addEventListener('focusin', () => {
    const script = document.createElement('script');
    script.src = 'https://www.google.com/recaptcha/api.js';
    script.async = true;
    script.addEventListener('error', () => { status.textContent = 'The verification could not load. Please reload the page and try again.'; });
    document.head.append(script);
  }, { once: true });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (button.disabled || !consent.checked) return;
    groups.forEach(syncGroup);
    if (!form.reportValidity()) return;
    for (const input of [name, business, task]) {
      if (!input.value.trim()) {
        input.setCustomValidity('Please complete this field.');
        input.reportValidity();
        return;
      }
    }
    const body = new URLSearchParams(new FormData(form));
    if (!body.get('g-recaptcha-response')) {
      status.textContent = 'Complete the verification above, then try again.';
      return;
    }
    body.set('fields[name]', name.value.trim());
    body.set('fields[email]', body.get('fields[email]').trim());
    body.set('fields[lab_business]', business.value.trim());
    body.set('fields[lab_task]', task.value.trim());
    for (const group of groups) {
      body.delete('choice_' + group.key);
      body.set('fields[lab_' + group.key + ']', selected(group).join('; '));
    }
    if (price.value === 'other') body.set('fields[lab_price]', '$' + Number(otherPrice.value).toFixed(2));
    body.set('ajax', '1');
    button.disabled = true;
    form.setAttribute('aria-busy', 'true');
    status.textContent = 'Submitting…';
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    try {
      const response = await fetch(form.action, { method: 'POST', body, signal: controller.signal });
      const result = await response.json();
      if (!response.ok || (result.success !== true && result.success !== 'true')) throw new Error('Signup was not accepted');
      form.reset();
      groups.forEach(syncGroup);
      syncPrice();
      form.hidden = true;
      status.textContent = 'Thanks for signing up. Check your inbox to confirm your email.';
    } catch {
      status.textContent = 'We couldn’t confirm your signup. Please try again or contact hello@arrelladvisory.com.';
      window.grecaptcha?.reset();
    } finally {
      clearTimeout(timeout);
      button.disabled = false;
      form.removeAttribute('aria-busy');
    }
  });
  button.disabled = false;
})();
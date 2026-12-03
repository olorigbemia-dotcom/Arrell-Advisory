/* Business Labs priority waiting list.
 *
 * Posts to the Arrell Advisory registration function, which holds every
 * credential and decides which MailerLite group the signup joins. Nothing
 * secret reaches this file, and no group id is ever sent from here.
 *
 * The submit button ships disabled in the HTML and is enabled only here, so
 * with JavaScript off the form cannot be submitted and the noscript guidance
 * is the only route. The status element lives outside the form, because a
 * successful signup hides the form and anything inside it would go with it.
 */
(() => {
  'use strict';
  const form = document.querySelector('#interest-form');
  if (!form) return;
  const status = document.querySelector('#waitlist-status');
  const button = form.querySelector('button[type="submit"]');
  if (!status || !button) return;
  const endpoint = form.dataset.wlEndpoint;
  const slug = form.dataset.wlSlug;
  if (!endpoint || !slug) return;

  const field = key => form.elements.namedItem('fields[' + key + ']');
  const name = field('name'), email = field('email'), business = field('lab_business');
  const role = field('lab_role'), task = field('lab_task'), price = field('lab_price');
  const consent = field('lab_consent'), requirements = field('lab_requirements');
  const otherWrap = document.querySelector('#wl-other-price-wrap');
  const otherPrice = document.querySelector('#wl-other-price');

  const groups = [...form.querySelectorAll('[data-required-group]')].map(fieldset => ({
    key: fieldset.dataset.requiredGroup,
    inputs: [...fieldset.querySelectorAll('input[type=checkbox]')]
  }));
  const selected = group => group.inputs.filter(input => input.checked).map(input => input.value);
  const syncGroup = group => group.inputs[0]
    .setCustomValidity(selected(group).length ? '' : 'Select at least one option.');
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
  [name, email, business, task].forEach(input =>
    input.addEventListener('input', () => input.setCustomValidity('')));

  const say = (text, focus) => {
    status.textContent = text;
    if (focus) status.focus();
  };
  const checked = key => {
    const radios = [...form.querySelectorAll('input[name="fields[' + key + ']"]')];
    const hit = radios.find(input => input.checked);
    return hit ? hit.value : '';
  };

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (button.disabled) return;
    groups.forEach(syncGroup);
    if (!form.reportValidity()) return;
    if (consent && !consent.checked) {
      say('Please agree to receive email updates to join the waiting list.');
      return;
    }
    if (form.elements.website && form.elements.website.value) return;   // honeypot

    const payload = {
      workshop: slug,
      name: name.value.trim(),
      email: email.value.trim(),
      // The server holds the consent wording; these only say whether it was given.
      consent: !!(consent && consent.checked),
      requirements: !!(requirements && requirements.checked),
      lab_business: business.value.trim(),
      lab_role: role.value,
      lab_topics: selected(groups.find(g => g.key === 'topics') || { inputs: [] }),
      lab_wednesday: checked('lab_wednesday'),
      lab_days: selected(groups.find(g => g.key === 'days') || { inputs: [] }),
      lab_times: selected(groups.find(g => g.key === 'times') || { inputs: [] }),
      lab_price: price.value,
      lab_task: task.value.trim()
    };
    // A custom amount travels as a number; the server formats and records it.
    if (price.value === 'other') payload.lab_price_other = otherPrice.value;

    button.disabled = true;
    form.setAttribute('aria-busy', 'true');
    say('Adding you to the waiting list…');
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
        say('You are already on the Business Labs priority waiting list, so we ' +
            'have not sent another acknowledgement. If you cannot find the first ' +
            'one, email hello@arrelladvisory.com.', true);
      } else if (result.emailSent === false) {
        // The signup stands; only the acknowledgement failed. Say so plainly.
        say('You are on the waiting list. We could not send your acknowledgement ' +
            'email, but your details are recorded and we will be in touch when ' +
            'registration opens. For written confirmation now, email ' +
            'hello@arrelladvisory.com.', true);
      } else {
        say('You are on the Business Labs priority waiting list. An acknowledgement ' +
            'is on its way to your inbox. Joining the list is not a place in a lab: ' +
            'we will email you when registration opens.', true);
      }
      return;
    }

    button.disabled = false;
    // Never claim a signup that was not recorded.
    say('We could not add you to the waiting list. Your details are still here. ' +
        'Please try again, or email hello@arrelladvisory.com.');
  });

  /* The form is ready. Enabling the button here is what makes JavaScript a
     precondition for submitting at all. */
  button.disabled = false;
})();

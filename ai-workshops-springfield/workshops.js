/* Monthly workshop visibility.

   The site is static, so no server can know what month it is. This groups the
   workshop cards in the browser at page load, using the SAME America/Chicago
   date basis as registration.js, so pricing, expiry and visibility can never
   disagree with each other.

   Progressive enhancement: every workshop is present in the HTML. This script
   only GROUPS what is already there - it never creates a card - so a visitor
   without JavaScript, and any crawler, still sees all of them.

   Per-card contract, on the <article>:
     data-event-date="YYYY-MM-DD"   the day it runs
     data-status="draft|scheduled|open|closed|completed"   default: open

   draft and scheduled are removed from the listing. Note that removing a card
   from a listing is NOT privacy: a workshop page committed to this repository
   is publicly reachable at its own URL whatever its status says.

   Container contract, on the grid:
     data-workshop-grid="active"   This month + Upcoming only
     data-workshop-grid="past"     Past only (the archive page)

   The link to the archive is static markup in the listing page, a sibling of
   the grid, not built here: grid.replaceWith() below would discard anything
   inside the grid, and the archive must stay reachable with JavaScript off
   and while the archive is still empty.
*/
(() => {
  'use strict';
  const chicago = () => new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit'
    }).formatToParts(new Date())
      .filter(p => ['year', 'month', 'day'].includes(p.type))
      .reduce((a, p) => (a[p.type] = p.value, a), {});

  const grid = document.querySelector('[data-workshop-grid]');
  if (!grid) return;
  const mode = grid.dataset.workshopGrid === 'past' ? 'past' : 'active';

  const p = chicago();
  const today = p.year + '-' + p.month + '-' + p.day;
  const month = p.year + '-' + p.month;
  const ISO = /^\d{4}-\d{2}-\d{2}$/;

  const bucket = card => {
    const status = (card.dataset.status || 'open').toLowerCase();
    if (status === 'draft' || status === 'scheduled') return 'hidden';
    if (status === 'completed') return 'past';
    const date = card.dataset.eventDate || '';
    if (!ISO.test(date)) return 'upcoming';          // unparseable: never hide it
    if (date < today) return 'past';
    return date.slice(0, 7) === month ? 'current' : 'upcoming';
  };

  const groups = { current: [], upcoming: [], past: [] };
  for (const card of [...grid.querySelectorAll('[data-event-date],[data-status]')]) {
    const b = bucket(card);
    if (b === 'hidden') { card.remove(); continue; }
    groups[b].push(card);
  }

  const LABELS = { current: 'This month', upcoming: 'Upcoming workshops', past: 'Past workshops' };
  // The listing carries only what a visitor can still register for; concluded
  // workshops belong to the archive, which keeps its own copy of each card.
  const order = mode === 'past' ? ['past'] : ['current', 'upcoming'];

  const out = document.createDocumentFragment();
  let shown = 0;
  for (const key of order) {
    const cards = groups[key];
    if (!cards.length) continue;
    const h = document.createElement('h3');
    h.className = 'labgroup-heading';
    h.textContent = LABELS[key];
    out.appendChild(h);
    const row = document.createElement('div');
    row.className = 'labgrid';
    for (const c of cards) {
      if (key === 'past') {
        c.classList.add('is-past');
        // a concluded workshop keeps its page, but never an active
        // registration call to action
        const cta = c.querySelector('a.btn-primary');
        if (cta) { cta.textContent = 'View workshop'; cta.classList.remove('btn-primary'); cta.classList.add('text-link'); }
      }
      row.appendChild(c);
      shown++;
    }
    out.appendChild(row);
  }
  if (!shown) {
    const empty = document.createElement('p');
    empty.className = 'lead labempty';
    empty.textContent = mode === 'past'
      ? 'No workshops have taken place yet. Upcoming sessions are listed on the workshops page.'
      : 'No workshops are open for registration right now. Please check back soon.';
    out.appendChild(empty);
  }
  grid.replaceWith(out);
})();

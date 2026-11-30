/* Contents and reading progress for the long-form reports.

   Pure enhancement: the report reads exactly as it does now without this file.
   It adds no content, changes no wording and moves nothing - it only builds a
   navigation aid from the headings already in the page.

   Headings in these reports carry no ids, so stable slugs are derived from the
   heading text. A slug that would collide gets a numeric suffix, so every
   entry addresses exactly one heading. */
(() => {
  'use strict';
  const root = document.querySelector('[data-report]') || document.body;
  const headings = [...root.querySelectorAll('h2')].filter(h => h.textContent.trim());
  if (headings.length < 4) return;                       // not a long report

  const used = new Set();
  const slug = text => {
    let base = text.toLowerCase().trim()
      .replace(/[‘’“”]/g, '')
      .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'section';
    let id = base, n = 2;
    while (used.has(id) || (document.getElementById(id) && document.getElementById(id) !== null)) {
      id = base + '-' + n++;
      if (n > 50) break;
    }
    used.add(id);
    return id;
  };
  for (const h of headings) if (!h.id) h.id = slug(h.textContent);

  const items = headings.map(h => ({ h, text: h.textContent.replace(/\s+/g, ' ').trim() }));
  const listHtml = items.map(i =>
    `<li><a href="#${i.h.id}">${i.text.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))}</a></li>`
  ).join('');

  // Progress bar
  const bar = document.createElement('div');
  bar.className = 'rnav-progress';
  bar.setAttribute('aria-hidden', 'true');
  const fill = document.createElement('span');
  bar.appendChild(fill);
  document.body.appendChild(bar);

  // Fixed contents (desktop)
  const nav = document.createElement('nav');
  nav.className = 'rnav';
  nav.setAttribute('aria-label', 'Report contents');
  nav.innerHTML = `<p class="rnav-title">Contents</p><ol>${listHtml}</ol>`;
  document.body.appendChild(nav);

  // Collapsed contents (narrow screens), placed before the first heading
  const compact = document.createElement('details');
  compact.className = 'rnav-compact';
  compact.innerHTML = `<summary>Contents</summary><ol>${listHtml}</ol>`;
  const first = items[0].h;
  (first.parentNode || document.body).insertBefore(compact, first);

  const links = [...nav.querySelectorAll('a')];
  const byId = new Map(links.map(a => [a.getAttribute('href').slice(1), a]));

  let ticking = false;
  let current = null;
  const update = () => {
    ticking = false;
    const doc = document.documentElement;
    const max = doc.scrollHeight - window.innerHeight;
    fill.style.width = (max > 0 ? Math.min(100, Math.max(0, (window.scrollY / max) * 100)) : 0) + '%';

    // Active section: the last heading whose top has passed the reading line.
    // Computed here rather than with IntersectionObserver, whose narrow band
    // does not fire on a jump to an arbitrary scroll position.
    const line = window.innerHeight * 0.3;
    let best = null;
    for (const { h } of items) {
      if (h.getBoundingClientRect().top <= line) best = h.id; else break;
    }
    if (!best) best = items[0].h.id;
    if (best !== current) {
      const prev = byId.get(current);
      if (prev) prev.removeAttribute('aria-current');
      const next = byId.get(best);
      if (next) next.setAttribute('aria-current', 'true');
      current = best;
    }
  };
  addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
  addEventListener('resize', update, { passive: true });
  update();
})();

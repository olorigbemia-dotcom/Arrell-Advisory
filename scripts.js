// Arrell Advisory - Shared Scripts

// Legacy hash route redirect (preserves old bookmarks)
// Only runs on the home page to handle old #page-name URLs
(function() {
  var hash = window.location.hash.replace('#', '');
  if (!hash || (window.location.pathname !== '/' && window.location.pathname !== '/index.html')) return;
  var aliases = {
    'portfolio': 'methodology',
    'how-we-help': 'how-we-help',
    'about': 'principal',
    'speaking': 'training',
    'blog': 'insights',
    'articles': 'insights'
  };
  var knownPages = ['how-we-help','methodology','strategy','debrief','principal','missouri-report','insights','contact','start','training','book'];
  var page = aliases[hash] || hash;
  if (knownPages.indexOf(page) !== -1) {
    window.location.replace('/' + page);
  }
})();

// Nav scroll effect
window.addEventListener('scroll', function() {
  var nav = document.getElementById('nav');
  if (!nav) return;
  if (window.scrollY > 40) { nav.classList.add('scrolled'); }
  else { nav.classList.remove('scrolled'); }
});

/* Scroll reveal animations

   Content is NOT hidden until this function has decided it can animate it.
   .reveal only starts transparent under html.js-reveal, so a blocked, failed
   or still-loading script leaves every section plainly visible rather than
   permanently blank. The class is therefore added here, after the two
   conditions that make the animation safe have been checked, and never in
   the markup.

   Elements animate once. Re-hiding them on the way back up reads as a glitch
   on a long page, so each is unobserved as it arrives. */
function initReveals() {
  var reveals = document.querySelectorAll('.reveal:not(.visible)');
  if (!reveals.length) return;

  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  if (reduce || !('IntersectionObserver' in window)) {
    /* Nothing is gated, so nothing needs revealing: the markup is already
       in its finished state. .visible is still set so any later code that
       reads it sees the same thing it would after an animation. */
    reveals.forEach(function(el) { el.classList.add('visible'); });
    return;
  }

  /* scripts.js sits at the end of <body> with no defer, so the page has
     already painted with every .reveal fully visible by the time this runs.
     Adding js-reveal on its own would therefore animate the hide as well as
     the reveal: content appeared, faded out over 0.6s, then faded back in,
     which read as a pulse on anything near the fold.

     js-reveal-init suppresses the transition for that first hide only. Two
     frames are needed: the first lets the browser apply opacity:0 with
     transitions off, the second removes the suppressor so every later change
     animates normally. */
  var root = document.documentElement;
  root.classList.add('js-reveal', 'js-reveal-init');
  requestAnimationFrame(function() {
    requestAnimationFrame(function() { root.classList.remove('js-reveal-init'); });
  });

  var observer = new IntersectionObserver(function(entries) {
    entries.forEach(function(entry) {
      if (entry.isIntersecting) {
        entry.target.classList.add('visible');
        observer.unobserve(entry.target);
      }
    });
  }, {
    /* A low threshold with a small bottom inset starts the transition just
       as an element clears the fold, so it is finished by the time it is
       properly in view instead of animating under the reader's eye. */
    threshold: 0.1,
    rootMargin: '0px 0px -8% 0px'
  });

  reveals.forEach(function(el) { observer.observe(el); });
}

// Shared navigation loads independently of analytics and workshop forms.
window.openMobileMenu = function() { window.aaNavOpenRequested = true; };
(function() {
  if (document.querySelector('script[data-aa-navigation]')) return;
  var script = document.createElement('script');
  script.src = '/navigation.js?v=2';
  script.setAttribute('data-aa-navigation','');
  document.head.appendChild(script);
})();

/* ============================================================
   CURRENT PAGE MARKER
   Gives assistive technology and sighted readers the same cue
   about where they are in the site.
============================================================ */
(function() {
  var here = window.location.pathname.replace(/\/index\.html$/, '/').replace(/\.html$/, '');
  if (here.length > 1) { here = here.replace(/\/$/, ''); }
  var links = document.querySelectorAll('.nav-links a[href], .mobile-overlay a[href]');
  for (var i = 0; i < links.length; i++) {
    var href = links[i].getAttribute('href');
    if (href === here || (here === '/' && href === '/')) {
      links[i].setAttribute('aria-current', 'page');
    }
  }
})();

// Init
initReveals();

/* ============================================================
   COOKIE CONSENT + CONSENT-GATED ANALYTICS
   Analytics never load before "Accept All". Set AA_GA_ID to a
   GA4 measurement ID (e.g. 'G-XXXXXXXXXX') to activate GA4.
============================================================ */
var AA_GA_ID = ''; // <- paste GA4 measurement ID here to enable analytics

function aaConsent() { try { return localStorage.getItem('aa_consent'); } catch (e) { return window.__aaConsent || null; } }

function aaLoadAnalytics() {
  if (!AA_GA_ID || aaConsent() !== 'all' || window.__aaGA) return;
  window.__aaGA = 1;
  var s = document.createElement('script');
  s.async = true;
  s.src = 'https://www.googletagmanager.com/gtag/js?id=' + AA_GA_ID;
  document.head.appendChild(s);
  window.dataLayer = window.dataLayer || [];
  window.gtag = function() { dataLayer.push(arguments); };
  gtag('js', new Date());
  gtag('config', AA_GA_ID);
}

// All C3 events route through here; silently dropped without consent
function aaTrack(eventName, params) {
  if (aaConsent() !== 'all') return;
  window.dataLayer = window.dataLayer || [];
  if (window.gtag) { gtag('event', eventName, params || {}); }
  else { dataLayer.push({ event: eventName, params: params || {} }); }
}

function aaSetConsent(value, eventName) {
  window.__aaConsent = value;
  try { localStorage.setItem('aa_consent', value); } catch (e) { /* In-memory consent when storage is unavailable. */ }
  var b = document.getElementById('consent-banner');
  if (b) b.remove();
  if (value === 'all') { aaLoadAnalytics(); }
  if (eventName) aaTrack(eventName);
}

function aaShowConsentBanner() {
  if (document.getElementById('consent-banner')) return;
  var banner = document.createElement('div');
  banner.id = 'consent-banner';
  banner.setAttribute('role', 'dialog');
  banner.setAttribute('aria-label', 'Cookie consent');
  banner.innerHTML =
    '<span class="cb-text"><span class="cb-long">We use strictly necessary cookies for site functionality. Analytics cookies are only used with your consent. No data is sold or shared for advertising. </span><span class="cb-short">Analytics cookies only with your consent. </span><a href="/privacy">Privacy Policy</a></span>' +
    '<span class="cb-actions">' +
    '<button class="cb-btn cb-reject" onclick="aaSetConsent(\'essential\',\'cookie_reject\')">Reject Non-Essential</button>' +
    '<button class="cb-btn cb-accept" onclick="aaSetConsent(\'all\',\'cookie_accept_all\')">Accept All</button>' +
    '</span>';
  if (!document.getElementById('consent-banner-mobile')) {
    // Phone layout: one short line and tighter buttons so the banner does not cover the page's first call to action.
    var st = document.createElement('style');
    st.id = 'consent-banner-mobile';
    st.textContent = '#consent-banner .cb-short{display:none}' +
      '@media(max-width:768px){#consent-banner{gap:0.6rem;padding:0.7rem 1rem calc(0.7rem + env(safe-area-inset-bottom));font-size:0.78rem;line-height:1.45}' +
      '#consent-banner .cb-text{min-width:0;flex-basis:100%}#consent-banner .cb-long{display:none}#consent-banner .cb-short{display:inline}' +
      '#consent-banner .cb-btn{padding:0.5rem 0.75rem}}';
    document.head.appendChild(st);
  }
  document.body.appendChild(banner);
}

function aaOpenCookieSettings() {
  aaTrack('cookie_settings_open');
  window.__aaConsent = null;
  try { localStorage.removeItem('aa_consent'); } catch (e) { /* Storage may be disabled. */ }
  aaShowConsentBanner();
  return false;
}

(function() {
  if (!aaConsent()) { aaShowConsentBanner(); }
  else { aaLoadAnalytics(); }
})();

/* ============================================================
   SITE-WIDE FOOTER ENHANCEMENT
   Ensures Terms and Cookie Settings are present in every footer.
============================================================ */
(function() {
  var fl = document.querySelector('.footer-links');
  if (fl) {
    if (!fl.querySelector('a[href="/terms-of-service"]')) {
      var t = document.createElement('a');
      t.href = '/terms-of-service';
      t.textContent = 'Terms';
      fl.appendChild(t);
    }
    if (!fl.querySelector('a[data-cookie-settings], a[href="/privacy#cookie-settings"]')) {
      var c = document.createElement('a');
      c.href = '#';
      c.textContent = 'Cookie Settings';
      c.setAttribute('data-cookie-settings', '1');
      c.onclick = function(e) { e.preventDefault(); aaOpenCookieSettings(); };
      fl.appendChild(c);
    }
  }
})();

// Delegation also covers assessment result links added after page load.
document.addEventListener('click', function(e) {
  var link = e.target.closest('a');
  if (!link) return;
  var event = link.getAttribute('data-event');
  if (!event && link.getAttribute('href') === '/nga-white-paper') event = 'nga_white_paper_view';
  if (!event && link.classList.contains('insight-card')) event = 'resource_open';
  if (!event) return;
  var params = {page: window.location.pathname};
  // Optional context set by the situation router, related-content blocks
  // and the ecosystem links. Absent elsewhere, so the shape stays stable.
  var detail = link.getAttribute('data-situation') || link.getAttribute('data-destination');
  if (detail) params.detail = detail;
  params.destination = link.getAttribute('href');
  aaTrack(event, params);
});

// Sticky mobile CTA (pages that include #stickyCta)
(function() {
  var sticky = document.getElementById('stickyCta');
  if (!sticky) return;
  // The bar stands down once the closing blocks come into view, so it never
  // covers the newsletter field or the footer links. The newsletter band is
  // injected by a deferred script, so it is looked up on demand.
  function tailTop() {
    var tail = document.querySelector('.newsletter-band') || document.querySelector('.ecosystem') || document.querySelector('footer');
    return tail ? tail.getBoundingClientRect().top : Infinity;
  }
  function update() {
    var scrolledEnough = window.scrollY > window.innerHeight * 0.75;
    if (scrolledEnough && tailTop() > window.innerHeight) { sticky.classList.add('visible'); }
    else { sticky.classList.remove('visible'); }
  }
  window.addEventListener('scroll', update, { passive: true });
  window.addEventListener('resize', update);
  update();
})();

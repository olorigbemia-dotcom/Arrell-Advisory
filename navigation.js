/* Arrell Advisory — shared site navigation */
// Mobile navigation: one shared menu, independent of legacy per-page link lists.
var aaMobileState = null;
var aaContextLinks = [];
var aaMobileGroups = [
  ['Training & workshops', [
    ['AI for Small Businesses','/ai-for-small-businesses/'],
    ['AI Ready Leaders','/ai-ready-leaders/'],
    ['Organizational Training','/training']
  ]],
  ['Advisory & consulting', [
    ['Advisory Services','/how-we-help'],
    ['AI Readiness Assessment','/ai-transformation-readiness-assessment'],
    ['Our Approach','/methodology']
  ]],
  ['Explore Arrell Advisory', [
    ['Insights','/insights'],['Our Work','/our-work'],['About','/principal']
  ]]
];
function aaNavPath(path) {
  return path.replace(/index\.html$/, '').replace(/\.html$/, '').replace(/\/$/, '') || '/';
}
function aaMobileLink(label, href, className, arrow) {
  var a = document.createElement('a');
  a.href = href;
  a.className = className;
  a.textContent = label;
  var here = aaNavPath(location.pathname), target = aaNavPath(new URL(href,location.origin).pathname);
  if (here === target && href.indexOf('#') === -1) a.setAttribute('aria-current','page');
  if (arrow) {
    var icon = document.createElement('span');
    icon.className = 'mobile-menu-arrow';
    icon.setAttribute('aria-hidden','true');
    icon.textContent = '›';
    a.appendChild(icon);
  }
  return a;
}
function aaPrepareMobileMenu(menu) {
  if (menu.classList.contains('mobile-menu-enhanced')) return;
  var header = document.createElement('div');
  header.className = 'mobile-menu-header';
  var brand = aaMobileLink('Arrell Advisory','/','mobile-menu-brand',false);
  brand.setAttribute('aria-label','Arrell Advisory — Home');
  brand.style.textDecoration = 'none';
  var close = document.createElement('button');
  close.type = 'button';
  close.className = 'mobile-close';
  close.setAttribute('aria-label','Close navigation');
  close.textContent = '×';
  close.addEventListener('click',closeMobileMenu);
  header.append(brand,close);
  var scroll = document.createElement('div');
  scroll.className = 'mobile-menu-scroll';
  aaMobileGroups.concat(aaContextLinks.length ? [['On this section', aaContextLinks]] : []).forEach(function(group) {
    var block = document.createElement('div');
    block.className = 'mobile-menu-group';
    var title = document.createElement('p');
    title.className = 'mobile-menu-label';
    title.textContent = group[0];
    block.appendChild(title);
    group[1].forEach(function(item) { block.appendChild(aaMobileLink(item[0],item[1],'mobile-menu-link',true)); });
    scroll.appendChild(block);
  });
  var footer = document.createElement('div');
  footer.className = 'mobile-menu-footer';
  footer.appendChild(aaMobileLink('Book a Strategy Call','/strategy','mobile-menu-cta',false));
  menu.replaceChildren(header,scroll,footer);
  menu.classList.add('mobile-menu-enhanced');
  menu.addEventListener('click',function(e) { if (e.target.closest('a[href]')) closeMobileMenu(false); });
}
function openMobileMenu() {
  var menu = document.getElementById('mobileMenu');
  if (!menu || aaMobileState) return;
  aaPrepareMobileMenu(menu);
  // The overlay must not inherit a transformed or clipped page container.
  if (menu.parentNode !== document.body) document.body.appendChild(menu);
  var toggle = document.querySelector('.mobile-toggle');
  var siblings = Array.from(document.body.children).filter(function(el) { return el !== menu && !/^(SCRIPT|STYLE|LINK)$/.test(el.tagName); });
  aaMobileState = { bodyOverflow: document.body.style.overflow, rootOverflow: document.documentElement.style.overflow, siblings: siblings.map(function(el){ return [el,el.inert]; }), toggle: toggle };
  menu.inert = false;
  menu.classList.add('active');
  document.body.style.overflow = 'hidden';
  document.documentElement.style.overflow = 'hidden';
  if (toggle) toggle.setAttribute('aria-expanded','true');
  aaMobileState.siblings.forEach(function(pair) { pair[0].inert = true; });
  menu.querySelector('.mobile-menu-scroll').scrollTop = 0;
  menu.querySelector('.mobile-close').focus({preventScroll:true});
}
function closeMobileMenu(restoreFocus) {
  var menu = document.getElementById('mobileMenu');
  if (!menu || !aaMobileState) return;
  var state = aaMobileState;
  aaMobileState = null;
  state.siblings.forEach(function(pair) { pair[0].inert = pair[1]; });
  document.body.style.overflow = state.bodyOverflow;
  document.documentElement.style.overflow = state.rootOverflow;
  menu.classList.remove('active');
  menu.inert = true;
  if (state.toggle) {
    state.toggle.setAttribute('aria-expanded','false');
    if (restoreFocus !== false && state.toggle.getClientRects().length) state.toggle.focus({preventScroll:true});
  }
}
document.addEventListener('keydown',function(e) {
  var menu = document.getElementById('mobileMenu');
  if (!menu || !aaMobileState) return;
  if (e.key === 'Escape') { e.preventDefault(); closeMobileMenu(); return; }
  if (e.key !== 'Tab') return;
  var items = menu.querySelectorAll('a[href],button:not([disabled])');
  var first = items[0],last = items[items.length-1];
  if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
});
window.addEventListener('resize',function() { if (window.innerWidth > 1100 && aaMobileState) closeMobileMenu(false); });
window.addEventListener('pageshow',function(e) { if (e.persisted && aaMobileState) closeMobileMenu(false); });


function aaInitNavigation() {
  var nav = document.querySelector('#nav .nav-brand, .labnav .nav-brand');
  if (!nav) return;
  nav = nav.closest('nav');
  if (!nav || nav.classList.contains('aa-site-nav')) return;
  if (!nav.querySelector('.nav-links,.labnavlinks,.business-labs-nav-links,.mobile-toggle')) return;
  var isLabs = nav.classList.contains('labnav') || nav.classList.contains('business-labs-nav');
  var path = location.pathname;
  if (isLabs && path.indexOf('/ai-ready-leaders/') === 0) {
    aaContextLinks = [['Workshops','/ai-ready-leaders/#workshops'],['Coaching','/ai-ready-leaders/coaching/']];
  } else if (isLabs && path.indexOf('/ai-workshops-springfield/') === 0) {
    aaContextLinks = [['Small business services','/ai-for-small-businesses/'],['Labs','/ai-workshops-springfield/#workshops'],['Waitlist','/ai-workshops-springfield/#waitlist']];
  }
  nav.classList.add('aa-site-nav');
  var oldLinks = nav.querySelector('.nav-links,.labnavlinks,.business-labs-nav-links');
  var desktop = document.createElement('div');
  desktop.className = 'aa-desktop-nav';
  aaMobileGroups.forEach(function(group) {
    var details = document.createElement('details');
    details.className = 'aa-nav-disclosure';
    var label = document.createElement('summary');
    label.textContent = group[0];
    var panel = document.createElement('div');
    panel.className = 'aa-nav-panel';
    group[1].forEach(function(item) {
      var a = aaMobileLink(item[0], item[1], 'aa-nav-link', false);
      panel.appendChild(a);
      if (a.hasAttribute('aria-current')) details.classList.add('aa-nav-current');
    });
    details.append(label, panel);
    details.addEventListener('toggle',function() {
      if (details.open) desktop.querySelectorAll('details[open]').forEach(function(other) { if (other !== details) other.open = false; });
    });
    desktop.appendChild(details);
  });
  desktop.appendChild(aaMobileLink('Book a Strategy Call','/strategy','aa-nav-cta',false));
  if (oldLinks) oldLinks.replaceWith(desktop); else nav.appendChild(desktop);
  var toggle = nav.querySelector('.mobile-toggle');
  if (!toggle) {
    toggle = document.createElement('button');
    toggle.className = 'mobile-toggle';
    for (var i=0;i<3;i++) toggle.appendChild(document.createElement('span'));
    nav.appendChild(toggle);
  }
  toggle.type='button';
  toggle.removeAttribute('onclick');
  toggle.setAttribute('aria-label','Open navigation');
  toggle.setAttribute('aria-controls','mobileMenu');
  toggle.setAttribute('aria-expanded','false');
  toggle.addEventListener('click',openMobileMenu);
  var overlay = document.getElementById('mobileMenu');
  if (!overlay) {
    overlay = document.createElement('div');
    overlay.id = 'mobileMenu';
    overlay.className = 'mobile-overlay';
    overlay.setAttribute('role','dialog');
    overlay.setAttribute('aria-modal','true');
    overlay.setAttribute('aria-label','Navigation');
    overlay.inert = true;
    document.body.appendChild(overlay);
  }
  aaPrepareMobileMenu(overlay);
  if (aaContextLinks.length) {
    var context = document.createElement('div');
    context.className = 'aa-context-links';
    context.setAttribute('role','navigation');
    context.setAttribute('aria-label','Workshop navigation');
    aaContextLinks.forEach(function(item) { context.appendChild(aaMobileLink(item[0],item[1],'aa-context-link',false)); });
    nav.after(context);
  }
  document.addEventListener('click',function(e) {
    if (!desktop.contains(e.target)) desktop.querySelectorAll('details[open]').forEach(function(d){d.open=false;});
    var link = e.target.closest('.aa-nav-panel a');
    if (link) link.closest('details').open = false;
  });
  desktop.addEventListener('keydown',function(e) {
    if(e.key==='Escape') {
      var d=e.target.closest('details[open]');
      if(d){e.preventDefault();d.open=false;d.querySelector('summary').focus();}
    }
  });
  window.addEventListener('resize',function(){if(window.innerWidth<=1100)desktop.querySelectorAll('details[open]').forEach(function(d){d.open=false;});});
  if (window.aaNavOpenRequested) { window.aaNavOpenRequested=false; openMobileMenu(); }
}
function aaStartNavigation() {
  var sheet = document.querySelector('link[data-aa-navigation-css]');
  if (!sheet) {
    sheet = document.createElement('link');
    sheet.rel = 'stylesheet';
    sheet.href = '/navigation.css?v=1';
    sheet.setAttribute('data-aa-navigation-css','');
    sheet.addEventListener('load',aaInitNavigation,{once:true});
    document.head.appendChild(sheet);
  } else if (sheet.sheet) aaInitNavigation();
  else sheet.addEventListener('load',aaInitNavigation,{once:true});
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded',aaStartNavigation,{once:true});
else aaStartNavigation();

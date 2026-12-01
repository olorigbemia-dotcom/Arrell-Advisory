(() => {
  'use strict';
  const today = new Intl.DateTimeFormat('en-CA',{timeZone:'America/Chicago',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()).filter(p=>['year','month','day'].includes(p.type)).reduce((a,p)=>(a[p.type]=p.value,a),{});
  const date = [today.year,today.month,today.day].join('-');
  const config = window.AA_LEADER_REGISTRATION || {};
  const safeURL = value => { try { const url=new URL(value); return url.protocol==='https:' ? url.href : ''; } catch { return ''; } };
  const cards = [...document.querySelectorAll('[data-workshop][data-date]')];
  cards.forEach(card=>{if(card.dataset.date<date)card.hidden=true;});
  const empty=document.getElementById('aa-workshop-empty');
  if(empty)empty.hidden=cards.some(card=>!card.hidden);
  const panel=document.querySelector('[data-aa-registration]');
  if(!panel)return;
  const link=panel.querySelector('[data-aa-register-link]'), fallback=panel.querySelector('[data-aa-register-fallback]'), closed=panel.querySelector('[data-aa-register-closed]');
  const heroLink=document.querySelector('[data-aa-hero-register]');
  const info=config[panel.dataset.aaRegistration]||{};
  const isOpen=panel.dataset.open==='true' && panel.dataset.date>=date;
  if(!isOpen){const heading=panel.querySelector('h2');if(heading)heading.textContent=panel.dataset.date<date?'This workshop has concluded.':'Registration is not open';if(closed){closed.hidden=true;}if(fallback)fallback.hidden=true;if(link)link.hidden=true;if(heroLink){heroLink.href='/ai-ready-leaders/#workshops';heroLink.textContent='Explore open workshops';}return;}
  let target='';
  if(panel.dataset.kind==='Free')target=safeURL(info.formUrl);
  if(panel.dataset.kind==='Paid'){
    const cutoff=info.earlyBirdUntil;
    if(typeof cutoff==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(cutoff)){
      const early=date<=cutoff;
      target=safeURL(early?info.earlyBirdCheckout:info.regularCheckout);
      const amount=panel.querySelector('[data-aa-active-price]');
      if(amount)amount.textContent=early?'$99 early bird':'$149 regular';
    }
  }
  if(target&&link){link.href=target;link.hidden=false;if(fallback)fallback.hidden=true;}
})();

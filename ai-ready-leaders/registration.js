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
    let early=true;
    if(typeof cutoff==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(cutoff)){
      early=date<=cutoff;
      const amount=panel.querySelector('[data-aa-active-price]');
      if(amount)amount.textContent=early?(info.earlyBirdLabel||'$99 early bird'):(info.regularLabel||'$149 regular');
    }
    /* The server decides the price and creates the Checkout Session. This only
       collects details, posts them and follows the URL it is given back. */
    const endpoint=safeURL(info.endpoint), form=panel.querySelector('[data-aa-checkout-form]');
    if(endpoint&&typeof info.slug==='string'&&info.slug&&form){
      const status=panel.querySelector('[data-aa-checkout-status]'), button=form.querySelector('button[type="submit"]');
      const startedAt=Date.now();
      if(fallback)fallback.hidden=true;
      form.hidden=false;
      if(button)button.disabled=false;
      const say=text=>{if(status){status.textContent=text;status.focus();}};
      /* Stripe returns the participant here. The parameter says where they came
         back from, never that anything was paid: it is in the URL and anyone
         can type it. The verified webhook is the only thing that confirms a
         registration, so the wording reports what happens next and claims no
         confirmed place. */
      const back=new URLSearchParams(window.location.search).get('checkout');
      if(back==='success'){
        form.hidden=true;
        if(fallback)fallback.hidden=true;
        say('Your payment has been received. We are confirming your registration. '+
            'Your confirmation details will be sent by email.');
        return;
      }
      if(back==='cancelled'){
        say('Your payment was cancelled and you have not been charged. '+
            'Your place is not reserved. You can complete your registration below.');
      }
      form.addEventListener('submit',async event=>{
        event.preventDefault();
        if(!form.reportValidity())return;
        if(form.elements.website&&form.elements.website.value)return;
        if(button)button.disabled=true;
        say('Taking you to secure checkout\u2026');
        try{
          const response=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({
            workshop_slug:info.slug,
            name:form.elements.name.value.trim(),
            email:form.elements.email.value.trim(),
            organization:form.elements.organization?form.elements.organization.value.trim():'',
            consent:!!(form.elements.consent&&form.elements.consent.checked),
            marketing:!!(form.elements.marketing&&form.elements.marketing.checked),
            _website:'',
            _formStartedAt:startedAt
          })});
          const result=await response.json().catch(()=>null);
          const next=result&&typeof result.checkoutUrl==='string'?safeURL(result.checkoutUrl):'';
          if(response.ok&&next){window.location.assign(next);return;}
        }catch{/* fall through to the message below */}
        if(button)button.disabled=false;
        /* Never claim a place was reserved: only payment reserves one. */
        say('We could not start checkout. Your details are still here. Please try again, or email hello@arrelladvisory.com.');
      });
      return;
    }
  }
  if(target&&link){link.href=target;link.hidden=false;if(fallback)fallback.hidden=true;}
})();

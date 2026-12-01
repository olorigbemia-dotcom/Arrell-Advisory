/* Dedicated MailerLite form; never subscribe workshop leads to the general newsletter. */
(()=>{'use strict';
const ACCOUNT='1271838',FORM=''; // Set to the dedicated embedded form ID from MailerLite.
const form=document.querySelector('#interest-form');if(!form)return;
const status=form.querySelector('[role=status]'),button=form.querySelector('button');
if(!FORM){status.textContent='Online waitlist signup is not available yet. Please contact hello@arrelladvisory.com.';return;}
button.disabled=false;
form.addEventListener('submit',async e=>{e.preventDefault();if(button.disabled||!form.reportValidity())return;
const fd=new FormData(form);if(fd.get('website'))return;
const fields={email:String(fd.get('email')).trim(),name:String(fd.get('name')).trim(),lab_business:fd.get('business'),lab_role:fd.get('role'),lab_price:fd.get('price'),lab_task:fd.get('task'),lab_consent:'Agreed to Business Labs email updates'};
for(const k of ['topics','days','times']){const values=fd.getAll(k);if(!values.length){status.textContent='Please select at least one option for each required group.';form.querySelector('[name="'+k+'"]').focus();return;}fields['lab_'+k]=values.join('; ');}
const body=new URLSearchParams();for(const [k,v] of Object.entries(fields))body.set('fields['+k+']',v||'');body.set('ml-submit','1');body.set('anticsrf','true');
button.disabled=true;form.setAttribute('aria-busy','true');status.textContent='Submitting your interest…';
const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),20000);
try{const res=await fetch('https://assets.mailerlite.com/jsonp/'+ACCOUNT+'/forms/'+FORM+'/subscribe',{method:'POST',body,signal:controller.signal});const result=await res.json();if(!res.ok||(result.success!==true&&result.success!=='true'))throw Error();form.reset();status.textContent='Thank you! Please check your inbox for any confirmation instructions. Waitlist members receive a 48-hour priority registration window in January. No payment is required today.';}catch{status.textContent='We could not confirm your submission. Your responses are still here. Please try again or contact hello@arrelladvisory.com.';}finally{clearTimeout(timer);button.disabled=false;form.removeAttribute('aria-busy');}
});})();
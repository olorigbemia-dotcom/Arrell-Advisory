import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import assert from 'node:assert/strict';

const paths = execFileSync('git',['ls-files','-z']).toString().split('\0').filter(Boolean);
const issues = [];
const secretPatterns = [
  /\b(?:sk|rk)_(?:live|test)_[A-Za-z0-9]{12,}\b/,
  /\bwhsec_[A-Za-z0-9]{12,}\b/,
  /\bgh[pousr]_[A-Za-z0-9]{30,}\b/,
  /\bgithub_pat_[A-Za-z0-9_]{30,}\b/,
  /-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/,
  /\bAKIA[A-Z0-9]{16}\b/
];
for (const path of paths) {
  if (/(^|\/)(?:\.env(?:\..+)?|id_rsa|id_ed25519|credentials\.json)$/.test(path) && !/\.env\.(?:example|sample|template)$/.test(path)) issues.push(path+': potentially sensitive filename');
  if (!/\.(?:js|mjs|cjs|html|css|json|ya?ml|md|txt|xml|py|sh|toml|ini|conf)$/i.test(path) && !/(?:^|\/)CNAME$/.test(path)) continue;
  const raw=readFileSync(path,'utf8');
  if (secretPatterns.some(pattern=>pattern.test(raw))) issues.push(path+': possible credential (value omitted)');
  if (/\.(?:js|mjs|cjs)$/i.test(path)) {
    try { execFileSync(process.execPath,['--check',path],{stdio:'ignore'}); }
    catch { issues.push(path+': JavaScript syntax check failed'); }
  }
  if (/\.html$/i.test(path) && /<(?:script|iframe|form)\b[^>]*\b(?:src|action)\s*=\s*["']http:\/\//i.test(raw)) issues.push(path+': insecure HTTP script, frame or form endpoint');
}
const regPath='ai-ready-leaders/registration.js';
if (paths.includes(regPath)) {
  const js=readFileSync(regPath,'utf8');
  function result(kind,info,date='2026-12-01',open=true) {
    const e=()=>({hidden:true,textContent:'',href:'',setAttribute(k,v){this[k]=v;}});
    const link=e(), fallback=e(), closed=e(), hero=e(), heading=e(), amount=e();
    fallback.hidden=false;
    const panel={dataset:{aaRegistration:'test',kind,open:String(open),date:'2026-12-19'},querySelector:s=>({'[data-aa-register-link]':link,'[data-aa-register-fallback]':fallback,'[data-aa-register-closed]':closed,h2:heading,'[data-aa-active-price]':amount}[s]||null)};
    const document={querySelectorAll:()=>[],getElementById:()=>null,querySelector:s=>s==='[data-aa-registration]'?panel:hero};
    const FakeIntl={DateTimeFormat:function(){return{formatToParts:()=>['year','month','day'].map((type,i)=>({type,value:date.split('-')[i]}))};}};
    runInNewContext(js,{document,window:{AA_LEADER_REGISTRATION:{test:info}},Intl:FakeIntl,URL});
    return {link,heading,amount};
  }
  const info={earlyBirdUntil:'2026-12-10',earlyBirdCheckout:'https://buy.stripe.com/test_example',regularCheckout:'https://checkout.stripe.com/c/pay/example'};
  try {
    assert.equal(result('Paid',info).link.href,info.earlyBirdCheckout);
    assert.equal(result('Paid',info,'2026-12-11').link.href,info.regularCheckout);
    assert.equal(result('Paid',info,'2026-12-20').link.hidden,true);
    assert.equal(result('Paid',info,'2026-12-01',false).link.hidden,true);
    assert.equal(result('Paid',{}).link.hidden,true);
    for(const bad of ['http://buy.stripe.com/a','https://buy.stripe.com.example.org/a','https://example.org/a','https://buy.stripe.com@evil.example/a','https://user@buy.stripe.com/a','https://buy.stripe.com:444/a','javascript:alert(1)','https://preview.mailerlite.io/forms/a/share']) {
      assert.equal(result('Paid',{...info,earlyBirdCheckout:bad}).link.hidden,true);
    }
    assert.equal(result('Free',{formUrl:'https://preview.mailerlite.io/forms/a/share'}).link.hidden,false);
    assert.equal(result('Free',{formUrl:'https://buy.stripe.com/a'}).link.hidden,true);
    assert.equal(result('Paid',info).link.referrerpolicy,'no-referrer');
  } catch { issues.push(regPath+': registration destination regression test failed'); }
}
if (issues.length) { console.error(issues.join('\n')); process.exitCode=1; }
else console.log('Website source security checks passed (current tracked files only).');

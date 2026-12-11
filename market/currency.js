// Display-only BCV conversion. Never use these values for payment, commission or settlement.
const KEY='muevete-display-currency-v1', CACHE='muevete-bcv-rate-v1';
const PERIOD=15*60*1000, MAX_AGE_DAYS=4;
const sources=['https://bcv.today/api/v1/rate.json','https://cdn.jsdelivr.net/gh/grupoclip/bcv-api/api/v1/rate.json'];
const read=k=>{try{return localStorage.getItem(k);}catch{return null;}};
const save=(k,v)=>{try{localStorage.setItem(k,v);}catch{}};
const day=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Caracas',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const fmt=new Intl.NumberFormat('es-VE',{minimumFractionDigits:2,maximumFractionDigits:2});
const daysBetween=(a,b)=>(Date.parse(b+'T12:00:00Z')-Date.parse(a+'T12:00:00Z'))/86400000;
export function validateRate(data,today=day()){
 const rate=Number(data?.USD), effective=data?.effective_date;
 if(!Number.isFinite(rate)||rate<=0||rate>1e12||typeof effective!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(effective))return null;
 const age=daysBetween(effective,today);
 if(!Number.isFinite(age)||age<0||age>MAX_AGE_DAYS)return null;
 return {USD:rate,effective_date:effective};
}
export function convertPrice(amount,from,to,rate){
 const n=Number(amount);
 if(!Number.isFinite(n)||n<0||!['USD','VES'].includes(from)||!['USD','VES'].includes(to))return null;
 if(from===to||n===0)return n;
 if(!Number.isFinite(rate)||rate<=0)return null;
 return from==='USD'?n*rate:n/rate;
}
let preference=read(KEY)==='VES'?'VES':'USD', snapshot=null, state='loading', pending=null, checked=0;
try{snapshot=validateRate(JSON.parse(read(CACHE)||'null'));}catch{}
export function markPrice(node,amount,currency,suffix=''){
 const n=Number(amount),from=currency||'USD';
 if(amount==null||!Number.isFinite(n)||n<=0||!['USD','VES'].includes(from))return node;
 node.dataset.mvPrice=String(n);node.dataset.mvCurrency=from;node.dataset.mvSuffix=suffix;
 paintPrice(node);return node;
}
export function copyPrice(source,target){
 if(source?.dataset.mvPrice!=null)return markPrice(target,source.dataset.mvPrice,source.dataset.mvCurrency,source.dataset.mvSuffix||'');
 return target;
}
function paintPrice(node){
 const from=node.dataset.mvCurrency,n=Number(node.dataset.mvPrice),rate=validateRate(snapshot)?.USD;
 const converted=convertPrice(n,from,preference,rate);
 const to=converted===null?from:preference,v=converted===null?n:converted;
 const label=(to==='VES'?'Bs. ':'$ ')+fmt.format(v)+(node.dataset.mvSuffix||'');
 if(node.textContent!==label)node.textContent=label;
 if(to!==from)node.title='Equivalente referencial · Tasa BCV '+snapshot.effective_date+' · Moneda original: '+from+' '+fmt.format(n);
 else node.removeAttribute('title');
}
function paint(){
 snapshot=validateRate(snapshot);
 document.querySelectorAll('[data-mv-price]').forEach(paintPrice);
 document.querySelectorAll('[data-mv-select]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mvSelect===preference)));
 document.querySelectorAll('[data-mv-rate]').forEach(el=>{
  const date=snapshot? snapshot.effective_date.split('-').reverse().join('/'):'';
  el.textContent=snapshot?'BCV: Bs. '+fmt.format(snapshot.USD)+' · '+date+(state==='error'?' · Última tasa disponible':''):state==='loading'?'Consultando tasa BCV…':'Tasa BCV no disponible';
  el.title=snapshot?'Bolívares por USD · Fecha valor '+date+'. Datos del BCV vía BCV Today.':'Los precios conservan su moneda original si no hay una tasa válida.';
 });
}
async function request(url){
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),7000);
 try{
  const res=await fetch(url,{cache:'no-store',credentials:'omit',signal:controller.signal});
  if(!res.ok)throw Error('HTTP '+res.status);
  const validated=validateRate(await res.json());
  if(!validated)throw Error('Invalid or stale effective date');
  return validated;
 }finally{clearTimeout(timer);}
}
async function refresh(force=false){
 if(pending)return pending;
 if(!force&&Date.now()-checked<60000)return;
 checked=Date.now();
 pending=(async()=>{
  for(const url of sources){
   try{const next=await request(url);
    if(snapshot&&next.effective_date<snapshot.effective_date)continue;
    snapshot=next;state='ready';save(CACHE,JSON.stringify(next));paint();return;
   }catch{}
  }
  state='error';paint();
 })();
 try{await pending;}finally{pending=null;}
}
function init(){
 const controls=document.querySelectorAll('[data-mv-selector]');
 if(!controls.length)return;
 for(const control of controls){
  control.addEventListener('click',event=>{
   const button=event.target.closest('[data-mv-select]');
   if(!button||!['USD','VES'].includes(button.dataset.mvSelect))return;
   preference=button.dataset.mvSelect;save(KEY,preference);paint();void refresh();
  });
 }
 // Only watch inserted price nodes (including the cloned event details), not changes to labels.
 new MutationObserver(records=>{
  for(const rec of records)for(const node of rec.addedNodes){
   if(node.nodeType!==1)continue;
   if(node.matches('[data-mv-price]'))paintPrice(node);
   node.querySelectorAll('[data-mv-price]').forEach(paintPrice);
  }
 }).observe(document.body,{subtree:true,childList:true});
 window.addEventListener('storage',event=>{if(event.key===KEY){preference=read(KEY)==='VES'?'VES':'USD';paint();}});
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)void refresh();});
 window.addEventListener('pageshow',()=>void refresh());
 setInterval(()=>{if(!document.hidden)void refresh(true);},PERIOD);
 paint();void refresh(true);
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();

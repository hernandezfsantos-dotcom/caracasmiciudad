import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../worker/gemini-ve.mjs';
let edge;
globalThis.Deno={serve(fn){edge=fn},env:{get:k=>env[k]}};
const secret='test-value-not-a-secret'.repeat(3);
const env={GEMINI_PILOT_GATE_SECRET:secret,SUPABASE_PUBLIC_KEY:'public-test'};
await import('../supabase/functions/muevete-ai/index.ts');
const origin='https://hernandezfsantos-dotcom.github.io';
function req(country,opts={}){
 const x=new Request('https://pilot.workers.dev/gemini',{method:'POST',headers:{origin,authorization:'Bearer test','x-mv-pilot-gate':'spoof','cf-ipcountry':'VE',...opts.headers},body:opts.body??'{}'});
 if(country!==undefined)Object.defineProperty(x,'cf',{value:{country}});
 return x;
}
test('blocks France, Portugal, missing location and spoofed client headers',async()=>{
 for(const country of ['FR','PT',undefined]){
  assert.equal((await worker.fetch(req(country),env)).status,403);
 }
});
test('fails closed without secrets and rejects very large payloads',async()=>{
 assert.equal((await worker.fetch(req('VE'),{})).status,503);
 assert.equal((await worker.fetch(req('VE',{body:'x'.repeat(15001)}),env)).status,413);
});
test('Venezuela forwards only server-held gate secret; direct edge calls fail',async(t)=>{
 const mock=t.mock.method(globalThis,'fetch',async(url,params)=>{
  assert.equal(url,'https://mgnxulbyeicgcivnsksx.supabase.co/functions/v1/muevete-ai');
  assert.equal(params.headers['x-mv-pilot-gate'],secret);
  assert.equal(params.headers.authorization,'Bearer test');
  assert.equal(params.headers['cf-ipcountry'],undefined);
  return new Response('{"ok":true}');
 });
 assert.equal((await edge(req('VE'))).status,403);
 assert.equal(mock.mock.callCount(),0);
 assert.equal((await worker.fetch(req('VE'),env)).status,200);
 assert.equal(mock.mock.callCount(),1);
});

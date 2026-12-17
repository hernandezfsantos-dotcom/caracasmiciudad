import test from 'node:test';
import assert from 'node:assert/strict';
let handle;
const env={};
globalThis.Deno={serve(fn){handle=fn},env:{get:k=>env[k]}};
await import('../supabase/functions/muevete-image/index.ts');
const request=(category='Música',authorization='Bearer example')=>new Request('https://localhost/muevete-image',{method:'POST',headers:{origin:'https://hernandezfsantos-dotcom.github.io',authorization},body:JSON.stringify({category})});
test('does not call Cloudflare until explicitly enabled; authenticates and checks the quota first',async t=>{
 let quotaAllowed=false, calls=[];
 t.mock.method(globalThis,'fetch',async(u,opts)=>{
  calls.push(u);
  if(u.includes('/auth/v1/user'))return new Response('{}');
  if(u.includes('/rpc/'))return Response.json(quotaAllowed);
  const p=JSON.parse(opts.body);
  assert.equal(p.steps,4);assert.match(p.prompt,/music notes/);assert.doesNotMatch(p.prompt,/Bearer example/);
  return Response.json({result:{image:'/9j/AAAA'}});
 });
 assert.equal((await handle(request())).status,503);
 assert.equal(calls.length,0);
 Object.assign(env,{MV_FLUX_FREE_ENABLED:'true',MV_CF_ACCOUNT_ID:'a'.repeat(32),MV_CF_WORKERS_AI_TOKEN:'test-only',SUPABASE_URL:'https://test.invalid',SUPABASE_ANON_KEY:'test-public'});
 assert.equal((await handle(request('Música',''))).status,401);
 assert.equal((await handle(request())).status,429);
 assert.equal(calls.filter(u=>u.includes('api.cloudflare')).length,0);
 quotaAllowed=true;
 const good=await handle(request());assert.equal(good.status,200);assert.equal((await good.json()).image,'/9j/AAAA');
 assert.equal(calls.filter(u=>u.includes('api.cloudflare')).length,1);
});

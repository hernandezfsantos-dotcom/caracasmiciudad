const site="https://hernandezfsantos-dotcom.github.io";
const cors={"Access-Control-Allow-Origin":site,"Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info","Access-Control-Allow-Methods":"POST, OPTIONS","Content-Type":"application/json","Cache-Control":"no-store",Vary:"Origin"};
const reply=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:cors});
const a:Record<string,string>={"musica":"colorful music notes and stage lights","teatro":"theatre curtains and a spotlight","gastronomia":"Venezuelan cuisine and cooking utensils","talleres":"creative tools and simple shapes","deporte":"sport silhouettes and motion","artes":"colorful art materials and simple shapes"};
Deno.serve(async req=>{
 if(req.headers.get("origin")&&req.headers.get("origin")!==site)return reply({error:"Origen no permitido."},403);
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers:cors});
 if(req.method!=="POST")return reply({error:"Método no permitido."},405);
 const authorization=req.headers.get("authorization");
 const url=Deno.env.get("SUPABASE_URL"), anon=Deno.env.get("SUPABASE_ANON_KEY"), account=Deno.env.get("MV_CF_ACCOUNT_ID"), token=Deno.env.get("MV_CF_WORKERS_AI_TOKEN");
 if(Deno.env.get("MV_FLUX_FREE_ENABLED")!=="true"||!account||!/^[a-f0-9]{32}$/i.test(account)||!token)return reply({error:"La imagen con IA todavía no está conectada. Puedes elegir una plantilla gratuita."},503);
 if(!authorization?.startsWith("Bearer ")||!url||!anon)return reply({error:"Inicia sesión."},401);
 const headers={Authorization:authorization,apikey:anon,"Content-Type":"application/json"};
 try{
  const verified=await fetch(url+"/auth/v1/user",{headers,signal:AbortSignal.timeout(8000)});
  if(!verified.ok)return reply({error:"Inicia sesión."},401);
  const bytes=await req.arrayBuffer();
  if(bytes.length>1000)return reply({error:"Solicitud demasiado larga."},413);
  let body;try{body=JSON.parse(new TextDecoder().decode(bytes));}catch{return reply({error:"Solicitud no válida."},400);}
  const category=typeof body?.category==="string"?body.category.normalize("NFD").replace(/\p{Diacritic}/gu,"").trim().toLowerCase():"";
  const concept=Object.hasOwn(a,category)?a[category]:"abstract Venezuelan cultural festival with graphic shapes";
  const quota=await fetch(url+"/rest/v1/rpc/mv_ai_quota",{method:"POST",headers,body:"{}",signal:AbortSignal.timeout(8000)});
  if(!quota.ok||(await quota.json())!==true)return reply({error:"Límite diario alcanzado o perfil de anunciante necesario. Puedes crear un afiche gratis."},429);
  const result=await fetch("https://api.cloudflare.com/client/v4/accounts/"+account+"/ai/run/@cf/black-forest-labs/flux-1-schnell",{
   method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},redirect:"error",signal:AbortSignal.timeout(25000),
   body:JSON.stringify({prompt:"Landscape stylized editorial illustration background with "+concept+". Abstract graphic design, generous dark space for text at the bottom, no lettering, no logos, no identifiable people, no real venue.",steps:4})
  });
  if(!result.ok)return reply({error:result.status===429?"Cuota gratuita agotada. Elige una plantilla.":"Generación no disponible. Elige una plantilla."},result.status===429?429:503);
  const data=await result.json(), image=data?.result?.image;
  if(typeof image!=="string"||!image.startsWith("/9j/")||image.length>6990508)return reply({error:"No se pudo preparar la ilustración."},503);
  return reply({image});
 }catch{return reply({error:"Generación no disponible. Elige una plantilla."},503);}
});

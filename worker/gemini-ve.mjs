const SITE="https://hernandezfsantos-dotcom.github.io";
const UPSTREAM="https://mgnxulbyeicgcivnsksx.supabase.co/functions/v1/muevete-ai";
const MAX=15000;
const cors={"Access-Control-Allow-Origin":SITE,"Access-Control-Allow-Methods":"POST, OPTIONS","Access-Control-Allow-Headers":"authorization, content-type","Cache-Control":"no-store",Vary:"Origin"};
const fail=(error,status)=>Response.json({error},{status,headers:cors});
export default {async fetch(req,env){
 if(new URL(req.url).pathname!=="/gemini") return fail("Ruta no disponible.",404);
 if(req.headers.get("origin")!==SITE) return fail("Origen no permitido.",403);
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers:cors});
 if(req.method!=="POST")return fail("Método no permitido.",405);
 if(req.cf?.country!=="VE")return fail("Gemini solo está disponible en Venezuela. Puedes usar las sugerencias básicas.",403);
 if(!env.GEMINI_PILOT_GATE_SECRET||env.GEMINI_PILOT_GATE_SECRET.length<43||!env.SUPABASE_PUBLIC_KEY)return fail("Piloto no disponible.",503);
 const authorization=req.headers.get("authorization");
 if(!authorization?.startsWith("Bearer "))return fail("Inicia sesión.",401);
 if(!req.body)return fail("Solicitud no válida.",400);
 const reader=req.body.getReader(), chunks=[];
 let n=0;
 try{
  for(;;){const {done,value}=await reader.read();if(done)break;n+=value.byteLength;if(n>MAX){await reader.cancel();return fail("Solicitud demasiado larga.",413);}chunks.push(value);}
  const body=new Uint8Array(n);let offset=0;
  for(const chunk of chunks){body.set(chunk,offset);offset+=chunk.byteLength;}
  const result=await fetch(UPSTREAM,{method:"POST",headers:{authorization,apikey:env.SUPABASE_PUBLIC_KEY,"Content-Type":"application/json","x-mv-pilot-gate":env.GEMINI_PILOT_GATE_SECRET},body,redirect:"error",signal:AbortSignal.timeout(30000)});
  return new Response(result.body,{status:result.status,headers:{...cors,"Content-Type":"application/json"}});
 }catch{return fail("IA no disponible. Usa la sugerencia básica.",503);}
}};

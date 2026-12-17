import {qrMatrix} from './qr-local.js?v=1';
const node=(tag,text)=>{const e=document.createElement(tag);if(text)e.textContent=text;return e};
const err=e=>e?.code==='P0001'?e.message:'No pudimos verificar la entrada. Inténtalo de nuevo.';
export function attachTicket(details, db, id){
 const status=node('p','Abre la entrada para cargar tu código.');status.setAttribute('role','status');
 const container=node('div');const button=node('button','Cargar entrada');button.type='button';
 details.append(status,container,button);let loading=false;
 async function load(){
  if(loading)return;loading=true;button.disabled=true;container.replaceChildren();status.textContent='Verificando entrada…';
  try{
   const {data,error}=await db.rpc('mv_ticket',{p_reserva:id});if(error)throw error;
   if(data.used_at){status.textContent='Esta entrada ya fue utilizada.';return;}
   const matrix=qrMatrix(data.token), scale=5, size=(matrix.length+8)*scale;
   const canvas=node('canvas');canvas.width=canvas.height=size;canvas.style.cssText='display:block;width:min(100%,240px);height:auto;margin:12px auto;image-rendering:pixelated';canvas.setAttribute('aria-label','Código QR de tu entrada');
   const c=canvas.getContext('2d');c.fillStyle='#fff';c.fillRect(0,0,size,size);c.fillStyle='#111';
   matrix.forEach((row,y)=>row.forEach((dark,x)=>{if(dark)c.fillRect((x+4)*scale,(y+4)*scale,scale,scale)}));
   const code=node('code',data.token);code.style.overflowWrap='anywhere';const download=node('button','Guardar QR');download.type='button';download.onclick=()=>{const a=node('a');a.download='muevete-entrada.png';a.href=canvas.toDataURL();a.click();};
   container.append(canvas,node('p','Código de acceso (también se acepta manualmente):'),code,node('p','Entrada de grupo: '+data.cantidad+' participante(s). Presenten este código juntos.'),download);
   status.textContent='Entrada confirmada. No compartas tu código.';button.textContent='Actualizar entrada';
  }catch(e){status.textContent=err(e)}finally{loading=false;button.disabled=false;}
 }
 button.onclick=load;details.addEventListener('toggle',()=>{if(details.open)load()});if(details.open)load();
}
export function attachValidator(root,db,onValidated){
 if(!root||root.querySelector('[data-mv-checkin]'))return;
 const panel=node('section');panel.dataset.mvCheckin='1';panel.className='row';panel.append(node('h3','Validar entrada QR'),node('p','Escanea el ticket del cliente o introduce el código. Solo valida entradas de tus eventos.'));
 const form=node('form'),label=node('label','Código de entrada'),input=node('input');input.required=true;input.placeholder='MV1:…';input.maxLength=40;input.autocomplete='off';input.spellcheck=false;label.append(input);
 const submit=node('button','Validar entrada');submit.type='submit';const scan=node('button','Escanear con cámara');scan.type='button';const stop=node('button','Cerrar cámara');stop.type='button';stop.hidden=true;
 const status=node('p');status.setAttribute('role','status');const video=node('video');video.muted=true;video.playsInline=true;video.hidden=true;video.style.cssText='max-width:100%;width:320px;border-radius:12px';
 form.append(label,submit);panel.append(form,scan,stop,video,status);root.prepend(panel);
 let stream=null, frame=0,generation=0;
 function close(){generation++;cancelAnimationFrame(frame);stream?.getTracks().forEach(t=>t.stop());stream=null;video.srcObject=null;video.hidden=true;stop.hidden=true;scan.disabled=false;}
 stop.onclick=close;
 form.onsubmit=async e=>{e.preventDefault();const token=input.value.trim();if(!/^MV1:[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(token)){status.textContent='Introduce un código válido.';return;}if(!confirm('¿Confirmar el acceso de este grupo? El código solo puede utilizarse una vez.'))return;submit.disabled=true;
 try{const {data,error}=await db.rpc('mv_redeem',{p_token:token});if(error)throw error;status.textContent='✓ Entrada validada: '+data.titulo+' · '+data.cantidad+' participante(s).';input.value='';if(onValidated)onValidated(data);}catch(e){status.textContent=err(e)}finally{submit.disabled=false;}};
 scan.onclick=async()=>{if(!('BarcodeDetector' in window)||!navigator.mediaDevices?.getUserMedia){status.textContent='Este navegador no permite escanear QR. Introduce el código manualmente.';return;}const v=++generation;scan.disabled=true;
 try{const detector=new BarcodeDetector({formats:['qr_code']});const media=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false});if(v!==generation||!panel.isConnected){media.getTracks().forEach(t=>t.stop());return;}stream=media;video.srcObject=stream;video.hidden=false;stop.hidden=false;await video.play();const tick=async()=>{if(v!==generation||!panel.isConnected||panel.closest('[hidden]')){close();return;}try{const results=await detector.detect(video);if(v!==generation)return;const match=results.find(x=>/^MV1:[a-f0-9-]{36}$/i.test(x.rawValue));if(match){input.value=match.rawValue;close();status.textContent='Código leído. Pulsa Validar entrada para confirmar.';return;}}catch{}frame=requestAnimationFrame(tick)};frame=requestAnimationFrame(tick);}catch{close();status.textContent='No pudimos abrir la cámara. Introduce el código manualmente.';}};
 window.addEventListener('pagehide',close,{once:true});
 window.addEventListener('hashchange',close,{once:true});
}

/* Share a public activity without including session or authentication parameters. */
export function shareButton(title,url){
 const button=document.createElement('button');button.type='button';button.className='mv-share-button secondary';button.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 10.5 6.8-4m-6.8 7 6.8 4"/></svg> Compartir';
 const whatsapp=document.createElement('a');whatsapp.className='mv-share-button secondary';whatsapp.textContent='WhatsApp';whatsapp.setAttribute('aria-label','Compartir por WhatsApp: '+title);whatsapp.href='https://wa.me/?text='+encodeURIComponent(title+' · Muévete.hoy\n'+url);whatsapp.target='_blank';whatsapp.rel='noopener noreferrer';
 const status=document.createElement('p');status.className='mv-share-status';status.setAttribute('role','status');
 button.addEventListener('click',async()=>{
   status.replaceChildren();
   if(navigator.share){try{await navigator.share({title,text:title+' · Muévete.hoy',url});return;}catch(error){if(error?.name==='AbortError')return;}}
   try{await navigator.clipboard.writeText(url);status.textContent='Enlace copiado.';return;}catch{}
   const field=document.createElement('input');field.type='text';field.readOnly=true;field.value=url;field.setAttribute('aria-label','Enlace de la actividad');status.append(document.createTextNode('Copia este enlace: '),field);field.focus();field.select();
 });
 return {button,whatsapp,status};
}

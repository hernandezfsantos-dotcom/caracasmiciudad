/* Reuse the marketplace authentication UI on top of the original home page. */
(() => {
  const overlay=document.getElementById('home-auth-overlay');
  const frame=document.getElementById('home-auth-frame');
  const loading=document.getElementById('home-auth-loading');
  const fallback=document.getElementById('home-auth-fallback');
  if(!overlay||!frame||!loading||!fallback||typeof overlay.showModal!=='function')return;
  const market=new URL('market/',location.href);
  let trigger=null,priorOverflow='',lastHeight=0,accessTimer=0;
  function clearAccessTimer(){window.clearTimeout(accessTimer);accessTimer=0;}
  function openDirect(){clearAccessTimer();location.assign(fallback.href);}
  function fit(){
    if(!overlay.open||!lastHeight)return;
    const viewport=window.visualViewport;
    const max=Math.max(80,Math.floor(Math.min(window.innerHeight,viewport?.height||window.innerHeight)-(window.innerWidth<=600?16:24)));
    frame.style.height=Math.min(lastHeight,max)+'px';
  }
  function close(){if(overlay.open)overlay.close();}
  function open(target,link){
    if(overlay.open)return;
    trigger=link;priorOverflow=document.documentElement.style.overflow;
    lastHeight=0;loading.hidden=false;loading.querySelector('p').textContent='Conectando con el acceso seguro…';frame.hidden=false;
    frame.style.visibility='hidden';frame.style.height='1px';
    clearAccessTimer();
    const direct=new URL('access-24.html',market);
    direct.searchParams.set('intent',target==='#publicar'?'publicar':target==='#organizador'?'organizador':'cuenta');
    direct.searchParams.set('v','20261212-clean-access-24');
    fallback.href=direct.href;
    const src=new URL(direct);
    src.searchParams.set('embed','1');
    src.searchParams.set('intent',target==='#publicar'?'publicar':target==='#organizador'?'organizador':'cuenta');
    src.searchParams.set('v','20261212-clean-access-24');
    src.hash='#acceso';
    overlay.showModal();
    document.documentElement.style.overflow='hidden';
    frame.src=src.href;
    // Never leave visitors waiting for an embedded page that cannot initialize.
    accessTimer=window.setTimeout(()=>{if(overlay.open&&!lastHeight){loading.querySelector('p').textContent='No pudimos cargar el acceso aquí. Puedes abrirlo directamente.';frame.hidden=true;}},8000);
  }
  document.addEventListener('click',event=>{
    if(event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
    const anchor=event.target.closest?.('a[href]');
    if(!anchor||anchor===fallback||overlay.contains(anchor)||anchor.target==='_blank'||anchor.hasAttribute('download'))return;
    const url=new URL(anchor.href,location.href);
    if(url.origin!==market.origin||url.pathname!==market.pathname||!['#cuenta','#publicar','#organizador'].includes(url.hash))return;
    event.preventDefault();open(url.hash,anchor);
  });
  document.getElementById('home-auth-close').onclick=close;
  fallback.textContent='Continuar al acceso';
  fallback.addEventListener('click',event=>{event.preventDefault();openDirect();});
  frame.addEventListener('error',()=>{if(overlay.open&&!lastHeight){clearAccessTimer();loading.querySelector('p').textContent='No pudimos cargar el acceso aquí.';frame.hidden=true;}});
  overlay.addEventListener('cancel',event=>{event.preventDefault();close();});
  overlay.addEventListener('click',event=>{if(event.target===overlay)close();});
  overlay.addEventListener('close',()=>{
    clearAccessTimer();
    frame.removeAttribute('src');frame.hidden=true;loading.hidden=false;lastHeight=0;
    document.documentElement.style.overflow=priorOverflow;
    trigger?.focus({preventScroll:true});trigger=null;
  });
  window.addEventListener('resize',fit);
  window.visualViewport?.addEventListener('resize',fit);
  window.addEventListener('message',event=>{
    if(!overlay.open||event.origin!==location.origin||event.source!==frame.contentWindow)return;
    const data=event.data;
    if(!data||data.channel!=='muevete-home-auth')return;
    if(data.type==='ready'||data.type==='resize'){
      if(!Number.isFinite(data.height)||data.height<100||data.height>10000)return;
      clearAccessTimer();
      lastHeight=data.height;loading.hidden=true;frame.hidden=false;frame.style.visibility='visible';fit();
      if(data.type==='ready'){
        // Match the exact colors and typography of the actual header wordmark.
        try{
          const original=document.querySelector('.home-logo .hoy-brand');
          const logo=frame.contentDocument?.querySelector('#acceso .hoy-brand');
          if(original&&logo){
            for(const [from,to] of [[original,logo],[original.querySelector('.hoy-dot'),logo.querySelector('.hoy-dot')],[original.querySelector('.hoy-red'),logo.querySelector('.hoy-red')]]){
              if(!from||!to)continue;
              const css=getComputedStyle(from);
              for(const key of ['color','fontFamily','fontWeight','fontStyle','letterSpacing'])to.style[key]=css[key];
            }
          }
        }catch{}
      }
    }else if(data.type==='close')close();
    else if(data.type==='done'&&['#cuenta','#publicar','#organizador'].includes(data.target)){
      location.assign(new URL(data.target,market).href);
    }else if(data.type==='oauth'&&typeof data.url==='string'){
      try{
        const url=new URL(data.url);
        if(url.origin==='https://mgnxulbyeicgcivnsksx.supabase.co'&&url.pathname==='/auth/v1/authorize'&&url.searchParams.get('provider')==='google')location.assign(url.href);
      }catch{}
    }
  });
})();
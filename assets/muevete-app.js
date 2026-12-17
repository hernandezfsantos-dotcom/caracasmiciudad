/* Installed Muévete.hoy: shared content, dedicated app navigation. */
(() => {
 'use strict';
 const root=document.documentElement;
 const standalone=()=>window.top===window&&(matchMedia('(display-mode: standalone)').matches||matchMedia('(display-mode: fullscreen)').matches||matchMedia('(display-mode: minimal-ui)').matches||navigator.standalone===true);
 /* Explicit preview link for reviewing the app interface before installation; ordinary browser visits remain web mode. */
 const preview=new URLSearchParams(location.search).get('modo')==='app';
 if(!standalone()&&!preview)return;
 if(window.top!==window)return;
 root.classList.add('mv-app');
 const boot=()=>{
  const body=document.body, home=body.classList.contains('muevete-home'), market=!!document.getElementById('mv-market-header');
  if(!home&&!market)return;
  if(market&&(root.dataset.homeAuthEmbed==='true'||new URLSearchParams(location.search).get('office')==='1'))return;
  const cities=['caracas','valencia','maracaibo','lecheria','barquisimeto','maracay','margarita'];
  const here=new URL(location.href);
  const knownCity=here.searchParams.get('ciudad');
  let city=cities.includes(knownCity)?knownCity:'caracas';
  try {
   if(home)sessionStorage.setItem('mv-app-city',city);
   else {const saved=sessionStorage.getItem('mv-app-city');if(cities.includes(saved))city=saved;}
  }catch{}
  const homeBase=new URL(home?'./':'../',location.href);
  const marketBase=new URL(home?'market/':'./',location.href);
  const homeUrl=(screen)=>{
   const u=new URL(homeBase.href);u.searchParams.set('ciudad',city);
   if(preview)u.searchParams.set('modo','app');
   if(screen==='discover')u.searchParams.set('vista','descubrir');
   if(screen==='favorites')u.searchParams.set('favoritos','1');
   return u.href;
  };
  const brand=document.querySelector(home?'.home-logo':'#mv-market-header>.brand');if(brand)brand.href=homeUrl('home');
  const marketUrl=(sub)=>{const u=new URL(marketBase.href);if(preview)u.searchParams.set('modo','app');u.hash='#cuenta'+(sub?'/'+sub:'');return u.href;};
  const paths={
   home:'<path d="m3 10 9-7 9 7v11h-7v-7h-4v7H3z"/>',
   discover:'<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5z"/>',
   favorites:'<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-7.5 1-1.1a5.5 5.5 0 0 0 0-7.8Z"/>',
   reservations:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18m5 5 2 2 4-4"/>',
   profile:'<circle cx="12" cy="7" r="4"/><path d="M4 22v-3a8 8 0 0 1 16 0v3"/>',
   alerts:'<path d="M18 8a6 6 0 0 0-12 0c0 7-3 8-3 9h18c0-1-3-2-3-9m-8 12a2 2 0 0 0 4 0"/>'
  };
  const svg=(key)=>'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">'+paths[key]+'</svg>';
  const nav=document.createElement('nav');nav.className='mv-app-nav';nav.setAttribute('aria-label','Navegación de la aplicación');nav.hidden=true;
  const tabs=[['home','Inicio',homeUrl('home')],['discover','Descubrir',homeUrl('discover')],['favorites','Favoritos',homeUrl('favorites')],['reservations','Mis reservas',marketUrl('reservas')],['profile','Perfil',marketUrl('perfil')]];
  for(const [key,label,href] of tabs){
   const a=document.createElement('a');a.href=href;a.dataset.appTab=key;
   a.innerHTML='<span class="mv-app-symbol">'+svg(key)+'</span><span>'+label+'</span>';nav.append(a);
  }
  body.append(nav);
  const bell=document.createElement('a');bell.className='mv-app-bell';bell.href=marketUrl('alertas');bell.setAttribute('aria-label','Notificaciones');bell.innerHTML=svg('alerts');bell.hidden=true;
  (home?document.querySelector('.home-header-actions'):document.getElementById('mv-market-header'))?.append(bell);
  const toggle=home?document.getElementById('home-favorites'):null;
  const heading=home?document.querySelector('#eventos h2'):null;
  const originalHeading=heading?.textContent;
  let accountLink;
  if(home){
   accountLink=document.createElement('a');accountLink.className='mv-app-guest-save';accountLink.href=marketUrl('favoritos');accountLink.textContent='Ver favoritos de mi cuenta';accountLink.hidden=true;
   document.getElementById('eventos')?.append(accountLink);
  }
  const account=market?document.getElementById('cuenta'):null;
  const access=market?document.getElementById('acceso'):null;
  const favoritesNav=nav.querySelector('[data-app-tab="favorites"]');
  const bookingNav=nav.querySelector('[data-app-tab="reservations"]');
  const profileNav=nav.querySelector('[data-app-tab="profile"]');
  function activeTab(key){
   for(const a of nav.querySelectorAll('a')){if(a.dataset.appTab===key)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');}
  }
  function sync(){
   const accountVisible=account&&!account.hidden;
   const privateArea=market&&['organizador','publicar','admin','clave'].some(id=>{const el=document.getElementById(id);return el&&!el.hidden;});
   const publicMode=!privateArea;
   body.classList.toggle('mv-app-public',publicMode);
   nav.hidden=!publicMode||!!access?.open;
   bell.hidden=!publicMode||!!accountVisible;
   favoritesNav.href=accountVisible?marketUrl('favoritos'):homeUrl('favorites');
   if(home){
    const params=new URLSearchParams(location.search);
    const isFavorite=params.get('favoritos')==='1'||toggle?.getAttribute('aria-pressed')==='true';
    const screen=isFavorite?'favorites':params.get('vista')==='descubrir'||params.get('favoritos')==='1'||['#buscar-planes','#eventos','#categorias'].includes(location.hash)?'discover':'home';
    root.dataset.appScreen=screen;
    if(heading)heading.textContent=isFavorite?'Mis favoritos':originalHeading;
    if(accountLink)accountLink.hidden=!isFavorite;
    activeTab(screen);
   }else{
    const view=account?.dataset.customerView;
    const target=location.hash.split('/')[1];
    activeTab(accountVisible?(view==='favoritos'?'favorites':['reservas','entradas','historial'].includes(view)?'reservations':'profile'):location.hash.startsWith('#cuenta/')?(target==='favoritos'?'favorites':target==='reservas'?'reservations':'profile'):'discover');
   }
  }
  /* Reuse the already-loaded dashboard instead of fetching reservations again on every tab tap. */
  for(const [a,sub] of [[favoritesNav,'favoritos'],[bookingNav,'reservas'],[profileNav,'perfil']]){
   a.addEventListener('click',event=>{
    if(!account||account.hidden||event.button!==0||event.ctrlKey||event.metaKey||event.altKey||event.shiftKey)return;
    const action=document.querySelector('#cust-navigation [data-cust-target="'+sub+'"]');if(!action)return;
    event.preventDefault();
    action.click();
    history.replaceState(history.state,'',marketUrl(sub));sync();
   });
  }
  if(toggle)new MutationObserver(sync).observe(toggle,{attributes:true,attributeFilter:['aria-pressed']});
  if(market){
   for(const id of ['buscar','actividad','cuenta','organizador','publicar','admin','clave','acceso']){
    const el=document.getElementById(id);if(el)new MutationObserver(sync).observe(el,{attributes:true,attributeFilter:['hidden','open','data-customer-view']});
   }
  }
  window.addEventListener('hashchange',sync);window.addEventListener('pageshow',sync);
  sync();
 };
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
})();
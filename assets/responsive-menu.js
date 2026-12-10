/* Responsive navigation: same links, compact disclosure on narrow screens. */
(() => {
  const header=document.querySelector('body.muevete-home .home-header') || document.querySelector('body > header');
  const nav=header?.querySelector('nav');
  if(!header||!nav||header.querySelector('.mv-menu-toggle'))return;
  const mobile=matchMedia('(max-width: 900px)');
  const home=header.classList.contains('home-header');
  const actions=home?header.querySelector('.home-header-actions'):header;
  const toggle=document.createElement('button');
  toggle.type='button';toggle.className='mv-menu-toggle';
  toggle.style.touchAction='manipulation';
  nav.id=nav.id||'mv-main-navigation';
  toggle.setAttribute('aria-controls',nav.id);
  toggle.setAttribute('aria-expanded','false');
  toggle.setAttribute('aria-label','Abrir menú');
  const glyph=()=>{toggle.innerHTML=toggle.getAttribute('aria-expanded')==='true'?'<svg style="pointer-events:none" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="m6 6 12 12M18 6 6 18"/></svg>':'<svg style="pointer-events:none" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 6h16M4 12h16M4 18h16"/></svg>';};
  if(home){
    const publish=header.querySelector('.header-publish');
    if(publish){const item=publish.cloneNode(true);item.className='mv-mobile-publish';nav.append(item);}
  }
  actions.append(toggle);
  header.classList.add('mv-nav-ready');
  function setOpen(open,focus=false){
    header.classList.toggle('mv-nav-open',open);
    toggle.setAttribute('aria-expanded',String(open));
    toggle.setAttribute('aria-label',open?'Cerrar menú':'Abrir menú');
    glyph();
    if(focus)toggle.focus({preventScroll:true});
  }
  toggle.addEventListener('click',()=>setOpen(toggle.getAttribute('aria-expanded')!=='true'));
  nav.addEventListener('click',event=>{if(mobile.matches&&event.target.closest('a'))setOpen(false);});
  document.addEventListener('keydown',event=>{if(event.key==='Escape'&&header.classList.contains('mv-nav-open'))setOpen(false,true);});
  document.addEventListener('click',event=>{
    // Use the original event path: the toggle icon may have been replaced during this click.
    const inside=typeof event.composedPath==='function'?event.composedPath().includes(header):header.contains(event.target);
    if(header.classList.contains('mv-nav-open')&&!inside)setOpen(false);
  });
  mobile.addEventListener?.('change',()=>setOpen(false));
  setOpen(false);
})();

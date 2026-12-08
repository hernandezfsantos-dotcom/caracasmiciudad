/* Shared city choice; Caracas remains the only live catalog until city data are ready. */
(() => {
  const cities = Object.freeze({"caracas":"Caracas","valencia":"Valencia","maracaibo":"Maracaibo","lecheria":"Lechería","barquisimeto":"Barquisimeto","maracay":"Maracay","margarita":"Margarita"});
  const select = document.getElementById('muevete-city');
  if (!select) return;
  const url = new URL(location.href);
  const requested = url.searchParams.get('ciudad');
  const city = Object.hasOwn(cities, requested) ? requested : 'caracas';
  const name = cities[city];
  document.querySelector('.hero-city-name').textContent = name;
  // Reuse the same eight real category shortcuts in every city.
  const categoryWord = document.getElementById('hero-category-word');
  const categoryToggle = document.getElementById('hero-category-toggle');
  const categories = [...new Set([...document.querySelectorAll('.quick-categories [data-category]')].map(button=>button.dataset.category).filter(Boolean))];
  if (categoryWord && categoryToggle && categories.length > 1) {
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let index = 0, timer = null, paused = reducedMotion.matches;
    const icons = {
      pause:'<svg viewBox="0 0 24 24" width="17" height="17" fill="currentColor" aria-hidden="true"><path d="M8 5h3v14H8zm5 0h3v14h-3z"/></svg>',
      play:'<svg viewBox="0 0 24 24" width="17" height="17" fill="currentColor" aria-hidden="true"><path d="m8 5 11 7-11 7z"/></svg>'
    };
    categoryWord.textContent = categories[index];
    function nextCategory(){
      index = (index + 1) % categories.length;
      categoryWord.textContent = categories[index];
      if (!reducedMotion.matches && typeof categoryWord.animate === 'function')
        categoryWord.animate([{opacity:.15,transform:'translateY(5px)'},{opacity:1,transform:'translateY(0)'}],{duration:280,easing:'ease-out'});
    }
    function sync(){
      if(timer !== null){clearInterval(timer);timer=null;}
      categoryToggle.setAttribute('aria-label', paused?'Reanudar la rotación de categorías':'Pausar la rotación de categorías');
      categoryToggle.title = paused?'Reanudar la rotación':'Pausar la rotación';
      categoryToggle.innerHTML = paused?icons.play:icons.pause;
      if(!paused && !document.hidden)timer=setInterval(nextCategory,2300);
    }
    categoryToggle.hidden = false;
    categoryToggle.addEventListener('click',()=>{paused=!paused;sync();});
    document.addEventListener('visibilitychange',sync);
    reducedMotion.addEventListener?.('change',event=>{paused=event.matches;sync();});
    sync();
  }
  if (city !== 'caracas') {
    const photo = document.querySelector('.hoy-hero img.hero-city');
    photo.src = 'assets/cities/' + city + '.webp';
    photo.alt = '';
    document.querySelector('.hoy-hero img.hero-culture').hidden = true;
    document.querySelector('.city-image-credit').hidden = false;
  }
  select.value = city;
  document.documentElement.dataset.mueveteCity = city;
  select.addEventListener('change', () => {
    if (!Object.hasOwn(cities,select.value)) return;
    const target = new URL(location.href);
    target.searchParams.set('ciudad',select.value);
    target.hash = '';
    location.assign(target.href);
  });
  const cityHome = './?ciudad=' + encodeURIComponent(city);
  for (const link of document.querySelectorAll('.home-logo,.home-nav a[aria-current="page"]')) link.href=cityHome;
  if (city === 'caracas') return;
  document.documentElement.dataset.cityPending = 'true';
  document.title = 'Qué hacer en ' + name + ' | Muévete.hoy';
  document.querySelector('meta[name="description"]')?.setAttribute('content','Agenda de actividades y experiencias en ' + name + '. Próximamente en Muévete.');
  document.querySelector('#eventos h2').textContent='Qué hacer en '+name;
  document.getElementById('city-coming-title').textContent='Muy pronto en '+name;
  document.getElementById('city-coming-soon').hidden=false;
  document.getElementById('closing-title').textContent='¿Qué te provoca hacer en '+name+'?';
  for(const node of document.querySelectorAll('#buscar-planes,.category-row,.discover-actions,#planes-reales,#home-favorites,#host,.header-publish,.closing-publish,.home-nav a[href="#categorias"],.home-nav a[href="#buscar-planes"],.home-nav a[href="#host"]'))node.hidden=true;
  const explore=document.querySelector('.closing-explore');
  if(explore){explore.href='./?ciudad=caracas';explore.textContent='Explorar Caracas';}
})();
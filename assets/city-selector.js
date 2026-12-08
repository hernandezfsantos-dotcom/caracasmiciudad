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
  // Automatically rotate the category names without any interactive controls.
  const categoryWord = document.getElementById('hero-category-word');
  const categories = [...new Set([...document.querySelectorAll('.quick-categories [data-category]')].map(button=>button.dataset.category).filter(Boolean))];
  if (categoryWord && categories.length > 1) {
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let index = 0, timer = null;
    categoryWord.textContent = categories[index];
    function nextCategory(){
      index = (index + 1) % categories.length;
      categoryWord.textContent = categories[index];
      if (!reducedMotion.matches && typeof categoryWord.animate === 'function')
        categoryWord.animate([{opacity:.15,transform:'translateY(5px)'},{opacity:1,transform:'translateY(0)'}],{duration:280,easing:'ease-out'});
    }
    function sync(){
      if(timer !== null){clearInterval(timer);timer=null;}
      if(!document.hidden && !reducedMotion.matches)timer=setInterval(nextCategory,2300);
    }
    document.addEventListener('visibilitychange',sync);
    reducedMotion.addEventListener?.('change',sync);
    sync();
  }
  if (city !== 'caracas') {
    const photo = document.querySelector('.hoy-hero img.hero-city');
    photo.src = 'assets/cities/' + city + '.webp' + (city === 'margarita' ? '?v=20261208-hd' : '');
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
  // Identical navigation, account actions and discovery controls in every city.
  for(const node of document.querySelectorAll('.home-nav a,.header-publish,#home-favorites,.header-account,#buscar-planes,.category-row,.discover-actions,#host,.closing-publish,#planes-reales'))node.removeAttribute('hidden');
  if (city === 'caracas') return;
  document.documentElement.dataset.cityPending = 'true';
  document.title = 'Qué hacer en ' + name + ' | Muévete.hoy';
  document.querySelector('meta[name="description"]')?.setAttribute('content','Agenda de actividades y experiencias en ' + name + '. Próximamente en Muévete.');
  document.querySelector('#eventos h2').textContent='Qué hacer en '+name;
  document.getElementById('city-coming-title').textContent='Muy pronto en '+name;
  document.getElementById('city-coming-soon').hidden=false;
  document.getElementById('closing-title').textContent='¿Qué te provoca hacer hoy en '+name+'?';
  // Keep the full Caracas navigation and filters visible for every city.
  // Never query or display Caracas events under another city's name.
  const zone = document.getElementById('zona');
  zone.replaceChildren(new Option('Todas las zonas de '+name,''));
  zone.setAttribute('aria-label','Zonas de '+name);
})();
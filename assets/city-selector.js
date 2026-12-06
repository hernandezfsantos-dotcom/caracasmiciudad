/* Shared city choice; Caracas remains the only live catalog until city data are ready. */
(() => {
  const cities = Object.freeze({"caracas":"Caracas","valencia":"Valencia","maracaibo":"Maracaibo","lecheria":"Lechería","barquisimeto":"Barquisimeto","maracay":"Maracay","margarita":"Margarita"});
  const select = document.getElementById('muevete-city');
  if (!select) return;
  const url = new URL(location.href);
  const requested = url.searchParams.get('ciudad');
  const city = Object.hasOwn(cities, requested) ? requested : 'caracas';
  const name = cities[city];
  const subtitles = {
    caracas:'Cultura, música y experiencias en la capital.',
    valencia:'Eventos, gastronomía y entretenimiento en Carabobo.',
    maracaibo:'Tradición, música y grandes eventos en la tierra del sol.',
    lecheria:'Vida cultural, gastronomía y experiencias junto al mar.',
    barquisimeto:'Arte, música y actividades para toda la familia.',
    maracay:'Teatro, cultura y entretenimiento en la Ciudad Jardín.',
    margarita:'Playas, festivales y experiencias únicas en la Isla de Margarita.'
  };
  document.querySelector('.hero-city-name').textContent = name.toLowerCase();
  document.querySelector('.hero-subtitle').textContent = subtitles[city];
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
  document.title = 'Qué hacer en ' + name + ' | Muévete.' + name.toLowerCase();
  document.querySelector('meta[name="description"]')?.setAttribute('content','Agenda de actividades y experiencias en ' + name + '. Próximamente en Muévete.');
  document.querySelectorAll('.home-logo .hoy-red,footer .hoy-red').forEach(node => {node.textContent=name.toLowerCase();});
  document.querySelector('.home-logo')?.setAttribute('aria-label','Muévete.'+name.toLowerCase()+' · Inicio');
  document.querySelector('#eventos h2').textContent='Qué hacer en '+name;
  document.getElementById('city-coming-title').textContent='Muy pronto en '+name;
  document.getElementById('city-coming-soon').hidden=false;
  document.getElementById('closing-title').textContent='¿Qué te provoca hacer en '+name+'?';
  for(const node of document.querySelectorAll('#buscar-planes,.category-row,.discover-actions,#planes-reales,#home-favorites,#host,.header-publish,.closing-publish,.home-nav a[href="#categorias"],.home-nav a[href="#buscar-planes"],.home-nav a[href="#host"]'))node.hidden=true;
  const explore=document.querySelector('.closing-explore');
  if(explore){explore.href='./?ciudad=caracas';explore.textContent='Explorar Caracas';}
})();
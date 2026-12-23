import {matchesCategory} from './categories.js?v=20261211-categories-8';
import {cityAgendas} from './city-agendas.js';
import {readHomeFavorites,writeHomeFavorite,listingFavoriteId,syncGuestListingFavorites} from './home-favorites.js?v=20261223-2';
import {ubicacionEditorial,direccionEditorial} from './ubicacion.js';
import {eventCard} from './event-card.js?v=20261223-discovery';
import {shareButton} from './share.js?v=20261223-2';
import {copyPrice} from './currency.js?v=20261211-bcv-1';
import {esEntradaLibre} from './entrada.js';
import {db,value,money,date} from './client.js';
const form=document.getElementById('buscar-planes'),period=document.getElementById('periodo'),day=document.getElementById('dia');
const favoriteToggle = document.getElementById('home-favorites');
const nameSearch=document.getElementById('nombre-evento');
let requestedPlan=new URLSearchParams(location.search).get('plan');
const favoriteIds = readHomeFavorites();
if (new URLSearchParams(location.search).get('favoritos') === '1') favoriteToggle.setAttribute('aria-pressed','true');

const viewer = document.getElementById('activity-viewer');
const viewerContent = viewer.querySelector('.viewer-content');
let returnFocus;
let photoObserver;
viewer.querySelector('.viewer-close').addEventListener('click', () => viewer.close());
viewer.addEventListener('click', event => {
  if (event.target !== viewer) return;
  const box = viewer.getBoundingClientRect();
  if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) viewer.close();
});
viewer.addEventListener('close', () => {
  photoObserver?.disconnect();
  viewerContent.replaceChildren();
  document.documentElement.classList.remove('viewing-activity');
  if (returnFocus?.isConnected) returnFocus.focus({preventScroll:true});
});
function openActivity(card, trigger, info) {
  if (viewer.open) return;
  returnFocus = trigger;
  const heading = crear('h2', trigger.textContent);
  heading.id = 'viewer-title';
  const content = crear('div', null, 'viewer-copy');
  const details = info.cloneNode(true);
  const category = details.querySelector('.agenda-category');
  if (category) content.append(category);
  content.append(heading, details);
  const frame = crear('div', null, 'sheet-frame');
  frame.append(content);
  const footer = crear('div', null, 'sheet-footer');
  const action = details.querySelector('.agenda-action,.free-plan-links a');
  if (action) footer.append(action);
  const shared=new URL(location.pathname,location.origin);
  shared.searchParams.set('ciudad',document.documentElement.dataset.mueveteCity||'caracas');
  shared.searchParams.set('plan',card.dataset.planId);
  shared.hash='eventos';
  const shareUrl=card.dataset.planId.startsWith('anuncio:')?new URL('market/#actividad/'+card.dataset.planId.slice(8),location.href).href:shared.href;
  const sharing=shareButton(heading.textContent,shareUrl);footer.append(sharing.button,sharing.whatsapp,sharing.status);
  viewerContent.replaceChildren(frame, footer);
  const cover = card.querySelector('figure,.agenda-cover');
  const showPhoto = () => {
    const photo = cover?.querySelector('img');
    if (!photo || frame.querySelector('.viewer-image')) return;
    const large = photo.cloneNode(false);
    large.className = 'viewer-image';
    large.loading = 'eager';
    large.removeAttribute('width');
    large.removeAttribute('height');
    frame.prepend(large);
    photoObserver?.disconnect();
  };
  if (cover && !cover.querySelector('img')) {
    photoObserver = new MutationObserver(showPhoto);
    photoObserver.observe(cover, {childList:true});
  } else showPhoto();
  document.documentElement.classList.add('viewing-activity');
  viewer.showModal();
  viewer.scrollTop = 0;
}

let favoriteUser=null, favoriteLoad=Promise.resolve();
const accountFavoriteIds=new Set();
function refreshHomeFavorites() {
  const saved = new Set([...readHomeFavorites(),...accountFavoriteIds]);
  if (saved.size === favoriteIds.size && [...saved].every(id => favoriteIds.has(id))) return;
  favoriteIds.clear();
  for (const id of saved) favoriteIds.add(id);
  for (const card of document.querySelectorAll('article[data-plan-id]')) {
    const button = card.querySelector('.home-card-favorite');
    if (!button) continue;
    const favorite = favoriteIds.has(card.dataset.planId);
    button.setAttribute('aria-pressed',String(favorite));
    button.setAttribute('aria-label',(favorite?'Quitar de favoritos: ':'Guardar en favoritos: ')+card.querySelector('h3').textContent);
  }
  if (favoriteToggle.getAttribute('aria-pressed') === 'true') void buscar();
}
function loadAccountFavorites(user){
  if(!user)return;
  favoriteLoad=(async()=>{
    await syncGuestListingFavorites(db,user).catch(()=>{});
    const {data,error}=await db.from('favoritos').select('anuncio_id').eq('usuario_id',user);
    if(error||favoriteUser!==user)return;
    accountFavoriteIds.clear();
    for(const row of data)accountFavoriteIds.add('anuncio:'+row.anuncio_id);
    refreshHomeFavorites();
  })().catch(()=>{});
}
db.auth.onAuthStateChange((_event,session)=>{
  const user=session?.user.id||null;
  if(user===favoriteUser)return;
  favoriteUser=user;accountFavoriteIds.clear();refreshHomeFavorites();
  if(user)setTimeout(()=>{if(favoriteUser===user)loadAccountFavorites(user);},0);
});
window.addEventListener('pageshow',()=>{refreshHomeFavorites();loadAccountFavorites(favoriteUser);});
window.addEventListener('storage',refreshHomeFavorites);

function homeCard(card, id, description = '') {
  const title = card.querySelector('h3');
  const button = document.createElement('button');
  button.className = 'home-card-favorite';
  button.type = 'button';
  button.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0l-1 1-1-1a5.5 5.5 0 0 0-7.8 7.8l8.8 8.8 8.8-8.8a5.5 5.5 0 0 0 0-7.8Z"/></svg>';
  const update = () => {
    const saved = favoriteIds.has(id);
    button.setAttribute('aria-pressed', String(saved));
    button.setAttribute('aria-label', (saved ? 'Quitar de favoritos: ' : 'Guardar en favoritos: ') + title.textContent);
  };
  button.addEventListener('click', async () => {
    if(button.disabled)return;
    button.disabled=true;
    const announcement=listingFavoriteId(id),user=favoriteUser;
    if(announcement&&user)await favoriteLoad;
    const saved=!favoriteIds.has(id);
    try {
      if(announcement&&user){
        if(favoriteUser!==user)return;
        const table=db.from('favoritos');
        const {error}=await (saved?table.upsert({usuario_id:user,anuncio_id:announcement},{onConflict:'usuario_id,anuncio_id',ignoreDuplicates:true}):table.delete().eq('usuario_id',user).eq('anuncio_id',announcement));
        if(error)throw error;
        if(favoriteUser!==user)return;
        if(saved)accountFavoriteIds.add(id);else accountFavoriteIds.delete(id);
        if(readHomeFavorites().has(id))writeHomeFavorite(id,false);
      }else writeHomeFavorite(id,saved);
    } catch {
      document.getElementById('resultado').textContent = 'No pudimos actualizar el favorito. Inténtalo otra vez.';
      return;
    } finally {button.disabled=false;}
    if (saved) favoriteIds.add(id);
    else favoriteIds.delete(id);
    update();
    for(const other of document.querySelectorAll('article[data-plan-id]'))if(other.dataset.planId===id){const btn=other.querySelector('.home-card-favorite');if(btn){btn.setAttribute('aria-pressed',String(favoriteIds.has(id)));btn.setAttribute('aria-label',(favoriteIds.has(id)?'Quitar de favoritos: ':'Guardar en favoritos: ')+title.textContent);}}
    if (favoriteToggle.getAttribute('aria-pressed') === 'true') buscar();
  });
  card.dataset.planId=id;
  update();
  title.after(button);
  const body = title.parentElement;
  const when = body.querySelector('.free-plan-when,.agenda-date');
  const place = body.querySelector('.free-plan-venue,.agenda-place');
  const toggle = crear('button', title.textContent, 'activity-toggle');
  toggle.type = 'button';
  toggle.setAttribute('aria-haspopup', 'dialog');
  toggle.setAttribute('aria-controls', 'activity-viewer');
  const inner = crear('div', null, 'activity-info');

  const facts = crear('div', null, 'viewer-facts');
  const price = body.querySelector('.agenda-price,small');
  const icons = {
    fecha: 'M3 6h18v15H3z M7 3v6m10-6v6M3 11h18',
    lugar: 'M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z M15 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
    precio: 'M3 4h9l9 9-9 9-9-9V4Z M8 8h.01'
  };
  for (const [key,label,item] of [['fecha','Fecha y hora',when],['lugar','Lugar',place],['precio','Entrada',price]]) {
    if (!item?.textContent.trim()) continue;
    const row = crear('div', null, 'viewer-fact');
    const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    icon.setAttribute('viewBox','0 0 24 24');
    icon.setAttribute('aria-hidden','true');
    const path = document.createElementNS(icon.namespaceURI,'path');
    path.setAttribute('d',icons[key]);
    icon.append(path);
    const value = crear('div');
    value.append(crear('strong',label),copyPrice(item,crear('span',item.textContent.trim())));
    row.append(icon,value);
    facts.append(row);
  }
  inner.append(facts);
  price?.remove();
  if (description) inner.append(crear('p', description));
  const badge = card.querySelector('.agenda-category');
  if (badge) inner.append(badge);
  for (const item of [...body.children]) {
    if ([title, button, when, place].includes(item)) continue;
    if (item.tagName === 'DETAILS') {
      item.querySelector('summary')?.remove();
      inner.append(...item.childNodes);
      item.remove();
    } else inner.append(item);
  }
  title.replaceChildren(toggle);
  const cover = card.querySelector('figure,.agenda-cover');
  if (cover) {
    cover.append(button);
    if (price?.textContent.trim()) {
      const label = price.textContent.trim();
      const tag = copyPrice(price,crear('span', label, 'home-price-tag'));
      tag.dataset.kind = price.dataset.mvPrice!=null ? 'pago' : /gratis|libre|gratuit/i.test(label) ? 'gratis' : /reserva|inscripci/i.test(label) ? 'reservar' : /pago|USD|VES|\$|\bBs\.?\s*\d/i.test(label) ? 'pago' : 'informacion';
      cover.append(tag);
    }
  }
  for (const line of [when, place]) if (line) body.insertBefore(line, title);
  const expand = () => openActivity(card, toggle, inner);
  toggle.addEventListener('click', expand);
  card.addEventListener('click', event => {
    if (event.target.closest('a,button,input,select,textarea') || window.getSelection()?.toString()) return;
    expand();
  });
  return card;
}

const categorySelect = document.getElementById('tipo');
const categoryShortcuts = document.querySelectorAll('.quick-categories button');
const freeFilter = document.getElementById('planes-gratis-filtro');
const payFilter=document.createElement('button');
payFilter.id='planes-pago-filtro';payFilter.type='button';payFilter.textContent='De pago';payFilter.setAttribute('aria-pressed','false');freeFilter.after(payFilter);
const paidLabel=text=>!esEntradaLibre(text)&&/\b(?:de pago|entrada paga|usd|ves|bol[ií]vares)\b|\$\s*\d|\bbs\.?\s*\d/i.test(text||'');
const quickPeriods = document.querySelectorAll('[data-period]');
const updateQuickFilters = () => {
  for (const button of quickPeriods) button.setAttribute('aria-pressed', String(button.dataset.period === period.value));
  const all = document.getElementById('ver-todos-eventos');
  const hasFilters = Boolean(nameSearch.value.trim() || document.getElementById('zona').value || categorySelect.value || period.value || (freeFilter.getAttribute('aria-pressed') === 'true' || payFilter.getAttribute('aria-pressed') === 'true') || favoriteToggle.getAttribute('aria-pressed') === 'true');
  all?.setAttribute('aria-pressed', String(!hasFilters));
};
const startDate=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Caracas',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const shift=(s,n)=>new Date(Date.parse(s+'T12:00:00Z')+n*86400000).toISOString().slice(0,10);
day.value=day.min=startDate;
period.onchange=()=>{document.getElementById('dia-label').hidden=period.value!=='fecha';day.required=period.value==='fecha'};
  const crear=(tag,text,clase)=>{const e=document.createElement(tag);if(text)e.textContent=text;if(clase)e.className=clase;return e;};
function ficha(a,previo){
    const card=crear('article',null,'free-plan'),figure=crear('figure'),img=crear('img',null,'free-plan-image');
    img.src=a.imagen;img.alt=previo?.querySelector('img')?.alt||('Imagen del plan: '+a.titulo);img.loading='lazy';img.width=432;img.height=288;
    figure.append(img,crear('span',a.categoria,'agenda-category'));
    const body=crear('div',null,'free-plan-body'),badge=crear('small'),detalle=crear('details'),enlaces=crear('div',null,'free-plan-links'),fuente=crear('a','Consultar la fuente del evento');
    fuente.href=a.fuente;enlaces.append(fuente);
    const organizador=previo?.querySelector('.free-plan-links a:nth-child(2)');
    if(organizador)enlaces.append(organizador.cloneNode(true));
    detalle.append(crear('summary','Más información'),crear('p',a.descripcion),enlaces);
    const credito=crear('p',a.creditoImagen || 'Imagen de referencia; puede no corresponder al evento.','image-attribution');
    if(a.creditoUrl){const fuenteFoto=crear('a',' Ver fotografía y licencia');fuenteFoto.href=a.creditoUrl;fuenteFoto.target='_blank';fuenteFoto.rel='noopener noreferrer';credito.append(fuenteFoto);}
    detalle.append(credito); badge.append(crear('span',a.etiqueta));body.append(crear('h3',a.titulo),crear('p',a.horario,'free-plan-when'),crear('p',a.municipio ? a.lugar : direccionEditorial(a.lugar,zonasActivas),'free-plan-venue'),badge,detalle);
    card.append(figure,body);return card;
}
function editorialDate(start,end){
  const format=(d,month=true)=>new Intl.DateTimeFormat('es-VE',{timeZone:'UTC',weekday:'short',day:'numeric',...(month?{month:'short'}:{})}).format(new Date(d+'T12:00:00Z'));
  if(!start)return 'Fecha por confirmar';
  if(!end||start===end)return format(start);
  return format(start,start.slice(0,7)!==end.slice(0,7))+' al '+format(end);
}
const limpio = texto => (texto||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase();

const localAgenda = cityAgendas.get(document.documentElement.dataset.mueveteCity);

function editorialLocationMatches(selected, activity, zones) {
  if (!selected) return true;
  if (activity.municipio) {
    return [activity.municipio,activity.zona,activity.municipio+' · '+activity.zona].some(zone=>limpio(zone)===selected);
  }
  const place = ubicacionEditorial(activity.lugar,zones);
  return [limpio(place.municipio),limpio(place.nombre)].includes(selected);
}
let zonasActivas=[];
let consulta=0;
const eventTrack=document.getElementById('planes-reales');
const referenceCards = new Map(
  [...document.getElementById('agenda-referencias').content.querySelectorAll('.free-plan')]
    .map(card => [card.querySelector('img')?.getAttribute('src'), card])
);
let showAllPlans=false;
const featuredSection=document.getElementById("mv-featured"), featuredTrack=document.getElementById("mv-featured-track");
function clearFeatured(){featuredSection.hidden=true;featuredTrack.replaceChildren();}
document.getElementById("mv-view-all").addEventListener("click",()=>{showAllPlans=true;document.getElementById("ver-todos-eventos").click();});
function renderResults(plans, filtrado=false) {
  clearFeatured();
  if(!filtrado&&!showAllPlans&&plans.length>=5){
    const featured=plans.slice(0,4);plans=plans.slice(4);const featuredGrid=crear("div",null,"market-shelf-track");featuredGrid.tabIndex=0;featuredGrid.setAttribute("role","region");featuredGrid.setAttribute("aria-label","Eventos destacados");featuredGrid.style.setProperty("--columns",featured.length);featuredGrid.append(...featured.map(p=>p.card));featuredTrack.append(featuredGrid);featuredSection.hidden=false;
  }
  if (!plans.length) { eventTrack.replaceChildren(); return; }
  const grid = crear('div', null, 'market-shelf-track');
  grid.tabIndex = 0;
  grid.setAttribute('role', 'region');
  grid.setAttribute('aria-label', 'Actividades');
  grid.style.setProperty('--columns', Math.min(5, plans.length));
  grid.replaceChildren(...plans.map(item => item.card));
  eventTrack.replaceChildren(grid);
  grid.scrollLeft = 0;
}
async function buscar(desplazar=false){
  if(document.documentElement.dataset.cityPending==='true'){
    const category=categorySelect.value;
    for(const button of categoryShortcuts)button.setAttribute('aria-pressed',String(button.dataset.category===category));
    updateQuickFilters();
    const name=document.querySelector('.hero-city-name').textContent;
    const favoriteOnly=favoriteToggle.getAttribute('aria-pressed')==='true';
    document.getElementById('planes-reales').replaceChildren();
    document.getElementById('resultado').textContent=favoriteOnly?'Todavía no tienes actividades favoritas en '+name+'.':category?'Todavía no hay actividades de '+category+' publicadas en '+name+'.':'Todavía no hay actividades publicadas en '+name+' para esta selección.';
    if(desplazar)document.getElementById('eventos').scrollIntoView({block:'start',behavior:'smooth'});
    return;
  }
  const version=++consulta, salida=document.getElementById('planes-reales'), estado=document.getElementById('resultado');
  clearFeatured();salida.replaceChildren();estado.textContent='Buscando planes…';
  const zona=limpio(document.getElementById('zona').value),categoria=categorySelect.value;
  for (const button of categoryShortcuts) button.setAttribute('aria-pressed', String(button.dataset.category === categoria));
  updateQuickFilters();
  const soloGratis = freeFilter.getAttribute('aria-pressed') === 'true';
  const soloPago = payFilter.getAttribute('aria-pressed') === 'true';
  if(period.value==='fecha'&&(!day.value||day.value<startDate)){estado.textContent='Escoge una fecha desde hoy para ver los planes.';return;}
  const soloFavoritos = favoriteToggle.getAttribute('aria-pressed') === 'true';
  const query=limpio(nameSearch.value);
  const matchesName=a=>!query||query.split(/\s+/).every(word=>limpio(a.titulo).includes(word));
  const filtrado=!!(query||zona||categoria||period.value||soloGratis||soloPago||soloFavoritos);

  const fechas=[];
  if(period.value==='hoy')fechas.push(startDate);
  if(period.value==='manana')fechas.push(shift(startDate,1));
  if(period.value==='fecha')fechas.push(day.value);
  if(period.value==='fin'){
    const hoy=new Date(startDate+'T12:00:00Z').getUTCDay();
    for(let i=0;i<=(7-hoy)%7;i++)if([0,5,6].includes((hoy+i)%7))fechas.push(shift(startDate,i));
  }
  try{
    const noEvents = {data:[],error:null};
    const [editoriales,anuncios,externas]=localAgenda
      ? [{data:localAgenda,error:null},noEvents,noEvents]
      : await Promise.all([
      db.from('agenda_editorial').select('*').eq('publicada',true).gte('hasta',startDate),
      db.from('anuncios').select('id,titulo,descripcion,categoria,organizador,zona,municipio,direccion,moneda,precio,fecha_inicio,imagenes').eq('estado','publicado').gt('fecha_inicio',new Date().toISOString()),
      db.from('actividades_externas').select('id,titulo,descripcion,categoria,lugar,horario,fuente,organizador,imagen,modalidad,etiqueta,desde,hasta').eq('activa',true).gte('hasta',startDate).order('desde')
    ]);
    if(version!==consulta)return;
    const planes=[];
    for(const a of value(editoriales)){
      const id = 'editorial:' + (a.id ?? a.imagen);
      if(!matchesName(a))continue;
      if (soloFavoritos && !favoriteIds.has(id)) continue;
      if (soloGratis && !esEntradaLibre(a.etiqueta)) continue;
      if (soloPago && !paidLabel(a.etiqueta)) continue;
      if (!matchesCategory(categoria, a.categoria)) continue;
      if (!editorialLocationMatches(zona,a,zonasActivas)) continue;
      const dias=a.dias.filter(d=>d>=startDate && (!fechas.length||fechas.includes(d))).sort();
      if((localAgenda||fechas.length)&&!dias.length)continue;
      planes.push({id,category:a.categoria,free:esEntradaLibre(a.etiqueta),dates:dias,fecha:dias[0]||a.desde,permanent:!!a.permanente,card:homeCard(ficha({...a, horario: /\b(?:ene|feb|marz?|abr|may|jun|jul|ago|sep|oct|nov|dic)\w*\b/i.test(a.horario || "") ? a.horario : [editorialDate(dias[0] || a.desde), a.horario].filter(Boolean).join(" · ")},referenceCards.get(a.imagen)), id)});
    }
    for(const a of value(anuncios)){
      const id = 'anuncio:' + a.id;
      if(!matchesName(a))continue;
      if (soloFavoritos && !favoriteIds.has(id)) continue;
      const amount=a.precio==null||a.precio===''?null:Number(a.precio);
      if (soloGratis&&amount!==0 || soloPago&&(!Number.isFinite(amount)||amount<=0)) continue;
      const fecha=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Caracas'}).format(new Date(a.fecha_inicio));
      if(!matchesCategory(categoria, a.categoria) || (zona && ![limpio(a.municipio),limpio(a.zona)].includes(zona)) || fechas.length&&!fechas.includes(fecha))continue;
      planes.push({id,category:a.categoria,free:a.precio!=null&&Number(a.precio)===0,fecha,card:homeCard(eventCard(a,'market/#actividad/'+a.id), id, a.descripcion)});
    }
    for(const a of (externas.error ? [] : externas.data || [])){
      const id='externa:'+a.id;
      if(!matchesName(a))continue;
      if(soloFavoritos&&!favoriteIds.has(id))continue;
      if((soloGratis&&a.modalidad!=='gratis')||(soloPago&&!paidLabel(a.etiqueta)))continue;
      if(!matchesCategory(categoria,a.categoria))continue;
      const lugar=ubicacionEditorial(a.lugar,zonasActivas);
      if(zona&&![limpio(lugar.municipio),limpio(lugar.nombre)].includes(zona))continue;
      if(fechas.length&&!fechas.some(d=>d>=a.desde&&d<=a.hasta))continue;
      try{
        if(new URL(a.fuente).protocol!=='https:'||new URL(a.imagen).protocol!=='https:')continue;
        const fecha=editorialDate(a.desde,a.hasta);
        const cusica=/c[úu]sica fest/i.test(a.titulo);
        const card=ficha({...a,titulo:cusica?'Cúsica Fest 2026':a.titulo,horario:fecha+(a.horario?' · '+a.horario:''),etiqueta:a.etiqueta||'Condiciones por confirmar'});
        const link=card.querySelector('.free-plan-links a');
        if(link){link.textContent=a.modalidad==='externa'?'Consultar en sitio oficial':'Consultar al organizador';link.target='_blank';link.rel='noopener noreferrer';}
        const caption=card.querySelector('.image-attribution');if(caption)caption.textContent='Imagen autorizada';
        if(caption&&a.descripcion.includes('\n\nIlustración editorial original (no fotografía del evento).')){
          caption.textContent='Ilustración editorial original · No es una fotografía del evento';
        }else if(caption&&a.descripcion.includes('\n\nImagen ilustrativa generada con IA (no fotografía del evento).')){
          caption.textContent='Imagen ilustrativa generada con IA · No es una fotografía del evento';
        }
        const marker='\n\nFoto ilustrativa del lugar (no del evento): ';
        if(a.descripcion.includes(marker)){
          const [description,credit]=a.descripcion.split(marker,2);
          const parts=credit.split(' · ');
          const summary=card.querySelector('details p');if(summary)summary.textContent=description;
          if(caption){
            caption.textContent='Foto ilustrativa del lugar';
            const attribution=crear('p','Créditos de la foto (no es del evento): '+(parts[0]||'')+' · '+(parts[1]||''),'image-attribution');
            card.querySelector('details').append(attribution);
            for(const [label,raw] of [['Fuente de la imagen',parts[2]],['Licencia',parts[3]?.split('. Imagen mostrada')[0]]]){
              try{const u=new URL(raw);if(u.protocol!=='https:'||!['commons.wikimedia.org','creativecommons.org'].includes(u.hostname))continue;
                const anchor=crear('a',label);anchor.href=u.href;anchor.target='_blank';anchor.rel='noopener noreferrer';attribution.append(document.createTextNode(' · '),anchor);
              }catch{}
            }
          }
        }
        const details=card.querySelector('details');if(details)details.append(crear('p',a.modalidad==='externa'?'Reserva o compra externa, según el organizador. Muévete.hoy no gestiona esta actividad.':'Actividad informativa. Consulta las condiciones con el organizador.'));
        planes.push({id,category:a.categoria,free:a.modalidad==='gratis',fecha:a.desde,end:a.hasta,card:homeCard(card,id)});
      }catch{}
    }
    planes.sort((a,b)=>Number(Boolean(a.permanent))-Number(Boolean(b.permanent))||String(a.fecha||'').localeCompare(String(b.fecha||'')));
    renderResults(planes,filtrado||!!requestedPlan);
    if(requestedPlan){
      const chosen=planes.find(item=>item.id===requestedPlan);requestedPlan=null;
      if(chosen){chosen.card.querySelector('.activity-toggle')?.click();}
      else{estado.textContent='Este evento ya no está disponible en la agenda. Explora otros planes.';return;}
    }
    estado.textContent = planes.length ? (filtrado ? planes.length + (planes.length === 1 ? ' plan encontrado.' : ' planes encontrados.') : '') : soloFavoritos ? 'No hay favoritos que coincidan con estos filtros.' : 'No encontramos planes. Prueba con otro nombre, zona, fecha o categoría.';

    if(desplazar)(planes.length ? salida : estado).scrollIntoView({block:'start'});
  }catch{if(version===consulta)estado.textContent='No pudimos cargar los planes. Vuelve a intentarlo.';}
};
favoriteToggle.addEventListener('click', () => {
  favoriteToggle.setAttribute('aria-pressed', String(favoriteToggle.getAttribute('aria-pressed') !== 'true'));
  buscar(true);
});
form.onsubmit=e=>{e.preventDefault();clearTimeout(searchDelay);buscar(true)};
document.getElementById('ver-todos-eventos')?.addEventListener('click',()=>{
  form.reset(); document.getElementById('dia-label').hidden=true; day.required=false; day.value=startDate;
  favoriteToggle.setAttribute('aria-pressed','false'); freeFilter.setAttribute('aria-pressed','false'); payFilter.setAttribute('aria-pressed','false'); buscar(true);
});
form.addEventListener('change',e=>{if(e.target!==nameSearch){clearTimeout(searchDelay);buscar();}});
let searchDelay;
nameSearch.addEventListener('input',()=>{updateQuickFilters();clearTimeout(searchDelay);searchDelay=setTimeout(()=>buscar(),220);});
for (const button of quickPeriods) {
  button.addEventListener('click', () => {
    period.value = period.value === button.dataset.period ? '' : button.dataset.period;
    period.dispatchEvent(new Event('change', {bubbles:true}));
  });
}
for(const [button,other] of [[freeFilter,payFilter],[payFilter,freeFilter]])button.addEventListener('click',()=>{
  const checked=button.getAttribute('aria-pressed')!=='true';
  button.setAttribute('aria-pressed',String(checked));other.setAttribute('aria-pressed','false');
  buscar();
});
for (const button of categoryShortcuts) {
  button.addEventListener('click', () => {
    const category = categorySelect.value === button.dataset.category ? '' : button.dataset.category;
    categorySelect.value = category;
    buscar(true);
  });
}
async function show(){
  if(document.documentElement.dataset.cityPending==='true')return;
  if(localAgenda) return buscar();
  const zones=await db.from('zonas').select('nombre,municipio').eq('activa',true).order('nombre');
  zonasActivas=value(zones);
  const selector=document.getElementById('zona');
  for(const municipio of [...new Set(zonasActivas.map(z=>z.municipio))]){
    const grupo=document.createElement('optgroup');grupo.label='Zonas de '+municipio;
    for(const z of zonasActivas.filter(z=>z.municipio===municipio && z.nombre!==municipio))grupo.append(new Option(z.nombre,z.nombre));
    if(grupo.children.length)selector.append(grupo);
  }
  await buscar();
}
show().catch(()=>{document.getElementById('resultado').textContent='No se pudo cargar la agenda. Intenta recargar la página.'});

// The arrows are outside the filter track and do not trigger category selection.
const categoryTrack=document.getElementById('mv-category-track');
if(categoryTrack){
 const previous=document.querySelector('[data-category-scroll="prev"]'), nextArrow=document.querySelector('[data-category-scroll="next"]');
 function updateCategoryArrows(){
  const max=categoryTrack.scrollWidth-categoryTrack.clientWidth, overflow=max>2;
  for(const arrow of [previous,nextArrow])arrow.hidden=!overflow;
  previous.disabled=categoryTrack.scrollLeft<=2;nextArrow.disabled=categoryTrack.scrollLeft>=max-2;
 }
 for(const [arrow,sign] of [[previous,-1],[nextArrow,1]])arrow.addEventListener('click',()=>categoryTrack.scrollBy({left:sign*Math.max(160,categoryTrack.clientWidth*.8),behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'}));
 categoryTrack.addEventListener('scroll',updateCategoryArrows,{passive:true});
 window.addEventListener('resize',updateCategoryArrows);if(typeof ResizeObserver==='function')new ResizeObserver(updateCategoryArrows).observe(categoryTrack);
 requestAnimationFrame(updateCategoryArrows);
}

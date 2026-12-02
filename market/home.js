import {ubicacionEditorial,direccionEditorial} from './ubicacion.js';
import {eventCard} from './event-card.js';
import {db,value,money,date} from './client.js';
const form=document.getElementById('buscar-planes'),period=document.getElementById('periodo'),day=document.getElementById('dia');
const favoriteToggle = document.getElementById('home-favorites');
const favoriteStorageKey = 'caracas-hoy-home-favorites';
let favoriteIds = new Set();
try {
  const saved = JSON.parse(localStorage.getItem(favoriteStorageKey) || '[]');
  if (Array.isArray(saved)) favoriteIds = new Set(saved);
} catch {}

function homeCard(card, id) {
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
  button.addEventListener('click', () => {
    if (favoriteIds.has(id)) favoriteIds.delete(id);
    else favoriteIds.add(id);
    try {
      localStorage.setItem(favoriteStorageKey, JSON.stringify([...favoriteIds]));
    } catch {}
    update();
    for(const other of document.querySelectorAll('article[data-plan-id]'))if(other.dataset.planId===id){const btn=other.querySelector('.home-card-favorite');if(btn){btn.setAttribute('aria-pressed',String(favoriteIds.has(id)));btn.setAttribute('aria-label',(favoriteIds.has(id)?'Quitar de favoritos: ':'Guardar en favoritos: ')+title.textContent);}}
    if (favoriteToggle.getAttribute('aria-pressed') === 'true') buscar();
  });
  card.dataset.planId=id;
  update();
  title.after(button);
  return card;
}

const categorySelect = document.getElementById('tipo');
const categoryShortcuts = document.querySelectorAll('.quick-categories button');
const freeFilter = document.getElementById('planes-gratis-filtro');
const quickPeriods = document.querySelectorAll('[data-period]');
const updateQuickFilters = () => {
  for (const button of quickPeriods) button.setAttribute('aria-pressed', String(button.dataset.period === period.value));
};
const startDate=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Caracas',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const shift=(s,n)=>new Date(Date.parse(s+'T12:00:00Z')+n*86400000).toISOString().slice(0,10);
day.value=day.min=startDate;
period.onchange=()=>{document.getElementById('dia-label').hidden=period.value!=='fecha';day.required=period.value==='fecha'};
  const crear=(tag,text,clase)=>{const e=document.createElement(tag);if(text)e.textContent=text;if(clase)e.className=clase;return e;};
function ficha(a,previo){
    const card=crear('article',null,'free-plan'),figure=crear('figure'),img=crear('img',null,'free-plan-image');
    img.src=a.imagen;img.alt=previo?.querySelector('img')?.alt||'';img.loading='lazy';img.width=432;img.height=288;
    figure.append(img,crear('span',a.categoria,'agenda-category'));
    const body=crear('div',null,'free-plan-body'),badge=crear('small'),detalle=crear('details'),enlaces=crear('div',null,'free-plan-links'),fuente=crear('a','Consultar la fuente del evento');
    fuente.href=a.fuente;enlaces.append(fuente);
    const organizador=previo?.querySelector('.free-plan-links a:nth-child(2)');
    if(organizador)enlaces.append(organizador.cloneNode(true));
    detalle.append(crear('summary','Más información'),crear('p',a.descripcion),enlaces);
    detalle.append(crear('p','Imagen de referencia; puede no corresponder al evento.','image-attribution')); badge.append(crear('span',a.etiqueta));body.append(crear('h3',a.titulo),crear('p',a.horario,'free-plan-when'),crear('p',direccionEditorial(a.lugar,zonasActivas),'free-plan-venue'),badge,detalle);
    card.append(figure,body);return card;
}
function editorialDate(start,end){
  const format=(d,month=true)=>new Intl.DateTimeFormat('es-VE',{timeZone:'UTC',weekday:'short',day:'numeric',...(month?{month:'short'}:{})}).format(new Date(d+'T12:00:00Z'));
  if(!start)return 'Fecha por confirmar';
  if(!end||start===end)return format(start);
  return format(start,start.slice(0,7)!==end.slice(0,7))+' al '+format(end);
}
const isFitven=a=>/\bfitven\s*2026\b/i.test(a.titulo||'');
const limpio = texto => (texto||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase();
const categoryGroups = {
  teatro: ['artes escenicas', 'danza', 'musical', 'comedia'],
  talleres: ['taller', 'cursos', 'formacion', 'tecnologia'],
  deporte: ['deportes', 'fitness', 'bienestar', 'yoga'],
  familia: ['familiar', 'infantil', 'juegos'],
  cultura: ['artes y cultura', 'arte', 'exposicion', 'teatro', 'literatura', 'lectura', 'feria', 'cine', 'museos', 'exposiciones', 'mercados'],
  'artes y cultura': ['cultura', 'arte', 'exposicion', 'teatro'],
  gastronomia: ['cafe', 'restaurantes', 'comida', 'degustacion'],
  musica: ['concierto', 'conciertos', 'festival musical'],
  lectura: ['literatura'],
  'aire libre': ['naturaleza', 'senderismo']
};
function matchesCategory(selected, activity) {
  const group = limpio(selected);
  const category = limpio(activity);
  return !group || category === group || categoryGroups[group]?.includes(category);
}
let zonasActivas=[];
let consulta=0;
const eventTrack=document.getElementById('planes-reales');
const pageControls=document.getElementById('home-event-pages');
let visiblePlans=[];
function simplifyPreview(plan){
  const card=plan.card;
  const body=card.querySelector('.free-plan-body,.agenda-body');
  if(!body)return card;
  const when=body.querySelector('.free-plan-when,.agenda-date');
  const venue=body.querySelector('.free-plan-venue,.agenda-place');
  const details=body.querySelector('details');
  if(details){
    const summary=details.querySelector('summary');
    const info=crear('div',null,'home-full-event-info');
    const title=body.querySelector('h3')?.textContent;
    if(title)info.append(crear('p',title,'home-full-event-title'));
    if(when)info.append(crear('p',when.textContent));
    if(venue)info.append(crear('p',venue.textContent));
    if(summary)summary.after(info);
  }
  if(venue)venue.hidden=true;
  if(when&&/^\d{4}-\d{2}-\d{2}$/.test(plan.fecha||'')){
    const short=editorialDate(plan.fecha,plan.end);
    when.textContent=short;
  }
  return card;
}
function renderShelf(title,items){
  if(!items.length)return null;
  const section=crear('section',null,'market-shelf'),head=crear('div',null,'market-shelf-head');
  head.append(crear('h2',title));
  section.append(head);
  for(let offset=0;offset<items.length;offset+=5){
    const track=crear('div',null,'market-shelf-track');
    track.tabIndex=0;
    track.setAttribute('aria-label',title+' · '+(Math.floor(offset/5)+1));
    track.append(...items.slice(offset,offset+5).map(simplifyPreview));
    section.append(track);
  }
  return section;
}
function duplicatePlan(p){
  const card=p.card.cloneNode(true);
  const old=card.querySelector('.home-card-favorite');if(old)old.remove();
  // Reattach the original favorite behavior using the same stable ID.
  return {...p,card:homeCard(card,p.id)};
}
function renderMarketShelves(plans,filtered){
  eventTrack.replaceChildren();pageControls.hidden=true;
  const heading=document.querySelector('.home-discover-heading');if(heading)heading.hidden=true;
  const weekday=new Date(startDate+'T12:00:00Z').getUTCDay();
  const weekendStart=weekday===0?startDate:shift(startDate,Math.max(0,5-weekday));
  const weekendEnd=weekday===0?startDate:shift(startDate,7-weekday);
  const shelf=renderShelf(filtered?'Resultados de búsqueda':'Descubre Caracas',plans);
  if(shelf)eventTrack.append(shelf);
  // Signed storage images may arrive after cloning; propagate their URL.
  for(const p of plans){
    const cover=p.card.querySelector('.agenda-cover');if(!cover)continue;
    const sync=()=>{const img=cover.querySelector('img');if(!img)return;for(const c of eventTrack.querySelectorAll('article[data-plan-id]'))if(c.dataset.planId===p.id&&!c.querySelector('.agenda-cover img'))c.querySelector('.agenda-cover')?.prepend(img.cloneNode(true));};
    sync();const observer=new MutationObserver(()=>{sync();observer.disconnect()});if(!cover.querySelector('img')){observer.observe(cover,{childList:true});setTimeout(()=>observer.disconnect(),10000);}
  }
}
async function buscar(desplazar=false){
  const version=++consulta, salida=document.getElementById('planes-reales'), estado=document.getElementById('resultado');
  salida.replaceChildren();pageControls.hidden=true;estado.textContent='Buscando planes…';
  const zona=limpio(document.getElementById('zona').value),categoria=categorySelect.value;
  for (const button of categoryShortcuts) button.setAttribute('aria-pressed', String(button.dataset.category === categoria));
  updateQuickFilters();
  const soloGratis = freeFilter.getAttribute('aria-pressed') === 'true';
  const soloFavoritos = favoriteToggle.getAttribute('aria-pressed') === 'true';
  const filtrado=!!(zona||categoria||period.value||soloGratis||soloFavoritos);
  for(const id of ['planes-gratis','destacados'])document.getElementById(id).hidden=filtrado;
  const fechas=[];
  if(period.value==='hoy')fechas.push(startDate);
  if(period.value==='manana')fechas.push(shift(startDate,1));
  if(period.value==='fecha')fechas.push(day.value);
  if(period.value==='fin'){
    const hoy=new Date(startDate+'T12:00:00Z').getUTCDay();
    for(let i=0;i<=(7-hoy)%7;i++)if([0,5,6].includes((hoy+i)%7))fechas.push(shift(startDate,i));
  }
  try{
    const [editoriales,anuncios,externas]=await Promise.all([
      db.from('agenda_editorial').select('*').eq('publicada',true).gte('hasta',startDate),
      db.from('anuncios').select('id,titulo,categoria,organizador,zona,municipio,direccion,moneda,precio,fecha_inicio,imagenes').eq('estado','publicado').gt('fecha_inicio',new Date().toISOString()),
      db.from('actividades_externas').select('id,titulo,descripcion,categoria,lugar,horario,fuente,organizador,imagen,modalidad,etiqueta,desde,hasta').eq('activa',true).gte('hasta',startDate).order('desde')
    ]);
    if(version!==consulta)return;
    const planes=[];
    for(const a of value(editoriales)){
      const id = 'editorial:' + (a.id ?? a.imagen);
      if (soloFavoritos && !favoriteIds.has(id)) continue;
      if (soloGratis && isFitven(a)) continue;
      if (!matchesCategory(categoria, a.categoria)) continue;
      const lugar=ubicacionEditorial(a.lugar,zonasActivas);
      if(zona && ![limpio(lugar.municipio),limpio(lugar.nombre)].includes(zona))continue;
      const dias=a.dias.filter(d=>d>=startDate && (!fechas.length||fechas.includes(d))).sort();
      if(fechas.length&&!dias.length)continue;
      planes.push({id,category:a.categoria,free:!isFitven(a)&&/gratis|libre/i.test(a.etiqueta||''),dates:dias,fecha:dias[0]||a.desde,card:homeCard(ficha(isFitven(a)?{...a,etiqueta:'Entrada por confirmar',fuente:'https://portal.mintur.gob.ve/participa'}:a), id)});
    }
    for(const a of value(anuncios)){
      const id = 'anuncio:' + a.id;
      if (soloFavoritos && !favoriteIds.has(id)) continue;
      if (soloGratis && Number(a.precio) !== 0) continue;
      const fecha=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Caracas'}).format(new Date(a.fecha_inicio));
      if(!matchesCategory(categoria, a.categoria) || (zona && ![limpio(a.municipio),limpio(a.zona)].includes(zona)) || fechas.length&&!fechas.includes(fecha))continue;
      planes.push({id,category:a.categoria,free:a.precio!=null&&Number(a.precio)===0,fecha,card:homeCard(eventCard(a,'market/#actividad/'+a.id), id)});
    }
    for(const a of (externas.error ? [] : externas.data || [])){
      const id='externa:'+a.id;
      if(soloFavoritos&&!favoriteIds.has(id))continue;
      if(soloGratis&&a.modalidad!=='gratis')continue;
      if(!matchesCategory(categoria,a.categoria))continue;
      const lugar=ubicacionEditorial(a.lugar,zonasActivas);
      if(zona&&![limpio(lugar.municipio),limpio(lugar.nombre)].includes(zona))continue;
      if(fechas.length&&!fechas.some(d=>d>=a.desde&&d<=a.hasta))continue;
      try{
        if(new URL(a.fuente).protocol!=='https:'||new URL(a.imagen).protocol!=='https:')continue;
        const fecha=editorialDate(a.desde,a.hasta);
        const cusica=/c[úu]sica fest/i.test(a.titulo);
        const card=ficha({...a,titulo:cusica?'Cúsica Fest 2026':a.titulo,horario:fecha+(a.horario?' · '+a.horario:''),etiqueta:a.modalidad==='externa'?'De pago':a.etiqueta});
        const link=card.querySelector('.free-plan-links a');
        if(link){link.textContent=a.modalidad==='externa'?'Comprar en sitio oficial':'Consultar al organizador';link.target='_blank';link.rel='noopener noreferrer';}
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
        const details=card.querySelector('details');if(details)details.append(crear('p',a.modalidad==='externa'?'Venta externa. Caracas.hoy no gestiona esta compra.':'Actividad informativa. Consulta las condiciones con el organizador.'));
        planes.push({id,category:a.categoria,free:a.modalidad==='gratis',fecha:a.desde,end:a.hasta,card:homeCard(card,id)});
      }catch{}
    }
    planes.sort((a,b)=>a.fecha.localeCompare(b.fecha));
    renderMarketShelves(planes,filtrado);
    estado.textContent = planes.length ? '' : soloFavoritos ? 'No hay favoritos que coincidan con estos filtros.' : 'No encontramos planes. Prueba con otra zona, fecha o categoría.';
    for (const id of ['planes-gratis','destacados']) document.getElementById(id).hidden = true;
    if(desplazar)(salida.firstElementChild || estado).scrollIntoView({block:'center'});
  }catch{if(version===consulta)estado.textContent='No pudimos cargar los planes. Vuelve a intentarlo.';}
};
favoriteToggle.addEventListener('click', () => {
  favoriteToggle.setAttribute('aria-pressed', String(favoriteToggle.getAttribute('aria-pressed') !== 'true'));
  buscar(true);
});
form.onsubmit=e=>{e.preventDefault();buscar(true)};
form.addEventListener('change',()=>buscar());
for (const button of quickPeriods) {
  button.addEventListener('click', () => {
    period.value = period.value === button.dataset.period ? '' : button.dataset.period;
    period.dispatchEvent(new Event('change', {bubbles:true}));
  });
}
freeFilter.addEventListener('click', () => {
  freeFilter.setAttribute('aria-pressed', String(freeFilter.getAttribute('aria-pressed') !== 'true'));
  buscar();
});
function resetSearch() {
  document.getElementById('zona').value='';
  document.getElementById('tipo').value='';
  freeFilter.setAttribute('aria-pressed', 'false');
  favoriteToggle.setAttribute('aria-pressed', 'false');
  period.value='';day.value=startDate;day.required=false;
  document.getElementById('dia-label').hidden=true;
}
for (const button of categoryShortcuts) {
  button.addEventListener('click', () => {
    const category = categorySelect.value === button.dataset.category ? '' : button.dataset.category;
    resetSearch();
    categorySelect.value = category;
    buscar(true);
  });
}
async function show(){
  const [cats,zones,rows]=await Promise.all([
    db.from('categorias').select('nombre').eq('activa',true).order('nombre'),
    db.from('zonas').select('nombre,municipio').eq('activa',true).order('nombre'),
    db.from('anuncios').select('id,titulo,categoria,organizador,zona,municipio,direccion,moneda,precio,fecha_inicio,imagenes').eq('estado','publicado').gt('fecha_inicio',new Date().toISOString()).order('fecha_inicio').limit(6)
  ]);
  const selectedCategory = categorySelect.value;
  const categories = Array.from(categoryShortcuts, button => button.dataset.category);
  categorySelect.replaceChildren(new Option('Categorías',''), ...categories.map(name => new Option(name,name)));
  categorySelect.value = categories.includes(selectedCategory) ? selectedCategory : '';
  zonasActivas=value(zones);
  const selector=document.getElementById('zona');
  for(const municipio of [...new Set(zonasActivas.map(z=>z.municipio))]){
    const grupo=document.createElement('optgroup');grupo.label='Zonas de '+municipio;
    for(const z of zonasActivas.filter(z=>z.municipio===municipio && z.nombre!==municipio))grupo.append(new Option(z.nombre,z.nombre));
    if(grupo.children.length)selector.append(grupo);
  }
  cargarAgendaEditorial().catch(()=>{});
  buscar();
  const grid=document.getElementById('featured-track'),items=value(rows);
  if(!items.length){grid.textContent='Las próximas actividades aparecerán aquí cuando el equipo apruebe los anuncios.';return}
  for (const a of items) grid.append(eventCard(a,'market/#actividad/'+a.id));
}
show().catch(()=>document.getElementById('featured-track').textContent='No se pudo cargar la agenda. Intenta recargar la página.');

async function cargarAgendaEditorial() {
  const datos=value(await db.from('agenda_editorial').select('*').eq('publicada',true).gte('hasta',startDate).order('desde').order('titulo'));
  const seccion=document.getElementById('planes-gratis');
  const anteriores=new Map([...seccion.querySelectorAll('.free-plan')].map(card=>[card.querySelector('img')?.getAttribute('src'),card]));
  const titulo=document.getElementById('planes-gratis-title');
  const nav=document.createElement('nav');nav.className='free-plan-months';nav.setAttribute('aria-label','Mes de la agenda');
  const meses=new Map();

  for(const a of datos){
    const mes=a.desde.slice(0,7);
    if(!meses.has(mes)){
      const grupo=crear('section',null,'free-plan-month'), grid=crear('div',null,'free-plan-grid');
      const nombre=new Intl.DateTimeFormat('es-VE',{month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(a.desde+'T12:00:00Z'));
      grupo.id='agenda-'+mes;grupo.append(crear('h3',nombre,'free-plan-month-title'),grid);
      const salto=crear('a',nombre);salto.href='#'+grupo.id;nav.append(salto);meses.set(mes,{grupo,grid});
    }
    meses.get(mes).grid.append(ficha(a,anteriores.get(a.imagen)));
  }
  seccion.replaceChildren(titulo,nav,...Array.from(meses.values(),m=>m.grupo));
  if(!datos.length)seccion.append(crear('p','Pronto publicaremos más planes gratuitos.'));
}

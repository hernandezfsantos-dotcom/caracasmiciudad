import {ubicacionEditorial,direccionEditorial} from './ubicacion.js';
import {eventCard} from './event-card.js';
import {esEntradaLibre} from './entrada.js';
import {db,value,money,date} from './client.js';
const form=document.getElementById('buscar-planes'),period=document.getElementById('periodo'),day=document.getElementById('dia');
const favoriteToggle = document.getElementById('home-favorites');
const favoriteStorageKey = 'caracas-hoy-home-favorites';
let favoriteIds = new Set();
try {
  const saved = JSON.parse(localStorage.getItem(favoriteStorageKey) || '[]');
  if (Array.isArray(saved)) favoriteIds = new Set(saved);
} catch {}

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
    value.append(crear('strong',label),crear('span',item.textContent.trim()));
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
      const tag = crear('span', label, 'home-price-tag');
      tag.dataset.kind = /gratis|libre|gratuit/i.test(label) ? 'gratis' : /reserva|inscripci/i.test(label) ? 'reservar' : /pago|USD|VES|\$|\bBs\.?\s*\d/i.test(label) ? 'pago' : 'informacion';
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
const quickPeriods = document.querySelectorAll('[data-period]');
const updateQuickFilters = () => {
  for (const button of quickPeriods) button.setAttribute('aria-pressed', String(button.dataset.period === period.value));
  const all = document.getElementById('ver-todos-eventos');
  const hasFilters = Boolean(document.getElementById('zona').value || categorySelect.value || period.value || freeFilter.getAttribute('aria-pressed') === 'true' || favoriteToggle.getAttribute('aria-pressed') === 'true');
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
    detalle.append(crear('p',a.creditoImagen || 'Imagen de referencia; puede no corresponder al evento.','image-attribution')); badge.append(crear('span',a.etiqueta));body.append(crear('h3',a.titulo),crear('p',a.horario,'free-plan-when'),crear('p',a.municipio ? a.lugar : direccionEditorial(a.lugar,zonasActivas),'free-plan-venue'),badge,detalle);
    card.append(figure,body);return card;
}
function editorialDate(start,end){
  const format=(d,month=true)=>new Intl.DateTimeFormat('es-VE',{timeZone:'UTC',weekday:'short',day:'numeric',...(month?{month:'short'}:{})}).format(new Date(d+'T12:00:00Z'));
  if(!start)return 'Fecha por confirmar';
  if(!end||start===end)return format(start);
  return format(start,start.slice(0,7)!==end.slice(0,7))+' al '+format(end);
}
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
  'aire libre': ['naturaleza', 'senderismo'],
  'ferias y mercados': ['feria', 'ferias', 'mercado', 'mercados', 'bazar', 'bazares', 'artesania', 'feria artesanal', 'feria del libro'],
  turismo: ['tour', 'tours', 'visita guiada', 'visitas guiadas', 'excursion', 'excursiones', 'paseo', 'paseos', 'turismo cultural']
};
function matchesCategory(selected, activity) {
  const group = limpio(selected);
  const category = limpio(activity);
  return !group || category === group || categoryGroups[group]?.includes(category);
}
const valenciaEvents = [
  {
    "id": "valencia-regalo-navideno-2026",
    "titulo": "Regalo Navideño 2026",
    "categoria": "Música",
    "lugar": "Club Italo de Valencia, El Trigal",
    "municipio": "Valencia",
    "zona": "El Trigal",
    "horario": "Sáb. 12 dic. · 5:00 p. m.",
    "dias": [
      "2026-12-12"
    ],
    "etiqueta": "Gratis · Reserva requerida",
    "descripcion": "Concierto navideño del Conservatorio de Música de Carabobo. Consulta con el Conservatorio cómo reservar tu pase gratuito.",
    "fuente": "https://www.consermuca.edu.ve/conservatorio-de-musica-de-carabobo/",
    "imagen": "assets/agenda-2026/anacri.webp?v=valencia-navidad"
  },
  {
    "id": "valencia-musica-camara-2026",
    "titulo": "3.er Recital de Música de Cámara",
    "categoria": "Música",
    "lugar": "Cristal Park Hotel, Valencia",
    "municipio": "Valencia",
    "horario": "Dom. 13 dic. · 11:00 a. m.",
    "dias": [
      "2026-12-13"
    ],
    "etiqueta": "Gratis",
    "descripcion": "Recital de entrada libre con estudiantes del Conservatorio de Música de Carabobo.",
    "fuente": "https://www.consermuca.edu.ve/conservatorio-de-musica-de-carabobo/",
    "imagen": "assets/agenda-2026/anacri.webp?v=valencia-recital"
  },
  {
    "id": "valencia-akiba-fest-2026",
    "titulo": "Akiba Fest Valencia · Edición Navideña",
    "categoria": "Cultura",
    "lugar": "CC Metrópolis, salón de eventos, nivel Agua, San Diego",
    "municipio": "San Diego",
    "horario": "Sáb. 19 y dom. 20 dic. · El sábado inicia a las 10:00 a. m.",
    "dias": [
      "2026-12-19",
      "2026-12-20"
    ],
    "etiqueta": "Gratis",
    "descripcion": "Encuentro navideño de anime y K-pop con entrada libre. Consulta la ficha del evento para novedades y horarios.",
    "fuente": "https://clubnparty.com/events/valencia/akiba-fest-valencia-edicion-navidena/9185",
    "imagen": "assets/agenda-2026/caribe-atomico-cine.svg?v=valencia-akiba"
  }
];
const maracaiboEvents = [
  {
    "id": "maracaibo-santa-lucia-2026",
    "titulo": "Fiestas patronales de Santa Lucía",
    "categoria": "Cultura",
    "lugar": "Iglesia Santa Lucía y calles de El Empedrao, Maracaibo",
    "municipio": "Maracaibo",
    "zona": "Santa Lucía",
    "horario": "Dom. 13 dic. · Misas a las 9:00 a. m., 11:00 a. m. y 6:00 p. m.",
    "dias": [
      "2026-12-13"
    ],
    "etiqueta": "Gratis",
    "descripcion": "La procesión pública por El Empedrao comienza después de la misa de las 6:00 p. m.",
    "fuente": "https://www.noticiascol.com/2026/12/08/fiestas-patronales-de-santa-lucia-en-maracaibo-culminan-su-programacion-liturgica-este-13-de-diciembre/",
    "imagen": "assets/agenda-2026/maracaibo-santa-lucia.webp",
    "creditoImagen": "Ilustración editorial generada con IA."
  },
  {
    "id": "maracaibo-luces-bella-vista-2026",
    "titulo": "Luces navideñas de Bella Vista",
    "categoria": "Aire libre",
    "lugar": "Avenida Bella Vista, Maracaibo",
    "municipio": "Maracaibo",
    "horario": "Jue. a dom. de dic. · 8:00 p. m.–1:00 a. m.",
    "dias": [
      "2026-12-10",
      "2026-12-11",
      "2026-12-12",
      "2026-12-13",
      "2026-12-17",
      "2026-12-18",
      "2026-12-19",
      "2026-12-20"
    ],
    "etiqueta": "Gratis",
    "descripcion": "Paseo por la avenida iluminada. Consulta la fuente antes de salir para conocer cambios de horario.",
    "fuente": "https://panorama.onl/ciudad/bella-vista-recibe-recorridos-nocturnos-por-su-encendido-20261115-1204.html",
    "imagen": "assets/agenda-2026/maracaibo-bella-vista.webp",
    "creditoImagen": "Ilustración editorial generada con IA."
  },
  {
    "id": "maracaibo-luces-plaza-bolivar-2026",
    "titulo": "Luces navideñas de la Plaza Bolívar",
    "categoria": "Aire libre",
    "lugar": "Plaza Bolívar, junto al Palacio de los Cóndores, Maracaibo",
    "municipio": "Maracaibo",
    "horario": "Jue. a sáb. de dic. · 5:00–8:00 p. m.",
    "dias": [
      "2026-12-10",
      "2026-12-11",
      "2026-12-12",
      "2026-12-17",
      "2026-12-18",
      "2026-12-19"
    ],
    "etiqueta": "Gratis",
    "descripcion": "Paseo al aire libre para ver la iluminación del casco central desde la plaza.",
    "fuente": "https://laverdad.com/inauguran-encendido-navideno-en-la-plaza-bolivar-y-el-palacio-de-los-condores/",
    "imagen": "assets/agenda-2026/maracaibo-plaza-bolivar.webp",
    "creditoImagen": "Ilustración editorial generada con IA."
  },
  {
    "id": "maracaibo-vereda-del-lago",
    "titulo": "Paseo por la Vereda del Lago",
    "categoria": "Aire libre",
    "lugar": "Parque La Vereda del Lago, Maracaibo",
    "municipio": "Maracaibo",
    "zona": "Vereda del Lago",
    "horario": "Enero · Paseo permanente. Consulta el horario del parque.",
    "dias": [
      "2027-01-02",
      "2027-01-03",
      "2027-01-04",
      "2027-01-05",
      "2027-01-06",
      "2027-01-07",
      "2027-01-08",
      "2027-01-09",
      "2027-01-10",
      "2027-01-11",
      "2027-01-12",
      "2027-01-13",
      "2027-01-14",
      "2027-01-15",
      "2027-01-16",
      "2027-01-17",
      "2027-01-18",
      "2027-01-19",
      "2027-01-20",
      "2027-01-21",
      "2027-01-22",
      "2027-01-23",
      "2027-01-24",
      "2027-01-25",
      "2027-01-26",
      "2027-01-27",
      "2027-01-28",
      "2027-01-29",
      "2027-01-30",
      "2027-01-31"
    ],
    "etiqueta": "Gratis",
    "descripcion": "Parque público de libre acceso para caminar y disfrutar del lago. Consulta los horarios especiales antes de ir.",
    "fuente": "https://www.notisclepr5c-la.com/al-dia/vereda-de-lago-aclara-que-el-uso-de-los-estacionamientos-en-el-parque-es-gratuito/",
    "imagen": "assets/agenda-2026/maracaibo-vereda-del-lago.webp",
    "creditoImagen": "Ilustración editorial generada con IA."
  }
];
const decemberJanuaryDays = Array.from({length:54}, (_, day) =>
  new Date(Date.UTC(2026, 11, 9 + day)).toISOString().slice(0, 10)
);
const lecheriaPlans = [
  {
    "id": "lecheria-paseo-playa-lido",
    "titulo": "Paseo por el frente costero de Playa Lido",
    "categoria": "Aire libre",
    "lugar": "Frente costero de Playa Lido, Lechería",
    "municipio": "Diego Bautista Urbaneja",
    "zona": "Playa Lido",
    "descripcion": "Paseo a pie junto al mar por el frente costero urbano. El paseo es gratuito.",
    "fuente": "https://www.directoriolecheria.com/descubre-lecheria/playa-lido",
    "imagen": "assets/agenda-2026/lecheria-playa-lido.webp"
  },
  {
    "id": "lecheria-paseo-plaza-bolivar",
    "titulo": "Paseo por la Plaza Bolívar de Lechería",
    "categoria": "Cultura",
    "lugar": "Avenida Principal con calle 4, casco central de Lechería",
    "municipio": "Diego Bautista Urbaneja",
    "zona": "Casco Central de Lechería",
    "descripcion": "Visita a la plaza pública del casco central y al busto de Simón Bolívar.",
    "fuente": "https://www.youtube.com/watch?v=-nnzH9JWwuQ",
    "imagen": "assets/agenda-2026/lecheria-plaza-bolivar.webp"
  }
].map(plan => ({
  ...plan,
  dias: decemberJanuaryDays,
  horario: 'Dic. y ene. · Paseo permanente',
  etiqueta: 'Gratis',
  creditoImagen: 'Ilustración editorial generada con IA.'
}));
const barquisimetoEvents = [
  {
    "id": "barquisimeto-obelisco",
    "titulo": "Paseo fotográfico por el Obelisco",
    "categoria": "Aire libre",
    "lugar": "Exterior del Obelisco, oeste de Barquisimeto",
    "zona": "Juan de Villegas",
    "descripcion": "Descubre el Obelisco desde los espacios peatonales de su entorno. Paseo por cuenta propia para observar y fotografiar el monumento desde el exterior.",
    "fuente": "https://laprensadelara.com/locales/70-ano-inauguracion-obras-emblematicas/",
    "imagen": "https://upload.wikimedia.org/wikipedia/commons/4/4c/Barquisimeto%27s_Obelisk.jpg",
    "creditoImagen": "Fotografía del Obelisco: Hector Colina (e1th0r), Wikimedia Commons · CC BY 3.0 (creativecommons.org/licenses/by/3.0/).",
    "horario": "Dic. · Paseo permanente",
    "dias": [
      "2026-12-09",
      "2026-12-10",
      "2026-12-11",
      "2026-12-12",
      "2026-12-13",
      "2026-12-14",
      "2026-12-15",
      "2026-12-16",
      "2026-12-17",
      "2026-12-18",
      "2026-12-19",
      "2026-12-20",
      "2026-12-21",
      "2026-12-22",
      "2026-12-23",
      "2026-12-24",
      "2026-12-25",
      "2026-12-26",
      "2026-12-27",
      "2026-12-28",
      "2026-12-29",
      "2026-12-30",
      "2026-12-31"
    ],
    "municipio": "Iribarren",
    "etiqueta": "Gratis"
  },
  {
    "id": "barquisimeto-bajada-2027",
    "titulo": "Bajada de la Divina Pastora",
    "categoria": "Cultura",
    "lugar": "Santuario de la Divina Pastora, Santa Rosa",
    "zona": "Santa Rosa",
    "descripcion": "La tradicional bajada de la imagen en Santa Rosa abre las celebraciones de la visita 169. Consulta el horario con la Arquidiócesis antes de salir.",
    "fuente": "https://arquidiocesisdebarquisimeto.org/2026/11/15/detalles-sobre-la-visita-169-de-la-divina-pastora/",
    "imagen": "https://upload.wikimedia.org/wikipedia/commons/f/fa/Iglesia_del_pueblo_de_Santa_Rosa_1.jpg",
    "creditoImagen": "Fotografía del santuario: José Ocanto, Wikimedia Commons · CC BY-SA 4.0 (creativecommons.org/licenses/by-sa/4.0/).",
    "horario": "Mar. 5 ene. · Hora por confirmar",
    "dias": [
      "2027-01-05"
    ],
    "municipio": "Iribarren",
    "etiqueta": "Gratis"
  },
  {
    "id": "barquisimeto-procesion-2027",
    "titulo": "Procesión de la Divina Pastora",
    "categoria": "Cultura",
    "lugar": "Desde Santa Rosa hasta la Catedral de Barquisimeto",
    "zona": "Santa Rosa",
    "descripcion": "Acompaña a pie la visita 169 de la Divina Pastora por las calles de Barquisimeto. Consulta los detalles de la salida con la Arquidiócesis.",
    "fuente": "https://arquidiocesisdebarquisimeto.org/2026/11/15/detalles-sobre-la-visita-169-de-la-divina-pastora/",
    "imagen": "https://upload.wikimedia.org/wikipedia/commons/5/52/La_Divina_Pastora_en_la_procesi%C3%B3n.jpg",
    "creditoImagen": "Fotografía de la procesión de 2017: Rodolfo pimentel, Wikimedia Commons · CC BY-SA 4.0 (creativecommons.org/licenses/by-sa/4.0/).",
    "horario": "Jue. 14 ene. · Hora por confirmar",
    "dias": [
      "2027-01-14"
    ],
    "municipio": "Iribarren",
    "etiqueta": "Gratis"
  }
];
const maracayPlans = [
  {
    "id": "maracay-plaza-bolivar",
    "titulo": "Paseo por la Plaza Bolívar",
    "categoria": "Aire libre",
    "descripcion": "Recorre los senderos de la plaza a tu ritmo y acércate a la estatua ecuestre de Simón Bolívar.",
    "fuente": "https://ciudadmcy.info.ve/plaza-bolivar-de-maracay-un-espacio-para-compartir",
    "imagen": "https://upload.wikimedia.org/wikipedia/commons/f/fb/Plaza_Bol%C3%ADvar_%28Maracay%29.jpg",
    "lugar": "Plaza Bolívar, centro de Maracay",
    "zona": "Centro de Maracay",
    "municipio": "Girardot",
    "etiqueta": "Gratis",
    "horario": "Dic. y ene. · Paseo permanente",
    "creditoImagen": "Fotografía de la plaza: Muago · Wikimedia Commons · CC0."
  },
  {
    "id": "maracay-plaza-girardot",
    "titulo": "Ruta histórica por la Plaza Girardot",
    "categoria": "Cultura",
    "descripcion": "Descubre a pie la plaza del centro histórico y busca el monumento a Atanasio Girardot.",
    "fuente": "https://commons.wikimedia.org/wiki/Category:Plaza_Girardot_(Maracay)",
    "imagen": "https://upload.wikimedia.org/wikipedia/commons/b/b9/Plaza_Girardot_%28Maracay%29.jpg",
    "lugar": "Plaza Girardot, centro de Maracay",
    "zona": "Centro de Maracay",
    "municipio": "Girardot",
    "etiqueta": "Gratis",
    "horario": "Dic. y ene. · Paseo permanente",
    "creditoImagen": "Fotografía de la plaza: Muago · Wikimedia Commons · CC0."
  }
].map(plan => ({ ...plan, dias: decemberJanuaryDays }));
const margaritaEvents = [
  {
    "id": "margarita-cortos-identidad-2026",
    "titulo": "Festival de Cortometrajes Yo Soy Identidad",
    "categoria": "Cultura",
    "lugar": "Cinex, C.C. Parque Costazul",
    "municipio": "Mariño",
    "zona": "Porlamar",
    "horario": "9–11 dic. · Horario según programación",
    "dias": [
      "2026-12-09",
      "2026-12-10",
      "2026-12-11"
    ],
    "descripcion": "Festival de cortometrajes sobre la identidad insular. Confirma los horarios de las proyecciones.",
    "fuente": "https://guiamargarita.com/evento/festival-yo-soy-identidad-2da-edicion-dge7kt/",
    "imagen": "assets/agenda-2026/caribe-atomico-cine.svg",
    "etiqueta": "Gratis",
    "creditoImagen": "Imagen ilustrativa de archivo; no corresponde necesariamente al evento."
  },
  {
    "id": "margarita-navidad-maneiro-11",
    "titulo": "Musical teatral navideño en Pampatar",
    "categoria": "Teatro",
    "lugar": "Castillo San Carlos de Borromeo, Pampatar",
    "municipio": "Maneiro",
    "zona": "Pampatar",
    "horario": "Vie. 11 dic. · 7:00 p. m.",
    "dias": [
      "2026-12-11"
    ],
    "descripcion": "Presentación teatral navideña de Danzas Sol, Atarraya y Sal, dentro de la programación municipal gratuita.",
    "fuente": "https://guiamargarita.com/evento/navidad-maneiro-2026-cartelera-artistica/",
    "imagen": "assets/agenda-2026/artivismo.webp",
    "etiqueta": "Gratis",
    "creditoImagen": "Imagen ilustrativa de archivo; no corresponde necesariamente al evento."
  },
  {
    "id": "margarita-unidos-navidad-12",
    "titulo": "Unidos en Navidad · Homenaje a Modesta Bor",
    "categoria": "Música",
    "lugar": "Plaza Bolívar de Porlamar",
    "municipio": "Mariño",
    "zona": "Porlamar",
    "horario": "Sáb. 12 dic. · 6:00 p. m.",
    "dias": [
      "2026-12-12"
    ],
    "descripcion": "Encuentro coral con más de 300 voces, Los Marinos de Punda y Las Guarichas Punderas. Entrada libre según cartelera.",
    "fuente": "https://guiamargarita.com/evento/unidos-en-navidad-homenaje-modesta-bor-dgsyzg/",
    "imagen": "assets/agenda-2026/mundo-de-cantos.webp",
    "etiqueta": "Gratis",
    "creditoImagen": "Imagen ilustrativa de archivo; no corresponde necesariamente al evento."
  },
  {
    "id": "margarita-baile-sambil-13",
    "titulo": "Baile Libre · Activa tu Salud",
    "categoria": "Deporte",
    "lugar": "C.C. Sambil Margarita, pasillo Playa Guacuco",
    "municipio": "Maneiro",
    "zona": "Pampatar",
    "horario": "Domingos · 11:00 a. m.",
    "dias": ["2026-12-13","2026-12-20","2026-12-27","2027-01-03","2027-01-10","2027-01-17","2027-01-24","2027-01-31"],
    "descripcion": "Actividad gratuita de baile y movimiento anunciada para los domingos. Confirma continuidad en enero con el centro comercial.",
    "fuente": "https://guiamargarita.com/evento/baile-libre-activa-tu-salud-sambil-margarita/",
    "imagen": "assets/agenda-2026/anacri.webp",
    "etiqueta": "Gratis",
    "creditoImagen": "Imagen ilustrativa de archivo; no corresponde necesariamente al evento."
  },
  {
    "id": "margarita-gala-danzas-14",
    "titulo": "Gala Navidad que Vuelve",
    "categoria": "Cultura",
    "lugar": "Centro de Artes Omar Carreño, La Asunción",
    "municipio": "Arismendi",
    "zona": "La Asunción",
    "horario": "Lun. 14 dic. · 4:00 p. m.",
    "dias": [
      "2026-12-14"
    ],
    "descripcion": "Gala familiar de Danzas La Asunción con coreografías y música tradicional navideña. Entrada libre.",
    "fuente": "https://guiamargarita.com/evento/gala-navidena-navidad-que-vuelve-danzas-la-asuncion-2026/",
    "imagen": "assets/agenda-2026/artivismo.webp",
    "etiqueta": "Gratis",
    "creditoImagen": "Imagen ilustrativa de archivo; no corresponde necesariamente al evento."
  },
  {
    "id": "margarita-vitrina-18",
    "titulo": "La Vitrina Navideña · Pampatar",
    "categoria": "Ferias y mercados",
    "lugar": "Pampatar, municipio Maneiro",
    "municipio": "Maneiro",
    "zona": "Pampatar",
    "horario": "18–19 dic. · Horario por confirmar",
    "dias": [
      "2026-12-18",
      "2026-12-19"
    ],
    "descripcion": "Feria de talento local y emprendimiento con entrada libre. Las compras dentro de la feria son opcionales y de pago.",
    "fuente": "https://guiamargarita.com/evento/la-vitrina-navidena-en-pampatar-talento-local-y-emprendimiento/",
    "imagen": "assets/agenda-2026/fia-diciembre.webp",
    "etiqueta": "Gratis",
    "creditoImagen": "Imagen ilustrativa de archivo; no corresponde necesariamente al evento."
  },
  {
    "id": "margarita-danza-maneiro-18",
    "titulo": "Festival Dancístico de Parrandas",
    "categoria": "Cultura",
    "lugar": "Anfiteatro Vicente Cedeño, Pampatar",
    "municipio": "Maneiro",
    "zona": "Pampatar",
    "horario": "Vie. 18 dic. · 7:00 p. m.",
    "dias": [
      "2026-12-18"
    ],
    "descripcion": "Encuentro gratuito de academias y agrupaciones de danza folclórica y navideña.",
    "fuente": "https://guiamargarita.com/evento/navidad-maneiro-2026-cartelera-artistica/",
    "imagen": "assets/agenda-2026/artivismo.webp",
    "etiqueta": "Gratis",
    "creditoImagen": "Imagen ilustrativa de archivo; no corresponde necesariamente al evento."
  },
  {
    "id": "margarita-circo-19",
    "titulo": "Un Circo en Navidad · Musical",
    "categoria": "Teatro",
    "lugar": "Feria del C.C. Parque Costazul, Margarita",
    "municipio": "Maneiro",
    "zona": "Pampatar",
    "horario": "Sáb. 19 dic. · 6:00 p. m.",
    "dias": [
      "2026-12-19"
    ],
    "descripcion": "Espectáculo navideño de la Academia de Talento Margarita con canto y baile; acceso libre anunciado.",
    "fuente": "https://guiateya.com/eventos/musical-un-circo-en-navidad-en-parque-costazul-guiateya/",
    "imagen": "assets/agenda-2026/artivismo.webp",
    "etiqueta": "Gratis",
    "creditoImagen": "Imagen ilustrativa de archivo; no corresponde necesariamente al evento."
  },
  {
    "id": "margarita-gaitas-maneiro-19",
    "titulo": "Cierre de Vitrinas Gaiteras",
    "categoria": "Música",
    "lugar": "Anfiteatro Vicente Cedeño, Pampatar",
    "municipio": "Maneiro",
    "zona": "Pampatar",
    "horario": "Sáb. 19 dic. · 7:00 p. m.",
    "dias": [
      "2026-12-19"
    ],
    "descripcion": "Concierto gratuito de cierre con Parranda Imagen y Sol y Sereno.",
    "fuente": "https://guiamargarita.com/evento/navidad-maneiro-2026-cartelera-artistica/",
    "imagen": "assets/agenda-2026/mundo-de-cantos.webp",
    "etiqueta": "Gratis",
    "creditoImagen": "Imagen ilustrativa de archivo; no corresponde necesariamente al evento."
  }
];
const margaritaAdditionalEvents = [
  {
    "id": "margarita-zona-happy-12",
    "titulo": "Tarde de Magia Navideña en Zona Happy",
    "categoria": "Familia",
    "lugar": "Zona Happy, Puente Colonial, La Asunción",
    "municipio": "Arismendi",
    "zona": "La Asunción",
    "horario": "Sáb. 12 dic. · 5:00 p. m.",
    "dias": [
      "2026-12-12"
    ],
    "etiqueta": "Gratis",
    "descripcion": "Santa Claus, música en vivo, zancos y actividades infantiles. Entrada libre; confirma si las atracciones individuales tienen algún coste.",
    "fuente": "https://guiamargarita.com/evento/tarde-magia-navidena-zona-happy-dgn0xo/",
    "imagen": "assets/agenda-2026/mundo-de-cantos.webp",
    "creditoImagen": "Imagen ilustrativa de archivo; no corresponde al evento."
  },
  {
    "id": "margarita-santa-rattan-11",
    "titulo": "Viernes con Santa Claus en Rattan Plaza",
    "categoria": "Familia",
    "lugar": "Centro Comercial Rattan Plaza",
    "municipio": "Maneiro",
    "zona": "Pampatar",
    "horario": "Vie. 11 dic. · 4:30 p. m.",
    "dias": [
      "2026-12-11"
    ],
    "etiqueta": "Gratis",
    "descripcion": "Encuentro familiar con Santa Claus anunciado con entrada libre. Consulta condiciones para fotografías u otros servicios.",
    "fuente": "https://guiamargarita.com/evento/viernes-con-santa-claus-rattan-plaza-2026/",
    "imagen": "assets/agenda-2026/mundo-de-cantos.webp",
    "creditoImagen": "Imagen ilustrativa de archivo; no corresponde al evento."
  },
  {
    "id": "margarita-karaoke-caracola-11",
    "titulo": "Música en vivo y karaoke · La Caracola",
    "categoria": "Música",
    "lugar": "Más X Menos, La Caracola",
    "municipio": "Mariño",
    "zona": "Porlamar",
    "horario": "Vie. 11 y sáb. 12 dic. · 8:00 p. m.",
    "dias": [
      "2026-12-11",
      "2026-12-12"
    ],
    "etiqueta": "Gratis",
    "descripcion": "Música en vivo y karaoke con acceso anunciado como libre. Consumos y servicios del local pueden tener coste.",
    "fuente": "https://guiamargarita.com/evento/musica-en-vivo-y-karaoke-mas-x-menos-la-caracola/",
    "imagen": "assets/agenda-2026/anacri.webp",
    "creditoImagen": "Imagen ilustrativa de archivo; no corresponde al evento."
  }
];

/* Margarita: gratuitas confirmadas en fuentes publicas, diciembre 2026 / enero 2027.
   Las visitas permanentes no son eventos fechados; confirmar accesos y cierres locales. */
const margaritaDays = Array.from({length:54}, (_,i) =>
  new Date(Date.UTC(2026,11,9+i)).toISOString().slice(0,10));
const margaritaWeekly = weekday => margaritaDays.filter(d =>
  new Date(d+'T12:00:00Z').getUTCDay()===weekday);
const margaritaNewEvents = [
  {
    "id": "margarita-expo-navidad-costazul-19",
    "titulo": "Expo Navidad 2026 · Isla Activa",
    "categoria": "Ferias y mercados",
    "lugar": "Parque Costazul, junto al cine",
    "municipio": "Mariño",
    "zona": "Porlamar",
    "horario": "Sáb. 19 dic. · 10:00 a. m.–9:00 p. m.",
    "dias": [
      "2026-12-19"
    ],
    "descripcion": "Feria familiar de emprendimiento, artesanía, gastronomía y cultura geek. Entrada gratuita; las compras son opcionales y de pago.",
    "fuente": "https://radio.otilca.org/expo-navidad-2026-llega-al-parque-costazul-este-19-de-diciembre/",
    "imagen": "assets/agenda-2026/fia-diciembre.webp",
    "etiqueta": "Gratis",
    "creditoImagen": "Imagen ilustrativa del archivo editorial, no corresponde al evento."
  },
  {
    "id": "margarita-copa-dojo-12",
    "titulo": "Copa Navidad 2026 · Karate",
    "categoria": "Deporte",
    "lugar": "Dojo Eduardo Riveros · Dirección exacta a confirmar",
    "municipio": "Margarita",
    "zona": "",
    "horario": "Sáb. 12 dic. · 9:00 a. m.",
    "dias": [
      "2026-12-12"
    ],
    "descripcion": "Campeonato interno de karate con acceso libre anunciado para visitantes. La participación de atletas requiere inscripción previa, no incluida en esta ficha.",
    "fuente": "https://guiateya.com/eventos/campeonato-interno-copa-navidad-2026-en-dojo-eduardo-riveros-guiateya/",
    "imagen": "assets/agenda-2026/devfest.webp",
    "etiqueta": "Gratis",
    "creditoImagen": "Imagen ilustrativa del archivo editorial, no corresponde al evento."
  },
  {
    "id": "margarita-festival-hallaca-13",
    "titulo": "Festival Navideño de la Hallaca · Maneiro",
    "categoria": "Gastronomía",
    "lugar": "Municipio Maneiro · confirmar sede exacta",
    "municipio": "Maneiro",
    "zona": "Pampatar",
    "horario": "Dom. 13 dic. · desde 11:00 a. m.",
    "dias": [
      "2026-12-13"
    ],
    "descripcion": "Concurso de hallacas, cocina en vivo, bazar y música. Entrada libre; las compras y consumiciones pueden ser de pago. Las agendas consultadas discrepan sobre la sede: confirma con el organizador antes de salir.",
    "fuente": "https://guiateya.com/eventos/festival-navideno-de-la-hallaca-maneiro-iii-2026-guiateya/",
    "imagen": "assets/agenda-2026/panarte.webp",
    "etiqueta": "Gratis",
    "creditoImagen": "Imagen ilustrativa del archivo editorial, no corresponde al evento."
  },
  {
    "id": "margarita-ruta-solidaria-maneiro",
    "titulo": "Ruta Navideña Maneiro · Donativos",
    "categoria": "Familia",
    "lugar": "Puntos aliados del municipio Maneiro",
    "municipio": "Maneiro",
    "zona": "Pampatar",
    "horario": "Hasta dom. 20 dic. · Horarios por punto",
    "dias": [
      "2026-12-09",
      "2026-12-10",
      "2026-12-11",
      "2026-12-12",
      "2026-12-13",
      "2026-12-14",
      "2026-12-15",
      "2026-12-16",
      "2026-12-17",
      "2026-12-18",
      "2026-12-19",
      "2026-12-20"
    ],
    "descripcion": "Ruta solidaria de recogida de ropa, juguetes, dulces y alimentos. Participación voluntaria; consulta los puntos y horarios antes de entregar donativos.",
    "fuente": "https://guiamargarita.com/eventos/",
    "imagen": "assets/agenda-2026/mundo-de-cantos.webp",
    "etiqueta": "Gratis",
    "creditoImagen": "Imagen ilustrativa del archivo editorial, no corresponde al evento."
  }
];
const margaritaRecurring = [
  {
    "id": "margarita-yoga-rattan",
    "titulo": "Sábados de Yoga · Rattan Plaza",
    "categoria": "Deporte",
    "lugar": "C.C. Rattan Plaza, Playa El Ángel",
    "municipio": "Maneiro",
    "zona": "Pampatar",
    "horario": "Sábados · 10:00 a. m.",
    "dias": [],
    "descripcion": "Clase gratuita para todos los niveles. Trae tapete y agua. La fuente anuncia sesiones semanales; confirma con el centro las fechas festivas y las de enero.",
    "fuente": "https://guiamargarita.com/evento/sabados-de-yoga-el-arte-de-lo-simple-en-c-c-rattan-plaza/",
    "imagen": "assets/agenda-2026/ascenso-diciembre.webp",
    "etiqueta": "Gratis",
    "creditoImagen": "Imagen ilustrativa del archivo editorial, no corresponde al evento."
  },
  {
    "id": "margarita-yoga-sambil",
    "titulo": "Yoga gratis · Sambil Margarita",
    "categoria": "Deporte",
    "lugar": "Pasillo Entrada Punta Arenas, Sambil Margarita",
    "municipio": "Maneiro",
    "zona": "Pampatar",
    "horario": "Domingos · 10:00 a. m.",
    "dias": [],
    "descripcion": "Clases gratuitas para todos los niveles. Lleva tu tapete. La agenda anuncia periodicidad semanal; confirma sesiones de enero y festivos.",
    "fuente": "https://guiamargarita.com/evento/clases-de-yoga-sambil-margarita/",
    "imagen": "assets/agenda-2026/ascenso-diciembre.webp",
    "etiqueta": "Gratis",
    "creditoImagen": "Imagen ilustrativa del archivo editorial, no corresponde al evento."
  }
].map(a=>({...a,dias:margaritaWeekly(a.id.includes('rattan')?6:0)}));
const margaritaPermanentPlans = [
  {
    "id": "margarita-plan-playa-el-agua",
    "titulo": "Playa El Agua · Paseo costero",
    "categoria": "Aire libre",
    "lugar": "Bulevar Playa El Agua",
    "municipio": "Antolín del Campo",
    "zona": "Playa El Agua",
    "horario": "Dic. y ene. · Plan permanente · Consultar horarios",
    "descripcion": "Plan de visita autoguiada (no es un evento con fecha). Caminata por la costa y descanso en una playa pública. Acceso libre; toldos, restaurantes y otros servicios son de pago. La disponibilidad, el horario y las condiciones locales pueden variar en festivos.",
    "fuente": "https://guiamargarita.com/anuncio/playa-el-agua/",
    "imagen": "assets/cities/margarita.webp",
    "etiqueta": "Gratis",
    "permanente": true,
    "creditoImagen": "Imagen ilustrativa de Margarita o archivo editorial; no es una fotografía acreditada de este lugar."
  },
  {
    "id": "margarita-plan-playa-el-tirano",
    "titulo": "Playa El Tirano · Día de playa",
    "categoria": "Aire libre",
    "lugar": "Playa El Tirano",
    "municipio": "Antolín del Campo",
    "zona": "Paraguachí",
    "horario": "Dic. y ene. · Plan permanente · Consultar horarios",
    "descripcion": "Plan de visita autoguiada (no es un evento con fecha). Acceso público y gratuito a la playa durante el horario diurno. Ten en cuenta las condiciones del mar. La disponibilidad, el horario y las condiciones locales pueden variar en festivos.",
    "fuente": "https://guiamargarita.com/anuncio/playa-el-tirano/",
    "imagen": "assets/cities/margarita.webp",
    "etiqueta": "Gratis",
    "permanente": true,
    "creditoImagen": "Imagen ilustrativa de Margarita o archivo editorial; no es una fotografía acreditada de este lugar."
  },
  {
    "id": "margarita-plan-playa-guacuco",
    "titulo": "Playa Guacuco · Caminata y mar",
    "categoria": "Aire libre",
    "lugar": "Playa Guacuco",
    "municipio": "Arismendi",
    "zona": "Playa Guacuco",
    "horario": "Dic. y ene. · Plan permanente · Consultar horarios",
    "descripcion": "Plan de visita autoguiada (no es un evento con fecha). Playa pública para pasear y descansar en la orilla. Los alquileres y consumos son opcionales. La disponibilidad, el horario y las condiciones locales pueden variar en festivos.",
    "fuente": "https://guiamargarita.com/anuncio/playa-guacuco/",
    "imagen": "assets/cities/margarita.webp",
    "etiqueta": "Gratis",
    "permanente": true,
    "creditoImagen": "Imagen ilustrativa de Margarita o archivo editorial; no es una fotografía acreditada de este lugar."
  },
  {
    "id": "margarita-plan-playa-bella-vista",
    "titulo": "Playa Bella Vista · Paseo en Porlamar",
    "categoria": "Aire libre",
    "lugar": "Playa Bella Vista, Porlamar",
    "municipio": "Mariño",
    "zona": "Porlamar",
    "horario": "Dic. y ene. · Plan permanente · Consultar horarios",
    "descripcion": "Plan de visita autoguiada (no es un evento con fecha). Paseo libre junto al mar en la costa urbana de Porlamar. Vigila el oleaje y las indicaciones locales. La disponibilidad, el horario y las condiciones locales pueden variar en festivos.",
    "fuente": "https://guiamargarita.com/anuncio/playa-bella-vista/",
    "imagen": "assets/cities/margarita.webp",
    "etiqueta": "Gratis",
    "permanente": true,
    "creditoImagen": "Imagen ilustrativa de Margarita o archivo editorial; no es una fotografía acreditada de este lugar."
  },
  {
    "id": "margarita-plan-playa-juan-griego",
    "titulo": "Playa Juan Griego · Atardecer",
    "categoria": "Aire libre",
    "lugar": "Playa Juan Griego",
    "municipio": "Marcano",
    "zona": "Juan Griego",
    "horario": "Dic. y ene. · Plan permanente · Consultar horarios",
    "descripcion": "Plan de visita autoguiada (no es un evento con fecha). Visita gratuita a la playa pública y paseo costero para disfrutar de la bahía. La disponibilidad, el horario y las condiciones locales pueden variar en festivos.",
    "fuente": "https://guiamargarita.com/anuncio/playa-juan-griego-nueva-esparta/",
    "imagen": "assets/cities/margarita.webp",
    "etiqueta": "Gratis",
    "permanente": true,
    "creditoImagen": "Imagen ilustrativa de Margarita o archivo editorial; no es una fotografía acreditada de este lugar."
  },
  {
    "id": "margarita-plan-playa-la-galera",
    "titulo": "Playa La Galera · Atardecer",
    "categoria": "Aire libre",
    "lugar": "Playa La Galera, Juan Griego",
    "municipio": "Marcano",
    "zona": "Juan Griego",
    "horario": "Dic. y ene. · Plan permanente · Consultar horarios",
    "descripcion": "Plan de visita autoguiada (no es un evento con fecha). Acceso libre a la playa y vistas a la bahía; restauración y otros servicios de pago son opcionales. La disponibilidad, el horario y las condiciones locales pueden variar en festivos.",
    "fuente": "https://guiamargarita.com/anuncio/playa-la-galera/",
    "imagen": "assets/cities/margarita.webp",
    "etiqueta": "Gratis",
    "permanente": true,
    "creditoImagen": "Imagen ilustrativa de Margarita o archivo editorial; no es una fotografía acreditada de este lugar."
  },
  {
    "id": "margarita-plan-playa-pedro-gonzalez",
    "titulo": "Playa Pedro González",
    "categoria": "Aire libre",
    "lugar": "Playa Pedro González",
    "municipio": "Gómez",
    "zona": "Pedro González",
    "horario": "Dic. y ene. · Plan permanente · Consultar horarios",
    "descripcion": "Plan de visita autoguiada (no es un evento con fecha). Visita gratuita a playa pública en la ensenada de Pedro González. Los servicios turísticos privados se pagan aparte. La disponibilidad, el horario y las condiciones locales pueden variar en festivos.",
    "fuente": "https://guiamargarita.com/anuncio/playa-pedro-gonzalez/",
    "imagen": "assets/cities/margarita.webp",
    "etiqueta": "Gratis",
    "permanente": true,
    "creditoImagen": "Imagen ilustrativa de Margarita o archivo editorial; no es una fotografía acreditada de este lugar."
  },
  {
    "id": "margarita-plan-playa-guayacan",
    "titulo": "Playa Guayacán",
    "categoria": "Aire libre",
    "lugar": "Playa Guayacán",
    "municipio": "Gómez",
    "zona": "Pedro González",
    "horario": "Dic. y ene. · Plan permanente · Consultar horarios",
    "descripcion": "Plan de visita autoguiada (no es un evento con fecha). Paseo libre por la playa pública de Guayacán, en el norte de Margarita. La disponibilidad, el horario y las condiciones locales pueden variar en festivos.",
    "fuente": "https://guiamargarita.com/anuncio/playa-guayacan/",
    "imagen": "assets/cities/margarita.webp",
    "etiqueta": "Gratis",
    "permanente": true,
    "creditoImagen": "Imagen ilustrativa de Margarita o archivo editorial; no es una fotografía acreditada de este lugar."
  },
  {
    "id": "margarita-plan-playa-caribe",
    "titulo": "Playa Caribe · Paisaje y mar",
    "categoria": "Aire libre",
    "lugar": "Playa Caribe",
    "municipio": "Gómez",
    "zona": "Altagracia",
    "horario": "Dic. y ene. · Plan permanente · Consultar horarios",
    "descripcion": "Plan de visita autoguiada (no es un evento con fecha). Acceso público libre a la ensenada de Playa Caribe; actividades guiadas y consumiciones pueden costar extra. La disponibilidad, el horario y las condiciones locales pueden variar en festivos.",
    "fuente": "https://guiamargarita.com/anuncio/playa-caribe/",
    "imagen": "assets/cities/margarita.webp",
    "etiqueta": "Gratis",
    "permanente": true,
    "creditoImagen": "Imagen ilustrativa de Margarita o archivo editorial; no es una fotografía acreditada de este lugar."
  },
  {
    "id": "margarita-plan-playa-el-yaque",
    "titulo": "Playa El Yaque · Caminar por la orilla",
    "categoria": "Aire libre",
    "lugar": "Playa El Yaque",
    "municipio": "Díaz",
    "zona": "El Yaque",
    "horario": "Dic. y ene. · Plan permanente · Consultar horarios",
    "descripcion": "Plan de visita autoguiada (no es un evento con fecha). Visita a playa pública conocida por el viento y el deporte acuático. La entrada a la playa es libre, pero las clases y alquileres no. La disponibilidad, el horario y las condiciones locales pueden variar en festivos.",
    "fuente": "https://guiamargarita.com/playas/?muni=d%C3%ADaz",
    "imagen": "assets/cities/margarita.webp",
    "etiqueta": "Gratis",
    "permanente": true,
    "creditoImagen": "Imagen ilustrativa de Margarita o archivo editorial; no es una fotografía acreditada de este lugar."
  },
  {
    "id": "margarita-plan-playa-pampatar",
    "titulo": "Playa de Pampatar · Bahía",
    "categoria": "Aire libre",
    "lugar": "Playa de Pampatar",
    "municipio": "Maneiro",
    "zona": "Pampatar",
    "horario": "Dic. y ene. · Plan permanente · Consultar horarios",
    "descripcion": "Plan de visita autoguiada (no es un evento con fecha). Paseo gratuito por la playa urbana y el entorno de la bahía de Pampatar. La disponibilidad, el horario y las condiciones locales pueden variar en festivos.",
    "fuente": "https://guiamargarita.com/anuncio/playa-de-pampatar/",
    "imagen": "assets/cities/margarita.webp",
    "etiqueta": "Gratis",
    "permanente": true,
    "creditoImagen": "Imagen ilustrativa de Margarita o archivo editorial; no es una fotografía acreditada de este lugar."
  },
  {
    "id": "margarita-plan-playa-la-caranta",
    "titulo": "Playa La Caranta",
    "categoria": "Aire libre",
    "lugar": "Playa La Caranta",
    "municipio": "Maneiro",
    "zona": "Pampatar",
    "horario": "Dic. y ene. · Plan permanente · Consultar horarios",
    "descripcion": "Plan de visita autoguiada (no es un evento con fecha). Acceso público y libre a un rincón costero de Pampatar. Precaución con el oleaje. La disponibilidad, el horario y las condiciones locales pueden variar en festivos.",
    "fuente": "https://guiamargarita.com/anuncio/playa-la-caranta/",
    "imagen": "assets/cities/margarita.webp",
    "etiqueta": "Gratis",
    "permanente": true,
    "creditoImagen": "Imagen ilustrativa de Margarita o archivo editorial; no es una fotografía acreditada de este lugar."
  },
  {
    "id": "margarita-plan-playa-dorada",
    "titulo": "Playa Dorada",
    "categoria": "Aire libre",
    "lugar": "Playa Dorada, Maneiro",
    "municipio": "Maneiro",
    "zona": "Pampatar",
    "horario": "Dic. y ene. · Plan permanente · Consultar horarios",
    "descripcion": "Plan de visita autoguiada (no es un evento con fecha). Día de playa con acceso público gratuito; restaurantes y otros servicios son opcionales. La disponibilidad, el horario y las condiciones locales pueden variar en festivos.",
    "fuente": "https://guiamargarita.com/anuncio/playa-dorada/",
    "imagen": "assets/cities/margarita.webp",
    "etiqueta": "Gratis",
    "permanente": true,
    "creditoImagen": "Imagen ilustrativa de Margarita o archivo editorial; no es una fotografía acreditada de este lugar."
  },
  {
    "id": "margarita-plan-playa-la-restinga",
    "titulo": "Playa La Restinga · Arena y mar",
    "categoria": "Aire libre",
    "lugar": "Playa La Restinga",
    "municipio": "Tubores",
    "zona": "La Restinga",
    "horario": "Dic. y ene. · Plan permanente · Consultar horarios",
    "descripcion": "Plan de visita autoguiada (no es un evento con fecha). Playa de acceso libre en el istmo. El paseo en peñero por los manglares es un servicio de pago aparte. La disponibilidad, el horario y las condiciones locales pueden variar en festivos.",
    "fuente": "https://guiamargarita.com/anuncio/playa-la-restinga/",
    "imagen": "assets/cities/margarita.webp",
    "etiqueta": "Gratis",
    "permanente": true,
    "creditoImagen": "Imagen ilustrativa de Margarita o archivo editorial; no es una fotografía acreditada de este lugar."
  },
  {
    "id": "margarita-plan-playa-punta-arenas",
    "titulo": "Playa Punta Arenas · Macanao",
    "categoria": "Aire libre",
    "lugar": "Playa Punta Arenas, Macanao",
    "municipio": "Península de Macanao",
    "zona": "Boca de Pozo",
    "horario": "Dic. y ene. · Plan permanente · Consultar horarios",
    "descripcion": "Plan de visita autoguiada (no es un evento con fecha). Paseo gratuito por la playa pública en el extremo oeste de Margarita. Organiza el transporte por tu cuenta. La disponibilidad, el horario y las condiciones locales pueden variar en festivos.",
    "fuente": "https://guiamargarita.com/anuncio/playa-punta-arenas/",
    "imagen": "assets/cities/margarita.webp",
    "etiqueta": "Gratis",
    "permanente": true,
    "creditoImagen": "Imagen ilustrativa de Margarita o archivo editorial; no es una fotografía acreditada de este lugar."
  },
  {
    "id": "margarita-plan-fortin-galera",
    "titulo": "Fortín de La Galera · Mirador",
    "categoria": "Cultura",
    "lugar": "Fortín de La Galera, Juan Griego",
    "municipio": "Marcano",
    "zona": "Juan Griego",
    "horario": "Dic. y ene. · Plan permanente · Consultar horarios",
    "descripcion": "Plan de visita autoguiada (no es un evento con fecha). Mirador histórico de acceso libre con panorámica de la bahía. Visita de día y respeta las zonas señalizadas. La disponibilidad, el horario y las condiciones locales pueden variar en festivos.",
    "fuente": "https://guiateya.com/interes/fortin-de-la-galera/",
    "imagen": "assets/agenda-2026/ascenso-diciembre.webp",
    "etiqueta": "Gratis",
    "permanente": true,
    "creditoImagen": "Imagen ilustrativa de Margarita o archivo editorial; no es una fotografía acreditada de este lugar."
  },
  {
    "id": "margarita-plan-fortin-caranta",
    "titulo": "Fortín de La Caranta · Ruinas",
    "categoria": "Cultura",
    "lugar": "Fortín de Santiago de La Caranta, Pampatar",
    "municipio": "Maneiro",
    "zona": "Pampatar",
    "horario": "Dic. y ene. · Plan permanente · Consultar horarios",
    "descripcion": "Plan de visita autoguiada (no es un evento con fecha). Paseo histórico de acceso libre junto a la bahía. Evita las zonas inseguras de las ruinas. La disponibilidad, el horario y las condiciones locales pueden variar en festivos.",
    "fuente": "https://guiateya.com/interes/fortin-de-la-caranta/",
    "imagen": "assets/agenda-2026/ascenso-diciembre.webp",
    "etiqueta": "Gratis",
    "permanente": true,
    "creditoImagen": "Imagen ilustrativa de Margarita o archivo editorial; no es una fotografía acreditada de este lugar."
  },
  {
    "id": "margarita-plan-faro-punta-ballena",
    "titulo": "Faro de Punta Ballena · Mirador",
    "categoria": "Turismo",
    "lugar": "Punta Ballena, Pampatar",
    "municipio": "Maneiro",
    "zona": "Pampatar",
    "horario": "Dic. y ene. · Plan permanente · Consultar horarios",
    "descripcion": "Plan de visita autoguiada (no es un evento con fecha). Vistas del Caribe desde el entorno del faro. Acceso libre anunciado; respeta cercas y accesos restringidos. La disponibilidad, el horario y las condiciones locales pueden variar en festivos.",
    "fuente": "https://guiateya.com/interes/",
    "imagen": "assets/agenda-2026/ascenso-diciembre.webp",
    "etiqueta": "Gratis",
    "permanente": true,
    "creditoImagen": "Imagen ilustrativa de Margarita o archivo editorial; no es una fotografía acreditada de este lugar."
  },
  {
    "id": "margarita-plan-salinas-pampatar",
    "titulo": "Salinas de Pampatar · Paisaje",
    "categoria": "Aire libre",
    "lugar": "Salinas de Pampatar",
    "municipio": "Maneiro",
    "zona": "Pampatar",
    "horario": "Dic. y ene. · Plan permanente · Consultar horarios",
    "descripcion": "Plan de visita autoguiada (no es un evento con fecha). Observación gratuita del paisaje de lagunas salinas desde zonas accesibles. No entres en instalaciones restringidas. La disponibilidad, el horario y las condiciones locales pueden variar en festivos.",
    "fuente": "https://guiateya.com/interes/salinas-de-pampatar/",
    "imagen": "assets/agenda-2026/ascenso-diciembre.webp",
    "etiqueta": "Gratis",
    "permanente": true,
    "creditoImagen": "Imagen ilustrativa de Margarita o archivo editorial; no es una fotografía acreditada de este lugar."
  },
  {
    "id": "margarita-plan-asuncion-casco",
    "titulo": "Casco histórico de La Asunción",
    "categoria": "Cultura",
    "lugar": "Puente Colonial y casco de La Asunción",
    "municipio": "Arismendi",
    "zona": "La Asunción",
    "horario": "Dic. y ene. · Plan permanente · Consultar horarios",
    "descripcion": "Plan de visita autoguiada (no es un evento con fecha). Recorrido gratuito por el puente colonial, calles históricas y arquitectura local. La disponibilidad, el horario y las condiciones locales pueden variar en festivos.",
    "fuente": "https://guiateya.com/interes/puente-colonial-la-asuncion/",
    "imagen": "assets/agenda-2026/ascenso-diciembre.webp",
    "etiqueta": "Gratis",
    "permanente": true,
    "creditoImagen": "Imagen ilustrativa de Margarita o archivo editorial; no es una fotografía acreditada de este lugar."
  },
  {
    "id": "margarita-plan-basilica-valle",
    "titulo": "Basílica de la Virgen del Valle",
    "categoria": "Cultura",
    "lugar": "El Valle del Espíritu Santo",
    "municipio": "García",
    "zona": "El Valle del Espíritu Santo",
    "horario": "Dic. y ene. · Plan permanente · Consultar horarios",
    "descripcion": "Plan de visita autoguiada (no es un evento con fecha). Visita cultural y espiritual con acceso libre. Respeta las celebraciones religiosas y los horarios del templo. La disponibilidad, el horario y las condiciones locales pueden variar en festivos.",
    "fuente": "https://guiateya.com/interes/basilica-virgen-del-valle/",
    "imagen": "assets/agenda-2026/ascenso-diciembre.webp",
    "etiqueta": "Gratis",
    "permanente": true,
    "creditoImagen": "Imagen ilustrativa de Margarita o archivo editorial; no es una fotografía acreditada de este lugar."
  },
  {
    "id": "margarita-plan-casa-museo-marino",
    "titulo": "Casa Museo Santiago Mariño",
    "categoria": "Cultura",
    "lugar": "Calle Principal, El Valle del Espíritu Santo",
    "municipio": "García",
    "zona": "El Valle del Espíritu Santo",
    "horario": "Dic. y ene. · Plan permanente · Consultar horarios",
    "descripcion": "Plan de visita autoguiada (no es un evento con fecha). Visita cultural gratuita a una casona histórica. Consulta el horario de apertura y los festivos. La disponibilidad, el horario y las condiciones locales pueden variar en festivos.",
    "fuente": "https://guiateya.com/interes/casa-museo-santiago-marino/",
    "imagen": "assets/agenda-2026/ascenso-diciembre.webp",
    "etiqueta": "Gratis",
    "permanente": true,
    "creditoImagen": "Imagen ilustrativa de Margarita o archivo editorial; no es una fotografía acreditada de este lugar."
  },
  {
    "id": "margarita-plan-museo-francisco-narvaez",
    "titulo": "Museo Francisco Narváez",
    "categoria": "Cultura",
    "lugar": "Calle Igualdad con calle Díaz, Porlamar",
    "municipio": "Mariño",
    "zona": "Porlamar",
    "horario": "Dic. y ene. · Plan permanente · Consultar horarios",
    "descripcion": "Plan de visita autoguiada (no es un evento con fecha). Museo con entrada libre y posible aporte voluntario. Consulta exposiciones, horarios y cierre festivo. La disponibilidad, el horario y las condiciones locales pueden variar en festivos.",
    "fuente": "https://guiateya.com/interes/museo-francisco-narvaez/",
    "imagen": "assets/agenda-2026/ascenso-diciembre.webp",
    "etiqueta": "Gratis",
    "permanente": true,
    "creditoImagen": "Imagen ilustrativa de Margarita o archivo editorial; no es una fotografía acreditada de este lugar."
  },
  {
    "id": "margarita-plan-museo-nueva-cadiz",
    "titulo": "Museo Nueva Cádiz",
    "categoria": "Cultura",
    "lugar": "Frente a Plaza Bolívar, La Asunción",
    "municipio": "Arismendi",
    "zona": "La Asunción",
    "horario": "Dic. y ene. · Plan permanente · Consultar horarios",
    "descripcion": "Plan de visita autoguiada (no es un evento con fecha). Museo regional citado con entrada libre, sujeto a confirmación en puerta. Comprueba horarios antes de acudir. La disponibilidad, el horario y las condiciones locales pueden variar en festivos.",
    "fuente": "https://guiateya.com/interes/museo-nueva-cadiz/",
    "imagen": "assets/agenda-2026/ascenso-diciembre.webp",
    "etiqueta": "Gratis",
    "permanente": true,
    "creditoImagen": "Imagen ilustrativa de Margarita o archivo editorial; no es una fotografía acreditada de este lugar."
  },
  {
    "id": "margarita-plan-el-cercado-alfareria",
    "titulo": "El Cercado · Ruta de alfarería",
    "categoria": "Cultura",
    "lugar": "El Cercado, cerca de Santa Ana del Norte",
    "municipio": "Gómez",
    "zona": "El Cercado",
    "horario": "Dic. y ene. · Plan permanente · Consultar horarios",
    "descripcion": "Plan de visita autoguiada (no es un evento con fecha). Pasea gratis por el pueblo artesanal y descubre la tradición alfarera; piezas y talleres guiados pueden costar dinero. La disponibilidad, el horario y las condiciones locales pueden variar en festivos.",
    "fuente": "https://guiateya.com/interes/pueblo-de-el-cercado/",
    "imagen": "assets/agenda-2026/ascenso-diciembre.webp",
    "etiqueta": "Gratis",
    "permanente": true,
    "creditoImagen": "Imagen ilustrativa de Margarita o archivo editorial; no es una fotografía acreditada de este lugar."
  },
  {
    "id": "margarita-plan-tetas-maria-guevara",
    "titulo": "Tetas de María Guevara · Paisaje",
    "categoria": "Aire libre",
    "lugar": "Monumento Natural Tetas de María Guevara",
    "municipio": "Tubores",
    "zona": "Punta de Piedras",
    "horario": "Dic. y ene. · Plan permanente · Consultar horarios",
    "descripcion": "Plan de visita autoguiada (no es un evento con fecha). Observación paisajística en área protegida de acceso libre. Respeta el entorno y las normas de INPARQUES. La disponibilidad, el horario y las condiciones locales pueden variar en festivos.",
    "fuente": "https://guiateya.com/interes/tetas-de-maria-guevara/",
    "imagen": "assets/agenda-2026/ascenso-diciembre.webp",
    "etiqueta": "Gratis",
    "permanente": true,
    "creditoImagen": "Imagen ilustrativa de Margarita o archivo editorial; no es una fotografía acreditada de este lugar."
  },
  {
    "id": "margarita-plan-mirador-manzanillo",
    "titulo": "Mirador de Playa Manzanillo",
    "categoria": "Aire libre",
    "lugar": "Mirador de Playa Manzanillo",
    "municipio": "Antolín del Campo",
    "zona": "Paraguachí",
    "horario": "Dic. y ene. · Plan permanente · Consultar horarios",
    "descripcion": "Plan de visita autoguiada (no es un evento con fecha). Mirador natural de acceso libre sobre la costa. No dispone de servicios turísticos organizados. La disponibilidad, el horario y las condiciones locales pueden variar en festivos.",
    "fuente": "https://guiamargarita.com/anuncio/mirador-playa-manzanillo/",
    "imagen": "assets/cities/margarita.webp",
    "etiqueta": "Gratis",
    "permanente": true,
    "creditoImagen": "Imagen ilustrativa de Margarita o archivo editorial; no es una fotografía acreditada de este lugar."
  }
].map(a=>({...a,dias:margaritaDays}));

/* Margarita: preserve the SAME card template as all other cities.
   Photos of named places where verified, unique editorial illustrations elsewhere.
   Never represent editorial artwork as an official event photo. */
const margaritaLocationPhotos = {
  "margarita-plan-playa-el-agua": "Dia Soleado en Playa el Agua.jpg",
  "margarita-plan-playa-juan-griego": "Bahia de juan griego con el fortin la galera al fondo isla de margarita.jpg",
  "margarita-plan-fortin-galera": "Fortín La Galera en Juan Griego.jpg",
  "margarita-plan-playa-la-galera": "Bahia de Juan Griego desde el Fortín de La Galera.JPG",
  "margarita-plan-playa-caribe": "Playa Caribe.jpg",
  "margarita-plan-playa-el-yaque": "Playa el Yaque, Isla de Margarita.jpg",
  "margarita-plan-playa-la-restinga": "La Restinga Beach.jpg",
  "margarita-plan-basilica-valle": "Basílica de Nuestra Señora del Valle.jpg"
};
const margaritaSvgEsc = text => String(text).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
function margaritaEditorialImage(a, index) {
  const title = a.titulo || 'Margarita';
  const subject = /yoga/i.test(title) ? 'yoga'
    : /baile|danz|dan[cç]/i.test(title) ? 'baile'
    : /playa|costa|mar|atardecer|mirador|salinas/i.test(title) ? 'playa'
    : /navidad|santa|gait|parranda|coro|musical|cantos|unidos/i.test(title) ? 'navidad'
    : /museo|fort[ií]n|bas[ií]lica|hist[oó]ric|casco|alfarer|puente|expo/i.test(title) ? 'patrimonio'
    : /hallaca|gastronom/i.test(title) ? 'gastronomia'
    : /feria|vitrina/i.test(title) ? 'feria'
    : /festival de cortos|cine/i.test(title) ? 'cine'
    : /karate|deporte/i.test(title) ? 'deporte'
    : /circo|teatro|gala/i.test(title) ? 'teatro'
    : /recorrido|ruta/i.test(title) ? 'ruta' : 'cultura';
  const palettes = {
    playa:['#f9d99b','#2d9da7','#0e5164'],
    navidad:['#e8a675','#9e3046','#54203c'],
    patrimonio:['#e8c1a0','#916c54','#42393e'],
    feria:['#ecd69f','#cc7b49','#79553a'],
    yoga:['#bad6c5','#6a9c8b','#285968'],
    baile:['#f9bca5','#d96b71','#813c75'],
    teatro:['#e1a3b8','#824573','#402a58'],
    cine:['#b8c2e6','#4c5597','#26244f'],
    gastronomia:['#f3c59a','#cc6940','#813b2c'],
    deporte:['#a4d3dd','#448eae','#224b71'],
    ruta:['#b8d7b6','#719870','#385a53'],
    cultura:['#c9b8e4','#7969a9','#42366b']
  };
  const [light,mid,dark]=palettes[subject];
  const seed=[...a.id].reduce((n,c)=>n*31+c.charCodeAt(0)|0,19)>>>0;
  const sunX=110+(seed%500), sunY=75+(seed%110);
  const x1=32+(seed%90), x2=350+((seed>>>3)%70);
  const shapes = subject==='playa' ? '<path d="M0 235 Q140 192 320 232 T760 224 L760 440 H0Z" fill="'+mid+'"/><path d="M0 323 Q210 274 440 321 T760 313 V440 H0Z" fill="'+dark+'" opacity=".65"/><path d="M80 240l33-128m0 0-35 22m35-22 44 14m-44-14 3-46" stroke="'+dark+'" stroke-width="9" stroke-linecap="round"/><path d="M0 315 Q200 295 380 319 T760 320" stroke="#fff9e9" stroke-width="9" fill="none" opacity=".8"/>'
    : subject==='navidad' ? '<path d="M380 72L230 345H530Z" fill="'+dark+'"/><path d="M380 120L277 303H483Z" fill="'+mid+'"/><circle cx="380" cy="80" r="13" fill="#fff5c8"/><g fill="#fff6ca"><circle cx="337" cy="208" r="8"/><circle cx="410" cy="246" r="8"/><circle cx="366" cy="294" r="8"/></g><path d="M0 367q210-65 400 0t360 0" fill="none" stroke="#fff7df" stroke-width="18" opacity=".5"/>'
    : subject==='yoga' || subject==='baile' || subject==='deporte' ? '<circle cx="380" cy="125" r="40" fill="'+dark+'"/><path d="M380 165v110M380 205l-104 34m104-34 104-64M380 275l-96 88m96-88 110 75" stroke="'+dark+'" stroke-width="35" stroke-linecap="round" fill="none"/><path d="M145 380Q380 345 620 380" stroke="#fff9ee" stroke-width="24" fill="none" opacity=".66"/>'
    : subject==='gastronomia' ? '<ellipse cx="380" cy="291" rx="226" ry="92" fill="#fff7e5"/><ellipse cx="380" cy="287" rx="179" ry="63" fill="'+mid+'"/><path d="M320 135Q295 203 338 243M380 107Q356 186 393 242M445 135Q425 206 451 236" fill="none" stroke="'+dark+'" stroke-width="14" stroke-linecap="round"/><circle cx="380" cy="285" r="45" fill="#f3d09d"/>'
    : subject==='feria' ? '<path d="M160 180L380 90 600 180Z" fill="'+dark+'"/><path d="M180 190h400v205H180Z" fill="#fff5e0"/><path d="M180 190h400v55H180Z" fill="'+mid+'"/><path d="M180 245h400" stroke="'+dark+'" stroke-width="9"/><rect x="250" y="286" width="95" height="90" rx="12" fill="'+light+'"/><rect x="417" y="286" width="95" height="90" rx="12" fill="'+light+'"/>'
    : subject==='cine' ? '<rect x="150" y="100" width="460" height="270" rx="25" fill="'+dark+'"/><rect x="186" y="145" width="388" height="172" rx="8" fill="#f8e5be"/><path d="M305 172l160 62-160 62Z" fill="'+mid+'"/><path d="M160 115h440" stroke="'+light+'" stroke-width="12" stroke-dasharray="30 15"/>'
    : subject==='teatro' ? '<path d="M110 100Q255 165 260 360H100Z M650 100Q505 165 500 360H660Z" fill="'+dark+'"/><ellipse cx="380" cy="280" rx="150" ry="90" fill="'+mid+'"/><path d="M320 235h120M335 290q45 37 90 0" stroke="#fff8e4" stroke-width="17" stroke-linecap="round" fill="none"/>'
    : '<path d="M155 370V185L380 72 605 185V370Z" fill="'+dark+'"/><path d="M200 225h360v145H200Z" fill="#fff4dd"/><path d="M250 252v118m110-118v118m110-118v118" stroke="'+mid+'" stroke-width="26"/><path d="M145 376h470" stroke="'+dark+'" stroke-width="22"/>';
  const svg='<svg xmlns="http://www.w3.org/2000/svg" width="760" height="440" viewBox="0 0 760 440" role="img" aria-label="'+margaritaSvgEsc(subject)+'"><defs><linearGradient id="bg" x2="1" y2="1"><stop stop-color="'+light+'"/><stop offset="1" stop-color="'+mid+'"/></linearGradient></defs><rect width="760" height="440" fill="url(#bg)"/><circle cx="'+sunX+'" cy="'+sunY+'" r="66" fill="#fff9e3" opacity=".45"/><circle cx="'+x1+'" cy="395" r="60" fill="#fff" opacity=".06"/><circle cx="'+x2+'" cy="110" r="88" fill="'+dark+'" opacity=".08"/>'+shapes+'<path d="M0 407Q200 394 410 409T760 407V440H0Z" fill="'+dark+'" opacity=".18"/><text x="27" y="416" fill="#fff" font-family="sans-serif" font-size="16" font-weight="700" letter-spacing="3">MARGARITA · MUÉVETE.HOY</text></svg>';
  return 'data:image/svg+xml;charset=UTF-8,'+encodeURIComponent(svg);
}
const margaritaWithIndividualImages = (plan,index) => {
  const filename=margaritaLocationPhotos[plan.id];
  if(filename) return {
    ...plan,
    imagen:'https://commons.wikimedia.org/wiki/Special:FilePath/'+encodeURIComponent(filename)+'?width=900',
    creditoImagen:'Fotografía real del lugar · Wikimedia Commons. Consulta autor y licencia en la ficha original del archivo.'
  };
  return {...plan, imagen:margaritaEditorialImage(plan,index),
    creditoImagen:'Ilustración editorial exclusiva del plan · No es fotografía oficial del evento ni del lugar.'};
};

const localAgenda = new Map([
  ['valencia', valenciaEvents],
  ['maracaibo', maracaiboEvents],
  ['lecheria', lecheriaPlans],
  ['barquisimeto', barquisimetoEvents],
  ['maracay', maracayPlans],
  ['margarita', [...margaritaEvents, ...margaritaAdditionalEvents, ...margaritaNewEvents, ...margaritaRecurring, ...margaritaPermanentPlans].map(margaritaWithIndividualImages)]
]).get(document.documentElement.dataset.mueveteCity);
function editorialLocationMatches(selected, activity, zones) {
  if (!selected) return true;
  if (activity.municipio) {
    return selected === limpio(activity.municipio) ||
      (activity.zona && selected === limpio(activity.municipio + ' · ' + activity.zona));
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
function renderResults(plans) {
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
  salida.replaceChildren();estado.textContent='Buscando planes…';
  const zona=limpio(document.getElementById('zona').value),categoria=categorySelect.value;
  for (const button of categoryShortcuts) button.setAttribute('aria-pressed', String(button.dataset.category === categoria));
  updateQuickFilters();
  const soloGratis = freeFilter.getAttribute('aria-pressed') === 'true';
  const soloFavoritos = favoriteToggle.getAttribute('aria-pressed') === 'true';
  const filtrado=!!(zona||categoria||period.value||soloGratis||soloFavoritos);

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
      if (soloFavoritos && !favoriteIds.has(id)) continue;
      if (soloGratis && !esEntradaLibre(a.etiqueta)) continue;
      if (!matchesCategory(categoria, a.categoria)) continue;
      if (!editorialLocationMatches(zona,a,zonasActivas)) continue;
      const dias=a.dias.filter(d=>d>=startDate && (!fechas.length||fechas.includes(d))).sort();
      if((localAgenda||fechas.length)&&!dias.length)continue;
      planes.push({id,category:a.categoria,free:esEntradaLibre(a.etiqueta),dates:dias,fecha:dias[0]||a.desde,permanent:!!a.permanente,card:homeCard(ficha({...a, horario: /\b(?:ene|feb|marz?|abr|may|jun|jul|ago|sep|oct|nov|dic)\w*\b/i.test(a.horario || "") ? a.horario : [editorialDate(dias[0] || a.desde), a.horario].filter(Boolean).join(" · ")},referenceCards.get(a.imagen)), id)});
    }
    for(const a of value(anuncios)){
      const id = 'anuncio:' + a.id;
      if (soloFavoritos && !favoriteIds.has(id)) continue;
      if (soloGratis && Number(a.precio) !== 0) continue;
      const fecha=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Caracas'}).format(new Date(a.fecha_inicio));
      if(!matchesCategory(categoria, a.categoria) || (zona && ![limpio(a.municipio),limpio(a.zona)].includes(zona)) || fechas.length&&!fechas.includes(fecha))continue;
      planes.push({id,category:a.categoria,free:a.precio!=null&&Number(a.precio)===0,fecha,card:homeCard(eventCard(a,'market/#actividad/'+a.id), id, a.descripcion)});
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
        const details=card.querySelector('details');if(details)details.append(crear('p',a.modalidad==='externa'?'Venta externa. Muévete.hoy no gestiona esta compra.':'Actividad informativa. Consulta las condiciones con el organizador.'));
        planes.push({id,category:a.categoria,free:a.modalidad==='gratis',fecha:a.desde,end:a.hasta,card:homeCard(card,id)});
      }catch{}
    }
    planes.sort((a,b)=>a.permanent===b.permanent?a.fecha.localeCompare(b.fecha):a.permanent?1:-1);
    renderResults(planes);
    estado.textContent = planes.length ? (filtrado ? planes.length + (planes.length === 1 ? ' plan encontrado.' : ' planes encontrados.') : '') : soloFavoritos ? 'No hay favoritos que coincidan con estos filtros.' : 'No encontramos planes. Prueba con otra zona, fecha o categoría.';

    if(desplazar)(planes.length ? salida : estado).scrollIntoView({block:'start'});
  }catch{if(version===consulta)estado.textContent='No pudimos cargar los planes. Vuelve a intentarlo.';}
};
favoriteToggle.addEventListener('click', () => {
  favoriteToggle.setAttribute('aria-pressed', String(favoriteToggle.getAttribute('aria-pressed') !== 'true'));
  buscar(true);
});
form.onsubmit=e=>{e.preventDefault();buscar(true)};
document.getElementById('ver-todos-eventos')?.addEventListener('click',()=>{
  form.reset(); document.getElementById('dia-label').hidden=true; day.required=false; day.value=startDate;
  favoriteToggle.setAttribute('aria-pressed','false'); freeFilter.setAttribute('aria-pressed','false'); buscar(true);
});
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

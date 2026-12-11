import {readHomeFavorites,writeHomeFavorite} from './home-favorites.js';
import {attachPoster,prepareUploadedCover,readDraft,saveDraft,deleteDraft} from './organizer-tools.js?v=20261211-portada-16-10';
import {attachAssistant,attachKit,renderPerformance} from './impulsa.js?v=20261210-organizer';
import {direccionEditorial} from './ubicacion.js';
import {eventCard} from './event-card.js';
import {esEntradaLibre} from './entrada.js';
import {db,value,money,date,localTime} from './client.js';

const initialAuthHash = new URLSearchParams(location.hash.slice(1));
const initialAuthQuery = new URLSearchParams(location.search);
const embeddedAccess = window.parent!==window && initialAuthQuery.get('embed')==='1';
function homeAuthMessage(type,payload={}) {
  if(embeddedAccess)window.parent.postMessage({channel:'muevete-home-auth',type,...payload},location.origin);
}
const authReturnType = initialAuthHash.get('type');
const signupReturn = authReturnType === 'signup';
const inviteReturn = authReturnType === 'invite';
const emailChangeReturn = authReturnType === 'email_change';
const magicReturn = authReturnType === 'magiclink' || authReturnType === 'magic_link';
const authArrivalError = initialAuthHash.get('error_code') || initialAuthQuery.get('error_code') || initialAuthHash.get('error') || initialAuthQuery.get('error');
const authErrorMessage = code => ['otp_expired','flow_state_expired','flow_state_not_found'].includes(code)
  ? 'Este enlace ha caducado o ya fue utilizado. Solicita un nuevo correo desde el acceso a tu cuenta.'
  : 'No se pudo completar el acceso. Inténtalo de nuevo o solicita un nuevo enlace.';
const validReturn = value => typeof value === 'string' && /^#(?:cuenta|organizador(?:\/(?:reservas|ingresos))?|publicar(?:\/(?:nuevo|[a-f0-9-]{36}))?|actividad\/[a-f0-9-]{36})$/i.test(value);
const $ = id => document.getElementById(id);
const ui = ['buscar','actividad','clave','cuenta','organizador','publicar','admin'];
const filters = $('filters'), listing = $('listing'), profile = $('profile');
const promotionAssistant=attachAssistant(listing);
const messages = {
  invalid_credentials:'Revisa el correo y la contraseña.',
  user_already_exists:'Si ya tienes una cuenta, inicia sesión o recupera tu contraseña.',
  email_exists:'Si ya tienes una cuenta, inicia sesión o recupera tu contraseña.',
  over_request_rate_limit:'Espera unos minutos antes de volver a intentarlo.',
  email_not_confirmed:'Confirma tu correo antes de entrar o solicita un nuevo enlace.',
  over_email_send_rate_limit:'Espera unos minutos antes de pedir otro correo.',
  email_address_not_authorized:'El envío de correos a esta dirección aún no está habilitado.',
  weak_password:'Elige una contraseña más segura.',
  signup_disabled:'El registro está temporalmente cerrado.',
  refresh_token_not_found:'Tu sesión ha caducado. Inicia sesión de nuevo.',
  refresh_token_already_used:'Tu sesión ha caducado. Inicia sesión de nuevo.',
  session_not_found:'Tu sesión ha caducado. Inicia sesión de nuevo.',
  otp_expired:'Este enlace ha caducado. Solicita uno nuevo.',
  same_password:'Elige una contraseña distinta de la anterior.',
  reauthentication_needed:'Por seguridad, solicita un código de verificación antes de cambiar tu contraseña.',
  reauthentication_not_valid:'El código de seguridad no es válido o ha caducado. Solicita uno nuevo.',
  email_change_not_confirmed:'Confirma el cambio de correo desde los mensajes recibidos.'
};
let session, person, admin, categories = [], zones = [], edit, offset = 0, searchVersion = 0, routeVersion = 0;
let next = '#cuenta', publicView = '#buscar', accessIntent = '';
let accessMode = 'cliente', accessChoiceAllowed = true;
let profileTarget = '';
const access = $('acceso');
const accessEmail = $('access-email').elements.email;
const accessForms = ['login', 'register', 'recover'];
const selected = form => Object.fromEntries(new FormData(form));
const quote = (a,n = 1) => a.precio ? money(a.precio * n,a.moneda) : 'Gratis';
const notify = t => { $(access.open ? 'access-notice' : 'notice').textContent = t; };
const feedback = e => notify(messages[e.code] || (e.code === 'P0001' ? e.message : e instanceof Error && !e.code && !e.status ? e.message : 'No se pudo completar la operación. Inténtalo de nuevo.'));
const get = async result => value(await result);
function el(tag, text, cls) {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  if (cls) node.className = cls;
  return node;
}
function link(text,href,cls='button') {
  const a = el('a',text,cls);
  a.href = href;
  return a;
}
function action(text,fn) {
  const b = el('button',text);
  b.type = 'button';
  b.onclick = async () => { b.disabled = true; try { await fn(); } catch(e) { feedback(e); } finally { b.disabled = false; } };
  return b;
}
function submit(form,fn) {
  let submitting = false;
  form.onsubmit = async event => {
    event.preventDefault();
    const b = event.submitter;
    if (submitting || b?.disabled) return;
    submitting = true;
    if (b) b.disabled = true;
    try { await fn(selected(form), b); } catch(e) { feedback(e); } finally { submitting = false; if(b) b.disabled = false; }
  };
}
function setOptions(select, choices, empty) {
  const current = select.value;
  select.replaceChildren(...(empty ? [new Option(empty,'')] : []),...choices.map(x=>new Option(x,x)));
  if (choices.includes(current)) select.value = current;
}
const normalize = input => String(input || '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
const activity = id => '#actividad/'+id;
function sign(view,intent='') {
  next = view;
  accessIntent = intent;
  accessChoiceAllowed = view === '#cuenta' && !intent;
  accessMode = (view.startsWith('#publicar') || view.startsWith('#organizador')) ? 'organizador' : 'cliente';
  location.hash = '#acceso';
}
const accessRoleButtons = [...document.querySelectorAll('#access-role [data-access-mode]')];
function renderAccessMode() {
  for (const button of accessRoleButtons) button.setAttribute('aria-pressed', String(button.dataset.accessMode === accessMode));
  $('access-role-continue').textContent = 'Continuar como ' + accessMode;
  $('access-mode-summary').textContent = accessMode === 'organizador' ? 'Modo organizador' : 'Modo cliente';
  $('access-change-mode').hidden = !accessChoiceAllowed;
}
for (const button of accessRoleButtons) button.onclick = () => {
  if (!accessChoiceAllowed) return;
  accessMode = button.dataset.accessMode === 'organizador' ? 'organizador' : 'cliente';
  renderAccessMode();
};
$('access-role-continue').onclick = () => {
  if (!accessChoiceAllowed) return;
  next = accessMode === 'organizador' ? '#publicar' : '#cuenta';
  accessStep('start');
};
$('access-change-mode').onclick = () => {
  if (accessChoiceAllowed) accessStep('role');
};
function accessTitle() {
  return accessIntent === 'reserve' ? 'Entra para reservar'
    : accessIntent === 'favorite' ? 'Entra para guardar tu favorito'
    : next.startsWith('#publicar') ? 'Entra para publicar tu experiencia'
    : 'Entra en Muévete.hoy';
}
function accessStep(step) {
  const start = step === 'start', choose = step === 'role';
  renderAccessMode();
  $('access-role').hidden = !choose;
  $('access-confirm').hidden = step !== 'confirm';
  $('access-start').hidden = !start;
  $('access-email-summary').hidden = start || choose;
  $('access-email-value').textContent = accessEmail.value.trim();
  for (const id of accessForms) $(id).hidden = id !== step;
  $('access-title').textContent = ({
    role:'¡Bienvenido!',
    login:'Inicia sesión',
    register:'Crea tu cuenta gratis',
    confirm:'Revisa tu correo',
    recover:'Recupera tu contraseña'
  })[step] || accessTitle();
  $('access-description').textContent = ({
    role:'¿Qué te gustaría hacer en Muévete.hoy?',
    login:'Ingresa tu contraseña para continuar.',
    register:accessMode === 'organizador' ? 'Crea tu cuenta gratis. Después completa tu perfil de organizador para publicar.' : 'Crea tu cuenta gratis para guardar tus planes y reservar actividades.',
    confirm:'Si necesitas activar tu cuenta, recibirás un enlace de confirmación. Revisa también el correo no deseado. Si ya confirmaste tu cuenta, inicia sesión o recupera tu contraseña.',
    recover:'Te enviaremos un enlace para elegir una nueva contraseña.'
  })[step] || 'Inicia sesión o crea una cuenta gratis para continuar.';
  $('access-notice').textContent = '';
  if (!access.open) return;
  const focus = {
    role:accessRoleButtons.find(button => button.dataset.accessMode === accessMode),
    start:accessEmail,
    login:$('login').elements.password,
    register:$('register').elements.nombre,
    recover:$('recover').querySelector('button'),
    confirm:$('confirm-login')
  };
  focus[step]?.focus();
}
function showAccess() {
  if (!access.open) {
    for (const id of accessForms) $(id).reset();
    const step = accessChoiceAllowed ? 'role' : 'start';
    accessStep(step);
    if(embeddedAccess)access.show();else access.showModal();
    if (step === 'role') accessRoleButtons.find(button => button.dataset.accessMode === accessMode)?.focus();
    else accessEmail.focus();
  }
}
function dismissAccess() {
  if(embeddedAccess){homeAuthMessage('close');return;}
  location.hash = publicView;
}
$('close-access').onclick = dismissAccess;
access.oncancel = event => { event.preventDefault(); dismissAccess(); };
function continueWithEmail(step,email=accessEmail.value) {
  $('login').elements.email.value = email.trim();
  $('register').elements.email.value = email.trim();
  accessStep(step);
}
submit($('access-email'), ({email}) => continueWithEmail('login',email));
$('access-create').onclick = () => {
  if (accessEmail.reportValidity()) continueWithEmail('register');
};
$('change-email').onclick = () => {
  $('login').elements.password.value = '';
  $('register').elements.password.value = '';
  accessStep('start');
};
$('show-register').onclick = () => accessStep('register');
$('show-recover').onclick = () => accessStep('recover');
$('confirm-login').onclick = () => accessStep('login');
$('confirm-recover').onclick = () => accessStep('recover');
let lastConfirmationRequest = 0;
async function resendConfirmation(event) {
  const button = event.currentTarget;
  const email = accessEmail.value.trim();
  if (!email || !accessEmail.checkValidity()) { accessStep('start'); return; }
  if (Date.now() - lastConfirmationRequest < 60000) { notify('Espera al menos un minuto antes de solicitar otro correo.'); return; }
  button.disabled = true;
  lastConfirmationRequest = Date.now();
  try {
    rememberReturn();
    await get(db.auth.resend({type:'signup',email,options:{emailRedirectTo:callback()}}));
    notify('Si tu cuenta aún necesita confirmación, recibirás un nuevo enlace. Revisa el correo no deseado. Si ya está activa, inicia sesión o recupera tu contraseña.');
  } catch(error) {
    if (['user_not_found','user_already_exists','email_exists','email_already_confirmed'].includes(error?.code)) {
      notify('Si tu cuenta aún necesita confirmación, recibirás un nuevo enlace. Si ya está activa, inicia sesión o recupera tu contraseña.');
    } else feedback(error);
  } finally { button.disabled = false; }
}
$('login-resend').onclick = resendConfirmation;
$('confirm-resend').onclick = resendConfirmation;
$('register-back').onclick = $('recover-back').onclick = () => accessStep('login');
function populate(form, all) {
  const f = form.elements;
  setOptions(f.categoria,categories.filter(x=>x.activa).map(x=>x.nombre),all?'Todas':'Selecciona');
  setOptions(f.municipio,[...new Set(zones.filter(x=>x.activa).map(x=>x.municipio))],all?'Todos':'Selecciona');
  const update = () => setOptions(f.zona,zones.filter(x=>x.activa && (!f.municipio.value || x.municipio===f.municipio.value)).map(x=>x.nombre).filter((x,i,a)=>a.indexOf(x)===i),all?'Todas':'Selecciona');
  f.municipio.onchange = update; update();
}
async function metadata() {
  [categories,zones] = await Promise.all([get(db.from('categorias').select('*').order('nombre')),get(db.from('zonas').select('*').order('nombre'))]);
  populate(filters,true); populate(listing,false);
}
async function refreshAccount() {
  [person,admin] = session ? await Promise.all([
    get(db.from('perfiles').select('*').eq('id',session.user.id).maybeSingle()),get(db.rpc('es_admin'))
  ]) : [null,false];
  $('admin-link').hidden = !admin;
}
async function photo(path, where) {
  if (!path) return;
  const image = el('img');
  image.alt = '';
  image.loading = 'lazy';
  const {data} = await db.storage.from('anuncios').createSignedUrl(path,300);
  if (data?.signedUrl) { image.src = data.signedUrl; where.append(image); }
}
function card(a,available) {
  return eventCard(a,activity(a.id),available);
}
const searchFields = 'id,titulo,descripcion,organizador,categoria,municipio,zona,direccion,fecha_inicio,precio,moneda,imagenes';
async function agendaEditorial(f) {
  if (f.precio === 'pago' || f.libres) return [];
  const hoy = new Intl.DateTimeFormat('sv-SE', {timeZone:'America/Caracas'}).format(new Date());
  const data = await get(db.from('agenda_editorial').select('*').eq('publicada',true)
    .gte('hasta',hoy).order('desde').order('titulo'));
  const categorias = {Literatura:'Lectura',Exposición:'Artes y cultura',Teatro:'Artes y cultura',Feria:'Ferias y mercados',Mercado:'Ferias y mercados',Bazar:'Ferias y mercados','Visita guiada':'Turismo',Excursión:'Turismo'};
  return data.filter(a => {
    if ((f.precio === 'gratis' || f.max !== '') && !esEntradaLibre(a.etiqueta)) return false;
    if (f.categoria && ![a.categoria,categorias[a.categoria]].includes(f.categoria)) return false;
    const lugar = normalize(a.lugar);
    if ([f.zona,f.municipio].some(z => z && !lugar.includes(normalize(z)))) return false;
    if (f.dia && (f.dia < hoy || !a.dias.includes(f.dia))) return false;
    if (!f.dia && filters.dataset.weekend === '1') {
      const weekday = new Date(hoy+'T12:00:00Z').getUTCDay();
      const fin = new Date(Date.parse(hoy+'T12:00:00Z') + ((7-weekday)%7)*86400000).toISOString().slice(0,10);
      if (!a.dias.some(d => d>=hoy && d<=fin && [0,5,6].includes(new Date(d+'T12:00:00Z').getUTCDay()))) return false;
    }
    return normalize([a.titulo,a.categoria,a.lugar,a.descripcion].join(' ')).includes(normalize(f.q));
  });
}
function fichaEditorial(a) {
  const item=el('article',null,'agenda-card'), cover=el('div',null,'agenda-cover');
  const img=el('img'); img.src='../'+a.imagen; img.alt=''; img.loading='lazy';
  cover.append(img,el('span',a.categoria,'agenda-category'));
  const body=el('div',null,'agenda-body'), details=el('details');
  details.append(el('summary','Más información'),el('p',a.descripcion),link('Consultar la fuente del evento',a.fuente));
  body.append(el('p',a.horario,'agenda-date'),el('p',direccionEditorial(a.lugar,zones),'agenda-place'),el('h3',a.titulo),el('strong',a.etiqueta,'agenda-price'),details);
  item.append(cover,body);
  return item;
}
async function search(reset = true) {
  const turn = ++searchVersion;
  if (reset) {offset = 0;$('more').hidden=true;}
  const out = $('results'), f = selected(filters), rows = [];
  if (reset) out.replaceChildren(el('p','Buscando actividades…'));
  let hasMore = true;
  while (rows.length < 18 && hasMore) {
    const start = offset;
    const end = start + 47;
    let q = db.from('anuncios').select(searchFields).eq('estado','publicado').gt('fecha_inicio',new Date().toISOString()).order('fecha_inicio').order('id').range(start,end);
    for (const key of ['categoria','municipio','zona']) if (f[key]) q = q.eq(key,f[key]);
    if (f.dia) {
      const lo = new Date(f.dia+'T00:00:00-04:00');
      q = q.gte('fecha_inicio',lo.toISOString()).lt('fecha_inicio',new Date(+lo+86400000).toISOString());
    }
    if(filters.dataset.weekend==='1'&&!f.dia){const today=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Caracas',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());const d=new Date(today+'T00:00:00-04:00'),weekday=new Date(today+'T12:00:00Z').getUTCDay();if(Number.isFinite(+d)){const begin=weekday===0||weekday===6?0:5-weekday;const end=(7-weekday)%7+1;q=q.gte('fecha_inicio',new Date(+d+begin*86400000).toISOString()).lt('fecha_inicio',new Date(+d+end*86400000).toISOString());}}
    if (f.precio==='gratis') q=q.eq('precio',0);
    if (f.precio==='pago') q=q.gt('precio',0);
    if (f.max!=='') q=q.or('precio.eq.0,and(moneda.eq.'+f.moneda+',precio.lte.'+Number(f.max)+')');
    const data = await get(q);
    const availability = data.length ? await get(db.rpc('cupos_disponibles',{ids:data.map(x=>x.id)})) : [];
    if (turn !== searchVersion) return;
    const counts = new Map(availability.map(x=>[x.anuncio,x.libres]));
    for (const a of data) {
      if (normalize([a.titulo,a.descripcion,a.categoria,a.municipio,a.zona].join(' ')).includes(normalize(f.q))
       && (!f.libres || counts.get(a.id)>0)) rows.push([a,counts.get(a.id) ?? 0]);
    }
    offset = start + data.length;
    hasMore = data.length === 48;
  }
  const editoriales = reset ? await agendaEditorial(f) : [];
  if (turn !== searchVersion) return;
  if(reset) out.replaceChildren();
  for (const evento of editoriales) out.append(fichaEditorial(evento));
  for (const [a,n] of rows) out.append(card(a,n));
  if (!out.children.length) out.append(el('p','No encontramos actividades. Prueba con otra fecha, zona o categoría, o limpia los filtros.'));
  $('more').hidden = !hasMore;
}
submit(filters,()=>search());
filters.onreset = ()=>setTimeout(()=>{delete filters.dataset.weekend;filters.elements.municipio.onchange();search().catch(feedback)},0);
$('more').onclick = async () => {
  $('more').disabled = true;
  try { await search(false); } catch(e) { feedback(e); } finally { $('more').disabled = false; }
};
async function detail(id,version) {
  const root = $('actividad');
  root.replaceChildren(el('p','Cargando actividad…'));
  if (!/^[0-9a-f-]{36}$/i.test(id)) return root.replaceChildren(el('p','Actividad no disponible.'));
  const a = await get(db.from('anuncios').select('*').eq('id',id).maybeSingle());
  if (version !== routeVersion) return;
  if (!a || a.estado!=='publicado') return root.replaceChildren(el('p','Actividad no disponible.'),link('Volver a experiencias','#buscar'));
  const [available,favorite] = await Promise.all([
    get(db.rpc('cupos_disponibles',{ids:[a.id]})),
    session && person ? get(db.from('favoritos').select('anuncio_id').eq('usuario_id',session.user.id).eq('anuncio_id',a.id).maybeSingle()) : null
  ]);
  if (version !== routeVersion) return;
  const n = available[0]?.libres ?? 0, photos = el('div',null,'photos');
  for (const path of a.imagenes) void photo(path,photos);
  const localFavoriteId = 'anuncio:'+id;
  const localFavorite = readHomeFavorites().has(localFavoriteId);
  const save = action(favorite || localFavorite?'Quitar de favoritos':'Guardar en favoritos',async()=>{
    if (!session) return sign(activity(id),'favorite');
    if (!person) return editProfileFor(activity(id));
    if (favorite || localFavorite) {
      if (favorite) await get(db.from('favoritos').delete().eq('usuario_id',session.user.id).eq('anuncio_id',id));
      if (localFavorite) writeHomeFavorite(localFavoriteId,false);
    } else await get(db.from('favoritos').insert({usuario_id:session.user.id,anuncio_id:id}));
    await detail(id,routeVersion);
  });
  root.replaceChildren(link('Volver a experiencias','#buscar',''),el('h1',a.titulo),photos,el('p',a.descripcion),
    el('p','Organiza '+(a.organizador||'el anunciante')),el('p',[a.municipio,a.zona,a.direccion].filter(Boolean).join(' · ')),
    el('p',date(a.fecha_inicio)+' · Hora de Caracas'),el('strong',quote(a)+' por persona'),el('p',n+' cupos disponibles'),
    el('p',a.condiciones),el('p',Number(a.precio)>0?'El pago en línea todavía no está disponible.':'Actividad gratuita con reserva.'),save);
  if (Number(a.precio)>0 || a.anunciante_id===session?.user.id || !n || Date.parse(a.fecha_inicio)<=Date.now()) return;
  if (!session) {
    root.append(action('Entrar para reservar',()=>sign(activity(id),'reserve')));
    return;
  }
  const form = el('form',null,'compact'), label = el('label','Número de participantes'), qty = el('input');
  Object.assign(qty,{type:'number',name:'qty',min:'1',max:String(Math.min(n,100)),value:'1',required:true});
  const total = el('output','Total: '+quote(a)), button = el('button','Reservar gratis');
  qty.oninput = ()=>{total.textContent='Total: '+quote(a,Number(qty.value))};
  label.append(qty);form.append(label,total,button);root.append(form);
  submit(form,async({qty:count})=>{
    if (!session) return sign(activity(id),'reserve');
    if (!person) return editProfileFor(activity(id));
    await get(db.rpc('pedir_reserva',{actividad:id,plazas:Number(count)}));
    location.hash='#cuenta';notify('Consulta tu reserva en Mi cuenta.');
  });
}
function editProfileFor(target) {
  profileTarget=target;next=target;location.hash='#cuenta';$('profile-details').open=true;
  notify(target.startsWith('#publicar') ? 'Completa tu perfil de organizador. Elige particular o empresa y guarda el perfil para continuar.' : 'Completa tu perfil para continuar.');
}
function row(root,title,description) {
  const box=el('article',null,'row');
  box.append(el('h3',title),el('p',description));root.append(box);return box;
}
function empty(root,text) {if(!root.children.length) root.append(el('p',text));}
function booking(root,r,host) {
  const a=r.anuncio, box=row(root,a?.titulo||'Actividad',date(a?.fecha_inicio)+' · '+r.cantidad+' plaza(s) · '+r.estado);
  if(r.total!==null)box.append(el('p',(Number(r.total)===0?'Gratis':money(r.total,r.moneda))+' · '+(r.pagada?'Pago recibido':Number(r.total)===0?'Sin cobro':'Pago por coordinar')));
  if(host && r.contacto) box.append(el('p','Correo del cliente: '+r.contacto));
  if(!host&&a?.whatsapp&&r.estado==='confirmada')box.append(el('p',a.instrucciones),link('Contactar por WhatsApp','https://wa.me/'+a.whatsapp.replace('+','')));
  if (!host && r.estado === 'confirmada' && (!a?.fecha_inicio || Date.parse(a.fecha_inicio) > Date.now())) {
    const details = el('details',null,'booking-details');
    details.append(el('summary','Entrada'));
    if (r.id) details.append(el('small','Referencia de reserva: '+r.id));
    details.append(el('p','El código QR todavía no está disponible para esta reserva.'));
    box.append(details);
  }
  const actions=el('div',null,'buttons');box.append(actions);
  function change(name,status) {actions.append(action(name,async()=>{await get(db.rpc('gestionar_reserva',{reserva:r.id,accion:status}));notify('Reserva actualizada.');await (host ? organizerDashboard('reservas',routeVersion) : dashboard(routeVersion))}));}
  if(host&&r.estado==='pendiente'){if(r.total!=null && Number(r.total)===0)change('Confirmar','confirmada');change('Rechazar','rechazada')}
  if(host&&r.estado==='confirmada'&&(r.pagada||(r.total!=null&&Number(r.total)===0)))change('Marcar completada','completada');
  if(host&&r.pagada&&Number(r.total)>0)box.append(el('p','Comisión de Muévete.hoy: '+money(Number(r.total)*.15,r.moneda)));
  if (!host && Number(r.total) > 0) {
    actions.append(action('Ver pago', () => {
      selectAccountTab($('account-tab-pagos'));
      ($('account-payment-'+r.id) || $('account-panel-pagos')).focus();
    }));
  }
  if(!host&&['confirmada','pendiente'].includes(r.estado)&&!r.pagada)change('Cancelar','cancelada');
}
const accountTabs = [...document.querySelectorAll('.account-tabs [role="tab"]')];
function selectAccountTab(selected) {
  for (const tab of accountTabs) {
    const active = tab === selected;
    tab.setAttribute('aria-selected', String(active));
    tab.tabIndex = active ? 0 : -1;
    $(tab.getAttribute('aria-controls')).hidden = !active;
  }
}
for (const [index, tab] of accountTabs.entries()) {
  tab.addEventListener('click', () => selectAccountTab(tab));
  tab.addEventListener('keydown', event => {
    const last = accountTabs.length - 1;
    const target = {
      ArrowLeft: index === 0 ? last : index - 1,
      ArrowRight: index === last ? 0 : index + 1,
      Home: 0,
      End: last
    }[event.key];
    if (target === undefined) return;
    event.preventDefault();
    selectAccountTab(accountTabs[target]);
    accountTabs[target].focus();
  });
}
function paymentBreakdown(total, currency) {
  const cents = Math.round(Number(total) * 100);
  const commission = Math.round(cents * 15 / 100);
  const breakdown = el('dl', null, 'customer-breakdown');
  breakdown.append(
    el('dt','Importe para el organizador'), el('dd',money((cents - commission) / 100,currency)),
    el('dt','Comisión de Muévete.hoy (15 %, incluida)'), el('dd',money(commission / 100,currency)),
    el('dt','Total de la reserva'), el('dd',money(cents / 100,currency))
  );
  return breakdown;
}
const demo = $('demo-booking');
const demoTicket = $('demo-ticket');
const demoToggle = $('demo-ticket-toggle');
const demoDialog = $('demo-payment-dialog');
const demoStart = $('demo-start');
const demoPayments = $('demo-payments');
const demoPaymentDescription = demoPayments.querySelector('p');
const demoTicketPriceCents = 2000;
const demoServiceFeePercent = 10;
const demoServiceFeeCents = Math.round(demoTicketPriceCents * demoServiceFeePercent / 100);
const demoFeeLabel = 'Cargo por servicio Muévete.hoy ('+demoServiceFeePercent+' %)';
const demoAmountFormatter = new Intl.NumberFormat('es-VE',{minimumFractionDigits:2,maximumFractionDigits:2});
const demoMoney = cents => demoAmountFormatter.format(cents / 100)+' USD';
function demoBreakdownRows(totalLabel) {
  return [
    ['Precio de la entrada para el organizador',demoTicketPriceCents],
    [demoFeeLabel,demoServiceFeeCents],
    [totalLabel,demoTicketPriceCents + demoServiceFeeCents]
  ];
}
function renderDemoBreakdown(root, totalLabel) {
  root.replaceChildren(...demoBreakdownRows(totalLabel).flatMap(([label, amount]) =>
    [el('dt',label),el('dd',demoMoney(amount))]
  ));
}
const demoPaymentBreakdown = $('demo-payment-breakdown');
function appendDemoBreakdown(container, totalLabel) {
  const breakdown = el('dl',null,'customer-breakdown');
  renderDemoBreakdown(breakdown,totalLabel);
  container.append(breakdown);
}
function toggleDemoTicket(show) {
  demoTicket.hidden = !show;
  demoToggle.setAttribute('aria-expanded', String(show));
  demoToggle.textContent = show ? 'Ocultar entrada QR' : 'Ver entrada QR';
}
function setDemo(active) {
  demo.hidden = !active;
  // The simulator must be discoverable directly from Pagos, even before a demo booking.
  demoPayments.hidden = false;
  demoPaymentDescription.textContent = active ? 'Concierto al aire libre · 1 entrada · Pago de prueba confirmado' : 'Concierto al aire libre · 1 entrada · Simulación sin cargos';
  $('demo-pay').textContent = active ? 'Simular otra compra' : 'Simular pago';
  demoPayments.querySelector('[data-demo-receipt]').hidden = !active;
  renderDemoBreakdown(demoPaymentBreakdown,active ? 'Total pagado (demo)' : 'Total de prueba');
  demoStart.hidden = active;
  demoStart.setAttribute('aria-expanded', String(active));
  if (active) toggleDemoTicket(true);
}
appendDemoBreakdown($('demo-breakdown'),'Total pagado (demo)');
appendDemoBreakdown($('demo-confirm-breakdown'),'Total de prueba');
setDemo(false);
demoStart.onclick = () => { setDemo(true); demoToggle.focus(); };
$('demo-exit').onclick = () => { setDemo(false); demoStart.focus(); };
demoToggle.onclick = () => toggleDemoTicket(demoTicket.hidden);
$('demo-open-payments').onclick = () => {
  selectAccountTab($('account-tab-pagos'));
  $('demo-pay').focus();
};
$('demo-pay').onclick = () => {
  demoDialog.returnValue = '';
  demoDialog.showModal();
};
demoDialog.addEventListener('close', () => {
  if (demoDialog.returnValue !== 'paid') return;
  setDemo(true);
  selectAccountTab($('account-tab-reservas'));
  demoToggle.focus();
  notify('Pago de prueba confirmado.');
});
for (const button of document.querySelectorAll('[data-demo-receipt]')) {
  button.onclick = () => {
    const receipt = new Blob([
      [
        'Muévete.hoy — DEMOSTRACIÓN',
        'Concierto al aire libre · 1 entrada',
        'Referencia: DEMO-001',
        'Método simulado: Pago Móvil',
        ...demoBreakdownRows('Total simulado').map(([label, amount]) => label+': '+demoMoney(amount)),
        'Sin valor fiscal. No acredita un pago real.'
      ].join('\n')
    ], {type:'text/plain;charset=utf-8'});
    const url = URL.createObjectURL(receipt);
    const download = link('Comprobante de prueba',url);
    download.download = 'muevete-comprobante-demo.txt';
    document.body.append(download);
    download.click();
    download.remove();
    setTimeout(() => URL.revokeObjectURL(url),1000);
  };
}
const uuidPattern = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
async function loadHomeFavorites(ids) {
  const found = new Map();
  async function loadRows(prefix, ids, query) {
    for (let index = 0; index < ids.length; index += 40) {
      const result = await query().in('id',ids.slice(index,index+40));
      if (result.error) return;
      for (const activity of result.data) found.set(prefix+activity.id,activity);
    }
  }
  const sources = [
    ['anuncio:',uuidPattern,()=>db.from('anuncios').select('id,titulo,zona,municipio,direccion,categoria,precio,moneda,fecha_inicio,estado,imagenes').eq('estado','publicado')],
    ['editorial:',/^\d+$/,()=>db.from('agenda_editorial').select('id,titulo,lugar,horario,categoria,etiqueta,imagen,fuente').eq('publicada',true)],
    ['externa:',/^(?:\d+|[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})$/i,()=>db.from('actividades_externas').select('id,titulo,lugar,horario,categoria,etiqueta,imagen,fuente').eq('activa',true)]
  ];
  await Promise.all(sources.map(([prefix,pattern,query])=>{
    const values = ids.filter(id=>id.startsWith(prefix)).map(id=>id.slice(prefix.length)).filter(id=>pattern.test(id));
    return values.length ? loadRows(prefix,values,query) : null;
  }));
  const unresolvedEditorial = ids.filter(id=>id.startsWith('editorial:') && !found.has(id));
  if (unresolvedEditorial.length) {
    const {cityAgendas} = await import('./city-agendas.js');
    const unresolved = new Set(unresolvedEditorial);
    for (const [city,activities] of cityAgendas) for (const activity of activities) {
      const id = 'editorial:'+(activity.id ?? activity.imagen);
      if (unresolved.has(id)) found.set(id,{...activity,city});
    }
  }
  return found;
}
function savedActivityCard(activity) {
  const root = el('article',null,'agenda-card');
  const cover = el('div',null,'agenda-cover');
  const body = el('div',null,'agenda-body');
  if (activity.imagen) {
    const src = new URL(activity.imagen,new URL('../',location.href));
    if (src.protocol === 'https:' || src.origin === location.origin) {
      const image = el('img');
      image.src = src.href;
      image.alt = '';
      image.loading = 'lazy';
      cover.append(image);
    }
  }
  if (activity.categoria) cover.append(el('span',activity.categoria,'agenda-category'));
  body.append(el('h3',activity.titulo));
  if (activity.horario) body.append(el('p',activity.horario,'agenda-date'));
  if (activity.lugar) body.append(el('p',activity.lugar,'agenda-place'));
  if (activity.etiqueta) body.append(el('strong',activity.etiqueta,'agenda-price'));
  try {
    const source = new URL(activity.fuente);
    if (source.protocol === 'https:' && !source.username && !source.password) body.append(link('Consultar la fuente',source.href,'agenda-action'));
  } catch {}
  root.append(cover,body);
  return root;
}
async function renderFavorites(user, version, accountFavorites, localIds) {
  const root = $('favorites');
  const savedAccountIds = new Set(accountFavorites.map(f => 'anuncio:'+(f.anuncio_id || f.anuncio?.id)));
  const homeOnly = [...localIds].filter(id=>!savedAccountIds.has(id));
  const home = await loadHomeFavorites(homeOnly).catch(()=>new Map());
  if (version !== routeVersion || session?.user.id !== user) return;
  const items = accountFavorites.map(f=>['anuncio:'+(f.anuncio_id || f.anuncio?.id),f.anuncio,true]);
  items.push(...homeOnly.map(id=>[id,home.get(id),false]));
  root.replaceChildren();
  for (const [id,event,inAccount] of items) {
    const isListing = id.startsWith('anuncio:');
    const box = event
      ? isListing ? event.estado==='publicado' ? card(event) : el('article','Actividad fuera del catálogo','card') : savedActivityCard(event)
      : el('article','Actividad guardada fuera del catálogo','card');
    if (!event && !inAccount) {
      const city = id.match(/^editorial:(valencia|maracaibo|lecheria|barquisimeto|maracay|margarita)(?:-|$)/)?.[1] || 'caracas';
      box.append(el('p','Puedes revisar los favoritos disponibles en la agenda.'),link('Ver favoritos de la agenda','../?ciudad='+city+'&favoritos=1#eventos','button secondary'));
    }
    box.append(action('Quitar de favoritos', async()=>{
      if (inAccount) await get(db.from('favoritos').delete().eq('usuario_id',user).eq('anuncio_id',id.slice(8)));
      if (localIds.has(id)) writeHomeFavorite(id,false);
      await dashboard(routeVersion);
    }));
    root.append(box);
  }
  empty(root,'Todavía no guardaste actividades.');
}
function renderTickets(result) {
  const root = $('digital-tickets');
  root.replaceChildren();
  if (result.error) {
    root.append(el('p','Las entradas digitales todavía no están disponibles en esta versión.'));
    return;
  }
  for (const ticket of result.data) {
    const card = row(root,ticket.evento,[date(ticket.fecha_inicio),ticket.lugar].filter(Boolean).join(' · '));
    card.append(el('p','Entrada gratuita '+ticket.numero+' · '+ticket.titular+' · '+ticket.estado));
    if (ticket.estado !== 'Válida') continue;
    const details = el('details'), summary = el('summary','Mostrar código QR');
    details.append(summary,el('p',ticket.codigo,'ticket-reference'));
    card.append(details);
    details.addEventListener('toggle', () => {
      if (!details.open || details.querySelector('img') || typeof globalThis.qrcode !== 'function') return;
      const code = globalThis.qrcode(0,'M');
      code.addData(ticket.codigo);
      code.make();
      const svg = code.createSvgTag({cellSize:6,margin:24,scalable:true});
      const source = 'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);
      const image = el('img',null,'ticket-code');
      image.src = source;
      image.width = 192;
      image.height = 192;
      image.alt = 'Código QR de la entrada '+ticket.numero;
      const download = link('Descargar código QR',source,'button secondary');
      download.download = 'entrada-'+ticket.codigo+'.svg';
      details.append(image,download);
    });
  }
  empty(root,'Tus entradas aparecerán aquí al confirmar una reserva.');
}
const validation = $('ticket-validation');
submit(validation, async ({evento,codigo}) => {
  const status = $('validation-result');
  status.textContent = '';
  const token = codigo.trim().toLowerCase();
  if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(token)) {
    status.textContent = 'Revisa el código de la entrada.';
    return;
  }
  const {data,error} = await db.rpc('validar_entrada',{evento,codigo:token});
  if (error) {
    status.textContent = error.code === 'P0001' ? error.message : 'No se pudo validar la entrada. Inténtalo de nuevo.';
    return;
  }
  validation.elements.codigo.value = '';
  status.textContent = 'Entrada validada · '+date(data);
});
function setValidationEvents(listings) {
  const select = validation.elements.evento;
  const previous = select.value;
  const active = listings.filter(event => event.estado === 'publicado');
  select.replaceChildren(new Option('Selecciona un evento',''),...active.map(event => new Option(event.titulo,event.id)));
  if (active.some(event => event.id === previous)) select.value = previous;
  validation.querySelector('[type=submit]').disabled = active.length === 0;
  $('scan-ticket').disabled = active.length === 0;
  $('validation-result').textContent = active.length ? '' : 'Publica un evento para poder validar sus entradas.';
}
const camera = $('ticket-camera'), scanner = $('scan-ticket');
let cameraStream;
let scanning = 0;
function stopTicketCamera() {
  scanning++;
  cameraStream?.getTracks().forEach(track=>track.stop());
  cameraStream = null;
  camera.srcObject = null;
  camera.hidden = true;
  scanner.textContent = 'Escanear código QR';
}
scanner.hidden = !(typeof BarcodeDetector === 'function' && navigator.mediaDevices?.getUserMedia);
scanner.onclick = async () => {
  if (cameraStream) { stopTicketCamera(); return; }
  const turn = ++scanning;
  scanner.disabled = true;
  try {
    const detector = new BarcodeDetector({formats:['qr_code']});
    const stream = await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false});
    if (turn !== scanning) { stream.getTracks().forEach(track=>track.stop()); return; }
    cameraStream = stream;
    camera.srcObject = stream;
    camera.hidden = false;
    scanner.textContent = 'Cerrar cámara';
    await camera.play();
    const scan = async () => {
      if (turn !== scanning) return;
      try {
        const [code] = await detector.detect(camera);
        if (turn !== scanning) return;
        if (code && uuidPattern.test(code.rawValue)) {
          validation.elements.codigo.value = code.rawValue;
          stopTicketCamera();
          validation.requestSubmit();
          return;
        }
      } catch {
        if (turn !== scanning) return;
        stopTicketCamera();
        $('validation-result').textContent = 'No se pudo leer el QR. Escribe el código de la entrada.';
        return;
      }
      setTimeout(scan,180);
    };
    void scan();
  } catch {
    if (turn !== scanning) return;
    stopTicketCamera();
    $('validation-result').textContent = 'No pudimos acceder a la cámara. Escribe el código de la entrada.';
  } finally { scanner.disabled = validation.querySelector('[type=submit]').disabled; }
};
$('ticket-validator').addEventListener('toggle',event=>{if (!event.target.open) stopTicketCamera();});
window.addEventListener('pagehide',stopTicketCamera);

async function dashboard(version) {
  if(!session)return sign('#cuenta');
  const user=session.user.id;
  $('organizer-link').hidden = !person || person.tipo === 'cliente';
  $('account-email').textContent=session.user.email||'No disponible';
  fillProfile();
  if (profileTarget) selectAccountTab($('account-tab-perfil'));
  else if (initialAuthQuery.get('favoritos') === '1') selectAccountTab($('account-tab-favoritos'));
  const favorites = db.from('favoritos').select('anuncio_id,anuncio:anuncios(id,titulo,zona,municipio,precio,moneda,fecha_inicio,estado,imagenes)').eq('usuario_id',user).order('creado',{ascending:false});
  const localIds = readHomeFavorites();
  $('favorites').replaceChildren(el('p','Cargando favoritos…'));
  const showFavorites = (async()=>{
    const result = await favorites;
    await renderFavorites(user,version,result.data || [],localIds);
    if (result.error && version === routeVersion && session?.user.id === user) {
      $('favorites').prepend(el('p','No pudimos cargar los favoritos de tu cuenta. Inténtalo de nuevo.'));
    }
  })();
  const [bookings,tickets] = await Promise.all([get(db.rpc('minhas_reservas')),db.rpc('mis_entradas'),showFavorites]);
  if(version!==routeVersion||session?.user.id!==user)return;
  renderTickets(tickets);
  for(const key of ['upcoming','history','account-payments'])$(key).replaceChildren();
  for(const r of bookings){
    if(r.cliente_id===user){
      const current=['pendiente','confirmada'].includes(r.estado)&&(!r.anuncio?.fecha_inicio||Date.parse(r.anuncio.fecha_inicio)>Date.now());
      booking($(current?'upcoming':'history'),r,false);
      if (Number(r.total) > 0) {
        const status = r.pagada ? 'Pago registrado' :
          ['rechazada','cancelada'].includes(r.estado) ? 'Sin pago registrado' : 'Pendiente de pago';
        const payment = row($('account-payments'),r.anuncio?.titulo || 'Actividad',
          [date(r.anuncio?.fecha_inicio),status].join(' · '));
        payment.tabIndex = -1;
        if (r.id) {
          payment.id = 'account-payment-'+r.id;
          payment.append(el('small','Referencia de reserva: '+r.id));
        }
        payment.append(paymentBreakdown(r.total,r.moneda));
      }
    }
  }
  for(const [key,txt] of [['upcoming','Todavía no tienes reservas próximas.'],['history','Todavía no hay reservas en el historial.']]) empty($(key),txt);

  empty($('account-payments'),'Todavía no tienes pagos registrados.');
  const avisos=$('notificaciones');
  const mensajes=await get(db.from('notificaciones').select('id,mensaje,creada,leida').eq('usuario_id',user).order('id',{ascending:false}).limit(50));
  if(version!==routeVersion||session?.user.id!==user)return;
  avisos.replaceChildren();
  for(const aviso of mensajes){
    const bloque=row(avisos,aviso.mensaje,date(aviso.creada));
    if(!aviso.leida)bloque.append(action('Marcar como leída',async()=>{
      await get(db.from('notificaciones').update({leida:true}).eq('id',aviso.id).select('id').single());
      await dashboard(routeVersion);
    }));
  }
  empty(avisos,'Todavía no tienes notificaciones.');

}
const organizerViews = ['eventos','reservas','ingresos'];
const eventFilters = [...$('event-filters').querySelectorAll('button')];
let organizerEvents = [];
let organizerDraft;
let eventFilter = '';
const eventStates = {publicado:'Publicado',pendiente:'En revisión',rechazado:'Rechazado',pausado:'Pausado',borrador:'Borrador'};
function renderOrganizerEvents() {
  const root = $('listings');
  root.replaceChildren();
  for (const event of [...(organizerDraft ? [organizerDraft] : []),...organizerEvents]) {
    if (eventFilter && event.estado !== eventFilter) continue;
    const draft = event.estado === 'borrador';
    const title = event.titulo || 'Evento sin título';
    const card = row(root,title,[event.municipio,event.fecha_inicio && date(event.fecha_inicio)].filter(Boolean).join(' · '));
    const badge = el('span',eventStates[event.estado] || event.estado,'event-status');
    badge.dataset.status = event.estado;
    card.querySelector('h3').after(badge);
    if (event.motivo) card.append(el('p',event.motivo));
    const href = event.id ? '#publicar/'+event.id : '#publicar';
    card.append(link(draft?'Continuar borrador':event.estado==='pendiente'?'Ver evento':'Gestionar',href,'button secondary'));
    if (draft) card.append(action('Eliminar borrador',async()=>{
      await deleteDraft(session.user.id);
      organizerDraft = null;
      renderOrganizerEvents();
    }));
    else {
      attachKit(card,event,db);
      if (event.estado==='publicado') card.append(action('Pausar',async()=>{
        await get(db.from('anuncios').update({estado:'pausado'}).eq('id',event.id));
        await organizerDashboard('eventos',routeVersion);
      }));
    }
  }
  empty(root,eventFilter?'No hay eventos con este estado.':'Todavía no tienes eventos. Crea uno para empezar.');
}
for (const button of eventFilters) button.onclick = () => {
  eventFilter = button.dataset.status;
  for (const filter of eventFilters) filter.setAttribute('aria-pressed',String(filter === button));
  renderOrganizerEvents();
};
async function organizerDashboard(view,version) {
  if (!person || person.tipo === 'cliente') {
    location.hash = '#publicar';
    return;
  }
  const user = session.user.id;
  const panel = organizerViews.includes(view) ? view : 'eventos';
  for (const name of organizerViews) $('organizer-'+name).hidden = name !== panel;
  for (const nav of $('organizador').querySelectorAll('[data-organizer-view]')) {
    if (nav.dataset.organizerView === panel) nav.setAttribute('aria-current','page');
    else nav.removeAttribute('aria-current');
  }
  for (const key of ['listings','incoming','imp-performance']) $(key).replaceChildren(el('p','Cargando…'));
  const [listings,bookings,draft,tickets] = await Promise.all([
    get(db.from('anuncios').select('*').eq('anunciante_id',user).order('creado',{ascending:false})),
    get(db.rpc('minhas_reservas')),
    readDraft(user).catch(()=>null),
    panel === 'reservas' ? db.rpc('mis_entradas') : null
  ]);
  if (version !== routeVersion || session?.user.id !== user) return;
  const ids = new Set(listings.map(event=>event.id));
  const incoming = bookings.filter(reservation=>ids.has(reservation.anuncio_id));
  organizerEvents = listings;
  const submission = $('listing-submission');
  submission.replaceChildren();
  const submitted = lastSubmission?.user === user ? listings.find(event=>event.id===lastSubmission.id) : null;
  submission.hidden = !submitted;
  if (submitted) {
    submission.append(el('p','Tu publicación no tiene costo. Si quieres llegar a más personas, puedes impulsarla de forma opcional.'));
    const actions = el('div',null,'buttons');
    actions.append(link(submitted.estado==='publicado'?'Ver mi anuncio':'Ver estado',
      submitted.estado==='publicado'?activity(submitted.id):'#publicar/'+submitted.id,'button secondary'));
    actions.append(link('Impulsar anuncio','../web/impulsa.html','button secondary'));
    submission.append(actions);
  }
  organizerDraft = draft ? {...draft.fields,id:draft.id,estado:'borrador'} : null;
  renderOrganizerEvents();
  $('incoming').replaceChildren();
  $('ticket-validator').hidden = !tickets || !!tickets.error;
  if (!$('ticket-validator').hidden) setValidationEvents(listings);
  for (const reservation of incoming) booking($('incoming'),reservation,true);
  empty($('incoming'),'Todavía no recibiste reservas.');
  renderPerformance($('imp-performance'),listings,incoming,user);
}
function fillProfile(forListing=false) {
  for (const key of ['nombre','tipo','empresa','telefono','zona']) profile.elements[key].value=person?.[key]||'';
  if (!person) {
    $('profile-details').open=true;
    profile.elements.nombre.value=session.user.user_metadata?.nombre || session.user.user_metadata?.full_name || '';
    profile.elements.tipo.value='cliente';
  }
  if (forListing && (!person || person.tipo==='cliente')) profile.elements.tipo.value='particular';
  profile.elements.tipo.onchange();
}
function moveProfileToListing(required) {
  const slot = $('listing-profile-slot');
  (required ? slot : $('account-profile-slot')).append($('profile-details'));
  slot.hidden = !required;
  $('listing-submit').disabled = required;
  $('listing-draft').disabled = required;
  $('listing-profile-required').hidden = !required;
}
profile.elements.tipo.onchange=()=>{
  const type=profile.elements.tipo.value;
  const company=type==='empresa';
  const publishing=!$('listing-profile-slot').hidden || profileTarget.startsWith('#publicar');
  const organizer=type==='particular' || company;
  const organizationContext=organizer || publishing;
  $('company').hidden=!company;
  profile.elements.empresa.required=company;
  $('profile-summary').textContent=organizationContext?'Perfil de organizador':'Mi perfil';
  $('profile-name-label').textContent=company?'Nombre de la persona responsable':organizationContext?'Nombre del organizador':'Nombre';
  $('profile-phone-label').textContent=organizationContext?'Teléfono de contacto (opcional)':'Teléfono';
  $('profile-zone-label').textContent=organizationContext?'Ciudad o zona de actividad (opcional)':'Zona habitual';
  $('profile-publish-guide').hidden=!organizationContext;
  $('profile-save').textContent=publishing?'Guardar y continuar al anuncio':'Guardar perfil';
  $('profile-publish').hidden=publishing || !organizer;
};
submit(profile,async (f,button)=>{
  const savingForListing = !$('listing-profile-slot').hidden;
  const target=profileTarget || (savingForListing || button?.id==='profile-publish'?'#publicar':'#cuenta');
  if(target.startsWith('#publicar') && f.tipo==='cliente') throw Error('Selecciona Organizador particular o empresa para publicar.');
  await get(db.from('perfiles').upsert({id:session.user.id,nombre:f.nombre.trim(),tipo:f.tipo,empresa:f.tipo==='empresa'?f.empresa.trim():null,telefono:f.telefono.trim(),zona:f.zona.trim()}));
  await refreshAccount();
  profileTarget='';next='#cuenta';notify('Perfil actualizado.');
  if (savingForListing && location.hash.startsWith('#publicar') && person && person.tipo!=='cliente') {
    moveProfileToListing(false);
    listing.elements.titulo.focus();
  } else if (target!=='#cuenta') location.hash=target;
  else await dashboard(routeVersion);
});
const listingSteps = [...listing.querySelectorAll(':scope > fieldset')];
const stepNames = ['Datos','Fotos','Reservas','Revisión'];
const listingStepButtons = [...listing.querySelectorAll('[data-listing-step]')];
let listingStep = 0;
let stagedPhotos = [];
let posterCover = null;
let openedDraft = null;
let previewURL;
let previewVersion = 0;
let lastSubmission;
const poster = attachPoster(listing,selection=>{
  posterCover = selection;
  updatePhotoRequirement();
});
const draftButton = $('listing-draft');
function listingStepTo(index) {
  listingStep = index;
  listingSteps.forEach((section,position)=>section.hidden = position !== index);
  listingStepButtons.forEach((button,position)=>{
    if (position === index) button.setAttribute('aria-current','step');
    else button.removeAttribute('aria-current');
  });
  $('listing-progress-label').textContent = (index+1)+' de '+listingSteps.length+' · '+stepNames[index];
  $('listing-next').hidden = index === listingSteps.length-1;
  $('listing-submit').hidden = !$('listing-next').hidden;
  clearListingPreview();
  if (index === 1) void renderListingPreview(true);
  if (index === listingSteps.length-1) void renderListingPreview();
}
function clearListingPreview() {
  previewVersion++;
  if (previewURL) URL.revokeObjectURL(previewURL);
  previewURL = null;
  $('listing-card-preview').replaceChildren();
  $('listing-photo-preview').replaceChildren();
}
async function renderListingPreview(photoOnly = false) {
  const turn = previewVersion;
  const fields = listing.elements;
  const title = fields.titulo.value.trim();
  const start = fields.fecha.value ? new Date(fields.fecha.value+':00-04:00') : null;
  const source = fields.fotos.files[0] || stagedPhotos[0];
  const event = {
    titulo:title,categoria:fields.categoria.value,municipio:fields.municipio.value,zona:fields.zona.value,
    direccion:fields.direccion.value,fecha_inicio:!start || Number.isNaN(+start) ? null : start.toISOString(),
    precio:fields.modalidad.value === 'gratis' ? 0 : Number(fields.precio.value),
    moneda:fields.moneda.value,imagenes:posterCover || source ? [] : edit?.imagenes || []
  };
  const preview = eventCard(event,'#publicar');
  preview.querySelector('.agenda-action').remove();
  const cover = preview.querySelector('.agenda-cover');
  const root = $(photoOnly ? 'listing-photo-preview' : 'listing-card-preview');
  if (photoOnly && !posterCover && !source && !event.imagenes.length) {
    root.replaceChildren(el('p','Sube una foto o crea un cartel para tu evento.'));
    return;
  }
  root.replaceChildren(photoOnly ? cover : preview);
  try {
    const file = posterCover ? await poster.renderCover(posterCover,{title,start})
      : source ? await prepareUploadedCover(source) : null;
    if (turn !== previewVersion || !file) return;
    previewURL = URL.createObjectURL(file);
    const image = el('img');
    image.alt = '';
    image.src = previewURL;
    cover.prepend(image);
  } catch {
    if (turn === previewVersion) root.append(el('p','No pudimos mostrar la imagen de portada.'));
  }
}
function validateListingStep(index) {
  const invalid = [...listingSteps[index].querySelectorAll('input,select,textarea')].find(field=>!field.validity.valid);
  const start = listing.elements.fecha;
  const badDate = index === 0 && start.value && !(Date.parse(start.value+':00-04:00') > Date.now());
  if (!invalid && !badDate) return true;
  listingStepTo(index);
  const field = invalid || start;
  const group = field.closest('details');
  if (group) group.open = true;
  if (invalid) {
    field.focus();
    field.reportValidity();
  } else {
    start.focus();
    notify('Selecciona una fecha futura.');
  }
  return false;
}
function goToListingStep(target) {
  if (target > listingStep) {
    for (let index = 0; index < target; index++) if (!validateListingStep(index)) return;
  }
  listingStepTo(target);
  $('listing-progress-label').focus();
}
$('listing-next').onclick = () => goToListingStep(listingStep+1);
$('listing-edit-details').onclick = () => goToListingStep(0);
for (const button of listingStepButtons) button.onclick = () => goToListingStep(Number(button.dataset.listingStep));
const listingPhotos = () => [...listing.elements.fotos.files,...stagedPhotos];
function updatePhotoRequirement() {
  listing.elements.fotos.required = !edit?.imagenes?.length && !posterCover && !stagedPhotos.length;
  $('remove-poster').hidden = !posterCover;
  const count = listingPhotos().length + Number(!!posterCover);
  $('listing-photo-count').textContent = count ? count+' de 5 imágenes seleccionadas' : 'Todavía no añadiste otras imágenes.';
  if (listingStep === 1) {
    clearListingPreview();
    void renderListingPreview(true);
  }
  $('poster-cover-message').textContent = posterCover ? 'El cartel se usará como portada.' :
    stagedPhotos.length ? 'Fotos recuperadas del borrador.' : '';
}
$('remove-poster').onclick = () => {
  posterCover = null;
  updatePhotoRequirement();
  $('open-poster').focus();
};
listing.elements.fotos.addEventListener('change',()=>{
  if (listing.elements.fotos.files.length) stagedPhotos = [];
  updatePhotoRequirement();
});
$('listing-extra-photos').onchange = event => {
  const files = [...event.target.files];
  event.target.value = '';
  if (listingPhotos().length + files.length + Number(!!posterCover) > 5) {
    $('listing-photo-count').textContent = 'Puedes seleccionar hasta cinco imágenes, incluida la portada.';
    return;
  }
  stagedPhotos.push(...files);
  updatePhotoRequirement();
};
const sameDraft = (current, opened) => !!(current && opened && (
  current.revision ? current.revision === opened.revision
    : !opened.revision && current.id === opened.id && JSON.stringify(current.fields) === JSON.stringify(opened.fields)
));
const draftFields = ['titulo','categoria','descripcion','municipio','zona','direccion','fecha','whatsapp','condiciones','modalidad','precio','moneda','cupos','instrucciones'];
draftButton.onclick = async () => {
  if (!session) return;
  const user = session.user.id;
  const version = routeVersion;
  const draft = {
    id:edit?.id || null, revision:crypto.randomUUID(),
    fields:Object.fromEntries(draftFields.map(key=>[key,listing.elements[key].value])),
    step:listingStep,workflow:5,photos:listingPhotos(),cover:posterCover
  };
  draftButton.disabled = true;
  try {
    const previous = await readDraft(user);
    if (version !== routeVersion || session?.user.id !== user) return;
    if (previous && !sameDraft(previous,openedDraft)
        && !confirm('Ya tienes otro borrador en este dispositivo. ¿Quieres reemplazarlo?')) return;
    await saveDraft(user,draft);
    if (version !== routeVersion || session?.user.id !== user) return;
    notify('Borrador guardado en este dispositivo.');
    location.hash = '#organizador';
  } catch {
    notify('No pudimos guardar el borrador en este dispositivo.');
  } finally { draftButton.disabled = false; }
};
let pricingVersion = 0;
let pricingTimer;
let commercialPricingAvailable = false;
function pricing() {
  const turn = ++pricingVersion;
  clearTimeout(pricingTimer);
  const fields = listing.elements;
  const free = fields.modalidad.value === 'gratis';
  for (const label of listing.querySelectorAll('[data-paid-field]')) label.hidden = free;
  fields.precio.disabled = free;
  fields.instrucciones.required = !free;
  const summary = $('listing-estimate');
  summary.replaceChildren();
  const price = free ? 0 : Number(fields.precio.value);
  const setTerms = () => {
    const required = !free || !commercialPricingAvailable;
    $('legacy-commission').hidden = !required;
    fields.comision.disabled = !required;
    fields.comision.required = required;
  };
  setTerms();
  if (free) summary.append(el('p','Actividad gratuita. La reserva no tiene cargo.'));
  else if (price > 0 && fields.precio.validity.valid) {
    const fee = Math.round(Math.round(price*100)*demoServiceFeePercent/100)/100;
    renderEstimate(summary,fields.moneda.value,{importe_organizador:price,cargo_organizador:0,cargo_comprador:fee,total_comprador:price+fee,tasa_pb:demoServiceFeePercent*100});
  }
  if (!session || !Number.isFinite(price) || (!free && !fields.precio.validity.valid)) return;
  pricingTimer = setTimeout(async()=>{
    const {data,error} = await db.rpc('simular_desglose_comercial',{subtotal:price,moneda:fields.moneda.value});
    if (turn !== pricingVersion || $('publicar').hidden || error || !data?.length) return;
    commercialPricingAvailable = true;
    setTerms();
    if (!free && price > 0) renderEstimate(summary,fields.moneda.value,data[0]);
  },250);
}
function renderEstimate(summary,currency,quote) {
  const percentage = new Intl.NumberFormat('es-VE',{maximumFractionDigits:2}).format(quote.tasa_pb/100);
  const breakdown = el('dl');
  const items = [['Importe del organizador',quote.importe_organizador]];
  if (Number(quote.cargo_organizador) > 0) items.push(['Cargo al organizador',quote.cargo_organizador]);
  if (Number(quote.cargo_comprador) > 0) items.push(['Cargo al comprador',quote.cargo_comprador]);
  items.push(['Total del comprador',quote.total_comprador]);
  for (const [label,amount] of items) breakdown.append(el('dt',label),el('dd',money(amount,currency)));
  summary.replaceChildren(el('small','Simulación de venta interna · Tasa total '+percentage+' %. El pago en línea todavía no está disponible.'),breakdown);
}
for (const key of ['modalidad','precio','moneda']) listing.elements[key].oninput = pricing;
async function publish(id,version) {
  if(!session)return sign('#publicar'+(id?'/'+id:''));
  const fresh = id === 'nuevo';
  if (fresh) id = null;
  const user = session.user.id;
  const needsProfile = !person || person.tipo==='cliente';
  moveProfileToListing(needsProfile);
  if (needsProfile) {
    $('profile-details').open=true;
    fillProfile(true);
  }
  listing.hidden=true;
  const [result,draft] = await Promise.all([
    id ? get(db.from('anuncios').select('*').eq('id',id).eq('anunciante_id',user).maybeSingle()) : null,
    fresh ? null : readDraft(user).catch(()=>null)
  ]);
  if(version!==routeVersion || session?.user.id!==user)return;
  if(id&&!result)throw Error('Anuncio no disponible.');
  listing.reset();populate(listing,false);edit=result;
  $('listing-title').textContent=edit?'Editar evento':'Publicar evento';
  listing.hidden=false;
  if(edit){
    for(const key of ['titulo','categoria','descripcion','municipio','direccion','precio','moneda','cupos','whatsapp','condiciones','instrucciones'])listing.elements[key].value=edit[key]??'';
    listing.elements.municipio.onchange();listing.elements.zona.value=edit.zona;listing.elements.fecha.value=localTime(edit.fecha_inicio);
    listing.elements.modalidad.value=Number(edit.precio)===0?'gratis':'pago';listing.elements.comision.checked=edit.comision_aceptada;
  }
  const matchingDraft = draft && draft.id === (edit?.id || null) ? draft : null;
  openedDraft = matchingDraft;
  stagedPhotos = matchingDraft?.photos || [];
  posterCover = matchingDraft?.cover || null;
  if (matchingDraft) {
    for (const key of draftFields) if (key !== 'zona') listing.elements[key].value = matchingDraft.fields[key] ?? '';
    listing.elements.municipio.onchange();
    listing.elements.zona.value = matchingDraft.fields.zona || '';
  }
  const existingImage = edit?.imagenes?.[0];
  poster.reset(async()=>{
    if (posterCover?.photo) return posterCover.photo;
    if (stagedPhotos[0]) return stagedPhotos[0];
    if (!existingImage) return null;
    const {signedUrl} = await get(db.storage.from('anuncios').createSignedUrl(existingImage,120));
    const response = await fetch(signedUrl);
    if (!response.ok) throw Error('Foto no disponible.');
    return response.blob();
  });
  updatePhotoRequirement();
  pricing();
  for (const group of listing.querySelectorAll('.listing-group')) group.open = false;
  const draftStep = matchingDraft?.workflow === 5 ? matchingDraft.step :
    matchingDraft?.workflow === 4 && matchingDraft.step >= 2 ? matchingDraft.step : 0;
  listingStepTo(Math.min(draftStep,listingSteps.length-1));
  promotionAssistant.reset(!!(edit?.imagenes?.length || stagedPhotos.length || posterCover));
}
submit(listing,async f=>{
  if (!session || !person || person.tipo==='cliente') throw Error('Guarda tu perfil de organizador antes de enviar el anuncio.');
  if (listingStep !== listingSteps.length-1 || !listingSteps.every((_,index)=>validateListingStep(index))) return;
  const user = session.user.id, version = routeVersion, old = edit, draft = openedDraft;
  const selectedPhotos = listingPhotos();
  const selectedCover = posterCover;
  const starts = new Date(f.fecha+':00-04:00');
  if (selectedPhotos.length + Number(!!selectedCover) > 5 || selectedPhotos.some(file =>
    !['image/jpeg','image/png','image/webp'].includes(file.type) || file.size > 5242880
  )) throw Error('Selecciona hasta cinco fotos JPG, PNG o WebP de 5 MB cada una.');
  const [firstPhoto,...otherPhotos] = selectedPhotos;
  const cover = selectedCover
    ? await poster.renderCover(selectedCover,{title:f.titulo,start:starts})
    : firstPhoto ? await prepareUploadedCover(firstPhoto) : null;
  if (version !== routeVersion || session?.user.id !== user) return;
  const photos = selectedCover ? [cover,...selectedPhotos] : cover ? [cover,...otherPhotos] : [];
  const uploaded = [];
  const sale={titulo:f.titulo.trim(),descripcion:f.descripcion.trim(),categoria:f.categoria,municipio:f.municipio,zona:f.zona,
    direccion:f.direccion.trim(),whatsapp:f.whatsapp.trim(),condiciones:f.condiciones.trim(),instrucciones:f.instrucciones.trim(),
    precio:f.modalidad==='gratis'?0:Number(f.precio),moneda:f.moneda,cupos:Number(f.cupos),comision_aceptada:!!f.comision || (f.modalidad==='gratis' && !!old?.comision_aceptada),fecha_inicio:starts.toISOString(),estado:'pendiente'};
  let savedEvent;
  try{
    for(const file of photos){
      const ext={'image/jpeg':'jpg','image/png':'png','image/webp':'webp'}[file.type];
      const path=user+'/'+crypto.randomUUID()+'.'+ext;
      await get(db.storage.from('anuncios').upload(path,file,{contentType:file.type}));uploaded.push(path);
    }
    if (session?.user.id !== user) throw Error('Tu sesión ha caducado.');
    sale.imagenes=selectedPhotos.length?uploaded:[...uploaded,...(old?.imagenes||[])].slice(0,5);
    if(old)savedEvent=await get(db.from('anuncios').update(sale).eq('anunciante_id',user).eq('id',old.id).select('id').single());
    else savedEvent=await get(db.from('anuncios').insert({...sale,anunciante_id:user}).select('id').single());
  }catch(error){if(uploaded.length)await db.storage.from('anuncios').remove(uploaded);throw error}
  const unused = (old?.imagenes||[]).filter(image=>!sale.imagenes.includes(image));
  if (unused.length) await db.storage.from('anuncios').remove(unused);
  const saved = draft && await readDraft(user).catch(()=>null);
  if (sameDraft(saved,draft)) await deleteDraft(user).catch(()=>{});
  if (version === routeVersion && session?.user.id === user) {
    lastSubmission = {user,id:savedEvent.id};
    eventFilters[0].click();
    location.hash = '#organizador';
    notify('Anuncio enviado a revisión.');
  }
});
function editorAgenda(root, evento = {}) {
  const panel=el('details'), form=el('form',null,'compact');
  panel.append(el('summary',evento.titulo || 'Crear actividad informativa'),form);
  const campos={titulo:'Título',categoria:'Categoría',lugar:'Lugar',horario:'Horario de visita',descripcion:'Descripción',fuente:'Enlace a la fuente',imagen:'Ruta de la foto autorizada en el sitio',etiqueta:'Indicación de entrada',desde:'Desde',hasta:'Hasta',dias:'Fechas concretas (AAAA-MM-DD, separadas por comas)'};
  for(const [key,texto] of Object.entries(campos)){
    const label=el('label',texto), input=el(key==='descripcion'?'textarea':'input');
    input.name=key; input.required=key!=='dias';
    if(['desde','hasta'].includes(key))input.type='date';
    if(key==='fuente'){input.type='url';input.pattern='https://.+';}
    input.value=evento[key] ?? (key==='etiqueta'?'Gratis':'');
    label.append(input);form.append(label);
  }
  const label=el('label','Publicada'), visible=el('input');
  visible.type='checkbox';visible.checked=!!evento.publicada;
  label.prepend(visible);form.append(label,el('button','Guardar actividad'));
  submit(form,async f=>{
    const dias=[...new Set(f.dias.split(',').map(d=>d.trim()).filter(Boolean))].sort();
    if(f.desde>f.hasta || dias.some(d=>!/^\d{4}-\d{2}-\d{2}$/.test(d)||d<f.desde||d>f.hasta))throw Error('Revisa las fechas de la actividad.');
    if(!/^assets\/[a-z0-9/_-]+\.(webp|png|jpe?g)$/i.test(f.imagen))throw Error('Usa una foto de la carpeta assets del sitio.');
    const datos={...f,dias,publicada:visible.checked};
    const tabla=db.from('agenda_editorial');
    await get((evento.id?tabla.update(datos).eq('id',evento.id):tabla.insert(datos)).select('id').single());
    await administration(routeVersion);notify('Actividad editorial guardada.');
  });
  root.append(panel);
}
const commercial = $('commercial-settings');
function updateCommercialModel() {
  const split = commercial.elements.modelo.value === 'repartido';
  $('buyer-share-label').hidden = !split;
  commercial.elements.parte.disabled = !split;
  commercial.elements.parte.required = split;
}
commercial.elements.modelo.onchange = updateCommercialModel;
async function loadCommercialSettings(version) {
  const {data,error} = await db.rpc('ver_configuracion_comercial');
  if (version !== routeVersion) return;
  commercial.hidden = !!error;
  $('commercial-status').textContent = error ? 'La configuración comercial todavía no está disponible en esta versión.' : '';
  if (error) return;
  commercial.elements.modelo.value = data.modelo;
  commercial.elements.tasa.value = data.tasa_pb/100;
  commercial.elements.parte.value = data.parte_comprador_pb/100;
  updateCommercialModel();
}
submit(commercial,async fields=>{
  const share = fields.modelo === 'comprador' ? 10000 : fields.modelo === 'organizador' ? 0 : Math.round(Number(fields.parte)*100);
  await get(db.rpc('actualizar_configuracion_comercial',{
    nuevo_modelo:fields.modelo,nueva_tasa_pb:Math.round(Number(fields.tasa)*100),nueva_parte_comprador_pb:share
  }));
  $('commercial-status').textContent = 'Configuración guardada. Los cobros siguen desactivados.';
});
async function administration(version) {
  if(!admin)throw Error('Acceso restringido.');
  void loadCommercialSettings(version);
  const [data,listings]=await Promise.all([get(db.rpc('panel_administrativo')),get(db.from('anuncios').select('*').order('creado',{ascending:false}))]);
  if(version!==routeVersion)return;
  for(const key of ['moderation','users','admin-bookings','audit','taxonomy-list'])$(key).replaceChildren();
  $('stats').textContent=data.usuarios.length+' perfiles · '+listings.filter(x=>x.estado==='pendiente').length+' anuncios pendientes · '+listings.filter(x=>x.estado==='publicado').length+' publicados';
  const agenda=await get(db.from('agenda_editorial').select('*').order('desde'));
  if(version!==routeVersion)return;
  const editorial=el('section');editorial.append(el('h3','Agenda editorial'));$('moderation').append(editorial);
  editorAgenda(editorial);for(const evento of agenda)editorAgenda(editorial,evento);
  for(const a of listings){
    const box=row($('moderation'),a.titulo,[a.estado,a.organizador,a.municipio,a.zona,a.direccion,date(a.fecha_inicio),quote(a),a.descripcion,a.condiciones,a.instrucciones,a.motivo].filter(Boolean).join(' · '));
    const images=el('div',null,'photos');box.append(images);for(const image of a.imagenes)void photo(image,images);
    const label=el('label','Motivo del rechazo'),reason=el('textarea');reason.maxLength=500;label.append(reason);box.append(label);
    const actions=el('div',null,'buttons');box.append(actions);
    for(const [name,state] of [['Aprobar','publicado'],['Rechazar','rechazado'],['Pausar','pausado']]){
      if(state===a.estado)continue;
      actions.append(action(name,async()=>{await get(db.rpc('moderar_anuncio',{actividad:a.id,nuevo:state,razon:reason.value.trim()}));notify('Moderación guardada.');await administration(routeVersion)}));
    }
  }
  for(const u of data.usuarios)row($('users'),u.nombre,[u.tipo,u.empresa,u.email,date(u.creado)].filter(Boolean).join(' · '));
  for(const r of data.reservas)row($('admin-bookings'),listings.find(a=>a.id===r.anuncio_id)?.titulo||r.anuncio_id,r.estado+' · '+r.cantidad+' plazas · '+money(r.total,r.moneda)+' · '+(r.pagada?'Pago registrado · Comisión del 15 %: '+money(Number(r.total)*.15,r.moneda):Number(r.total)===0?'Gratis':'Pago pendiente'));
  for(const a of data.acciones)row($('audit'),a.accion,[a.objeto,a.detalle,date(a.fecha)].filter(Boolean).join(' · '));
  for(const [clase,items] of [['categoria',categories],['zona',zones]])for(const item of items){
    const box=row($('taxonomy-list'),item.nombre,[item.municipio,item.activa?'Activa':'Inactiva'].filter(Boolean).join(' · '));
    box.append(action(item.activa?'Desactivar':'Activar',async()=>{await get(db.rpc('gestionar_catalogo',{clase,nombre_nuevo:item.nombre,municipio_nuevo:item.municipio||'',habilitada:!item.activa}));await metadata();await administration(routeVersion)}));
  }
  for(const key of ['moderation','users','admin-bookings','audit'])empty($(key),'Todavía no hay registros.');
}
submit($('taxonomy'),async f=>{await get(db.rpc('gestionar_catalogo',{...f,habilitada:!!f.habilitada}));await metadata();await administration(routeVersion);notify('Catálogo actualizado.');});
const callback = () => new URL('./',location.href).href;
const returnKey = 'caracas-market-return';
function readReturn() { try { return sessionStorage.getItem(returnKey); } catch { return null; } }
function clearReturn() { try { sessionStorage.removeItem(returnKey); } catch {} }
function rememberReturn() { try { if(validReturn(next))sessionStorage.setItem(returnKey,next); } catch {} }
function finishAccess(target) {
  if(embeddedAccess){
    // Direct login already has an explicit, validated destination.
    clearReturn();
    homeAuthMessage('done',{target:target==='#publicar'?'#publicar':'#cuenta'});
    return;
  }
  clearReturn();
  if (access.open) access.close();
  location.hash = validReturn(target) || ['#clave','#admin'].includes(target) ? target : '#cuenta';
}
async function enableGoogle() {
  const settings = await fetch(db.supabaseUrl+'/auth/v1/settings',{headers:{apikey:db.supabaseKey}});
  if (!settings.ok) throw Error();
  const {external} = await settings.json();
  $('google-login').disabled = !external?.google;
  $('google-status').hidden = !!external?.google;
  $('google-status').textContent = 'El acceso con Google estará disponible próximamente.';
}
enableGoogle().catch(()=>{$('google-login').disabled=true;$('google-status').hidden=false;$('google-status').textContent = 'No pudimos comprobar Google. Puedes continuar con tu correo o recargar la página.';});
$('google-login').onclick = async () => {
  const button = $('google-login');
  button.disabled = true;
  try {
    rememberReturn();
    const data=await get(db.auth.signInWithOAuth({provider:'google',options:{redirectTo:callback(),...(embeddedAccess?{skipBrowserRedirect:true}:{})}}));
    if(embeddedAccess&&data?.url)homeAuthMessage('oauth',{url:data.url});
  } catch(error) { feedback(error);button.disabled = false; }
};
let lastMagicRequest=0;
$('magic-login').onclick=async()=>{
  const button=$('magic-login'), email=accessEmail.value.trim();
  if(!email||!accessEmail.checkValidity()){accessStep('start');return;}
  if(Date.now()-lastMagicRequest<60000){notify('Espera al menos un minuto antes de solicitar otro enlace.');return;}
  button.disabled=true;lastMagicRequest=Date.now();
  const generic='Si existe una cuenta con ese correo, recibirás un enlace para iniciar sesión. Revisa también el correo no deseado.';
  try {
    rememberReturn();
    await get(db.auth.signInWithOtp({email,options:{shouldCreateUser:false,emailRedirectTo:callback()}}));
    notify(generic);
  } catch(e) {
    if(['user_not_found','signup_disabled','email_not_confirmed','otp_disabled'].includes(e?.code))notify(generic);else feedback(e);
  } finally {button.disabled=false;}
};
submit($('account-email-change'),async f=>{
  if(!session)throw Error('Inicia sesión para cambiar tu correo.');
  const email=f.email.trim();
  if(email.toLowerCase()===session.user.email?.toLowerCase())throw Error('Ingresa un correo diferente al actual.');
  await get(db.auth.updateUser({email},{emailRedirectTo:callback()}));
  $('account-email-change').reset();
  notify('Solicitud enviada. Revisa los correos de confirmación, incluido el correo no deseado. El cambio solo se aplica cuando se completa la verificación.');
});
let lastSecurityRequest=0;
$('request-security-code').onclick=async()=>{
  const button=$('request-security-code');
  if(!session){notify('Inicia sesión para continuar.');return;}
  if(Date.now()-lastSecurityRequest<60000){notify('Espera al menos un minuto antes de solicitar otro código.');return;}
  button.disabled=true;lastSecurityRequest=Date.now();
  try{
    await get(db.auth.reauthenticate());
    $('security-code').hidden=false;
    $('password').elements.nonce.required=true;
    $('password').elements.nonce.focus();
    notify('Revisa tu correo para obtener el código de seguridad.');
  }catch(e){feedback(e);}finally{button.disabled=false;}
};
submit($('login'),async f=>{
  const data=await get(db.auth.signInWithPassword(f));session=data.session;await refreshAccount();
  $('login').reset();finishAccess(next);notify('Sesión iniciada.');
});
submit($('register'),async f=>{
  rememberReturn();
  const data=await get(db.auth.signUp({email:f.email,password:f.password,options:{data:{nombre:f.nombre},emailRedirectTo:callback()}}));
  $('register').elements.password.value = '';
  if(data.session){
    session=data.session;
    await refreshAccount();
    finishAccess(next);
    notify('¡Bienvenido a Muévete.hoy! Tu cuenta ha sido creada correctamente.');
    return;
  }
  lastConfirmationRequest = Date.now();
  accessStep('confirm');
  access.scrollTop = 0;
});
submit($('recover'),async()=>{await get(db.auth.resetPasswordForEmail(accessEmail.value.trim(),{redirectTo:callback()}));notify('Si existe la cuenta, recibirás un enlace para cambiar tu contraseña.');});
submit($('password'),async f=>{
  if(f.password!==f.confirmation)throw Error('Las contraseñas no coinciden.');
  if(!session)throw Error('Inicia sesión para continuar.');
  try {
    await get(db.auth.updateUser({password:f.password,...(f.nonce?.trim()?{nonce:f.nonce.trim()}:{})}));
  } catch(e) {
    if(e?.code==='reauthentication_needed'){
      $('security-code').hidden=false;
      $('password').elements.nonce.required=true;
    }
    throw e;
  }
  $('password').reset();$('security-code').hidden=true;$('password').elements.nonce.required=false;recovering=false;clearReturn();
  location.hash='#cuenta';notify('Contraseña actualizada.');
});
$('logout').onclick=async()=>{try{await get(db.auth.signOut());session=null;profileTarget='';clearReturn();await refreshAccount();sign('#cuenta');notify('Sesión cerrada.')}catch(e){feedback(e)}};
function defaults() {
  const search=new URLSearchParams(location.search), f=filters.elements;
  for(const k of ['q','categoria','municipio','dia'])if(search.has(k))f[k].value=search.get(k);
  if(search.has('fin'))filters.dataset.weekend='1';
  f.municipio.onchange();
  if(search.has('zona')){const zone=search.get('zona'),found=[...f.zona.options].find(x=>normalize(x.value)===normalize(zone));if(found)f.zona.value=found.value;else f.q.value=[f.q.value,zone].filter(Boolean).join(' ');}
}
async function route() {
  const version=++routeVersion;
  const [name,id]=location.hash.slice(1).split('/');
  if (name !== 'organizador' || id !== 'reservas') stopTicketCamera();
  if (name!=='publicar') clearListingPreview();
  if (name!=='publicar' && !$('listing-profile-slot').hidden) moveProfileToListing(false);
  if (name==='acceso') {
    if (session) { finishAccess(next);return; }
    if (!['buscar','actividad'].some(page=>!$(page).hidden)) {
      for (const page of ui) $(page).hidden = page!=='buscar';
      search().catch(feedback);
    }
    showAccess();
    return;
  }
  if (access.open) access.close();
  const view=ui.includes(name)?name:'buscar';
  if(view!=='cuenta' && view!=='publicar') profileTarget='';
  if(view!=='clave'){$('password').reset();$('security-code').hidden=true;$('password').elements.nonce.required=false;}
  if (view==='buscar'||view==='actividad') publicView=location.hash||'#buscar';
  if(!session&&['cuenta','organizador','publicar','admin','clave'].includes(view))return sign('#'+name+(id?'/'+id:''));
  if(view==='admin'&&!admin){location.hash='#cuenta';notify('Acceso restringido.');return}
  for(const page of ui)$(page).hidden=page!==view;
  if(view==='buscar')await search();
  else if(view==='actividad')await detail(id||'',version);
  else if(view==='cuenta')await dashboard(version);
  else if(view==='organizador')await organizerDashboard(id,version);
  else if(view==='publicar')await publish(id,version);
  else if(view==='admin')await administration(version);
}
let recovering=false;
let initialized=false;
db.auth.onAuthStateChange((event,current)=>{
  if(event==='PASSWORD_RECOVERY'){recovering=true;session=current;if(initialized)location.hash='#clave';}
  if(event==='TOKEN_REFRESHED' && current)session=current;
  if(event==='SIGNED_OUT'&&session){setDemo(false);session=null;person=null;admin=false;recovering=false;$('admin-link').hidden=true;if(initialized)route().catch(feedback)}
});
(async()=>{
  let sessionError='';
  const result=await db.auth.getSession();
  if(result.error){
    if(!['refresh_token_not_found','refresh_token_already_used','session_not_found','session_expired'].includes(result.error.code)&&result.error.name!=='AuthSessionMissingError')throw result.error;
    session=null;clearReturn();sessionError='Tu sesión ha caducado. Inicia sesión de nuevo.';
  }else session=result.data.session;
  if(authArrivalError){
    clearReturn();recovering=false;
    const clean=new URL(location.href);
    for(const key of ['error','error_code','error_description'])clean.searchParams.delete(key);
    clean.hash=session?'#cuenta':'#acceso';
    history.replaceState(null,'',clean);
  }else if((recovering||inviteReturn)&&session){
    clearReturn();location.hash='#clave';
  }else if(session){
    const pending=readReturn();
    if(validReturn(pending))finishAccess(pending);
    else if(signupReturn||magicReturn||emailChangeReturn||authReturnType==='invite')finishAccess('#cuenta');
  }
  if(embeddedAccess){
    next=initialAuthQuery.get('intent')==='publicar'?'#publicar':'#cuenta';
    accessChoiceAllowed=next==='#cuenta';
    accessMode=accessChoiceAllowed?'cliente':'organizador';
    if(session){finishAccess(next);return;}
    showAccess();
    const measure=()=>Math.ceil(access.getBoundingClientRect().height);
    const report=()=>homeAuthMessage('resize',{height:measure()});
    homeAuthMessage('ready',{height:Math.max(100,measure())});
    if(typeof ResizeObserver==='function')new ResizeObserver(report).observe(access);
    window.addEventListener('resize',report);
    window.addEventListener('keydown',event=>{if(event.key==='Escape'){event.preventDefault();dismissAccess();}});
    if(sessionError)notify(sessionError);
    return;
  }
  await refreshAccount();
  try{await metadata();defaults();}catch(e){feedback(e);}
  initialized=true;
  window.addEventListener('hashchange',()=>route().catch(feedback));
  await route();
  if(authArrivalError)notify(authErrorMessage(authArrivalError));
  else if(sessionError)notify(sessionError);
  else if(session?.user?.email_confirmed_at && signupReturn)notify('¡Bienvenido a Muévete.hoy! Tu correo está confirmado.');
  else if(session&&inviteReturn)notify('¡Bienvenido a Muévete.hoy! Elige tu contraseña para completar el acceso.');
  else if(session&&emailChangeReturn)notify('Revisa tu correo actual en Mi cuenta. Si falta una confirmación, completa el enlace restante.');
  else if(session&&magicReturn)notify('Sesión iniciada correctamente.');
})().catch(feedback);

import {attachAssistant,attachKit,renderPerformance} from './impulsa.js?v=20261210-tickets';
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
const validReturn = value => typeof value === 'string' && /^#(?:cuenta|organizador|publicar(?:\/[a-f0-9-]{36})?|actividad\/[a-f0-9-]{36})$/i.test(value);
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
  form.onsubmit = async event => {
    event.preventDefault();
    const b = event.submitter;
    if (b) b.disabled = true;
    try { await fn(selected(form), b); } catch(e) { feedback(e); } finally { if(b) b.disabled = false; }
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
  accessMode = (view.startsWith('#publicar') || view === '#organizador') ? 'organizador' : 'cliente';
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
function acceptsLocalReservations(event) {
  return event.modalidad !== 'gratis_informativa' && event.modalidad !== 'pago_externo';
}
function officialSaleUrl(input) {
  if (!/^https:\/\/[a-z0-9][a-z0-9.-]*\.[a-z]{2,}([/?#][^\s\x00-\x1f\x7f]*)?$/i.test(input ?? '')) return null;
  try {
    const url = new URL(input);
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}
function card(a,available) {
  return eventCard(a,activity(a.id),acceptsLocalReservations(a) ? available : null);
}
const searchFields = 'id,titulo,descripcion,organizador,categoria,municipio,zona,direccion,fecha_inicio,precio,moneda,imagenes,modalidad';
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
       && (!f.libres || (acceptsLocalReservations(a) && counts.get(a.id)>0))) rows.push([a,counts.get(a.id) ?? 0]);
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
  const save = action(favorite?'Quitar de favoritos':'Guardar en favoritos',async()=>{
    if (!session) return sign(activity(id),'favorite');
    if (!person) return editProfileFor(activity(id));
    if (favorite) await get(db.from('favoritos').delete().eq('usuario_id',session.user.id).eq('anuncio_id',id));
    else await get(db.from('favoritos').insert({usuario_id:session.user.id,anuncio_id:id}));
    await detail(id,routeVersion);
  });
  root.replaceChildren(link('Volver a experiencias','#buscar',''),el('h1',a.titulo),photos,el('p',a.descripcion),
    el('p','Organiza '+(a.organizador||'el anunciante')),el('p',[a.municipio,a.zona,a.direccion].filter(Boolean).join(' · ')),
    el('p',date(a.fecha_inicio)+' · Hora de Caracas'),el('strong',Number(a.precio) ? quote(a)+' por persona' : 'Gratis'),
    el('p',a.condiciones),save);
  if (a.modalidad === 'gratis_informativa') {
    root.append(el('p','Actividad gratuita. No requiere reserva.'));
    return;
  }
  if (a.modalidad === 'pago_externo') {
    const external = officialSaleUrl(a.enlace_externo);
    root.append(el('p','Venta externa. La compra se realiza en el sitio oficial del evento.'));
    if (external) root.append(link('Comprar en sitio oficial',external));
    return;
  }
  if (Number(a.precio) > 0) {
    root.append(el('p','El pago en línea todavía no está disponible.'));
    return;
  }
  root.append(el('p',n+' cupos disponibles'));
  if (a.anunciante_id===session?.user.id || !n || Date.parse(a.fecha_inicio)<=Date.now()) return;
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
  if (!host && r.estado === 'confirmada' && Number(r.total) === 0) {
    box.append(action('Ver mis entradas', () => {
      selectAccountTab($('account-tab-entradas'));
      $('account-panel-entradas').focus();
    }));
  }
  const actions=el('div',null,'buttons');box.append(actions);
  function change(name,status) {actions.append(action(name,async()=>{await get(db.rpc('gestionar_reserva',{reserva:r.id,accion:status}));notify('Reserva actualizada.');await (host ? organizerDashboard(routeVersion) : dashboard(routeVersion))}));}
  if(host&&r.estado==='pendiente'){if(r.total!=null && Number(r.total)===0)change('Confirmar','confirmada');change('Rechazar','rechazada')}
  if(host&&r.estado==='confirmada'&&(r.pagada||(r.total!=null&&Number(r.total)===0)))change('Marcar completada','completada');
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
function renderTickets(result) {
  const root = $('digital-tickets');
  root.replaceChildren();
  if (result.error) {
    root.append(el('p','No pudimos cargar tus entradas. Vuelve a abrir Mi cuenta para intentarlo de nuevo.'));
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
  validation.querySelector('button').disabled = active.length === 0;
  $('validation-result').textContent = active.length ? '' : 'Publica un evento para poder validar sus entradas.';
}
const support = $('support-request');
const supportStatus = $('support-status');
const supportLabels = {recibida:'Recibida',en_revision:'En revisión',cerrada:'Cerrada'};
let supportReady = false;
function updateSupportForm() {
  const refund = support.elements.tipo.value === 'reembolso';
  $('support-booking-field').hidden = !refund;
  $('support-booking-note').hidden = !refund;
  support.elements.reserva.disabled = !refund;
  support.elements.reserva.required = refund;
  support.querySelector('button').disabled = !supportReady || (refund && support.elements.reserva.options.length <= 1);
}
support.elements.tipo.onchange = updateSupportForm;
function renderSupportRequests(root, requests, managing = false) {
  root.replaceChildren();
  if (requests.error) {
    root.append(el('p','Las solicitudes de soporte no están disponibles en este momento.'));
    return;
  }
  for (const request of requests.data) {
    const title = request.clase === 'reembolso' ? 'Solicitud de reembolso' : 'Consulta de soporte';
    const card = row(root,title,[supportLabels[request.estado],date(request.creada)].join(' · '));
    card.append(el('p',request.mensaje));
    if (request.reserva_id) card.append(el('p','Reserva '+request.reserva_id));
    if (request.respuesta) card.append(el('p',request.respuesta));
    if (!managing || request.estado === 'cerrada') continue;
    const label = el('label','Respuesta al cliente'), reply = el('textarea');
    reply.maxLength = 1500;
    reply.value = request.respuesta ?? '';
    label.append(reply);
    const buttons = el('div',null,'buttons');
    for (const [label,estado] of [['Marcar en revisión','en_revision'],['Cerrar solicitud','cerrada']]) {
      buttons.append(action(label,async() => {
        await get(db.rpc('responder_solicitud_soporte',{solicitud:request.id,nuevo_estado:estado,texto:reply.value}));
        notify('Solicitud actualizada.');
        await administration(routeVersion);
      }));
    }
    card.append(label,buttons);
  }
  empty(root,'Todavía no hay solicitudes.');
}
support.onsubmit = async event => {
  event.preventDefault();
  const values = selected(support);
  support.querySelector('button').disabled = true;
  try {
    await get(db.rpc('enviar_solicitud_soporte',{tipo:values.tipo,texto:values.texto,reserva:values.reserva||null}));
    support.reset();
    supportStatus.textContent = 'Recibimos tu solicitud. Consulta aquí su estado.';
    await dashboard(routeVersion);
  } catch (error) {
    supportStatus.textContent = error.code === 'P0001' ? error.message : 'No pudimos registrar la solicitud. Inténtalo otra vez.';
  } finally {
    updateSupportForm();
  }
};
async function dashboard(version) {
  if(!session)return sign('#cuenta');
  const user=session.user.id;
  $('organizer-link').hidden = !person || person.tipo === 'cliente';
  $('account-email').textContent=session.user.email||'No disponible';
  fillProfile();
  if (profileTarget) selectAccountTab($('account-tab-perfil'));
  const [fav,bookings,tickets,requests]=await Promise.all([
    get(db.from('favoritos').select('anuncio_id,anuncio:anuncios(id,titulo,zona,municipio,precio,moneda,fecha_inicio,estado,imagenes,modalidad)').eq('usuario_id',user).order('creado',{ascending:false})),
    get(db.rpc('minhas_reservas')),
    db.rpc('mis_entradas'),
    db.from('solicitudes_soporte').select('*').eq('cliente_id',user).order('creada',{ascending:false}).limit(50)
  ]);
  if(version!==routeVersion)return;
  if(version!==routeVersion||session?.user.id!==user)return;
  for(const key of ['favorites','upcoming','history','account-payments'])$(key).replaceChildren();
  for(const f of fav){
    const a=f.anuncio;
    const box=a?.estado==='publicado'?card(a):el('article','Actividad fuera del catálogo','card');
    const id=f.anuncio_id||a?.id;
    if(id)box.append(action('Quitar de favoritos',async()=>{await get(db.from('favoritos').delete().eq('usuario_id',user).eq('anuncio_id',id));await dashboard(routeVersion)}));
    $('favorites').append(box);
  }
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
        payment.append(el('p','Importe registrado: '+money(r.total,r.moneda)));
      }
    }
  }
  for(const [key,txt] of [['favorites','Todavía no guardaste actividades.'],['upcoming','Todavía no tienes reservas próximas.'],['history','Todavía no hay reservas en el historial.']]) empty($(key),txt);

  empty($('account-payments'),'Todavía no tienes reservas de pago.');
  renderTickets(tickets);
  const ownPaidBookings = bookings.filter(reservation=>reservation.cliente_id===user && reservation.pagada && Number(reservation.total)>0);
  support.elements.reserva.replaceChildren(new Option('Selecciona una reserva',''),...ownPaidBookings.map(reservation=>
    new Option((reservation.anuncio?.titulo || 'Actividad')+' · '+date(reservation.anuncio?.fecha_inicio),reservation.id)));
  support.elements.tipo.querySelector('[value=reembolso]').disabled = ownPaidBookings.length === 0;
  if (!ownPaidBookings.length) support.elements.tipo.value = 'soporte';
  supportReady = !requests.error;
  updateSupportForm();
  renderSupportRequests($('support-history'),requests);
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
function exportReservations(reservations) {
  function cell(value) {
    const text = String(value ?? '');
    const safe = /^[\s\uFEFF]*[=+@-]|^[\t\r\n]/.test(text) ? "'"+text : text;
    return '"'+safe.replaceAll('"','""')+'"';
  }
  const lines = [
    ['Reserva','Evento','Fecha de registro','Cantidad','Estado','Importe registrado','Moneda','Pago registrado'],
    ...reservations.map(reservation => [
      reservation.id,reservation.anuncio?.titulo,reservation.creado,reservation.cantidad,
      reservation.estado,reservation.total,reservation.moneda,reservation.pagada ? 'Sí' : 'No'
    ])
  ];
  const csv = lines.map(line => line.map(cell).join(',')).join('\r\n');
  const source = URL.createObjectURL(new Blob(['\uFEFF',csv],{type:'text/csv;charset=utf-8'}));
  const download = link('Descargar reservas',source);
  download.download = 'reservas-muevete-hoy.csv';
  download.click();
  setTimeout(() => URL.revokeObjectURL(source),1000);
}
async function organizerDashboard(version) {
  if (!person || person.tipo === 'cliente') {
    location.hash = '#publicar';
    return;
  }
  const user = session.user.id;
  const [listings, bookings] = await Promise.all([
    get(db.from('anuncios').select('*').eq('anunciante_id',user).order('creado',{ascending:false})),
    get(db.rpc('minhas_reservas'))
  ]);
  if (version !== routeVersion || session?.user.id !== user) return;
  const counts = listings.length ? await get(db.rpc('cupos_disponibles',{ids:listings.map(x=>x.id)})) : [];
  if (version !== routeVersion || session?.user.id !== user) return;
  const events = new Set(listings.map(event => event.id));
  const incoming = bookings.filter(reservation => events.has(reservation.anuncio_id));
  for (const key of ['listings','incoming','organizer-export']) $(key).replaceChildren();
  if (incoming.length) $('organizer-export').append(action('Descargar reservas (CSV)',()=>exportReservations(incoming)));
  for(const a of listings){
    const free=counts.find(x=>x.anuncio===a.id)?.libres;
    const box=row($('listings'),a.titulo,a.estado+' · '+(free??0)+' de '+a.cupos+' cupos libres'+(a.motivo?' · '+a.motivo:''));
    box.append(link('Editar anuncio','#publicar/'+a.id));
    attachKit(box,a,db);
    if(a.estado==='publicado')box.append(action('Pausar',async()=>{await get(db.from('anuncios').update({estado:'pausado'}).eq('id',a.id));await organizerDashboard(routeVersion)}));
  }
  renderPerformance($('imp-performance'),listings,incoming,user);
  setValidationEvents(listings);
  for (const reservation of incoming) booking($('incoming'),reservation,true);
  empty($('listings'),'Todavía no tienes eventos. Crea uno para enviarlo a revisión.');
  empty($('incoming'),'Las reservas de tus eventos aparecerán aquí.');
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
let pricingVersion = 0;
async function pricing() {
  const version = ++pricingVersion;
  const f = listing.elements;
  const mode = f.modalidad.value;
  const free = mode.startsWith('gratis_');
  f.precio.disabled = free;
  f.enlace_externo.disabled = mode !== 'pago_externo';
  f.enlace_externo.required = !f.enlace_externo.disabled;
  $('external-link-field').hidden = f.enlace_externo.disabled;
  f.instrucciones.disabled = mode !== 'anterior';
  f.instrucciones.required = !f.instrucciones.disabled;
  $('legacy-instructions').hidden = f.instrucciones.disabled;
  const summary = $('publication-price');
  summary.textContent = {
    gratis_reserva:'Publicación y reservas gratis.',
    gratis_informativa:'Publicación gratis. El evento no requiere reserva.',
    pago_externo:'Publicación gratis. El sitio oficial gestiona la venta.',
    pago_interno:'Publicación gratis. El pago en línea aún no está disponible.',
    anterior:'Publicación gratis. Se conservan las condiciones de las reservas anteriores.'
  }[mode];
  if (mode !== 'pago_interno' || !session || !f.precio.value || !f.precio.validity.valid) return;
  const {data, error} = await db.rpc('simular_cargo_servicio',{precio:Number(f.precio.value)});
  if (version !== pricingVersion || error || !data?.length) return;
  const {organizador, cargo, total, tasa_pb} = data[0];
  const porcentaje = new Intl.NumberFormat('es-VE',{style:'percent',maximumFractionDigits:2}).format(tasa_pb/10000);
  summary.textContent += ' Simulación de una futura venta interna por entrada: organizador '
    + money(organizador,f.moneda.value) + ' · Cargo al comprador (' + porcentaje + ') '
    + money(cargo,f.moneda.value) + ' · Total del comprador ' + money(total,f.moneda.value) + '.';
}
for(const key of ['modalidad','precio','moneda'])listing.elements[key].oninput=pricing;
async function publish(id,version) {
  if(!session)return sign('#publicar'+(id?'/'+id:''));
  const needsProfile = !person || person.tipo==='cliente';
  moveProfileToListing(needsProfile);
  if (needsProfile) {
    $('profile-details').open=true;
    fillProfile(true);
  }
  listing.hidden=!!id;
  const result=id?await get(db.from('anuncios').select('*').eq('id',id).eq('anunciante_id',session.user.id).maybeSingle()):null;
  if(version!==routeVersion)return;
  if(id&&!result)throw Error('Anuncio no disponible.');
  listing.reset();populate(listing,false);edit=result;
  $('listing-title').textContent=edit?'Editar anuncio':'Crear anuncio';
  listing.hidden=false;
  if(edit){
    for(const key of ['titulo','categoria','descripcion','municipio','direccion','precio','moneda','cupos','whatsapp','condiciones','instrucciones'])listing.elements[key].value=edit[key]??'';
    listing.elements.municipio.onchange();listing.elements.zona.value=edit.zona;listing.elements.fecha.value=localTime(edit.fecha_inicio);
    listing.elements.modalidad.value=edit.modalidad || (Number(edit.precio) === 0 ? 'gratis_reserva' : 'anterior');
    listing.elements.enlace_externo.value=edit.enlace_externo || '';
  }
  listing.elements.fotos.required=!edit?.imagenes?.length;pricing();promotionAssistant.reset(!!edit?.imagenes?.length);
}
submit(listing,async f=>{
  if (!session || !person || person.tipo==='cliente') throw Error('Guarda tu perfil de organizador antes de enviar el anuncio.');
  const photos=[...listing.elements.fotos.files], uploaded=[];
  if(photos.length>5||photos.some(x=>!['image/jpeg','image/png','image/webp'].includes(x.type)||x.size>5242880))throw Error('Selecciona hasta cinco fotos JPG, PNG o WebP de 5 MB cada una.');
  const starts=new Date(f.fecha+':00-04:00');
  if(!(starts>Date.now()))throw Error('Selecciona una fecha futura.');
  if (f.modalidad === 'anterior' && (!edit || edit.modalidad || Number(edit.precio) <= 0)) throw Error('Selecciona la modalidad del evento.');
  const external = f.modalidad === 'pago_externo' ? officialSaleUrl(f.enlace_externo) : null;
  if (f.modalidad === 'pago_externo' && !external) throw Error('Escribe un enlace HTTPS válido del sitio oficial.');
  const sale={titulo:f.titulo.trim(),descripcion:f.descripcion.trim(),categoria:f.categoria,municipio:f.municipio,zona:f.zona,
    direccion:f.direccion.trim(),whatsapp:f.whatsapp.trim(),condiciones:f.condiciones.trim(),instrucciones:f.instrucciones?.trim() ?? edit?.instrucciones ?? '',
    modalidad:f.modalidad==='anterior'?null:f.modalidad,enlace_externo:external,
    precio:f.modalidad.startsWith('gratis_')?0:Number(f.precio),moneda:f.moneda,cupos:Number(f.cupos),fecha_inicio:starts.toISOString(),estado:'pendiente'};
  const old=edit;
  try{
    for(const file of photos){
      const ext={'image/jpeg':'jpg','image/png':'png','image/webp':'webp'}[file.type];
      const path=session.user.id+'/'+crypto.randomUUID()+'.'+ext;
      await get(db.storage.from('anuncios').upload(path,file,{contentType:file.type}));uploaded.push(path);
    }
    sale.imagenes=uploaded.length?uploaded:old?.imagenes||[];
    if(old)await get(db.from('anuncios').update(sale).eq('anunciante_id',session.user.id).eq('id',old.id).select('id').single());
    else await get(db.from('anuncios').insert({...sale,anunciante_id:session.user.id}).select('id').single());
  }catch(error){if(uploaded.length)await db.storage.from('anuncios').remove(uploaded);throw error}
  if(old?.imagenes?.length&&uploaded.length)await db.storage.from('anuncios').remove(old.imagenes);
  location.hash='#organizador';notify('Anuncio enviado a revisión.');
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
const serviceFeeForm = $('service-fee');
const serviceFeeStatus = $('service-fee-status');
async function loadServiceFee(version) {
  const {data, error} = await db.rpc('tasa_servicio_actual');
  if (version !== routeVersion) return;
  serviceFeeForm.elements.porcentaje.value = error ? '' : data / 100;
  serviceFeeForm.querySelector('button').disabled = !!error;
  serviceFeeStatus.textContent = error ? 'La configuración del cargo aún no está disponible.' : '';
}
submit(serviceFeeForm, async ({porcentaje}) => {
  await get(db.rpc('configurar_tasa_servicio',{nueva_tasa_pb:Math.round(Number(porcentaje)*100)}));
  await administration(routeVersion);
  notify('Cargo por servicio actualizado.');
});
async function administration(version) {
  if(!admin)throw Error('Acceso restringido.');
  void loadServiceFee(version);
  const [data,listings,requests]=await Promise.all([
    get(db.rpc('panel_administrativo')),
    get(db.from('anuncios').select('*').order('creado',{ascending:false})),
    db.from('solicitudes_soporte').select('*').order('creada',{ascending:false}).limit(100)
  ]);
  if(version!==routeVersion)return;
  renderSupportRequests($('admin-support'),requests,true);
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
  for(const r of data.reservas)row($('admin-bookings'),listings.find(a=>a.id===r.anuncio_id)?.titulo||r.anuncio_id,r.estado+' · '+r.cantidad+' plazas · '+money(r.total,r.moneda)+' · '+(r.pagada?'Pago registrado':Number(r.total)===0?'Gratis':'Pago pendiente'));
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
$('logout').onclick=async()=>{try{await get(db.auth.signOut());session=null;profileTarget='';support.reset();supportStatus.textContent='';supportReady=false;updateSupportForm();clearReturn();await refreshAccount();sign('#cuenta');notify('Sesión cerrada.')}catch(e){feedback(e)}};
$('organizer-logout').onclick=$('logout').onclick;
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
  else if(view==='organizador')await organizerDashboard(version);
  else if(view==='publicar')await publish(id,version);
  else if(view==='admin')await administration(version);
}
let recovering=false;
let initialized=false;
db.auth.onAuthStateChange((event,current)=>{
  if(event==='PASSWORD_RECOVERY'){recovering=true;session=current;if(initialized)location.hash='#clave';}
  if(event==='TOKEN_REFRESHED' && current)session=current;
  if(event==='SIGNED_OUT'&&session){session=null;person=null;admin=false;recovering=false;$('admin-link').hidden=true;if(initialized)route().catch(feedback)}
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

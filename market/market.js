import {CATEGORY_NAMES,matchesCategory,categoryValues,canonicalCategory} from './categories.js?v=20261211-categories-8';
import {readHomeFavorites,writeHomeFavorite,syncGuestListingFavorites} from './home-favorites.js?v=20261223-2';
import {attachPoster,prepareUploadedCover,readDraft,saveDraft,deleteDraft} from './organizer-tools.js?v=20261217-form-cartaz-1';
import {attachAssistant,attachKit,renderPerformance} from './impulsa.js?v=20261217-form-cartaz-1';
import {attachTicket,attachValidator} from './tickets.js?v=1';
import {direccionEditorial} from './ubicacion.js';
import {eventCard} from './event-card.js?v=20261216-discovery-2';
import {shareButton} from './share.js?v=20261223-2';
import {markPrice} from './currency.js?v=20261211-bcv-1';
import {esEntradaLibre} from './entrada.js';
import {db,value,money,date,localTime} from './client.js';
import {providerOptions,requireSession,profileValues} from './access-flow.js?v=20261223-1';

const initialAuthHash = new URLSearchParams(location.hash.slice(1));
const initialAuthQuery = new URLSearchParams(location.search);
const embeddedAccess = window.parent!==window && initialAuthQuery.get('embed')==='1';
const officeReview = initialAuthQuery.get('office')==='1';
const reviewId = x => typeof x==='string' && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(x);
let officeNoticeTimer;
if(officeReview)document.documentElement.classList.add('office-review');
function homeAuthMessage(type,payload={}) {
  if(embeddedAccess)window.parent.postMessage({channel:'muevete-home-auth',type,...payload},location.origin);
}
const authReturnType = initialAuthHash.get('type');
const signupReturn = authReturnType === 'signup';
const inviteReturn = authReturnType === 'invite';
const recoveryReturn = authReturnType === 'recovery';
const emailChangeReturn = authReturnType === 'email_change';
const magicReturn = authReturnType === 'magiclink' || authReturnType === 'magic_link';
const authArrivalError = initialAuthHash.get('error_code') || initialAuthQuery.get('error_code') || initialAuthHash.get('error') || initialAuthQuery.get('error');
const authErrorMessage = code => ['otp_expired','flow_state_expired','flow_state_not_found'].includes(code)
  ? 'Este enlace ha caducado o ya fue utilizado. Solicita un nuevo correo desde el acceso a tu cuenta.'
  : 'No se pudo completar el acceso. Inténtalo de nuevo o solicita un nuevo enlace.';
const validReturn = value => typeof value === 'string' && /^#(?:admin(?:\/(?:pendentes|notificacoes|[a-f0-9-]{36}))?|cuenta(?:\/(?:resumen|reservas|entradas|historial|pagos|favoritos|perfil|alertas|seguridad))?|organizador(?:\/(?:resumen|eventos|reservas|ingresos|estadisticas|promociones|planes|publicidad|solicitudes))?|publicar(?:\/(?:nuevo|[a-f0-9-]{36}))?|actividad\/[a-f0-9-]{36})$/i.test(value);
const $ = id => document.getElementById(id);
const ui = ['buscar','actividad','clave','cuenta','organizador','publicar','admin'];
const filters = $('filters'), listing = $('listing'), profile = $('profile');
const promotionAssistant=attachAssistant(listing,db);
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
let reservationJustMade=false;
let noticesRequest=0;
let notificationRefreshTimer;
const access = $('acceso');
const accessEmail = $('login').elements.email;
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
  $('access-role-continue').textContent = accessMode === 'organizador' ? 'Continuar como organizador' : 'Continuar →';
  $('access-mode-summary').textContent = accessMode === 'organizador' ? 'Acceso organizador' : 'Acceso usuario';
  $('access-change-mode').hidden = !accessChoiceAllowed;
}
for (const button of accessRoleButtons) button.onclick = () => {
  if (!accessChoiceAllowed) return;
  accessMode = button.dataset.accessMode === 'organizador' ? 'organizador' : 'cliente';
  renderAccessMode();
};
$('access-role-continue').onclick = () => {
  if (!accessChoiceAllowed) return;
  next = accessMode === 'organizador' ? '#organizador' : '#cuenta';
  accessStep('start');
};
$('access-change-mode').onclick = () => {
  if (accessChoiceAllowed) { $('login').elements.password.value=''; accessStep('role'); }
};

function accessTitle() {
  return accessIntent === 'reserve' ? 'Entra para reservar'
    : accessIntent === 'favorite' ? 'Entra para guardar tu favorito'
    : next.startsWith('#organizador') ? 'Entra en tu espacio organizador'
    : next.startsWith('#publicar') ? 'Entra para publicar tu experiencia'
    : 'Entra en Muévete.hoy';
}
function accessStep(step) {
  if(step==='email')step='login';
  if(step==='register'||step==='recover')$(step).elements.email.value=accessEmail.value.trim();
  if(step==='login'){resetPasswordVisibility();$('login-resend').hidden=true;}
  const start = ['start','email','phone'].includes(step), choose = step === 'role';
  renderAccessMode();
  $('access-role').hidden = !choose;
  const canChangeMode = !choose && accessChoiceAllowed && !['phone','confirm','recover'].includes(step);
  $('access-context-visible').hidden = !canChangeMode;
  $('access-change-mode').hidden = !canChangeMode;
  $('access-confirm').hidden = step !== 'confirm';
  $('access-start').hidden = !start;
  $('access-choices').hidden = step !== 'start';
  $('access-email-entry').hidden = step !== 'email';
  $('phone-verify').hidden = step !== 'phone';
  $('access-email-summary').hidden = step !== 'confirm';
  $('access-email-value').textContent = accessEmail.value.trim();
  for (const id of accessForms) $(id).hidden = id !== step;
  $('access-title').textContent = ({
    role:'¡Bienvenido!',
    start:'¡Bienvenido!',
    email:'Ingresa con tu correo',
    phone:'Verifica tu número',
    login:'Inicia sesión',
    register:'Crea tu cuenta gratis',
    confirm:'Revisa tu correo',
    recover:'Recupera tu contraseña'
  })[step] || accessTitle();
  $('access-description').textContent = ({
    role:'Elige cómo quieres usar Muévete.hoy.',
    start:'Ingresa o crea tu cuenta para continuar.',
    email:'Entra o crea tu cuenta gratis.',
    phone:'Ingresa el código que recibiste.',
    login:'Ingresa con tu correo electrónico para continuar.',
    register:accessMode === 'organizador' ? 'Crea tu cuenta gratis. Después completa tu perfil de organizador para publicar.' : 'Crea tu cuenta gratis para guardar tus planes y reservar actividades.',
    confirm:'Si necesitas activar tu cuenta, recibirás un enlace de confirmación. Revisa también el correo no deseado. Si ya confirmaste tu cuenta, inicia sesión o recupera tu contraseña.',
    recover:'Te enviaremos un enlace para elegir una nueva contraseña.'
  })[step] || 'Inicia sesión o crea una cuenta gratis para continuar.';
  $('access-notice').textContent = '';
  access.scrollTop=0;
  if(embeddedAccess)requestAnimationFrame(()=>{if(access.open){window.scrollTo(0,0);homeAuthMessage('resize',{height:Math.ceil(Math.max(access.scrollHeight,access.getBoundingClientRect().height))});}});
  if (!access.open) return;
  const focus = {
    role:accessRoleButtons.find(button => button.dataset.accessMode === accessMode),
    start:window.matchMedia('(pointer:coarse)').matches?null:$('access-phone'),
    email:accessEmail,
    phone:$('phone-verify').elements.token,
    login:accessEmail.value?$('login').elements.password:accessEmail,
    register:$('register').elements.nombre,
    recover:$('recover').querySelector('button'),
    confirm:$('confirm-login')
  };
  focus[step]?.focus({preventScroll:true});
}
function showAccess() {
  if (!access.open) {
    for (const id of accessForms) $(id).reset();
    const step = accessChoiceAllowed ? 'role' : 'start';
    accessStep(step);
    if(embeddedAccess)access.show();else access.showModal();
    if (step === 'role') accessRoleButtons.find(button => button.dataset.accessMode === accessMode)?.focus();
    else if(!embeddedAccess&&!window.matchMedia('(pointer:coarse)').matches)$('access-phone').focus({preventScroll:true});
  }
}
function dismissAccess() {
  if(embeddedAccess){homeAuthMessage('close');return;}
  location.hash = publicView;
}
$('close-access').onclick = dismissAccess;
$('guest-access').onclick = dismissAccess;
$('role-guest-access').onclick = dismissAccess;
$('email-choice').onclick = () => accessStep('login');
$('email-back').onclick = () => accessStep('start');
$('login-other-methods').onclick = () => { $('login').elements.password.value='';resetPasswordVisibility();accessStep('start'); };
function resetPasswordVisibility(){
  $('login').elements.password.type='password';
  $('toggle-login-password').setAttribute('aria-pressed','false');
  $('toggle-login-password').setAttribute('aria-label','Mostrar contraseña');
  $('password-eye-slash').style.display='';
}
$('toggle-login-password').onclick=()=>{
  const input=$('login').elements.password,show=input.type==='password';
  input.type=show?'text':'password';
  $('toggle-login-password').setAttribute('aria-pressed',String(show));
  $('toggle-login-password').setAttribute('aria-label',show?'Ocultar contraseña':'Mostrar contraseña');
  $('password-eye-slash').style.display=show?'none':'';
};
accessEmail.addEventListener('input',()=>{$('login-resend').hidden=true;});
for(const id of ['register','recover'])$(id).elements.email.addEventListener('input',event=>{accessEmail.value=event.target.value;});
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
  accessStep('email');
};
$('show-register').onclick = () => accessStep('register');
$('show-recover').onclick = () => accessStep('recover');
$('confirm-login').onclick = () => accessStep('login');
$('confirm-recover').onclick = () => accessStep('recover');
let lastConfirmationRequest = 0;
async function resendConfirmation(event) {
  const button = event.currentTarget;
  const email = accessEmail.value.trim();
  if (!email || !accessEmail.checkValidity()) { accessStep('email'); return; }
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
$('register-back').onclick = $('recover-back').onclick = () => { $('login').elements.password.value=''; accessStep('login'); };
function populate(form, all) {
  const f = form.elements;
  setOptions(f.categoria,CATEGORY_NAMES.filter(name=>categories.some(x=>x.nombre===name&&x.activa)&&(name!=='Otros'||!all)),all?'Todas':'Selecciona');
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
  $('org-admin-link').hidden = !admin;
  $('cust-admin-link').hidden = !admin;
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
    if (!matchesCategory(f.categoria,a.categoria)) return false;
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
  const url=new URL('../',location.href);url.searchParams.set('ciudad','caracas');url.searchParams.set('plan','editorial:'+(a.id??a.imagen));url.hash='eventos';const sharing=shareButton(a.titulo,url.href);details.append(sharing.button,sharing.whatsapp,sharing.status);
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
    for (const key of ['municipio','zona']) if (f[key]) q = q.eq(key,f[key]);
    if(f.categoria)q=q.in('categoria',categoryValues(f.categoria));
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
function renderActivityDetails(root,a,{photos,n,leading=[],trailing=[],customerDetails=false}) {
  const hasPrice=a.precio!==null&&a.precio!==''&&Number.isFinite(Number(a.precio));
  const price=customerDetails&&!hasPrice?el('strong','Precio por confirmar'):markPrice(el('strong',quote(a)+' por persona'),a.precio,a.moneda,' por persona');
  const label=!customerDetails?(Number(a.precio)>0?'El pago en línea todavía no está disponible.':'Actividad gratuita con reserva.'):
    !hasPrice?'Actividad informativa. Consulta las condiciones con quien organiza.':
    Number(a.precio)>0?'Actividad de pago. Muévete.hoy no cobra ni procesa pagos en línea.':
    !a.fecha_inicio||!a.cupos?'Actividad gratuita informativa. No requiere reserva en Muévete.hoy.':
    Date.parse(a.fecha_inicio)<=Date.now()?'Esta actividad ya no acepta reservas.':'Actividad gratuita con reserva en Muévete.hoy.';
  const capacity=!customerDetails||(hasPrice&&Number(a.precio)===0&&a.cupos&&Date.parse(a.fecha_inicio)>Date.now())?[el('p',n+' cupos disponibles')]:[];
  root.replaceChildren(...leading,el('h1',a.titulo),photos,el('p',a.descripcion),
    el('p','Organiza '+(a.organizador||'el anunciante')),el('p',[a.municipio,a.zona,a.direccion].filter(Boolean).join(' · ')),
    el('p',date(a.fecha_inicio)+(a.fecha_inicio?' · Hora de Caracas':'')),price,...capacity,
    el('p',a.condiciones),el('p',label),...trailing);
}
const reviewFields='id,titulo,descripcion,organizador,categoria,municipio,zona,direccion,fecha_inicio,precio,moneda,imagenes,condiciones,estado,creado,cupos';
async function showOfficeNotices(version) {
  const panel=$('moderation');
  panel.classList.add('office-review-queue');
  if (version!==routeVersion || !admin) return;
  const refresh=async()=>{
    if (version!==routeVersion || !admin) return;
    if(document.visibilityState==='hidden')return;
    try{
      const listings=await get(db.from('anuncios').select('id,titulo,creado').eq('estado','pendiente').order('creado',{ascending:false}));
      if (version!==routeVersion || !admin) return;
      $('stats').textContent=listings.length===1?'1 anuncio pendiente':listings.length+' anuncios pendientes';
      const notices=listings.filter(a=>reviewId(a.id)).map(a=>{
        const item=el('article',null,'review-entry'),insideOffice=window.parent!==window;
        const href=insideOffice?'https://my-ai-office-mnzn.onrender.com/anuncios-recebidos?anuncio='+encodeURIComponent(a.id):'#admin/'+encodeURIComponent(a.id);
        const view=link('Ver anuncio',href);if(insideOffice)view.target='_top';
        item.append(el('p','Anuncio pendiente de revisión'),el('h3',a.titulo),el('p',date(a.creado)),view);
        return item;
      });
      panel.replaceChildren(action('Actualizar notificaciones',refresh),...(notices.length?notices:[el('p','No hay anuncios nuevos para revisar.')]));
    }catch{if(version===routeVersion)panel.replaceChildren(el('p','No pudimos consultar los anuncios nuevos.'),action('Volver a intentar',refresh));}
  };
  await refresh();
  if(version===routeVersion&&admin)officeNoticeTimer=setInterval(refresh,45000);
}
async function showOfficeReview(version,target='') {
  const panel=$('moderation');
  panel.classList.add('office-review-queue');
  panel.replaceChildren(el('p','Cargando anuncios enviados por organizadores…'));
  let pending=db.from('anuncios').select(reviewFields).eq('estado','pendiente');
  if (target) pending=pending.eq('id',target);
  const listings=await get(pending.order('creado',{ascending:false}));
  if(version!==routeVersion)return;
  $('stats').textContent=listings.length===1?'1 anuncio pendiente':listings.length+' anuncios pendientes';
  panel.replaceChildren(target?link('Ver todos los pendientes','#admin/pendentes','button secondary'):action('Actualizar anuncios',()=>showOfficeReview(routeVersion)));
  if(!listings.length)panel.append(el('p',target?'Este anuncio ya no está pendiente de revisión.':'No hay anuncios pendientes. Los envíos de los organizadores aparecerán aquí.'));
  for(const a of listings){
    const row=el('article',null,'review-entry'),details=el('details'),summary=el('summary','Ver anuncio completo');
    row.append(el('h3',a.titulo),el('p',a.organizador||'Organizador de Muévete.hoy'));
    const body=el('div',null,'review-content'),controls=el('div',null,'review-actions');
    const status=el('p');status.setAttribute('role','status');
    let ready=false;
    const approve=action('Aprobar y publicar',async()=>{
      if(!ready||!details.open||!admin)return;
      const current=await get(db.from('anuncios').select(reviewFields).eq('id',a.id).eq('estado','pendiente').maybeSingle());
      if(!current||JSON.stringify(current)!==JSON.stringify(a)){notify('El anuncio cambió. Revisa la versión actual antes de aprobar.');await showOfficeReview(routeVersion,target);return;}
      await get(db.rpc('moderar_anuncio',{actividad:a.id,nuevo:'publicado',razon:''}));
      notify('Anuncio aprobado y publicado.');await showOfficeReview(routeVersion,target);
    });
    controls.append(approve,el('p','Al pulsar este botón, el anuncio se publica en la agenda real.'));
    controls.hidden=true;
    details.append(summary,body,status,controls);row.append(details);panel.append(row);
    let begun=false;
    async function open(){
      if(begun||!details.open)return;
      begun=true;status.textContent='Cargando fotos y datos del anuncio…';
      try{
        const photos=el('div',null,'photos');
        const availability=await get(db.rpc('cupos_disponibles',{ids:[a.id]}));
        for(const path of (a.imagenes||[])){
          const {signedUrl}=await get(db.storage.from('anuncios').createSignedUrl(path,300));
          if(!signedUrl)throw Error('No pudimos obtener una foto.');
          const image=el('img');image.alt='Foto del anuncio';
          const loaded=new Promise((ok,fail)=>{image.onload=ok;image.onerror=fail;});
          image.src=signedUrl;photos.append(image);await loaded;
        }
        if(!photos.children.length)throw Error('Este anuncio no tiene foto.');
        renderActivityDetails(body,a,{photos,n:availability[0]?.libres??a.cupos??0});
        ready=true;controls.hidden=false;status.textContent='';
      }catch{begun=false;status.textContent='No pudimos cargar la vista completa o sus fotos. Actualiza los anuncios para volver a intentar.';}
    }
    details.addEventListener('toggle',()=>{if(details.open)void open();});
    if(target&&a.id===target){details.open=true;void open();}
  }
}
async function detail(id,version) {
  const root = $('actividad');
  root.replaceChildren(el('p','Cargando actividad…'));
  if (!/^[0-9a-f-]{36}$/i.test(id)) return root.replaceChildren(el('p','Actividad no disponible.'));
  const a = await get(db.from('anuncios').select('*').eq('id',id).maybeSingle());
  if (version !== routeVersion) return;
  if (!a || a.estado!=='publicado') return root.replaceChildren(el('p','Actividad no disponible.'),link('Volver a experiencias','#buscar'));
  if(session&&person)await syncGuestListingFavorites(db,session.user.id).catch(()=>{});
  if(version!==routeVersion)return;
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
    if(!session){writeHomeFavorite(localFavoriteId,!localFavorite);return detail(id,routeVersion);}
    if (!person) return editProfileFor(activity(id));
    if (favorite || localFavorite) {
      if (favorite) await get(db.from('favoritos').delete().eq('usuario_id',session.user.id).eq('anuncio_id',id));
      if (localFavorite) writeHomeFavorite(localFavoriteId,false);
    } else await get(db.from('favoritos').insert({usuario_id:session.user.id,anuncio_id:id}));
    await detail(id,routeVersion);
  });
  renderActivityDetails(root,a,{photos,n,leading:[link('Volver a experiencias','#buscar','')],trailing:[save],customerDetails:true});
  const sharing=shareButton(a.titulo,new URL(location.pathname+'#actividad/'+id,location.origin).href);root.append(sharing.button,sharing.whatsapp,sharing.status);
  if (a.precio==null||a.precio===''||Number(a.precio)!==0||a.anunciante_id===session?.user.id||!a.cupos||!(Date.parse(a.fecha_inicio)>Date.now())) return;
  if (!n) { root.append(el('p','No quedan cupos para este horario.')); return; }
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
    const reservationId=await get(db.rpc('pedir_reserva',{actividad:id,plazas:Number(count)}));
    if(typeof reservationId!=='string'||!reviewId(reservationId))throw new Error('No pudimos verificar la reserva. Consulta Mis reservas antes de intentarlo de nuevo.');
    const saved=await get(db.from('reservas').select('id,estado,cantidad').eq('id',reservationId).eq('cliente_id',session.user.id).maybeSingle());
    if(!saved||!['confirmada','pendiente'].includes(saved.estado))throw new Error('No pudimos verificar el estado. Revisa Mis reservas antes de volver a intentar.');
    reservationJustMade=true;location.hash='#cuenta';
    notify(saved.estado==='confirmada'?'Reserva gratuita confirmada para '+saved.cantidad+' participante(s). Consulta tu entrada en Mis reservas.':'Tu reserva ya existe y está pendiente de confirmación.');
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
  if(!host&&r.id)box.id='customer-reservation-'+r.id;
  if(r.total!==null)box.append(el('p',(Number(r.total)===0?'Gratis':money(r.total,r.moneda))+' · '+(r.pagada?'Pago recibido':Number(r.total)===0?'Sin cobro':'Pago por coordinar')));
  if(host && r.contacto) box.append(el('p','Correo del cliente: '+r.contacto));
  if(!host&&a?.whatsapp&&r.estado==='confirmada')box.append(el('p',a.instrucciones),link('Contactar por WhatsApp','https://wa.me/'+a.whatsapp.replace('+','')));
  if (!host && r.estado === 'confirmada' && r.total != null && Number(r.total)===0) {
    const details = el('details',null,'booking-details');
    details.append(el('summary','Comprobante y entrada QR'));
    if (r.id) details.append(el('small','Referencia de reserva: '+r.id));
    details.append(el('p',(a?.titulo||'Actividad')+' · '+date(a?.fecha_inicio)+' (hora de Venezuela) · '+r.cantidad+' participante(s) · Gratis'));
    attachTicket(details,db,r.id);
    box.append(details);
  }
  const actions=el('div',null,'buttons');box.append(actions);
  function change(name,status) {actions.append(action(name,async()=>{await get(db.rpc('gestionar_reserva',{reserva:r.id,accion:status}));notify('Reserva actualizada.');await (host ? organizerDashboard('reservas',routeVersion) : dashboard(routeVersion))}));}
  if(host&&r.estado==='pendiente'){if(r.total!=null && Number(r.total)===0)change('Confirmar','confirmada');change('Rechazar','rechazada')}
  if(host&&r.estado==='confirmada'&&r.pagada&&Number(r.total)>0)change('Marcar completada','completada');
  if(host&&r.pagada&&Number(r.total)>0)box.append(el('p','Comisión de Muévete.hoy: '+money(Number(r.total)*.15,r.moneda)));
  if (!host && Number(r.total) > 0) {
    actions.append(action('Ver pago', () => {
      selectAccountTab($('account-tab-pagos'));
      ($('account-payment-'+r.id) || $('account-panel-pagos')).focus();
    }));
  }
  if(!host&&['confirmada','pendiente'].includes(r.estado)&&!r.pagada){
    const limit=Math.min(Date.parse(a?.fecha_inicio),a?.cancelacion_hasta?Date.parse(a.cancelacion_hasta):Infinity);
    if(a?.cancelacion_permitida===false||(a?.cancelacion_permitida==null&&a?.condiciones?.trim())){
      box.append(el('p','Consulta al organizador las condiciones de cancelación.'));
    }else if(!Number.isFinite(limit)||Date.now()>=limit){
      box.append(el('p','La cancelación desde Muévete.hoy no está disponible para esta reserva.'));
    }else{
      box.append(el('small','Puedes cancelar hasta '+date(new Date(limit).toISOString())+' (hora de Venezuela).'));
      actions.append(action('Cancelar reserva',async()=>{
        if(!window.confirm('¿Quieres cancelar esta reserva? La entrada quedará invalidada.'))return;
        await get(db.rpc('gestionar_reserva',{reserva:r.id,accion:'cancelada'}));
        notify('Reserva cancelada. Tu código de acceso ya no es válido.');
        await dashboard(routeVersion);
      }));
    }
  }
}
const accountTabs = [...document.querySelectorAll('.account-tabs [role="tab"]')];
const customerTitles={reservas:'Mis reservas',entradas:'Mis entradas',historial:'Historial',pagos:'Mis pagos',favoritos:'Favoritos',perfil:'Mi perfil',alertas:'Notificaciones',seguridad:'Seguridad'};
function selectAccountTab(selected, subview) {
  if(!selected)return;
  const tabName=selected.id.replace('account-tab-','');
  const target=subview||tabName;
  $('cuenta').dataset.customerTab=tabName;
  $('cuenta').dataset.customerView=target;
  $('cust-subpage-heading').hidden=target==='resumen';
  $('cust-subpage-title').textContent=customerTitles[target]||'';
  for (const tab of accountTabs) {
    const active = tab === selected;
    tab.setAttribute('aria-selected', String(active));
    tab.tabIndex = active ? 0 : -1;
    $(tab.getAttribute('aria-controls')).hidden = !active;
  }
  for(const item of $('cust-navigation').querySelectorAll('[data-cust-target]')){
    if(item.dataset.custTarget===target)item.setAttribute('aria-current','page');
    else item.removeAttribute('aria-current');
  }
  updateCustomerEntries();
}
function updateCustomerEntries(){
  const entries=[...$('upcoming').querySelectorAll('details.booking-details')];
  $('cust-no-entries').hidden=$('cuenta').dataset.customerView!=='entradas'||entries.length>0;
  if($('cuenta').dataset.customerView==='entradas')for(const entry of entries)entry.open=true;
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
  $('cust-count-favoritos').textContent=String(new Set(items.map(item=>item[0])).size);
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
// Commercial requests are opt-in inquiries only; no purchases or promotion activation.
const commercialServices=Object.freeze({"impulso":"Impulso rápido","destacado":"Evento destacado","maxima":"Máxima visibilidad","pro":"PRO","business":"Business","publicidad":"Publicidad de marca","vitrina":"Vitrina profesional","newsletter":"Newsletter patrocinada","kit":"Kit personalizado"});
const commercialStates={pendiente:'Pendiente',revisada:'Revisada',rechazada:'Rechazada'};
const commercialKey='mv-commercial-intent-v1';
const requestedCommercial=new URLSearchParams(location.search);
const validCommercial=value=>value==='ver'||Object.hasOwn(commercialServices,value);
let commercialIntent=requestedCommercial.get('servicio');
let commercialEvent=requestedCommercial.get('evento');
try{
 if(validCommercial(commercialIntent))sessionStorage.setItem(commercialKey,JSON.stringify({service:commercialIntent,event:commercialEvent}));
 else if(!commercialIntent&&(authReturnType||initialAuthQuery.has('code')||initialAuthHash.has('access_token'))){const saved=JSON.parse(sessionStorage.getItem(commercialKey)||'null');if(saved&&validCommercial(saved.service)){commercialIntent=saved.service;commercialEvent=saved.event;}}
}catch{}
const commercialForm=$('commercial-form');
const commercialAccountSlot=$('commercial-request').parentElement;
const commercialAccountNext=$('commercial-request').nextElementSibling;
async function loadCommercial(version){
 const panel=$('commercial-request');
 if(!validCommercial(commercialIntent)||!session){panel.hidden=true;return;}
 const user=session.user.id;panel.hidden=false;
 const status=$('commercial-status');
 const history=$('commercial-history');
 try{
  const [requests,events]=await Promise.all([get(db.from('solicitudes_comerciales').select('id,servicio,evento_id,estado,creado').eq('usuario_id',user).order('creado',{ascending:false}).limit(50)),get(db.from('anuncios').select('id,titulo').eq('anunciante_id',user).order('creado',{ascending:false}))]);
  if(version!==routeVersion||session?.user.id!==user)return;
  const eventSelect=commercialForm.elements.evento_id,serviceSelect=commercialForm.elements.servicio;
  const old=eventSelect.value;eventSelect.replaceChildren(new Option('Consulta general',''),...events.map(e=>new Option(e.titulo,e.id)));
  if(events.some(e=>e.id===commercialEvent))eventSelect.value=commercialEvent;else if(events.some(e=>e.id===old))eventSelect.value=old;
  if(Object.hasOwn(commercialServices,commercialIntent)&&!serviceSelect.value)serviceSelect.value=commercialIntent;
  history.replaceChildren(el('h3','Mis solicitudes'));
  if(!requests.length)history.append(el('p','Todavía no tienes solicitudes.'));
  for(const request of requests){const line=el('div');line.append(el('strong',commercialServices[request.servicio]||request.servicio),el('p',[commercialStates[request.estado]||request.estado,request.evento_id?events.find(e=>e.id===request.evento_id)?.titulo||'Evento':'Consulta general',date(request.creado)].join(' · ')));history.append(line);}
 }catch{if(version===routeVersion&&session?.user.id===user)status.textContent='No pudimos cargar tus solicitudes. Recarga la página para volver a intentarlo.';}
}
commercialForm.onsubmit=async event=>{
 event.preventDefault();if(!session)return;
 const user=session.user.id,version=routeVersion,button=event.submitter,status=$('commercial-status');
 const service=commercialForm.elements.servicio.value,eventId=commercialForm.elements.evento_id.value;
 if(!Object.hasOwn(commercialServices,service)||!commercialForm.reportValidity())return;
 if(button)button.disabled=true;status.textContent='Enviando solicitud…';
 try{
  const result=await db.from('solicitudes_comerciales').insert({usuario_id:user,servicio:service,evento_id:eventId||null});
  if(version!==routeVersion||session?.user.id!==user)return;
  if(result.error){status.textContent=result.error.code==='23505'?'Ya tienes una solicitud pendiente para esta opción.':'No se pudo enviar la solicitud. Inténtalo de nuevo.';return;}
  status.textContent='Solicitud registrada. No se ha realizado ningún cargo.';
  await loadCommercial(version);
 }catch{if(version===routeVersion)status.textContent='No se pudo enviar la solicitud. Inténtalo de nuevo.';}finally{if(button)button.disabled=false;}
};
async function loadAdminCommercial(version){
 const root=$('admin-commercial');root.replaceChildren(el('p','Cargando solicitudes…'));
 try{
  const requests=await get(db.from('solicitudes_comerciales').select('*').order('creado',{ascending:false}).limit(100));
  if(version!==routeVersion||!admin)return;
  root.replaceChildren();
  for(const r of requests){const line=row(root,commercialServices[r.servicio]||r.servicio,[commercialStates[r.estado],date(r.creado),'Usuario: '+r.usuario_id,r.evento_id?'Evento: '+r.evento_id:'Consulta general'].join(' · '));
   if(r.estado==='pendiente'){const buttons=el('div',null,'buttons');for(const [label,state] of [['Marcar revisada','revisada'],['Rechazar solicitud','rechazada']])buttons.append(action(label,async()=>{await get(db.from('solicitudes_comerciales').update({estado:state}).eq('id',r.id).select('id').single());await loadAdminCommercial(routeVersion);}));line.append(buttons);}
  }
  if(!requests.length)root.append(el('p','Todavía no hay solicitudes.'));
 }catch{if(version===routeVersion)root.replaceChildren(el('p','No pudimos cargar las solicitudes comerciales.'));}
}


// Customer workspace: every shortcut opens an existing real account function.
const custMenu=$('cust-menu-toggle'), custNavigation=$('cust-navigation');
function setCustomerMenu(open,restoreFocus=false){
 custMenu.setAttribute('aria-expanded',String(open));
 custMenu.setAttribute('aria-label',open?'Cerrar menú de usuario':'Abrir menú de usuario');
 custNavigation.hidden=!open;
 if(restoreFocus)custMenu.focus({preventScroll:true});
}
custMenu.addEventListener('click',()=>setCustomerMenu($('cuenta').hidden?false:custMenu.getAttribute('aria-expanded')!=='true'));
custNavigation.addEventListener('click',event=>{if(event.target.closest('a,button'))setCustomerMenu(false);});
document.addEventListener('click',event=>{if(!custNavigation.hidden&&!custMenu.contains(event.target)&&!custNavigation.contains(event.target))setCustomerMenu(false);});
document.addEventListener('keydown',event=>{if(event.key==='Escape'&&!custNavigation.hidden){event.preventDefault();setCustomerMenu(false,true);}});
$('cust-menu-logout').addEventListener('click',()=>{setCustomerMenu(false);$('logout').click();});
function customerTarget(target){
 const special={entradas:'reservas',historial:'reservas',alertas:'perfil',seguridad:'perfil'};
 const tab=special[target]||target;
 const selected=$('account-tab-'+tab);if(!selected)return;
 selectAccountTab(selected,target);
 if(target==='perfil')$('profile-details').open=true;
 if(target==='alertas')$('cust-notification-details').open=true;
 if(target==='seguridad')$('email-details').open=true;
 requestAnimationFrame(()=>{
   window.scrollTo({top:0,behavior:'auto'});
   if(target!=='resumen')$('cust-subpage-title').focus({preventScroll:true});
 });
}
document.addEventListener('click',event=>{const target=event.target.closest('[data-cust-target]');if(!target||$('cuenta').hidden)return;customerTarget(target.dataset.custTarget);});
function customerIdentity(){
 const metadata=session?.user?.user_metadata||{};
 $('cust-name').textContent=person?.nombre||metadata.nombre||metadata.full_name||'Mi espacio';
 const avatar=$('cust-avatar-photo');avatar.hidden=true;avatar.removeAttribute('src');
 try{const source=new URL(metadata.avatar_url||metadata.picture||'');if(source.protocol==='https:'){avatar.onload=()=>{avatar.hidden=false;};avatar.onerror=()=>{avatar.hidden=true;};avatar.src=source.href;}}catch{}
}
function customerUpcoming(bookings,user){
 return bookings.filter(r=>r.cliente_id===user&&['pendiente','confirmada'].includes(r.estado)&&(!r.anuncio?.fecha_inicio||Date.parse(r.anuncio.fecha_inicio)>Date.now())).sort((a,b)=>(Date.parse(a.anuncio?.fecha_inicio)||Infinity)-(Date.parse(b.anuncio?.fecha_inicio)||Infinity));
}
let customerPhotoGeneration=0;
async function hydrateCustomerReservations(bookings,user,version){
 const generation=++customerPhotoGeneration;
 const ids=[...new Set(customerUpcoming(bookings,user).slice(0,3).map(r=>r.anuncio?.id||r.anuncio_id).filter(Boolean))];
 if(!ids.length)return;
 try{
  // Read only the existing catalogue records visible under the user's normal RLS rules.
  const result=await db.from('anuncios').select('id,imagenes,zona,municipio').in('id',ids);
  if(result.error||version!==routeVersion||session?.user.id!==user||generation!==customerPhotoGeneration)return;
  const details=new Map((result.data||[]).map(a=>[a.id,a]));
  if(!details.size)return;
  renderCustomerOverview(bookings.map(r=>r.cliente_id===user&&details.has(r.anuncio?.id||r.anuncio_id)?{...r,anuncio:{...r.anuncio,...details.get(r.anuncio?.id||r.anuncio_id)}}:r),user);
 }catch{/* Leave the existing reservation details visible if the image is unavailable. */}
}
function renderCustomerOverview(bookings,user){
 const own=bookings.filter(r=>r.cliente_id===user);
 const upcoming=customerUpcoming(bookings,user);
 $('cust-count-reservas').textContent=String(own.filter(r=>!['cancelada','rechazada'].includes(r.estado)).length);
 $('cust-count-pendientes').textContent=String(upcoming.filter(r=>r.estado==='pendiente').length);
 const root=$('cust-recent-list');root.replaceChildren();
 if(!upcoming.length){const emptyCard=el('div',null,'cust-empty');emptyCard.append(el('strong','Todavía no tienes reservas próximas.'),el('p','Descubre actividades y empieza a crear tus planes.'),link('Explorar actividades →','../#eventos','cust-outline'));root.append(emptyCard);return;}
 for(const r of upcoming.slice(0,3)){
  const a=r.anuncio||{},card=el('article',null,'cust-reservation'),thumb=el('div',null,'cust-reservation-thumb'),copy=el('div',null,'cust-reservation-copy'),actions=el('div',null,'cust-reservation-actions');
  thumb.setAttribute('aria-hidden','true');thumb.innerHTML="<svg class=\"\" aria-hidden=\"true\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M3 6h18v4a2 2 0 0 0 0 4v4H3v-4a2 2 0 0 0 0-4zm10 0v2m0 3v2m0 3v2\"/></svg>";
  if(a.imagenes?.[0])void photo(a.imagenes[0],thumb).catch(()=>{});
  copy.append(el('strong',a.titulo||'Actividad'),el('small',date(a.fecha_inicio)),el('small',[a.zona,a.municipio].filter(Boolean).join(' · ')||'Ubicación en la reserva'));
  const status=el('span',r.estado==='confirmada'?'Confirmada':'Pendiente','cust-status');status.dataset.state=r.estado;
  const open=action(r.estado==='confirmada'?'Ver entradas':'Ver reserva',()=>{customerTarget('reservas');const detail=document.getElementById('customer-reservation-'+r.id);if(detail){const entry=detail.querySelector('details.booking-details');if(entry)entry.open=true;requestAnimationFrame(()=>detail.scrollIntoView({block:'center',behavior:'auto'}));}});open.className='cust-outline';
  actions.append(status,open);card.append(thumb,copy,actions);root.append(card);
 }
}

async function dashboard(version, requestedView) {
  if(!session)return sign('#cuenta');
  const user=session.user.id;
  customerIdentity();
  $('organizer-link').hidden = false;
  $('account-email').textContent=session.user.email||'No disponible';
  if($('commercial-request').parentElement!==commercialAccountSlot)commercialAccountSlot.insertBefore($('commercial-request'),commercialAccountNext);
  void loadCommercial(version);
  fillProfile();
  if (profileTarget || initialAuthQuery.get('perfil')==='1' || initialAuthQuery.get('perfil')==='organizador') {
    selectAccountTab($('account-tab-perfil'));
    $('profile-details').open=true;
    if(initialAuthQuery.get('perfil')==='1'||initialAuthQuery.get('perfil')==='organizador')$('profile-details').open=true;
    if(initialAuthQuery.get('perfil')==='organizador'&&(!person||person.tipo==='cliente')){profile.elements.tipo.value='particular';profile.elements.tipo.onchange();}
  }
  else if (reservationJustMade) {reservationJustMade=false;selectAccountTab($('account-tab-reservas'));}
  else if (requestedView && Object.hasOwn(customerTitles,requestedView)) customerTarget(requestedView);
  else if (initialAuthQuery.get('notificaciones') === '1') customerTarget('alertas');
  else if (initialAuthQuery.get('favoritos') === '1') selectAccountTab($('account-tab-favoritos'));
  if(!$('cuenta').dataset.customerTab)selectAccountTab($('account-tab-resumen'));
  const favorites = db.from('favoritos').select('anuncio_id,anuncio:anuncios(id,titulo,zona,municipio,precio,moneda,fecha_inicio,estado,imagenes)').eq('usuario_id',user).order('creado',{ascending:false});
  $('favorites').replaceChildren(el('p','Cargando favoritos…'));
  const showFavorites = (async()=>{
    await syncGuestListingFavorites(db,user).catch(()=>{});
    if(version!==routeVersion||session?.user.id!==user)return;
    const localIds=readHomeFavorites();
    const result = await favorites;
    await renderFavorites(user,version,result.data || [],localIds);
    if (result.error && version === routeVersion && session?.user.id === user) {
      $('cust-count-favoritos').textContent='—';
      $('favorites').prepend(el('p','No pudimos cargar los favoritos de tu cuenta. Inténtalo de nuevo.'));
    }
  })();
  const [bookings] = await Promise.all([get(db.rpc('minhas_reservas')),showFavorites]);
  if(version!==routeVersion||session?.user.id!==user)return;
  renderCustomerOverview(bookings,user);
  void hydrateCustomerReservations(bookings,user,version);
  for(const key of ['upcoming','history','account-payments'])$(key).replaceChildren();
  for(const r of bookings){
    if(r.cliente_id===user){
      const current=['pendiente','confirmada'].includes(r.estado)&&(!r.anuncio?.fecha_inicio||((r.estado==='confirmada'&&r.total!=null&&Number(r.total)===0)?(Date.parse(r.anuncio.fecha_fin)||Date.parse(r.anuncio.fecha_inicio)+12*3600000):Date.parse(r.anuncio.fecha_inicio))>Date.now());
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
  updateCustomerEntries();

  empty($('account-payments'),'Todavía no tienes pagos registrados.');
  clearTimeout(notificationRefreshTimer);
  await refreshCustomerNotices(user,version);
}
async function refreshCustomerNotices(user,version) {
  const sequence=++noticesRequest;
  const avisos=$('notificaciones'), button=$('cust-alert-dot').parentElement;
  const isCurrent=()=>sequence===noticesRequest&&version===routeVersion&&session?.user.id===user&&!$('cuenta').hidden;
  if(!isCurrent())return;
  try {
    const [mensajes,count]=await Promise.all([
      get(db.from('notificaciones').select('id,mensaje,creada,leida').eq('usuario_id',user).order('id',{ascending:false}).limit(50)),
      db.from('notificaciones').select('id',{count:'exact',head:true}).eq('usuario_id',user).eq('leida',false)
    ]);
    if(!isCurrent())return;
    if(count.error)throw count.error;
    const unread=count.count||0;
    $('cust-alert-dot').hidden=!unread;
    button.setAttribute('aria-label',unread?'Notificaciones: '+unread+' sin leer':'Notificaciones');
    avisos.replaceChildren();
    for(const aviso of mensajes){
      const bloque=row(avisos,aviso.mensaje,date(aviso.creada));
      if(!aviso.leida)bloque.append(action('Marcar como leída',async()=>{
        if(session?.user.id!==user)return;
        await get(db.from('notificaciones').update({leida:true}).eq('id',aviso.id).eq('usuario_id',user).select('id').single());
        clearTimeout(notificationRefreshTimer);
        await refreshCustomerNotices(user,version);
      }));
    }
    empty(avisos,'Todavía no tienes notificaciones.');
  } catch {
    if(isCurrent()) {avisos.replaceChildren(el('p','No pudimos actualizar las notificaciones. Inténtalo otra vez.'),action('Volver a intentar',()=>refreshCustomerNotices(user,version)));}
  } finally {
    if(isCurrent()) {
      clearTimeout(notificationRefreshTimer);
      if(!document.hidden)notificationRefreshTimer=setTimeout(()=>void refreshCustomerNotices(user,version),90000);
    }
  }
}
document.addEventListener('visibilitychange',()=>{
  clearTimeout(notificationRefreshTimer);
  if(!document.hidden&&session?.user.id&&!$('cuenta').hidden)void refreshCustomerNotices(session.user.id,routeVersion);
});
const organizerViews = ['resumen','eventos','reservas','ingresos','estadisticas','promociones','planes','publicidad','solicitudes'];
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
      if(initialAuthQuery.get('kit')==='1'&&event.estado==='publicado'){const kit=card.querySelector('details.imp-panel');if(kit)kit.open=true;}
      if(event.estado==='publicado')card.append(link('Promocionar','?servicio=destacado&evento='+encodeURIComponent(event.id)+'#organizador/solicitudes','button secondary'));
      if (event.estado==='publicado') card.append(action('Pausar',async()=>{
        await get(db.from('anuncios').update({estado:'pausado'}).eq('id',event.id));
        await organizerDashboard('eventos',routeVersion);
      }));
    }
  }
  empty(root,eventFilter?'No hay eventos con este estado.':'Todavía no tienes eventos. Crea uno para empezar.');
  if(initialAuthQuery.get('kit')==='1'&&!organizerEvents.some(a=>a.estado==='publicado'))root.prepend(el('p','Tu kit de promoción estará disponible cuando tengas un evento publicado.'));
}
for (const button of eventFilters) button.onclick = () => {
  eventFilter = button.dataset.status;
  for (const filter of eventFilters) filter.setAttribute('aria-pressed',String(filter === button));
  renderOrganizerEvents();
};
const orgMenu=$('org-menu-toggle'), orgNavigation=$('org-navigation'), orgHeader=$('org-header-actions');
function setOrgMenu(open,restoreFocus=false){
 orgMenu.setAttribute('aria-expanded',String(open));
 orgMenu.setAttribute('aria-label',open?'Cerrar menú del organizador':'Abrir menú del organizador');
 orgNavigation.hidden=!open;
 if(restoreFocus)orgMenu.focus({preventScroll:true});
}
orgMenu.addEventListener('click',()=>setOrgMenu(orgMenu.getAttribute('aria-expanded')!=='true'));
orgNavigation.addEventListener('click',event=>{if(event.target.closest('a'))setOrgMenu(false);});
document.addEventListener('click',event=>{if(!orgNavigation.hidden&&!orgHeader.contains(event.target))setOrgMenu(false);});
document.addEventListener('keydown',event=>{if(event.key==='Escape'&&!orgNavigation.hidden){event.preventDefault();setOrgMenu(false,true);}});
$('org-logout').addEventListener('click',()=>{setOrgMenu(false);$('logout').click();});
function setOrganizerHeader(active){
 setOrgMenu(false);
 orgHeader.hidden=!active;
 document.body.dataset.organizerWorkspace=String(active);
}
function renderOrganizerSummary(listings,bookings,user){
 $('org-name').textContent=person?.empresa||person?.nombre||'Tu perfil';
 const recent=$('org-recent-list');recent.replaceChildren();
 const items=listings.slice(0,4);
 if(!items.length){recent.append(el('p','Todavía no tienes eventos.'),link('Publicar mi primera actividad','#publicar/nuevo','org-button')); }
 for(const event of items){
  const card=el('div',null,'org-recent-row'),thumb=el('div',null,'org-thumb'),description=el('div');
  thumb.setAttribute('aria-hidden','true');
  if(event.imagenes?.[0])void photo(event.imagenes[0],thumb).catch(()=>{});
  description.append(el('strong',event.titulo||'Evento sin título'),el('small',[event.municipio,event.fecha_inicio&&date(event.fecha_inicio)].filter(Boolean).join(' · ')));
  const state=el('span',eventStates[event.estado]||event.estado,'event-status');state.dataset.status=event.estado;description.append(state);
  card.append(thumb,description,link('Gestionar','#publicar/'+event.id,''));recent.append(card);
 }
 const month=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Caracas',year:'numeric',month:'2-digit'}).format(new Date());
 const inMonth=value=>{const time=Date.parse(value||'');return Number.isFinite(time)&&new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Caracas',year:'numeric',month:'2-digit'}).format(new Date(time))===month;};
 const relevant=bookings.filter(r=>r.cliente_id!==user);
 const dated=relevant.filter(r=>inMonth(r.creado||r.creada));
 const confirmed=dated.filter(r=>['confirmada','completada'].includes(r.estado));
 $('org-count-events').textContent=String(listings.filter(a=>inMonth(a.creado)).length);
 $('org-count-bookings').textContent=String(dated.length);
 $('org-count-attendees').textContent=String(confirmed.reduce((n,r)=>n+Number(r.cantidad||0),0));
 $('org-metrics-note').textContent='Registros de este mes (hora de Venezuela). No incluye registros sin fecha. Las vistas aún no se miden.';
}
function renderOrganizerIncome(root,bookings,user){
 const totals={};for(const r of bookings){if(r.cliente_id===user||!r.pagada||!['confirmada','completada'].includes(r.estado)||Number(r.total)<=0)continue;const cents=Math.round(Number(r.total)*100),fee=Math.round(cents*.15);const item=totals[r.moneda]||{gross:0,fee:0};item.gross+=cents;item.fee+=fee;totals[r.moneda]=item;}
 const card=el('section',null,'org-income');card.append(el('h2','Pagos registrados y comisión'));
 if(!Object.keys(totals).length)card.append(el('p','Todavía no hay pagos registrados.'));
 for(const [currency,t] of Object.entries(totals)){const line=el('div',null,'row');line.append(el('h3',currency),el('p','Ingresos brutos: '+money(t.gross/100,currency)),el('p','Comisión del 15 %: '+money(t.fee/100,currency)),el('p','Importe estimado para el organizador: '+money((t.gross-t.fee)/100,currency)));card.append(line);}
 card.append(el('p','Importes calculados a partir de pagos registrados. No constituyen una liquidación bancaria ni un saldo disponible para retirar.'));root.append(card);
}

async function organizerDashboard(view,version) {
  if(!session)return sign('#organizador');
  // Every signed-in user may explore their own organizer workspace. Publishing still requires an organizer profile.
  const user = session.user.id;
  const panel = organizerViews.includes(view) ? view : 'resumen';
  for (const name of organizerViews) $('organizer-'+name).hidden = name !== panel;
  for (const nav of orgNavigation.querySelectorAll('[data-organizer-view]')) {
    if (nav.dataset.organizerView === panel) nav.setAttribute('aria-current','page');
    else nav.removeAttribute('aria-current');
  }
  for (const key of ['listings','incoming','imp-performance','org-statistics','org-recent-list']) $(key).replaceChildren(el('p','Cargando…'));
  $('org-name').textContent=person?.empresa||person?.nombre||'Tu organizador';
  const needsProfile=!person||person.tipo==='cliente';
  $('org-onboarding').hidden=!needsProfile;
  $('org-plan-label').textContent=needsProfile?'Cuenta gratuita':'Publicación gratuita';
  if(panel==='solicitudes'){
    if(!validCommercial(commercialIntent))commercialIntent='ver';
    $('org-commercial-slot').append($('commercial-request'));
    await loadCommercial(version);
    if(version!==routeVersion)return;
  }
  const [listings,bookings,draft] = await Promise.all([
    get(db.from('anuncios').select('*').eq('anunciante_id',user).order('creado',{ascending:false})),
    get(db.rpc('minhas_reservas')),
    readDraft(user).catch(()=>null)
  ]);
  if (version !== routeVersion || session?.user.id !== user) return;
  const ids = new Set(listings.map(event=>event.id));
  const incoming = bookings.filter(reservation=>ids.has(reservation.anuncio_id));
  organizerEvents = listings;
  organizerDraft = draft ? {...draft.fields,id:draft.id,estado:'borrador'} : null;
  renderOrganizerEvents();
  $('incoming').replaceChildren();
  for (const reservation of incoming) booking($('incoming'),reservation,true);
  empty($('incoming'),'Todavía no recibiste reservas.');
  attachValidator($('incoming'),db);
  renderPerformance($('imp-performance'),listings,incoming,user);
  renderOrganizerIncome($('imp-performance'),incoming,user);
  renderPerformance($('org-statistics'),listings,incoming,user);
  renderOrganizerSummary(listings,incoming,user);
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
function focusOrganizerProfile() {
  const details = $('profile-details');
  details.open = true;
  profile.elements.nombre.focus();
}
function moveProfileToListing(required) {
  const slot = $('listing-profile-slot');
  (required ? slot : $('account-profile-slot')).append($('profile-details'));
  slot.hidden = !required;
  $('listing-submit').textContent = required ? 'Completar perfil' : 'Enviar a revisión';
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
  const target=profileTarget || (savingForListing || button?.id==='profile-publish'?'#publicar':initialAuthQuery.get('perfil')==='organizador'?'#organizador':'#cuenta');
  if(target.startsWith('#publicar') && f.tipo==='cliente') throw Error('Selecciona Organizador particular o empresa para publicar.');
  const values=profileValues(f,session?.user.id);
  const saved=await get(db.from('perfiles').upsert(values).select('id,nombre,tipo,empresa,telefono,zona').single());
  if(session?.user.id!==values.id)return;
  person=saved;
  profileTarget='';next='#cuenta';notify('Perfil actualizado.');
  if (savingForListing && location.hash.startsWith('#publicar') && person && person.tipo!=='cliente') {
    moveProfileToListing(false);
    $('listing-progress-label').focus();
  } else if (target!=='#cuenta') location.hash=target;
  else await dashboard(routeVersion);
});
const listingSteps = [...listing.querySelectorAll(':scope > fieldset')];
const stepNames = ['Datos del evento','Ubicación y contacto','Entradas y revisión'];
let listingStep = 0;
let stagedPhotos = [];
let posterCover = null;
let openedDraft = null;
const poster = attachPoster(listing,selection=>{
  posterCover = selection;
  updatePhotoRequirement();
});

/* Live listing preview: no extra database writes, only local form values and existing media. */
const listingPreview=$('listing-preview');
let previewUrl='',previewKey=null,previewTitle='',previewDate='',previewVersion=0,previewTimer=0;
function previewText(){
  if(!listingPreview)return;
  const f=listing.elements;
  $('listing-description-count').textContent=f.descripcion.value.length+' / '+f.descripcion.maxLength;
  $('listing-preview-title').textContent=f.titulo.value.trim()||'Nombre de tu evento';
  $('listing-preview-category').textContent=f.categoria.value||'Categoría';
  let when='Fecha y hora';
  if(f.fecha.value){try{when=new Intl.DateTimeFormat('es-VE',{dateStyle:'medium',timeStyle:'short',timeZone:'America/Caracas'}).format(new Date(f.fecha.value+':00-04:00'));}catch{}}
  $('listing-preview-date').textContent=when;
  $('listing-preview-place').textContent=[f.direccion.value.trim(),f.zona.value,f.municipio.value].filter(Boolean).join(' · ')||'Lugar del evento';
  $('listing-preview-price').textContent=f.modalidad.value==='gratis'?'Gratis':Number(f.precio.value)>0?money(Number(f.precio.value),f.moneda.value):'Precio por definir';
  $('listing-preview-capacity').textContent=Number(f.cupos.value)>0?f.cupos.value+' cupos':'Cupos por definir';
  $('listing-preview-photo-count').textContent=[...f.fotos.files,...stagedPhotos].length?([...f.fotos.files,...stagedPhotos].length+' foto(s) seleccionada(s)'):(posterCover?'Afiche seleccionado':edit?.imagenes?.length?'Fotos actuales del evento':'JPG, PNG o WebP · hasta 5 MB por foto');
}
function clearPreviewImage(){
  if(previewUrl){URL.revokeObjectURL(previewUrl);previewUrl='';}
  const img=$('listing-preview-image');if(!img)return;
  img.hidden=true;img.removeAttribute('src');$('listing-preview-empty').hidden=false;
}
function previewPhoto(){
  if(!listingPreview)return;
  const f=listing.elements, file=f.fotos.files[0]||stagedPhotos[0], existing=edit?.imagenes?.[0];
  const key=posterCover||file||existing||null;
  const title=f.titulo.value,dateValue=f.fecha.value;
  if(key===previewKey&&(!posterCover||(title===previewTitle&&dateValue===previewDate)))return;
  const changed=key!==previewKey;previewKey=key;previewTitle=title;previewDate=dateValue;
  const version=++previewVersion;clearTimeout(previewTimer);
  if(changed)clearPreviewImage();
  if(!key)return;
  previewTimer=setTimeout(async()=>{
    try{
      let src;
      if(posterCover){
        const blob=await poster.renderCover(posterCover,{title,start:dateValue?new Date(dateValue+':00-04:00'):null});
        if(version!==previewVersion)return;
        clearPreviewImage();previewUrl=URL.createObjectURL(blob);src=previewUrl;
      }else if(file){
        if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>5242880)return;
        if(version!==previewVersion)return;
        previewUrl=URL.createObjectURL(file);src=previewUrl;
      }else{
        const {signedUrl}=await get(db.storage.from('anuncios').createSignedUrl(existing,300));
        if(version!==previewVersion)return;src=signedUrl;
      }
      if(!src||version!==previewVersion)return;
      const img=$('listing-preview-image');img.onload=()=>{if(version===previewVersion){img.hidden=false;$('listing-preview-empty').hidden=true;}};
      img.onerror=()=>{if(version===previewVersion)clearPreviewImage();};
      img.src=src;
    }catch{if(version===previewVersion)clearPreviewImage();}
  },posterCover?180:0);
}
function refreshListingPreview(){previewText();previewPhoto();}
if(listingPreview){
  $('listing-upload-preview').addEventListener('click',()=>listing.elements.fotos.click());
  $('listing-create-image').addEventListener('click',()=>$('open-poster').click());
  listing.addEventListener('input',refreshListingPreview);
  listing.addEventListener('change',refreshListingPreview);
}

const draftButton = $('listing-draft');
function showListingDraftStatus(message) {
  const status = $('listing-draft-status');
  status.textContent = message;
  status.hidden = !message;
}
function listingStepTo(index) {
  listingStep = index;
  listing.dataset.step=String(index+1);
  listingSteps.forEach((section,position)=>section.hidden = position !== index);
  $('listing-progress').value = index+1;
  $('listing-progress-label').textContent = 'Paso '+(index+1)+' de 3';
  $('listing-progress-label').setAttribute('aria-label','Paso '+(index+1)+' de 3: '+stepNames[index]);
  $('listing-back').hidden = index === 0;
  $('listing-next').hidden = index === listingSteps.length-1;
  $('listing-submit').hidden = !$('listing-next').hidden;
  refreshListingPreview();
}
function validateListingStep(index) {
  const invalid = [...listingSteps[index].querySelectorAll('input,select,textarea')].find(field=>!field.validity.valid);
  const start = listing.elements.fecha;
  const badDate = index === 0 && start.value && !(Date.parse(start.value+':00-04:00') > Date.now());
  if (!invalid && !badDate) return true;
  listingStepTo(index);
  if (invalid) {
    if(invalid===listing.elements.fotos&&listingPreview){$('listing-upload-preview').focus();notify('Añade una foto o crea un afiche para la portada.');}
    else{invalid.focus();invalid.reportValidity();}
  }
  else {
    start.focus();
    notify('Selecciona una fecha futura.');
  }
  return false;
}
$('listing-next').onclick = () => {
  if (!validateListingStep(listingStep)) return;
  listingStepTo(listingStep+1);
  $('listing-progress-label').focus();
};
$('listing-back').onclick = () => { listingStepTo(listingStep-1); $('listing-progress-label').focus(); };
function updatePhotoRequirement() {
  listing.elements.fotos.required = !edit?.imagenes?.length && !posterCover && !stagedPhotos.length;
  $('remove-poster').hidden = !posterCover;
  $('poster-cover-message').textContent = posterCover ? 'El cartel se usará como portada.' :
    stagedPhotos.length ? 'Fotos recuperadas del borrador.' : '';
  refreshListingPreview();
}
$('remove-poster').onclick = () => {
  posterCover = null;
  updatePhotoRequirement();
  $('open-poster').focus();
};
listing.elements.fotos.addEventListener('change',()=>{
  if (listing.elements.fotos.files.length) { stagedPhotos = []; posterCover = null; }
  updatePhotoRequirement();
});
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
    step:listingStep,photos:[...listing.elements.fotos.files,...stagedPhotos],cover:posterCover
  };
  draftButton.disabled = true;
  try {
    const previous = await readDraft(user);
    if (version !== routeVersion || session?.user.id !== user) return;
    if (previous && !sameDraft(previous,openedDraft)
        && !confirm('Ya tienes otro borrador en este dispositivo. ¿Quieres reemplazarlo?')) return;
    await saveDraft(user,draft);
    if (version !== routeVersion || session?.user.id !== user) return;
    openedDraft = draft;
    showListingDraftStatus('Borrador guardado en este dispositivo.');
  } catch {
    showListingDraftStatus('No pudimos guardar el borrador en este dispositivo. Mantén esta página abierta.');
  } finally { draftButton.disabled = false; }
};
function pricing() {
  const f = listing.elements, free = f.modalidad.value === 'gratis';
  f.precio.disabled = free;
  f.instrucciones.required = !free;
  const summary = $('listing-estimate');
  summary.replaceChildren();
  if (free) {
    summary.append(el('p','Actividad gratuita. La reserva no tiene cargo.'));
    return;
  }
  const price = Math.round((Number(f.precio.value)||0)*100);
  if (!price) return;
  const fee = Math.round(price*demoServiceFeePercent/100);
  const items = [['Precio de la entrada',price],['Cargo al comprador ('+demoServiceFeePercent+' %)',fee],['Total del comprador',price+fee]];
  const breakdown = el('dl');
  for (const [label,amount] of items) breakdown.append(el('dt',label),el('dd',money(amount/100,f.moneda.value)));
  summary.append(el('small','Simulación de venta interna. El pago en línea todavía no está disponible.'),breakdown);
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
  showListingDraftStatus('');
  $('listing-title').textContent=edit?'Editar evento':'Publicar evento';
  listing.hidden=false;
  if(edit){
    for(const key of ['titulo','categoria','descripcion','municipio','direccion','precio','moneda','cupos','whatsapp','condiciones','instrucciones'])listing.elements[key].value=edit[key]??'';
    listing.elements.municipio.onchange();listing.elements.zona.value=edit.zona;listing.elements.fecha.value=localTime(edit.fecha_inicio);
    listing.elements.categoria.value=canonicalCategory(edit.categoria);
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
  }, posterCover?.theme);
  updatePhotoRequirement();
  const savedStep=Number.isInteger(matchingDraft?.step)&&matchingDraft.step>=0&&matchingDraft.step<listingSteps.length?matchingDraft.step:0;
  listingStepTo(savedStep>0&&(!listing.elements.fecha.value||!listing.elements.direccion.value)?0:savedStep);
  pricing();
  promotionAssistant.reset(!!(edit?.imagenes?.length || stagedPhotos.length || posterCover));
  $('listing-guide-status').hidden=true;$('listing-guide-status').textContent='';
  refreshListingPreview();
}
submit(listing,async f=>{
  if (!session) return sign('#publicar');
  if (!person || person.tipo === 'cliente') {
    focusOrganizerProfile();
    return;
  }
  if (listingStep !== listingSteps.length-1 || !listingSteps.every((_,index)=>validateListingStep(index))) return;
  const user = session.user.id, version = routeVersion, old = edit, draft = openedDraft;
  const selectedPhotos = [...listing.elements.fotos.files,...stagedPhotos];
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
    precio:f.modalidad==='gratis'?0:Number(f.precio),moneda:f.moneda,cupos:Number(f.cupos),comision_aceptada:!!f.comision,fecha_inicio:starts.toISOString(),estado:'pendiente'};
  try{
    for(const file of photos){
      const ext={'image/jpeg':'jpg','image/png':'png','image/webp':'webp'}[file.type];
      const path=user+'/'+crypto.randomUUID()+'.'+ext;
      await get(db.storage.from('anuncios').upload(path,file,{contentType:file.type}));uploaded.push(path);
    }
    if (session?.user.id !== user) throw Error('Tu sesión ha caducado.');
    sale.imagenes=selectedPhotos.length?uploaded:[...uploaded,...(old?.imagenes||[])].slice(0,5);
    if(old)await get(db.from('anuncios').update(sale).eq('anunciante_id',user).eq('id',old.id).select('id').single());
    else await get(db.from('anuncios').insert({...sale,anunciante_id:user}).select('id').single());
  }catch(error){if(uploaded.length)await db.storage.from('anuncios').remove(uploaded);throw error}
  const unused = (old?.imagenes||[]).filter(image=>!sale.imagenes.includes(image));
  if (unused.length) await db.storage.from('anuncios').remove(unused);
  const saved = draft && await readDraft(user).catch(()=>null);
  if (sameDraft(saved,draft)) await deleteDraft(user).catch(()=>{});
  if (version === routeVersion && session?.user.id === user) {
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
async function administration(version,id='') {
  if(!admin)throw Error('Acceso restringido.');
  if(id==='notificacoes'||id==='pendentes'||reviewId(id)||officeReview){
    document.documentElement.classList.add('office-review');
    return id==='notificacoes'?showOfficeNotices(version):showOfficeReview(version,reviewId(id)?id:'');
  }
  void loadAdminCommercial(version);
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
    homeAuthMessage('done',{target:['#publicar','#organizador','#cuenta'].includes(target)?target:'#cuenta'});
    return;
  }
  clearReturn();
  if (access.open) access.close();
  location.hash = validReturn(target) || ['#clave','#admin'].includes(target) ? target : '#cuenta';
}
// The public Auth settings determine availability; provider secrets stay on the server.
let phoneDeliveryReady = false;
let otpPhone = '', otpChannel = '', lastPhoneRequest = 0, requestingPhone = false;
function venezuelanPhone(input) {
  let n=String(input).replace(/[\s()-]/g,'');
  if(n.startsWith('+58'))n=n.slice(3);
  else if(n.startsWith('58')&&n.length===12)n=n.slice(2);
  if(n.startsWith('0'))n=n.slice(1);
  if(!/^4\d{9}$/.test(n))throw Error('Ingresa un número móvil venezolano válido, por ejemplo 412 123 4567.');
  return '+58'+n;
}
async function requestPhone(phone,channel) {
  if(!phoneDeliveryReady)throw Error('El acceso por teléfono aún no está disponible.');
  if(!['sms','whatsapp'].includes(channel))throw Error('Selecciona un método de envío.');
  if(requestingPhone)return;
  if(Date.now()-lastPhoneRequest<60000)throw Error('Espera un minuto antes de solicitar otro código.');
  requestingPhone=true;lastPhoneRequest=Date.now();
  try{
    try{await get(db.auth.signInWithOtp({phone,options:{channel,shouldCreateUser:true}}));}catch(e){if(['sms_send_failed','phone_provider_disabled','otp_disabled','unexpected_failure'].includes(e?.code))throw Error('No pudimos enviar el código. Intenta otro método de acceso.');throw e;}
    otpPhone=phone;otpChannel=channel;
    $('phone-destination').textContent='Código enviado a '+phone+' por '+(channel==='whatsapp'?'WhatsApp':'SMS')+'.';
    $('phone-verify').reset();
    accessStep('phone');
  }finally{requestingPhone=false;}
}
submit($('phone-access'),async(f,b)=>requestPhone(venezuelanPhone(f.phone),b?.value));
$('phone-change').onclick=()=>{otpPhone='';otpChannel='';$('phone-verify').reset();accessStep('start');};
$('phone-resend').onclick=async()=>{if(!otpPhone)return;const b=$('phone-resend');b.disabled=true;try{await requestPhone(otpPhone,otpChannel);notify('Código solicitado nuevamente.');}catch(e){feedback(e);}finally{b.disabled=false;}};
submit($('phone-verify'),async f=>{
  if(!otpPhone||!/^\d{6}$/.test(f.token))throw Error('Ingresa el código de seis dígitos.');
  const data=await get(db.auth.verifyOtp({phone:otpPhone,token:f.token,type:'sms'}));
  if(!data.session)throw Error('No se pudo iniciar sesión. Inténtalo nuevamente.');
  session=data.session;otpPhone='';otpChannel='';$('phone-verify').reset();
  await refreshAccount();finishAccess(next);notify('Sesión iniciada.');
});
async function enableGoogle() {
  const settings = await fetch(db.supabaseUrl+'/auth/v1/settings',{headers:{apikey:db.supabaseKey}});
  if (!settings.ok) throw Error();
  const providers = providerOptions(await settings.json());
  const phoneEnabled = providers.phone;
  phoneDeliveryReady = phoneEnabled;
  $('phone-access').hidden=false;
  $('phone-divider').hidden=false;
  // Enable phone controls only when the server exposes the phone provider.
  $('phone-whatsapp').disabled = $('phone-sms').disabled = !phoneEnabled || !phoneDeliveryReady;
  $('access-phone').disabled = !phoneEnabled || !phoneDeliveryReady;
  $('phone-status').hidden = phoneEnabled && phoneDeliveryReady;
  $('phone-status').textContent = 'El acceso por teléfono (+58) aún no está disponible. Puedes entrar con Google o correo.';
  $('google-login').disabled = !providers.google;
  $('google-status').hidden = !!providers.google;
  $('google-status').textContent = 'El acceso con Google estará disponible próximamente.';
}
enableGoogle().catch(()=>{$('phone-access').hidden=false;$('phone-divider').hidden=false;$('phone-status').hidden=false;$('phone-status').textContent='No pudimos comprobar el acceso por teléfono. Continúa con tu correo.';$('access-phone').disabled=true;$('google-login').disabled=true;$('google-status').hidden=false;$('google-status').textContent = 'No pudimos comprobar Google. Puedes continuar con tu correo o recargar la página.';});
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
  if(!email||!accessEmail.checkValidity()){accessEmail.reportValidity();return;}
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
  let data;
  try {data=await get(db.auth.signInWithPassword({email:f.email.trim(),password:f.password}));}
  catch(error){if(error?.code==='email_not_confirmed')$('login-resend').hidden=false;throw error;}
  session=requireSession(data);await refreshAccount();
  $('login').reset();finishAccess(next);notify('Sesión iniciada.');
});
submit($('register'),async f=>{
  accessEmail.value=f.email.trim();
  rememberReturn();
  const nombre=f.nombre.trim();
  if(!nombre)throw Error('Escribe tu nombre para crear tu cuenta.');
  const data=await get(db.auth.signUp({email:accessEmail.value,password:f.password,options:{data:{nombre},emailRedirectTo:callback()}}));
  $('register').elements.password.value = '';
  if(data.session){
    session=requireSession(data);
    await refreshAccount();
    finishAccess(next);
    notify('¡Bienvenido a Muévete.hoy! Tu cuenta ha sido creada correctamente.');
    return;
  }
  lastConfirmationRequest = Date.now();
  accessStep('confirm');
  access.scrollTop = 0;
});
submit($('recover'),async f=>{accessEmail.value=f.email.trim();await get(db.auth.resetPasswordForEmail(accessEmail.value,{redirectTo:callback()}));notify('Si existe la cuenta, recibirás un enlace para cambiar tu contraseña.');});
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
  clearInterval(officeNoticeTimer);
  const version=++routeVersion;
  const menuToggle=document.querySelector('header .mv-menu-toggle[aria-expanded="true"]');
  if(menuToggle)menuToggle.click();
  setOrgMenu(false);
  setCustomerMenu(false);
  const [name,id]=location.hash.slice(1).split('/');
  if (name!=='publicar' && !$('listing-profile-slot').hidden) moveProfileToListing(false);
  if (name==='acceso') {
    setOrganizerHeader(false);
    if (session && !accessChoiceAllowed) { finishAccess(next);return; }
    if (session && accessChoiceAllowed) { showAccess();return; }
    if (!['buscar','actividad'].some(page=>!$(page).hidden)) {
      for (const page of ui) $(page).hidden = page!=='buscar';
      search().catch(feedback);
    }
    showAccess();
    return;
  }
  if (access.open) access.close();
  const view=ui.includes(name)?name:'buscar';
  if(view!=='organizador'&&$('commercial-request').parentElement!==commercialAccountSlot)commercialAccountSlot.insertBefore($('commercial-request'),commercialAccountNext);
  if(view!=='cuenta' && view!=='publicar') profileTarget='';
  if(view!=='clave'){$('password').reset();$('security-code').hidden=true;$('password').elements.nonce.required=false;}
  if (view==='buscar'||view==='actividad') publicView=location.hash||'#buscar';
  if(!session&&['cuenta','organizador','publicar','admin','clave'].includes(view))return sign('#'+name+(id?'/'+id:''));
  if(view==='admin'&&!admin){location.hash='#cuenta';notify('Acceso restringido.');return}
  for(const page of ui)$(page).hidden=page!==view;
  setOrganizerHeader(view==='organizador'||view==='publicar');
  if(view==='cuenta')selectAccountTab($('account-tab-resumen'));
  const workspaceLink=document.querySelector('header .org-header-workspace');
  if(view==='organizador')workspaceLink?.setAttribute('aria-current','page');else workspaceLink?.removeAttribute('aria-current');
  if(view==='buscar')await search();
  else if(view==='actividad')await detail(id||'',version);
  else if(view==='cuenta')await dashboard(version,id);
  else if(view==='organizador')await organizerDashboard(id,version);
  else if(view==='publicar')await publish(id,version);
  else if(view==='admin')await administration(version,id||'');
}
let recovering=false;
let initialized=false;
db.auth.onAuthStateChange((event,current)=>{
  if(event==='PASSWORD_RECOVERY'){recovering=true;session=current;if(initialized)location.hash='#clave';}
  if((event==='TOKEN_REFRESHED'||event==='USER_UPDATED') && current?.user.id===session?.user.id){
    session=current;
    if(!$('cuenta').hidden)$('account-email').textContent=current.user.email||'No disponible';
  }
  if(event==='SIGNED_OUT'&&session){$('cust-name').textContent='Mi espacio';$('cust-avatar-photo').hidden=true;$('cust-avatar-photo').removeAttribute('src');for(const id of ['cust-count-reservas','cust-count-favoritos','cust-count-pendientes'])$(id).textContent='—';$('cust-recent-list').replaceChildren();$('cust-alert-dot').hidden=true;$('account-email').textContent='';profile.reset();$('account-email-change').reset();$('password').reset();for(const id of ['favorites','reservations','notificaciones','account-payments'])$(id)?.replaceChildren();setDemo(false);session=null;person=null;admin=false;recovering=false;$('admin-link').hidden=true;$('org-admin-link').hidden=true;$('cust-admin-link').hidden=true;setCustomerMenu(false);setOrganizerHeader(false);if(initialized)route().catch(feedback)}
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
  }else if((recovering||recoveryReturn||inviteReturn)&&session){
    clearReturn();recovering=recovering||recoveryReturn;location.hash='#clave';
  }else if(session&&!embeddedAccess&&(initialAuthQuery.has('code')||initialAuthHash.has('access_token')||authReturnType)){
    const pending=readReturn();
    if(validReturn(pending))finishAccess(pending);
    else if(signupReturn||magicReturn||emailChangeReturn||authReturnType==='invite')finishAccess('#cuenta');
  }
  if(embeddedAccess){
    const intent=initialAuthQuery.get('intent');
    next=intent==='publicar'?'#publicar':intent==='organizador'?'#organizador':'#cuenta';
    accessChoiceAllowed=next==='#cuenta';
    accessMode=accessChoiceAllowed?'cliente':'organizador';
    showAccess();
    const measure=()=>Math.ceil(Math.max(access.scrollHeight,access.getBoundingClientRect().height));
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
  window.addEventListener('hashchange',()=>{if(/^#(?:organizador|publicar)(?:\/|$)/.test(location.hash))window.scrollTo({top:0,behavior:'auto'});route().catch(feedback);});
  await route();
  if(authArrivalError)notify(authErrorMessage(authArrivalError));
  else if(sessionError)notify(sessionError);
  else if(session?.user?.email_confirmed_at && signupReturn)notify('¡Bienvenido a Muévete.hoy! Tu correo está confirmado.');
  else if(session&&inviteReturn)notify('¡Bienvenido a Muévete.hoy! Elige tu contraseña para completar el acceso.');
  else if(session&&emailChangeReturn)notify('Revisa tu correo actual en Mi espacio. Si falta una confirmación, completa el enlace restante.');
  else if(session&&magicReturn)notify('Sesión iniciada correctamente.');
})().catch(error=>{console.error(error);feedback(error);if(!initialized&&!access.open){const notice=$('notice');notice.hidden=false;notice.style.display='block';const retry=link('Abrir acceso','./access-24.html?intent='+((location.hash.startsWith('#organizador'))?'organizador':(location.hash.startsWith('#publicar'))?'publicar':'cuenta'));notice.append(document.createTextNode(' '),retry);}});

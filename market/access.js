// Authentication-only entry point: independent of catalogue and organizer UI.
import {db,value} from './client.js';
const $=id=>document.getElementById(id);
const initialAuthQuery=new URLSearchParams(location.search);
const embeddedAccess=window.parent!==window&&initialAuthQuery.get('embed')==='1';
function homeAuthMessage(type,payload={}){if(embeddedAccess)window.parent.postMessage({channel:'muevete-home-auth',type,...payload},location.origin);}
const validReturn=value=>['#cuenta','#organizador','#publicar'].includes(value);
let session=null,next='#cuenta',publicView='#buscar',accessIntent='',accessMode='cliente',accessChoiceAllowed=true;
const access=$('acceso'),accessEmail=$('login').elements.email,accessForms=['login','register','recover'];
const selected=form=>Object.fromEntries(new FormData(form));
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

const notify=t=>{$('access-notice').textContent=t};
const feedback=e=>notify(messages[e?.code]||'No se pudo completar la operación. Inténtalo de nuevo.');
const get=async result=>value(await result);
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

function renderExistingSession(){
 $('access-existing-session').hidden=!session;
}
$('access-continue-session').onclick=async()=>{
 const button=$('access-continue-session');button.disabled=true;
 try{
  const result=await db.auth.getSession();
  if(result.error)throw result.error;
  session=result.data.session;
  renderExistingSession();
  if(!session){notify('Tu sesión ha caducado. Inicia sesión de nuevo.');return;}
  finishAccess(next);
 }catch(error){feedback(error);}finally{button.disabled=false;}
};
$('access-other-account').onclick=async()=>{
 const button=$('access-other-account');button.disabled=true;
 try{
  await get(db.auth.signOut({scope:'local'}));
  session=null;clearReturn();
  accessStep('start');
  notify('Puedes iniciar sesión o crear una cuenta.');
 }catch(error){feedback(error);}finally{button.disabled=false;}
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
  renderExistingSession();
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
  location.assign('../');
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
  location.assign(new URL(validReturn(target)?target:'#cuenta',new URL('./',location.href)).href);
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
  const {external} = await settings.json();
  const phoneEnabled = external?.phone === true;
  phoneDeliveryReady = phoneEnabled;
  // Enable phone controls only when the server exposes the phone provider.
  $('phone-whatsapp').disabled = $('phone-sms').disabled = !phoneEnabled || !phoneDeliveryReady;
  $('access-phone').disabled = !phoneEnabled || !phoneDeliveryReady;
  $('phone-status').hidden = phoneEnabled && phoneDeliveryReady;
  $('phone-status').textContent = 'El acceso por teléfono aún no está disponible. Puedes entrar con Google o correo.';
  $('google-login').disabled = !external?.google;
  $('google-status').hidden = !!external?.google;
  $('google-status').textContent = 'El acceso con Google estará disponible próximamente.';
}
enableGoogle().catch(()=>{$('phone-status').textContent='No pudimos comprobar el acceso por teléfono. Continúa con tu correo.';$('access-phone').disabled=true;$('google-login').disabled=true;$('google-status').hidden=false;$('google-status').textContent = 'No pudimos comprobar Google. Puedes continuar con tu correo o recargar la página.';});
$('google-login').onclick = async () => {
  const button = $('google-login');
  button.disabled = true;
  try {
    rememberReturn();
    const data=await get(db.auth.signInWithOAuth({provider:'google',options:{redirectTo:callback(),...(embeddedAccess?{skipBrowserRedirect:true}:{})}}));
    if(embeddedAccess&&data?.url)homeAuthMessage('oauth',{url:data.url});
    else if(embeddedAccess)throw Error('No se pudo iniciar el acceso con Google.');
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

submit($('login'),async f=>{
  let data;
  try {data=await get(db.auth.signInWithPassword({email:f.email.trim(),password:f.password}));}
  catch(error){if(error?.code==='email_not_confirmed')$('login-resend').hidden=false;throw error;}
  session=data.session;await refreshAccount();
  $('login').reset();finishAccess(next);notify('Sesión iniciada.');
});
submit($('register'),async f=>{
  accessEmail.value=f.email.trim();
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
submit($('recover'),async f=>{accessEmail.value=f.email.trim();await get(db.auth.resetPasswordForEmail(accessEmail.value,{redirectTo:callback()}));notify('Si existe la cuenta, recibirás un enlace para cambiar tu contraseña.');});

async function refreshAccount(){} // Marketplace loads the user's real profile after authentication.

const intent=initialAuthQuery.get('intent');next=intent==='publicar'?'#publicar':intent==='organizador'?'#organizador':'#cuenta';accessChoiceAllowed=next==='#cuenta';accessMode=accessChoiceAllowed?'cliente':'organizador';
showAccess();
const measure=()=>Math.ceil(Math.max(access.scrollHeight,access.getBoundingClientRect().height));
const report=()=>homeAuthMessage('resize',{height:Math.max(100,measure())});
homeAuthMessage('ready',{height:Math.max(100,measure())});
if(typeof ResizeObserver==='function')new ResizeObserver(report).observe(access);
window.addEventListener('resize',report);
window.addEventListener('keydown',event=>{if(embeddedAccess&&event.key==='Escape'){event.preventDefault();dismissAccess();}});
db.auth.getSession().then(result=>{if(result.error){notify('No pudimos comprobar tu sesión. Puedes iniciar sesión de nuevo.');return;}session=result.data.session;renderExistingSession();}).catch(()=>notify('No pudimos comprobar tu sesión. Puedes iniciar sesión de nuevo.'));

/** Shared customer access behavior; no provider credentials or privileged writes. */
export function providerOptions(settings) {
  const {external} = settings || {};
  // /settings says which provider is enabled, not that any delivery channel works.
  // Phone remains disabled until deployment has verified real +58 OTP delivery.
  return {
    google: external?.google === true,
    phone: false
  };
}

export function requireSession(data) {
  if (!data?.session?.user?.id) throw Error('No pudimos iniciar sesión. Inténtalo de nuevo.');
  return data.session;
}

export function profileValues(fields, userId) {
  if (!userId) throw Error('Inicia sesión para guardar tu perfil.');
  const nombre = String(fields.nombre ?? '').trim();
  if (!nombre) throw Error('Escribe tu nombre para guardar el perfil.');
  if (!['cliente', 'particular', 'empresa'].includes(fields.tipo)) throw Error('Selecciona el tipo de perfil.');
  const empresa = fields.tipo === 'empresa' ? String(fields.empresa ?? '').trim() : null;
  if (fields.tipo === 'empresa' && !empresa) throw Error('Escribe el nombre de la empresa.');
  return {id: userId,nombre,tipo:fields.tipo,empresa,telefono:String(fields.telefono ?? '').trim(),zona:String(fields.zona ?? '').trim()};
}

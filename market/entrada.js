export function esEntradaLibre(etiqueta) {
  return /^(gratis|entrada libre|entrada gratuita)(\b|$)/i.test((etiqueta || '').trim());
}

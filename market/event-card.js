import {db,date,money} from './client.js';
import {markPrice} from './currency.js?v=20261211-bcv-1';

export function eventCard(event, href, available) {
  const node = (tag, cls, text) => {
    const element = document.createElement(tag);
    element.className = cls;
    if (text != null) element.textContent = text;
    return element;
  };
  const card = node('article','agenda-card');
  const cover = node('div','agenda-cover');
  const path = event.imagenes?.[0];
  if (path) db.storage.from('anuncios').createSignedUrl(path,300).then(({data})=>{
    if (!data?.signedUrl) return;
    const img = new Image();
    img.alt = '';
    img.loading = 'lazy';
    img.src = data.signedUrl;
    cover.prepend(img);
  }).catch(()=>{});
  if (event.categoria) cover.append(node('span','agenda-category',event.categoria));
  const body = node('div','agenda-body');
  const title = node('h3','',event.titulo);
  const free=event.precio!=null&&Number(event.precio)===0;
  const label=free&&Number(available)>0?'Reservar gratis':'Más información';
  const link = node('a','agenda-action',label);
  link.href = href;
  link.setAttribute('aria-label',label+': '+event.titulo);
  body.append(node('p','agenda-date',date(event.fecha_inicio)),node('p','agenda-place',[event.direccion,event.zona,event.municipio && 'Municipio: '+event.municipio].filter(Boolean).join(' · ')),title);
  if (event.organizador) body.append(node('p','agenda-host',event.organizador));
  const amount=event.precio==null||event.precio===''?null:Number(event.precio);
  const known=Number.isFinite(amount)&&amount>=0;
  const price=node('strong','agenda-price',!known?'Precio por confirmar':amount===0?'Gratis':money(amount,event.moneda));
  body.append(known?markPrice(price,amount,event.moneda):price);
  if (available != null) body.append(node('small','',available+' cupos disponibles'));
  body.append(link);
  card.append(cover,body);
  return card;
}

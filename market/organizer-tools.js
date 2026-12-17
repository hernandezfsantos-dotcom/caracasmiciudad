function draftStore(key, operation, value) {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('muevete-organizer', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('drafts');
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      const transaction = db.transaction('drafts', operation === 'get' ? 'readonly' : 'readwrite');
      const store = transaction.objectStore('drafts');
      const result = operation === 'put' ? store.put(value, key) : store[operation](key);
      transaction.oncomplete = () => { db.close(); resolve(result.result); };
      transaction.onabort = () => { db.close(); reject(transaction.error); };
    };
  });
}
export const readDraft = key => draftStore(key, 'get');
export const saveDraft = (key, value) => draftStore(key, 'put', value);
export const deleteDraft = key => draftStore(key, 'delete');

// The Caracas home cards and marketplace results use 16:10.
const cardCover = {width:1200,height:750};
// The shared 3:2 cards crop the sides of the same cover.
const safeCoverWidth = cardCover.height * 3 / 2;
function jpegFile(canvas, filename) {
  return new Promise((resolve,reject) => canvas.toBlob(blob => {
    if (!blob) reject(Error('No pudimos preparar la imagen.'));
    else resolve(new File([blob],filename,{type:blob.type}));
  },'image/jpeg',.9));
}

export async function prepareUploadedCover(photo) {
  const image = await createImageBitmap(photo).catch(()=>{
    throw Error('No pudimos abrir la imagen de portada. Selecciona una foto JPG, PNG o WebP.');
  });
  try {
    const canvas = document.createElement('canvas');
    const {width,height} = cardCover;
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    context.fillStyle = '#f0ece6';
    context.fillRect(0,0,width,height);
    // Keep uploaded text and logos inside both card crops without stretching.
    const scale = Math.min(safeCoverWidth/image.width,height/image.height);
    const w = image.width*scale, h = image.height*scale;
    context.drawImage(image,(width-w)/2,(height-h)/2,w,h);
    return await jpegFile(canvas,'portada-muevete.jpg');
  } finally { image.close(); }
}

export function attachPoster(form, apply, generateBackground) {
  const $ = id => document.getElementById(id);
  const dialog = $('poster-dialog'), canvas = $('poster-canvas'), input = $('poster-photo');
  const status = $('poster-status'), use = $('poster-apply'), download = $('poster-download');
  const formats = [...dialog.querySelectorAll('[data-poster-format]')];
  let bitmap, sourcePhoto, generated = false, theme, format = 'cover', version = 0;
  const themes = [...dialog.querySelectorAll('[data-poster-theme]')];
  const palettes = {festival:['#332052','#a9325a','#ffcb05'],noche:['#102036','#245f79','#60dfcd'],taller:['#3b231d','#a0482a','#ffce82']};
  function selectTheme(value) {
    theme = Object.hasOwn(palettes,value) ? value : null;
    for (const option of themes) option.setAttribute('aria-pressed',String(option.dataset.posterTheme === theme));
  }
  let fallbackSource, lastFormPhoto;
  function draw(canvas,bitmap,format,{title,start},style,ai = false) {
    canvas.width = format === 'cover' ? cardCover.width : 1080;
    canvas.height = format === 'cover' ? cardCover.height : format === 'square' ? 1080 : 1920;
    const context = canvas.getContext('2d');
    const {width, height} = canvas;
    if (bitmap) {
      const scale = Math.max(width / bitmap.width, height / bitmap.height);
      const w = bitmap.width * scale, h = bitmap.height * scale;
      context.drawImage(bitmap, (width-w)/2, (height-h)/2, w, h);
    } else {
      const [dark,light,accent] = palettes[style];
      const background = context.createLinearGradient(0,0,width,height*.75);
      background.addColorStop(0,dark);
      background.addColorStop(1,light);
      context.fillStyle = background;
      context.fillRect(0,0,width,height);
      context.globalAlpha = .25;
      context.fillStyle = accent;
      context.beginPath();
      context.arc(width*.78,height*.25,width*.24,0,Math.PI*2);
      context.fill();
      context.globalAlpha = 1;
      context.strokeStyle = accent;
      context.lineWidth = 6;
      context.beginPath();
      context.moveTo(68,86);
      context.lineTo(width*.35,86);
      context.stroke();
    }
    const gradient = context.createLinearGradient(0,height*.4,0,height);
    gradient.addColorStop(0,'transparent');
    gradient.addColorStop(1,'#111');
    context.fillStyle = gradient;
    context.fillRect(0,0,width,height);
    title = title.trim() || 'Mi evento';
    const lines = [];
    let line = '';
    context.font = 'bold 66px sans-serif';
    for (const word of title.split(/\s+/)) {
      const next = line ? line+' '+word : word;
      if (line && context.measureText(next).width > width-128) {
        lines.push(line);
        line = word;
      } else line = next;
    }
    if (line) lines.push(line);
    context.fillStyle = 'white';
    lines.forEach((text,index) => context.fillText(text,64,height-208-(lines.length-1-index)*74,width-128));
    context.font = '40px sans-serif';
    if (start && !Number.isNaN(+start)) {
      const date = new Intl.DateTimeFormat('es-VE',{timeZone:'America/Caracas',dateStyle:'medium',timeStyle:'short'});
      context.fillText(date.format(start),64,height-128,width-128);
    }
    context.fillStyle = '#ffcb05';
    context.fillRect(64,height-92,8,36);
    context.fillStyle = 'white';
    context.fillText('Muévete.hoy',86,height-60,width-150);
    if(ai){ context.font='24px sans-serif'; context.fillText('Ilustración generada con IA',86,56,width-150); }
  }
  function paint() {
    if (!bitmap && !theme) return;
    const date = form.elements.fecha.value;
    const start = date ? new Date(date+':00-04:00') : null;
    draw(canvas,bitmap,format,{title:form.elements.titulo.value,start},theme,generated);
    canvas.hidden = false;
    use.disabled = download.disabled = false;
    status.textContent = form.elements.fecha.value ? '' : 'La fecha se añadirá al cartel cuando completes el formulario.';
  }
  async function load(source, ai = false) {
    const turn = ++version;
    use.disabled = download.disabled = true;
    generated = false;
    bitmap?.close();
    bitmap = null;
    sourcePhoto = null;
    selectTheme(null);
    canvas.hidden = true;
    status.textContent = 'Preparando el cartel…';
    try {
      const photo = await source;
      if (turn !== version) return;
      if (!photo) {
        status.textContent = 'Sube una foto o elige una plantilla sin foto.';
        return;
      }
      if (!['image/jpeg','image/png','image/webp'].includes(photo.type) || photo.size > 5242880) {
        status.textContent = 'Selecciona una imagen JPG, PNG o WebP de hasta 5 MB.';
        return;
      }
      const image = await createImageBitmap(photo);
      if (turn !== version) { image.close(); return; }
      bitmap?.close();
      bitmap = image;
      sourcePhoto = photo;
      generated = ai;
      paint();
    } catch (error) {
      if (turn !== version) return;
      bitmap?.close();
      bitmap = null;
      status.textContent = ai ? error.message || 'No se pudo crear la ilustración.' : 'No pudimos abrir la foto. Selecciona una imagen JPG, PNG o WebP.';
    }
  }
  $('open-poster').onclick = () => {
    dialog.showModal();
    const photo = form.elements.fotos.files[0];
    if (photo && photo !== lastFormPhoto) {
      lastFormPhoto = photo;
      void load(photo);
    } else if (bitmap || theme) paint();
    else if (fallbackSource) void load(fallbackSource(),generated);

  };
  const ai = $('poster-ai');
  if(generateBackground){
    ai.disabled=false;
    ai.onclick=async()=>{
      ai.disabled=true;
      const task=load(generateBackground(form.elements.categoria.value),true);
      status.textContent='Creando una ilustración…';
      try{await task;}finally{ai.disabled=false;}
    };
  }
  $('poster-close').onclick = () => dialog.close();
  input.onchange = () => {
    const [photo] = input.files;
    if (!photo) return;
    input.value = '';
    void load(photo);
  };
  for (const option of themes) option.onclick = () => {
    version++;
    bitmap?.close();
    bitmap = null;
    sourcePhoto = null;
    selectTheme(option.dataset.posterTheme);
    paint();
  };
  for (const button of formats) button.onclick = () => {
    format = button.dataset.posterFormat;
    for (const option of formats) option.setAttribute('aria-pressed',String(option === button));
    paint();
  };
  async function finish(callback) {
    use.disabled = download.disabled = true;
    try { await callback(await jpegFile(canvas,'cartel-muevete.jpg')); }
    catch (error) { status.textContent = error.message; }
    finally { use.disabled = download.disabled = !bitmap && !theme; }
  }
  use.onclick = () => {
    if (!sourcePhoto && !theme) return;
    apply(theme ? {theme} : {photo:sourcePhoto,generated});
    dialog.close();
  };
  download.onclick = () => finish(file => {
    const url = URL.createObjectURL(file), anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = file.name;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url),1000);
  });
  function reset(existing,existingTheme,existingGenerated=false) {
    generated=existingGenerated;
    version++;
    fallbackSource = existing;
    lastFormPhoto = null;
    format = 'cover';
    for (const option of formats) option.setAttribute('aria-pressed',String(option.dataset.posterFormat === format));
    bitmap?.close();
    bitmap = null;
    sourcePhoto = null;
    input.value = '';
    use.disabled = download.disabled = true;
    canvas.hidden = true;
    status.textContent = 'Sube una foto o elige una plantilla sin foto.';
    selectTheme(existingTheme);
  }
  async function renderCover({photo,theme:style,generated:ai},details) {
    const image = photo ? await createImageBitmap(photo) : null;
    if (!image && !Object.hasOwn(palettes,style)) throw Error('Selecciona una portada válida.');
    try {
      const target = document.createElement('canvas');
      draw(target,image,'cover',details,style,ai);
      return await jpegFile(target,'portada-muevete.jpg');
    } finally { image?.close(); }
  }
  return {reset,renderCover};
}

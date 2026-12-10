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

export function attachPoster(form, apply) {
  const $ = id => document.getElementById(id);
  const dialog = $('poster-dialog'), canvas = $('poster-canvas'), input = $('poster-photo');
  const status = $('poster-status'), use = $('poster-apply'), download = $('poster-download');
  const formats = [...dialog.querySelectorAll('[data-poster-format]')];
  let bitmap, sourcePhoto, format = 'square', version = 0;
  let fallbackSource, lastFormPhoto;
  function draw(canvas,bitmap,format,{title,start}) {
    canvas.width = 1080;
    canvas.height = format === 'square' ? 1080 : 1920;
    const context = canvas.getContext('2d');
    const {width, height} = canvas;
    const scale = Math.max(width / bitmap.width, height / bitmap.height);
    const w = bitmap.width * scale, h = bitmap.height * scale;
    context.drawImage(bitmap, (width-w)/2, (height-h)/2, w, h);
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
    if (!Number.isNaN(+start)) {
      const date = new Intl.DateTimeFormat('es-VE',{timeZone:'America/Caracas',dateStyle:'medium',timeStyle:'short'});
      context.fillText(date.format(start),64,height-128,width-128);
    }
    context.fillStyle = '#ffcb05';
    context.fillRect(64,height-92,8,36);
    context.fillStyle = 'white';
    context.fillText('Muévete.hoy',86,height-60,width-150);
  }
  function paint() {
    if (!bitmap) return;
    draw(canvas,bitmap,format,{title:form.elements.titulo.value,start:new Date(form.elements.fecha.value+':00-04:00')});
    canvas.hidden = false;
    use.disabled = download.disabled = false;
    status.textContent = form.elements.fecha.value ? '' : 'La fecha se añadirá al cartel cuando completes el formulario.';
  }
  async function load(source) {
    const turn = ++version;
    use.disabled = download.disabled = true;
    bitmap?.close();
    bitmap = null;
    sourcePhoto = null;
    canvas.hidden = true;
    status.textContent = 'Preparando el cartel…';
    try {
      const photo = await source;
      if (turn !== version) return;
      if (!photo) {
        status.textContent = 'Selecciona una foto para crear el cartel.';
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
      paint();
    } catch {
      if (turn !== version) return;
      bitmap?.close();
      bitmap = null;
      status.textContent = 'No pudimos abrir la foto. Selecciona una imagen JPG, PNG o WebP.';
    }
  }
  $('open-poster').onclick = () => {
    dialog.showModal();
    const photo = form.elements.fotos.files[0];
    if (photo && photo !== lastFormPhoto) {
      lastFormPhoto = photo;
      void load(photo);
    } else if (bitmap) paint();
    else if (fallbackSource) void load(fallbackSource());

  };
  $('poster-close').onclick = () => dialog.close();
  input.onchange = () => {
    const [photo] = input.files;
    if (!photo) return;
    input.value = '';
    void load(photo);
  };
  for (const button of formats) button.onclick = () => {
    format = button.dataset.posterFormat;
    for (const option of formats) option.setAttribute('aria-pressed',String(option === button));
    paint();
  };
  const makeFile = async (target = canvas) => {
    const blob = await new Promise(resolve => target.toBlob(resolve,'image/jpeg',.9));
    if (!blob) throw Error('No pudimos crear el cartel.');
    return new File([blob],'cartel-muevete.jpg',{type:blob.type});
  };
  async function finish(callback) {
    use.disabled = download.disabled = true;
    try { await callback(await makeFile()); }
    catch (error) { status.textContent = error.message; }
    finally { use.disabled = download.disabled = !bitmap; }
  }
  use.onclick = () => {
    if (!sourcePhoto) return;
    apply({photo:sourcePhoto,format});
    dialog.close();
  };
  download.onclick = () => finish(file => {
    const url = URL.createObjectURL(file), anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = file.name;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url),1000);
  });
  function reset(existing, selectedFormat = 'square') {
    version++;
    fallbackSource = existing;
    lastFormPhoto = null;
    format = selectedFormat;
    for (const option of formats) option.setAttribute('aria-pressed',String(option.dataset.posterFormat === format));
    bitmap?.close();
    bitmap = null;
    sourcePhoto = null;
    input.value = '';
    use.disabled = download.disabled = true;
    canvas.hidden = true;
    status.textContent = 'Selecciona una foto para crear el cartel.';
  }
  async function renderCover({photo,format},details) {
    const image = await createImageBitmap(photo);
    try {
      const target = document.createElement('canvas');
      draw(target,image,format,details);
      return await makeFile(target);
    } finally { image.close(); }
  }
  return {reset,renderCover};
}

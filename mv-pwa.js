if ('serviceWorker' in navigator && window.isSecureContext && !window.frameElement) {
  window.addEventListener('load', () => {
    const base = document.querySelector('link[rel="manifest"]')?.href;
    if (base) navigator.serviceWorker.register(new URL('mv-sw.js', base), {updateViaCache:'none'}).catch(() => {});
  }, {once:true});
}

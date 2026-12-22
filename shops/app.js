const button = document.querySelector('#install');
const dialog = document.querySelector('dialog');
const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const android = /Android/i.test(navigator.userAgent);
const standalone = matchMedia('(display-mode: standalone)');
let installEvent;
button.hidden = standalone.matches || !!navigator.standalone;

window.addEventListener('beforeinstallprompt', event => {
  if (!android) return;
  event.preventDefault();
  installEvent = event;
});
window.addEventListener('appinstalled', () => {
  button.hidden = true;
  dialog.close();
});
button.addEventListener('click', async () => {
  if (installEvent) {
    const event = installEvent;
    installEvent = null;
    try {
      await event.prompt();
      return;
    } catch {
      // The browser may have withdrawn the prompt. Show its menu steps.
    }
  }
  document.querySelector('#apple').hidden = !apple;
  document.querySelector('#android').hidden = !android;
  document.querySelector('#desktop').hidden = apple || android;
  dialog.showModal();
});
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(console.warn);
}

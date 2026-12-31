/* DOR New Year 2027: isolated UI, no network API, auth or account state. */
(() => {
  'use strict';
  const script = document.currentScript;
  const root = new URL('.', script.src);
  const scope = script.dataset.app || 'default';
  const launchKey = 'dor:new-year:2027:launches:' + scope;
  const optOutKey = 'dor:new-year:2027:opt-out:' + scope;
  const copies = {
    ru: ['С Новым 2027 годом!', 'Создавай то, во что веришь.', 'Пусть новый год принесёт смелость, радость и новые возможности.', 'Продолжить', 'Закрыть', 'Больше не показывать'],
    pl: ['Szczęśliwego Nowego Roku 2027!', 'Twórz to, w co wierzysz.', 'Niech nowy rok przyniesie odwagę, radość i nowe możliwości.', 'Dalej', 'Zamknij', 'Nie pokazuj ponownie'],
    en: ['Happy New Year 2027!', 'Create what you believe in.', 'May the new year bring courage, joy and new possibilities.', 'Continue', 'Close', 'Don’t show again'],
    de: ['Frohes neues Jahr 2027!', 'Erschaffe, woran du glaubst.', 'Möge das neue Jahr Mut, Freude und neue Möglichkeiten bringen.', 'Weiter', 'Schließen', 'Nicht mehr anzeigen']
  };
  function greeting() {
    const date = new Date();
    if (date.getFullYear() !== 2027 || date.getMonth() !== 0 || !document.body || document.getElementById('dor-ny2027')) return;
    if (typeof HTMLDialogElement === 'undefined' || typeof HTMLDialogElement.prototype.showModal !== 'function') return;
    // If persistent storage is blocked, do not show repeatedly or modify app storage.
    let launches;
    try {
      if (localStorage.getItem(optOutKey) === '1') return;
      launches = Math.min(2, (Number(localStorage.getItem(launchKey)) || 0) + 1);
      localStorage.setItem(launchKey, String(launches));
    } catch { return; }
    const language = (script.dataset.locale || document.documentElement.lang || navigator.language || 'en').toLowerCase().split(/[-_]/)[0];
    const c = copies[language] || copies.en;
    const dialog = document.createElement('dialog');
    dialog.id = 'dor-ny2027';
    dialog.className = 'dor-ny2027';
    dialog.lang = copies[language] ? language : 'en';
    dialog.setAttribute('aria-labelledby', 'dor-ny2027-title');
    dialog.setAttribute('aria-describedby', 'dor-ny2027-desc');
    const card = document.createElement('div');
    card.className = 'dor-ny2027-card';
    const logo = document.createElement('img');
    logo.className = 'dor-ny2027-logo'; logo.src = new URL('dor-wordmark.svg', root); logo.alt = 'DOR'; logo.width = 82; logo.height = 27;
    const close = document.createElement('button');
    close.className = 'dor-ny2027-close'; close.type = 'button'; close.textContent = '×'; close.setAttribute('aria-label', c[4]);
    const heading = document.createElement('h2');
    heading.id = 'dor-ny2027-title'; heading.textContent = c[0];
    const art = document.createElement('img');
    art.className = 'dor-ny2027-art'; art.src = new URL('dor-2027.webp', root); art.alt = ''; art.width = 1200; art.height = 800; art.decoding = 'async';
    const wish = document.createElement('p');
    wish.className = 'dor-ny2027-wish'; wish.textContent = c[1];
    const desc = document.createElement('p');
    desc.id = 'dor-ny2027-desc'; desc.textContent = c[2];
    const button = document.createElement('button');
    button.className = 'dor-ny2027-continue'; button.type = 'button'; button.textContent = c[3]; button.autofocus = true;
    card.append(logo, close, heading, art, wish, desc, button);
    if (launches >= 2) {
      const optOut = document.createElement('button');
      optOut.className = 'dor-ny2027-optout'; optOut.type = 'button'; optOut.textContent = c[5];
      optOut.addEventListener('click', () => {
        try { localStorage.setItem(optOutKey, '1'); } catch { return; }
        dialog.close();
      });
      card.append(optOut);
    }
    dialog.append(card);
    close.addEventListener('click', () => dialog.close());
    button.addEventListener('click', () => dialog.close());
    dialog.addEventListener('click', e => { if (e.target === dialog) dialog.close(); });
    dialog.addEventListener('close', () => dialog.remove(), {once:true});
    document.body.append(dialog);
    try {
      dialog.showModal();
    } catch {
      dialog.remove();
      try { if (launches === 1) localStorage.removeItem(launchKey); } catch {}
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', greeting, {once:true});
  else greeting();
})();

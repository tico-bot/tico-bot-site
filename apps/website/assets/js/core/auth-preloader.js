'use strict';

(() => {
  const PAGES = ['perfil.html', 'buscar.html', 'ppp.html', 'ticobox.html'];
  const MAX_ASSETS = 30;
  let started = false;

  function connectionIsLimited() {
    const connection = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    return Boolean(connection?.saveData || /^(slow-2g|2g|3g)$/i.test(connection?.effectiveType || ''));
  }

  function whenIdle(callback) {
    if (typeof window.requestIdleCallback === 'function') {
      window.requestIdleCallback(callback, { timeout: 2200 });
    } else {
      window.setTimeout(callback, 400);
    }
  }

  async function pageAssets(page) {
    const pageUrl = new URL(page, window.location.href);
    if (pageUrl.origin !== window.location.origin) return [];
    const response = await fetch(pageUrl.href, {
      headers: { Accept: 'text/html' },
      credentials: 'omit',
      cache: 'force-cache',
    });
    if (!response.ok) return [];

    const documentPage = new DOMParser().parseFromString(await response.text(), 'text/html');
    return [...documentPage.querySelectorAll('link[rel~="stylesheet"][href], script[src]')]
      .map(element => element.href || element.src)
      .filter(Boolean)
      .map(value => new URL(value, pageUrl.href))
      .filter(url => url.origin === window.location.origin);
  }

  async function start() {
    if (started || connectionIsLimited() || document.visibilityState === 'hidden') return;
    started = true;
    whenIdle(async () => {
      const results = await Promise.allSettled(PAGES.map(pageAssets));
      const rootPath = new URL('./', window.location.href).pathname;
      const assets = [...new Map(results
        .filter(result => result.status === 'fulfilled')
        .flatMap(result => result.value)
        .filter(url => url.pathname.startsWith(rootPath) && /\.(?:css|js)$/i.test(url.pathname))
        .map(url => [url.href, url])).values()].slice(0, MAX_ASSETS);

      for (let index = 0; index < assets.length; index += 3) {
        if (connectionIsLimited() || document.visibilityState === 'hidden') return;
        await Promise.allSettled(assets.slice(index, index + 3).map(url => fetch(url.href, {
          credentials: 'omit',
          cache: 'force-cache',
        })));
      }
    });
  }

  window.TicoAuthPreloader = Object.freeze({ start });
  start();
})();

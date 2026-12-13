(() => {
  'use strict';

  let resolvePending = null;
  let autoDismiss = null;
  let initialized = false;

  function finish() {
    if (!resolvePending) return;
    clearTimeout(autoDismiss);
    autoDismiss = null;
    const resolve = resolvePending;
    resolvePending = null;
    const overlay = document.getElementById('ppp-match-celebration');
    if (overlay) overlay.hidden = true;
    resolve(true);
  }

  function init() {
    if (initialized) return;
    const overlay = document.getElementById('ppp-match-celebration');
    const button = document.getElementById('ppp-match-celebration-continue');
    if (!overlay || !button) return;
    initialized = true;

    button.addEventListener('click', finish);
    overlay.addEventListener('click', event => {
      if (event.target === overlay) finish();
    });
    document.addEventListener('keydown', event => {
      if (overlay.hidden) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopImmediatePropagation?.();
        finish();
      } else if (event.key === 'Tab') {
        event.preventDefault();
        button.focus();
      }
    }, true);
  }

  function show(name) {
    init();
    const overlay = document.getElementById('ppp-match-celebration');
    const nameNode = document.getElementById('ppp-match-celebration-name');
    const button = document.getElementById('ppp-match-celebration-continue');
    if (!overlay || !nameNode || !button) return Promise.resolve(false);
    if (resolvePending) finish();

    nameNode.textContent = String(name || 'a outra pessoa');
    overlay.hidden = false;
    return new Promise(resolve => {
      resolvePending = resolve;
      button.focus();
      autoDismiss = setTimeout(finish, 4600);
    });
  }

  window.TicoPPPMatchCelebration = Object.freeze({ init, show });
})();

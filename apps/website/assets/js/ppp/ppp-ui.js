(() => {
  'use strict';

  const VIEWS = Object.freeze(['overview', 'profile', 'discovery', 'matches', 'safety']);
  let discoveryReturnFocus = null;

  function setFeedback(id, message, type = '') {
    const element = document.getElementById(id);
    if (!element) return;
    element.textContent = message || '';
    element.dataset.state = type;
  }

  function setBusy(button, busy, busyText = 'Processando…') {
    if (!button) return;
    const label = button.querySelector('[data-busy-label]') || button;
    if (busy) {
      if (!button.disabled) button.dataset.originalText = label.textContent;
      label.textContent = busyText;
      button.disabled = true;
    } else {
      label.textContent = button.dataset.originalText || label.textContent;
      button.disabled = false;
    }
  }

  function notify(message, type = 'info', loginLink = false) {
    const alert = document.getElementById('ppp-page-alert');
    if (!alert) return;
    alert.replaceChildren();
    alert.dataset.state = type;
    const text = document.createElement('span');
    text.textContent = message;
    alert.append(text);
    if (loginLink) {
      const link = document.createElement('a');
      link.href = 'login.html';
      link.textContent = ' Fazer login';
      alert.append(link);
    }
    alert.hidden = !message;
  }

  function openDiscovery() {
    const screen = document.getElementById('ppp-discovery-screen');
    if (!screen || !screen.hidden) return;
    discoveryReturnFocus = document.activeElement;
    screen.hidden = false;
    screen.setAttribute('aria-busy', 'true');
    document.body.classList.add('ppp-discovery-open');
    const app = document.querySelector('main');
    if (app) app.inert = true;
    document.querySelector('.tico-floating-nav')?.setAttribute('inert', '');
    document.querySelector('.ppp-topbar')?.setAttribute('inert', '');
    document.getElementById('ppp-discovery-back')?.focus();
  }

  function closeDiscovery() {
    const screen = document.getElementById('ppp-discovery-screen');
    if (!screen || screen.hidden) return;
    screen.hidden = true;
    screen.setAttribute('aria-busy', 'false');
    document.body.classList.remove('ppp-discovery-open');
    const app = document.querySelector('main');
    if (app) app.inert = false;
    document.querySelector('.tico-floating-nav')?.removeAttribute('inert');
    document.querySelector('.ppp-topbar')?.removeAttribute('inert');
    const target = discoveryReturnFocus?.isConnected
      ? discoveryReturnFocus
      : document.getElementById('ppp-discovery-load');
    discoveryReturnFocus = null;
    target?.focus();
  }

  function init() {
    const screen = document.getElementById('ppp-discovery-screen');
    document.getElementById('ppp-discovery-back')?.addEventListener('click', closeDiscovery);
    screen?.addEventListener('click', event => {
      if (event.target.closest('[data-discovery-close]')) closeDiscovery();
    });
    document.addEventListener('keydown', event => {
      if (!screen || screen.hidden) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        closeDiscovery();
        return;
      }
      if (event.key !== 'Tab') return;
      const focusable = [...screen.querySelectorAll('button:not(:disabled), [href], input:not(:disabled), [tabindex]:not([tabindex="-1"])')].filter(node => !node.closest('[hidden]') && !node.closest('[inert]'));
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    });

    const tabs = [...document.querySelectorAll('[data-view-target]')];
    const panels = [...document.querySelectorAll('[data-view-panel]')];
    if (!tabs.length || !panels.length) return;

    const tabByView = new Map(tabs.map(tab => [tab.dataset.viewTarget, tab]));
    const panelByView = new Map(panels.map(panel => [panel.dataset.viewPanel, panel]));

    function selectView(view, moveFocus = false) {
      if (!VIEWS.includes(view) || !tabByView.has(view) || !panelByView.has(view)) return;

      for (const [name, tab] of tabByView) {
        const active = name === view;
        tab.classList.toggle('is-active', active);
        tab.setAttribute('aria-selected', String(active));
        tab.tabIndex = active ? 0 : -1;
      }

      for (const [name, panel] of panelByView) {
        panel.hidden = name !== view;
      }

      if (moveFocus) tabByView.get(view).focus();
    }

    tabs.forEach((tab, index) => {
      tab.addEventListener('click', () => selectView(tab.dataset.viewTarget));

      tab.addEventListener('keydown', event => {
        let nextIndex = index;
        if (event.key === 'ArrowRight') nextIndex = (index + 1) % tabs.length;
        else if (event.key === 'ArrowLeft') nextIndex = (index - 1 + tabs.length) % tabs.length;
        else if (event.key === 'Home') nextIndex = 0;
        else if (event.key === 'End') nextIndex = tabs.length - 1;
        else return;

        event.preventDefault();
        selectView(tabs[nextIndex].dataset.viewTarget, true);
      });
    });

    document.querySelectorAll('[data-open-view]').forEach(button => {
      button.addEventListener('click', () => {
        const view = button.dataset.openView;
        selectView(view, false);
        tabByView.get(view)?.focus();
      });
    });

    selectView('overview');
  }

  window.TicoPPPUI = Object.freeze({ init, openDiscovery, closeDiscovery, setFeedback, setBusy, notify });
})();

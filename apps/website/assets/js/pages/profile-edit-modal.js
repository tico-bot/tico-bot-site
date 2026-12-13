(function () {
  'use strict';

  const overlay = document.getElementById('profile-edit-overlay');
  const dialog = overlay?.querySelector('[role="dialog"]');
  const openButton = document.getElementById('open-edit-profile');
  const closeButtons = [
    document.getElementById('close-edit-profile'),
    document.getElementById('close-edit-profile-done'),
  ].filter(Boolean);

  if (!overlay || !dialog || !openButton) return;

  const tabs = [...dialog.querySelectorAll("[role=\"tab\"][aria-controls]")];
  function activateTab(tab, moveFocus = false) {
    if (!tab) return;
    tabs.forEach(item => {
      const active = item === tab;
      item.setAttribute('aria-selected', String(active));
      item.tabIndex = active ? 0 : -1;
      item.classList.toggle('is-active', active);
      const panel = document.getElementById(item.getAttribute('aria-controls'));
      if (panel) {
        panel.hidden = !active;
        if (active) panel.scrollTop = 0;
      }
    });
    if (moveFocus) tab.focus();
  }

  tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => activateTab(tab));
    tab.addEventListener('keydown', event => {
      let nextIndex = index;
      if (event.key === 'ArrowRight') nextIndex = (index + 1) % tabs.length;
      else if (event.key === 'ArrowLeft') nextIndex = (index - 1 + tabs.length) % tabs.length;
      else if (event.key === 'Home') nextIndex = 0;
      else if (event.key === 'End') nextIndex = tabs.length - 1;
      else return;
      event.preventDefault();
      activateTab(tabs[nextIndex], true);
    });
  });

  // A área do perfil tem uma animação com transform. Um elemento fixed dentro
  // dela pode ser posicionado relativamente ao main; mover o modal para body
  // garante que o centro e a rolagem usam sempre a viewport real.
  if (overlay.parentElement !== document.body) document.body.append(overlay);

  let previousFocus = null;

  function focusableElements() {
    return [...dialog.querySelectorAll(
      'a[href], button:not(:disabled), input:not(:disabled), textarea:not(:disabled), select:not(:disabled), [tabindex]:not([tabindex="-1"])'
    )].filter(element => !element.closest('[hidden]') && element.getAttribute('aria-hidden') !== 'true');
  }

  function openDialog() {
    if (!overlay.hidden) return;
    previousFocus = document.activeElement;
    if (tabs.length) activateTab(tabs[0]);
    overlay.hidden = false;
    document.body.classList.add('profile-edit-open');
    openButton.setAttribute('aria-expanded', 'true');
    requestAnimationFrame(() => {
      (document.getElementById('close-edit-profile') || focusableElements()[0] || dialog).focus();
    });
  }

  function closeDialog() {
    if (overlay.hidden) return;
    overlay.hidden = true;
    document.body.classList.remove('profile-edit-open');
    openButton.setAttribute('aria-expanded', 'false');
    if (previousFocus && typeof previousFocus.focus === 'function') previousFocus.focus();
    else openButton.focus();
  }

  openButton.addEventListener('click', openDialog);
  closeButtons.forEach(button => button.addEventListener('click', closeDialog));

  overlay.addEventListener('click', event => {
    if (event.target === overlay) closeDialog();
  });

  document.addEventListener('keydown', event => {
    if (overlay.hidden) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      closeDialog();
      return;
    }

    if (event.key !== 'Tab') return;
    const elements = focusableElements();
    if (!elements.length) {
      event.preventDefault();
      dialog.focus();
      return;
    }

    const first = elements[0];
    const last = elements[elements.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  });
})();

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

  // A área do perfil tem uma animação com transform. Um elemento fixed dentro
  // dela pode ser posicionado relativamente ao main; mover o modal para body
  // garante que o centro e a rolagem usam sempre a viewport real.
  if (overlay.parentElement !== document.body) document.body.append(overlay);

  let previousFocus = null;

  function focusableElements() {
    return [...dialog.querySelectorAll(
      'a[href], button:not(:disabled), input:not(:disabled), textarea:not(:disabled), select:not(:disabled), [tabindex]:not([tabindex="-1"])'
    )].filter(element => !element.hidden && element.getAttribute('aria-hidden') !== 'true');
  }

  function openDialog() {
    if (!overlay.hidden) return;
    previousFocus = document.activeElement;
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

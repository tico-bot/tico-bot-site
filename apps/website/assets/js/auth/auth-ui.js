'use strict';

(() => {
  const messageTypes = ['error', 'info', 'success'];

  function setBusy(button, busy, options = {}) {
    if (!button) return;
    const labelSelector = options.labelSelector || '.btn-label';
    const spinnerSelector = options.spinnerSelector || '.btn-spinner';
    const label = button.querySelector(labelSelector);
    const spinner = button.querySelector(spinnerSelector);
    button.disabled = Boolean(busy);
    button.setAttribute('aria-busy', String(Boolean(busy)));
    if (label) label.classList.toggle('hidden', Boolean(busy));
    if (spinner) spinner.classList.toggle('hidden', !busy);
  }

  function setMessage(element, message, type = 'error') {
    if (!element) return;
    const safeType = messageTypes.includes(type) ? type : 'error';
    element.textContent = String(message || '');
    element.classList.remove('hidden', 'msg--error', 'msg--info', 'msg--success');
    element.classList.add('auth-message', `msg--${safeType}`);
    element.setAttribute('role', safeType === 'error' ? 'alert' : 'status');
    element.setAttribute('aria-live', safeType === 'error' ? 'assertive' : 'polite');
  }

  function clearMessage(element) {
    if (!element) return;
    element.textContent = '';
    element.classList.add('hidden');
    element.classList.remove('msg--error', 'msg--info', 'msg--success');
  }

  function bindPasswordToggle(button, input) {
    if (!button || !input) return;
    button.addEventListener('click', () => {
      const visible = input.type === 'password';
      input.type = visible ? 'text' : 'password';
      button.setAttribute('aria-label', visible ? 'Ocultar senha' : 'Mostrar senha');
      button.setAttribute('aria-pressed', String(visible));
      if (window.TicoIcons?.svg) {
        button.innerHTML = window.TicoIcons.svg(visible ? 'eye-off' : 'eye');
      }
    });
  }

  // Recebe E.164 com ou sem pontuação e o converte ao formato PN usado
  // pelo WhatsApp: somente dígitos, sem o sinal de +.
  function normalizePhone(value) {
    return String(value || '').replace(/\D/g, '');
  }

  function passwordIssue(value) {
    if (typeof value !== 'string' || value.length < 10) {
      return 'A senha deve ter pelo menos 10 caracteres.';
    }
    if (value.length > 128 || new TextEncoder().encode(value).length > 72) {
      return 'A senha deve ter no máximo 72 bytes em UTF-8.';
    }
    return '';
  }

  function setInvalid(input, invalid) {
    if (!input) return;
    if (invalid) input.setAttribute('aria-invalid', 'true');
    else input.removeAttribute('aria-invalid');
  }

  function clearInvalid(form) {
    if (!form) return;
    form.querySelectorAll('[aria-invalid="true"]').forEach(input => input.removeAttribute('aria-invalid'));
  }

  async function readJson(response) {
    try {
      const data = await response.json();
      return data && typeof data === 'object' ? data : {};
    } catch {
      return {};
    }
  }

  function bindValidationReset(form) {
    if (!form) return;
    form.addEventListener('input', event => {
      if (event.target instanceof HTMLInputElement) setInvalid(event.target, false);
    });
  }

  window.TicoAuthUI = Object.freeze({
    setBusy,
    setMessage,
    clearMessage,
    bindPasswordToggle,
    normalizePhone,
    passwordIssue,
    setInvalid,
    clearInvalid,
    readJson,
    bindValidationReset,
  });
})();

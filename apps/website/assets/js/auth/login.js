'use strict';

(async () => {
  const API = window.TICO_API_BASE || 'https://tico-bot-ks6e.onrender.com/api';
  const UI = window.TicoAuthUI;
  if (!UI) throw new Error('A interface de autenticação não foi carregada.');

  const legacyJwt = localStorage.getItem('jwt');
  if (legacyJwt && !sessionStorage.getItem('piro_jwt')) {
    sessionStorage.setItem('piro_jwt', legacyJwt);
  }
  localStorage.removeItem('jwt');

  let sessionCheckFailed = false;
  const existingToken = sessionStorage.getItem('piro_jwt');
  const checkoutNav = window.TicoCheckoutNavigation;
  const destination = checkoutNav?.continuation(window.location.search) || 'perfil.html';
  checkoutNav?.connectAuthLinks?.(document, window.location.search);
  if (existingToken && !checkoutNav?.forceLogin(window.location.search)) {
    try {
      const response = await window.fetch(API + '/user/me', {
        headers: { Authorization: 'Bearer ' + existingToken, Accept: 'application/json' },
        cache: 'no-store',
        credentials: 'omit',
        signal: typeof window.AbortSignal?.timeout === 'function' ? window.AbortSignal.timeout(6000) : undefined,
      });
      if (response.ok && sessionStorage.getItem('piro_jwt') === existingToken) {
        window.location.replace(destination);
        return;
      }
      if (response.status === 401 || response.status === 403) {
        if (sessionStorage.getItem('piro_jwt') === existingToken) sessionStorage.removeItem('piro_jwt');
      } else {
        sessionCheckFailed = true;
      }
    } catch {
      sessionCheckFailed = true;
    }
  }

  const form = document.getElementById('loginForm');
  const button = document.getElementById('btnLogin');
  const errorBox = document.getElementById('loginError');
  const infoBox = document.getElementById('loginInfo');
  const identifierInput = document.getElementById('identifier');
  const passwordInput = document.getElementById('password');

  if (sessionCheckFailed) {
    UI.setMessage(infoBox, 'Não foi possível confirmar sua sessão anterior. Entre novamente para continuar.', 'info');
  }

  UI.bindPasswordToggle(document.querySelector('.toggle-pw'), passwordInput);
  UI.bindValidationReset(form);

  let cooldownAt = 0;

  function clearMessages() {
    UI.clearMessage(errorBox);
    UI.clearMessage(infoBox);
  }

  function showError(message) {
    window.TicoMascot?.react('bow');
    UI.setMessage(errorBox, message, 'error');
    UI.clearMessage(infoBox);
  }

  function showInfo(message) {
    UI.setMessage(infoBox, message, 'info');
    UI.clearMessage(errorBox);
  }

  function errorForStatus(status) {
    if (status === 401) return 'Email, telefone, nome de usuário ou senha incorretos.';
    if (status === 429) return 'Muitas tentativas. Aguarde alguns minutos antes de tentar novamente.';
    if (status === 400) return 'Informe seu email, telefone ou nome de usuário e a senha.';
    if (status >= 500) return 'O serviço está temporariamente indisponível. Tente novamente mais tarde.';
    return 'Não foi possível entrar. Confira os dados e tente novamente.';
  }

  async function fetchWithRetry(url, options, attempts = 2) {
    for (let attempt = 0; attempt < attempts; attempt++) {
      try {
        if (attempt > 0) showInfo('A conexão está demorando. Tentando novamente…');
        return await fetch(url, options);
      } catch (error) {
        if (attempt === attempts - 1) throw error;
        await new Promise(resolve => setTimeout(resolve, 1200));
      }
    }
    throw new Error('A conexão não foi concluída.');
  }

  form.addEventListener('submit', async event => {
    event.preventDefault();
    clearMessages();
    UI.clearInvalid(form);

    if (Date.now() < cooldownAt) {
      showError(`Aguarde ${Math.ceil((cooldownAt - Date.now()) / 1000)} segundos antes de tentar novamente.`);
      return;
    }

    const identifier = identifierInput.value.trim();
    const password = passwordInput.value;
    if (!identifier || identifier.length > 254) {
      UI.setInvalid(identifierInput, true);
      showError('Informe um email, telefone ou nome de usuário válido.');
      identifierInput.focus();
      return;
    }
    if (!password || password.length > 128) {
      UI.setInvalid(passwordInput, true);
      showError('Informe sua senha.');
      passwordInput.focus();
      return;
    }

    UI.setBusy(button, true);
    window.TicoMascot?.react('waiting');
    try {
      const response = await fetchWithRetry(`${API}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier, password }),
      });
      const data = await UI.readJson(response);

      if (!response.ok) {
        cooldownAt = Date.now() + (response.status === 429 ? 10000 : 2500);
        showError(errorForStatus(response.status));
        return;
      }

      if (typeof data.jwt !== 'string' || !data.jwt) {
        showError('O servidor não confirmou uma sessão válida. Tente novamente.');
        return;
      }

      sessionStorage.setItem('piro_jwt', data.jwt);
      if (typeof data.adminToken === 'string' && data.adminToken) {
        sessionStorage.setItem('piro_admin_token', data.adminToken);
      } else {
        sessionStorage.removeItem('piro_admin_token');
      }
      window.dispatchEvent(new Event('tico-auth-session-changed'));
      window.dispatchEvent(new Event('tico-admin-session-changed'));
      localStorage.removeItem('jwt');
      window.TicoMascot?.authenticated();
      window.location.replace(destination);
    } catch {
      showError('Não foi possível conectar ao servidor. Confira sua conexão e tente novamente.');
    } finally {
      UI.setBusy(button, false);
    }
  });
})();

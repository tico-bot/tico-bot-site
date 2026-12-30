'use strict';

(async () => {
  const API = window.TICO_API_BASE || 'https://tico-bot-ks6e.onrender.com/api';
  const UI = window.TicoAuthUI;
  if (!UI) throw new Error('A interface de autenticação não foi carregada.');
  const navigation = window.TicoNavigation || window.TicoCheckoutNavigation;
  const search = window.location.search;
  const loginDestination = navigation?.authLink('login.html', search) || 'login.html';
  navigation?.connectAuthLinks?.(document, search);
  const prefillParams = new URLSearchParams(search);
  const hasPrefill = prefillParams.has('nome') || prefillParams.has('telefone');

  const legacyJwt = localStorage.getItem('jwt');
  if (legacyJwt && !sessionStorage.getItem('piro_jwt')) {
    sessionStorage.setItem('piro_jwt', legacyJwt);
  }
  localStorage.removeItem('jwt');

  const existingToken = sessionStorage.getItem('piro_jwt');
  if (existingToken && !hasPrefill && !navigation?.forceLogin(search)) {
    try {
      const response = await window.fetch(API + '/user/me', {
        headers: { Authorization: 'Bearer ' + existingToken, Accept: 'application/json' },
        cache: 'no-store',
        credentials: 'omit',
        signal: typeof window.AbortSignal?.timeout === 'function' ? window.AbortSignal.timeout(6000) : undefined,
      });
      if (response.ok && sessionStorage.getItem('piro_jwt') === existingToken) {
        window.location.replace(navigation?.continuation(search) || 'perfil.html');
        return;
      }
      if (response.status === 401 || response.status === 403) {
        if (sessionStorage.getItem('piro_jwt') === existingToken) sessionStorage.removeItem('piro_jwt');
      }
    } catch {
      // A tela pública de cadastro continua acessível; a API informará se estiver offline.
    }
  }

  const legalBox = document.getElementById('registration-legal-consent');
  const legal = window.TicoLegal;
  const form = document.getElementById('cadastroForm');
  const submitButton = document.getElementById('btnCadastrar');
  const messageBox = document.getElementById('cadastroMsg');
  const phoneInput = document.getElementById('idWhatsApp');
  const displayNameInput = document.getElementById('displayName');
  const codeInput = document.getElementById('codigo');
  const emailInput = document.getElementById('email');
  const usernameInput = document.getElementById('username');
  const passwordInput = document.getElementById('password');
  const confirmInput = document.getElementById('passwordConfirm');

  UI.bindPasswordToggle(document.querySelector('.toggle-pw'), passwordInput);
  UI.bindPasswordToggle(document.querySelector('.toggle-pw2'), confirmInput);
  UI.bindValidationReset(form);

  function showMessage(message, type = 'error') {
    if(type==='error')window.TicoMascot?.react('bow');
    UI.setMessage(messageBox, message, type);
  }

  function clearMessage() {
    UI.clearMessage(messageBox);
  }

  const prefilledName = String(prefillParams.get('nome') || '').trim().slice(0, 40);
  const prefilledPhone = UI.normalizePhone(prefillParams.get('telefone') || '');
  if (prefilledName) displayNameInput.value = prefilledName;
  if (/^[1-9]\d{6,14}$/.test(prefilledPhone)) phoneInput.value = prefilledPhone;
  if (hasPrefill) {
    const safeSearch = (navigation?.authLink('cadastro.html', search) || 'cadastro.html').split('?')[1];
    window.history.replaceState(null, '', window.location.pathname + (safeSearch ? '?' + safeSearch : ''));
    showMessage('Seu nome e número foram preenchidos pelo Tico. Confira os dados antes de continuar.', 'info');
  }

  function normalizePhone() {
    return UI.normalizePhone(phoneInput.value);
  }

  function phoneIsValid(number) {
    return /^[1-9]\d{6,14}$/.test(number);
  }

  function validateForm() {
    const number = normalizePhone();
    const displayName = displayNameInput.value.trim();
    const email = emailInput.value.trim().toLowerCase();
    const username = usernameInput.value.trim().toLowerCase();
    const password = passwordInput.value;
    const confirmation = confirmInput.value;
    const code = codeInput.value.trim();

    if (!phoneIsValid(number)) {
      UI.setInvalid(phoneInput, true);
      showMessage('Número inválido. Use DDI + DDD + número, somente dígitos.');
      phoneInput.focus();
      return null;
    }
    if (displayName.length < 2 || displayName.length > 40) {
      UI.setInvalid(displayNameInput, true);
      showMessage('O nome de exibição deve ter entre 2 e 40 caracteres.');
      displayNameInput.focus();
      return null;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || email.length > 254) {
      UI.setInvalid(emailInput, true);
      showMessage('Digite um endereço de email válido.');
      emailInput.focus();
      return null;
    }
    if (username.length < 3 || username.length > 30 || !/^[a-z0-9_]+$/.test(username)) {
      UI.setInvalid(usernameInput, true);
      showMessage('O nome de usuário deve ter de 3 a 30 caracteres, usando letras, números e _.');
      usernameInput.focus();
      return null;
    }

    const passwordError = UI.passwordIssue(password);
    if (passwordError) {
      UI.setInvalid(passwordInput, true);
      showMessage(passwordError);
      passwordInput.focus();
      return null;
    }
    if (!/^\d{6}$/.test(code)) {
      UI.setInvalid(codeInput, true);
      showMessage('Informe o código de 6 dígitos recebido na conversa privada do Tico Bot.');
      codeInput.focus();
      return null;
    }
    if (password !== confirmation) {
      UI.setInvalid(confirmInput, true);
      showMessage('As senhas não conferem. Digite a mesma senha nos dois campos.');
      confirmInput.focus();
      return null;
    }

    return {
      idWhatsApp: `${number}@s.whatsapp.net`,
      displayName,
      email,
      username,
      password,
      codigo: code,
    };
  }

  function messageForRegistrationError(status, serverMessage) {
    if (status === 400) {
      const allowed = ['entre 3 e 30', 'letras, números', '72 bytes', 'mínimo 10', 'número de WhatsApp'];
      if (serverMessage && allowed.some(part => serverMessage.toLowerCase().includes(part))) return serverMessage;
      return 'Os dados não passaram pela validação. Revise os campos e tente novamente.';
    }
    if (status === 404) return 'Número não encontrado. Envie uma mensagem em um grupo onde o Tico esteja presente e tente novamente.';
    if (status === 429) return 'Muitas tentativas. Aguarde alguns minutos antes de tentar novamente.';
    if (status >= 500) return 'O serviço está temporariamente indisponível. Tente novamente mais tarde.';
    return 'Não foi possível criar sua conta. Tente novamente.';
  }

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (submitButton.disabled) return;
    clearMessage();
    UI.clearInvalid(form);
    const payload = validateForm();
    if (!payload) { window.TicoMascot?.react('bow'); return; }

    UI.setBusy(submitButton, true);
    window.TicoMascot?.react('waiting');
    try {
      const legalAcceptance = await legal.collect(legalBox,'registration');
      if (legalAcceptance) payload.legalAcceptance = legalAcceptance;
      const response = await fetch(`${API}/auth/cadastrar`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await UI.readJson(response);

      if (data.code?.startsWith('LEGAL_')) {
        legal.showError(legalBox,data); showMessage((window.TicoPublicErrorMessage?.(data.error, 'Confira os documentos e tente novamente.') ?? 'Confira os documentos e tente novamente.')); return;
      }
      if (response.status === 409 && data.error?.includes('já possui')) {
        showMessage('Este número já possui uma conta. Vamos encaminhar você para o Login.', 'info');
        setTimeout(() => window.location.replace(loginDestination), 1600);
        return;
      }
      if (response.status === 409) {
        if (data.error?.toLowerCase().includes('email')) {
          UI.setInvalid(emailInput, true);
          showMessage('Este email já está associado a outra conta.');
        } else {
          UI.setInvalid(usernameInput, true);
          showMessage('Este nome de usuário já está em uso. Escolha outro.');
        }
        return;
      }
      if (!response.ok) {
        showMessage(messageForRegistrationError(response.status, data.error));
        return;
      }

      window.TicoMascot?.react('clap',true);
      showMessage('Conta criada com sucesso. Redirecionando para o Login…', 'success');
      setTimeout(() => window.location.replace(loginDestination), 1500);
    } catch (error) {
      showMessage(window.TicoPublicErrorMessage?.(error?.message, 'Não foi possível concluir o cadastro. Tente novamente.') ?? 'Não foi possível concluir o cadastro. Tente novamente.');
    } finally {
      UI.setBusy(submitButton, false);
    }
  });
})();

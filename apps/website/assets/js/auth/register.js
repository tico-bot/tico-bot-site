'use strict';

(async () => {
  const API = window.TICO_API_BASE || 'https://tico-bot-mt64.onrender.com/api';
  const UI = window.TicoAuthUI;
  if (!UI) throw new Error('A interface de autenticação não foi carregada.');

  const legacyJwt = localStorage.getItem('jwt');
  if (legacyJwt && !sessionStorage.getItem('piro_jwt')) {
    sessionStorage.setItem('piro_jwt', legacyJwt);
  }
  localStorage.removeItem('jwt');

  const existingToken = sessionStorage.getItem('piro_jwt');
  if (existingToken) {
    try {
      const response = await window.fetch(API + '/user/me', {
        headers: { Authorization: 'Bearer ' + existingToken, Accept: 'application/json' },
        cache: 'no-store',
        credentials: 'omit',
        signal: typeof window.AbortSignal?.timeout === 'function' ? window.AbortSignal.timeout(6000) : undefined,
        ...(window.TICO_API_MODE === 'local' ? { targetAddressSpace: 'loopback' } : {}),
      });
      if (response.ok) {
        window.location.replace('perfil.html');
        return;
      }
      if (response.status === 401 || response.status === 403) {
        sessionStorage.removeItem('piro_jwt');
        sessionStorage.removeItem('piro_admin_token');
      }
    } catch {
      // A tela pública de cadastro continua acessível; a API informará se estiver offline.
    }
  }

  const form = document.getElementById('cadastroForm');
  const sendCodeButton = document.getElementById('btnEnviarCodigo');
  const submitButton = document.getElementById('btnCadastrar');
  const messageBox = document.getElementById('cadastroMsg');
  const phoneInput = document.getElementById('idWhatsApp');
  const codeInput = document.getElementById('codigo');
  const emailInput = document.getElementById('email');
  const usernameInput = document.getElementById('username');
  const passwordInput = document.getElementById('password');
  const confirmInput = document.getElementById('passwordConfirm');
  const sendCodeLabel = sendCodeButton.querySelector('.otp-btn-label');

  UI.bindPasswordToggle(document.querySelector('.toggle-pw'), passwordInput);
  UI.bindPasswordToggle(document.querySelector('.toggle-pw2'), confirmInput);
  UI.bindValidationReset(form);

  function showMessage(message, type = 'error') {
    UI.setMessage(messageBox, message, type);
  }

  function clearMessage() {
    UI.clearMessage(messageBox);
  }

  function setCodeSending(sending) {
    sendCodeButton.disabled = Boolean(sending);
    sendCodeButton.setAttribute('aria-busy', String(Boolean(sending)));
    sendCodeLabel.textContent = sending ? 'Enviando…' : 'Enviar código';
  }

  function normalizePhone() {
    return UI.normalizePhone(phoneInput.value);
  }

  function phoneIsValid(number, minimum = 10) {
    return number.length >= minimum && number.length <= 15;
  }

  async function sendVerificationCode() {
    clearMessage();
    const number = normalizePhone();
    if (!phoneIsValid(number, 8)) {
      UI.setInvalid(phoneInput, true);
      showMessage('Informe um número válido com DDI, DDD e telefone.');
      phoneInput.focus();
      return;
    }

    setCodeSending(true);
    try {
      const response = await fetch(`${API}/auth/otp/enviar`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idWhatsApp: `${number}@s.whatsapp.net` }),
      });
      const data = await UI.readJson(response);

      if (response.status === 429) {
        showMessage('Muitas solicitações de código. Aguarde alguns minutos e tente novamente.');
        return;
      }
      if (response.status >= 500) {
        showMessage(data.error || 'O serviço de mensagens está indisponível. Tente novamente mais tarde.');
        return;
      }
      if (!response.ok) {
        showMessage(data.error || 'Não foi possível processar o número informado.');
        return;
      }

      showMessage(
        data.message || 'Se o número estiver associado a um perfil elegível, você receberá um código na conversa privada com o Tico Bot.',
        'info',
      );
      codeInput.focus();
    } catch {
      showMessage('Não foi possível conectar ao servidor. Confira sua conexão e tente novamente.');
    } finally {
      setCodeSending(false);
    }
  }

  function validateForm() {
    const number = normalizePhone();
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

  sendCodeButton.addEventListener('click', sendVerificationCode);

  form.addEventListener('submit', async event => {
    event.preventDefault();
    clearMessage();
    UI.clearInvalid(form);
    const payload = validateForm();
    if (!payload) return;

    UI.setBusy(submitButton, true);
    try {
      const response = await fetch(`${API}/auth/cadastrar`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await UI.readJson(response);

      if (response.status === 409 && data.error?.includes('já possui')) {
        showMessage('Este número já possui uma conta. Vamos encaminhar você para o Login.', 'info');
        setTimeout(() => window.location.replace('login.html'), 1600);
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

      showMessage('Conta criada com sucesso. Redirecionando para o Login…', 'success');
      setTimeout(() => window.location.replace('login.html'), 1500);
    } catch {
      showMessage('Não foi possível conectar ao servidor. Confira sua conexão e tente novamente.');
    } finally {
      UI.setBusy(submitButton, false);
    }
  });
})();

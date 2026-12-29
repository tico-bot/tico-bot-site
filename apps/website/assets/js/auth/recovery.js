'use strict';

(() => {
  const API = window.TICO_API_BASE || 'https://tico-bot-ks6e.onrender.com/api';
  const UI = window.TicoAuthUI;
  if (!UI) throw new Error('A interface de autenticação não foi carregada.');

  const navigation = window.TicoNavigation || window.TicoCheckoutNavigation;
  const loginDestination = navigation?.authLink('login.html', window.location.search) || 'login.html';
  navigation?.connectAuthLinks?.(document, window.location.search);
  const form = document.getElementById('recuperarForm');
  const button = document.getElementById('btnRecuperar');
  const messageBox = document.getElementById('recuperarMsg');
  const phoneInput = document.getElementById('idWhatsApp');
  const codeInput = document.getElementById('codigo');
  const passwordInput = document.getElementById('novaSenha');
  const confirmationInput = document.getElementById('confirmarSenha');

  UI.bindPasswordToggle(document.querySelector('[data-password-toggle="new"]'), passwordInput);
  UI.bindPasswordToggle(document.querySelector('[data-password-toggle="confirm"]'), confirmationInput);
  UI.bindValidationReset(form);

  function showMessage(message, type = 'error') {
    UI.setMessage(messageBox, message, type);
  }

  function validateForm() {
    const idWhatsApp = UI.normalizePhone(phoneInput.value);
    const codigo = codeInput.value.trim();
    const novaSenha = passwordInput.value;
    const confirmacao = confirmationInput.value;

    if (!/^[1-9]\d{6,14}$/.test(idWhatsApp)) {
      UI.setInvalid(phoneInput, true);
      showMessage('Informe um número válido com DDI, DDD e telefone.');
      phoneInput.focus();
      return null;
    }

    if (!/^\d{6}$/.test(codigo)) {
      UI.setInvalid(codeInput, true);
      showMessage('Informe o código de 6 dígitos recebido na conversa privada do Tico Bot.');
      codeInput.focus();
      return null;
    }

    if (novaSenha.length < 10 || novaSenha.length > 128) {
      UI.setInvalid(passwordInput, true);
      showMessage('A nova senha deve ter pelo menos 10 caracteres.');
      passwordInput.focus();
      return null;
    }

    const passwordError = UI.passwordIssue(novaSenha);
    if (passwordError) {
      UI.setInvalid(passwordInput, true);
      showMessage(passwordError);
      passwordInput.focus();
      return null;
    }

    if (novaSenha !== confirmacao) {
      UI.setInvalid(confirmationInput, true);
      showMessage('As senhas não conferem. Digite a mesma senha nos dois campos.');
      confirmationInput.focus();
      return null;
    }

    return { idWhatsApp, codigo, novaSenha };
  }

  form.addEventListener('submit', async event => {
    event.preventDefault();
    UI.clearMessage(messageBox);
    UI.clearInvalid(form);

    const payload = validateForm();
    if (!payload) return;

    UI.setBusy(button, true);
    try {
      const response = await window.fetch(API + '/auth/recuperar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await UI.readJson(response);

      if (!response.ok) {
        if (response.status === 400 || response.status === 404) {
          showMessage((window.TicoPublicErrorMessage?.(data.error, 'O código ou os dados informados não foram aceitos. Confira e tente novamente.') ?? 'O código ou os dados informados não foram aceitos. Confira e tente novamente.'));
        } else if (response.status === 429) {
          showMessage('Muitas tentativas. Aguarde alguns minutos antes de tentar novamente.');
        } else if (response.status >= 500) {
          showMessage('O serviço está temporariamente indisponível. Tente novamente mais tarde.');
        } else {
          showMessage((window.TicoPublicErrorMessage?.(data.error, 'Não foi possível redefinir sua senha.') ?? 'Não foi possível redefinir sua senha.'));
        }
        return;
      }

      showMessage(data.message || 'Senha redefinida com sucesso. Redirecionando para o Login…', 'success');
      window.setTimeout(() => window.location.replace(loginDestination), 1800);
    } catch {
      showMessage('Não foi possível conectar ao servidor. Confira sua conexão e tente novamente.');
    } finally {
      UI.setBusy(button, false);
    }
  });
})();

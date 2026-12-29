'use strict';

(() => {
  const button = document.getElementById('password-change-submit');
  if (!button) return;

  const codeInput = document.getElementById('password-change-code');
  const passwordInput = document.getElementById('password-change-new');
  const confirmInput = document.getElementById('password-change-confirm');
  const message = document.getElementById('password-change-message');
  const API = window.TICO_API_BASE || 'https://tico-bot-ks6e.onrender.com/api';

  codeInput?.addEventListener('input', () => {
    codeInput.value = codeInput.value.replace(/\D/g, '').slice(0, 6);
  });

  button.addEventListener('click', async () => {
    const codigo = String(codeInput?.value || '').trim();
    const novaSenha = String(passwordInput?.value || '');
    const confirmacao = String(confirmInput?.value || '');
    const token = sessionStorage.getItem('piro_jwt') || localStorage.getItem('jwt');

    if (!token) {
      message.textContent = 'Sua sessão expirou. Entre novamente.';
      return;
    }
    if (!/^\d{6}$/.test(codigo)) {
      message.textContent = 'Digite o código de verificação de seis dígitos.';
      codeInput?.focus();
      return;
    }
    if (novaSenha.length < 10) {
      message.textContent = 'A nova senha deve ter pelo menos 10 caracteres.';
      passwordInput?.focus();
      return;
    }
    if (new TextEncoder().encode(novaSenha).length > 72) {
      message.textContent = 'A nova senha não pode ultrapassar 72 bytes em UTF-8.';
      passwordInput?.focus();
      return;
    }
    if (novaSenha !== confirmacao) {
      message.textContent = 'A confirmação não corresponde à nova senha.';
      confirmInput?.focus();
      return;
    }

    button.disabled = true;
    button.textContent = 'Validando código...';
    message.textContent = 'Confirmando sua identidade e atualizando a senha...';

    try {
      const response = await fetch(API + '/auth/alterar-senha-otp', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer ' + token,
        },
        body: JSON.stringify({ codigo, novaSenha }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error((window.TicoPublicErrorMessage?.(data.error, 'Não foi possível alterar a senha.') ?? 'Não foi possível alterar a senha.'));

      codeInput.value = '';
      passwordInput.value = '';
      confirmInput.value = '';
      message.textContent = 'Senha alterada com sucesso. As sessões anteriores foram encerradas. Redirecionando para o login...';
      sessionStorage.removeItem('piro_jwt');
      sessionStorage.removeItem('piro_admin_token');
      localStorage.removeItem('jwt');
      window.dispatchEvent(new Event('tico-auth-session-changed'));
      window.dispatchEvent(new Event('tico-admin-session-changed'));
      button.textContent = 'Senha atualizada';
      window.setTimeout(() => window.location.replace('login.html'), 1200);
    } catch (error) {
      message.textContent = error.message || 'Erro ao alterar a senha. Tente novamente.';
      button.disabled = false;
      button.textContent = 'Confirmar alteração';
    }
  });
})();

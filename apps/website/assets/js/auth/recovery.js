    const API = window.TICO_API_BASE || 'https://tico-bot-mt64.onrender.com/api';

    const form   = document.getElementById('recuperarForm');
    const btn    = document.getElementById('btnRecuperar');
    const msgBox = document.getElementById('recuperarMsg');

    document.querySelector('.toggle-pw').addEventListener('click', () => {
      const inp = document.getElementById('novaSenha');
      const show = inp.type === 'password';
      inp.type = show ? 'text' : 'password';
      document.querySelector('.toggle-pw').textContent = show ? '🙈' : '👁️';
    });

    function setLoading(on) {
      btn.disabled = on;
      btn.querySelector('.btn-label').classList.toggle('hidden', on);
      btn.querySelector('.btn-spinner').classList.toggle('hidden', !on);
    }

    function showMsg(text, isError = true) {
      msgBox.textContent = text;
      msgBox.className = `msg ${isError ? 'msg--error' : 'msg--info'}`;
      msgBox.classList.remove('hidden');
    }

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      msgBox.classList.add('hidden');

      const idWhatsApp = document.getElementById('idWhatsApp').value.trim();
      const codigo     = document.getElementById('codigo').value.trim();
      const novaSenha  = document.getElementById('novaSenha').value;

      if (!idWhatsApp || !codigo || !novaSenha) {
        showMsg('Preencha todos os campos.');
        return;
      }

      if (!/^\d{6}$/.test(codigo)) {
        showMsg('Informe o código de 6 dígitos recebido na conversa privada do Tico Bot.');
        return;
      }

      if (novaSenha.length < 10 || novaSenha.length > 128) {
        showMsg('A nova senha deve ter pelo menos 10 caracteres.');
        return;
      }
      if (new TextEncoder().encode(novaSenha).length > 72) {
        showMsg('A nova senha deve ter no máximo 72 bytes em UTF-8. Evite palavras muito longas ou emojis.');
        return;
      }

      setLoading(true);
      try {
        const res = await fetch(`${API}/auth/recuperar`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ idWhatsApp, codigo, novaSenha }),
        });

        const data = await res.json();

        if (!res.ok) {
          showMsg(data.error || 'Erro ao redefinir senha.');
          return;
        }

        showMsg('✅ ' + (data.message || 'Senha redefinida com sucesso! Redirecionando...'), false);
        setTimeout(() => {
          window.location.replace('login.html');
        }, 2000);

      } catch {
        showMsg('Não foi possível conectar ao servidor. Tente novamente em instantes.');
      } finally {
        setLoading(false);
      }
    });

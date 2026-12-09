    const API = window.TICO_API_BASE || 'https://tico-bot-mt64.onrender.com/api';

    const legacyJwt = localStorage.getItem('jwt');
    if (legacyJwt && !sessionStorage.getItem('piro_jwt')) {
      sessionStorage.setItem('piro_jwt', legacyJwt);
    }
    localStorage.removeItem('jwt');
    if (sessionStorage.getItem('piro_jwt')) window.location.replace('perfil.html');

    const form     = document.getElementById('loginForm');
    const btnLogin = document.getElementById('btnLogin');
    const errBox   = document.getElementById('loginError');
    const infoBox  = document.getElementById('loginInfo');
    const pwInput  = document.getElementById('password');
    const togglePw = document.querySelector('.toggle-pw');

    togglePw.addEventListener('click', () => {
      const show = pwInput.type === 'password';
      pwInput.type = show ? 'text' : 'password';
      togglePw.textContent = show ? '🙈' : '👁️';
      togglePw.setAttribute('aria-label', show ? 'Ocultar senha' : 'Mostrar senha');
    });

    let cooldownAt = 0;

    function setLoading(on) {
      btnLogin.disabled = on;
      btnLogin.querySelector('.btn-label').classList.toggle('hidden', on);
      btnLogin.querySelector('.btn-spinner').classList.toggle('hidden', !on);
    }

    function showError(msg) {
      errBox.textContent = msg;
      errBox.classList.remove('hidden');
      infoBox.classList.add('hidden');
    }

    function showInfo(msg) {
      infoBox.textContent = msg;
      infoBox.classList.remove('hidden');
      errBox.classList.add('hidden');
    }

    function clearMsgs() {
      errBox.classList.add('hidden');
      infoBox.classList.add('hidden');
    }

    function msgPorStatus(status) {
      if (status === 401) return 'Email, telefone, nome de usuário ou senha incorretos.';
      if (status === 429) return 'Muitas tentativas. Aguarde alguns minutos.';
      if (status >= 500) return 'Servidor indisponível. Tente novamente mais tarde.';
      return 'Erro ao fazer login.';
    }

    // Fetch com retry automático e aviso de "servidor acordando"
    async function fetchComRetry(url, opts, tentativas = 2) {
      for (let i = 0; i < tentativas; i++) {
        try {
          if (i === 1) showInfo('⏳ Servidor acordando, aguarde...');
          const res = await fetch(url, opts);
          return res;
        } catch (e) {
          if (i === tentativas - 1) throw e;
          await new Promise(r => setTimeout(r, 4000));
        }
      }
    }

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      clearMsgs();

      if (Date.now() < cooldownAt) {
        const seg = Math.ceil((cooldownAt - Date.now()) / 1000);
        showError(`Aguarde ${seg}s antes de tentar novamente.`);
        return;
      }

      const identifier = document.getElementById('identifier').value.trim();
      const password = document.getElementById('password').value;

      if (!identifier || !password) {
        showError('Preencha email, telefone ou nome de usuário e senha.');
        return;
      }

      setLoading(true);
      try {
        const res = await fetchComRetry(`${API}/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ identifier, password }),
        });

        const data = await res.json();

        if (!res.ok) {
          cooldownAt = Date.now() + (res.status === 429 ? 10_000 : 3_000);
          showError(msgPorStatus(res.status));
          return;
        }

        if (typeof data.jwt !== 'string' || !data.jwt) {
          showError('O servidor não retornou uma sessão válida. Tente novamente.');
          return;
        }

        sessionStorage.setItem('piro_jwt', data.jwt);
        localStorage.removeItem('jwt');
        window.location.replace('perfil.html');
      } catch {
        showError('Não foi possível conectar ao servidor. Tente novamente em instantes.');
      } finally {
        setLoading(false);
      }
    });

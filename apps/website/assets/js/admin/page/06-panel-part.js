        $('economia-loading').classList.remove('estado-loading');
        show('economia-loading');
      }
    }

    function renderEcoRank(container, lista, tipo, valorFn) {
      if (!lista || !lista.length) {
        container.innerHTML = '<div class="dash-vazio">Sem dados.</div>';
        return;
      }
      container.innerHTML = lista.map((m, i) => {
        const posClass = i === 0 ? 'p1' : i === 1 ? 'p2' : i === 2 ? 'p3' : '';
        const valor = valorFn(m);
        const valorHtml = tipo === 'gold'
          ? `<span class="eco-currency-icon" aria-hidden="true">${TicoIcons.svg("coins")}</span>${escapeHtml(valor)}`
          : escapeHtml(valor);
        return `
        <div class="eco-rank-item">
          <span class="eco-rank-pos ${posClass}">${i+1}</span>
          <div style="flex:1;overflow:hidden;">
            <div class="eco-rank-nome">${escapeHtml(m.nome || m.idWhatsApp?.split('@')[0] || '—')}</div>
            ${m.nomeGrupo ? `<div class="eco-rank-grupo">${escapeHtml(m.nomeGrupo)}</div>` : ''}
          </div>
          <span class="eco-rank-val ${tipo}">${valorHtml}</span>
        </div>`;
      }).join('');
    }

    $('btn-refresh-economia').addEventListener('click', () => {
      economiaCarregada = false;
      carregarEconomia();
    });

    /* ===== LOGS ===== */
    let logsCache      = [];
    let logsPagina     = 1;
    const LOGS_POR_PAG = 50;
    let logsLiveTimer  = null;
    let logsBuscaTimer = null;

    async function carregarLogs(pagina = 1) {
      logsPagina = pagina;
      hide('logs-lista');
      hide('logs-vazio');
      hide('logs-erro');
      hide('logs-paginacao');
      show('logs-loading');

      const tipo  = $('logs-tipo-filtro').value;
      const busca = $('logs-busca').value.trim();
      const qs    = new URLSearchParams({ pagina, limite: LOGS_POR_PAG });
      if (tipo)  qs.set('tipo',  tipo);
      if (busca) qs.set('busca', busca);

      try {
        const res = await fetch(`${API}/admin/logs?${qs}`, { headers: adminHeaders() });
        if (!res.ok) throw new Error();
        const { logs, total } = await res.json();
        logsCache = logs || [];
        renderLogs(logsCache, total, pagina);
      } catch {
        hide('logs-loading');
        show('logs-erro');
      }
    }

    function renderLogs(logs, total = 0, pagina = 1) {
      hide('logs-loading');
      $('logs-contagem').textContent = total ? `(${total})` : '';

      if (!logs.length) {
        show('logs-vazio');
        return;
      }

      const lista = $('logs-lista');
      lista.innerHTML = logs.map(l => {
        const tipoRaw = String(l.tipo || 'info').toLowerCase();
        const tipo = ['erro', 'cmd', 'warn', 'info'].includes(tipoRaw) ? tipoRaw : 'info';
        const tipoClass = `tipo-${tipo}`;
        const hora      = l.timestamp
          ? new Date(l.timestamp).toLocaleString('pt-BR', { day:'2-digit', month:'2-digit', hour:'2-digit', minute:'2-digit', second:'2-digit' })
          : '—';
        return `
        <div class="log-item ${tipoClass}">
          <span class="log-hora">${hora}</span>
          <div class="log-corpo">
            <span class="log-cmd">${escapeHtml(l.comando || l.mensagem || '—')}</span>
            ${l.detalhe ? `<span class="log-detalhe">${escapeHtml(l.detalhe)}</span>` : ''}
            <div class="log-meta">
              ${l.tipo    ? `<span class="log-badge ${tipo}">${tipo.toUpperCase()}</span>` : ''}
              ${l.usuario ? `<span class="log-badge">👤 ${escapeHtml(l.usuario)}</span>` : ''}
              ${l.grupo   ? `<span class="log-badge">👥 ${escapeHtml(nomeGrupoPorJid(l.grupo) || l.grupo)}</span>` : ''}
            </div>
          </div>
        </div>`;
      }).join('');

      show('logs-lista');

      // Paginação
      const totalPags = Math.ceil(total / LOGS_POR_PAG);
      if (totalPags > 1) {
        $('logs-pagina-info').textContent = `Pág ${pagina} / ${totalPags}`;
        $('logs-prev').disabled = pagina <= 1;
        $('logs-next').disabled = pagina >= totalPags;
        show('logs-paginacao');
      }
    }

    $('btn-refresh-logs').addEventListener('click',  () => carregarLogs(1));
    $('btn-retry-logs').addEventListener('click',    () => carregarLogs(1));
    $('logs-tipo-filtro').addEventListener('change', () => carregarLogs(1));
    $('logs-busca').addEventListener('input', () => {
      clearTimeout(logsBuscaTimer);
      logsBuscaTimer = setTimeout(() => carregarLogs(1), 350);
    });
    $('logs-prev').addEventListener('click', () => carregarLogs(logsPagina - 1));
    $('logs-next').addEventListener('click', () => carregarLogs(logsPagina + 1));

    $('chk-logs-live').addEventListener('change', e => {
      if (logsLiveTimer) clearInterval(logsLiveTimer);
      if (e.target.checked) {
        logsLiveTimer = setInterval(() => carregarLogs(1), 10000);
      } else {
        logsLiveTimer = null;
      }
    });

    /* ===== AUTO-ATUALIZAÇÃO ===== */
    let autosyncTimer = null;

    function aplicarAutosync(ativo) {
      if (autosyncTimer) clearInterval(autosyncTimer);
      autosyncTimer = ativo
        ? setInterval(() => { carregarGrupos(); carregarWarnUsers(); }, 60000)
        : null;
      localStorage.setItem('piro_autosync', ativo ? '1' : '0');
    }

    $('chk-autosync').addEventListener('change', e => aplicarAutosync(e.target.checked));

    /* ===== ESC fecha modais ===== */
    document.addEventListener('keydown', e => {
      if (e.key !== 'Escape') return;
      if (!$('modal-overlay').classList.contains('hidden'))          hide('modal-overlay');
      if (!$('modal-renomear-overlay').classList.contains('hidden')) fecharModalRenomear();
    });

    /* ===== INICIALIZAÇÃO ===== */
    function iniciarPainel() {
      const abaInicial = location.hash.replace('#', '');
      ativarAba(ABAS_VALIDAS.includes(abaInicial) ? abaInicial : 'dashboard');
      carregarGrupos();
      carregarWarnUsers();
      $('chk-autosync').checked = localStorage.getItem('piro_autosync') === '1';
      if ($('chk-autosync').checked) aplicarAutosync(true);
    }

    /* ── CONTAS ── */
    let contasCache = [];
    let contasDesbloqueadas = false;

    function contasToken() { return sessionStorage.getItem('piro_contas_token'); }

    function bloquearContas() {
      clearTimeout(contasExpiryTimer);
      sessionStorage.removeItem('piro_contas_token');
      contasDesbloqueadas = false;
      contasCache = [];
      const painel = document.getElementById('contas-painel');
      const lock = document.getElementById('contas-lock');
      const refresh = document.getElementById('btn-refresh-contas');
      if (painel) painel.classList.add('hidden');
      if (lock) lock.style.display = '';
      if (refresh) refresh.classList.add('hidden');
      const tbody = document.getElementById('contas-tbody');
      if (tbody) tbody.textContent = '';
      const busca = document.getElementById('contas-busca');
      if (busca) busca.value = '';
      const erro = document.getElementById('contas-lock-erro');
      if (erro) { erro.textContent = 'Chave inválida ou sessão expirada.'; erro.classList.add('hidden'); }
    }

    document.getElementById('btn-contas-eye')?.addEventListener('click', () => {
      const inp = document.getElementById('contas-senha-input');
      const botao = document.getElementById('btn-contas-eye');
      const mostrar = inp.type === 'password';
      inp.type = mostrar ? 'text' : 'password';
      botao.setAttribute('aria-pressed', String(mostrar));
      botao.setAttribute('aria-label', mostrar ? 'Ocultar chave' : 'Mostrar chave');
      const use = botao.querySelector('use');
      if (use) use.setAttribute('href', (window.TICO_SPRITE_URL || 'assets/icons/tico.svg#') + (mostrar ? 'eye-off' : 'eye'));
    });

    document.getElementById('contas-senha-input')?.addEventListener('input', () => {
      document.getElementById('contas-lock-erro')?.classList.add('hidden');
    });

    document.getElementById('btn-contas-unlock')?.addEventListener('click', async () => {
      const input  = document.getElementById('contas-senha-input');
      const senha  = input.value;
      const erroEl = document.getElementById('contas-lock-erro');
      const botao  = document.getElementById('btn-contas-unlock');
      const label  = botao.querySelector('.contas-lock-submit-label');

      if (!senha || senha.length > 512) {
        erroEl.textContent = 'Informe a chave de acesso para continuar.';
        erroEl.classList.remove('hidden');
        input.focus();
        return;
      }

      erroEl.classList.add('hidden');
      botao.disabled = true;
      botao.setAttribute('aria-busy', 'true');
      botao.classList.add('is-loading');
      if (label) label.textContent = 'Verificando autorização...';

      try {
        const res = await fetch(`${API}/admin/verify-contas`, {
          headers: { ...adminHeaders(), 'x-contas-key': senha },
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || typeof data.token !== 'string' || !data.token) {
          erroEl.textContent = data.error || 'Chave inválida ou autorização indisponível. Confira e tente novamente.';
          erroEl.classList.remove('hidden');
          input.focus();
          return;
        }
        bloquearContas();
        sessionStorage.setItem('piro_contas_token', data.token);
        contasDesbloqueadas = true;
        contasExpiryTimer = setTimeout(bloquearContas, Math.max(1, Number(data.expiresIn) || 900) * 1000);
        erroEl.classList.add('hidden');
        input.value = '';
        document.getElementById('contas-lock').style.display = 'none';
        document.getElementById('contas-painel').classList.remove('hidden');
        document.getElementById('btn-refresh-contas')?.classList.remove('hidden');
        carregarContas();
      } catch {
        erroEl.textContent = 'Não foi possível conectar ao servidor. Verifique a conexão e tente novamente.';
        erroEl.classList.remove('hidden');
      } finally {
        botao.disabled = false;
        botao.removeAttribute('aria-busy');
        botao.classList.remove('is-loading');
        if (label) label.textContent = 'Verificar e acessar';
      }
    });

    document.getElementById('contas-senha-input')?.addEventListener('keydown', e => {
      if (e.key === 'Enter') document.getElementById('btn-contas-unlock').click();
    });

    async function carregarContas() {
      if (!contasDesbloqueadas) return;
      show('contas-loading');
      hide('contas-tabela-wrap');
      hide('contas-vazio');
      try {
        const res  = await fetch(`${API}/admin/contas`, { headers: { ...adminHeaders(), 'x-contas-token': contasToken() } });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          if (res.status === 401 || res.status === 403) bloquearContas();
          throw new Error(data.error || 'Não foi possível carregar as contas.');
        }
        contasCache = Array.isArray(data.contas) ? data.contas : [];
        document.getElementById('contas-contagem').textContent = contasCache.length;
        renderContas(contasCache);
      } catch {
        hide('contas-loading');
      }
    }

    function renderContas(lista) {
      hide('contas-loading');
      const tbody = document.getElementById('contas-tbody');
      if (!lista.length) { show('contas-vazio'); return; }
      show('contas-tabela-wrap');
      tbody.innerHTML = lista.map(c => `
        <tr>
          <td>${escapeHtml(c.nome || '—')}</td>
          <td><code>${escapeHtml(c.username || '—')}</code></td>
          <td>${c.telefone ? '+' + escapeHtml(c.telefone) : '—'}</td>
          <td>${escapeHtml(c.email || '—')}</td>
          <td>${c.createdAt ? new Date(c.createdAt).toLocaleDateString('pt-BR') : '—'}</td>
        </tr>`).join('');
    }

    document.getElementById('contas-busca')?.addEventListener('input', e => {
      const q = e.target.value.toLowerCase();
      renderContas(contasCache.filter(c =>
        (c.nome     || '').toLowerCase().includes(q) ||
        (c.username || '').toLowerCase().includes(q) ||
        (c.email    || '').toLowerCase().includes(q) ||
        (c.telefone || '').toLowerCase().includes(q)
      ));
    });

    document.getElementById('btn-refresh-contas')?.addEventListener('click', carregarContas);

    function valorCsvSeguro(valor) {
      let texto = String(valor ?? '');
      if (/^[=+@\-\t\r]/.test(texto)) texto = `'${texto}`;
      return `"${texto.replace(/"/g, '""')}"`;
    }

    document.getElementById('btn-contas-csv')?.addEventListener('click', () => {
      if (!contasCache.length) return;
      const header = 'Nome,Usuário,Telefone,Email,Cadastrado em';
      const rows   = contasCache.map(c => [
        c.nome || '', c.username || '',
        c.telefone ? '+' + c.telefone : '',
        c.email || '',
        c.createdAt ? new Date(c.createdAt).toLocaleDateString('pt-BR') : ''
      ].map(valorCsvSeguro).join(','));
      const csv  = [header, ...rows].join('\n');
      const blob = new Blob([csv], { type: 'text/csv' });
      const url  = URL.createObjectURL(blob);
      const a    = document.createElement('a'); a.href = url; a.download = 'contas.csv'; a.click();
      URL.revokeObjectURL(url);
    });

    async function restaurarSessaoAdmin() {
      // Remove any legacy master key left by older versions of this page.
      sessionStorage.removeItem('piro_admin_key');
      const token = adminToken();
      if (!token) return;
      try {
        const res = await fetch(`${API}/admin/verify`, { headers: adminHeaders() });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.ok) throw new Error('Sessão expirada.');
        const restante = Math.floor((Number(data.expiresAt) - Date.now()) / 1000);
        if (!Number.isFinite(restante) || restante <= 0) throw new Error('Sessão expirada.');
        agendarExpiracaoAdmin(restante);
        hide('tela-login');
        show('painel');
        iniciarPainel();
      } catch {
        sessionStorage.removeItem('piro_admin_token');
        notificarNavegacaoAdmin();
        bloquearContas();
        show('tela-login');
        hide('painel');
      }
    }
    document.addEventListener('click', event => {
      const trigger = event.target.closest('[data-action]');
      if (!trigger) return;
      if (trigger.dataset.action === 'retry-user-search') buscarUsuario();
      if (trigger.dataset.action === 'retry-economy') {
        economiaCarregada = false;
        carregarEconomia();
      }
    });

    restaurarSessaoAdmin();

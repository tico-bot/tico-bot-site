    const API = window.TICO_API_BASE || 'https://tico-bot-mt64.onrender.com/api';

    /* ===== UTILITÁRIOS ===== */
    const $ = id => document.getElementById(id);
    const show = id => $(id).classList.remove('hidden');
    const hide = id => $(id).classList.add('hidden');

    function escapeHtml(str) {
      return String(str ?? '').replace(/[&<>"']/g, c => ({
        '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
      }[c]));
    }

    function adminToken() { return sessionStorage.getItem('piro_admin_token'); }
    function notificarNavegacaoAdmin() {
      window.dispatchEvent(new Event('tico-admin-session-changed'));
    }
    function adminHeaders() {
      const token = adminToken();
      return token
        ? { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }
        : { 'Content-Type': 'application/json' };
    }
    let adminSessionTimer = null;
    let contasExpiryTimer = null;

    function agendarExpiracaoAdmin(segundos) {
      clearTimeout(adminSessionTimer);
      adminSessionTimer = setTimeout(() => encerrarSessaoAdmin(true), Math.max(1, segundos) * 1000);
    }

    function encerrarSessaoAdmin(expirada = false) {
      clearTimeout(adminSessionTimer);
      sessionStorage.removeItem('piro_admin_token');
      sessionStorage.removeItem('piro_admin_key');
      notificarNavegacaoAdmin();
      bloquearContas();
      if (typeof autosyncTimer !== 'undefined' && autosyncTimer) clearInterval(autosyncTimer);
      if (typeof logsLiveTimer !== 'undefined' && logsLiveTimer) clearInterval(logsLiveTimer);
      hide('painel');
      show('tela-login');
      $('admin-email').value = '';
      $('admin-key').value = '';
      if (expirada) {
        $('login-erro').textContent = 'Sua sessão administrativa expirou. Entre novamente.';
        show('login-erro');
      }
    }

    let toastTimer;
    function toast(msg, tipo = 'ok') {
      const t = $('toast');
      t.textContent = msg;
      t.className = `toast toast--${tipo}`;
      void t.offsetWidth;
      t.classList.add('toast--show');
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => t.classList.remove('toast--show'), 2800);
    }

    function horaAgora() {
      return new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    }

    function formatNum(n) {
      return Number(n || 0).toLocaleString('pt-BR');
    }

    /* ── Nomes customizados (localStorage como cache local) ── */
    function nomesCustomLocais() {
      try { return JSON.parse(localStorage.getItem('piro_nomes_grupo') || '{}'); }
      catch { return {}; }
    }
    function salvarNomeCustomLocal(jid, nome) {
      const atual = nomesCustomLocais();
      atual[jid] = nome;
      localStorage.setItem('piro_nomes_grupo', JSON.stringify(atual));
    }
    function nomeExibicao(grupo) {
      const local = nomesCustomLocais()[grupo.idGrupo];
      return grupo.nomeCustom || local || grupo.nome || 'Grupo sem nome';
    }
    function nomeGrupoPorJid(jid) {
      const g = gruposCache.find(x => x.idGrupo === jid);
      return g ? nomeExibicao(g) : jid;
    }

    /* ===== LOGIN ===== */
    $('btn-toggle-senha').addEventListener('click', () => {
      const campo = $('admin-key');
      const visivel = campo.type === 'text';
      campo.type = visivel ? 'password' : 'text';
      $('btn-toggle-senha').textContent = visivel ? '👁' : '🙈';
    });

    $('btn-login').addEventListener('click', async () => {
      const email = $('admin-email').value.trim().toLowerCase();
      const password = $('admin-key').value;
      if (!email || email.length > 254 || !password || password.length > 128) return;
      $('btn-login').disabled = true;
      $('btn-login').textContent = 'Verificando...';
      hide('login-erro');
      try {
        const res = await fetch(`${API}/admin/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || typeof data.token !== 'string' || !data.token) {
          $('login-erro').textContent = res.status === 429
            ? 'Muitas tentativas de login. Aguarde 15 minutos.'
            : (data.error || 'Email ou senha inválidos.');
          show('login-erro');
          return;
        }
        sessionStorage.setItem('piro_admin_token', data.token);
        notificarNavegacaoAdmin();
        sessionStorage.removeItem('piro_admin_key');
        sessionStorage.removeItem('piro_contas_token');
        agendarExpiracaoAdmin(Number(data.expiresIn) || 3600);
        $('admin-key').value = '';
        $('admin-email').value = '';
        hide('tela-login');
        show('painel');
        iniciarPainel();
      } catch {
        $('login-erro').textContent = 'Não foi possível conectar ao servidor.';
        show('login-erro');
      } finally {
        $('btn-login').disabled = false;
        $('btn-login').textContent = 'Entrar';
      }
    });

    $('admin-email').addEventListener('keydown', e => { if (e.key === 'Enter') $('admin-key').focus(); });
    $('admin-key').addEventListener('keydown', e => { if (e.key === 'Enter') $('btn-login').click(); });

    /* ===== LOGOUT ===== */
    $('btn-logout').addEventListener('click', () => encerrarSessaoAdmin(false));

    /* ===== SIDEBAR ===== */
    $('btn-abrir-sidebar').addEventListener('click', () => {
      $('sidebar').classList.add('aberta');
      $('sidebar-overlay').classList.remove('hidden');
    });
    $('btn-fechar-sidebar').addEventListener('click', fecharSidebar);
    $('sidebar-overlay').addEventListener('click', fecharSidebar);

    function fecharSidebar() {
      $('sidebar').classList.remove('aberta');
      $('sidebar-overlay').classList.add('hidden');
    }

    /* ===== NAVEGAÇÃO ===== */
    const ABAS_VALIDAS = ['dashboard', 'grupos', 'cobranca', 'suporte', 'mensagens', 'warns', 'ppp', 'usuarios', 'economia', 'logs', 'contas'];
const titulosAbas  = {
  dashboard: 'Dashboard', grupos: 'Grupos', cobranca: 'Cobrança', suporte: 'Suporte e feedback', mensagens: 'Mensagens',
  warns: 'Warns / Bans', ppp: 'Moderação PPP', usuarios: 'Usuários', economia: 'Economia', logs: 'Logs', contas: 'Contas'
};

    function ativarAba(aba) {
      if (!ABAS_VALIDAS.includes(aba)) aba = 'dashboard';
      document.querySelectorAll('.aba-conteudo').forEach(el => el.classList.add('hidden'));
      document.querySelectorAll('.nav-item').forEach(el => el.classList.remove('active'));
      document.querySelectorAll('.aba').forEach(el => el.classList.remove('active'));
      show(`aba-${aba}`);
      document.querySelector(`.nav-item[data-aba="${aba}"]`)?.classList.add('active');
      document.querySelector(`.aba[data-aba="${aba}"]`)?.classList.add('active');
      $('topbar-titulo').textContent = titulosAbas[aba] || '';
      if (location.hash !== `#${aba}`) history.replaceState(null, '', `#${aba}`);
      fecharSidebar();

      if (aba === 'suporte') window.abrirSuporteAdmin(adminHeaders);
      if (aba === 'cobranca') carregarPainelCobranca();
      if (aba === 'economia') carregarEconomia();
      if (aba === 'logs')     carregarLogs();
      if (aba === 'ppp')      window.carregarModeracaoPPP?.();
    }

    document.querySelectorAll('.nav-item').forEach(el => {
      el.addEventListener('click', e => { e.preventDefault(); ativarAba(el.dataset.aba); });
    });
    document.querySelectorAll('.aba').forEach(el => {
      el.addEventListener('click', () => ativarAba(el.dataset.aba));
    });

    /* ===== MODAL DE CONFIRMAÇÃO ===== */
    let modalCallback = null;

    function abrirModal(titulo, msg, cb) {
      $('modal-titulo').textContent = titulo;
      $('modal-msg').textContent    = msg;
      modalCallback = cb;
      show('modal-overlay');
    }

    $('modal-cancelar').addEventListener('click',  () => hide('modal-overlay'));
    $('modal-confirmar').addEventListener('click', () => {
      hide('modal-overlay');
      if (modalCallback) modalCallback();
    });
    $('modal-overlay').addEventListener('click', e => { if (e.target.id === 'modal-overlay') hide('modal-overlay'); });

    /* ===== MODAL RENOMEAR GRUPO ===== */
    let renomearJidAtual = null;

    function abrirModalRenomear(jid, nomeAtual) {
      renomearJidAtual = jid;
      $('renomear-jid-ref').textContent = jid;
      $('renomear-input').value = (nomeAtual === jid || nomeAtual === 'Grupo sem nome') ? '' : nomeAtual;
      show('modal-renomear-overlay');
      setTimeout(() => $('renomear-input').focus(), 50);
    }

    function fecharModalRenomear() {
      hide('modal-renomear-overlay');
      renomearJidAtual = null;
    }

    $('renomear-cancelar').addEventListener('click', fecharModalRenomear);
    $('modal-renomear-overlay').addEventListener('click', e => {
      if (e.target.id === 'modal-renomear-overlay') fecharModalRenomear();
    });
    $('renomear-input').addEventListener('keydown', e => { if (e.key === 'Enter') $('renomear-salvar').click(); });

    $('renomear-salvar').addEventListener('click', async () => {
      if (!renomearJidAtual) return;
      const novoNome = $('renomear-input').value.trim();
      if (!novoNome) { toast('Digite um nome válido.', 'erro'); return; }

      const jid = renomearJidAtual;
      $('renomear-salvar').disabled = true;

      salvarNomeCustomLocal(jid, novoNome);

      try {
        const res = await fetch(`${API}/admin/grupo/${encodeURIComponent(jid)}/nome`, {
          method: 'PATCH',
          headers: adminHeaders(),
          body: JSON.stringify({ nome: novoNome })
        });
        if (!res.ok) throw new Error();
        toast('Nome salvo no banco de dados!');
      } catch {
        toast('Nome salvo localmente (erro ao persistir no backend).', 'erro');
      }

      const grupo = gruposCache.find(g => g.idGrupo === jid);
      if (grupo) grupo.nomeCustom = novoNome;

      atualizarListaGrupos();
      popularSelectMensagens(gruposCache);
      atualizarDashboard();
      fecharModalRenomear();
      $('renomear-salvar').disabled = false;
    });

    /* ===== GRUPOS ===== */
    let gruposCache    = [];
    let grupoSortAtual = 'xp';

    function ordenarGrupos(lista, modo) {
      const copia = [...lista];
      if      (modo === 'membros') copia.sort((a, b) => (b.membros || 0) - (a.membros || 0));
      else if (modo === 'nome')    copia.sort((a, b) => nomeExibicao(a).localeCompare(nomeExibicao(b), 'pt-BR'));
      else                         copia.sort((a, b) => (b.xpTotal || 0) - (a.xpTotal || 0));
      return copia;
    }

    function gruposFiltrados() {
      const termo = $('grupos-busca').value.trim().toLowerCase();
      let lista = gruposCache;
      if (termo) {
        lista = lista.filter(g =>
          nomeExibicao(g).toLowerCase().includes(termo) ||
          g.idGrupo.toLowerCase().includes(termo)
        );
      }
      return { lista: ordenarGrupos(lista, grupoSortAtual), comFiltro: !!termo };
    }

    function atualizarListaGrupos() {
      const { lista, comFiltro } = gruposFiltrados();
      renderGrupos(lista, comFiltro);
    }

    async function carregarGrupos() {
      hide('grupos-erro');
      hide('grupos-lista');
      hide('grupos-vazio');
      show('grupos-loading');
      try {
        const res = await fetch(`${API}/grupos`, { headers: adminHeaders() });
        if (!res.ok) throw new Error();
        const { grupos } = await res.json();
        gruposCache = grupos || [];
        document.dispatchEvent(new Event('tico-admin-groups-loaded'));
        atualizarListaGrupos();
        popularSelectMensagens(gruposCache);
        atualizarDashboard();
        $('sidebar-sync').textContent = `Atualizado às ${horaAgora()}`;
      } catch {
        hide('grupos-loading');
        show('grupos-erro');
      }
    }

    function renderGrupos(grupos, comFiltro = false) {
      hide('grupos-loading');
      $('grupos-contagem').textContent = gruposCache.length ? `(${grupos.length})` : '';

      if (!grupos.length) {
        $('grupos-vazio').textContent = comFiltro
          ? '🔍 Nenhum grupo encontrado para essa busca.'
          : 'Nenhum grupo encontrado.';
        hide('grupos-lista');
        show('grupos-vazio');
        return;
      }
      hide('grupos-vazio');

      const lista = $('grupos-lista');
      lista.innerHTML = grupos.map(g => {
        const nomeReal   = nomeExibicao(g);
        const nomeEsc    = escapeHtml(nomeReal);
        const jidEsc     = escapeHtml(g.idGrupo);
        const membrosNum = Number(g.membros);
        const membrosTxt = Number.isFinite(membrosNum) && membrosNum >= 0
          ? `${Math.floor(membrosNum)} membro${Math.floor(membrosNum) === 1 ? '' : 's'}` : '';
        const xpTxt = g.xpTotal != null ? `${formatNum(g.xpTotal)} XP total` : '';

        return `
        <div class="grupo-card" data-jid="${jidEsc}">
          <div class="grupo-card-body" style="width:100%;">
            <div style="display:flex;align-items:center;gap:1rem;flex-wrap:wrap;">
              <div class="grupo-info" style="flex:1;min-width:180px;">
                <div class="grupo-nome-linha">
                  <span class="grupo-nome">${nomeEsc}</span>
                  <button class="btn-renomear" data-jid="${jidEsc}" data-nome="${nomeEsc}" title="Renomear grupo">${TicoIcons.svg("pencil")}</button>
                </div>
                <span class="grupo-jid">${jidEsc}<button class="btn-copiar-jid" data-jid="${jidEsc}">copiar</button></span>
                ${(membrosTxt || xpTxt) ? `<div class="grupo-meta" aria-label="Resumo do grupo">${membrosTxt ? `<span class="grupo-meta-item"><span class="grupo-meta-icon">${TicoIcons.svg("users-round")}</span>${membrosTxt}</span>` : ''}${xpTxt ? `<span class="grupo-meta-item"><span class="grupo-meta-icon">${TicoIcons.svg("zap")}</span>${xpTxt}</span>` : ''} </div>` : ''}
                <button class="btn-ver-gold" data-jid="${jidEsc}">${TicoIcons.svg("coins")} Ver Prata</button>
              </div>
              <div class="grupo-toggles" role="group" aria-label="Configurações do grupo">
                <div class="toggle-wrap ${g.config?.botAtivo !== false ? 'is-active' : ''}">
                  <div class="toggle-heading"><span class="toggle-icon" aria-hidden="true">${TicoIcons.svg("bot")}</span><span class="toggle-label">Bot</span></div>
                  <div class="toggle-control">
                    <button type="button" class="toggle ${g.config?.botAtivo !== false ? 'on' : ''}"
                      data-jid="${jidEsc}" data-campo="botAtivo" data-label="Bot"
                      aria-pressed="${g.config?.botAtivo !== false}" aria-label="Bot"></button>
                    <span class="toggle-status" aria-live="polite">${g.config?.botAtivo !== false ? 'Ligado' : 'Desligado'}</span>
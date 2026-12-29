    const API = window.TICO_API_BASE || 'https://tico-bot-ks6e.onrender.com/api';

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
    // As duas fontes do painel mantêm estado independente; nenhum zero é inventado.
    const adminDashboardSources = { grupos: {state:'idle',seq:0,loaded:false}, warns: {state:'idle',seq:0,loaded:false} };
    function resetAdminDashboardSources() {
      for (const entry of Object.values(adminDashboardSources)) {
        entry.seq++; entry.state='idle'; entry.loaded=false;
      }
    }
    function iniciarConsultaAdmin(source) {
      const token=adminToken();
      if (!token) return null;
      const entry=adminDashboardSources[source];
      const seq=++entry.seq;
      entry.state='pending';
      atualizarDashboard();
      return {token,seq};
    }
    function consultaAdminAtual(source,request) {
      return request && adminToken()===request.token && adminDashboardSources[source].seq===request.seq;
    }
    function concluirConsultaAdmin(source,request,ok) {
      if (!consultaAdminAtual(source,request)) return false;
      const entry=adminDashboardSources[source];
      entry.state=ok?'ready':'error';
      if(ok) entry.loaded=true;
      atualizarDashboard();
      return true;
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
      resetAdminDashboardSources();
      fecharSidebar();
      fecharModalConfirmacao(false);
      fecharModalRenomear();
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
      const button = $('btn-toggle-senha');
      button.setAttribute('aria-pressed', String(!visivel));
      button.setAttribute('aria-label', visivel ? 'Mostrar senha' : 'Ocultar senha');
      button.innerHTML = TicoIcons.svg(visivel ? 'eye' : 'eye-off');
    });

    $('btn-login').addEventListener('click', async () => {
      const email = $('admin-email').value.trim().toLowerCase();
      const password = $('admin-key').value;
      if ($('btn-login').disabled) return;
      if (!email || email.length > 254 || !password || password.length > 128) {
        $('login-erro').textContent = 'Informe um email e uma senha válidos.';
        show('login-erro');
        return;
      }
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
        // O login administrativo não é um login social. Quando não há sessão
        // comum, use a mesma autenticação já existente, com as credenciais
        // fornecidas pelo administrador. Não converta o token administrativo.
        if (!sessionStorage.getItem('piro_jwt')) {
          try {
            const accountResponse = await fetch(`${API}/auth/login`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ identifier: email, password }),
              signal: typeof AbortSignal.timeout === 'function' ? AbortSignal.timeout(6000) : undefined,
            });
            const account = await accountResponse.json().catch(() => ({}));
            if (accountResponse.ok && typeof account.jwt === 'string' && account.jwt
                && typeof account.adminToken === 'string' && account.adminToken
                && adminToken() === data.token && !sessionStorage.getItem('piro_jwt')) {
              sessionStorage.setItem('piro_jwt', account.jwt);
              window.dispatchEvent(new Event('tico-auth-session-changed'));
            }
          } catch { /* A sessão admin é independente da conectividade social. */ }
        }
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
      $('btn-abrir-sidebar').setAttribute('aria-expanded','true');
      $('admin-menu-search').focus();
    });
    $('btn-fechar-sidebar').addEventListener('click', fecharSidebar);
    $('sidebar-overlay').addEventListener('click', fecharSidebar);

    function fecharSidebar() {
      const estavaAberta=$('sidebar').classList.contains('aberta');
      $('sidebar').classList.remove('aberta');
      $('sidebar-overlay').classList.add('hidden');
      $('btn-abrir-sidebar').setAttribute('aria-expanded','false');
      if (estavaAberta && !$('painel').classList.contains('hidden')) $('btn-abrir-sidebar').focus();
    }
    function normalizarBuscaAdmin(value) {
      return String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt-BR').trim();
    }
    function filtrarMenuAdmin() {
      const term=normalizarBuscaAdmin($('admin-menu-search').value);
      let total=0, label=null, groupCount=0;
      for(const element of document.querySelector('.sidebar-nav').children){
        if(element.classList.contains('sidebar-section-label')){
          if(label) label.hidden=!!term && groupCount===0;
          label=element; groupCount=0;
        } else if(element.matches('.nav-item')){
          const visible=normalizarBuscaAdmin(element.textContent+' '+element.dataset.aba).includes(term);
          element.hidden=!visible;
          if(visible){total++;groupCount++;}
        }
      }
      if(label) label.hidden=!!term && groupCount===0;
      $('admin-menu-empty').hidden=total!==0;
    }
    $('admin-menu-search').addEventListener('input',filtrarMenuAdmin);
    $('admin-menu-search').addEventListener('keydown',event=>{
      if(event.key==='Enter'){
        const first=document.querySelector('.sidebar-nav .nav-item:not([hidden])');
        if(first){event.preventDefault();first.click();}
      }
    });

    /* ===== NAVEGAÇÃO ===== */
    const ABAS_VALIDAS = ['dashboard', 'grupos', 'cobranca', 'suporte', 'figurinhas', 'mensagens', 'warns', 'ppp', 'usuarios', 'economia', 'logs', 'contas'];
const titulosAbas  = {
  dashboard: 'Visão geral', grupos: 'Grupos', cobranca: 'Cobrança', suporte: 'Suporte e feedback', figurinhas: 'Moderação de figurinhas', mensagens: 'Mensagens',
  warns: 'Warns / Bans', ppp: 'Moderação PPP', usuarios: 'Usuários', economia: 'Economia', logs: 'Logs', contas: 'Contas'
};

    function ativarAba(aba) {
      if (!ABAS_VALIDAS.includes(aba)) aba = 'dashboard';
      document.querySelectorAll('.aba-conteudo').forEach(el => el.classList.add('hidden'));
      document.querySelectorAll('.nav-item, .aba').forEach(el => {
        const active=el.dataset.aba===aba;
        el.classList.toggle('active',active);
        if(el.matches('.sidebar-nav .nav-item')) {
          if(active) el.setAttribute('aria-current','page'); else el.removeAttribute('aria-current');
        }
        if(el.matches('.aba')) el.setAttribute('aria-pressed',String(active));
      });
      show(`aba-${aba}`);
      $('admin-menu-search').value='';
      filtrarMenuAdmin();
      $('topbar-titulo').textContent = titulosAbas[aba] || '';
      if (location.hash !== `#${aba}`) history.replaceState(null, '', `#${aba}`);
      fecharSidebar();

      if (aba === 'suporte') window.abrirSuporteAdmin(adminHeaders);
      if (aba === 'figurinhas') window.abrirGaleriaAdmin?.(adminHeaders);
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

    window.addEventListener('hashchange',()=>{
      if(!$('painel').classList.contains('hidden')) ativarAba(location.hash.slice(1));
    });

    /* ===== MODAL DE CONFIRMAÇÃO ===== */
    let modalCallback = null;
    let modalReturnFocus = null;
    function fecharModalConfirmacao(restaurarFoco = true) {
      modalCallback=null;
      hide('modal-overlay');
      $('painel').inert=false;
      if(restaurarFoco && modalReturnFocus?.isConnected) modalReturnFocus.focus();
      modalReturnFocus=null;
    }

    function abrirModal(titulo, msg, cb) {
      $('modal-titulo').textContent = titulo;
      $('modal-msg').textContent    = msg;
      modalCallback = cb;
      modalReturnFocus = document.activeElement;
      show('modal-overlay');
      $('painel').inert=true;
      $('modal-cancelar').focus();
    }

    $('modal-cancelar').addEventListener('click', () => fecharModalConfirmacao());
    $('modal-confirmar').addEventListener('click', () => {
      const callback=modalCallback;
      fecharModalConfirmacao();
      if (callback && adminToken()) callback();
    });
    $('modal-overlay').addEventListener('click', e => { if (e.target.id === 'modal-overlay') fecharModalConfirmacao(); });

    document.addEventListener('keydown',event=>{
      if(event.key!=='Tab') return;
      const dialog=document.querySelector('.modal-overlay:not(.hidden)');
      if(!dialog) return;
      const focusable=[...dialog.querySelectorAll('button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),a[href]')].filter(el=>el.getClientRects().length);
      if(!focusable.length)return;
      const first=focusable[0],last=focusable[focusable.length-1];
      if(event.shiftKey && (document.activeElement===first || !dialog.contains(document.activeElement))){event.preventDefault();last.focus();}
      else if(!event.shiftKey && (document.activeElement===last || !dialog.contains(document.activeElement))){event.preventDefault();first.focus();}
    });

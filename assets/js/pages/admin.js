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
      bloquearContas();
      if (typeof autosyncTimer !== 'undefined' && autosyncTimer) clearInterval(autosyncTimer);
      if (typeof logsLiveTimer !== 'undefined' && logsLiveTimer) clearInterval(logsLiveTimer);
      hide('painel');
      show('tela-login');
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
      const chave = $('admin-key').value;
      if (!chave || chave.length > 512) return;
      $('btn-login').disabled = true;
      $('btn-login').textContent = 'Verificando...';
      hide('login-erro');
      try {
        const res = await fetch(`${API}/admin/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ key: chave }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || typeof data.token !== 'string' || !data.token) {
          $('login-erro').textContent = res.status === 429
            ? 'Muitas tentativas de login. Aguarde 15 minutos.'
            : (data.error || 'Chave inválida. Tente novamente.');
          show('login-erro');
          return;
        }
        sessionStorage.setItem('piro_admin_token', data.token);
        sessionStorage.removeItem('piro_admin_key');
        sessionStorage.removeItem('piro_contas_token');
        agendarExpiracaoAdmin(Number(data.expiresIn) || 3600);
        $('admin-key').value = '';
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
    const ABAS_VALIDAS = ['dashboard', 'grupos', 'mensagens', 'warns', 'usuarios', 'economia', 'logs', 'contas'];
const titulosAbas  = {
  dashboard: 'Dashboard', grupos: 'Grupos', mensagens: 'Mensagens',
  warns: 'Warns / Bans', usuarios: 'Usuários', economia: 'Economia', logs: 'Logs', contas: 'Contas'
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

      if (aba === 'economia') carregarEconomia();
      if (aba === 'logs')     carregarLogs();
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
                  <button class="btn-renomear" data-jid="${jidEsc}" data-nome="${nomeEsc}" title="Renomear grupo">✎</button>
                </div>
                <span class="grupo-jid">${jidEsc}<button class="btn-copiar-jid" data-jid="${jidEsc}">copiar</button></span>
                ${(membrosTxt || xpTxt) ? `<span class="grupo-meta">${[membrosTxt, xpTxt].filter(Boolean).join(' · ')}</span>` : ''}
                <button class="btn-ver-gold" data-jid="${jidEsc}">🪙 Ver Prata</button>
              </div>
              <div class="grupo-toggles" role="group" aria-label="Configurações do grupo">
                <div class="toggle-wrap ${g.config?.botAtivo !== false ? 'is-active' : ''}">
                  <div class="toggle-heading"><span class="toggle-icon" aria-hidden="true">🤖</span><span class="toggle-label">Bot</span></div>
                  <div class="toggle-control">
                    <button type="button" class="toggle ${g.config?.botAtivo !== false ? 'on' : ''}"
                      data-jid="${jidEsc}" data-campo="botAtivo" data-label="Bot"
                      aria-pressed="${g.config?.botAtivo !== false}" aria-label="Bot"></button>
                    <span class="toggle-status" aria-live="polite">${g.config?.botAtivo !== false ? 'Ligado' : 'Desligado'}</span>
                  </div>
                </div>
                <div class="toggle-wrap ${g.config?.xpAtivo !== false ? 'is-active' : ''}">
                  <div class="toggle-heading"><span class="toggle-icon" aria-hidden="true">⭐</span><span class="toggle-label">XP</span></div>
                  <div class="toggle-control">
                    <button type="button" class="toggle ${g.config?.xpAtivo !== false ? 'on' : ''}"
                      data-jid="${jidEsc}" data-campo="xpAtivo" data-label="XP"
                      aria-pressed="${g.config?.xpAtivo !== false}" aria-label="XP"></button>
                    <span class="toggle-status" aria-live="polite">${g.config?.xpAtivo !== false ? 'Ligado' : 'Desligado'}</span>
                  </div>
                </div>
                <div class="toggle-wrap ${!!g.config?.antiLink ? 'is-active' : ''}">
                  <div class="toggle-heading"><span class="toggle-icon" aria-hidden="true">🔗</span><span class="toggle-label">Anti-Link</span></div>
                  <div class="toggle-control">
                    <button type="button" class="toggle ${g.config?.antiLink ? 'on' : ''}"
                      data-jid="${jidEsc}" data-campo="antiLink" data-label="Anti-Link"
                      aria-pressed="${!!g.config?.antiLink}" aria-label="Anti-Link"></button>
                    <span class="toggle-status" aria-live="polite">${g.config?.antiLink ? 'Ligado' : 'Desligado'}</span>
                  </div>
                </div>
                <div class="toggle-wrap ${g.config?.boasVindas !== false ? 'is-active' : ''}">
                  <div class="toggle-heading"><span class="toggle-icon" aria-hidden="true">👋</span><span class="toggle-label">Boas-Vindas</span></div>
                  <div class="toggle-control">
                    <button type="button" class="toggle ${g.config?.boasVindas !== false ? 'on' : ''}"
                      data-jid="${jidEsc}" data-campo="boasVindas" data-label="Boas-Vindas"
                      aria-pressed="${g.config?.boasVindas !== false}" aria-label="Boas-Vindas"></button>
                    <span class="toggle-status" aria-live="polite">${g.config?.boasVindas !== false ? 'Ligado' : 'Desligado'}</span>
                  </div>
                </div>
                <div class="modo-interface-config">
                  <label for="modo-interface-${jidEsc.replace(/[^a-z0-9]/gi,'_')}">🎛️ Modo de interface</label>
                  <select
                    id="modo-interface-${jidEsc.replace(/[^a-z0-9]/gi,'_')}"
                    class="modo-interface-select"
                    data-jid="${jidEsc}"
                    aria-label="Modo de interface do grupo ${nomeEsc}">
                    <option value="tradicional" ${g.config?.modoInterface !== 'interativo' ? 'selected' : ''}>Tradicional · mensagens em texto</option>
                    <option value="interativo" ${g.config?.modoInterface === 'interativo' ? 'selected' : ''}>Interativo · botões e listas</option>
                  </select>
                </div>
              </div>
            </div>
            <!-- Painel de Prata (oculto por padrão) -->
            <div class="gold-painel hidden" id="gold-painel-${jidEsc.replace(/[^a-z0-9]/gi,'_')}">
              <div class="gold-painel-titulo">🪙 Ranking de saldo em Prata do grupo</div>
              <div class="gold-loading" id="gold-loading-${jidEsc.replace(/[^a-z0-9]/gi,'_')}">
                <div class="spinner"></div> Carregando...
              </div>
              <div class="gold-rank-lista" id="gold-rank-${jidEsc.replace(/[^a-z0-9]/gi,'_')}"></div>

              <div class="gold-painel-titulo" style="margin-top:.85rem;">Ajustar saldo em Prata do membro</div>
              <div class="gold-acoes">
                <div class="field" style="flex:2;min-width:160px;">
                  <label>Membro (número ou JID)</label>
                  <input type="text" class="gold-membro-input" id="gold-membro-${jidEsc.replace(/[^a-z0-9]/gi,'_')}" placeholder="5511999..." />
                </div>
                <div class="field" style="max-width:110px;">
                  <label>Quantidade</label>
                  <input type="number" class="gold-qty-input" id="gold-qty-${jidEsc.replace(/[^a-z0-9]/gi,'_')}" min="1" placeholder="100" />
                </div>
                <button class="btn-gold-dar"   data-jid="${jidEsc}" data-op="dar">+ Dar</button>
<button class="btn-gold-rem"   data-jid="${jidEsc}" data-op="remover">− Remover</button>
<button class="btn-gold-reset" data-jid="${jidEsc}" data-op="reset-membro" style="background:var(--verm-dim);border-color:rgba(255,59,110,.3);color:var(--vermelho);">🗑 Zerar membro</button>
<button class="btn-gold-reset" data-jid="${jidEsc}" data-op="reset-grupo">🗑 Zerar grupo</button>
              </div>
            </div>
          </div>
        </div>`;
      }).join('');

      // Eventos
      lista.querySelectorAll('.toggle').forEach(btn => {
        btn.addEventListener('click', () => alternarToggle(btn));
      });
      lista.querySelectorAll('.modo-interface-select').forEach(select => {
        select.addEventListener('change', () => salvarModoInterface(select));
      });
      lista.querySelectorAll('.btn-renomear').forEach(btn => {
        btn.addEventListener('click', () => abrirModalRenomear(btn.dataset.jid, btn.dataset.nome));
      });
      lista.querySelectorAll('.btn-copiar-jid').forEach(btn => {
        btn.addEventListener('click', async () => {
          try {
            await navigator.clipboard.writeText(btn.dataset.jid);
            toast('JID copiado para a área de transferência.');
          } catch {
            toast('Não foi possível copiar o JID.', 'erro');
          }
        });
      });
      lista.querySelectorAll('.btn-ver-gold').forEach(btn => {
        btn.addEventListener('click', () => toggleGoldPainel(btn.dataset.jid));
      });
      lista.querySelectorAll('.btn-gold-dar, .btn-gold-rem, .btn-gold-reset').forEach(btn => {
        btn.addEventListener('click', () => acaoGoldGrupo(btn.dataset.jid, btn.dataset.op));
      });

      show('grupos-lista');
    }

    /* ===== PAINEL DE PRATA (por grupo) ===== */
    const goldPainelAberto = new Set();

    function idSafe(jid) {
      if (!jid || typeof jid !== 'string') return 'jid_invalido';
      return jid.replace(/[^a-z0-9]/gi, '_').slice(0, 100);
    }

    async function toggleGoldPainel(jid) {
      const safe   = idSafe(jid);
      const painel = $(`gold-painel-${safe}`);
      if (!painel) return;

      if (painel.classList.contains('hidden')) {
        painel.classList.remove('hidden');
        goldPainelAberto.add(jid);
        await carregarGoldRanking(jid);
      } else {
        painel.classList.add('hidden');
        goldPainelAberto.delete(jid);
      }
    }

    async function carregarGoldRanking(jid) {
      const safe    = idSafe(jid);
      const loading = $(`gold-loading-${safe}`);
      const lista   = $(`gold-rank-${safe}`);
      if (!loading || !lista) return;

      loading.style.display = 'flex';
      lista.innerHTML = '';

      try {
        const res = await fetch(`${API}/admin/grupo/${encodeURIComponent(jid)}/gold-ranking`, {
          headers: adminHeaders()
        });
        if (!res.ok) throw new Error();
        const { ranking } = await res.json();

        loading.style.display = 'none';

        if (!ranking || !ranking.length) {
          lista.innerHTML = '<div class="dash-vazio">Nenhum membro com saldo em Prata neste grupo.</div>';
          return;
        }

        lista.innerHTML = ranking.map((m, i) => {
  const posClass    = i === 0 ? 'p1' : i === 1 ? 'p2' : i === 2 ? 'p3' : '';
  const jidEsc      = escapeHtml(m.idWhatsApp || '');
  const telefoneEsc = escapeHtml(m.telefone || m.idWhatsApp?.split('@')[0] || '—');
  return `
  <div class="gold-rank-item">
    <span class="gold-rank-pos ${posClass}">${i+1}</span>
    <div class="gold-rank-info">
      <span class="gold-rank-nome">${escapeHtml(m.nome || telefoneEsc)}</span>
      <span class="gold-rank-sub">📱 +${telefoneEsc} &nbsp;·&nbsp; ${jidEsc}</span>
    </div>
    <span class="gold-rank-val">🪙 ${formatNum(m.gold)}</span>
    <button class="btn-copiar-jid gold-rank-copiar" data-jid="${jidEsc}" title="Copiar JID completo">copiar</button>
  </div>`;
}).join('');

        lista.querySelectorAll('.gold-rank-copiar').forEach(btn => {
          btn.addEventListener('click', async () => {
            try {
              await navigator.clipboard.writeText(btn.dataset.jid);
              toast('JID copiado.');
            } catch {
              toast('Não foi possível copiar.', 'erro');
            }
          });
        });
      } catch {
        loading.style.display = 'none';
        lista.innerHTML = '<div class="estado-erro" style="font-size:.8rem;padding:.5rem .75rem;">Erro ao carregar ranking.</div>';
      }
    }

    async function acaoGoldGrupo(jid, op) {
      const safe = idSafe(jid);

      if (op === 'reset-grupo') {
        abrirModal(
          'Zerar saldo em Prata do grupo',
          `Isso vai zerar o saldo em Prata de TODOS os membros de "${nomeGrupoPorJid(jid)}". Não pode ser desfeito!`,
          async () => {
            try {
              const res = await fetch(`${API}/admin/grupo/${encodeURIComponent(jid)}/gold/reset`, {
                method: 'DELETE', headers: adminHeaders()
              });
              if (!res.ok) throw new Error();
              toast('✅ Saldos em Prata de todos os membros zerados.');
              await carregarGoldRanking(jid);
            } catch {
              toast('Erro ao zerar saldo em Prata do grupo.', 'erro');
            }
          }
        );
        return;
      }

      if (op === 'reset-membro') {
        const membroInput = $(`gold-membro-${safe}`);
        const membro = membroInput?.value.trim();
        if (!membro) { toast('Digite o número ou JID do membro.', 'erro'); return; }
        const jidMembro = membro.includes('@') ? membro : `${membro}@s.whatsapp.net`;
        abrirModal(
          'Zerar saldo em Prata do membro',
          `Isso vai zerar TODO o saldo em Prata de ${membro} em "${nomeGrupoPorJid(jid)}". Não pode ser desfeito!`,
          async () => {
            try {
              const res = await fetch(`${API}/admin/usuario/gold/reset-grupo`, {
  method: 'POST',
  headers: adminHeaders(),
  body: JSON.stringify({ idWhatsApp: jidMembro, idGrupo: jid })
});
              if (!res.ok) throw new Error();
              toast('✅ Saldo em Prata do membro zerado.');
              if (membroInput) membroInput.value = '';
              await carregarGoldRanking(jid);
            } catch {
              toast('Erro ao zerar saldo em Prata do membro.', 'erro');
            }
          }
        );
        return;
      }

      const membroInput = $(`gold-membro-${safe}`);
      const qtyInput    = $(`gold-qty-${safe}`);
      const membro = membroInput?.value.trim();
      const valor  = parseInt(qtyInput?.value, 10);

      if (!membro) { toast('Digite o número ou JID do membro.', 'erro'); return; }
      if (!valor || valor <= 0) { toast('Digite uma quantidade válida.', 'erro'); return; }

      const nomeG  = nomeGrupoPorJid(jid);
      const titulo = op === 'dar' ? 'Dar Prata' : 'Remover Prata';
      const texto  = op === 'dar'
        ? `Dar ${formatNum(valor)} de Prata para ${membro} em "${nomeG}"?`
        : `Remover ${formatNum(valor)} de Prata de ${membro} em "${nomeG}"?`;

      abrirModal(titulo, texto, async () => {
        try {
          const jidMembro = membro.includes('@') ? membro : `${membro}@s.whatsapp.net`;
          const res = await fetch(`${API}/admin/usuario/${encodeURIComponent(jidMembro)}/gold`, {
            method: 'PATCH',
            headers: adminHeaders(),
            body: JSON.stringify({ idGrupo: jid, valor, operacao: op })
          });
          if (!res.ok) throw new Error();
          toast(`✅ Saldo em Prata ${op === 'dar' ? 'adicionado' : 'removido'} com sucesso.`);
          if (membroInput) membroInput.value = '';
          if (qtyInput)    qtyInput.value    = '';
          await carregarGoldRanking(jid);
        } catch {
          toast('Erro ao ajustar saldo em Prata.', 'erro');
        }
      });
    }

    function atualizarVisualToggle(btn, ativo) {
      btn.classList.toggle('on', ativo);
      btn.setAttribute('aria-pressed', String(ativo));
      const cartao = btn.closest('.toggle-wrap');
      cartao?.classList.toggle('is-active', ativo);
      const estado = btn.closest('.toggle-control')?.querySelector('.toggle-status');
      if (estado) estado.textContent = ativo ? 'Ligado' : 'Desligado';
      const nome = btn.dataset.label || 'Configuração';
      btn.setAttribute('aria-label', `${nome}: ${ativo ? 'ligado' : 'desligado'}`);
      btn.title = `${ativo ? 'Desativar' : 'Ativar'} ${nome}`;
    }

    async function alternarToggle(btn) {
      const jid      = btn.dataset.jid;
      const campo    = btn.dataset.campo;
      const novoValor = !btn.classList.contains('on');

      btn.disabled = true;
      atualizarVisualToggle(btn, novoValor);

      try {
        const res = await fetch(`${API}/admin/grupo/${encodeURIComponent(jid)}/config`, {
          method: 'PATCH',
          headers: adminHeaders(),
          body: JSON.stringify({ [campo]: novoValor })
        });
        if (!res.ok) throw new Error();
        const grupo = gruposCache.find(g => g.idGrupo === jid);
        if (grupo) grupo.config = { ...grupo.config, [campo]: novoValor };
        atualizarDashboard();
        toast('Configuração salva.');
      } catch {
        atualizarVisualToggle(btn, !novoValor);
        toast('Erro ao salvar configuração. Tente novamente.', 'erro');
      } finally {
        btn.disabled = false;
      }
    }

    async function salvarModoInterface(select) {
      const jid = select.dataset.jid;
      const modo = select.value;
      if (!['tradicional', 'interativo'].includes(modo)) return;

      const grupo = gruposCache.find(g => g.idGrupo === jid);
      const modoAnterior = grupo?.config?.modoInterface === 'interativo' ? 'interativo' : 'tradicional';
      select.disabled = true;

      try {
        const res = await fetch(`${API}/admin/grupo/${encodeURIComponent(jid)}/config`, {
          method: 'PATCH',
          headers: adminHeaders(),
          body: JSON.stringify({ modoInterface: modo })
        });
        if (!res.ok) throw new Error();
        if (grupo) grupo.config = { ...grupo.config, modoInterface: modo };
        toast(modo === 'interativo'
          ? `Modo interativo ativado para ${nomeGrupoPorJid(jid)}.`
          : `Modo tradicional ativado para ${nomeGrupoPorJid(jid)}.`);
      } catch {
        select.value = modoAnterior;
        toast('Não foi possível alterar o modo de interface. Tente novamente.', 'erro');
      } finally {
        select.disabled = false;
      }
    }

    $('btn-refresh-grupos').addEventListener('click', carregarGrupos);
    $('btn-retry-grupos').addEventListener('click',   carregarGrupos);
    $('btn-sync-grupos')?.addEventListener('click', async () => {
      toast('Sincronizando e limpando grupos...', 'ok');
      try {
        const res = await fetch(`${API}/admin/grupos/sincronizar`, {
          method: 'POST',
          headers: adminHeaders()
        });
        const data = await res.json();
        if (res.ok) {
          toast(data.mensagem || 'Grupos sincronizados!', 'ok');
          await carregarGrupos();
        } else {
          toast(data.error || 'Erro ao sincronizar grupos.', 'erro');
        }
      } catch (err) {
        toast('Erro ao conectar com o servidor.', 'erro');
      }
    });
    $('grupos-busca').addEventListener('input', atualizarListaGrupos);
    $('grupos-sort').addEventListener('change', () => {
      grupoSortAtual = $('grupos-sort').value;
      atualizarListaGrupos();
    });

    /* ===== AÇÕES EM MASSA ===== */
    document.querySelectorAll('.bulk-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const [campo, valorStr] = btn.dataset.bulk.split(':');
        const valor = valorStr === 'true';
        const label = btn.textContent.trim();
        if (!gruposCache.length) { toast('Nenhum grupo carregado ainda.', 'erro'); return; }
        abrirModal(
          'Ação em massa',
          `"${label}" — isso vai atualizar ${gruposCache.length} grupo(s) de uma vez. Confirmar?`,
          () => executarBulk(campo, valor)
        );
      });
    });

    async function executarBulk(campo, valor) {
      document.querySelectorAll('.bulk-btn').forEach(b => b.disabled = true);
      let ok = 0, falhou = 0;

      await Promise.all(gruposCache.map(async g => {
        try {
          const res = await fetch(`${API}/admin/grupo/${encodeURIComponent(g.idGrupo)}/config`, {
            method: 'PATCH',
            headers: adminHeaders(),
            body: JSON.stringify({ [campo]: valor })
          });
          if (!res.ok) throw new Error();
          g.config = { ...g.config, [campo]: valor };
          ok++;
        } catch { falhou++; }
      }));

      document.querySelectorAll('.bulk-btn').forEach(b => b.disabled = false);
      atualizarListaGrupos();
      atualizarDashboard();

      if      (falhou === 0) toast(`✅ ${ok} grupo(s) atualizado(s) com sucesso.`);
      else if (ok === 0)     toast(`❌ Falha ao atualizar todos os ${falhou} grupo(s).`, 'erro');
      else                   toast(`${ok} atualizado(s), ${falhou} falharam.`, 'erro');
    }

    /* ===== MENSAGENS ===== */
    function popularSelectMensagens(grupos) {
      hide('msgs-loading');
      const sel = $('msgs-select-grupo');
      const valorAnterior = sel.value;

      if (!grupos.length) { hide('msgs-editor'); show('msgs-vazio'); return; }
      hide('msgs-vazio');

      sel.innerHTML = grupos.map(g =>
        `<option value="${escapeHtml(g.idGrupo)}">${escapeHtml(nomeExibicao(g))}</option>`
      ).join('');

      const aindaExiste = grupos.some(g => g.idGrupo === valorAnterior);
      sel.value = aindaExiste ? valorAnterior : grupos[0].idGrupo;

      show('msgs-editor');
      preencherMensagens(sel.value);
    }

    function preencherMensagens(jid) {
      const grupo = gruposCache.find(g => g.idGrupo === jid);
      $('msg-boas-vindas').value = grupo?.mensagens?.boasVindas || '';
      $('msg-regras').value      = grupo?.mensagens?.regras     || '';
      atualizarContadores();
      hide('msgs-preview');
    }

    function atualizarContadores() {
      $('contador-boas-vindas').textContent = `${$('msg-boas-vindas').value.length} / 5000`;
      $('contador-regras').textContent      = `${$('msg-regras').value.length} / 5000`;
    }

    $('msg-boas-vindas').addEventListener('input', atualizarContadores);
    $('msg-regras').addEventListener('input', atualizarContadores);
    $('msgs-select-grupo').addEventListener('change', e => preencherMensagens(e.target.value));

    $('btn-preview-msgs').addEventListener('click', () => {
      const jid       = $('msgs-select-grupo').value;
      const grupo     = gruposCache.find(g => g.idGrupo === jid);
      const nomeGrupo = grupo ? nomeExibicao(grupo) : 'Grupo';

      const boasVindas = $('msg-boas-vindas').value.replace(/\{nome\}/gi, 'João').replace(/\{grupo\}/gi, nomeGrupo);
      const regras     = $('msg-regras').value.replace(/\{nome\}/gi, 'João').replace(/\{grupo\}/gi, nomeGrupo);

      $('preview-boas-vindas').textContent = boasVindas || '(mensagem vazia)';
      $('preview-regras').textContent      = regras     || '(mensagem vazia)';
      show('msgs-preview');
    });

    $('btn-salvar-msgs').addEventListener('click', async () => {
      const jid        = $('msgs-select-grupo').value;
      const boasVindas = $('msg-boas-vindas').value.trim();
      const regras     = $('msg-regras').value.trim();
      const feedback   = $('msgs-feedback');

      $('btn-salvar-msgs').disabled = true;
      hide('msgs-feedback');

      try {
        const res = await fetch(`${API}/admin/grupo/${encodeURIComponent(jid)}/mensagens`, {
          method: 'PUT',
          headers: adminHeaders(),
          body: JSON.stringify({ boasVindas, regras })
        });
        if (!res.ok) throw new Error();
        const grupo = gruposCache.find(g => g.idGrupo === jid);
        if (grupo) grupo.mensagens = { boasVindas, regras };
        feedback.textContent = '✅ Salvo com sucesso!';
        feedback.className   = 'msgs-feedback ok';
        show('msgs-feedback');
        toast('Mensagens salvas com sucesso!');
      } catch {
        feedback.textContent = '❌ Erro ao salvar. Tente novamente.';
        feedback.className   = 'msgs-feedback erro';
        show('msgs-feedback');
        toast('Erro ao salvar mensagens.', 'erro');
      } finally {
        $('btn-salvar-msgs').disabled = false;
        setTimeout(() => hide('msgs-feedback'), 3500);
      }
    });

    /* ===== WARNS / BANS ===== */
    let warnsCache = [];

    async function carregarWarnUsers() {
      hide('warns-tabela-wrap');
      hide('warns-vazio');
      hide('warns-erro');
      show('warns-loading');
      try {
        const res = await fetch(`${API}/admin/usuarios`, { headers: adminHeaders() });
        if (!res.ok) throw new Error();
        const { usuarios } = await res.json();
        warnsCache = usuarios || [];
        renderWarnUsersFiltrado();
        atualizarDashboard();
        $('sidebar-sync').textContent = `Atualizado às ${horaAgora()}`;
      } catch {
        hide('warns-loading');
        show('warns-erro');
      }
    }

    function renderWarnUsersFiltrado() {
      const termo = $('warns-busca').value.trim().toLowerCase();
      if (!termo) { renderWarnUsers(warnsCache); return; }
      const filtrados = warnsCache.filter(u =>
        (u.nome || '').toLowerCase().includes(termo) ||
        (u.telefone || '').toLowerCase().includes(termo) ||
        (u.idWhatsApp || '').toLowerCase().includes(termo)
      );
      renderWarnUsers(filtrados, true);
    }

    function renderWarnUsers(usuarios, comFiltro = false) {
      hide('warns-loading');
      $('warns-contagem').textContent = warnsCache.length ? `(${usuarios.length})` : '';

      if (!usuarios.length) {
        $('warns-vazio').textContent = comFiltro
          ? '🔍 Nenhum usuário encontrado para essa busca.'
          : '✅ Nenhum usuário com warns ou banido no momento.';
        hide('warns-tabela-wrap');
        show('warns-vazio');
        return;
      }
      hide('warns-vazio');

      const tbody = $('warns-tbody');
      tbody.innerHTML = usuarios.map(u => {
        const banido   = u.banido
          ? '<span class="badge-ban">Banido</span>'
          : '<span class="badge-ok">Ativo</span>';
        const warnsRaw = Number(u.warns);
        const maxRaw = Number(u.maxWarns);
        const warns = Number.isFinite(warnsRaw) ? Math.max(0, Math.floor(warnsRaw)) : 0;
        const maxWarns = Number.isFinite(maxRaw) ? Math.min(1000, Math.max(1, Math.floor(maxRaw))) : 3;
        const idEsc    = escapeHtml(u.idWhatsApp);
        const nomeEsc  = escapeHtml(u.nome || u.idWhatsApp || '—');
        const numEsc   = escapeHtml(u.telefone || u.idWhatsApp?.split('@')[0] || '—');
        const grupos   = Object.entries(u.warnsPorGrupo || {}).filter(([, q]) => Number(q) > 0);

        return `
          <tr>
            <td><span class="user-nome">${nomeEsc}</span></td>
            <td><span class="user-num">+${numEsc}</span></td>
            <td><span class="warns-count ${warns >= maxWarns ? 'full' : ''}">${warns}/${maxWarns}</span></td>
            <td>${banido}</td>
            <td class="acoes-cell">
              ${grupos.length > 1
                ? `<button class="btn-acao" data-action="detalhar" data-id="${idEsc}">Detalhar (${grupos.length})</button>`
                : ''}
              <button class="btn-acao" data-action="remover-warn"
                data-id="${idEsc}" data-nome="${nomeEsc}"
                data-grupo="${grupos[0] ? escapeHtml(grupos[0][0]) : ''}">−1 warn</button>
              <button class="btn-acao" data-action="zerar-warns"
                data-id="${idEsc}" data-nome="${nomeEsc}">Zerar tudo</button>
              <button class="btn-acao ${u.banido ? 'btn-acao--unban' : 'btn-acao--ban'}"
                data-action="toggle-ban"
                data-id="${idEsc}" data-nome="${nomeEsc}" data-banido="${!!u.banido}">
                ${u.banido ? 'Desbanir' : 'Banir'}
              </button>
            </td>
          </tr>
          <tr class="warn-detalhe-row hidden" data-detalhe-de="${idEsc}">
            <td colspan="5">
              <div class="warn-grupos-detalhe">
                ${grupos.map(([jid, qtd]) => `
                  <div class="warn-grupo-linha">
                    <span class="wg-nome">${escapeHtml(nomeGrupoPorJid(jid))}</span>
                    <span class="wg-qtd">${formatNum(qtd)}</span>
                    <button class="btn-remover-1" data-action="remover-warn"
                      data-id="${idEsc}" data-nome="${nomeEsc}"
                      data-grupo="${escapeHtml(jid)}">−1</button>
                  </div>`).join('')}
              </div>
            </td>
          </tr>`;
      }).join('');

      show('warns-tabela-wrap');
    }

    $('warns-tbody').addEventListener('click', e => {
      const btn = e.target.closest('button[data-action]');
      if (!btn) return;
      const { action, id, nome, grupo } = btn.dataset;

      if (action === 'detalhar') {
        const row = document.querySelector(`tr.warn-detalhe-row[data-detalhe-de="${CSS.escape(id)}"]`);
        if (row) row.classList.toggle('hidden');

      } else if (action === 'remover-warn') {
        const texto = grupo
          ? `Remover 1 warn de ${nome} em ${escapeHtml(nomeGrupoPorJid(grupo))}?`
          : `Remover 1 warn de ${nome}?`;
        abrirModal('Remover warn', texto, () => removerWarn(id, grupo));

      } else if (action === 'zerar-warns') {
        abrirModal('Zerar warns', `Zerar TODOS os warns de ${nome} em todos os grupos?`, () => zerarWarns(id));

      } else if (action === 'toggle-ban') {
        const banidoAtual = btn.dataset.banido === 'true';
        const titulo = banidoAtual ? 'Desbanir usuário' : 'Banir usuário';
        const texto  = banidoAtual
          ? `Tem certeza que deseja desbanir ${nome}?`
          : `Tem certeza que deseja banir ${nome}?`;
        abrirModal(titulo, texto, () => alternarBan(id, !banidoAtual));
      }
    });

    async function removerWarn(idWhatsApp, grupo) {
      try {
        const qs  = grupo ? `?grupo=${encodeURIComponent(grupo)}` : '';
        const res = await fetch(`${API}/admin/warn/${encodeURIComponent(idWhatsApp)}${qs}`, {
          method: 'DELETE', headers: adminHeaders()
        });
        if (!res.ok) throw new Error();
        toast('Warn removido.');
        carregarWarnUsers();
      } catch {
        toast('Erro ao remover warn.', 'erro');
      }
    }

    async function zerarWarns(idWhatsApp) {
      try {
        const res = await fetch(`${API}/admin/warn/${encodeURIComponent(idWhatsApp)}`, {
          method: 'DELETE', headers: adminHeaders()
        });
        if (!res.ok) throw new Error();
        toast('Todos os warns foram zerados.');
        carregarWarnUsers();
      } catch {
        toast('Erro ao zerar warns.', 'erro');
      }
    }

    async function alternarBan(idWhatsApp, novoBanido) {
      try {
        const res = await fetch(`${API}/admin/usuario/${encodeURIComponent(idWhatsApp)}/ban`, {
          method: 'PATCH',
          headers: adminHeaders(),
          body: JSON.stringify({ banido: novoBanido })
        });
        if (!res.ok) throw new Error();
        toast(novoBanido ? '🔴 Usuário banido.' : '✅ Usuário desbanido.');
        carregarWarnUsers();
      } catch {
        toast('Erro ao alterar ban.', 'erro');
      }
    }

    $('btn-refresh-warns').addEventListener('click', carregarWarnUsers);
    $('btn-retry-warns').addEventListener('click',   carregarWarnUsers);
    $('warns-busca').addEventListener('input', renderWarnUsersFiltrado);

    $('btn-export-csv').addEventListener('click', () => {
      if (!warnsCache.length) { toast('Nada para exportar ainda.', 'erro'); return; }
      const linhas = [['Nome', 'Telefone', 'idWhatsApp', 'Warns', 'Banido']];
      warnsCache.forEach(u => linhas.push([
        u.nome || '', u.telefone || '', u.idWhatsApp || '',
        String(u.warns ?? 0), u.banido ? 'Sim' : 'Não'
      ]));
      const csv  = linhas.map(l => l.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
      const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
      const url  = URL.createObjectURL(blob);
      const a    = document.createElement('a');
      a.href = url;
      a.download = `warns_tico_${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast('CSV exportado.');
    });

    /* ===== DASHBOARD ===== */
    function atualizarDashboard() {
      const totalGrupos    = gruposCache.length;
      const totalMembros   = gruposCache.reduce((s, g) => s + (g.membros  || 0), 0);
      const totalXp        = gruposCache.reduce((s, g) => s + (g.xpTotal  || 0), 0);
      const gruposXpAtivo  = gruposCache.filter(g => g.config?.xpAtivo !== false).length;
      const totalWarnUsers = warnsCache.length;
      const totalBanidos   = warnsCache.filter(u => u.banido).length;

      $('dash-total-grupos').textContent    = totalGrupos;
      $('dash-total-membros').textContent   = formatNum(totalMembros);
      $('dash-total-xp').textContent        = formatNum(totalXp);
      $('dash-total-warns').textContent     = totalWarnUsers;
      $('dash-total-banidos').textContent   = totalBanidos;
      $('dash-grupos-xp-ativo').textContent = `${gruposXpAtivo}/${totalGrupos}`;

      const top5 = ordenarGrupos(gruposCache, 'xp').slice(0, 5);
      $('dash-top-grupos').innerHTML = top5.length
        ? top5.map((g, i) => `
          <div class="dash-top-grupo">
            <span class="dash-top-pos">${i + 1}</span>
            <span class="dash-top-nome">${escapeHtml(nomeExibicao(g))}</span>
            <span class="dash-top-xp">${formatNum(g.xpTotal || 0)} XP</span>
          </div>`).join('')
        : '<p class="dash-vazio">Nenhum grupo encontrado ainda.</p>';

      hide('dash-loading');
      show('dash-conteudo');
    }

    $('btn-refresh-dashboard').addEventListener('click', () => {
      carregarGrupos();
      carregarWarnUsers();
    });

    /* ===== USUÁRIOS ===== */
    let usuarioAtual = null;

    async function buscarUsuario() {
      const termo = $('usuarios-busca-input').value.trim();
      if (!termo) { toast('Digite um número ou JID.', 'erro'); return; }

      hide('usuarios-resultado');
      hide('usuarios-vazio');
      hide('usuarios-erro');
      show('usuarios-loading');

      try {
        const res = await fetch(`${API}/admin/usuario/${encodeURIComponent(termo)}`, {
          headers: adminHeaders()
        });
        if (res.status === 404) {
          hide('usuarios-loading');
          show('usuarios-vazio');
          return;
        }
        if (!res.ok) throw new Error();
        const { usuario } = await res.json();
        usuarioAtual = usuario;
        renderUsuario(usuario);
      } catch {
        hide('usuarios-loading');
        show('usuarios-erro');
      }
    }

    function renderUsuario(u) {
      hide('usuarios-loading');

      $('usr-nome').textContent         = u.nome || '(sem nome)';
      $('usr-jid').textContent          = u.idWhatsApp || '—';
      $('usr-jid-copiar').dataset.jid   = u.idWhatsApp || '';
      $('usr-xp-global').textContent    = formatNum(u.xp    || 0);
      $('usr-level-global').textContent = u.level || 1;
      $('usr-gold-global').textContent  = formatNum(u.gold  || 0);
      $('usr-msgs-global').textContent  = formatNum(u.mensagens || 0);

      const grupos   = u.grupos || [];
      const listaEl  = $('usr-grupos-lista');
      const selectEl = $('usr-acao-grupo');
      const selectOr = $('transfer-grupo-origem');

      if (!grupos.length) {
        listaEl.innerHTML = '<p class="dash-vazio">Nenhum grupo ativo encontrado.</p>';
        selectEl.innerHTML  = '<option value="">Nenhum grupo</option>';
        selectOr.innerHTML  = '<option value="">Nenhum grupo</option>';
      } else {
        listaEl.innerHTML = grupos.map(g => {
          const levelRaw = Number(g.level);
          const level = Number.isFinite(levelRaw) ? Math.max(1, Math.floor(levelRaw)) : 1;
          return `
          <div class="usr-grupo-item">
            <span class="usr-grupo-nome">${escapeHtml(g.nomeGrupo || g.idGrupo)}</span>
            <div class="usr-grupo-tags">
              <span class="usr-tag gold">🪙 ${formatNum(g.gold || 0)}</span>
              <span class="usr-tag xp">⚡ ${formatNum(g.xp || 0)} XP</span>
              <span class="usr-tag lv">Lv ${level}</span>
              ${g.empregoAtual ? `<span class="usr-tag">${escapeHtml(g.empregoAtual)}</span>` : ''}
            </div>
          </div>`;
        }).join('');

        const optGrupos = grupos.map(g =>
          `<option value="${escapeHtml(g.idGrupo)}">${escapeHtml(g.nomeGrupo || g.idGrupo)}</option>`
        ).join('');
        selectEl.innerHTML = optGrupos;
        selectOr.innerHTML = optGrupos;
      }

      // Popula selects de level e inventário
      const selectLevel = $('usr-level-grupo');
      const selectInv   = $('usr-inv-grupo');
      const optGruposStr = grupos.length
        ? grupos.map(g =>
            `<option value="${escapeHtml(g.idGrupo)}">${escapeHtml(g.nomeGrupo || g.idGrupo)}</option>`
          ).join('')
        : '<option value="">Nenhum grupo</option>';
      selectLevel.innerHTML = optGruposStr;
      selectInv.innerHTML   = optGruposStr;
      selectInv.add(new Option('🌐 Inventário global (todos os grupos)', 'global'));

      // Limpa estado anterior
      $('usr-level-novo').value    = '';
      $('usr-xp-novo').value       = '';
      $('usr-inv-lista').innerHTML = '';
      $('usr-inv-lista').classList.add('hidden');
      $('usr-inv-item-nome').value = '';
      $('usr-inv-item-qtd').value  = '1';
      invAtual = [];

      show('usuarios-resultado');
    }

    $('usr-jid-copiar').addEventListener('click', async () => {
      const jid = $('usr-jid-copiar').dataset.jid;
      if (!jid) return;
      try {
        await navigator.clipboard.writeText(jid);
        toast('JID copiado.');
      } catch {
        toast('Não foi possível copiar.', 'erro');
      }
    });

    $('btn-buscar-usuario').addEventListener('click', buscarUsuario);
    $('usuarios-busca-input').addEventListener('keydown', e => {
      if (e.key === 'Enter') buscarUsuario();
    });

    $('btn-refresh-usuarios').addEventListener('click', () => {
      $('usuarios-busca-input').value = '';
      usuarioAtual = null;
      hide('usuarios-resultado');
      hide('usuarios-vazio');
      hide('usuarios-erro');
    });

    async function ajustarGold(operacao) {
      if (!usuarioAtual) return;
      const jid   = $('usr-acao-grupo').value;
      const valor = parseInt($('usr-gold-valor').value, 10);

      if (!jid)             { toast('Selecione um grupo.', 'erro'); return; }
      if (!valor || valor <= 0) { toast('Digite uma quantidade válida.', 'erro'); return; }

      const nomeU = usuarioAtual.nome || usuarioAtual.idWhatsApp;
      const nomeG = $('usr-acao-grupo').selectedOptions[0]?.text || jid;

      abrirModal(
        operacao === 'dar' ? 'Dar Prata' : 'Remover Prata',
        operacao === 'dar'
          ? `Dar ${formatNum(valor)} de Prata para ${nomeU} em "${nomeG}"?`
          : `Remover ${formatNum(valor)} de Prata de ${nomeU} em "${nomeG}"?`,
        async () => {
          try {
            const res = await fetch(`${API}/admin/usuario/${encodeURIComponent(usuarioAtual.idWhatsApp)}/gold`, {
              method: 'PATCH',
              headers: adminHeaders(),
              body: JSON.stringify({ idGrupo: jid, valor, operacao })
            });
            if (!res.ok) throw new Error();
            toast(`✅ Saldo em Prata ${operacao === 'dar' ? 'adicionado' : 'removido'} com sucesso.`);
            buscarUsuario();
          } catch {
            toast('Erro ao ajustar saldo em Prata.', 'erro');
          }
        }
      );
    }

    $('btn-dar-gold').addEventListener('click',     () => ajustarGold('dar'));
    $('btn-remover-gold').addEventListener('click', () => ajustarGold('remover'));

    $('btn-resetar-gold-usuario').addEventListener('click', () => {
      if (!usuarioAtual) return;
      const nomeU = usuarioAtual.nome || usuarioAtual.idWhatsApp;
      abrirModal(
        'Zerar Prata',
        `Zerar TODO o saldo em Prata de ${nomeU} em todos os grupos?`,
        async () => {
          try {
            const res = await fetch(`${API}/admin/usuario/${encodeURIComponent(usuarioAtual.idWhatsApp)}/gold/reset`, {
              method: 'DELETE', headers: adminHeaders()
            });
            if (!res.ok) throw new Error();
            toast('✅ Saldo em Prata zerado em todos os grupos.');
            buscarUsuario();
          } catch {
            toast('Erro ao zerar saldo em Prata.', 'erro');
          }
        }
      );
    });

    $('btn-transferir-gold').addEventListener('click', async () => {
      if (!usuarioAtual) return;
      const idGrupoOrigem = $('transfer-grupo-origem').value;
      const destino       = $('transfer-destino').value.trim();
      const valor         = parseInt($('transfer-valor').value, 10);

      if (!idGrupoOrigem)       { toast('Selecione o grupo de origem.', 'erro'); return; }
      if (!destino)             { toast('Digite o número/JID de destino.', 'erro'); return; }
      if (!valor || valor <= 0) { toast('Digite uma quantidade válida.', 'erro'); return; }

      const jidDestino = destino.includes('@') ? destino : `${destino}@s.whatsapp.net`;
      const nomeOrigem = usuarioAtual.nome || usuarioAtual.idWhatsApp;
      const nomeGrupo  = $('transfer-grupo-origem').selectedOptions[0]?.text || idGrupoOrigem;

      abrirModal(
        'Transferir Prata',
        `Transferir ${formatNum(valor)} de Prata de ${nomeOrigem} para ${destino} no grupo "${nomeGrupo}"?`,
        async () => {
          try {
            const res = await fetch(`${API}/admin/gold/transferir`, {
              method: 'POST',
              headers: adminHeaders(),
              body: JSON.stringify({
                idGrupo: idGrupoOrigem,
                idOrigem: usuarioAtual.idWhatsApp,
                idDestino: jidDestino,
                valor
              })
            });
            if (!res.ok) throw new Error();
            toast(`✅ Transferência de ${formatNum(valor)} Prata concluída com sucesso.`);
            $('transfer-destino').value = '';
            $('transfer-valor').value   = '';
            buscarUsuario();
          } catch {
            toast('Erro ao transferir saldo em Prata.', 'erro');
          }
        }
      );
    });

    /* ===== LEVEL / XP ===== */

// Mesma fórmula do backend: level = floor((xp/100)^(1/1.5)) + 1
// Garante inteiro positivo mesmo com entrada inválida
function calcularLevelFrontend(xp) {
  const xpSanitizado = Math.max(0, Math.floor(Number(xp) || 0));
  return Math.max(1, Math.floor(Math.pow(xpSanitizado / 100, 1 / 1.5)) + 1);
}

// XP mínimo para entrar em determinado level
// Garante inteiro positivo mesmo com entrada inválida
function xpMinimoParaLevel(level) {
  const lvl = Math.max(1, Math.floor(Number(level) || 1));
  if (lvl <= 1) return 0;
  return Math.ceil(100 * Math.pow(lvl - 1, 1.5));
}

// XP necessário para sair do level atual e entrar no próximo
// Útil para exibir progresso: "faltam X XP para o próximo level"
function xpParaProximoLevel(xpAtual) {
  const levelAtual  = calcularLevelFrontend(xpAtual);
  const xpProximo   = xpMinimoParaLevel(levelAtual + 1);
  const xpAtualMin  = xpMinimoParaLevel(levelAtual);
  const falta       = Math.max(0, xpProximo - Math.max(0, Math.floor(Number(xpAtual) || 0)));
  const progresso   = xpProximo > xpAtualMin
    ? Math.min(100, Math.round(((Math.max(0, Math.floor(Number(xpAtual) || 0)) - xpAtualMin) / (xpProximo - xpAtualMin)) * 100))
    : 100;
  return { levelAtual, proximoLevel: levelAtual + 1, xpProximo, falta, progresso };
}

    // Botão "Ver atual" — busca os dados do grupo selecionado no usuarioAtual
$('btn-ver-level-atual').addEventListener('click', () => {
  if (!usuarioAtual) { toast('Nenhum usuário selecionado.', 'erro'); return; }

  const jid = $('usr-level-grupo').value;
  if (!jid) { toast('Selecione um grupo.', 'erro'); return; }

  const grupo      = (usuarioAtual.grupos || []).find(g => g.idGrupo === jid);
  const levelAtual = grupo?.level ?? 1;
  const xpAtual    = grupo?.xp    ?? 0;

  $('usr-level-atual-val').textContent = levelAtual;
  $('usr-xp-atual-val').textContent    = formatNum(xpAtual);

  // Pré-preenche os campos para o admin só ajustar o que precisar
  $('usr-level-novo').value = levelAtual;
  $('usr-xp-novo').value    = xpAtual;

  $('usr-level-atual-info').classList.remove('hidden');
  $('usr-level-atual-info').style.display = 'flex';
});

// Quando troca o grupo: esconde info, limpa campos e limpa XP calculado
$('usr-level-grupo').addEventListener('change', () => {
  $('usr-level-atual-info').classList.add('hidden');
  $('usr-level-novo').value = '';
  $('usr-xp-novo').value    = '';
});

// Digitar level → preenche XP mínimo correspondente automaticamente
let _syncandoLevelXp = false;

$('usr-level-novo').addEventListener('input', () => {
  if (_syncandoLevelXp) return;
  _syncandoLevelXp = true;
  const level = parseInt($('usr-level-novo').value, 10);
  $('usr-xp-novo').value = level >= 1 ? xpMinimoParaLevel(level) : '';
  _syncandoLevelXp = false;
});

$('usr-xp-novo').addEventListener('input', () => {
  if (_syncandoLevelXp) return;
  _syncandoLevelXp = true;
  const xp = parseInt($('usr-xp-novo').value, 10);
  $('usr-level-novo').value = (!isNaN(xp) && xp >= 0) ? calcularLevelFrontend(xp) : '';
  _syncandoLevelXp = false;
});


// Botão "⚡ Calc XP" — força o XP mínimo para o level digitado (útil após edição manual)
$('btn-calc-xp-level').addEventListener('click', () => {
  const level = parseInt($('usr-level-novo').value, 10);
  if (!level || level < 1) { toast('Digite um level antes de calcular o XP.', 'erro'); return; }
  const xpMin = xpMinimoParaLevel(level);
  $('usr-xp-novo').value = xpMin;
  toast(`⚡ XP mínimo para Level ${level}: ${formatNum(xpMin)}`);
});

    async function setLevelXp() {
  if (!usuarioAtual) { toast('Nenhum usuário selecionado.', 'erro'); return; }

  const jid   = $('usr-level-grupo').value;
  const level = parseInt($('usr-level-novo').value, 10);
  const xp    = parseInt($('usr-xp-novo').value,    10);

  if (!jid)                 { toast('Selecione um grupo.', 'erro'); return; }
  if (!level || level < 1)  { toast('Digite um level válido (mín. 1).', 'erro'); return; }
  if (isNaN(xp) || xp < 0) { toast('Digite um XP válido (mín. 0).', 'erro'); return; }

  const nomeU          = usuarioAtual.nome || usuarioAtual.idWhatsApp;
  const nomeG          = $('usr-level-grupo').selectedOptions[0]?.text || jid;
  const xpMinDoLevel   = xpMinimoParaLevel(level);
  const levelDoXp      = calcularLevelFrontend(xp);

  // Caso 1 — XP abaixo do mínimo para o level digitado:
  // corrige silenciosamente para o mínimo e aplica direto com aviso no modal.
  if (xp < xpMinDoLevel) {
    abrirModal(
      'Alterar Level / XP',
      `O XP digitado (${formatNum(xp)}) é menor que o mínimo para Level ${level} ` +
      `(${formatNum(xpMinDoLevel)}). O XP será corrigido automaticamente para ${formatNum(xpMinDoLevel)}.\n\n` +
      `Aplicar Level ${level} + ${formatNum(xpMinDoLevel)} XP para ${nomeU} em "${nomeG}"?`,
      () => _aplicarLevelXp(jid, level, xpMinDoLevel)
    );
    return;
  }

  // Caso 2 — XP acima do mínimo mas gera um level diferente do digitado:
  // oferece duas opções via modal descritivo.
  if (levelDoXp !== level) {
    abrirModal(
      '⚠️ Level e XP inconsistentes',
      `O XP ${formatNum(xp)} corresponde ao Level ${levelDoXp}, não ao Level ${level}.\n\n` +
      `• Clique em Confirmar para usar Level ${level} com XP corrigido para ${formatNum(xpMinDoLevel)} (mínimo do level).\n` +
      `• Clique em Cancelar e ajuste os valores manualmente.`,
      () => _aplicarLevelXp(jid, level, xpMinDoLevel)
    );
    return;
  }

  // Caso 3 — tudo consistente, aplica normalmente.
  abrirModal(
    'Alterar Level / XP',
    `Definir Level ${level} e ${formatNum(xp)} XP para ${nomeU} em "${nomeG}"?`,
    () => _aplicarLevelXp(jid, level, xp)
  );
}

    async function _aplicarLevelXp(jid, level, xp) {
  const btnAplicar = $('btn-set-level');
  btnAplicar.disabled = true;
  try {
    const res = await fetch(
      `${API}/admin/usuario/${encodeURIComponent(usuarioAtual.idWhatsApp)}/level`,
      {
        method: 'PATCH',
        headers: adminHeaders(),
        body: JSON.stringify({ idGrupo: jid, level, xp })
      }
    );
    if (!res.ok) throw new Error();
    toast(`✅ Level ${level} e ${formatNum(xp)} XP aplicados com sucesso.`);
    $('usr-level-novo').value = '';
    $('usr-xp-novo').value    = '';
    $('usr-level-atual-info').classList.add('hidden');
    buscarUsuario();
  } catch {
    toast(`Erro ao aplicar Level ${level}. Verifique o backend.`, 'erro');
  } finally {
    btnAplicar.disabled = false;
  }
}


    $('btn-set-level').addEventListener('click', setLevelXp);

    /* ===== INVENTÁRIO ===== */
    let invAtual = [];

    async function carregarInventario() {
      if (!usuarioAtual) { toast('Nenhum usuário selecionado.', 'erro'); return; }
      const jid = $('usr-inv-grupo').value;
      if (!jid) { toast('Selecione um grupo ou o inventário global.', 'erro'); return; }

      const listaEl = $('usr-inv-lista');
      listaEl.innerHTML = '<div class="inv-vazio"><div class="spinner" style="width:16px;height:16px;display:inline-block;vertical-align:middle;margin-right:.4rem;border-width:2px;"></div> Carregando...</div>';
      listaEl.classList.remove('hidden');

      try {
        const res = await fetch(
          `${API}/admin/usuario/${encodeURIComponent(usuarioAtual.idWhatsApp)}/inventario?idGrupo=${encodeURIComponent(jid)}`,
          { headers: adminHeaders() }
        );
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || `Falha HTTP ${res.status}.`);
        invAtual = Array.isArray(data.inventario) ? data.inventario : [];
        renderInventario(invAtual, jid);
      } catch (error) {
        invAtual = [];
        listaEl.innerHTML = `<div class="estado-erro" style="font-size:.8rem;padding:.5rem .75rem;">${escapeHtml(error.message || 'Erro ao carregar inventário.')}</div>`;
      }
    }

    function renderInventario(inv, jid) {
      const listaEl = $('usr-inv-lista');
      if (!inv.length) {
        listaEl.innerHTML = '<div class="inv-vazio">Inventário vazio.</div>';
        return;
      }
      listaEl.innerHTML = inv.map(item => {
        const nomeItem = item.nome || item.item || item.key || '?';
        const chave = item.key || item.item || item.nome || '';
        const area = item.area || '__legado__';
        const escopo = item.escopo === 'global' ? 'global' : 'grupo';
        const qtdRaw = Number(item.quantidade ?? item.qty ?? 1);
        const qtd = Number.isFinite(qtdRaw) ? Math.max(0, Math.floor(qtdRaw)) : 1;
        const etiqueta = escopo === 'global' ? '🌐 Global' : '👥 Grupo';
        return `
        <div class="inv-item">
          <span class="inv-item-nome">${escapeHtml(nomeItem)}</span>
          <span class="inv-item-qtd">x${formatNum(qtd)}</span>
          <span class="inv-item-qtd" title="${etiqueta}">${etiqueta}</span>
          <button class="btn-inv-rem" data-action="inv-remover"
            data-item="${escapeHtml(chave)}"
            data-area="${escapeHtml(area)}"
            data-scope="${escopo}"
            data-jid="${escapeHtml(jid)}">✕ Remover</button>
        </div>`;
      }).join('');

      listaEl.querySelectorAll('button[data-action="inv-remover"]').forEach(btn => {
        btn.addEventListener('click', () => {
          const nomeItem = btn.parentElement.querySelector('.inv-item-nome')?.textContent || btn.dataset.item;
          const jidGrupo = btn.dataset.jid;
          const escopo = btn.dataset.scope;
          const nomeDestino = escopo === 'global' ? 'inventário global' : nomeGrupoPorJid(jidGrupo);
          abrirModal(
            'Remover item',
            `Remover "${nomeItem}" do ${nomeDestino}?`,
            () => removerItemInventario(jidGrupo, btn.dataset.item, btn.dataset.area, escopo)
          );
        });
      });
    }

    async function removerItemInventario(jid, itemKey, area, escopo) {
      try {
        const res = await fetch(
          `${API}/admin/usuario/${encodeURIComponent(usuarioAtual.idWhatsApp)}/inventario`,
          {
            method: 'DELETE',
            headers: adminHeaders(),
            body: JSON.stringify({
              idGrupo: escopo === 'global' ? 'global' : jid,
              item: itemKey,
              area,
            })
          }
        );
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || `Falha HTTP ${res.status}.`);
        toast('✅ Item removido do inventário.');
        await carregarInventario();
      } catch (error) {
        toast(error.message || 'Erro ao remover item.', 'erro');
      }
    }

    function inicializarCatalogoInventario() {
      const areaEl = $('usr-inv-item-area');
      const itemEl = $('usr-inv-item-nome');
      if (!areaEl || !itemEl) return;

      const areas = Array.isArray(window.TICO_ADMIN_ITEM_CATALOG)
        ? window.TICO_ADMIN_ITEM_CATALOG
        : [];
      areaEl.replaceChildren(new Option('Selecione uma área...', ''));
      for (const area of areas) {
        areaEl.add(new Option(area.label, area.id));
      }
      areaEl.add(new Option('✍️ Item personalizado', '__personalizado__'));
      areaEl.addEventListener('change', atualizarCatalogoInventario);
      atualizarCatalogoInventario();
    }

    function atualizarCatalogoInventario() {
      const areaId = $('usr-inv-item-area')?.value;
      const itemWrap = $('usr-inv-item-catalogo-wrap');
      const itemEl = $('usr-inv-item-nome');
      const customWrap = $('usr-inv-item-personalizado-wrap');
      const customEl = $('usr-inv-item-personalizado');
      const hint = $('usr-inv-catalogo-hint');
      const areas = Array.isArray(window.TICO_ADMIN_ITEM_CATALOG)
        ? window.TICO_ADMIN_ITEM_CATALOG
        : [];

      const personalizado = areaId === '__personalizado__';
      itemWrap?.classList.toggle('hidden', personalizado);
      customWrap?.classList.toggle('hidden', !personalizado);
      if (customEl) customEl.value = '';

      if (personalizado) {
        if (itemEl) {
          itemEl.replaceChildren(new Option('Item personalizado', ''));
          itemEl.disabled = true;
        }
        if (hint) hint.textContent = 'Item personalizado será guardado no inventário global do usuário. Use esta opção apenas se ele não existir nos catálogos do Tico.';
        return;
      }

      const area = areas.find(item => item.id === areaId);
      if (itemEl) {
        itemEl.replaceChildren(new Option(area ? 'Selecione um item...' : 'Escolha uma área primeiro...', ''));
        for (const item of (area?.itens || [])) {
          itemEl.add(new Option(item.nome, item.key));
        }
        itemEl.disabled = !area || !area.itens?.length;
      }
      if (hint) {
        hint.textContent = area
          ? `${area.itens.length} item(ns) disponíveis nesta área. Os nomes são carregados do catálogo do jogo.`
          : 'O catálogo reúne os itens do Tico, separados por área. Também é possível adicionar um item personalizado.';
      }
    }

    async function adicionarItemInventario() {
      if (!usuarioAtual) { toast('Nenhum usuário selecionado.', 'erro'); return; }
      const jidSelecionado = $('usr-inv-grupo').value;
      const areaId = $('usr-inv-item-area')?.value;
      const itemKeySelecionado = areaId === '__personalizado__'
        ? $('usr-inv-item-personalizado')?.value.trim()
        : $('usr-inv-item-nome')?.value.trim();
      const qtd = Number($('usr-inv-item-qtd').value);

      if (!jidSelecionado) { toast('Selecione um grupo ou o inventário global.', 'erro'); return; }
      if (!areaId) { toast('Selecione a área do item.', 'erro'); return; }
      if (!itemKeySelecionado) {
        toast(areaId === '__personalizado__' ? 'Digite o nome do item.' : 'Selecione um item do catálogo.', 'erro');
        return;
      }
      if (!Number.isSafeInteger(qtd) || qtd < 1 || qtd > 1000000) {
        toast('Digite uma quantidade inteira entre 1 e 1000000.', 'erro');
        return;
      }

      const area = (window.TICO_ADMIN_ITEM_CATALOG || []).find(item => item.id === areaId);
      const itemCatalogo = area?.itens?.find(item => item.key === itemKeySelecionado);
      const nomeItem = areaId === '__personalizado__'
        ? itemKeySelecionado
        : (itemCatalogo?.nome || itemKeySelecionado);
      if (areaId !== '__personalizado__' && !itemCatalogo) {
        toast('O item selecionado não pertence a esta área. Escolha-o novamente.', 'erro');
        return;
      }

      const areasGlobais = new Set([
        'loja-comida', 'loja-especial', 'loja-casal', 'loja-estilo', 'loja-tec',
        'casal-equipaveis', '__personalizado__',
      ]);
      const eGlobal = areasGlobais.has(areaId);
      if (!eGlobal && jidSelecionado === 'global') {
        toast('Este item pertence ao inventário de um grupo. Selecione o grupo antes de adicionar.', 'erro');
        return;
      }
      const idGrupo = eGlobal ? 'global' : jidSelecionado;
      const nomeU = usuarioAtual.nome || usuarioAtual.idWhatsApp;
      const nomeG = eGlobal ? 'Inventário global' : ($('usr-inv-grupo').selectedOptions[0]?.text || jidSelecionado);
      const botao = $('btn-inv-adicionar');

      abrirModal(
        'Adicionar item',
        `Adicionar ${qtd}x "${nomeItem}" ao inventário de ${nomeU} em "${nomeG}"?`,
        async () => {
          if (botao.disabled) return;
          botao.disabled = true;
          try {
            const res = await fetch(
              `${API}/admin/usuario/${encodeURIComponent(usuarioAtual.idWhatsApp)}/inventario`,
              {
                method: 'POST',
                headers: adminHeaders(),
                body: JSON.stringify({
                  idGrupo,
                  area: areaId,
                  item: itemKeySelecionado,
                  nome: nomeItem,
                  quantidade: qtd,
                })
              }
            );
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.error || `Falha HTTP ${res.status}.`);
            toast(`✅ ${qtd}x ${nomeItem} adicionado ao ${eGlobal ? 'inventário global' : 'inventário do grupo'}.`);
            if (areaId === '__personalizado__') {
              $('usr-inv-item-personalizado').value = '';
            } else {
              $('usr-inv-item-nome').value = '';
            }
            $('usr-inv-item-qtd').value = '1';
            await carregarInventario();
          } catch (error) {
            toast(error.message || 'Erro ao adicionar item.', 'erro');
          } finally {
            botao.disabled = false;
          }
        }
      );
    }

    inicializarCatalogoInventario();
    $('btn-carregar-inv').addEventListener('click',  carregarInventario);
    $('btn-inv-adicionar').addEventListener('click', adicionarItemInventario);

    /* ===== ECONOMIA ===== */
    let economiaCarregada = false;

    async function carregarEconomia() {
      if (economiaCarregada) return;
      hide('economia-conteudo');
      show('economia-loading');

      try {
        const res = await fetch(`${API}/admin/economia`, { headers: adminHeaders() });
        if (!res.ok) throw new Error();
        const data = await res.json();

        $('eco-total-gold').textContent     = formatNum(data.totalGold);
        $('eco-total-xp').textContent       = formatNum(data.totalXp);
        $('eco-media-gold').textContent     = formatNum(data.mediaGold);
        $('eco-total-usuarios').textContent = formatNum(data.totalUsuariosComGold);

        renderEcoRank($('eco-rank-gold'), data.topGold,  'gold', m => `🪙 ${formatNum(m.gold)}`);
        renderEcoRank($('eco-rank-xp'),  data.topXp,    'xp',   m => `⚡ ${formatNum(m.xp)} XP`);
        renderEcoRank($('eco-rank-msgs'), data.topMsgs, 'msg',  m => `💬 ${formatNum(m.mensagens)}`);

        hide('economia-loading');
        show('economia-conteudo');
        economiaCarregada = true;
      } catch {
        hide('economia-loading');
        $('economia-loading').innerHTML = '<div class="estado-erro">Erro ao carregar economia. <button type="button" class="link-btn" data-action="retry-economy">Tentar novamente</button></div>';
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
        return `
        <div class="eco-rank-item">
          <span class="eco-rank-pos ${posClass}">${i+1}</span>
          <div style="flex:1;overflow:hidden;">
            <div class="eco-rank-nome">${escapeHtml(m.nome || m.idWhatsApp?.split('@')[0] || '—')}</div>
            ${m.nomeGrupo ? `<div class="eco-rank-grupo">${escapeHtml(m.nomeGrupo)}</div>` : ''}
          </div>
          <span class="eco-rank-val ${tipo}">${valorFn(m)}</span>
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
    $('logs-busca').addEventListener('input',        () => { clearTimeout(logsLiveTimer); setTimeout(() => carregarLogs(1), 400); });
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
      if (painel) painel.classList.add('hidden');
      if (lock) lock.style.display = '';
      const tbody = document.getElementById('contas-tbody');
      if (tbody) tbody.textContent = '';
      const busca = document.getElementById('contas-busca');
      if (busca) busca.value = '';
      const erro = document.getElementById('contas-lock-erro');
      if (erro) { erro.textContent = 'Chave inválida ou sessão expirada.'; erro.classList.add('hidden'); }
    }

    document.getElementById('btn-contas-eye')?.addEventListener('click', () => {
      const inp = document.getElementById('contas-senha-input');
      inp.type = inp.type === 'password' ? 'text' : 'password';
    });

    document.getElementById('btn-contas-unlock')?.addEventListener('click', async () => {
      const senha  = document.getElementById('contas-senha-input').value;
      const erroEl = document.getElementById('contas-lock-erro');
      if (!senha || senha.length > 512) return;
      const botao = document.getElementById('btn-contas-unlock');
      botao.disabled = true;
      try {
        const res = await fetch(`${API}/admin/verify-contas`, {
          headers: { ...adminHeaders(), 'x-contas-key': senha },
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || typeof data.token !== 'string' || !data.token) {
          erroEl.textContent = data.error || 'Chave inválida ou autorização indisponível.';
          erroEl.classList.remove('hidden');
          return;
        }
        bloquearContas();
        sessionStorage.setItem('piro_contas_token', data.token);
        contasDesbloqueadas = true;
        contasExpiryTimer = setTimeout(bloquearContas, Math.max(1, Number(data.expiresIn) || 900) * 1000);
        erroEl.classList.add('hidden');
        document.getElementById('contas-senha-input').value = '';
        document.getElementById('contas-lock').style.display = 'none';
        document.getElementById('contas-painel').classList.remove('hidden');
        carregarContas();
      } catch {
        erroEl.textContent = 'Não foi possível conectar ao servidor.';
        erroEl.classList.remove('hidden');
      } finally {
        botao.disabled = false;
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

    /* ===== MODAL RENOMEAR GRUPO ===== */
    let renomearJidAtual = null;

    function abrirModalRenomear(jid, nomeAtual) {
      renomearJidAtual = jid;
      $('renomear-jid-ref').textContent = jid;
      $('renomear-input').value = (nomeAtual === jid || nomeAtual === 'Grupo sem nome') ? '' : nomeAtual;
      show('modal-renomear-overlay');
      $('painel').inert=true;
      setTimeout(() => $('renomear-input').focus(), 50);
    }

    function fecharModalRenomear() {
      hide('modal-renomear-overlay');
      $('painel').inert=false;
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
      const request=iniciarConsultaAdmin('grupos');
      if(!request) return;
      hide('grupos-erro');
      hide('grupos-lista');
      hide('grupos-vazio');
      show('grupos-loading');
      try {
        const res = await fetch(`${API}/grupos`, { headers: adminHeaders() });
        if (!res.ok) throw new Error();
        const { grupos } = await res.json();
        if(!consultaAdminAtual('grupos',request)) return;
        if(!Array.isArray(grupos)) throw new Error('Resposta inválida de grupos.');
        gruposCache = grupos;
        document.dispatchEvent(new Event('tico-admin-groups-loaded'));
        atualizarListaGrupos();
        popularSelectMensagens(gruposCache);
        concluirConsultaAdmin('grupos',request,true);
      } catch {
        if(!consultaAdminAtual('grupos',request)) return;
        hide('grupos-loading');
        show('grupos-erro');
        concluirConsultaAdmin('grupos',request,false);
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
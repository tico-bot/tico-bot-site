    /* ===== DIRETÓRIO ADMINISTRATIVO DE USUÁRIOS ===== */
    let usuarioAtual = null;
    let buscaUsuariosTimer;
    let buscaUsuariosAbort;
    let detalheUsuarioAbort;
    let buscaUsuariosVersao = 0;
    let detalheUsuarioVersao = 0;
    let usuariosPagina = 1;
    let usuariosResultados = [];

    function cancelarDetalheUsuario() {
      detalheUsuarioVersao++;
      detalheUsuarioAbort?.abort();
      usuarioAtual = null;
      hide('usuarios-resultado');
      hide('usuarios-detalhe-estado');
      $('usr-inv-lista').replaceChildren();
      $('usr-jid-copiar').dataset.jid = '';
      ['usr-nome','usr-jid','usr-identidade','usr-aliases','usr-status','usr-xp-global','usr-level-global','usr-gold-global','usr-msgs-global','usr-banco-global','usr-grupos-contagem','usr-warns'].forEach(id => { $(id).textContent = ''; });
      ['usr-grupos-lista','usr-warns-grupos','usr-acao-grupo','transfer-grupo-origem','usr-level-grupo','usr-inv-grupo'].forEach(id => $(id).replaceChildren());
      ['usr-gold-valor','transfer-destino','transfer-valor','usr-level-novo','usr-xp-novo','usr-inv-item-personalizado'].forEach(id => { $(id).value = ''; });
      invAtual = [];
    }

    function estadoBuscaUsuario(msg) {
      $('usuarios-busca-status').textContent = msg;
    }

    function cancelarBuscaUsuarios() {
      clearTimeout(buscaUsuariosTimer);
      buscaUsuariosAbort?.abort();
      buscaUsuariosVersao++;
      cancelarDetalheUsuario();
      usuariosResultados = [];
      $('usuarios-lista').replaceChildren();
      hide('usuarios-lista-wrap');
      hide('usuarios-loading');
      hide('usuarios-vazio');
      hide('usuarios-erro');
    }

    function agendarBuscaUsuario() {
      cancelarBuscaUsuarios();
      usuariosPagina = 1;
      const termo = $('usuarios-busca-input').value.trim();
      if (termo.length < 2) {
        estadoBuscaUsuario('Digite pelo menos 2 caracteres para encontrar usuários.');
        return;
      }
      estadoBuscaUsuario('Buscando usuários…');
      show('usuarios-loading');
      buscaUsuariosTimer = setTimeout(() => buscarUsuario(), 300);
    }

    async function buscarUsuario(pagina = 1) {
      if (!Number.isSafeInteger(pagina) || pagina < 1) pagina = 1;
      cancelarBuscaUsuarios();
      const termo = $('usuarios-busca-input').value.trim();
      if (termo.length < 2) {
        estadoBuscaUsuario('Digite pelo menos 2 caracteres para encontrar usuários.');
        return;
      }
      usuariosPagina = pagina;
      const versao = buscaUsuariosVersao;
      const controller = new AbortController();
      buscaUsuariosAbort = controller;
      show('usuarios-loading');
      estadoBuscaUsuario('Buscando usuários…');
      try {
        const params = new URLSearchParams({ q: termo, page: String(pagina), limit: '20' });
        const res = await fetch(`${API}/admin/usuarios/busca?${params}`, {
          headers: adminHeaders(), signal: controller.signal, cache: 'no-store'
        });
        if (!res.ok) throw new Error(res.status === 422 ? 'Busca muito ampla. Refine a consulta com mais caracteres.' : 'Não foi possível concluir a busca.');
        const data = await res.json();
        if (versao !== buscaUsuariosVersao) return;
        usuariosResultados = Array.isArray(data.usuarios)
          ? data.usuarios.filter(u => typeof u?.idWhatsApp === 'string' && u.idWhatsApp) : [];
        hide('usuarios-loading');
        if (!usuariosResultados.length) {
          show('usuarios-vazio');
          estadoBuscaUsuario('Nenhum usuário encontrado.');
          return;
        }
        renderResultadosUsuarios(data);
      } catch (error) {
        if (versao !== buscaUsuariosVersao || error.name === 'AbortError') return;
        hide('usuarios-loading');
        show('usuarios-erro');
        estadoBuscaUsuario(error.message || 'Não foi possível concluir a busca.');
      }
    }

    function renderResultadosUsuarios(data) {
      const total = Number(data.total);
      const totalLabel = Number.isSafeInteger(total) && total >= 0 ? formatNum(total) : '—';
      $('usuarios-lista').innerHTML = usuariosResultados.map((u, i) => {
        const nome = escapeHtml(u.nome || u.username || '(sem nome)');
        const identidade = [window.TicoPhoneDisplay.format(u.telefone), u.username ? '@' + u.username : '', u.uid ? 'UID ' + u.uid : '', u.idWhatsApp]
          .filter(Boolean).map(escapeHtml).join(' · ');
        return `<li><button type="button" class="usr-search-result" data-user-index="${i}" aria-pressed="false">
          <span class="usr-search-result-info"><strong>${nome}</strong><small>${identidade}</small></span>
          <span class="usr-search-result-status"><span class="${u.banido ? 'badge-ban' : 'badge-ok'}">${u.banido ? 'Banido' : 'Ativo'}</span>
          <small>${formatNum(u.warns || 0)} advertência(s)</small></span>
        </button></li>`;
      }).join('');
      $('usuarios-pagina').textContent = `Página ${usuariosPagina}`;
      $('usuarios-anterior').disabled = usuariosPagina <= 1;
      $('usuarios-proxima').disabled = !data.hasMore;
      estadoBuscaUsuario(`${totalLabel} resultado(s) • página ${usuariosPagina}`);
      show('usuarios-lista-wrap');
    }

    function marcarResultadoSelecionado(id) {
      $('usuarios-lista').querySelectorAll('[data-user-index]').forEach(btn => {
        btn.setAttribute('aria-pressed', String(usuariosResultados[Number(btn.dataset.userIndex)]?.idWhatsApp === id));
      });
    }

    async function abrirDetalheUsuario(id, { focar = false } = {}) {
      if (!id) return;
      cancelarDetalheUsuario();
      const versao = detalheUsuarioVersao;
      const controller = new AbortController();
      detalheUsuarioAbort = controller;
      marcarResultadoSelecionado(id);
      $('usuarios-detalhe-estado').textContent = 'Carregando ficha do usuário…';
      show('usuarios-detalhe-estado');
      try {
        const res = await fetch(`${API}/admin/usuario/${encodeURIComponent(id)}`, {
          headers: adminHeaders(), signal: controller.signal, cache: 'no-store'
        });
        if (!res.ok) throw new Error(res.status === 404 ? 'Usuário não encontrado.' : 'Não foi possível carregar a ficha.');
        const { usuario } = await res.json();
        if (versao !== detalheUsuarioVersao) return;
        if (!usuario?.idWhatsApp) throw new Error('Ficha indisponível.');
        usuarioAtual = usuario;
        renderUsuario(usuario);
        hide('usuarios-detalhe-estado');
        if (focar) $('usr-nome').focus();
      } catch (error) {
        if (versao !== detalheUsuarioVersao || error.name === 'AbortError') return;
        usuarioAtual = null;
        hide('usuarios-resultado');
        $('usuarios-detalhe-estado').textContent = error.message || 'Erro ao carregar a ficha.';
      }
    }

    function atualizarUsuarioSelecionado(id) {
      if (usuarioAtual?.idWhatsApp === id) return abrirDetalheUsuario(id);
    }

    // Nenhuma confirmação aberta para uma ficha pode executar em outra ficha.
    function confirmarAcaoUsuario(titulo, mensagem, callback) {
      const alvo = usuarioAtual?.idWhatsApp;
      const versao = detalheUsuarioVersao;
      if (!alvo) return;
      abrirModal(titulo, mensagem, () => {
        if (usuarioAtual?.idWhatsApp !== alvo || detalheUsuarioVersao !== versao) {
          toast('A ficha selecionada mudou. Revise a ação e confirme novamente.', 'erro');
          return;
        }
        return callback(alvo);
      });
    }

    $('usuarios-busca-input').addEventListener('input', agendarBuscaUsuario);
    $('usuarios-busca-input').addEventListener('keydown', e => {
      if (e.key === 'Enter') { e.preventDefault(); buscarUsuario(); }
      if (e.key === 'Escape') $('btn-refresh-usuarios').click();
    });
    $('btn-buscar-usuario').addEventListener('click', () => buscarUsuario());
    function limparDiretorioUsuarios() {
      $('usuarios-busca-input').value = '';
      agendarBuscaUsuario();
    }
    $('btn-refresh-usuarios').addEventListener('click', () => {
      limparDiretorioUsuarios();
      $('usuarios-busca-input').focus();
    });
    window.addEventListener('tico-admin-session-changed', () => {
      if (!adminToken()) limparDiretorioUsuarios();
    });
    $('usuarios-anterior').addEventListener('click', () => buscarUsuario(usuariosPagina - 1));
    $('usuarios-proxima').addEventListener('click', () => buscarUsuario(usuariosPagina + 1));
    $('usuarios-lista').addEventListener('click', e => {
      const btn = e.target.closest('[data-user-index]');
      if (btn) abrirDetalheUsuario(usuariosResultados[Number(btn.dataset.userIndex)]?.idWhatsApp, { focar: true });
    });
    $('usr-fechar-ficha').addEventListener('click', () => {
      cancelarDetalheUsuario();
      marcarResultadoSelecionado('');
      $('usuarios-busca-input').focus();
    });

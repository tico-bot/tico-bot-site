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
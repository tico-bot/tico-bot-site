          await carregarGrupos();
        } else {
          toast(data.error || 'Erro ao sincronizar grupos.', 'erro');
        }
      } catch (err) {
        toast(err?.message || 'Erro ao conectar com o servidor.', 'erro');
      } finally {
        botaoSyncGrupos.disabled = false;
        botaoSyncGrupos.removeAttribute('aria-busy');
        botaoSyncGrupos.innerHTML = htmlOriginal;
      }
    });

    async function salvarPlanoGrupo(select) {
      const jid = select.dataset.jid;
      const plano = select.value;
      if (!['automatico', 'vip'].includes(plano)) return;
      const grupo = gruposCache.find(g => g.idGrupo === jid);
      const planoAnterior = grupo?.config?.planoAcessoManual === 'vip' ? 'vip' : 'automatico';
      select.disabled = true;
      try {
        const res = await fetch(`${API}/admin/grupo/${encodeURIComponent(jid)}/config`, {
          method: 'PATCH', headers: adminHeaders(), body: JSON.stringify({ planoAcessoManual: plano })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || 'Não foi possível alterar o plano do grupo.');
        if (grupo) grupo.config = { ...grupo.config, planoAcessoManual: plano };
        toast(plano === 'vip'
          ? `Acesso VIP manual concedido a ${nomeGrupoPorJid(jid)}.`
          : `Acesso automático restaurado para ${nomeGrupoPorJid(jid)}.`);
      } catch (error) {
        select.value = planoAnterior;
        toast(error?.message || 'Não foi possível alterar o plano do grupo.', 'erro');
      } finally {
        select.disabled = false;
      }
    }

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

      if (!grupos.length) {
        hide('msgs-editor');
        show('msgs-vazio');
        return;
      }

      hide('msgs-vazio');
      renderBroadcastGroups(grupos);
      show('msgs-editor');

      const ultimoBroadcast = sessionStorage.getItem('tico_admin_broadcast_id');
      if (ultimoBroadcast) acompanharBroadcast(ultimoBroadcast);
    }

    /* ===== WARNS / BANS ===== */
    let warnsCache = [];

    async function carregarWarnUsers() {
      const request=iniciarConsultaAdmin('warns');
      if(!request) return;
      hide('warns-tabela-wrap');
      hide('warns-vazio');
      hide('warns-erro');
      show('warns-loading');
      try {
        const res = await fetch(`${API}/admin/usuarios`, { headers: adminHeaders() });
        if (!res.ok) throw new Error();
        const { usuarios } = await res.json();
        if(!consultaAdminAtual('warns',request)) return;
        if(!Array.isArray(usuarios)) throw new Error('Resposta inválida de advertências.');
        warnsCache = usuarios;
        renderWarnUsersFiltrado();
        concluirConsultaAdmin('warns',request,true);
      } catch {
        if(!consultaAdminAtual('warns',request)) return;
        hide('warns-loading');
        show('warns-erro');
        concluirConsultaAdmin('warns',request,false);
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
        const numEsc   = escapeHtml(window.TicoPhoneDisplay.format(u.telefone) || u.idWhatsApp || '—');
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
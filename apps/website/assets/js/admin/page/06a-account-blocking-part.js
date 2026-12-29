    function renderContas(lista) {
      hide('contas-loading');
      const tbody = document.getElementById('contas-tbody');
      if (!lista.length) { show('contas-vazio'); return; }
      show('contas-tabela-wrap');
      tbody.innerHTML = lista.map(c => {
        const id = escapeHtml(c.idWhatsApp || '');
        const contaBloqueada = c.contaBloqueada === true;
        const botBloqueado = c.botBloqueado === true;
        const isAdmin = c.role === 'admin';
        const acaoConta = contaBloqueada ? 'Desbloquear conta' : 'Bloquear conta';
        const acaoBot = botBloqueado ? 'Liberar número' : 'Bloquear número';
        const disabled = isAdmin ? 'disabled title="Contas administrativas são protegidas"' : '';
        return `
        <tr>
          <td>${escapeHtml(c.nome || '—')}</td>
          <td><code>${escapeHtml(c.username || '—')}</code></td>
          <td>${escapeHtml(window.TicoPhoneDisplay.format(c.telefone) || '—')}</td>
          <td>${escapeHtml(c.email || '—')}</td>
          <td>${c.createdAt ? new Date(c.createdAt).toLocaleDateString('pt-BR') : '—'}</td>
          <td>
            <div class="conta-control-stack">
              <span class="conta-status-pill ${contaBloqueada ? 'is-blocked' : 'is-active'}">${contaBloqueada ? 'Bloqueada' : 'Ativa'}</span>
              <button class="conta-control-btn ${contaBloqueada ? 'is-release' : 'is-danger'}" type="button" data-account-control="contaBloqueada" data-account-id="${id}" data-next-state="${!contaBloqueada}" ${disabled}>${acaoConta}</button>
            </div>
          </td>
          <td>
            <div class="conta-control-stack">
              <span class="conta-status-pill ${botBloqueado ? 'is-blocked' : 'is-active'}">${botBloqueado ? 'Bloqueado' : 'Liberado'}</span>
              <button class="conta-control-btn ${botBloqueado ? 'is-release' : 'is-danger'}" type="button" data-account-control="botBloqueado" data-account-id="${id}" data-next-state="${!botBloqueado}" ${disabled}>${acaoBot}</button>
            </div>
          </td>
        </tr>`;
      }).join('');
    }

    document.getElementById('contas-tbody')?.addEventListener('click', event => {
      const button = event.target.closest('[data-account-control]');
      if (!button || button.disabled || !contasDesbloqueadas) return;
      const campo = button.dataset.accountControl;
      const idWhatsApp = button.dataset.accountId;
      const novoEstado = button.dataset.nextState === 'true';
      const conta = contasCache.find(item => item.idWhatsApp === idWhatsApp);
      if (!conta || !['contaBloqueada', 'botBloqueado'].includes(campo)) return;

      const nome = conta.nome || conta.username || conta.telefone || idWhatsApp;
      const descricao = campo === 'contaBloqueada'
        ? (novoEstado
          ? 'A pessoa perderá o acesso ao site e as sessões atuais serão encerradas. O número continuará podendo usar o bot.'
          : 'A pessoa voltará a entrar no site normalmente. O estado de uso do bot não será alterado.')
        : (novoEstado
          ? 'Este número deixará de receber respostas e executar comandos do Tico Bot, inclusive quando escrever em grupos. A conta no site continuará funcionando.'
          : 'Este número voltará a usar os comandos e recursos do Tico Bot. O acesso ao site não será alterado.');
      const titulo = novoEstado
        ? (campo === 'contaBloqueada' ? 'Bloquear conta no site?' : 'Bloquear número no bot?')
        : (campo === 'contaBloqueada' ? 'Desbloquear conta no site?' : 'Liberar número no bot?');

      abrirModal(titulo, nome + '. ' + descricao, async () => {
        button.disabled = true;
        try {
          const res = await fetch(`${API}/admin/conta/${encodeURIComponent(idWhatsApp)}/bloqueios`, {
            method: 'PATCH',
            headers: { ...adminHeaders(), 'x-contas-token': contasToken() },
            body: JSON.stringify({ [campo]: novoEstado }),
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok) throw new Error(data.error || 'Não foi possível atualizar o bloqueio.');
          await carregarContas();
          toast(novoEstado
            ? (campo === 'contaBloqueada' ? 'Conta bloqueada no site.' : 'Número bloqueado no bot.')
            : (campo === 'contaBloqueada' ? 'Conta desbloqueada.' : 'Número liberado para usar o bot.'));
        } catch (error) {
          toast(error.message || 'Falha ao atualizar o bloqueio.', 'erro');
          button.disabled = false;
        }
      });
    });

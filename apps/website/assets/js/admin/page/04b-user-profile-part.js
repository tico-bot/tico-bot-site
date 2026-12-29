    /* ===== FICHA ADMINISTRATIVA ===== */
    function renderUsuario(u) {
      $('usr-nome').textContent = u.nome || u.username || '(sem nome)';
      $('usr-jid').textContent = u.idWhatsApp || '—';
      $('usr-jid-copiar').dataset.jid = u.idWhatsApp || '';
      $('usr-identidade').textContent = [
        window.TicoPhoneDisplay.format(u.telefone) && 'Telefone: ' + window.TicoPhoneDisplay.format(u.telefone),
        u.username && 'Usuário: @' + u.username,
        u.uid && 'UID: ' + u.uid,
        u.role && 'Cargo: ' + u.role,
        typeof u.registrado === 'boolean' && (u.registrado ? 'Registrado' : 'Não registrado')
      ].filter(Boolean).join(' · ') || 'Sem identificadores adicionais';
      $('usr-aliases').textContent = Array.isArray(u.aliases) && u.aliases.length
        ? 'Identificadores vinculados: ' + u.aliases.filter(v => typeof v === 'string').join(' · ') : '';
      $('usr-status').textContent = u.banido ? 'Banido' : 'Ativo';
      $('usr-status').className = u.banido ? 'badge-ban' : 'badge-ok';
      $('usr-xp-global').textContent = formatNum(u.xp || 0);
      $('usr-level-global').textContent = u.level || 1;
      $('usr-banco-global').textContent = formatNum(u.bancoInvestido || 0);
      $('usr-gold-global').textContent = formatNum(u.gold || 0);
      $('usr-msgs-global').textContent = formatNum(u.mensagens || 0);
      const grupos = (Array.isArray(u.grupos) ? u.grupos : []).filter(g => g?.idGrupo);
      $('usr-grupos-contagem').textContent = formatNum(grupos.length);
      $('usr-grupos-lista').innerHTML = grupos.length ? grupos.map(g => {
        const levelRaw = Number(g.level);
        const level = Number.isFinite(levelRaw) ? Math.max(1, Math.floor(levelRaw)) : 1;
        const banco = g.bancoInvestido ?? (typeof g.banco === 'object' ? g.banco?.amount : g.banco);
        return `<div class="usr-grupo-item">
          <div class="usr-grupo-top"><span class="usr-grupo-nome">${escapeHtml(g.nomeGrupo || g.idGrupo)}</span>
          <button type="button" class="btn-ghost usr-grupo-editar" data-grupo-editar="${escapeHtml(g.idGrupo)}">Selecionar grupo</button></div>
          <div class="usr-grupo-tags">
            <span class="usr-tag gold">${TicoIcons.svg("coins")} ${formatNum(g.gold || 0)} Prata</span>
            ${banco != null ? `<span class="usr-tag">Banco: ${formatNum(banco)}</span>` : ''}
            <span class="usr-tag xp">${TicoIcons.svg("zap")} ${formatNum(g.xp || 0)} XP</span>
            <span class="usr-tag lv">Nível ${level}</span>
            ${g.warns != null ? `<span class="usr-tag">${formatNum(g.warns)} advertência(s)</span>` : ''}
            ${g.empregoAtual ? `<span class="usr-tag">${escapeHtml(g.empregoAtual)}</span>` : ''}
          </div></div>`;
      }).join('') : '<p class="dash-vazio">Nenhum grupo ativo encontrado.</p>';

      const gruposSelect = grupos.map(g => `<option value="${escapeHtml(g.idGrupo)}">${escapeHtml(g.nomeGrupo || g.idGrupo)}</option>`).join('');
      ['usr-acao-grupo', 'transfer-grupo-origem', 'usr-level-grupo', 'usr-inv-grupo'].forEach(id => {
        $(id).innerHTML = gruposSelect || '<option value="">Nenhum grupo</option>';
      });
      $('usr-inv-grupo').add(new Option('🌐 Inventário global (todos os grupos)', 'global'));
      if (!grupos.length) $('usr-inv-grupo').value = 'global';
      ['usr-gold-valor', 'transfer-destino', 'transfer-valor', 'usr-level-novo', 'usr-xp-novo', 'usr-inv-item-personalizado'].forEach(id => { $(id).value = ''; });
      $('usr-level-atual-info').classList.add('hidden');
      $('usr-inv-lista').replaceChildren();
      hide('usr-inv-lista');
      $('usr-inv-item-area').value = '';
      atualizarCatalogoInventario();
      $('usr-inv-item-qtd').value = '1';
      invAtual = [];
      if ($('usr-gold-motivo')) $('usr-gold-motivo').value = '';
      ['btn-remover-gold','btn-transferir-gold','btn-ver-level-atual','btn-set-level'].forEach(id => { $(id).disabled = !grupos.length; });
      renderModeracaoUsuario(u);
      show('usuarios-resultado');
    }

    function renderModeracaoUsuario(u) {
      $('usr-warns').textContent = formatNum(u.warns || 0);
      $('usr-banir').hidden = u.role === 'admin';
      $('usr-banir').textContent = u.banido ? 'Desbanir usuário' : 'Banir usuário';
      $('usr-banir').className = 'btn-acao ' + (u.banido ? 'btn-acao--unban' : 'btn-acao--ban');
      $('usr-zerar-warns').disabled = !(Number(u.warns) > 0);
      const entries = Object.entries(u.warnsPorGrupo || {}).filter(([, qtd]) => Number(qtd) > 0);
      $('usr-warns-grupos').innerHTML = entries.length ? entries.map(([jid, qtd]) => `
        <div class="usr-grupo-item"><div class="usr-grupo-top">
          <span>${escapeHtml(nomeGrupoPorJid(jid))} · ${formatNum(qtd)} advertência(s)</span>
          <button type="button" class="btn-acao" data-warn-grupo="${escapeHtml(jid)}">Remover 1</button>
        </div></div>`).join('') : '<p class="dash-vazio">Sem advertências por grupo.</p>';
    }

    async function alterarModeracaoUsuario(id, endpoint, method, body) {
      try {
        const res = await fetch(endpoint, {
          method, headers: adminHeaders(), ...(body ? { body: JSON.stringify(body) } : {})
        });
        if (!res.ok) throw new Error();
        toast('Moderação atualizada.');
        await atualizarUsuarioSelecionado(id);
        carregarWarnUsers();
      } catch { toast('Não foi possível alterar a moderação.', 'erro'); }
    }

    $('usr-banir').addEventListener('click', () => {
      if (!usuarioAtual || usuarioAtual.role === 'admin') return;
      const banido = !usuarioAtual.banido;
      const nome = usuarioAtual.nome || usuarioAtual.idWhatsApp;
      confirmarAcaoUsuario(banido ? 'Banir usuário' : 'Desbanir usuário',
        `${banido ? 'Banir' : 'Desbanir'} ${nome} globalmente no Tico?`,
        id => alterarModeracaoUsuario(id, `${API}/admin/usuario/${encodeURIComponent(id)}/ban`, 'PATCH', { banido }));
    });
    $('usr-zerar-warns').addEventListener('click', () => {
      if (!usuarioAtual) return;
      confirmarAcaoUsuario('Zerar advertências', `Zerar todas as advertências de ${usuarioAtual.nome || usuarioAtual.idWhatsApp} em todos os grupos?`,
        id => alterarModeracaoUsuario(id, `${API}/admin/warn/${encodeURIComponent(id)}`, 'DELETE'));
    });
    $('usr-warns-grupos').addEventListener('click', e => {
      const btn = e.target.closest('[data-warn-grupo]');
      if (!btn || !usuarioAtual) return;
      const grupo = btn.dataset.warnGrupo;
      confirmarAcaoUsuario('Remover advertência', `Remover uma advertência de ${usuarioAtual.nome || usuarioAtual.idWhatsApp} em ${nomeGrupoPorJid(grupo)}?`,
        id => alterarModeracaoUsuario(id, `${API}/admin/warn/${encodeURIComponent(id)}?grupo=${encodeURIComponent(grupo)}`, 'DELETE'));
    });
    $('usr-grupos-lista').addEventListener('click', e => {
      const btn = e.target.closest('[data-grupo-editar]');
      if (!btn) return;
      ['usr-acao-grupo','transfer-grupo-origem','usr-level-grupo','usr-inv-grupo'].forEach(id => {
        $(id).value = btn.dataset.grupoEditar;
        $(id).dispatchEvent(new Event('change'));
      });
      $('usr-secao-economia').open = true;
      $('usr-secao-economia').querySelector('summary').focus();
    });
    $('usr-jid-copiar').addEventListener('click', async () => {
      const jid = $('usr-jid-copiar').dataset.jid;
      if (!jid) return;
      try { await navigator.clipboard.writeText(jid); toast('JID copiado.'); }
      catch { toast('Não foi possível copiar.', 'erro'); }
    });

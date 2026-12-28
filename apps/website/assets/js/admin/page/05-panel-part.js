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
    confirmarAcaoUsuario(
      'Alterar Level / XP',
      `O XP digitado (${formatNum(xp)}) é menor que o mínimo para Level ${level} ` +
      `(${formatNum(xpMinDoLevel)}). O XP será corrigido automaticamente para ${formatNum(xpMinDoLevel)}.\n\n` +
      `Aplicar Level ${level} + ${formatNum(xpMinDoLevel)} XP para ${nomeU} em "${nomeG}"?`,
      alvo => _aplicarLevelXp(alvo, jid, level, xpMinDoLevel)
    );
    return;
  }

  // Caso 2 — XP acima do mínimo mas gera um level diferente do digitado:
  // oferece duas opções via modal descritivo.
  if (levelDoXp !== level) {
    confirmarAcaoUsuario(
      '⚠️ Level e XP inconsistentes',
      `O XP ${formatNum(xp)} corresponde ao Level ${levelDoXp}, não ao Level ${level}.\n\n` +
      `• Clique em Confirmar para usar Level ${level} com XP corrigido para ${formatNum(xpMinDoLevel)} (mínimo do level).\n` +
      `• Clique em Cancelar e ajuste os valores manualmente.`,
      alvo => _aplicarLevelXp(alvo, jid, level, xpMinDoLevel)
    );
    return;
  }

  // Caso 3 — tudo consistente, aplica normalmente.
  confirmarAcaoUsuario(
    'Alterar Level / XP',
    `Definir Level ${level} e ${formatNum(xp)} XP para ${nomeU} em "${nomeG}"?`,
    alvo => _aplicarLevelXp(alvo, jid, level, xp)
  );
}

    async function _aplicarLevelXp(alvo, jid, level, xp) {
  const btnAplicar = $('btn-set-level');
  btnAplicar.disabled = true;
  try {
    const res = await fetch(
      `${API}/admin/usuario/${encodeURIComponent(alvo)}/level`,
      {
        method: 'PATCH',
        headers: adminHeaders(),
        body: JSON.stringify({ idGrupo: jid, level, xp })
      }
    );
    if (!res.ok) throw new Error();
    toast(`✅ Level ${level} e ${formatNum(xp)} XP aplicados com sucesso.`);
    if (usuarioAtual?.idWhatsApp === alvo) {
      $('usr-level-novo').value = '';
      $('usr-xp-novo').value = '';
      $('usr-level-atual-info').classList.add('hidden');
      atualizarUsuarioSelecionado(alvo);
    }
  } catch {
    toast(`Erro ao aplicar Level ${level}. Verifique o backend.`, 'erro');
  } finally {
    btnAplicar.disabled = false;
  }
}


    $('btn-set-level').addEventListener('click', setLevelXp);

    /* ===== INVENTÁRIO ===== */
    let invAtual = [];
    let invBuscaVersao = 0;

    async function carregarInventario() {
      if (!usuarioAtual) { toast('Nenhum usuário selecionado.', 'erro'); return; }
      const jid = $('usr-inv-grupo').value;
      if (!jid) { toast('Selecione um grupo ou o inventário global.', 'erro'); return; }

      const alvo = usuarioAtual.idWhatsApp;
      const versao = detalheUsuarioVersao;
      const inventarioVersao = ++invBuscaVersao;
      const listaEl = $('usr-inv-lista');
      listaEl.innerHTML = '<div class="inv-vazio"><div class="spinner" style="width:16px;height:16px;display:inline-block;vertical-align:middle;margin-right:.4rem;border-width:2px;"></div> Carregando...</div>';
      listaEl.classList.remove('hidden');

      try {
        const res = await fetch(
          `${API}/admin/usuario/${encodeURIComponent(alvo)}/inventario?idGrupo=${encodeURIComponent(jid)}`,
          { headers: adminHeaders() }
        );
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || `Falha HTTP ${res.status}.`);
        if (detalheUsuarioVersao !== versao || invBuscaVersao !== inventarioVersao || $('usr-inv-grupo').value !== jid) return;
        invAtual = Array.isArray(data.inventario) ? data.inventario : [];
        renderInventario(invAtual, jid);
      } catch (error) {
        if (detalheUsuarioVersao !== versao || invBuscaVersao !== inventarioVersao || $('usr-inv-grupo').value !== jid) return;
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
            data-jid="${escapeHtml(jid)}">${TicoIcons.svg("trash-2")} Remover</button>
        </div>`;
      }).join('');

      listaEl.querySelectorAll('button[data-action="inv-remover"]').forEach(btn => {
        btn.addEventListener('click', () => {
          const nomeItem = btn.parentElement.querySelector('.inv-item-nome')?.textContent || btn.dataset.item;
          const jidGrupo = btn.dataset.jid;
          const escopo = btn.dataset.scope;
          const nomeDestino = escopo === 'global' ? 'inventário global' : nomeGrupoPorJid(jidGrupo);
          confirmarAcaoUsuario(
            'Remover item',
            `Remover "${nomeItem}" do ${nomeDestino}?`,
            alvo => removerItemInventario(alvo, jidGrupo, btn.dataset.item, btn.dataset.area, escopo)
          );
        });
      });
    }

    async function removerItemInventario(alvo, jid, itemKey, area, escopo) {
      try {
        const res = await fetch(
          `${API}/admin/usuario/${encodeURIComponent(alvo)}/inventario`,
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
        if (usuarioAtual?.idWhatsApp === alvo) await carregarInventario();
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

      confirmarAcaoUsuario(
        'Adicionar item',
        `Adicionar ${qtd}x "${nomeItem}" ao inventário de ${nomeU} em "${nomeG}"?`,
        async (alvo) => {
          if (botao.disabled) return;
          botao.disabled = true;
          try {
            const res = await fetch(
              `${API}/admin/usuario/${encodeURIComponent(alvo)}/inventario`,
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
            if (usuarioAtual?.idWhatsApp !== alvo) return;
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
    $('usr-inv-grupo').addEventListener('change', () => { invBuscaVersao++; hide('usr-inv-lista'); $('usr-inv-lista').replaceChildren(); invAtual = []; });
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

        renderEcoRank($('eco-rank-gold'), data.topGold,  'gold', m => formatNum(m.gold));
        renderEcoRank($('eco-rank-xp'),  data.topXp,    'xp',   m => `⚡ ${formatNum(m.xp)} XP`);
        renderEcoRank($('eco-rank-msgs'), data.topMsgs, 'msg',  m => `💬 ${formatNum(m.mensagens)}`);

        hide('economia-loading');
        show('economia-conteudo');
        economiaCarregada = true;
      } catch {
        hide('economia-loading');
        $('economia-loading').innerHTML = '<div class="estado-erro">Erro ao carregar economia. <button type="button" class="link-btn" data-action="retry-economy">Tentar novamente</button></div>';
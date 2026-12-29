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
                  <div class="toggle-heading"><span class="toggle-icon" aria-hidden="true">${TicoIcons.svg("link-2")}</span><span class="toggle-label">Anti-Link</span></div>
                  <div class="toggle-control">
                    <button type="button" class="toggle ${g.config?.antiLink ? 'on' : ''}"
                      data-jid="${jidEsc}" data-campo="antiLink" data-label="Anti-Link"
                      aria-pressed="${!!g.config?.antiLink}" aria-label="Anti-Link"></button>
                    <span class="toggle-status" aria-live="polite">${g.config?.antiLink ? 'Ligado' : 'Desligado'}</span>
                  </div>
                </div>
                <div class="toggle-wrap ${g.config?.boasVindas !== false ? 'is-active' : ''}">
                  <div class="toggle-heading"><span class="toggle-icon" aria-hidden="true">${TicoIcons.svg("hand")}</span><span class="toggle-label">Boas-Vindas</span></div>
                  <div class="toggle-control">
                    <button type="button" class="toggle ${g.config?.boasVindas !== false ? 'on' : ''}"
                      data-jid="${jidEsc}" data-campo="boasVindas" data-label="Boas-Vindas"
                      aria-pressed="${g.config?.boasVindas !== false}" aria-label="Boas-Vindas"></button>
                    <span class="toggle-status" aria-live="polite">${g.config?.boasVindas !== false ? 'Ligado' : 'Desligado'}</span>
                  </div>
                </div>
                <div class="grupo-filtros-heading">FILTROS DE MODERAÇÃO</div>
                ${[
                  ['antiLinkGp', 'Anti-Convites', '🔗'], ['antiPalavraAtivo', 'Anti-Palavrão', '🔤'],
                  ['antiVideoAtivo', 'Anti-Vídeo', '🎥'], ['antiImgAtivo', 'Anti-Imagem', '🖼️'],
                  ['antiAudioAtivo', 'Anti-Áudio', '🎧'], ['antiDocAtivo', 'Anti-Documento', '📄'],
                  ['antiContatoAtivo', 'Anti-Contato', '👤'], ['antiStickerAtivo', 'Anti-Figurinha', '🎭'],
                  ['antiLocAtivo', 'Anti-Localização', '📍'], ['antiCatalogoAtivo', 'Anti-Catálogo', '🛍️'],
                  ['antiStatusGrupoAtivo', 'Anti-Status', '🟣'], ['slowModeAtivo', 'Slow Mode', '⏱️'],
                  ['antiFloodAtivo', 'Anti-Flood', '🌊'],
                ].map(([campo, label, emoji]) => {
                  const ativo = g.config?.[campo] === true;
                  return `<div class="toggle-wrap ${ativo ? 'is-active' : ''}"><div class="toggle-heading"><span class="toggle-icon" aria-hidden="true">${emoji}</span><span class="toggle-label">${label}</span></div><div class="toggle-control"><button type="button" class="toggle ${ativo ? 'on' : ''}" data-jid="${jidEsc}" data-campo="${campo}" data-label="${label}" aria-pressed="${ativo}" aria-label="${label}"></button><span class="toggle-status" aria-live="polite">${ativo ? 'Ligado' : 'Desligado'}</span></div></div>`;
                }).join('')}
                <div class="modo-interface-config">
                  <label for="modo-interface-${jidEsc.replace(/[^a-z0-9]/gi,'_')}">${TicoIcons.svg("sliders-horizontal")} Modo de interface</label>
                  <select
                    id="modo-interface-${jidEsc.replace(/[^a-z0-9]/gi,'_')}"
                    class="modo-interface-select"
                    data-jid="${jidEsc}"
                    aria-label="Modo de interface do grupo ${nomeEsc}">
                    ${window.TICO_API_MODE !== 'local' ? `<option value="tradicional" ${g.config?.modoInterface !== 'interativo' ? 'selected' : ''}>Tradicional · mensagens em texto</option>` : ''}
                    <option value="interativo" ${g.config?.modoInterface === 'interativo' ? 'selected' : ''}>Interativo · botões e listas</option>
                  </select>
                </div>
                <div class="grupo-plano-config">
                  <label for="plano-acesso-${jidEsc.replace(/[^a-z0-9]/gi,'_')}">Plano de acesso</label>
                  <select id="plano-acesso-${jidEsc.replace(/[^a-z0-9]/gi,'_')}" class="grupo-plano-select" data-jid="${jidEsc}" aria-label="Plano de acesso do grupo ${nomeEsc}">
                    <option value="automatico" ${g.config?.planoAcessoManual !== 'vip' ? 'selected' : ''}>Automático · respeitar assinatura</option>
                    <option value="vip" ${g.config?.planoAcessoManual === 'vip' ? 'selected' : ''}>VIP manual · acesso completo</option>
                  </select>
                  <small>VIP manual permanece ativo até voltar para Automático. Não altera a cobrança.</small>
                </div>
              </div>
            </div>
            <!-- Painel de Prata (oculto por padrão) -->
            <div class="gold-painel hidden" id="gold-painel-${jidEsc.replace(/[^a-z0-9]/gi,'_')}">
              <div class="gold-painel-titulo">${TicoIcons.svg("coins")} Ranking de saldo em Prata do grupo</div>
              <div class="gold-loading" id="gold-loading-${jidEsc.replace(/[^a-z0-9]/gi,'_')}">
                <div class="spinner"></div> Carregando...
              </div>
              <div class="gold-rank-lista" id="gold-rank-${jidEsc.replace(/[^a-z0-9]/gi,'_')}"></div>

              <div class="gold-painel-titulo" style="margin-top:.85rem;">Ajustar saldo em Prata do membro</div>
              <p>Prata não está à venda. Informe o motivo de qualquer correção.</p>
              <div class="field">
                <label>Motivo administrativo (obrigatório)</label>
                <textarea id="gold-motivo-${jidEsc.replace(/[^a-z0-9]/gi,'_')}" minlength="15" maxlength="240" rows="2" placeholder="Descreva a correção, sem dados pessoais."></textarea>
              </div>
              <div class="gold-acoes">
                <div class="field" style="flex:2;min-width:160px;">
                  <label>Membro (número ou JID)</label>
                  <input type="text" class="gold-membro-input" id="gold-membro-${jidEsc.replace(/[^a-z0-9]/gi,'_')}" placeholder="5511999..." />
                </div>
                <div class="field" style="max-width:110px;">
                  <label>Quantidade</label>
                  <input type="number" class="gold-qty-input" id="gold-qty-${jidEsc.replace(/[^a-z0-9]/gi,'_')}" min="1" placeholder="100" />
                </div>

<button class="btn-gold-rem"   data-jid="${jidEsc}" data-op="remover">− Remover</button>
<button class="btn-gold-reset" data-jid="${jidEsc}" data-op="reset-membro" style="background:var(--verm-dim);border-color:rgba(255,59,110,.3);color:var(--vermelho);">${TicoIcons.svg("trash-2")} Zerar membro</button>
<button class="btn-gold-reset" data-jid="${jidEsc}" data-op="reset-grupo">${TicoIcons.svg("trash-2")} Zerar grupo</button>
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
      lista.querySelectorAll('.grupo-plano-select').forEach(select => {
        select.addEventListener('change', () => salvarPlanoGrupo(select));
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
      lista.querySelectorAll('.btn-gold-rem, .btn-gold-reset').forEach(btn => {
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
  const telefoneEsc = escapeHtml(window.TicoPhoneDisplay.format(m.telefone) || m.idWhatsApp || '—');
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
      if (!["remover", "reset-membro", "reset-grupo"].includes(op)) return;
      const motivo = obterMotivoEconomia($("gold-motivo-" + safe));
      if (!motivo) return;

      if (op === 'reset-grupo') {
        abrirModal(
          'Zerar saldo em Prata do grupo',
          `Isso vai zerar o saldo em Prata de TODOS os membros de "${nomeGrupoPorJid(jid)}". Não pode ser desfeito!`,
          async () => {
            try {
              const res = await fetch(`${API}/admin/grupo/${encodeURIComponent(jid)}/gold/reset`, {
                method: 'DELETE', headers: adminHeaders(), body: JSON.stringify({ motivo })
              });
              const data = await res.json().catch(() => ({}));
              if (!res.ok) throw new Error(data.error || 'Correção não concluída.');
              toast('✅ Saldos em Prata de todos os membros zerados.');
              await carregarGoldRanking(jid);
            } catch (error) {
              toast(error.message || 'Erro ao zerar saldo em Prata do grupo.', 'erro');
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
  body: JSON.stringify({ idWhatsApp: jidMembro, idGrupo: jid, motivo })
});
              const data = await res.json().catch(() => ({}));
              if (!res.ok) throw new Error(data.error || 'Correção não concluída.');
              toast('✅ Saldo em Prata do membro zerado.');
              if (membroInput) membroInput.value = '';
              await carregarGoldRanking(jid);
            } catch (error) {
              toast(error.message || 'Erro ao zerar saldo em Prata do membro.', 'erro');
            }
          }
        );
        return;
      }

      const membroInput = $(`gold-membro-${safe}`);
      const qtyInput    = $(`gold-qty-${safe}`);
      const membro = membroInput?.value.trim();
      const valor  = Number(qtyInput?.value);

      if (!membro) { toast('Digite o número ou JID do membro.', 'erro'); return; }
      if (!Number.isSafeInteger(valor) || valor <= 0) { toast('Digite uma quantidade válida.', 'erro'); return; }

      const nomeG  = nomeGrupoPorJid(jid);
      const titulo = 'Correção de saldo em Prata';
      const texto = 'Remover ' + formatNum(valor) + ' de Prata de ' + membro + ' em "' + nomeG + '"?';

      abrirModal(titulo, texto, async () => {
        try {
          const jidMembro = membro.includes('@') ? membro : `${membro}@s.whatsapp.net`;
          const res = await fetch(`${API}/admin/usuario/${encodeURIComponent(jidMembro)}/gold`, {
            method: 'PATCH',
            headers: adminHeaders(),
            body: JSON.stringify({ idGrupo: jid, valor, operacao: 'remover', motivo })
          });
          const data = await res.json().catch(() => ({}));
              if (!res.ok) throw new Error(data.error || 'Correção não concluída.');
          toast(data.auditoriaPendente ? 'Correção executada; confira a auditoria.' : 'Correção de saldo registrada.');
          if (membroInput) membroInput.value = '';
          if (qtyInput)    qtyInput.value    = '';
          await carregarGoldRanking(jid);
        } catch (error) {
          toast(error.message || 'Erro ao ajustar saldo em Prata.', 'erro');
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
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || `Falha ao salvar configuração (HTTP ${res.status}).`);
        const grupo = gruposCache.find(g => g.idGrupo === jid);
        if (grupo) grupo.config = { ...grupo.config, [campo]: novoValor };
        atualizarDashboard();
        toast('Configuração salva.');
      } catch (error) {
        atualizarVisualToggle(btn, !novoValor);
        toast(error?.message || 'Erro ao salvar configuração. Tente novamente.', 'erro');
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
    const botaoSyncGrupos = $('btn-sync-grupos');
    botaoSyncGrupos?.addEventListener('click', async () => {
      if (botaoSyncGrupos.disabled) return;
      const htmlOriginal = botaoSyncGrupos.innerHTML;
      botaoSyncGrupos.disabled = true;
      botaoSyncGrupos.setAttribute('aria-busy', 'true');
      botaoSyncGrupos.textContent = 'Verificando grupos...';
      toast('Consultando o WhatsApp e sincronizando os registros...', 'ok');
      try {
        const res = await fetch(`${API}/admin/grupos/sincronizar`, {
          method: 'POST',
          headers: adminHeaders()
        });
        const data = await res.json();
        if (res.ok) {
          toast(data.mensagem || 'Grupos sincronizados!', 'ok');
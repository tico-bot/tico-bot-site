      const totalWarnUsers = warnsCache.length;
      const totalBanidos   = warnsCache.filter(u => u.banido).length;

      const groupState=adminDashboardSources.grupos, warnState=adminDashboardSources.warns;
      const groupAvailable=groupState.loaded, warnAvailable=warnState.loaded;
      $('dash-total-grupos').textContent    = groupAvailable ? formatNum(totalGrupos) : '—';
      $('dash-total-membros').textContent   = groupAvailable ? formatNum(totalMembros) : '—';
      $('dash-total-xp').textContent        = groupAvailable ? formatNum(totalXp) : '—';
      $('dash-total-warns').textContent     = warnAvailable ? formatNum(totalWarnUsers) : '—';
      $('dash-total-banidos').textContent   = warnAvailable ? formatNum(totalBanidos) : '—';
      $('dash-grupos-xp-ativo').textContent = groupAvailable ? `${gruposXpAtivo}/${totalGrupos}` : '—';

      const top5 = ordenarGrupos(gruposCache, 'xp').slice(0, 5);
      $('dash-top-grupos').innerHTML = !groupAvailable
        ? '<p class="dash-vazio">Dados de grupos indisponíveis.</p>'
        : top5.length
        ? top5.map((g, i) => `
          <div class="dash-top-grupo">
            <span class="dash-top-pos">${i + 1}</span>
            <span class="dash-top-nome">${escapeHtml(nomeExibicao(g))}</span>
            <span class="dash-top-xp">${formatNum(g.xpTotal || 0)} XP</span>
          </div>`).join('')
        : '<p class="dash-vazio">Nenhum grupo encontrado ainda.</p>';

      const states=[groupState,warnState];
      const pending=states.some(source=>source.state==='pending'||source.state==='idle');
      const failed=states.some(source=>source.state==='error');
      const hasData=states.some(source=>source.loaded);
      const feedback=$('dash-feedback');
      $('dash-loading').classList.toggle('hidden',!pending || hasData);
      $('dash-conteudo').classList.toggle('hidden',pending && !hasData && !failed);
      feedback.classList.toggle('hidden',!failed);
      feedback.dataset.state=failed?'error':'success';
      $('dash-feedback-text').textContent=failed
        ? 'Não foi possível atualizar '+[groupState.state==='error'?'grupos':'',warnState.state==='error'?'advertências':''].filter(Boolean).join(' e ')+'. Os dados anteriores, quando disponíveis, foram mantidos.'
        : '';
      const status=$('sidebar-status-label'), dot=$('sidebar-status').querySelector('.status-dot');
      status.textContent=failed?(states.every(source=>source.state==='error')?'API indisponível':'Falha parcial na API'):pending?'Consultando API...':'API conectada';
      dot.classList.toggle('off',failed);
      dot.classList.toggle('pending',!failed&&pending);
      $('sidebar-sync').textContent=failed?'Verifique a conexão e tente novamente.':pending?'Atualização em andamento':`Atualizado às ${horaAgora()}`;
      for(const id of ['dash-total-grupos','dash-total-membros','dash-total-xp','dash-grupos-xp-ativo','dash-total-warns','dash-total-banidos']){
        const available=id==='dash-total-warns'||id==='dash-total-banidos'?warnAvailable:groupAvailable;
        $(id).closest('.dash-card').dataset.available=String(available);
      }
    }

    function atualizarIndicadoresAdmin() {
      carregarGrupos();
      carregarWarnUsers();
    }
    $('btn-refresh-dashboard').addEventListener('click', atualizarIndicadoresAdmin);
    $('btn-retry-dashboard').addEventListener('click', atualizarIndicadoresAdmin);

    /* ===== ECONOMIA DO USUÁRIO ===== */
    function obterMotivoEconomia(input) {
      const motivo = input?.value.trim() || '';
      if (motivo.length < 15 || motivo.length > 240) {
        toast('Informe um motivo administrativo de 15 a 240 caracteres.', 'erro');
        input?.focus();
        return null;
      }
      return motivo;
    }

    async function ajustarGold() {
      if (!usuarioAtual) return;
      const jid = $('usr-acao-grupo').value;
      const valor = Number($('usr-gold-valor').value);
      if (!jid) { toast('Selecione um grupo.', 'erro'); return; }
      if (!Number.isSafeInteger(valor) || valor <= 0) { toast('Digite uma quantidade inteira positiva.', 'erro'); return; }
      const motivo = obterMotivoEconomia($('usr-gold-motivo'));
      if (!motivo) return;

      const nomeU = usuarioAtual.nome || usuarioAtual.idWhatsApp;
      const nomeG = $('usr-acao-grupo').selectedOptions[0]?.text || jid;
      confirmarAcaoUsuario(
        'Correção de saldo em Prata',
        'Remover ' + formatNum(valor) + ' de Prata de ' + nomeU + ' em "' + nomeG + '"?',
        async (alvo) => {
          try {
            const res = await fetch(API + '/admin/usuario/' + encodeURIComponent(alvo) + '/gold', {
              method: 'PATCH', headers: adminHeaders(),
              body: JSON.stringify({ idGrupo: jid, valor, operacao: 'remover', motivo })
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.error || 'Erro ao corrigir saldo em Prata.');
            toast(data.auditoriaPendente ? 'Correção executada; confira a auditoria.' : 'Correção de saldo registrada.');
            atualizarUsuarioSelecionado(alvo);
          } catch (error) { toast(error.message || 'Erro ao corrigir saldo em Prata.', 'erro'); }
        }
      );
    }

    $('btn-remover-gold').addEventListener('click', ajustarGold);

    $('btn-resetar-gold-usuario').addEventListener('click', () => {
      if (!usuarioAtual) return;
      const motivo = obterMotivoEconomia($('usr-gold-motivo'));
      if (!motivo) return;
      const nomeU = usuarioAtual.nome || usuarioAtual.idWhatsApp;
      confirmarAcaoUsuario(
        'Zerar Prata',
        `Zerar TODO o saldo em Prata de ${nomeU} em todos os grupos?`,
        async (alvo) => {
          try {
            const res = await fetch(`${API}/admin/usuario/${encodeURIComponent(alvo)}/gold/reset`, {
              method: 'DELETE', headers: adminHeaders(), body: JSON.stringify({ motivo })
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.error || 'Erro ao zerar saldo.');
            toast('✅ Saldo em Prata zerado em todos os grupos.');
            atualizarUsuarioSelecionado(alvo);
          } catch (error) {
            toast(error.message || 'Erro ao zerar saldo em Prata.', 'erro');
          }
        }
      );
    });

    $('btn-transferir-gold').addEventListener('click', async () => {
      if (!usuarioAtual) return;
      const idGrupoOrigem = $('transfer-grupo-origem').value;
      const destino       = $('transfer-destino').value.trim();
      const valor         = Number($('transfer-valor').value);

      if (!idGrupoOrigem)       { toast('Selecione o grupo de origem.', 'erro'); return; }
      if (!destino)             { toast('Digite o número/JID de destino.', 'erro'); return; }
      if (!Number.isSafeInteger(valor) || valor <= 0) { toast('Digite uma quantidade válida.', 'erro'); return; }

      const motivo = obterMotivoEconomia($('usr-gold-motivo'));
      if (!motivo) return;
      const jidDestino = destino.includes('@') ? destino : `${destino}@s.whatsapp.net`;
      const nomeOrigem = usuarioAtual.nome || usuarioAtual.idWhatsApp;
      const nomeGrupo  = $('transfer-grupo-origem').selectedOptions[0]?.text || idGrupoOrigem;

      confirmarAcaoUsuario(
        'Transferir Prata',
        `Transferir ${formatNum(valor)} de Prata de ${nomeOrigem} para ${destino} no grupo "${nomeGrupo}"?`,
        async (alvo) => {
          try {
            const res = await fetch(`${API}/admin/gold/transferir`, {
              method: 'POST',
              headers: adminHeaders(),
              body: JSON.stringify({
                idGrupo: idGrupoOrigem,
                idOrigem: alvo,
                idDestino: jidDestino,
                valor, motivo
              })
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.error || 'Erro ao transferir Prata.');
            toast(`✅ Transferência de ${formatNum(valor)} Prata concluída com sucesso.`);
            if (usuarioAtual?.idWhatsApp === alvo) {
              $('transfer-destino').value = '';
              $('transfer-valor').value = '';
            }
            atualizarUsuarioSelecionado(alvo);
          } catch (error) {
            toast(error.message || 'Erro ao transferir saldo em Prata.', 'erro');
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

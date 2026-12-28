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

    /* ===== ECONOMIA DO USUÁRIO ===== */
    async function ajustarGold(operacao) {
      if (!usuarioAtual) return;
      const jid   = $('usr-acao-grupo').value;
      const valor = parseInt($('usr-gold-valor').value, 10);

      if (!jid)             { toast('Selecione um grupo.', 'erro'); return; }
      if (!valor || valor <= 0) { toast('Digite uma quantidade válida.', 'erro'); return; }

      const nomeU = usuarioAtual.nome || usuarioAtual.idWhatsApp;
      const nomeG = $('usr-acao-grupo').selectedOptions[0]?.text || jid;

      confirmarAcaoUsuario(
        operacao === 'dar' ? 'Dar Prata' : 'Remover Prata',
        operacao === 'dar'
          ? `Dar ${formatNum(valor)} de Prata para ${nomeU} em "${nomeG}"?`
          : `Remover ${formatNum(valor)} de Prata de ${nomeU} em "${nomeG}"?`,
        async (alvo) => {
          try {
            const res = await fetch(`${API}/admin/usuario/${encodeURIComponent(alvo)}/gold`, {
              method: 'PATCH',
              headers: adminHeaders(),
              body: JSON.stringify({ idGrupo: jid, valor, operacao })
            });
            if (!res.ok) throw new Error();
            toast(`✅ Saldo em Prata ${operacao === 'dar' ? 'adicionado' : 'removido'} com sucesso.`);
            atualizarUsuarioSelecionado(alvo);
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
      confirmarAcaoUsuario(
        'Zerar Prata',
        `Zerar TODO o saldo em Prata de ${nomeU} em todos os grupos?`,
        async (alvo) => {
          try {
            const res = await fetch(`${API}/admin/usuario/${encodeURIComponent(alvo)}/gold/reset`, {
              method: 'DELETE', headers: adminHeaders()
            });
            if (!res.ok) throw new Error();
            toast('✅ Saldo em Prata zerado em todos os grupos.');
            atualizarUsuarioSelecionado(alvo);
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
                valor
              })
            });
            if (!res.ok) throw new Error();
            toast(`✅ Transferência de ${formatNum(valor)} Prata concluída com sucesso.`);
            if (usuarioAtual?.idWhatsApp === alvo) {
              $('transfer-destino').value = '';
              $('transfer-valor').value = '';
            }
            atualizarUsuarioSelecionado(alvo);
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

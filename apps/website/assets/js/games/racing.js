const API = window.TICO_API_BASE || 'https://tico-bot-ks6e.onrender.com/api';

// Odds alinhadas às probabilidades do servidor (peso / 37), com retorno teórico ~90%.
const BICHOS = [
  { idx: 0, nome: '🐎 Cavalo',    emoji: '🐎', odds: 3.70, velocidade: 9, cor: '#ffffff' },
  { idx: 1, nome: '🐅 Tigre',     emoji: '🐅', odds: 4.16, velocidade: 8, cor: '#ffffff' },
  { idx: 2, nome: '🦊 Raposa',    emoji: '🦊', odds: 4.76, velocidade: 7, cor: '#ffffff' },
  { idx: 3, nome: '🐕 Cachorro',  emoji: '🐕', odds: 5.55, velocidade: 6, cor: '#ffffff' },
  { idx: 4, nome: '🐗 Javali',    emoji: '🐗', odds: 6.66, velocidade: 5, cor: '#ffffff' },
  { idx: 5, nome: '🐢 Tartaruga', emoji: '🐢', odds: 16.65, velocidade: 2, cor: '#ffffff' },
];

const PISTA_LEN = 18;

/* ══════════════════════════════════════════════════════
   UTILS
══════════════════════════════════════════════════════ */
function $(id) { return document.getElementById(id); }

let toastTimer;
function showToast(msg, tipo = 'normal') {
  const t = $('toast');
  if (!t) return;
  t.textContent = msg;
  t.style.borderColor = tipo === 'win' ? 'var(--mint)' : tipo === 'lose' ? 'var(--red)' : 'var(--purple)';
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2800);
}

function fmtNum(n) {
  const value = Number(n);
  return Number.isFinite(value) ? Math.trunc(value).toLocaleString('pt-BR') : '—';
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replaceAll(String.fromCharCode(34), '&quot;')
    .replaceAll(String.fromCharCode(39), '&#39;');
}

function getJwt() {
  const atual = sessionStorage.getItem('piro_jwt');
  if (atual) return atual;
  const legado = localStorage.getItem('jwt');
  if (legado) {
    sessionStorage.setItem('piro_jwt', legado);
    localStorage.removeItem('jwt');
    return legado;
  }
  return null;
}

function prepararRequestId(jogo, payload) {
  const key = 'tico-game-request-' + jogo;
  const assinatura = JSON.stringify(payload);
  let pendente = null;
  try { pendente = JSON.parse(sessionStorage.getItem(key) || 'null'); } catch {}
  if (pendente?.requestId) {
    return pendente.assinatura === assinatura ? pendente.requestId : null;
  }
  if (!globalThis.crypto?.randomUUID) return null;
  const requestId = crypto.randomUUID();
  try {
    sessionStorage.setItem(key, JSON.stringify({ requestId, assinatura }));
    const salvo = JSON.parse(sessionStorage.getItem(key) || 'null');
    if (salvo?.requestId !== requestId || salvo?.assinatura !== assinatura) return null;
  } catch {
    return null;
  }
  return requestId;
}

function limparRequestId(jogo, requestId) {
  const key = 'tico-game-request-' + jogo;
  try {
    const pendente = JSON.parse(sessionStorage.getItem(key) || 'null');
    if (pendente?.requestId === requestId) sessionStorage.removeItem(key);
  } catch {}
}

async function liberarRodadaAposErro(jogo, requestId) {
  try {
    const jwt = getJwt();
    if (!jwt) throw new Error('Sessão ausente.');
    const statusResponse = await fetch(`${API}/games/request/${encodeURIComponent(requestId)}`, {
      headers: { Authorization: `Bearer ${jwt}` }
    });
    const statusRodada = await statusResponse.json();
    if (!statusResponse.ok || statusRodada.status !== 'completed' || statusRodada.httpStatus !== 500) {
      throw new Error('O servidor ainda não confirmou que a rodada foi encerrada. Ela continua bloqueada para evitar uma cobrança duplicada.');
    }

    const response = await fetch(`${API}/games/wallet/${encodeURIComponent(grupoAtual)}`, {
      headers: { Authorization: `Bearer ${jwt}` }
    });
    const data = await response.json();
    if (!response.ok || data.idGrupo !== grupoAtual) {
      throw new Error((window.TicoPublicErrorMessage?.(data?.error, 'Não foi possível atualizar o saldo.') ?? 'Não foi possível atualizar o saldo.'));
    }
    const saldo = Number(data.gold);
    if (!Number.isFinite(saldo) || saldo < 0) throw new Error('Saldo retornado é inválido.');

    saldoAtual = Math.trunc(saldo);
    const sel = $('grupo-select');
    const opt = sel?.options?.[sel.selectedIndex];
    if (opt) {
      opt.dataset.gold = String(saldoAtual);
      const nomeGrupo = opt.text.split(' — ')[0] || grupoAtual;
      opt.text = `${nomeGrupo} — ${fmtNum(saldoAtual)} 💰`;
    }
    const saldoEl = $('saldo-val');
    if (saldoEl) saldoEl.textContent = fmtNum(saldoAtual) + ' Prata';

    const liberar = window.confirm(
      `A rodada anterior retornou erro. Atualizei o saldo do grupo para ${fmtNum(saldoAtual)} Prata. Confira o saldo e o histórico antes de continuar. Deseja liberar uma nova aposta?`
    );
    if (liberar) {
      limparRequestId(jogo, requestId);
      validarAposta();
      showToast('Saldo atualizado. Nova rodada liberada.');
    } else {
      showToast('A rodada anterior continua bloqueada para evitar cobrança duplicada.', 'lose');
    }
  } catch (error) {
    console.error('[Jogo] Não foi possível confirmar o saldo após erro:', error);
    showToast('Não consegui confirmar o saldo. A rodada continua bloqueada por segurança; tente novamente quando a conexão voltar.', 'lose');
  }
}

function parseApostaInput() {
  const raw = String($('aposta-input')?.value ?? '').trim();
  if (!/^\d+$/.test(raw)) return null;
  const value = Number(raw);
  return Number.isSafeInteger(value) ? value : null;
}

/* ══════════════════════════════════════════════════════
   ESTADO
══════════════════════════════════════════════════════ */
let saldoAtual      = 0;
let grupoAtual      = null;
let correndo        = false;
let bichoEscolhido  = null;
let ultimaAposta    = null;
let sessaoCorridas  = 0;
let sessaoGanhos    = 0;
let sessaoPerdas    = 0;
let sessionHistory  = [];

/* ══════════════════════════════════════════════════════
   PISTA — RENDER
══════════════════════════════════════════════════════ */
function buildPista() {
  const pista = $('pista');
  if (!pista) return;
  pista.innerHTML = BICHOS.map((b, i) => `
    <div class="pista-linha" id="linha-${i}">
      <span class="bicho-nome-pista">${b.nome.split(' ')[1]}</span>
      <div class="trilha" id="trilha-${i}">
        <div class="trilha-fill" id="fill-${i}" style="background:${b.cor}"></div>
        <span class="bicho-icon" id="icon-${i}" style="left:0%">${b.emoji}</span>
      </div>
    </div>
  `).join('');
}

function setPosicao(idx, pct) {
  const icon = $(`icon-${idx}`);
  const fill = $(`fill-${idx}`);
  if (icon) icon.style.left  = Math.min(pct, 92) + '%';
  if (fill) fill.style.width = Math.min(pct, 92) + '%';
}

function resetPista() {
  BICHOS.forEach((_, i) => {
    setPosicao(i, 0);
    const linha = $(`linha-${i}`);
    if (linha) linha.classList.remove('linha-vencedor', 'linha-perdedor');
    const icon = $(`icon-${i}`);
    if (icon) { icon.style.filter = ''; icon.style.transform = ''; }
  });
}

function animarCorrida(vencedorIdx, escolhaIdx) {
  return new Promise(resolve => {
    const FRAMES  = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : 30;
    const DELAY   = 90;
    let   frame   = 0;

    const pos = BICHOS.map(() => 0);

    const tick = setInterval(() => {
      frame++;
      const progresso = frame / FRAMES;

      BICHOS.forEach((b, i) => {
        if (frame < FRAMES) {
          const base  = (b.velocidade / 10) * progresso * 85;
          const ruido = Math.random() * 8;
          pos[i] = Math.min(base + ruido, 88);
        } else {
          pos[i] = i === vencedorIdx ? 95 : Math.min(pos[i], 80);
        }
        setPosicao(i, pos[i]);
      });

      if (frame >= FRAMES) {
        clearInterval(tick);

        BICHOS.forEach((_, i) => {
          const linha = $(`linha-${i}`);
          const icon  = $(`icon-${i}`);
          if (i === vencedorIdx) {
            if (linha) linha.classList.add('linha-vencedor');
            if (icon)  icon.style.transform = 'scale(1.3)';
          } else {
            if (linha) linha.classList.add('linha-perdedor');
          }
        });

        resolve();
      }
    }, DELAY);
  });
}

/* ══════════════════════════════════════════════════════
   SELEÇÃO DE BICHO
══════════════════════════════════════════════════════ */
function buildBichosGrid() {
  const grid = $('bichos-grid');
  if (!grid) return;

  grid.innerHTML = BICHOS.map(b => {
    const raridade = b.odds >= 8 ? 'lendario' : b.odds >= 4 ? 'raro' : b.odds >= 3 ? 'incomum' : 'comum';
    const rarLabel = b.odds >= 8 ? 'lendário' : b.odds >= 4 ? 'azarão' : b.odds >= 3 ? 'incomum' : 'favorito';
    return `
      <button class="bicho-card" data-idx="${b.idx}">
        <span class="bicho-card-check">✓</span>
        <div class="bicho-emoji">${b.emoji}</div>
        <div class="bicho-info">
          <span class="bicho-card-nome">${b.nome.replace(/^\S+\s/, '')}</span>
          <span class="odds-badge odds-${raridade}">${b.odds}x</span>
        </div>
        <span class="rarity-label rarity-${raridade}">${rarLabel}</span>
      </button>
    `;
  }).join('');
}

function validarAposta() {
  document.querySelectorAll('#grupo-select, #aposta-input, .quick-bet, .bicho-card').forEach(control => { control.disabled = correndo; });
  const aposta = parseApostaInput();
  const valid = Boolean(grupoAtual) && bichoEscolhido !== null && !correndo
    && aposta !== null && aposta >= 10 && aposta <= 100_000 && aposta <= saldoAtual;
  const btn = $('btn-correr');
  if (btn) btn.disabled = !valid;
  return valid;
}

function selecionarBicho(idx) {
  if (correndo) return;
  bichoEscolhido = idx;

  document.querySelectorAll('.bicho-card').forEach(c => {
    c.classList.toggle('selected', parseInt(c.dataset.idx) === idx);
  });

  validarAposta();

  const pill = $('status-pill');
  if (pill) {
    pill.className   = 'status-pill';
    pill.textContent = `${BICHOS[idx].emoji} selecionado`;
  }

  $('corrida-status').textContent = `${BICHOS[idx].emoji} ${BICHOS[idx].nome} selecionado! Defina a aposta e aposte.`;
  $('corrida-status').className   = 'corrida-status';
}

/* ══════════════════════════════════════════════════════
   TABELA DE ODDS
══════════════════════════════════════════════════════ */
function setOddsVisibility(visible) {
  const oddsCard = $('odds-card');
  const toggle = $('btn-toggle-odds');
  if (!oddsCard || !toggle) return;

  oddsCard.style.display = visible ? 'block' : 'none';
  toggle.setAttribute('aria-expanded', String(visible));
  toggle.innerHTML = visible
    ? 'Ocultar tabela de odds ' + TicoIcons.svg('chevron-down')
    : TicoIcons.svg('chart-column') + ' Mostrar tabela de odds ' + TicoIcons.svg('chevron-down');
}

function buildOddsTable() {
  const wrap = $('odds-rows');
  if (!wrap) return;
  wrap.innerHTML = BICHOS.map(b => {
    const pct = Math.round((b.velocidade / 9) * 100);
    return `
      <div class="odds-row">
        <span class="odds-emoji">${b.emoji}</span>
        <span class="odds-nome">${b.nome.replace(/^\S+\s/, '')}</span>
        <div class="odds-bar-wrap">
          <div class="odds-bar" style="width:${pct}%;background:${b.cor}"></div>
        </div>
        <span class="odds-mult">${b.odds}x</span>
      </div>
    `;
  }).join('');
}

/* ══════════════════════════════════════════════════════
   RESULTADO
══════════════════════════════════════════════════════ */
function mostrarResultado(data) {
  const { vencedorIdx, escolhaIdx, ganhou, premio, lucroLiq, aposta, saldoFinal } = data;
  const vencedor = BICHOS[vencedorIdx];
  const escolha  = BICHOS[escolhaIdx];
  const sinal    = lucroLiq >= 0 ? '+' : '';

  const pill = $('status-pill');
  if (pill) {
    pill.className   = 'status-pill ' + (ganhou ? 'pill-win' : 'pill-lose');
    pill.textContent = ganhou ? 'vitória! 🎉' : 'derrota 😢';
  }

  const titleEl = $('result-title');
  titleEl.className = 'corrida-result-title ' + (ganhou ? 'win' : 'lose');
  titleEl.textContent = ganhou
    ? `🎉 Vitória! ${vencedor.emoji} ${vencedor.nome.replace(/^\S+\s/, '')} venceu! (${escolha.odds}x)`
    : `❌ Derrota! ${vencedor.emoji} ${vencedor.nome.replace(/^\S+\s/, '')} venceu.`;

  $('result-aposta').textContent = fmtNum(aposta) + ' Prata';
  $('result-odds').textContent   = escolha.odds + 'x';
  $('result-premio').textContent = premio > 0 ? '+' + fmtNum(premio) + ' Prata' : '—';
  $('result-saldo').textContent  = fmtNum(saldoFinal) + ' Prata';

  const premioWrap = $('result-premio-wrap');
  premioWrap.className = 'corrida-result-item ' + (premio > 0 ? 'mint-val' : 'red-val');

  const resultEl = $('corrida-result');
  resultEl.classList.remove('result-win', 'result-lose');
  resultEl.classList.add('show', ganhou ? 'result-win' : 'result-lose');

  const statusEl = $('corrida-status');
  statusEl.textContent = ganhou
    ? `${sinal}${fmtNum(lucroLiq)} Prata 🎉`
    : `-${fmtNum(aposta)} Prata 😢`;
  statusEl.className = 'corrida-status ' + (ganhou ? 'win' : 'lose');

  saldoAtual = saldoFinal;
  $('saldo-val').textContent = fmtNum(saldoFinal) + ' Prata';

  const sel = $('grupo-select');
  if (sel.selectedIndex >= 0) {
    sel.options[sel.selectedIndex].dataset.gold = saldoFinal;
    sel.options[sel.selectedIndex].text =
      sel.options[sel.selectedIndex].text.replace(/— [\d.,]+ 💰/, `— ${fmtNum(saldoFinal)} 💰`);
  }

  addHistory(data);
  atualizarSessao(lucroLiq, aposta);

  tocarSom(ganhou ? 'vitoria' : 'derrota');
}

/* ══════════════════════════════════════════════════════
   HISTÓRICO
══════════════════════════════════════════════════════ */
function addHistory(data) {
  const { vencedorIdx, escolhaIdx, lucroLiq, aposta } = data;
  sessionHistory.unshift({
    vencedor: BICHOS[vencedorIdx].emoji,
    escolha:  BICHOS[escolhaIdx].emoji,
    lucroLiq,
    aposta,
  });
  if (sessionHistory.length > 20) sessionHistory.pop();

  const list = $('history-list');
  if (!list) return;

  list.innerHTML = sessionHistory.map(h => `
    <div class="history-item">
      <span class="history-symbols">Aposta: ${h.escolha} · Venceu: ${h.vencedor}</span>
      <span class="history-val ${h.lucroLiq >= 0 ? 'pos' : 'neg'}">
        ${h.lucroLiq >= 0 ? '+' : ''}${fmtNum(h.lucroLiq)} Prata
      </span>
    </div>
  `).join('');
}

/* ══════════════════════════════════════════════════════
   SESSÃO
══════════════════════════════════════════════════════ */
function atualizarSessao(lucroLiq, aposta) {
  sessaoCorridas++;
  if (lucroLiq > 0) sessaoGanhos += lucroLiq;
  else              sessaoPerdas += aposta;

  $('session-stats').style.display = 'grid';
  $('stat-corridas-val').textContent = sessaoCorridas;
  $('stat-ganhos-val').textContent   = fmtNum(sessaoGanhos) + ' Prata';
  $('stat-perdas-val').textContent   = fmtNum(sessaoPerdas) + ' Prata';

  ultimaAposta = aposta;
  const btnRepeat = $('btn-repeat');
  if (btnRepeat) {
    btnRepeat.style.display = 'inline-flex';
    btnRepeat.innerHTML = TicoIcons.svg('repeat') + ' ' + fmtNum(aposta);
  }
}

/* ══════════════════════════════════════════════════════
   SOM
══════════════════════════════════════════════════════ */
let _audioCtx = null;
function getAudioCtx() {
  if (!_audioCtx) _audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  return _audioCtx;
}

function tocarSom(tipo) {
  try {
    const ctx = getAudioCtx();
    if (tipo === 'vitoria') {
      const notas = [523, 659, 784, 1047, 1319];
      notas.forEach((freq, i) => {
        const osc  = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.connect(gain); gain.connect(ctx.destination);
        osc.frequency.value = freq;
        osc.type = 'triangle';
        const t = ctx.currentTime + i * 0.1;
        gain.gain.setValueAtTime(0.18, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
        osc.start(t); osc.stop(t + 0.22);
      });
    } else {
      const osc  = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain); gain.connect(ctx.destination);
      osc.frequency.value = 140;
      osc.type = 'sawtooth';
      gain.gain.setValueAtTime(0.1, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.3);
      osc.start(); osc.stop(ctx.currentTime + 0.3);
    }
  } catch {}
}

/* ══════════════════════════════════════════════════════
   APOSTAR
══════════════════════════════════════════════════════ */
async function apostar() {
  if (correndo || !grupoAtual) return;

  const jwt    = getJwt();
  if (!jwt) {
    showToast('Sessão expirada. Faça login novamente.', 'lose');
    setTimeout(() => { window.location.href = '../perfil.html'; }, 1500);
    return;
  }

  // Aceita somente inteiros positivos, sem truncar decimais ou texto anexado.
  const aposta = parseApostaInput();

  // Sanitiza bicho: só aceita índices válidos do array BICHOS
  const escolha = Number.isInteger(bichoEscolhido) && bichoEscolhido >= 0 && bichoEscolhido < BICHOS.length
    ? bichoEscolhido
    : null;

  const hint = $('aposta-hint');
  const inp  = $('aposta-input');

  if (escolha === null) { showToast('Escolha um bicho antes de apostar!'); return; }
  if (aposta < 10)      { hint.textContent = 'Mínimo: 10 Prata'; inp.classList.add('err'); return; }
  if (aposta > saldoAtual) { hint.textContent = 'Saldo insuficiente'; inp.classList.add('err'); return; }
  if (aposta > 100_000) { hint.textContent = 'Máximo: 100.000 Prata'; inp.classList.add('err'); return; }
  hint.textContent = ''; inp.classList.remove('err');

  const payloadAposta = { idGrupo: grupoAtual, escolha, aposta };
  const requestId = prepararRequestId('corrida', payloadAposta);
  if (!requestId) {
    showToast('Existe uma rodada anterior sem confirmação. Use os mesmos dados para consultar o resultado.', 'lose');
    return;
  }

  correndo = true;
  validarAposta();
  const btnCorrer = $('btn-correr');
  btnCorrer.disabled    = true;
  btnCorrer.textContent = '⏳ Correndo…';

  const pill = $('status-pill');
  if (pill) { pill.className = 'status-pill pill-running'; pill.textContent = 'largaram! 🚀'; }

  $('corrida-result').classList.remove('show', 'result-win', 'result-lose');
  $('corrida-status').textContent = 'Largaram! 🚀';
  $('corrida-status').className   = 'corrida-status';

  resetPista();

  let res;
  try {
    [res] = await Promise.all([
      fetch(`${API}/corrida/apostar`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${jwt}` },
        body: JSON.stringify({ ...payloadAposta, requestId }),
      }).then(async response => {
        let data = {};
        try { data = await response.json(); } catch {}
        return { ok: response.ok, status: response.status, data };
      }),
      new Promise(resolve => setTimeout(resolve, 500)),
    ]);
  } catch (error) {
    correndo = false;
    $('status-pill').textContent = 'erro';
    $('corrida-status').textContent = 'A rodada não foi confirmada. Confira a mensagem e tente novamente com os mesmos dados.';
    btnCorrer.innerHTML = TicoIcons.svg('flag') + ' Apostar';
    showToast('Falha de conexão. Confira o saldo antes de apostar de novo.', 'lose');
    validarAposta();
    console.error('[Corrida] Falha na requisição:', error);
    return;
  }

  if (!res.ok) {
    correndo = false;
    $('status-pill').textContent = 'erro';
    $('corrida-status').textContent = 'A rodada não foi confirmada. Confira a mensagem e tente novamente com os mesmos dados.';
    btnCorrer.innerHTML = TicoIcons.svg('flag') + ' Apostar';
    if (res.status === 500) {
      showToast((window.TicoPublicErrorMessage?.(res.data?.error, 'O servidor encontrou um erro. Vou conferir o saldo antes de liberar outra rodada.') ?? 'O servidor encontrou um erro. Vou conferir o saldo antes de liberar outra rodada.'), 'lose');
      await liberarRodadaAposErro('corrida', requestId);
      validarAposta();
      return;
    }
    if (res.status !== 409) limparRequestId('corrida', requestId);
    if (res.status === 401) {
      if (sessionStorage.getItem('piro_jwt') === jwt) {
        sessionStorage.removeItem('piro_jwt');
        window.dispatchEvent(new Event('tico-auth-session-changed'));
      }
      localStorage.removeItem('jwt');
      showToast('Sessão expirada. Faça login novamente.', 'lose');
      setTimeout(() => { if (!sessionStorage.getItem('piro_jwt')) window.location.href = '../perfil.html'; }, 2000);
    } else {
      showToast((window.TicoPublicErrorMessage?.(res.data?.error, 'Erro ao apostar!') ?? 'Erro ao apostar!'), 'lose');
    }
    validarAposta();
    return;
  }

  const apiData = res.data;
  if (!apiData || !Number.isInteger(apiData.vencedorIdx)
      || apiData.vencedorIdx < 0 || apiData.vencedorIdx >= BICHOS.length
      || !Number.isFinite(Number(apiData.saldoFinal))
      || !Number.isFinite(Number(apiData.lucroLiq))) {
    correndo = false;
    $('status-pill').textContent = 'erro';
    $('corrida-status').textContent = 'A rodada não foi confirmada. Confira a mensagem e tente novamente com os mesmos dados.';
    btnCorrer.innerHTML = TicoIcons.svg('flag') + ' Apostar';
    showToast('Resposta inesperada do servidor. Confira o saldo antes de tentar novamente.', 'lose');
    validarAposta();
    return;
  }

  limparRequestId('corrida', requestId);

  try {
    await animarCorrida(apiData.vencedorIdx, escolha);
    mostrarResultado({ ...apiData, escolhaIdx: escolha });
  } catch (error) {
    console.error('[Corrida] Erro ao exibir o resultado:', error);
    showToast('A aposta foi processada, mas a animação falhou. Confira o saldo.', 'lose');
  }

  correndo = false;
  btnCorrer.innerHTML = TicoIcons.svg('flag') + ' Apostar';
  validarAposta();

  showToast(
    apiData.ganhou
      ? `+${fmtNum(apiData.lucroLiq)} Prata! 🎉`
      : `-${fmtNum(apiData.aposta)} Prata 😢`,
    apiData.ganhou ? 'win' : 'lose'
  );
}

/* ══════════════════════════════════════════════════════
   AUTH
══════════════════════════════════════════════════════ */
function checkAuth() {
  const jwt = getJwt();
  if (!jwt) {
    $('login-gate').style.display   = 'block';
    $('corrida-area').style.display = 'none';
    return false;
  }
  $('login-gate').style.display   = 'none';
  $('corrida-area').style.display = 'block';
  return true;
}

/* ══════════════════════════════════════════════════════
   GRUPOS
══════════════════════════════════════════════════════ */
async function carregarGrupos() {
  $('retry-groups').hidden = true;
  const jwt = getJwt();
  const sel = $('grupo-select');
  if (!sel) return;
  try {
    const res  = await fetch(`${API}/user/grupos`, { headers: { Authorization: `Bearer ${jwt}` } });
    const data = await res.json();
    if (!res.ok) throw new Error((window.TicoPublicErrorMessage?.(data.error, 'Não foi possível consultar seus grupos.') ?? 'Não foi possível consultar seus grupos.'));
    if (!data.grupos?.length) {
      sel.innerHTML = '<option value="">Nenhum grupo encontrado</option>';
      return [];
    }
    const grupos = data.grupos
      .sort((a, b) => (Number(b.gold) || 0) - (Number(a.gold) || 0));
    sel.innerHTML =
      '<option value="">Selecione um grupo…</option>' +
      grupos
        .map(g => {
          const jid = typeof g.jid === 'string' ? g.jid : '';
          const gold = Number.isSafeInteger(Number(g.gold)) && Number(g.gold) >= 0 ? Number(g.gold) : 0;
          return `<option value="${escapeHtml(jid)}" data-gold="${gold}">${escapeHtml(g.nome || jid)} — ${fmtNum(gold)} 💰</option>`;
        })
        .join('');
    return grupos;
  } catch {
    $('retry-groups').hidden = false;
    showToast('Não foi possível carregar os grupos. Tente novamente.', 'lose');
    sel.innerHTML = '<option value="">Erro ao carregar grupos</option>';
    return [];
  }
}

function onGrupoChange() {
  if (correndo) return;
  const sel    = $('grupo-select');
  const opt    = sel.options[sel.selectedIndex];
  grupoAtual   = sel.value || null;
  saldoAtual   = grupoAtual ? parseInt(opt.dataset.gold || '0', 10) : 0;

  const show = !!grupoAtual;

  $('saldo-chip').style.display     = show ? 'flex' : 'none';
  $('corrida-card').style.display   = show ? 'block' : 'none';
  if (!show) setOddsVisibility(false);
  $('history-card').style.display   = show ? 'block' : 'none';

  if (show) {
    sessaoCorridas = 0; sessaoGanhos = 0; sessaoPerdas = 0; ultimaAposta = null;
    bichoEscolhido = null;
    $('session-stats').style.display = 'none';
    const btnRepeat = $('btn-repeat');
    if (btnRepeat) btnRepeat.style.display = 'none';

    $('saldo-val').textContent = fmtNum(saldoAtual) + ' Prata';
    $('btn-correr').disabled   = true;
    $('corrida-status').textContent = 'Escolha um bicho e aposte para começar!';
    $('corrida-status').className   = 'corrida-status';
    $('corrida-result').classList.remove('show', 'result-win', 'result-lose');

    const pill = $('status-pill');
    if (pill) { pill.className = 'status-pill'; pill.textContent = 'aguardando'; }

    document.querySelectorAll('.bicho-card').forEach(c => c.classList.remove('selected'));
    resetPista();
  } else {
    bichoEscolhido = null;
    document.querySelectorAll('.bicho-card').forEach(c => c.classList.remove('selected'));
    $('corrida-status').textContent = 'Selecione um grupo para jogar.';
    $('corrida-result').classList.remove('show', 'result-win', 'result-lose');
    resetPista();
  }
  validarAposta();
}

/* ══════════════════════════════════════════════════════
   EVENTOS
══════════════════════════════════════════════════════ */
$('grupo-select')?.addEventListener('change', onGrupoChange);
$('btn-toggle-odds')?.addEventListener('click', () => {
  const oddsCard = $('odds-card');
  setOddsVisibility(oddsCard?.style.display === 'none');
});
$('btn-correr')?.addEventListener('click', apostar);
$('aposta-input')?.addEventListener('keydown', e => { if (e.key === 'Enter') apostar(); });
$('aposta-input')?.addEventListener('input', () => {
  $('aposta-hint').textContent = '';
  $('aposta-input').classList.remove('err');
  const v = parseApostaInput();
  validarAposta();
  document.querySelectorAll('.quick-bet').forEach(b => {
    const bv = parseInt(b.dataset.val, 10);
    b.classList.toggle('active', bv === v);
  });
});

document.addEventListener('click', e => {
  const card = e.target.closest('.bicho-card');
  if (card) {
    const idx = parseInt(card.dataset.idx, 10);
    if (Number.isInteger(idx) && idx >= 0 && idx < BICHOS.length) {
      selecionarBicho(idx);
    }
  }
});

document.querySelectorAll('.quick-bet').forEach(btn => {
  btn.addEventListener('click', () => {
    if (correndo) return;
    const val   = btn.dataset.val;
    const input = $('aposta-input');
    if (!input) return;
    if (val === 'max') {
      input.value = Math.max(0, Math.floor(saldoAtual));
    } else if (val === 'repeat' && ultimaAposta) {
      input.value = Math.min(Math.abs(Math.floor(ultimaAposta)), saldoAtual);
    } else {
      const v = parseInt(val, 10);
      if (Number.isFinite(v) && v > 0) input.value = Math.min(v, saldoAtual);
    }
    $('aposta-hint').textContent = '';
    $('aposta-input').classList.remove('err');
    document.querySelectorAll('.quick-bet').forEach(b => b.classList.toggle('active', b === btn));
    validarAposta();
  });
});

/* ══════════════════════════════════════════════════════
   INIT
══════════════════════════════════════════════════════ */
async function init() {
  buildPista();
  buildBichosGrid();
  buildOddsTable();

  const params     = new URLSearchParams(window.location.search);
  const tokenParam = params.get('token');
  if (tokenParam) {
    try {
      const res  = await fetch(`${API}/auth/token`, {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({ token: tokenParam }),
      });
      const data = await res.json();
      if (res.ok && data.jwt) {
        sessionStorage.setItem('piro_jwt', data.jwt);
        localStorage.removeItem('jwt');
        history.replaceState(null, '', 'corrida.html');
      }
    } catch {}
  }

  if (!checkAuth()) return;
  const grupos = await carregarGrupos();
  const picker = $('group-picker-fields');
  const emptyState = $('group-selector-empty');
  if (picker) picker.hidden = grupos.length <= 1;
  if (emptyState) emptyState.hidden = grupos.length !== 0 || !$('retry-groups').hidden;

  if (grupos.length === 1) {
    $('grupo-select').selectedIndex = 1;
    window.TicoCustomSelects?.refresh($('grupo-select'));
    onGrupoChange();
  }
}
$('retry-groups')?.addEventListener('click', init);
init();

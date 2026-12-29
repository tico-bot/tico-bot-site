const API = window.TICO_API_BASE || 'https://tico-bot-ks6e.onrender.com/api';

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


const SIMBOLOS = [
  { emoji: '💎', tres: 50, dois: 5   },
  { emoji: '7️⃣',  tres: 25, dois: 3   },
  { emoji: '🔔', tres: 15, dois: 2   },
  { emoji: '🍇', tres: 10, dois: 1.5 },
  { emoji: '🍉', tres: 8,  dois: 1.5 },
  { emoji: '🍋', tres: 6,  dois: 1.2 },
  { emoji: '🍒', tres: 4,  dois: 1.2 },
];

const RARIDADE = {
  '💎': { tres: { label: 'lendário', cls: 'rarity-lendario' }, dois: { label: 'épico',  cls: 'rarity-epico'  } },
  '7️⃣':  { tres: { label: 'épico',   cls: 'rarity-epico'   }, dois: { label: 'raro',   cls: 'rarity-raro'   } },
  '🔔': { tres: { label: 'raro',    cls: 'rarity-raro'    }, dois: { label: 'raro',   cls: 'rarity-raro'   } },
  '🍇': { tres: { label: 'incomum', cls: 'rarity-incomum' }, dois: { label: 'comum',  cls: 'rarity-comum'  } },
  '🍉': { tres: { label: 'incomum', cls: 'rarity-incomum' }, dois: { label: 'comum',  cls: 'rarity-comum'  } },
  '🍋': { tres: { label: 'comum',   cls: 'rarity-comum'   }, dois: { label: 'comum',  cls: 'rarity-comum'  } },
  '🍒': { tres: { label: 'comum',   cls: 'rarity-comum'   }, dois: { label: 'comum',  cls: 'rarity-comum'  } },
};

function setPaytableVisibility(visible) {
  const paytable = $('paytable');
  const toggle = $('btn-toggle-paytable');
  if (!paytable || !toggle) return;

  paytable.style.display = visible ? 'block' : 'none';
  toggle.setAttribute('aria-expanded', String(visible));
  toggle.innerHTML = visible
    ? 'Ocultar tabela de prêmios ' + TicoIcons.svg('chevron-down')
    : TicoIcons.svg('trophy') + ' Mostrar tabela de prêmios ' + TicoIcons.svg('chevron-down');
}

function buildPaytable() {
  const wrap = $('paytable-rows');
  if (!wrap) return;
  wrap.innerHTML = SIMBOLOS.map(s => {
    const rTres = RARIDADE[s.emoji]?.tres ?? { label: 'comum', cls: 'rarity-comum' };
    const rDois = RARIDADE[s.emoji]?.dois ?? { label: 'comum', cls: 'rarity-comum' };
    const isJackpot = s.tres >= 15;
    return `
      <div class="paytable-row${isJackpot ? ' jackpot-row' : ''}">
        <span class="paytable-symbols">${s.emoji}${s.emoji}${s.emoji}</span>
        <span class="paytable-mult">
          <span class="rarity-badge ${rTres.cls}">${rTres.label}</span>
          <strong>${s.tres}x</strong>
        </span>
      </div>
      <div class="paytable-row">
        <span class="paytable-symbols">${s.emoji}${s.emoji}✦</span>
        <span class="paytable-mult">
          <span class="rarity-badge ${rDois.cls}">${rDois.label}</span>
          <strong>${s.dois}x</strong>
        </span>
      </div>
    `;
  }).join('');
}

/* ══════════════════════════════════════════════════════
   ESTADO
══════════════════════════════════════════════════════ */
let saldoAtual   = 0;
let grupoAtual   = null;
let spinning     = false;
let sessionHistory = [];

let ultimaAposta  = null;
let sessaoRodadas = 0;
let sessaoGanhos  = 0;
let sessaoPerdas  = 0;

function atualizarSessao(lucroLiq, aposta) {
  sessaoRodadas++;
  if (lucroLiq > 0) sessaoGanhos += lucroLiq;
  else              sessaoPerdas += aposta;

  $('session-stats').style.display = 'grid';
  $('stat-rodadas-val').textContent = sessaoRodadas;
  $('stat-ganhos-val').textContent  = fmtNum(sessaoGanhos) + ' Prata';
  $('stat-perdas-val').textContent  = fmtNum(sessaoPerdas) + ' Prata';

  ultimaAposta = aposta;
  const btnRepeat = $('btn-repeat');
  if (btnRepeat) {
    btnRepeat.style.display = 'inline-flex';
    btnRepeat.dataset.val   = 'repeat';
    btnRepeat.innerHTML = TicoIcons.svg('repeat') + ' ' + fmtNum(aposta);
  }
}

/* ══════════════════════════════════════════════════════
   AUTH
══════════════════════════════════════════════════════ */
function checkAuth() {
  const jwt = getJwt();

  if (!jwt) {
    $('login-gate').style.display   = 'block';
    $('cassino-area').style.display = 'none';
    return false;
  }
  $('login-gate').style.display   = 'none';
  $('cassino-area').style.display = 'block';
  return true;
}

/* ══════════════════════════════════════════════════════
   CARREGAR GRUPOS DO USUÁRIO
══════════════════════════════════════════════════════ */
async function carregarGrupos() {
  const jwt = getJwt();
  const sel = $('grupo-select');
  if (!sel) return;

  try {
    const res  = await fetch(`${API}/user/grupos`, {
      headers: { Authorization: `Bearer ${jwt}` },
    });
    const data = await res.json();

    if (!res.ok || !data.grupos?.length) {
      sel.innerHTML = '<option value="">Nenhum grupo encontrado</option>';
      return [];
    }

    const grupos = data.grupos.sort((a, b) => (Number(b.gold) || 0) - (Number(a.gold) || 0));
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
    sel.innerHTML = '<option value="">Erro ao carregar grupos</option>';
    return [];
  }
}

/* ══════════════════════════════════════════════════════
   VALIDAÇÃO DA APOSTA
══════════════════════════════════════════════════════ */
function parseApostaInput() {
  const raw = String($('aposta-input')?.value ?? '').trim();
  if (!/^\d+$/.test(raw)) return null;
  const value = Number(raw);
  return Number.isSafeInteger(value) ? value : null;
}

function validarAposta() {
  const value = parseApostaInput();
  const valid = Boolean(grupoAtual) && !spinning && value !== null
    && value >= 10 && value <= 100_000 && value <= saldoAtual;
  const btn = $('btn-spin');
  if (btn) btn.disabled = !valid;
  return valid;
}

/* ══════════════════════════════════════════════════════
   SELECIONAR GRUPO
══════════════════════════════════════════════════════ */
function onGrupoChange() {
  const sel    = $('grupo-select');
  const opt    = sel.options[sel.selectedIndex];
  grupoAtual   = sel.value || null;
  saldoAtual   = grupoAtual ? parseInt(opt.dataset.gold || '0', 10) : 0;

  const saldoChip  = $('saldo-chip');
  const slotMachine = $('slot-machine');
  const histCard   = $('history-card');
  const btnSpin    = $('btn-spin');

  if (grupoAtual) {
    sessaoRodadas = 0; sessaoGanhos = 0; sessaoPerdas = 0; ultimaAposta = null;
    $('session-stats').style.display = 'none';
    const btnRepeat = $('btn-repeat');
    if (btnRepeat) btnRepeat.style.display = 'none';

    saldoChip.style.display   = 'flex';
    slotMachine.style.display = 'block';
    histCard.style.display    = 'block';
    $('saldo-val').textContent = fmtNum(saldoAtual) + ' Prata';
    sessionHistory = [];
    $('history-list').replaceChildren();
    validarAposta();
    $('slot-status').textContent = 'Defina sua aposta e gire!';
    $('slot-status').className   = 'slot-status';
  } else {
    saldoChip.style.display   = 'none';
    slotMachine.style.display = 'none';
    setPaytableVisibility(false);
    histCard.style.display    = 'none';
    btnSpin.disabled = true;
  }
}

/* ══════════════════════════════════════════════════════
   ANIMAÇÃO DOS ROLOS
══════════════════════════════════════════════════════ */
const SPIN_SYMBOLS = ['💎','7️⃣','🔔','🍇','🍉','🍋','🍒','🎰','⭐','🃏'];

function randomSymbol() {
  return SPIN_SYMBOLS[Math.floor(Math.random() * SPIN_SYMBOLS.length)];
}

/* Gira um rolo visualmente durante `duration` ms, depois para em `finalEmoji` */
function animateReel(reelId, finalEmoji, duration) {
  return new Promise(resolve => {
    const reel      = $(reelId);
    const inner = $('reel-inner-' + reelId.split('-').pop());
    if (!reel || !inner) { resolve(); return; }

    reel.classList.add('spinning');
    reel.classList.remove('stopped-win', 'stopped-lose');

    const intervalMs = 80;
    const steps      = Math.floor(duration / intervalMs);
    let   count      = 0;

    const tick = setInterval(() => {
      inner.innerHTML = `<div class="reel-symbol">${randomSymbol()}</div>`;
      count++;
      if (count >= steps) {
        clearInterval(tick);
        inner.innerHTML = `<div class="reel-symbol">${finalEmoji}</div>`;
        reel.classList.remove('spinning');
        resolve();
      }
    }, intervalMs);
  });
}

/* Para os 3 rolos em sequência com delay entre eles */
async function animateAllReels(r1, r2, r3) {
  await Promise.all([
    animateReel('reel-0', r1, 900),
    new Promise(resolve => setTimeout(async () => {
      await animateReel('reel-1', r2, 900);
      resolve();
    }, 500)),
    new Promise(resolve => setTimeout(async () => {
      await animateReel('reel-2', r3, 900);
      resolve();
    }, 1100)),
  ]);
}

/* ══════════════════════════════════════════════════════
   MOSTRAR RESULTADO
══════════════════════════════════════════════════════ */
function mostrarResultado(data) {
  const [r1, r2, r3] = data.resultado;
  const { tipo, mult, premio, lucroLiq, aposta, saldoFinal } = data;

  /* Cor e texto do título */
  const isJackpot = tipo === 'jackpot_lendario' || tipo === 'jackpot';
  const isWin     = lucroLiq > 0;

  const titleEl = $('result-title');
  titleEl.className = 'slot-result-title ' + (isJackpot ? 'jackpot' : isWin ? 'win' : 'lose');

  const labels = {
    jackpot_lendario: `🌟 JACKPOT LENDÁRIO! ${mult}x`,
    jackpot:          `🎉 JACKPOT! ${mult}x`,
    tres_iguais:      `✨ TRÊS IGUAIS! ${mult}x`,
    dois_iguais:      `💫 PAR! ${mult}x`,
    derrota:          `❌ Perdeu! O cassino agradece 🏦`,
  };
  titleEl.textContent = labels[tipo] || '—';

  $('result-aposta').textContent  = fmtNum(aposta) + ' Prata';
  $('result-mult').textContent    = mult > 0 ? mult + 'x' : '—';
  $('result-premio').textContent  = premio > 0 ? '+' + fmtNum(premio) + ' Prata' : '—';
  $('result-saldo').textContent   = fmtNum(saldoFinal) + ' Prata';

  /* Cor do prêmio */
  const premioWrap = $('result-premio-wrap');
  premioWrap.className = 'slot-result-item ' + (premio > 0 ? 'mint-val' : 'red-val');

  $('slot-result').classList.add('show');

  /* Status */
  const statusEl = $('slot-status');
  statusEl.textContent = isWin
    ? `+${fmtNum(lucroLiq)} Prata 🎉`
    : `-${fmtNum(aposta)} Prata 😢`;
  statusEl.className = 'slot-status ' + (isWin ? 'win' : 'lose');

  /* Rolos — cor de borda */
  for (let i = 0; i < 3; i++) {
    const r = $('reel-' + i);
    r.classList.toggle('stopped-win',  isWin);
    r.classList.toggle('stopped-lose', !isWin);
  }

  /* Linha de resultado */
  $('reels-wrap').classList.toggle('show-line', isWin);

  /* Atualiza saldo exibido */
  saldoAtual = saldoFinal;
  $('saldo-val').textContent = fmtNum(saldoFinal) + ' Prata';

  /* Atualiza option do select */
  const sel = $('grupo-select');
  if (sel.selectedIndex >= 0) {
    sel.options[sel.selectedIndex].dataset.gold = saldoFinal;
    sel.options[sel.selectedIndex].text =
      sel.options[sel.selectedIndex].text.replace(/— [\d.,]+ 💰/, `— ${fmtNum(saldoFinal)} 💰`);
  }

  /* Histórico */
  addHistory(r1, r2, r3, lucroLiq);

  /* Som */
  const tipoSom = isJackpot ? 'jackpot' : isWin ? 'moeda' : 'derrota';
  tocarSom(tipoSom);

  /* Shake na máquina em vitória */
  if (isWin) {
    const sm = $('slot-machine');
    sm.classList.remove('shake');
    void sm.offsetWidth;
    sm.classList.add('shake');
    setTimeout(() => sm.classList.remove('shake'), 500);
  }

  /* Atualiza contador de sessão */
  atualizarSessao(lucroLiq, aposta);

  /* Confete no jackpot */
  if (isJackpot) dispararConfete();
}

/* ══════════════════════════════════════════════════════
   HISTÓRICO DA SESSÃO
══════════════════════════════════════════════════════ */
function addHistory(r1, r2, r3, lucroLiq) {
  sessionHistory.unshift({ r1, r2, r3, lucroLiq });
  if (sessionHistory.length > 20) sessionHistory.pop();

  const list = $('history-list');
  if (!list) return;

  list.innerHTML = sessionHistory.map(h => `
    <div class="history-item">
      <span class="history-symbols">${h.r1} ${h.r2} ${h.r3}</span>
      <span class="history-val ${h.lucroLiq >= 0 ? 'pos' : 'neg'}">
        ${h.lucroLiq >= 0 ? '+' : ''}${fmtNum(h.lucroLiq)} Prata
      </span>
    </div>
  `).join('');
}

/* ══════════════════════════════════════════════════════
   GIRAR
══════════════════════════════════════════════════════ */

let _audioCtx = null;
function getAudioCtx() {
  if (!_audioCtx) _audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  return _audioCtx;
}

function tocarSom(tipo) {
  try {
    const ctx = getAudioCtx();
    if (tipo === 'moeda') {
      const notas = [523, 659, 784, 1047];
      notas.forEach((freq, i) => {
        const osc  = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.connect(gain); gain.connect(ctx.destination);
        osc.frequency.value = freq;
        osc.type = 'sine';
        const t = ctx.currentTime + i * 0.08;
        gain.gain.setValueAtTime(0.18, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
        osc.start(t); osc.stop(t + 0.18);
      });
    } else if (tipo === 'jackpot') {
      const notas = [523, 659, 784, 1047, 1319, 1047, 1319];
      notas.forEach((freq, i) => {
        const osc  = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.connect(gain); gain.connect(ctx.destination);
        osc.frequency.value = freq;
        osc.type = 'triangle';
        const t = ctx.currentTime + i * 0.1;
        gain.gain.setValueAtTime(0.22, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
        osc.start(t); osc.stop(t + 0.25);
      });
    } else {
      const osc  = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain); gain.connect(ctx.destination);
      osc.frequency.value = 150;
      osc.type = 'sawtooth';
      gain.gain.setValueAtTime(0.12, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.3);
      osc.start(); osc.stop(ctx.currentTime + 0.3);
    }
  } catch {}
}

async function girar() {
  if (spinning || !grupoAtual) return;

  const jwt    = getJwt();
  const aposta = parseApostaInput();

  if (aposta === null || aposta < 10) {
    showToast('Aposta mínima: 10 Prata!');
    return;
  }
  if (aposta > saldoAtual) {
    showToast('Saldo insuficiente!', 'lose');
    return;
  }
  if (aposta > 100_000) {
    showToast('Aposta máxima: 100.000 Prata');
    return;
  }

  const payloadAposta = { idGrupo: grupoAtual, aposta };
  const requestId = prepararRequestId('slots', payloadAposta);
  if (!requestId) {
    showToast('Existe uma rodada anterior sem confirmação. Use os mesmos dados para consultar o resultado.', 'lose');
    return;
  }

  spinning = true;
  const btnSpin = $('btn-spin');
  btnSpin.disabled  = true;
  btnSpin.textContent = '⏳ Girando…';

  /* Esconde resultado anterior */
  $('slot-result').classList.remove('show');
  $('reels-wrap').classList.remove('show-line');
  $('slot-status').textContent = 'Girando…';
  $('slot-status').className   = 'slot-status';

  /* Inicia animação visual imediatamente (não espera API) */
  const animPromise = animateAllReels('🎲', '🎲', '🎲');

  /* Chama a API em paralelo */
  let apiData = null;
  try {
    const res  = await fetch(`${API}/cassino/slots`, {
      method:  'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization:  `Bearer ${jwt}`,
      },
      body: JSON.stringify({ ...payloadAposta, requestId }),
    });
    apiData = await res.json();

    if (!res.ok) {
      if (res.status === 500) {
        await animPromise;
        spinning = false;
        btnSpin.innerHTML = TicoIcons.svg('play') + ' Girar';
        showToast(apiData?.error || 'O servidor encontrou um erro. Vou conferir o saldo antes de liberar outra rodada.', 'lose');
        await liberarRodadaAposErro('slots', requestId);
        validarAposta();
        return;
      }
      if (res.status !== 409) limparRequestId('slots', requestId);
      await animPromise;
      if (res.status === 401) {
        if (sessionStorage.getItem('piro_jwt') === jwt) {
          sessionStorage.removeItem('piro_jwt');
          window.dispatchEvent(new Event('tico-auth-session-changed'));
        }
        localStorage.removeItem('jwt');
        showToast('Sessão expirada. Faça login novamente.', 'lose');
        setTimeout(() => { if (!sessionStorage.getItem('piro_jwt')) window.location.href = '../perfil.html'; }, 2000);
      } else if (res.status === 429) {
        showToast(apiData?.error || 'Muitos giros! Aguarde um momento.', 'lose');
      } else {
        showToast(apiData?.error || 'Erro ao girar!', 'lose');
      }
      spinning = false;
      btnSpin.innerHTML = TicoIcons.svg('play') + ' Girar';
      validarAposta();
      return;
    }
  } catch {
    await animPromise;
    showToast('Erro de conexão. Confira o saldo antes de tentar novamente.', 'lose');
    spinning = false;
    btnSpin.innerHTML = TicoIcons.svg('play') + ' Girar';
    validarAposta();
    return;
  }

  if (!apiData || !Array.isArray(apiData.resultado) || apiData.resultado.length !== 3
      || !Number.isFinite(Number(apiData.saldoFinal))
      || !Number.isFinite(Number(apiData.lucroLiq))) {
    await animPromise;
    showToast('Resposta inesperada do servidor. Confira o saldo antes de tentar novamente.', 'lose');
    spinning = false;
    btnSpin.innerHTML = TicoIcons.svg('play') + ' Girar';
    validarAposta();
    return;
  }

  limparRequestId('slots', requestId);

  /* Espera animação base terminar, depois anima com resultado real */
  await animPromise;
  const [r1, r2, r3] = apiData.resultado;
  await animateAllReels(r1, r2, r3);

  /* Mostra resultado */
  mostrarResultado(apiData);

  spinning = false;
  btnSpin.innerHTML = TicoIcons.svg('play') + ' Girar';
  validarAposta();

  /* Toast */
  const isWin = apiData.lucroLiq > 0;
  showToast(
    isWin
      ? `+${fmtNum(apiData.lucroLiq)} Prata! 🎉`
      : `-${fmtNum(apiData.aposta)} Prata 😢`,
    isWin ? 'win' : 'lose'
  );
}

/* ══════════════════════════════════════════════════════
   CONFETE
══════════════════════════════════════════════════════ */
function dispararConfete() {
  const canvas = $('confete-canvas');
  if (!canvas) return;
  const ctx    = canvas.getContext('2d');
  canvas.width  = window.innerWidth;
  canvas.height = window.innerHeight;

  const particles = Array.from({ length: 120 }, () => ({
    x:    Math.random() * canvas.width,
    y:    Math.random() * -canvas.height,
    vx:   (Math.random() - .5) * 4,
    vy:   Math.random() * 4 + 2,
    color: ['#ffffff','#e8e8e8','#d0d0d0','#f5f5f5','#bdbdbd'][Math.floor(Math.random() * 5)],
    size: Math.random() * 8 + 4,
    rot:  Math.random() * 360,
    vr:   (Math.random() - .5) * 8,
  }));

  let frame = 0;
  const MAX_FRAMES = 180;

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (const p of particles) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate((p.rot * Math.PI) / 180);
      ctx.fillStyle = p.color;
      ctx.globalAlpha = Math.max(0, 1 - frame / MAX_FRAMES);
      ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * .5);
      ctx.restore();
      p.x  += p.vx;
      p.y  += p.vy;
      p.rot += p.vr;
    }
    frame++;
    if (frame < MAX_FRAMES) requestAnimationFrame(draw);
    else ctx.clearRect(0, 0, canvas.width, canvas.height);
  }

  requestAnimationFrame(draw);
}

/* ══════════════════════════════════════════════════════
   EVENTOS
══════════════════════════════════════════════════════ */
$('grupo-select')?.addEventListener('change', onGrupoChange);

$('btn-toggle-paytable')?.addEventListener('click', () => {
  const paytable = $('paytable');
  setPaytableVisibility(paytable?.style.display === 'none');
});

$('btn-spin')?.addEventListener('click', girar);

/* Quick bets */
document.querySelectorAll('.quick-bet').forEach(btn => {
  btn.addEventListener('click', () => {
    const val   = btn.dataset.val;
    const input = $('aposta-input');
    if (!input) return;
    if (val === 'max')                          input.value = saldoAtual;
    else if (val === 'repeat' && ultimaAposta)  input.value = Math.min(ultimaAposta, saldoAtual);
    else                                        input.value = Math.min(parseInt(val, 10), saldoAtual);
    validarAposta();
  });
});

$('aposta-input')?.addEventListener('input', validarAposta);

/* Enter no input dispara o giro */
$('aposta-input')?.addEventListener('keydown', e => {
  if (e.key === 'Enter') girar();
});

/* ══════════════════════════════════════════════════════
   INIT
══════════════════════════════════════════════════════ */
(async function init() {
  buildPaytable();

  const navCassino = document.getElementById('nav-cassino');
  if (navCassino) navCassino.style.display = 'flex';

  // Troca token temporário da URL por JWT (caso venha direto do link do bot)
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
        history.replaceState(null, '', 'slots.html');
      }
    } catch { /* token inválido — checkAuth vai rejeitar abaixo */ }
  }

  if (!checkAuth()) return;
  const grupos = await carregarGrupos();
  const picker = $('group-picker-fields');
  const emptyState = $('group-selector-empty');
  if (picker) picker.hidden = grupos.length <= 1;
  if (emptyState) emptyState.hidden = grupos.length !== 0;

  if (grupos.length === 1) {
    $('grupo-select').selectedIndex = 1;
    window.TicoCustomSelects?.refresh($('grupo-select'));
    onGrupoChange();
  }
})();

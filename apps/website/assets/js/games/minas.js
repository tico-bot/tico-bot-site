'use strict';

(() => {
  const API = window.TICO_API_BASE || 'https://tico-bot-ks6e.onrender.com/api';
  const $ = id => document.getElementById(id);
  const MINAS_VALIDAS = [3, 5, 8, 12];
  let grupoAtual = null;
  let saldoAtual = 0;
  let partida = null;
  let ocupado = false;
  let toastTimer = null;

  function fmt(value) {
    const number = Number(value);
    return Number.isFinite(number) ? Math.trunc(number).toLocaleString('pt-BR') : '—';
  }

  function escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#39;');
  }

  function getJwt() {
    const current = sessionStorage.getItem('piro_jwt');
    if (current) return current;
    const legacy = localStorage.getItem('jwt');
    if (legacy) {
      sessionStorage.setItem('piro_jwt', legacy);
      localStorage.removeItem('jwt');
      return legacy;
    }
    return null;
  }

  function showToast(message, error = false) {
    const toast = $('toast');
    toast.textContent = message;
    toast.style.borderColor = error ? '#d96c6c88' : '#c6a75866';
    toast.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('is-visible'), 3000);
  }

  async function api(path, options = {}) {
    const jwt = getJwt();
    if (!jwt) throw new Error('Sessão expirada. Entre novamente.');
    const response = await fetch(API + path, {
      ...options,
      headers: {
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        Authorization: 'Bearer ' + jwt,
        ...(options.headers || {}),
      },
    });
    let data = {};
    try { data = await response.json(); } catch {}
    return { ok: response.ok, status: response.status, data };
  }

  function updateBalance(value) {
    if (!Number.isSafeInteger(Number(value)) || Number(value) < 0) return;
    saldoAtual = Math.trunc(Number(value));
    $('saldo-val').textContent = fmt(saldoAtual) + ' Prata';
    const select = $('grupo-select');
    const option = select?.options?.[select.selectedIndex];
    if (option && select.value === grupoAtual) {
      option.dataset.gold = String(saldoAtual);
      const nome = option.dataset.nome || option.text.split(' — ')[0] || grupoAtual;
      option.text = nome + ' — ' + fmt(saldoAtual) + ' 💰';
    }
    validarFormulario();
  }

  function parseAposta() {
    const raw = String($('aposta-input').value || '').trim();
    if (!/^\d+$/.test(raw)) return null;
    const value = Number(raw);
    return Number.isSafeInteger(value) ? value : null;
  }

  function validarFormulario() {
    const aposta = parseAposta();
    const minas = Number($('minas-select').value);
    const valido = Boolean(grupoAtual) && !ocupado && partida?.status !== 'active'
      && aposta !== null && aposta >= 10 && aposta <= 100000
      && aposta <= saldoAtual && MINAS_VALIDAS.includes(minas);
    $('btn-start').disabled = !valido;
    return valido;
  }

  function construirTabuleiro() {
    const board = $('minas-board');
    board.innerHTML = Array.from({ length: 25 }, (_, index) => (
      '<button class="minas-cell" type="button" data-index="' + index
      + '" aria-label="Casa ' + (index + 1) + '" title="Casa ' + (index + 1) + '">'
      + '<span aria-hidden="true">＋</span></button>'
    )).join('');
  }

  function atualizarTabuleiro() {
    const board = $('minas-board');
    const abertas = new Set(partida?.casasAbertas || []);
    const minas = new Set(partida?.minasReveladas || []);
    const encerrada = ['lost', 'cashed_out'].includes(partida?.status);

    for (const cell of board.querySelectorAll('.minas-cell')) {
      const index = Number(cell.dataset.index);
      const aberta = abertas.has(index);
      const eMina = encerrada && minas.has(index);
      const ultima = partida?.ultimaCasa === index;
      cell.className = 'minas-cell';
      cell.disabled = ocupado || partida?.status !== 'active' || aberta;
      cell.removeAttribute('aria-pressed');

      if (aberta) {
        cell.classList.add('is-safe');
        cell.innerHTML = '<span aria-hidden="true">◆</span>';
        cell.setAttribute('aria-label', 'Casa ' + (index + 1) + ', segura');
        cell.setAttribute('aria-pressed', 'true');
      } else if (eMina) {
        cell.classList.add('is-mine');
        cell.innerHTML = '<span aria-hidden="true">✹</span>';
        cell.setAttribute('aria-label', 'Casa ' + (index + 1) + ', mina');
      } else if (encerrada) {
        cell.disabled = true;
        cell.innerHTML = '<span aria-hidden="true">·</span>';
        cell.setAttribute('aria-label', 'Casa ' + (index + 1) + ', não aberta');
      } else {
        cell.innerHTML = '<span aria-hidden="true">＋</span>';
        cell.setAttribute('aria-label', 'Abrir casa ' + (index + 1));
      }
      if (ultima) cell.classList.add('is-last');
    }
  }

  function atualizarInterface() {
    const quantidadeAbertas = partida?.casasAbertas?.length || 0;
    const ativa = partida?.status === 'active';
    const terminal = ['lost', 'cashed_out'].includes(partida?.status);
    const iniciando = partida?.status === 'starting';

    $('metric-mult').textContent = partida && quantidadeAbertas ? Number(partida.multiplicador).toFixed(2).replace('.', ',') + 'x' : '—';
    $('metric-prize').textContent = partida && quantidadeAbertas ? fmt(partida.premioPotencial) + ' Prata' : '—';
    $('metric-open').textContent = quantidadeAbertas + ' / ' + (25 - (partida?.quantidadeMinas || 0) || 25);
    $('board-count').textContent = partida ? partida.quantidadeMinas + ' MINAS' : '25 CASAS';

    const status = $('game-status');
    status.className = 'minas-status';
    if (!partida) {
      status.textContent = grupoAtual
        ? 'Configure a aposta e inicie. O prêmio aumenta a cada casa segura.'
        : 'Selecione um grupo para começar.';
    } else if (iniciando) {
      status.textContent = 'A abertura da aposta ainda está sendo confirmada. Reenvie a mesma solicitação para retomar sem novo débito.';
    } else if (ativa && quantidadeAbertas > 0) {
      status.textContent = 'Casa segura! Você pode continuar ou sacar ' + fmt(partida.premioPotencial) + ' Prata.';
      status.classList.add('is-win');
    } else if (ativa) {
      status.textContent = 'Partida iniciada. Abra uma casa para tentar encontrar uma pedra segura.';
    } else if (partida.status === 'lost') {
      status.textContent = 'Você encontrou uma mina. A rodada terminou e a aposta foi perdida.';
      status.classList.add('is-lose');
    } else if (partida.status === 'cashed_out') {
      status.textContent = 'Prêmio sacado: ' + fmt(partida.premioPotencial) + ' Prata. Saldo atualizado na carteira do grupo.';
      status.classList.add('is-win');
    } else {
      status.textContent = 'A partida não pôde ser iniciada. Confira o saldo e tente novamente.';
      status.classList.add('is-lose');
    }

    $('btn-cashout').disabled = ocupado || !ativa || quantidadeAbertas === 0;
    $('aposta-input').disabled = partida?.status === 'starting' || ativa;
    $('minas-select').disabled = partida?.status === 'starting' || ativa;
    $('btn-cashout').textContent = ativa && quantidadeAbertas
      ? '◇ Sacar ' + fmt(partida.premioPotencial) + ' Prata'
      : '◇ Sacar prêmio';
    $('btn-new').hidden = !terminal;
    $('setup-card').hidden = Boolean(ativa) || Boolean(terminal);
    atualizarTabuleiro();

    const saldoDeReferencia = partida?.saldoFinal ?? partida?.saldoAposAposta;
    if (saldoDeReferencia !== null && saldoDeReferencia !== undefined) updateBalance(saldoDeReferencia);
    validarFormulario();
  }

  async function atualizarSaldoGrupo() {
    if (!grupoAtual) return;
    const result = await api('/games/wallet/' + encodeURIComponent(grupoAtual));
    if (!result.ok) throw new Error((window.TicoPublicErrorMessage?.(result.data?.error, 'Não foi possível consultar o saldo.') ?? 'Não foi possível consultar o saldo.'));
    updateBalance(result.data.gold);
  }

  async function carregarPartida() {
    if (!grupoAtual) {
      partida = null;
      atualizarInterface();
      return;
    }
    const result = await api('/minas/ativa/' + encodeURIComponent(grupoAtual));
    if (!result.ok) throw new Error((window.TicoPublicErrorMessage?.(result.data?.error, 'Não foi possível carregar a partida.') ?? 'Não foi possível carregar a partida.'));
    partida = result.data.partida || null;
    atualizarInterface();

    if (partida?.status === 'starting') {
      $('aposta-input').value = String(partida.aposta);
      $('minas-select').value = String(partida.quantidadeMinas);
      $('btn-start').textContent = 'Retomar abertura';
      validarFormulario();
    } else {
      $('btn-start').textContent = 'Iniciar partida ↗';
    }
  }

  async function sincronizarPartida() {
    if (!partida?.id) return;
    const result = await api('/minas/rodada/' + encodeURIComponent(partida.id));
    if (result.ok && result.data.partida) {
      partida = result.data.partida;
      atualizarInterface();
    }
  }

  function obterRequestId(assinatura) {
    let pendente = null;
    try { pendente = JSON.parse(sessionStorage.getItem('tico-minas-inicio') || 'null'); } catch {}
    if (pendente?.requestId) {
      if (pendente.assinatura !== assinatura) {
        throw new Error('Existe uma tentativa anterior sem confirmação. Reutilize os mesmos dados até a resposta ser confirmada.');
      }
      return pendente.requestId;
    }
    if (!globalThis.crypto?.randomUUID) throw new Error('Este navegador não oferece um identificador seguro para a aposta.');
    const requestId = crypto.randomUUID();
    sessionStorage.setItem('tico-minas-inicio', JSON.stringify({ requestId, assinatura }));
    return requestId;
  }

  function limparRequestId(requestId) {
    try {
      const pending = JSON.parse(sessionStorage.getItem('tico-minas-inicio') || 'null');
      if (pending?.requestId === requestId) sessionStorage.removeItem('tico-minas-inicio');
    } catch {}
  }

  async function iniciarPartida() {
    if (ocupado) return;
    if (!grupoAtual) { showToast('Selecione um grupo antes de iniciar.', true); return; }
    const aposta = parseAposta();
    const quantidadeMinas = Number($('minas-select').value);
    if (aposta === null || aposta < 10 || aposta > 100000 || !MINAS_VALIDAS.includes(quantidadeMinas)) {
      $('form-error').textContent = 'Informe uma aposta inteira válida e escolha a dificuldade.';
      return;
    }
    if (aposta > saldoAtual) {
      $('form-error').textContent = 'Seu saldo neste grupo é insuficiente.';
      return;
    }
    $('form-error').textContent = '';
    const payload = { idGrupo: grupoAtual, aposta, quantidadeMinas };
    const assinatura = JSON.stringify(payload);
    let requestId;
    try {
      requestId = partida?.status === 'starting' ? partida.requestId : obterRequestId(assinatura);
    } catch (error) {
      showToast(error.message, true);
      return;
    }

    ocupado = true;
    validarFormulario();
    $('btn-start').textContent = 'Confirmando aposta…';
    try {
      const result = await api('/minas/iniciar', {
        method: 'POST',
        body: JSON.stringify({ ...payload, requestId }),
      });
      if (result.data.partida) partida = result.data.partida;
      if (result.ok) {
        limparRequestId(requestId);
        await atualizarSaldoGrupo();
        atualizarInterface();
        showToast('Partida iniciada. Boa sorte!');
      } else if (result.data.partida) {
        atualizarInterface();
        showToast((window.TicoPublicErrorMessage?.(result.data.error, 'Uma partida já está aberta neste grupo.') ?? 'Uma partida já está aberta neste grupo.'), true);
      } else {
        if (result.status !== 503 || result.data.pendente === false) limparRequestId(requestId);
        $('form-error').textContent = (window.TicoPublicErrorMessage?.(result.data?.error, 'Não foi possível iniciar a partida.') ?? 'Não foi possível iniciar a partida.');
        await atualizarSaldoGrupo().catch(() => {});
        atualizarInterface();
      }
    } catch (error) {
      showToast(error.message || 'Falha de conexão. A tentativa será reutilizada com o mesmo identificador.', true);
      await carregarPartida().catch(() => {});
    } finally {
      ocupado = false;
      $('btn-start').textContent = partida?.status === 'starting' ? 'Retomar abertura' : 'Iniciar partida ↗';
      atualizarInterface();
    }
  }

  async function abrirCasa(indice) {
    if (ocupado || partida?.status !== 'active' || partida.casasAbertas.includes(indice)) return;
    ocupado = true;
    atualizarInterface();
    try {
      const result = await api('/minas/' + encodeURIComponent(partida.id) + '/abrir', {
        method: 'POST',
        body: JSON.stringify({ indice, versao: partida.versao }),
      });
      if (result.data.partida) partida = result.data.partida;
      if (!result.ok && !result.data.partida) throw new Error((window.TicoPublicErrorMessage?.(result.data?.error, 'Não foi possível abrir a casa.') ?? 'Não foi possível abrir a casa.'));
      atualizarInterface();
      if (result.status === 409) {
        showToast('O tabuleiro foi atualizado com a última jogada confirmada.', true);
        return;
      }
      if (partida.status === 'lost') {
        updateBalance(partida.saldoFinal ?? partida.saldoAposAposta);
        showToast('Mina encontrada. A aposta desta rodada foi perdida.', true);
      } else {
        showToast('Casa segura! Prêmio potencial: ' + fmt(partida.premioPotencial) + ' Prata.');
      }
    } catch (error) {
      await sincronizarPartida().catch(() => {});
      showToast(error.message || 'Não foi possível confirmar a jogada. Tabuleiro sincronizado.', true);
    } finally {
      ocupado = false;
      atualizarInterface();
    }
  }

  async function sacarPremio() {
    if (ocupado || partida?.status !== 'active' || !(partida.casasAbertas?.length > 0)) return;
    ocupado = true;
    atualizarInterface();
    try {
      const result = await api('/minas/' + encodeURIComponent(partida.id) + '/sacar', {
        method: 'POST',
        body: JSON.stringify({ versao: partida.versao }),
      });
      if (result.data.partida) partida = result.data.partida;
      if (!result.ok && !result.data.partida) throw new Error((window.TicoPublicErrorMessage?.(result.data?.error, 'Não foi possível confirmar o saque.') ?? 'Não foi possível confirmar o saque.'));
      atualizarInterface();
      if (partida.status === 'cashed_out') showToast('Prêmio creditado à carteira do grupo!');
      else showToast((window.TicoPublicErrorMessage?.(result.data.error, 'A partida foi sincronizada.') ?? 'A partida foi sincronizada.'), true);
    } catch (error) {
      await sincronizarPartida().catch(() => {});
      showToast(error.message || 'Não foi possível confirmar o saque. Confira a partida.', true);
    } finally {
      ocupado = false;
      atualizarInterface();
    }
  }

  function selecionarNovoJogo() {
    if (ocupado || partida?.status === 'active' || partida?.status === 'starting') return;
    partida = null;
    $('aposta-input').value = '';
    $('minas-select').value = '5';
    $('form-error').textContent = '';
    $('btn-start').textContent = 'Iniciar partida ↗';
    atualizarInterface();
  }

  async function carregarGrupos() {
    const result = await api('/user/grupos');
    if (!result.ok || !result.data.grupos?.length) {
      $('grupo-select').innerHTML = '<option value="">Nenhum grupo encontrado</option>';
      return [];
    }
    const grupos = result.data.grupos
      .sort((a, b) => (Number(b.gold) || 0) - (Number(a.gold) || 0));
    $('grupo-select').innerHTML = '<option value="">Selecione um grupo…</option>' + grupos
      .map(group => {
        const jid = typeof group.jid === 'string' ? group.jid : '';
        const gold = Number.isSafeInteger(Number(group.gold)) && Number(group.gold) >= 0 ? Number(group.gold) : 0;
        return '<option value="' + escapeHtml(jid) + '" data-gold="' + gold
          + '" data-nome="' + escapeHtml(group.nome || jid) + '">'
          + escapeHtml(group.nome || jid) + ' — ' + fmt(gold) + ' 💰</option>';
      }).join('');
    return grupos;
  }

  async function mudarGrupo() {
    const select = $('grupo-select');
    grupoAtual = select.value || null;
    const option = select.options[select.selectedIndex];
    saldoAtual = grupoAtual ? Number(option?.dataset.gold || 0) : 0;
    partida = null;
    atualizarInterface();
    if (!grupoAtual) return;
    try {
      await atualizarSaldoGrupo();
      await carregarPartida();
    } catch (error) {
      showToast(error.message || 'Não foi possível carregar o grupo.', true);
    }
  }

  async function inicializarAutenticacao() {
    const token = new URLSearchParams(window.location.search).get('token');
    if (!token) return;
    try {
      const response = await fetch(API + '/auth/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token }),
      });
      const data = await response.json();
      if (response.ok && data.jwt) {
        sessionStorage.setItem('piro_jwt', data.jwt);
        localStorage.removeItem('jwt');
        history.replaceState(null, '', 'minas.html');
      }
    } catch {}
  }

  function conectarEventos() {
    $('grupo-select').addEventListener('change', mudarGrupo);
    $('btn-start').addEventListener('click', iniciarPartida);
    $('btn-cashout').addEventListener('click', sacarPremio);
    $('btn-new').addEventListener('click', selecionarNovoJogo);
    $('aposta-input').addEventListener('input', () => {
      $('form-error').textContent = '';
      validarFormulario();
    });
    $('minas-select').addEventListener('change', validarFormulario);
    document.querySelectorAll('.minas-quick-bets button').forEach(button => {
      button.addEventListener('click', () => {
        const value = button.dataset.value;
        $('aposta-input').value = value === 'max' ? String(saldoAtual) : value;
        document.querySelectorAll('.minas-quick-bets button').forEach(item => item.classList.toggle('is-selected', item === button));
        validarFormulario();
      });
    });
    $('minas-board').addEventListener('click', event => {
      const button = event.target.closest('.minas-cell');
      if (!button) return;
      const index = Number(button.dataset.index);
      if (Number.isInteger(index) && index >= 0 && index < 25) abrirCasa(index);
    });
  }

  async function iniciar() {
    construirTabuleiro();
    conectarEventos();
    const tokenPresente = new URLSearchParams(window.location.search).has('token');
    if (tokenPresente) await inicializarAutenticacao();
    if (!getJwt()) {
      $('login-gate').hidden = false;
      return;
    }
    $('minas-area').hidden = false;
    try {
      const grupos = await carregarGrupos();
      const picker = $('minas-group-picker');
      const noGroups = $('minas-no-groups');
      const balance = $('minas-balance');
      if (picker) picker.hidden = grupos.length <= 1;
      if (noGroups) noGroups.hidden = grupos.length !== 0;
      if (balance) balance.hidden = grupos.length === 0;

      if (grupos.length) {
        $('grupo-select').selectedIndex = 1;
        window.TicoCustomSelects?.refresh($('grupo-select'));
        await mudarGrupo();
      }
    } catch (error) {
      showToast(error.message || 'Não foi possível conectar ao Tico.', true);
    }
    validarFormulario();
  }

  iniciar();
})();

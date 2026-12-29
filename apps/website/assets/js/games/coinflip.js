'use strict';

(() => {
  const API = window.TICO_API_BASE || 'https://tico-bot-ks6e.onrender.com/api';
  const STORAGE_KEY = 'tico-coinflip-pending';
  const $ = id => document.getElementById(id);
  let grupoAtual = null;
  let saldoAtual = 0;
  let escolhaAtual = 0;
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
        history.replaceState(null, '', 'cara-ou-coroa.html');
      }
    } catch {}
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

  function showToast(message, error = false) {
    const toast = $('toast');
    toast.textContent = message;
    toast.style.borderColor = error ? '#d96c6c88' : '#c6a75866';
    toast.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('is-visible'), 3200);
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
    const valido = Boolean(grupoAtual) && !ocupado
      && aposta !== null && aposta >= 10 && aposta <= 100000
      && aposta <= saldoAtual;
    $('btn-play').disabled = !valido;
    $('prize-preview').textContent = aposta && aposta >= 10 && aposta <= 100000
      ? fmt(aposta * 2) + ' Prata'
      : '— Prata';
    return valido;
  }

  function selecionarLado(lado) {
    if (ocupado) return;
    escolhaAtual = lado === 1 ? 1 : 0;
    document.querySelectorAll('.coin-side').forEach(button => {
      const selected = Number(button.dataset.side) === escolhaAtual;
      button.classList.toggle('is-selected', selected);
      button.setAttribute('aria-pressed', String(selected));
    });
  }

  function obterPendente() {
    try {
      const pending = JSON.parse(sessionStorage.getItem(STORAGE_KEY) || 'null');
      return pending && typeof pending.requestId === 'string' ? pending : null;
    } catch {
      return null;
    }
  }

  function prepararRequestId(payload) {
    const signature = JSON.stringify(payload);
    const pending = obterPendente();
    if (pending?.requestId) {
      if (pending.signature !== signature) {
        throw new Error('Existe uma rodada anterior sem confirmação. Repita os mesmos dados para consultar o resultado antes de fazer outra aposta.');
      }
      return pending.requestId;
    }
    if (!globalThis.crypto?.randomUUID) {
      throw new Error('Este navegador não oferece um identificador seguro para a aposta.');
    }
    const requestId = crypto.randomUUID();
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ requestId, signature, payload }));
    return requestId;
  }

  function limparRequestId(requestId) {
    const pending = obterPendente();
    if (pending?.requestId === requestId) sessionStorage.removeItem(STORAGE_KEY);
  }

  function setCoinFace(face) {
    const coin = $('coin-3d');
    coin.classList.remove('is-flipping', 'to-cara', 'to-coroa', 'is-cara', 'is-coroa');
    coin.classList.add(face === 1 ? 'is-coroa' : 'is-cara');
  }

  function iniciarEsperaDaMoeda() {
    const coin = $('coin-3d');
    coin.classList.remove('is-cara', 'is-coroa', 'is-flipping', 'to-cara', 'to-coroa');
    coin.classList.add('is-awaiting');
  }

  function animarMoeda(faceFinal) {
    const coin = $('coin-3d');
    coin.classList.remove('is-awaiting', 'is-cara', 'is-coroa', 'is-flipping', 'to-cara', 'to-coroa');
    // A animação final só começa depois que o servidor revela o resultado.
    void coin.offsetWidth;
    coin.classList.add('is-flipping', faceFinal === 1 ? 'to-coroa' : 'to-cara');
    return new Promise(resolve => {
      let finalizada = false;
      const finish = () => {
        if (finalizada) return;
        finalizada = true;
        coin.removeEventListener('animationend', finish);
        setCoinFace(faceFinal);
        resolve();
      };
      coin.addEventListener('animationend', finish, { once: true });
      setTimeout(finish, 2100);
    });
  }

  function renderResultado(data) {
    const ganhou = data.ganhou === true;
    const face = data.resultadoIdx === 1 ? 1 : 0;
    const resultadoNome = face === 0 ? 'Cara' : 'Coroa';
    const escolhaNome = data.escolhaIdx === 0 ? 'Cara' : 'Coroa';
    const titulo = ganhou ? 'Você acertou!' : 'Não foi desta vez';
    const copy = ganhou
      ? 'Você escolheu ' + escolhaNome + ' e a moeda caiu em ' + resultadoNome
        + '. O prêmio total de ' + fmt(data.premio) + ' Prata foi creditado (lucro líquido de ' + fmt(data.lucroLiq) + ').'
      : 'Você escolheu ' + escolhaNome + ' e a moeda caiu em ' + resultadoNome
        + '. A aposta de ' + fmt(data.aposta) + ' Prata foi perdida.';

    $('result-title').textContent = titulo;
    $('result-copy').textContent = copy;
    $('coin-status').textContent = ganhou ? 'VITÓRIA' : 'DERROTA';
    $('coin-status').className = 'coin-status ' + (ganhou ? 'is-won' : 'is-lost');
    window.TicoCoinflipUI.setPlayLabel('Lançar novamente');
    $('form-error').textContent = '';
    $('aposta-input').value = '';
    document.querySelectorAll('.coin-quick-bets button').forEach(button => button.classList.remove('is-selected'));
    updateBalance(data.saldoFinal);
    window.TicoCoinflipUI.recordResult(data, fmt);
  }

  async function consultarResultadoPendente(requestId) {
    const result = await api('/games/request/' + encodeURIComponent(requestId));
    if (!result.ok || result.data.status !== 'completed') return false;
    limparRequestId(requestId);
    if (result.data.httpStatus === 200 && result.data.response) {
      const saved = result.data.response;
      await animarMoeda(saved.resultadoIdx);
      renderResultado(saved);
      showToast('Resultado anterior recuperado com segurança.');
    } else {
      await sincronizarSaldo();
      $('result-title').textContent = 'Rodada encerrada';
      $('result-copy').textContent = 'A requisição anterior foi encerrada pelo servidor. O saldo foi sincronizado; você já pode fazer outra aposta.';
      $('coin-status').textContent = 'CONSULTADA';
      $('coin-status').className = 'coin-status';
      showToast('A tentativa anterior foi encerrada. Confira o saldo atualizado.', true);
    }
    return true;
  }

  async function sincronizarSaldo() {
    if (!grupoAtual) return;
    const result = await api('/games/wallet/' + encodeURIComponent(grupoAtual));
    if (!result.ok) throw new Error((window.TicoPublicErrorMessage?.(result.data?.error, 'Não foi possível atualizar o saldo.') ?? 'Não foi possível atualizar o saldo.'));
    updateBalance(result.data.gold);
  }

  async function lancarMoeda() {
    if (ocupado || !validarFormulario()) return;
    const aposta = parseAposta();
    const payload = { idGrupo: grupoAtual, escolha: escolhaAtual, aposta };
    let requestId;
    try {
      requestId = prepararRequestId(payload);
    } catch (error) {
      $('form-error').textContent = error.message;
      return;
    }

    ocupado = true;
    validarFormulario();
    document.querySelectorAll('.coin-side').forEach(button => { button.disabled = true; });
    window.TicoCoinflipUI.setPlayLabel('A moeda está no ar…');
    $('coin-status').textContent = 'LANÇANDO';
    $('coin-status').className = 'coin-status';
    $('result-title').textContent = 'Boa sorte!';
    $('result-copy').textContent = 'Aguarde o resultado do servidor.';
    iniciarEsperaDaMoeda();

    try {
      const result = await api('/cassino/cara-ou-coroa', {
        method: 'POST',
        body: JSON.stringify({ ...payload, requestId }),
      });

      if (result.ok && result.data && Number.isInteger(result.data.resultadoIdx)
          && [0, 1].includes(result.data.resultadoIdx)
          && Number.isSafeInteger(result.data.saldoFinal)
          && Number.isSafeInteger(result.data.premio)) {
        await animarMoeda(result.data.resultadoIdx);
        limparRequestId(requestId);
        setCoinFace(result.data.resultadoIdx);
        renderResultado(result.data);
        showToast(result.data.ganhou ? 'Vitória! Prêmio creditado à sua carteira.' : 'Aposta perdida. Tente novamente.');
        return;
      }

      $('coin-3d').classList.remove('is-awaiting');
      if (result.status === 500) {
        const confirmado = await consultarResultadoPendente(requestId).catch(() => false);
        if (confirmado) return;
      } else if (result.status !== 409) {
        limparRequestId(requestId);
      }

      $('coin-status').textContent = 'NÃO CONFIRMADA';
      $('coin-status').className = 'coin-status is-lost';
      $('result-title').textContent = 'Não foi possível confirmar';
      $('result-copy').textContent = (window.TicoPublicErrorMessage?.(result.data?.error, 'Aguarde e repita a mesma aposta para consultar a resposta, sem criar uma cobrança duplicada.') ?? 'Aguarde e repita a mesma aposta para consultar a resposta, sem criar uma cobrança duplicada.');
      window.TicoCoinflipUI.setPlayLabel('Tentar confirmar novamente');
      $('form-error').textContent = (window.TicoPublicErrorMessage?.(result.data?.error, '') ?? '');
      if (result.status !== 409 && result.status !== 500) await sincronizarSaldo().catch(() => {});
    } catch (error) {
      $('coin-3d').classList.remove('is-awaiting');
      $('coin-status').textContent = 'AGUARDANDO CONFIRMAÇÃO';
      $('coin-status').className = 'coin-status';
      $('result-title').textContent = 'Conexão interrompida';
      $('result-copy').textContent = 'Repita exatamente a mesma escolha e o mesmo valor. O Tico reutilizará o identificador para evitar um segundo débito.';
      $('form-error').textContent = error.message || '';
      window.TicoCoinflipUI.setPlayLabel('Tentar confirmar novamente');
      showToast('A rodada pode ter sido processada. Reutilize a mesma aposta.', true);
    } finally {
      ocupado = false;
      document.querySelectorAll('.coin-side').forEach(button => { button.disabled = false; });
      validarFormulario();
    }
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
        const nome = group.nome || jid;
        return '<option value="' + escapeHtml(jid) + '" data-gold="' + gold
          + '" data-nome="' + escapeHtml(nome) + '">'
          + escapeHtml(nome) + ' — ' + fmt(gold) + ' 💰</option>';
      }).join('');
    return grupos;
  }

  async function mudarGrupo() {
    const select = $('grupo-select');
    const novoGrupo = select.value || null;
    const grupoAlterado = novoGrupo !== grupoAtual;
    grupoAtual = novoGrupo;
    const option = select.options[select.selectedIndex];
    saldoAtual = grupoAtual ? Number(option?.dataset.gold || 0) : 0;
    window.TicoCoinflipUI.setGroupState(Boolean(grupoAtual));
    if (grupoAlterado) {
      window.TicoCoinflipUI.resetSession();
      setCoinFace(0);
    }
    if (grupoAtual) {
      $('saldo-val').textContent = fmt(saldoAtual) + ' Prata';
      await sincronizarSaldo();
    } else {
      $('saldo-val').textContent = '— Prata';
    }
    validarFormulario();
  }

  function conectarEventos() {
    $('grupo-select').addEventListener('change', () => {
      mudarGrupo().catch(error => showToast(error.message, true));
    });
    document.querySelectorAll('.coin-side').forEach(button => {
      button.addEventListener('click', () => selecionarLado(Number(button.dataset.side)));
    });
    $('aposta-input').addEventListener('input', () => {
      $('form-error').textContent = '';
      validarFormulario();
    });
    document.querySelectorAll('.coin-quick-bets button').forEach(button => {
      button.addEventListener('click', () => {
        if (ocupado) return;
        const value = button.dataset.value;
        $('aposta-input').value = value === 'max' ? String(Math.min(saldoAtual, 100000)) : value;
        document.querySelectorAll('.coin-quick-bets button').forEach(item => item.classList.toggle('is-selected', item === button));
        $('form-error').textContent = '';
        validarFormulario();
      });
    });
    $('btn-play').addEventListener('click', lancarMoeda);
  }

  async function iniciar() {
    conectarEventos();
    const tokenPresente = new URLSearchParams(window.location.search).has('token');
    if (tokenPresente) await inicializarAutenticacao();
    if (!getJwt()) {
      $('login-gate').hidden = false;
      return;
    }
    $('coin-area').hidden = false;
    try {
      const grupos = await carregarGrupos();
      const pending = obterPendente();
      const groupId = pending?.payload?.idGrupo;
      const indexPending = groupId ? grupos.findIndex(group => group.jid === groupId) : -1;
      const picker = $('coin-group-picker');
      const noGroups = $('coin-no-groups');
      const groupCard = document.querySelector('.coin-group-card');
      if (picker) picker.hidden = grupos.length <= 1;
      if (noGroups) noGroups.hidden = grupos.length !== 0;
      if (groupCard) groupCard.classList.toggle('is-single-group', grupos.length === 1);

      if (grupos.length) {
        $('grupo-select').selectedIndex = indexPending >= 0 ? indexPending + 1 : 1;
        window.TicoCustomSelects?.refresh($('grupo-select'));
        await mudarGrupo();
      } else {
        window.TicoCoinflipUI.setGroupState(false);
        $('coin-empty-state').hidden = true;
      }
      if (pending?.payload && pending.payload.idGrupo === grupoAtual) {
        $('aposta-input').value = String(pending.payload.aposta);
        selecionarLado(Number(pending.payload.escolha));
        validarFormulario();
        await consultarResultadoPendente(pending.requestId).catch(() => false);
      }
    } catch (error) {
      showToast(error.message || 'Não foi possível conectar ao Tico.', true);
    }
    validarFormulario();
  }

  iniciar();
})();

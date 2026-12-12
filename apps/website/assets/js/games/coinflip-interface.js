'use strict';

(() => {
  const $ = id => document.getElementById(id);
  const session = { rounds: 0, profit: 0, losses: 0 };
  const history = [];

  function setRulesVisibility(visible) {
    const panel = $('coin-rules');
    const toggle = $('btn-toggle-coin-rules');
    if (!panel || !toggle) return;
    panel.style.display = visible ? 'block' : 'none';
    toggle.setAttribute('aria-expanded', String(visible));
    const label = $('coin-rules-toggle-label');
    if (label) label.textContent = visible ? 'Ocultar regras e pagamentos' : 'Mostrar regras e pagamentos';
    const chevron = toggle.querySelector('.coin-toggle-chevron');
    if (chevron) chevron.textContent = visible ? '⌃' : '⌄';
  }

  function setGroupState(hasGroup) {
    const game = $('coin-game-card');
    const empty = $('coin-empty-state');
    const balance = $('saldo-chip');
    const rules = $('btn-toggle-coin-rules');
    if (game) game.style.display = hasGroup ? 'block' : 'none';
    if (empty) empty.hidden = hasGroup;
    if (balance) balance.hidden = !hasGroup;
    if (rules) rules.style.display = hasGroup ? 'flex' : 'none';
    if (!hasGroup) setRulesVisibility(false);
  }

  function setPlayLabel(label) {
    const target = $('btn-play')?.querySelector('[data-play-label]');
    if (target) target.textContent = label;
  }

  function resetSession() {
    session.rounds = 0;
    session.profit = 0;
    session.losses = 0;
    history.length = 0;
    $('coin-session-stats').hidden = true;
    $('coin-history-card').hidden = true;
    $('stat-rounds-val').textContent = '0';
    $('stat-wins-val').textContent = '0 Prata';
    $('stat-losses-val').textContent = '0 Prata';
    $('history-count').textContent = '0 rodadas';
    $('history-list').replaceChildren();
    $('result-title').textContent = 'Escolha seu lado';
    $('result-copy').textContent = 'A moeda ainda não foi lançada nesta sessão.';
    $('coin-status').textContent = 'AGUARDANDO';
    $('coin-status').className = 'coin-status';
    $('aposta-input').value = '';
    $('form-error').textContent = '';
    document.querySelectorAll('.coin-quick-bets button').forEach(button => button.classList.remove('is-selected'));
    setPlayLabel('Lançar moeda');
    setRulesVisibility(false);
  }

  function recordResult(result, format) {
    const won = result.ganhou === true;
    const bet = Math.max(0, Math.trunc(Number(result.aposta) || 0));
    const amount = won
      ? Math.max(0, Math.trunc(Number(result.lucroLiq) || 0))
      : bet;
    const chosen = result.escolhaIdx === 1 ? 'Coroa' : 'Cara';
    const face = result.resultadoIdx === 1 ? 'Coroa' : 'Cara';

    session.rounds += 1;
    if (won) session.profit += amount;
    else session.losses += amount;

    $('coin-session-stats').hidden = false;
    $('stat-rounds-val').textContent = String(session.rounds);
    $('stat-wins-val').textContent = format(session.profit) + ' Prata';
    $('stat-losses-val').textContent = format(session.losses) + ' Prata';

    const item = document.createElement('article');
    item.className = 'coin-history-item';
    const detail = document.createElement('div');
    detail.className = 'coin-history-detail';
    const title = document.createElement('strong');
    title.textContent = won ? 'Vitória · ' + chosen : 'Derrota · ' + chosen;
    const subtitle = document.createElement('small');
    subtitle.textContent = 'Resultado: ' + face + ' · Aposta: ' + format(bet) + ' Prata';
    const value = document.createElement('span');
    value.className = 'coin-history-value' + (won ? '' : ' is-loss');
    value.textContent = (won ? '+' : '−') + format(amount) + ' Prata';
    detail.append(title, subtitle);
    item.append(detail, value);
    history.unshift(item);
    if (history.length > 10) history.pop();
    $('history-list').replaceChildren(...history);
    $('history-count').textContent = session.rounds + (session.rounds === 1 ? ' rodada' : ' rodadas');
    $('coin-history-card').hidden = false;
  }

  function bind() {
    $('btn-toggle-coin-rules')?.addEventListener('click', () => {
      setRulesVisibility($('coin-rules').style.display === 'none');
    });
  }

  bind();
  window.TicoCoinflipUI = { setGroupState, setPlayLabel, resetSession, recordResult, setRulesVisibility };
})();

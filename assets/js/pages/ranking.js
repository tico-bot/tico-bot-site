  const API = window.TICO_API_BASE || 'https://tico-bot-6jpn.onrender.com/api';

  // Tokens de conta ficam no armazenamento da aba, não no localStorage persistente.
  const jwtAntigo = localStorage.getItem('jwt');
  if (jwtAntigo && !sessionStorage.getItem('piro_jwt')) sessionStorage.setItem('piro_jwt', jwtAntigo);
  localStorage.removeItem('jwt');

  (function checkTokenAutoLogin() {
    const params = new URLSearchParams(window.location.search);
    const token = params.get('token');
    if (token) {
      fetch(`${API}/auth/token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token }),
      })
        .then(res => res.json())
        .then(data => {
          if (data.jwt) {
            sessionStorage.setItem('piro_jwt', data.jwt);
            localStorage.removeItem('jwt');
            const cleanUrl = window.location.origin + window.location.pathname;
            window.history.replaceState({}, document.title, cleanUrl);
            window.location.reload();
          }
        })
        .catch(err => console.error('Erro no auto-login:', err));
    }
  })();

  /* ══════════════════════════════════
     UTILS
  ══════════════════════════════════ */
  let toastTimer;
  function showToast(msg) {
    const t = document.getElementById('toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 2500);
  }

  function fmtXP(n) {
    if (n == null) return '—';
    if (n >= 1_000_000) return (n / 1_000_000).toFixed(1) + 'M';
    if (n >= 1_000)     return (n / 1_000).toFixed(1) + 'k';
    return String(n);
  }

  function fmtNum(n) {
    return n != null ? n.toLocaleString('pt-BR') : '—';
  }

  // Formata o valor de acordo com o critério de ordenação ativo (XP / Prata / mensagens)
  function fmtMetric(u, field) {
    const val = u?.[field] ?? 0;
    if (field === 'gold')      return fmtNum(val) + ' 💰';
    if (field === 'mensagens') return fmtNum(val) + ' msgs';
    return fmtXP(val) + ' XP';
  }

  function initials(nome) {
    if (!nome || typeof nome !== 'string') return '?';
    const clean = nome.trim().replace(/[^\w\s]/gu, '').trim();
    if (!clean) return nome.slice(0, 2).toUpperCase();
    const parts = clean.split(/\s+/);
    return parts.length >= 2
      ? (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
      : clean.slice(0, 2).toUpperCase();
  }

  function timeAgo(date) {
    if (!date) return 'agora';
    const diff = Math.floor((Date.now() - new Date(date)) / 1000);
    if (diff < 60)    return 'agora';
    if (diff < 3600)  return `${Math.floor(diff / 60)}min atrás`;
    if (diff < 86400) return `${Math.floor(diff / 3600)}h atrás`;
    return `${Math.floor(diff / 86400)}d atrás`;
  }

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, c => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    }[c]));
  }

  // remove acentos para busca tolerante ("joao" encontra "João")
  function normalize(str) {
    return String(str).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  }

  // destaca o trecho buscado dentro do nome
  function highlightMatch(nome, rawQuery) {
    const safeName = escapeHtml(nome);
    if (!rawQuery) return safeName;
    const idx = nome.toLowerCase().indexOf(rawQuery.toLowerCase());
    if (idx === -1) return safeName;
    return escapeHtml(nome.slice(0, idx)) +
           '<mark>' + escapeHtml(nome.slice(idx, idx + rawQuery.length)) + '</mark>' +
           escapeHtml(nome.slice(idx + rawQuery.length));
  }

  // Replica a fórmula de nível do bot: level = floor((xp/100)^(1/1.5)) + 1
  function computeLevelProgress(xp) {
    const x = xp ?? 0;
    const level = Math.max(1, Math.floor(Math.pow(x / 100, 1 / 1.5)) + 1);
    const xpParaProximo = Math.ceil(100 * Math.pow(level, 1.5));
    const xpInicioNivel = Math.ceil(100 * Math.pow(Math.max(0, level - 1), 1.5));
    const xpNoNivel = xpParaProximo - xpInicioNivel;
    const pct = xpNoNivel > 0
      ? Math.min(100, Math.max(0, Math.floor(((x - xpInicioNivel) / xpNoNivel) * 100)))
      : 100;
    return { level, xpParaProximo, xpInicioNivel, pct };
  }

  // anima um número subindo até o valor alvo — blindado contra elemento ausente
  function countUp(el, target, duration = 800) {
    if (!el) return;
    if (target == null || isNaN(target)) { el.textContent = '—'; return; }
    const start = Number(el.dataset.raw) || 0;
    const t0 = performance.now();
    function tick(now) {
      const p = Math.min(1, (now - t0) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      const val = Math.round(start + (target - start) * eased);
      el.textContent = fmtNum(val);
      el.dataset.raw = val;
      if (p < 1) requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }

  // pega elemento por id com segurança — usado em todo lugar sensível
  function $(id) { return document.getElementById(id); }

  /* ══════════════════════════════════
     ESTADO
  ══════════════════════════════════ */
  const state = {
    global: { raw: [], sort: 'xp', query: '', total: 0 },
    grupo:  { raw: [], sort: 'xp', query: '', total: 0 },
  };
  let gruposCache = [];
  let currentModalUser = null;
  let lastUpdateTime = null;

  // travas para impedir requisições concorrentes (clique duplo no "Atualizar")
  let globalLoading = false;
  let grupoLoading = false;

  /* ── Tabs ── */
  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
      document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
      btn.classList.add('active');
      $('tab-' + btn.dataset.tab)?.classList.add('active');
    });
  });

  /* ══════════════════════════════════
     MODAL
  ══════════════════════════════════ */
  const modalOverlay = $('modal-overlay');

  function openModal(user, pos) {
    if (!user) return;
    currentModalUser = user;
    const nome = user.nome || 'Anônimo';
    if ($('modal-avatar'))      $('modal-avatar').textContent = initials(nome);
    if ($('modal-name'))        $('modal-name').textContent   = nome;
    if ($('modal-rank-badge'))  $('modal-rank-badge').textContent = `#${pos} no ranking`;
    const telefoneEl = $('modal-telefone');
    const telefone = String(user.telefone || '').replace(/\D/g, '');
    if (telefoneEl) {
      telefoneEl.textContent = telefone
        ? `📱 +${telefone}`
        : user.telefoneOculto ? '📱 Telefone ocultado pelo usuário' : '📱 Telefone indisponível';
    }
    const bioEl = $('modal-bio');
    if (bioEl) {
      bioEl.textContent = String(user.bio || '').trim();
      bioEl.style.display = bioEl.textContent ? 'block' : 'none';
    }

    const prog = computeLevelProgress(user.xp);

    if ($('modal-level')) $('modal-level').textContent = user.level ?? prog.level;
    if ($('modal-xp'))    $('modal-xp').textContent    = fmtXP(user.xp ?? 0);
    if ($('modal-msgs'))  $('modal-msgs').textContent  = fmtNum(user.mensagens ?? 0);
    if ($('modal-gold'))  $('modal-gold').textContent  = fmtNum(user.gold ?? 0);
    if ($('modal-pos'))   $('modal-pos').textContent   = `#${pos}`;

    if ($('modal-xp-pct'))  $('modal-xp-pct').textContent  = `${prog.pct}% para nível ${prog.level + 1}`;
    if ($('modal-xp-next')) $('modal-xp-next').textContent = `${fmtXP(prog.xpParaProximo)} XP`;

    const bar = $('modal-xp-bar');
    if (bar) {
      bar.style.width = '0%';
      requestAnimationFrame(() => setTimeout(() => { bar.style.width = prog.pct + '%'; }, 80));
    }

    modalOverlay?.classList.add('open');
    document.body.style.overflow = 'hidden';


  }

  function closeModal() {
    modalOverlay?.classList.remove('open');
    document.body.style.overflow = '';
  }

  $('modal-close')?.addEventListener('click', closeModal);
  $('modal-close-btn')?.addEventListener('click', closeModal);
  modalOverlay?.addEventListener('click', e => { if (e.target === modalOverlay) closeModal(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && modalOverlay?.classList.contains('open')) closeModal(); });

  /* ══════════════════════════════════
     PÓDIO
  ══════════════════════════════════ */
  function renderPodium(top3, containerId, metricField) {
    const container = $(containerId);
    if (!container) return;
    if (!top3 || top3.length === 0) { container.innerHTML = ''; return; }

    const medals  = ['🥇', '🥈', '🥉'];
    const classes = ['first', 'second', 'third'];

    container.innerHTML = top3.map((u, i) => `
      <div class="podium-slot ${classes[i]}" data-pos="${i + 1}" tabindex="0" role="button" aria-label="Ver perfil de ${escapeHtml(u.nome || 'Anônimo')}">
        <div class="podium-avatar">
          <div class="podium-avatar-inner">${initials(u.nome)}</div>
          <span class="podium-medal">${medals[i]}</span>
        </div>
        <div class="podium-name">${escapeHtml(u.nome || 'Anônimo')}</div>
        ${u.telefone ? `<div class="podium-phone">+${escapeHtml(String(u.telefone).replace(/\D/g, ''))}</div>` : ''}
        ${u.bio ? `<div class="podium-bio">${escapeHtml(u.bio)}</div>` : ''}
        <div class="podium-xp">${fmtMetric(u, metricField)}</div>
        <div class="podium-bar">${i + 1}º</div>
      </div>
    `).join('');

    container.querySelectorAll('.podium-slot').forEach((el, i) => {
      const pos = top3[i].posicao ?? (i + 1);
      el.addEventListener('click', () => openModal(top3[i], pos));
      el.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') openModal(top3[i], pos); });
    });
  }

  /* ══════════════════════════════════
     LISTA — modo normal (posições 4+)
  ══════════════════════════════════ */
  function renderList(ranking, listId, metricField, maxValue) {
    const list = $(listId);
    if (!list) return;
    if (!ranking || ranking.length === 0) {
      list.innerHTML = `<div class="state-box">
        <span class="glyph">$ query ranking — 0 results</span>
        <h4>Nenhum resultado</h4>
        <p>Ainda não há dados suficientes.</p>
      </div>`;
      return;
    }

    const max = maxValue || ranking[0]?.[metricField] || 1;
    const items = ranking.slice(3);

    if (items.length === 0) { list.innerHTML = ''; return; }

    list.innerHTML = items.map((u, i) => {
      const pos      = u.posicao ?? (i + 4);
      const posClass = pos <= 3 ? `top${pos}` : '';
      const pct      = Math.max(4, Math.floor(((u[metricField] ?? 0) / max) * 100));
      const nome     = u.nome || 'Anônimo';

      return `
        <div class="rank-row ${posClass}"
             style="animation-delay:${Math.min(i, 20) * 20}ms"
             data-index="${i}"
             tabindex="0"
             role="button"
             aria-label="Ver detalhes de ${escapeHtml(nome)}, posição ${pos}">
          <span class="rank-pos">${pos}</span>
          <div class="rank-avatar">${initials(nome)}</div>
          <div class="rank-info">
            <div class="rank-name">${escapeHtml(nome)}</div>
            <div class="rank-sub">${u.telefone ? `+${escapeHtml(String(u.telefone).replace(/\D/g, ''))} · ` : ''}${fmtNum(u.mensagens)} msgs</div>
            ${u.bio ? `<div class="rank-bio">${escapeHtml(u.bio)}</div>` : ''}
            <div class="rank-bar-wrap">
              <div class="rank-bar" style="width:${pct}%"></div>
            </div>
          </div>
          <div class="rank-right">
            <div class="rank-xp">${fmtMetric(u, metricField)}</div>
            <div class="rank-level">Nível ${u.level ?? '—'}</div>
          </div>
          <span class="rank-arrow">›</span>
        </div>`;
    }).join('');

    list.querySelectorAll('.rank-row').forEach((el, i) => {
      const user = items[i];
      const pos  = user.posicao ?? (i + 4);
      el.addEventListener('click', () => openModal(user, pos));
      el.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') openModal(user, pos); });
    });
  }

  /* ══════════════════════════════════
     LISTA — modo busca (mostra todos os resultados, com a posição real)
  ══════════════════════════════════ */
  function renderSearchList(filtered, listId, metricField, maxValue, rawQuery) {
    const list = $(listId);
    if (!list) return;
    if (!filtered || filtered.length === 0) {
      list.innerHTML = `<div class="state-box">
        <span class="glyph">$ query ranking --name "${escapeHtml(rawQuery)}" — 0 results</span>
        <h4>Ninguém encontrado</h4>
        <p>Tente outro nome ou confira a ortografia.</p>
      </div>`;
      return;
    }

    const max = maxValue || 1;

    list.innerHTML = filtered.map(u => {
      const pos      = u.posicao;
      const posClass = pos <= 3 ? `top${pos}` : '';
      const pct      = Math.max(4, Math.floor(((u[metricField] ?? 0) / max) * 100));
      const nome     = u.nome || 'Anônimo';

      return `
        <div class="rank-row ${posClass}"
             tabindex="0"
             role="button"
             aria-label="Ver detalhes de ${escapeHtml(nome)}, posição ${pos}">
          <span class="rank-pos">${pos}</span>
          <div class="rank-avatar">${initials(nome)}</div>
          <div class="rank-info">
            <div class="rank-name">${highlightMatch(nome, rawQuery)}</div>
            <div class="rank-sub">${u.telefone ? `+${escapeHtml(String(u.telefone).replace(/\D/g, ''))} · ` : ''}${fmtNum(u.mensagens)} msgs</div>
            ${u.bio ? `<div class="rank-bio">${escapeHtml(u.bio)}</div>` : ''}
            <div class="rank-bar-wrap">
              <div class="rank-bar" style="width:${pct}%"></div>
            </div>
          </div>
          <div class="rank-right">
            <div class="rank-xp">${fmtMetric(u, metricField)}</div>
            <div class="rank-level">Nível ${u.level ?? '—'}</div>
          </div>
          <span class="rank-arrow">›</span>
        </div>`;
    }).join('');

    list.querySelectorAll('.rank-row').forEach((el, i) => {
      const user = filtered[i];
      el.addEventListener('click', () => openModal(user, user.posicao));
      el.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') openModal(user, user.posicao); });
    });
  }

  /* ══════════════════════════════════
     RENDER GERAL DE UMA ABA (aplica sort + busca sobre o dado já carregado)
  ══════════════════════════════════ */
  function renderTab(tab) {
    const s = state[tab];
    const sorted = [...s.raw]
      .sort((a, b) => (b[s.sort] ?? 0) - (a[s.sort] ?? 0))
      .map((u, i) => ({ ...u, posicao: i + 1 }));

    const podiumId = 'podium-' + tab;
    const listId   = 'list-' + tab;
    const metaEl   = $('meta-label-' + tab);
    const query    = s.query.trim();

    if (query) {
      const podiumEl = $(podiumId);
      if (podiumEl) podiumEl.innerHTML = '';
      const q = normalize(query);
      const filtered = sorted.filter(u => normalize(u.nome || 'Anônimo').includes(q));
      if (metaEl) metaEl.innerHTML = `<strong>${filtered.length}</strong> resultado(s) para "${escapeHtml(query)}"`;
      renderSearchList(filtered, listId, s.sort, sorted[0]?.[s.sort], query);
    } else {
      const totalLabel = s.total || sorted.length;
      if (metaEl) {
        metaEl.innerHTML = tab === 'global'
          ? `Top <strong>${sorted.length}</strong> de <strong>${totalLabel}</strong> jogadores globais`
          : `Top <strong>${sorted.length}</strong> de <strong>${totalLabel}</strong> do grupo`;
      }
      renderPodium(sorted.slice(0, 3), podiumId, s.sort);
      renderList(sorted, listId, s.sort, sorted[0]?.[s.sort]);
    }
  }

  /* ── Controles: busca e ordenação ── */
  ['global', 'grupo'].forEach(tab => {
    const input = $('search-' + tab);
    if (!input) return;
    input.addEventListener('input', () => {
      state[tab].query = input.value;
      renderTab(tab);
    });
    input.addEventListener('keydown', e => {
      if (e.key === 'Escape') {
        input.value = '';
        state[tab].query = '';
        renderTab(tab);
        input.blur();
      }
    });
  });

  document.querySelectorAll('.sort-chip').forEach(btn => {
    btn.addEventListener('click', () => {
      const tab  = btn.dataset.tab;
      const sort = btn.dataset.sort;
      state[tab].sort = sort;
      document.querySelectorAll(`.sort-chip[data-tab="${tab}"]`).forEach(b => b.classList.toggle('active', b === btn));
      renderTab(tab);
    });
  });

  // atalho "/" foca a busca da aba ativa
  document.addEventListener('keydown', e => {
    if (e.key === '/' && !['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName)) {
      e.preventDefault();
      const activePanel = document.querySelector('.tab-panel.active');
      if (!activePanel) return;
      const activeTab = activePanel.id.replace('tab-', '');
      $('search-' + activeTab)?.focus();
    }
  });

  /* ══════════════════════════════════
     FETCH — RANKING GLOBAL
  ══════════════════════════════════ */
  async function loadGlobalRanking(silent) {
    if (globalLoading) return; // evita corrida de cliques duplos
    globalLoading = true;

    const btn = $('refresh-global');
    btn?.classList.add('spinning');

    try {
      const res = await fetch(`${API}/user/ranking`);

      // a API pode responder com corpo não-JSON em cold start/erro do Render
      let data;
      try {
        data = await res.json();
      } catch {
        throw new Error('Resposta inválida do servidor (provavelmente acordando — tente de novo em alguns segundos).');
      }

      if (!res.ok) throw new Error(data?.error || `Erro na API (${res.status})`);

      const { ranking, total, totalMensagens, atualizadoEm } = data;
      state.global.raw = Array.isArray(ranking) ? ranking : [];
      state.global.total = total ?? state.global.raw.length;

      countUp($('stat-total'), total ?? 0);
      countUp($('stat-msgs'), totalMensagens ?? 0);
      if ($('tab-count-global')) $('tab-count-global').textContent = fmtNum(total ?? 0);

      lastUpdateTime = atualizadoEm ? new Date(atualizadoEm) : new Date();
      if ($('stat-updated')) $('stat-updated').textContent = timeAgo(lastUpdateTime);

      renderTab('global');
      if (silent) showToast('Ranking global atualizado');

    } catch (err) {
      console.error(err);
      const list = $('list-global');
      if (list) {
        list.innerHTML = `
          <div class="state-box">
            <span class="glyph">$ fetch /api/user/ranking — ERR</span>
            <h4>Não foi possível carregar</h4>
            <p>${escapeHtml(err.message)}</p>
            <button class="refresh-btn retry-btn" id="retry-global-btn">Tentar novamente</button>
          </div>`;
        $('retry-global-btn')?.addEventListener('click', () => loadGlobalRanking());
      }
      showToast('Erro ao carregar ranking global');
    } finally {
      btn?.classList.remove('spinning');
      globalLoading = false;
    }
  }

  /* ══════════════════════════════════
     FETCH — GRUPOS
  ══════════════════════════════════ */
  async function loadGrupos() {
    const sel = $('grupo-select');
    try {
      const res  = await fetch(`${API}/grupos`);
      const data = await res.json();

      if (!sel) return;

      if (!res.ok || !data.grupos?.length) {
        sel.innerHTML = '<option value="">Nenhum grupo disponível</option>';
        countUp($('stat-groups'), 0);
        return;
      }

      gruposCache = data.grupos;
      sel.innerHTML = '<option value="">Selecione um grupo…</option>' +
        gruposCache.map(g => `<option value="${escapeHtml(g.jid)}">${escapeHtml(g.nome || g.jid)}</option>`).join('');

      countUp($('stat-groups'), gruposCache.length);

    } catch {
      if (sel) sel.innerHTML = '<option value="">Não foi possível carregar grupos</option>';
      countUp($('stat-groups'), 0);
    }
  }

  /* ══════════════════════════════════
     FETCH — RANKING POR GRUPO
  ══════════════════════════════════ */
  async function loadGrupoRanking(jid, silent) {
    if (!jid || grupoLoading) return;
    grupoLoading = true;

    const btn  = $('refresh-grupo');
    const list = $('list-grupo');
    const pod  = $('podium-grupo');

    btn?.classList.add('spinning');

    if (!silent && list && pod) {
      pod.innerHTML = '';
      list.innerHTML = [1,2,3,4,5].map(() => `
        <div class="skeleton-row">
          <div class="skeleton" style="width:28px;height:18px"></div>
          <div class="skeleton" style="width:40px;height:40px;border-radius:50%"></div>
          <div style="flex:1">
            <div class="skeleton" style="width:55%;height:14px;margin-bottom:5px"></div>
            <div class="skeleton" style="width:35%;height:11px"></div>
          </div>
          <div class="skeleton" style="width:60px;height:18px"></div>
        </div>`).join('');
    }

    try {
      const res = await fetch(`${API}/user/ranking/grupo?jid=${encodeURIComponent(jid)}`);

      let data;
      try {
        data = await res.json();
      } catch {
        throw new Error('Resposta inválida do servidor (provavelmente acordando — tente de novo em alguns segundos).');
      }

      if (!res.ok) throw new Error(data?.error || `Erro na API (${res.status})`);

      const { ranking, total } = data;
      state.grupo.raw = Array.isArray(ranking) ? ranking : [];
      state.grupo.total = total ?? state.grupo.raw.length;

      const info = gruposCache.find(g => g.jid === jid);
      if (info) {
        if ($('tab-count-grupo')) $('tab-count-grupo').textContent = fmtNum(info.membros ?? total ?? 0);
        const meta = $('group-meta');
        if (meta) {
          meta.classList.add('show');
          meta.innerHTML = `
            <span>👥 <strong>${fmtNum(info.membros)}</strong> membros</span>
            <span>⚡ <strong>${fmtXP(info.xpTotal)}</strong> XP total no grupo</span>`;
        }
      }

      renderTab('grupo');
      if (silent) showToast('Ranking do grupo atualizado');

      lastUpdateTime = new Date();
      if ($('stat-updated')) $('stat-updated').textContent = timeAgo(lastUpdateTime);

    } catch (err) {
      if (pod) pod.innerHTML = '';
      if (list) {
        list.innerHTML = `
          <div class="state-box">
            <span class="glyph">$ fetch /api/user/ranking/grupo — ERR</span>
            <h4>Não foi possível carregar</h4>
            <p>${escapeHtml(err.message)}</p>
            <button class="refresh-btn retry-btn" id="retry-grupo-btn">Tentar novamente</button>
          </div>`;
        $('retry-grupo-btn')?.addEventListener('click', () => loadGrupoRanking(jid));
      }
      showToast('Erro ao carregar ranking do grupo');
    } finally {
      btn?.classList.remove('spinning');
      grupoLoading = false;
    }
  }

  /* ══════════════════════════════════
     MODO "AO VIVO" — atualização automática a cada 30s
  ══════════════════════════════════ */
  const LIVE_MS    = 30000;
  const liveBadge  = $('live-badge');
  const liveLabel  = $('live-label');
  const liveBar    = $('live-progress');
  let liveActive   = false;
  let liveTimer    = null;

  async function refreshActiveTab() {
    const activePanel = document.querySelector('.tab-panel.active');
    if (!activePanel) return;
    const activeTab = activePanel.id.replace('tab-', '');
    if (activeTab === 'global') {
      await loadGlobalRanking(true);
    } else {
      const jid = $('grupo-select')?.value;
      if (jid) await loadGrupoRanking(jid, true);
    }
  }

  function cycleLive() {
    if (!liveBar) return;
    liveBar.style.transition = 'none';
    liveBar.style.width = '0%';
    void liveBar.offsetWidth; // força reflow para reiniciar a animação
    liveBar.style.transition = `width ${LIVE_MS}ms linear`;
    liveBar.style.width = '100%';

    liveTimer = setTimeout(async () => {
      if (!liveActive) return;
      await refreshActiveTab();
      if (liveActive) cycleLive();
    }, LIVE_MS);
  }

  function startLive() {
    liveActive = true;
    liveBadge?.classList.add('active');
    if (liveLabel) liveLabel.textContent = 'Ao vivo';
    cycleLive();
  }

  function stopLive() {
    liveActive = false;
    liveBadge?.classList.remove('active');
    if (liveLabel) liveLabel.textContent = 'Ativar ao vivo';
    clearTimeout(liveTimer);
    if (liveBar) {
      liveBar.style.transition = 'none';
      liveBar.style.width = '0%';
    }
  }

  liveBadge?.addEventListener('click', () => liveActive ? stopLive() : startLive());

  // mantém o "atualizado há Xmin" vivo mesmo sem refetch
  setInterval(() => {
    if (lastUpdateTime && $('stat-updated')) $('stat-updated').textContent = timeAgo(lastUpdateTime);
  }, 20000);

  /* ── Eventos ── */
  $('refresh-global')?.addEventListener('click', () => loadGlobalRanking());

  $('refresh-grupo')?.addEventListener('click', () => {
    const jid = $('grupo-select')?.value;
    jid ? loadGrupoRanking(jid) : showToast('Selecione um grupo primeiro');
  });

  $('grupo-select')?.addEventListener('change', e => {
    $('group-meta')?.classList.remove('show');
    if (e.target.value) loadGrupoRanking(e.target.value);
  });

  /* ── Init ── */
  loadGlobalRanking();
  loadGrupos();

  // Mostra nav-cassino e card do cassino se estiver logado
  if (sessionStorage.getItem('piro_jwt')) {
    const navCassino = document.getElementById('nav-cassino');
    const cassinoCard = document.getElementById('cassino-card');
    if (navCassino) navCassino.style.display = 'flex';
    if (cassinoCard) cassinoCard.style.display = 'flex';
  }

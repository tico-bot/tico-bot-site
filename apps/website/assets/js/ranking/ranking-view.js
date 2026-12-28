(function () {
  'use strict';

  const F = window.TicoRankingFormat;
  const $ = id => document.getElementById(id);
  let previousFocus = null;

  function avatarContents(user) {
    const profileId = String(user?.profileId || '').trim();
    const fallback = '<span class="ranking-avatar-fallback">' +
      F.escapeHtml(F.initials(user?.nome)) + '</span>';
    if (!profileId || user?.avatarAvailable !== true) return fallback;
    const source = window.TicoProfileAvatar?.url(profileId, user?.avatarVersion);
    if (!source) return fallback;
    return fallback + '<img class="ranking-avatar-image" src="' + F.escapeHtml(source) +
      '" alt="" aria-hidden="true" loading="lazy" decoding="async">';
  }

  function bindAvatarImages(container) {
    if (!container) return;
    container.querySelectorAll('.ranking-avatar-image').forEach(image => {
      const showImage = () => {
        image.hidden = false;
        const fallback = image.parentElement?.querySelector('.ranking-avatar-fallback');
        if (fallback) fallback.hidden = true;
      };
      const keepFallback = () => image.remove();
      image.addEventListener('load', showImage, { once: true });
      image.addEventListener('error', keepFallback, { once: true });
      if (image.complete) {
        if (image.naturalWidth > 0) showImage();
        else keepFallback();
      }
    });
  }

  function renderPodium(ranking, sortBy) {
    const container = $('podium-global');
    if (!container) return;
    const top = ranking.slice(0, 3);
    if (!top.length) {
      container.innerHTML = '';
      return;
    }

    const classes = ['podium-card--1', 'podium-card--2', 'podium-card--3'];
    container.innerHTML = top.map(user => {
      const place = Number(user.posicao) || 0;
      return `
        <button class="podium-card ${classes[place - 1] || ''}" type="button"
          data-user-position="${place}" aria-label="Ver perfil de ${F.escapeHtml(user.nome || 'Participante')}, posição ${place}">
          <span class="podium-place">${String(place).padStart(2, '0')}º LUGAR</span>
          <span class="podium-avatar ranking-avatar">${avatarContents(user)}</span>
          <span class="podium-name">${F.escapeHtml(user.nome || 'Participante')}</span>
          <span class="podium-level">Nível ${F.formatNumber(user.level)}</span>
          <span class="podium-metric">${F.escapeHtml(F.formatMetric(user, sortBy))}</span>
        </button>`;
    }).join('');
    bindAvatarImages(container);
  }

  function renderRow(user, sortBy) {
    const position = Number(user.posicao) || 0;
    const name = F.escapeHtml(user.nome || 'Participante');
    const handle = user.username ? '@' + F.escapeHtml(String(user.username).replace(/^@+/, '')) : '';
    const participantSub = user.bio
      ? F.escapeHtml(user.bio)
      : F.formatNumber(user.mensagens) + ' mensagens registradas';

    return `
      <button class="rank-row ${position <= 4 ? 'rank-row--top4' : ''}" type="button"
        data-user-position="${position}" aria-label="Ver perfil de ${name}, posição ${position}">
        <span class="rank-position">#${position}</span>
        <span class="rank-participant">
          <span class="rank-avatar ranking-avatar">${avatarContents(user)}</span>
          <span class="rank-user">
            <span class="rank-name">${name}</span>
            ${handle ? '<span class="rank-handle">' + handle + '</span>' : ''}
            <span class="rank-sub">${participantSub}</span>
          </span>
        </span>
        <span class="rank-metric">${F.escapeHtml(F.formatMetric(user, sortBy))}</span>
        <span class="rank-level">Nível ${F.formatNumber(user.level)}</span>
      </button>`;
  }

  function renderEmpty(title, description, actionLabel) {
    const action = actionLabel
      ? '<button class="load-more-btn retry-btn" id="retry-ranking" type="button">' + F.escapeHtml(actionLabel) + '</button>'
      : '';
    return '<div class="state-box"><strong>' + F.escapeHtml(title) + '</strong><p>' +
      F.escapeHtml(description) + '</p>' + action + '</div>';
  }

  function render(data) {
    const ranking = Array.isArray(data.ranking) ? data.ranking : [];
    const sortBy = data.sortBy || 'xp';
    const query = String(data.query || '').trim();
    const visibleCount = Math.max(1, Number(data.visibleCount) || 25);
    const allMatches = query
      ? ranking.filter(user => F.matchesParticipant(user,query))
      : ranking;
    const list = $('list-global');
    const footer = $('list-footer');
    const podiumSection = document.querySelector('.podium-section');
    if (podiumSection) podiumSection.hidden = Boolean(query) || ranking.length === 0;
    if (!list) return;

    if ($('leaderboard-metric-label')) $('leaderboard-metric-label').textContent = F.metricLabel(sortBy).toUpperCase();
    if ($('ranking-cap')) $('ranking-cap').textContent = F.formatNumber(ranking.length) + ' posições carregadas';

    if (query) {
      if ($('podium-global')) $('podium-global').innerHTML = '';
      if ($('meta-label-global')) {
        $('meta-label-global').textContent = allMatches.length +
          (allMatches.length === 1 ? ' resultado encontrado' : ' resultados encontrados');
      }
      if ($('ranking-context')) $('ranking-context').textContent = 'Pesquisa na classificação consultada.';
    } else {
      renderPodium(ranking, sortBy);
      if ($('meta-label-global')) $('meta-label-global').textContent = 'Classificação global';
      if ($('ranking-context')) {
        $('ranking-context').textContent = F.formatNumber(data.total || ranking.length) +
          ' participantes · ordenados por ' + F.metricLabel(sortBy).toLowerCase();
      }
    }

    if (!ranking.length) {
      list.innerHTML = renderEmpty('Ainda não há dados disponíveis', 'A classificação aparecerá quando houver atividade registrada na comunidade.');
      if (footer) footer.hidden = true;
      return;
    }
    if (query && !allMatches.length) {
      list.innerHTML = renderEmpty('Nenhum participante encontrado', 'Experimente pesquisar por outro nome ou confira a grafia.');
      if (footer) footer.hidden = true;
      return;
    }

    const rows = query ? allMatches : allMatches.slice(3);
    const displayed = rows.slice(0, visibleCount);
    list.innerHTML = displayed.map(user => renderRow(user, sortBy)).join('');
    bindAvatarImages(list);
    if (!displayed.length) {
      list.innerHTML = renderEmpty('Todos os participantes estão em destaque', 'Os participantes disponíveis estão apresentados no pódio.');
    }

    const remaining = rows.length - displayed.length;
    if (footer) {
      footer.hidden = rows.length === 0;
      if ($('list-count-label')) {
        $('list-count-label').textContent = 'Mostrando ' + F.formatNumber(displayed.length) +
          ' de ' + F.formatNumber(rows.length) + ' posições';
      }
      if ($('load-more-global')) {
        $('load-more-global').hidden = remaining <= 0;
        $('load-more-global').textContent = 'Carregar mais (' + F.formatNumber(remaining) + ')';
      }
    }
  }

  function updateStats(data) {
    if ($('stat-total')) $('stat-total').textContent = F.formatNumber(data.total);
    if ($('stat-msgs')) $('stat-msgs').textContent = F.formatNumber(data.totalMensagens);
    if ($('stat-updated')) $('stat-updated').textContent = F.timeAgo(data.atualizadoEm);
  }

  function setLoading(loading, initial = false) {
    const list = $('list-global');
    const button = $('refresh-global');
    if (list) {
      list.setAttribute('aria-busy', loading ? 'true' : 'false');
      if (loading && initial) {
        const podium = document.querySelector('.podium-section');
        if (podium) podium.hidden = true;
        if ($('podium-global')) $('podium-global').replaceChildren();
        if ($('list-footer')) $('list-footer').hidden = true;
        if ($('ranking-cap')) $('ranking-cap').textContent = 'Consultando posições';
        if ($('meta-label-global')) $('meta-label-global').textContent = 'Atualizando classificação';
        if ($('ranking-context')) $('ranking-context').textContent = 'Aguarde a consulta do critério selecionado.';
        list.innerHTML = '<div class="loading-state"><span class="loading-spinner" aria-hidden="true"></span><span>Carregando classificação...</span></div>';
      }
    }
    if (button) {
      button.disabled = loading;
      button.classList.toggle('is-loading', loading);
    }
  }

  function showError(message) {
    const list = $('list-global');
    if (!list) return;
    list.setAttribute('aria-busy', 'false');
    list.innerHTML = renderEmpty('Não foi possível carregar o ranking', message || 'Verifique sua conexão e tente novamente.', 'Tentar novamente');
    if ($('list-footer')) $('list-footer').hidden = true;
    const podium=document.querySelector('.podium-section');
    if(podium)podium.hidden=true;
    if($('ranking-cap'))$('ranking-cap').textContent='Indisponível';
  }

  function openModal(user) {
    if (!user) return;
    previousFocus = document.activeElement;
    const nome = user.nome || 'Participante';
    const progress = Math.min(100, Math.max(0, Number(user.xpProgresso) || 0));
    const level = Number(user.level) || 1;
    const telefone = user.telefoneOculto ? '' : String(user.telefone || '').replace(/\D/g, '');

    const openProfile = $('modal-open-profile');
    if (openProfile) {
      const profileQuery = user.username
        ? 'u=' + encodeURIComponent(user.username)
        : (user.profileId ? 'id=' + encodeURIComponent(user.profileId) : '');
      openProfile.hidden = !profileQuery;
      openProfile.href = profileQuery ? 'usuario.html?' + profileQuery : 'usuario.html';
    }

    $('modal-avatar').innerHTML = avatarContents(user);
    bindAvatarImages($('modal-avatar'));
    $('modal-name').textContent = nome;
    $('modal-rank-badge').textContent = '#' + F.formatNumber(user.posicao);
    $('modal-telefone').textContent = telefone
      ? '+' + telefone
      : (user.telefoneOculto ? 'Telefone ocultado pelo participante' : 'Telefone indisponível');
    const bio = $('modal-bio');
    bio.textContent = String(user.bio || '').trim();
    bio.hidden = !bio.textContent;

    $('modal-level').textContent = F.formatNumber(level);
    $('modal-xp').textContent = F.formatNumber(user.xp) + ' XP';
    $('modal-gold').textContent = F.formatNumber(user.gold) +
      (Number(user.gold) === 1 ? ' Prata' : ' Pratas');
    $('modal-msgs').textContent = F.formatNumber(user.mensagens);
    $('modal-xp-pct').textContent = progress + '%';
    $('modal-xp-next').textContent = F.formatNumber(user.xpRestante) +
      ' XP até ao nível ' + (level + 1);
    $('modal-xp-progress').setAttribute('aria-valuenow', String(progress));
    $('modal-xp-bar').style.width = '0%';

    const overlay = $('modal-overlay');
    overlay.classList.add('open');
    overlay.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
    requestAnimationFrame(() => {
      $('modal-xp-bar').style.width = progress + '%';
      $('modal-card').focus();
    });
  }

  function closeModal() {
    const overlay = $('modal-overlay');
    if (!overlay?.classList.contains('open')) return;
    overlay.classList.remove('open');
    overlay.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
    if (previousFocus?.isConnected) previousFocus.focus();
  }

  function bindModalEvents() {
    $('modal-close')?.addEventListener('click', closeModal);
    $('modal-close-btn')?.addEventListener('click', closeModal);
    $('modal-overlay')?.addEventListener('click', event => {
      if (event.target === $('modal-overlay')) closeModal();
    });
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape') closeModal();
      if (event.key !== 'Tab' || !$('modal-overlay')?.classList.contains('open')) return;
      const controls = [...$('modal-card').querySelectorAll('a[href], button:not(:disabled), input:not(:disabled), [tabindex="0"]')].filter(node => !node.hidden && node.getClientRects().length);
      if (!controls.length) { event.preventDefault(); $('modal-card').focus(); return; }
      const first = controls[0], last = controls[controls.length - 1];
      if (event.shiftKey && (document.activeElement === first || document.activeElement === $('modal-card'))) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    });
  }

  let toastTimeout;
  function showToast(message) {
    const toast = $('toast');
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add('show');
    clearTimeout(toastTimeout);
    toastTimeout = setTimeout(() => toast.classList.remove('show'), 2600);
  }

  window.TicoRankingView = Object.freeze({
    render,
    updateStats,
    setLoading,
    showError,
    openModal,
    bindModalEvents,
    showToast,
  });
})();
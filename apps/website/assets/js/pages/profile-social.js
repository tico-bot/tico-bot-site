(function () {
  'use strict';

  function apiBase() {
    return window.TICO_API_BASE || 'https://tico-bot-ks6e.onrender.com/api';
  }

  function mediaApiBase() {
    return window.TICO_MEDIA_API_BASE || apiBase();
  }

  const $ = id => document.getElementById(id);
  const profileViewsState = { offset: 0, hasMore: false, loading: false };

  function token() {
    try {
      const legacy = localStorage.getItem('jwt');
      if (legacy && !sessionStorage.getItem('piro_jwt')) sessionStorage.setItem('piro_jwt', legacy);
      if (legacy) localStorage.removeItem('jwt');
      return sessionStorage.getItem('piro_jwt');
    } catch {
      return null;
    }
  }

  async function requestFrom(base, path, options = {}) {
    const jwt = token();
    const response = await fetch(String(base || '') + path, {
      ...options,
      headers: {
        Accept: 'application/json',
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...(jwt ? { Authorization: 'Bearer ' + jwt } : {}),
      },
      credentials: 'omit',
      cache: 'no-store',
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = new Error((window.TicoPublicErrorMessage?.(data.error, 'Não foi possível concluir a operação.') ?? 'Não foi possível concluir a operação.'));
      error.status = response.status;
      error.path = path;
      throw error;
    }
    return data;
  }

  function request(path, options = {}) {
    return requestFrom(apiBase(), path, options);
  }

  function requestMedia(path, options = {}) {
    return requestFrom(mediaApiBase(), path, options);
  }

  function setMessage(message) {
    $('profile-private-msg').textContent = message || '';
  }

  function renderUnavailableState(message) {
    $('own-followers-count').textContent = '—';
    $('own-following-count').textContent = '—';
    $('own-pending-count').textContent = '—';
    $('profile-private-toggle').disabled = true;
    $('profile-view-history-toggle').disabled = true;
    $('open-profile-views').disabled = true;
    const badge = $('profile-privacy-label');
    if (badge) badge.textContent = 'Indisponível';
    setMessage(message);
  }

  let socialLoadSequence = 0;
  async function loadSocial({ force = false } = {}) {
    const sequence = ++socialLoadSequence, requestToken = token();
    if (!token()) {
      renderUnavailableState('Entre na sua conta para gerenciar a privacidade do perfil.');
      return;
    }

    let cached = false;
    try {
      const prepared = !force && window.TicoInteligente?.getCachedProfileStats?.();
      if (prepared?.data?.social) { renderSocial(prepared.data); cached = true; }
      const stats = window.TicoInteligente?.loadProfileStats
        ? await window.TicoInteligente.loadProfileStats({ force })
        : await Promise.all([
          request('/user/social/me'),
          requestMedia('/user/profile-views').catch(() => null),
        ]).then(([social, views]) => ({ social, views }));
      if (sequence !== socialLoadSequence || requestToken !== token()) return;
      renderSocial(stats);
    } catch (error) {
      if (sequence !== socialLoadSequence || requestToken !== token()) return;
      if (cached && error.status !== 401 && error.status !== 403) {
        $('profile-private-toggle').disabled = true;
        $('profile-view-history-toggle').disabled = true;
        setMessage('Últimas informações disponíveis. Não foi possível sincronizar agora.');
        return;
      }
      if (error.status === 404) {
        renderUnavailableState('As configurações de privacidade estão temporariamente indisponíveis. Tente novamente em instantes.');
        return;
      }
      renderUnavailableState(error.message || 'Não foi possível carregar as informações sociais.');
    }
  }

  function renderSocial(stats) {
    const social = stats?.social;
    if (!social) {
      const error = new Error(stats?.socialError?.message || 'Não foi possível carregar as informações sociais.');
      error.status = stats?.socialError?.status || 0;
      throw error;
    }

    $('profile-private-toggle').disabled = false;
    $('profile-private-toggle').checked = social.profilePrivate === true;
    $('profile-view-history-toggle').disabled = false;
    $('profile-view-history-toggle').checked = social.profileViewHistoryEnabled !== false;
    $('profile-view-history-msg').textContent = social.profileViewHistoryEnabled !== false
      ? 'Ativado por padrão. Você verá visitantes que também mantêm o histórico ativo.'
      : 'Desativado. Suas visitas não serão compartilhadas.';
    const badge = $('profile-privacy-label');
    if (badge) badge.textContent = social.profilePrivate ? 'Conta privada' : 'Conta pública';
    renderProfileCounters(stats.counters || {
      following: social.followingCount,
      followers: social.followersCount,
      views: stats.views?.total,
      viewsHasMore: stats.views?.hasMore === true,
      requests: social.pendingCount,
    });
    setMessage(social.profilePrivate
      ? 'Sua conta está privada. Novas pessoas precisam da sua aprovação.'
      : 'Sua conta está pública e qualquer pessoa pode seguir você.');
  }

  function formatProfileCounter(value) {
    const count = Number(value);
    return value === null || value === undefined || !Number.isSafeInteger(count) || count < 0
      ? '—' : new Intl.NumberFormat('pt-BR').format(count);
  }

  function renderProfileCounters(counters) {
    $('own-following-count').textContent = formatProfileCounter(counters?.following);
    $('own-followers-count').textContent = formatProfileCounter(counters?.followers);
    $('own-pending-count').textContent = formatProfileCounter(counters?.requests);
    renderProfileViewsSummary(counters?.views === null || counters?.views === undefined
      ? null : { total: counters.views, hasMore: counters.viewsHasMore === true });
  }

  function renderProfileViewsSummary(data) {
    if (!data) {
      $('profile-view-count').textContent = '—';
      return;
    }
    const count = new Intl.NumberFormat('pt-BR').format(data.total || 0);
    $('profile-view-count').textContent = data.hasMore ? count + '+' : count;
  }

  async function loadProfileViewsSummary() {
    try {
      if (window.TicoInteligente?.loadProfileCounters) {
        const counters = await window.TicoInteligente.loadProfileCounters({ force: true });
        renderProfileViewsSummary(counters?.views === null || counters?.views === undefined
          ? null : { total: counters.views, hasMore: counters.viewsHasMore === true });
        return;
      }
      const data = await requestMedia('/user/profile-views');
      renderProfileViewsSummary(data);
    } catch {
      renderProfileViewsSummary(null);
    }
  }

  async function updateProfileViewHistory() {
    const checkbox = $('profile-view-history-toggle');
    const message = $('profile-view-history-msg');
    const previous = !checkbox.checked;
    if (checkbox.checked && !window.confirm(
      'Ao ativar, você poderá ver quem visitar seu perfil e também permitirá que sua visita apareça para outras pessoas que ativaram o mesmo recurso. Deseja continuar?'
    )) {
      checkbox.checked = previous;
      return;
    }

    checkbox.disabled = true;
    message.textContent = 'Salvando preferência...';
    try {
      const result = await requestMedia('/user/profile-views/privacy', {
        method: 'PATCH',
        body: JSON.stringify({ profileViewHistoryEnabled: checkbox.checked }),
      });
      window.TicoInteligente?.invalidateProfileStats?.(); socialLoadSequence++;
      checkbox.checked = result.profileViewHistoryEnabled === true;
      message.textContent = checkbox.checked
        ? 'Histórico ativado. Somente visitas com adesão dos dois lados serão exibidas.'
        : 'Histórico desativado. Suas visitas e os registros associados foram apagados.';
      if (!checkbox.checked) {
        profileViewsState.offset = 0;
        profileViewsState.hasMore = false;
        $('profile-views-list').innerHTML = '<p>Ative o histórico para consultar visitantes.</p>';
      }
      await loadProfileViewsSummary();
    } catch (error) {
      checkbox.checked = previous;
      message.textContent = error.message || 'Não foi possível atualizar o histórico.';
    } finally {
      checkbox.disabled = false;
    }
  }

  function formatViewedAt(value) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return 'Data indisponível';
    return new Intl.DateTimeFormat('pt-BR', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  }

  function profileViewVisitorHtml(person) {
    const identifier = person.username ? 'u=' + encodeURIComponent(person.username)
      : 'id=' + encodeURIComponent(person.profileId || '');
    const name = escapeHtml(person.name || person.username || 'Participante');
    const handle = person.username ? '@' + escapeHtml(person.username) : 'Participante da comunidade';
    const source = window.TicoProfileAvatar?.url(person.profileId, person.avatarVersion);
    const avatar = source
      ? '<span class="connection-avatar has-profile-avatar"><img class="tico-profile-avatar-image" src="' + escapeHtml(source) + '" alt="" loading="lazy" decoding="async"></span>'
      : '<span class="connection-avatar">' + escapeHtml(String(person.name || 'U').trim().slice(0, 2).toUpperCase()) + '</span>';
    return '<a class="connection-row profile-view-visitor" href="usuario.html?' + identifier + '">' +
      avatar +
      '<span class="profile-view-visitor-copy"><strong>' + name + '</strong><small>' + handle + '</small></span>' +
      '<time datetime="' + escapeHtml(person.viewedAt) + '">' + escapeHtml(formatViewedAt(person.viewedAt)) + '</time>' +
      '</a>';
  }

  async function loadProfileViewsPage(reset = false) {
    const list = $('profile-views-list');
    if (profileViewsState.loading || (!reset && !profileViewsState.hasMore)) return;
    const offset = reset ? 0 : profileViewsState.offset;
    const loadButton = list.querySelector('#profile-views-load-more');
    profileViewsState.loading = true;
    if (loadButton) {
      loadButton.disabled = true;
      loadButton.textContent = 'Carregando...';
    }
    if (reset) list.innerHTML = '<p>Carregando visualizações...</p>';

    try {
      const query = offset > 0 ? '?offset=' + encodeURIComponent(offset) : '';
      const path = '/user/profile-views' + query;
      const data = window.TicoInteligente?.getJSON
        ? await window.TicoInteligente.getJSON(path, { force: true, base: mediaApiBase() })
        : await requestMedia(path);
      const count = new Intl.NumberFormat('pt-BR').format(data.total || 0);
      $('profile-view-count').textContent = data.hasMore ? count + '+' : count;
      if (!data.enabled) {
        profileViewsState.offset = 0;
        profileViewsState.hasMore = false;
        list.innerHTML = '<p>Ative o histórico em Editar Perfil para consultar visitantes.</p>';
        return;
      }
      if (reset) list.innerHTML = '';
      if (!data.visitors?.length && reset && !data.hasMore) {
        list.innerHTML = '<p>Nenhuma visualização elegível nos últimos 10 dias.</p>';
      } else if (data.visitors?.length) {
        list.insertAdjacentHTML('beforeend', data.visitors.map(profileViewVisitorHtml).join(''));
      }

      profileViewsState.offset = Number.isSafeInteger(data.nextOffset)
        ? data.nextOffset
        : offset + (data.visitors?.length || 0);
      profileViewsState.hasMore = data.hasMore === true;
      list.querySelector('#profile-views-load-more')?.remove();
      if (profileViewsState.hasMore) {
        const button = document.createElement('button');
        button.id = 'profile-views-load-more';
        button.className = 'profile-views-load-more';
        button.type = 'button';
        button.textContent = 'Carregar mais visitantes';
        list.append(button);
      }
    } catch (error) {
      const message = escapeHtml(error.message || 'Não foi possível carregar as visualizações.');
      if (reset) list.innerHTML = '<p>' + message + '</p>';
      else {
        const feedback = document.createElement('p');
        feedback.textContent = error.message || 'Não foi possível carregar mais visitantes.';
        list.append(feedback);
        const button = list.querySelector('#profile-views-load-more');
        if (button) {
          button.disabled = false;
          button.textContent = 'Tentar novamente';
        }
      }
    } finally {
      profileViewsState.loading = false;
    }
  }

  async function openProfileViews() {
    profileViewsState.offset = 0;
    profileViewsState.hasMore = false;
    $('profile-views-overlay').hidden = false;
    await loadProfileViewsPage(true);
  }

  async function updatePrivacy() {
    const checkbox = $('profile-private-toggle');
    const previous = !checkbox.checked;
    checkbox.disabled = true;
    setMessage('Salvando privacidade...');
    try {
      const result = await request('/user/profile-privacy', {
        method: 'PATCH',
        body: JSON.stringify({ profilePrivate: checkbox.checked }),
      });
      window.TicoInteligente?.invalidateProfileStats?.(); socialLoadSequence++;
      checkbox.checked = result.profilePrivate === true;
      const badge = $('profile-privacy-label');
      if (badge) badge.textContent = checkbox.checked ? 'Conta privada' : 'Conta pública';
      setMessage(checkbox.checked
        ? 'Conta privada ativada. Você precisará aprovar novos seguidores.'
        : 'Conta pública ativada. Qualquer pessoa poderá seguir você.');
    } catch (error) {
      checkbox.checked = previous;
      setMessage(error.message || 'Não foi possível atualizar a privacidade.');
    } finally {
      checkbox.disabled = false;
    }
  }

  function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, char => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    }[char]));
  }

  function connectionIdentifier(person) {
    return person.username || person.profileId || '';
  }

  function connectionHref(person) {
    const query = person.username
      ? 'u=' + encodeURIComponent(person.username)
      : 'id=' + encodeURIComponent(person.profileId || '');
    return 'usuario.html?' + query;
  }

  function connectionAvatarHtml(person) {
    const name = escapeHtml(String(person.name || 'U').trim().slice(0, 2).toUpperCase());
    const source = window.TicoProfileAvatar?.url(person.profileId, person.avatarVersion);
    const image = source
      ? '<img class="tico-profile-avatar-image" src="' + escapeHtml(source) + '" alt="" loading="lazy" decoding="async">'
      : name;
    return '<span class="connection-avatar' + (source ? ' has-profile-avatar' : '') + '">' + image + '</span>';
  }

  function normalizeConnectionSearch(value) {
    return String(value ?? '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLocaleLowerCase('pt-BR')
      .trim();
  }

  function filterOwnConnections() {
    const list = $('own-connections-list');
    const input = $('own-connections-search');
    const status = $('own-connections-search-status');
    if (!list || !input) return;

    const query = normalizeConnectionSearch(input.value);
    const rows = [...list.querySelectorAll('.connection-row')];
    let visibleCount = 0;

    rows.forEach(row => {
      const identity = row.querySelector('.connection-person');
      const searchableText = normalizeConnectionSearch(identity?.textContent || '');
      const matches = !query || searchableText.includes(query);
      row.hidden = !matches;
      if (matches) visibleCount += 1;
    });

    list.querySelector('.connections-search-empty')?.remove();
    if (query && rows.length && visibleCount === 0) {
      const empty = document.createElement('p');
      empty.className = 'connections-search-empty';
      empty.textContent = 'Nenhuma pessoa encontrada. Tente outro nome ou usuário.';
      list.append(empty);
    }

    if (status) {
      status.textContent = query
        ? visibleCount + (visibleCount === 1 ? ' resultado' : ' resultados')
        : '';
    }
  }

  function resetOwnConnectionsSearch() {
    const input = $('own-connections-search');
    const wrap = $('own-connections-search-wrap');
    const status = $('own-connections-search-status');
    if (input) input.value = '';
    if (status) status.textContent = '';
    if (wrap) wrap.hidden = true;
  }

  function renderOwnConnections(type, people) {
    const list = $('own-connections-list');
    if (!people.length) {
      const messages = {
        followers: 'Você ainda não tem seguidores.',
        following: 'Você ainda não está seguindo ninguém.',
        requests: 'Você não tem solicitações pendentes.',
      };
      list.innerHTML = '<p>' + messages[type] + '</p>';
      $('own-connections-search-wrap').hidden = true;
      $('own-connections-search-status').textContent = '';
      return;
    }

    list.innerHTML = people.map(person => {
      const identifier = connectionIdentifier(person);
      if (!identifier) return '';
      const name = escapeHtml(person.name || person.username || 'Participante');
      const handle = person.username ? '@' + escapeHtml(person.username) : 'Participante da comunidade';
      let actions = '';
      if (type === 'following') {
        actions = '<button class="connection-action-button" type="button" data-own-action="unfollow" data-identifier="' + escapeHtml(identifier) + '">Deixar de seguir</button>';
      } else if (type === 'requests') {
        actions = '<div class="connection-request-actions">' +
          '<button class="connection-action-button is-primary" type="button" data-own-action="accept" data-identifier="' + escapeHtml(identifier) + '">Aceitar</button>' +
          '<button class="connection-action-button" type="button" data-own-action="reject" data-identifier="' + escapeHtml(identifier) + '">Recusar</button>' +
          '</div>';
      }
      return '<article class="connection-row">' +
        '<a class="connection-person" href="' + connectionHref(person) + '">' +
          connectionAvatarHtml(person) +
          '<span><strong>' + name + '</strong><small>' + handle + '</small></span>' +
        '</a>' + actions + '</article>';
    }).join('');

    $('own-connections-search-wrap').hidden = !list.querySelector('.connection-row');
    filterOwnConnections();
  }

  async function openOwnConnections(type) {
    const overlay = $('own-connections-overlay');
    const title = type === 'followers' ? 'Seguidores'
      : type === 'following' ? 'Seguindo' : 'Solicitações';
    $('own-connections-title').textContent = title;
    resetOwnConnectionsSearch();
    $('own-connections-list').innerHTML = '<p>Carregando ' + title.toLowerCase() + '...</p>';
    overlay.hidden = false;

    try {
      const path = type === 'requests'
        ? '/user/follow-requests'
        : '/user/social/me/connections?type=' + type;
      const data = await request(path);
      const people = type === 'requests' ? (data.requests || []) : (data.connections || []);
      renderOwnConnections(type, people);
    } catch (error) {
      $('own-connections-list').innerHTML = '<p>' + escapeHtml(error.message || 'Não foi possível carregar esta lista.') + '</p>';
      resetOwnConnectionsSearch();
    }
  }

  async function handleOwnConnectionAction(button) {
    const action = button.dataset.ownAction;
    const identifier = button.dataset.identifier;
    if (!action || !identifier || button.disabled) return;
    button.disabled = true;
    button.textContent = 'Aguarde...';
    try {
      if (action === 'unfollow') {
        await request('/user/follow/' + encodeURIComponent(identifier), { method: 'DELETE' });
      } else {
        await request('/user/follow-requests/' + encodeURIComponent(identifier), {
          method: 'PATCH',
          body: JSON.stringify({ action }),
        });
      }
      window.dispatchEvent(new Event('tico-social-refresh'));
      await openOwnConnections(
        $('own-connections-title').textContent === 'Solicitações'
          ? 'requests'
          : $('own-connections-title').textContent === 'Seguindo' ? 'following' : 'followers',
      );
    } catch (error) {
      button.disabled = false;
      button.textContent = action === 'unfollow' ? 'Deixar de seguir' : action === 'accept' ? 'Aceitar' : 'Recusar';
      setMessage(error.message || 'Não foi possível atualizar esta conexão.');
    }
  }

  document.querySelectorAll('[data-own-connections]').forEach(button => {
    button.addEventListener('click', () => openOwnConnections(button.dataset.ownConnections));
  });
  $('own-connections-search')?.addEventListener('input', filterOwnConnections);
  $('own-connections-list')?.addEventListener('click', event => {
    const button = event.target.closest('[data-own-action]');
    if (button) void handleOwnConnectionAction(button);
  });
  $('own-connections-close')?.addEventListener('click', () => { $('own-connections-overlay').hidden = true; });
  $('own-connections-overlay')?.addEventListener('click', event => {
    if (event.target === $('own-connections-overlay')) $('own-connections-overlay').hidden = true;
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && $('own-connections-overlay')) $('own-connections-overlay').hidden = true;
    if (event.key === 'Escape' && $('profile-views-overlay')) $('profile-views-overlay').hidden = true;
  });

  $('profile-private-toggle')?.addEventListener('change', updatePrivacy);
  $('profile-view-history-toggle')?.addEventListener('change', updateProfileViewHistory);
  $('open-profile-views')?.addEventListener('click', openProfileViews);
  $('profile-views-list')?.addEventListener('click', event => {
    const button = event.target.closest('#profile-views-load-more');
    if (button) void loadProfileViewsPage(false);
  });
  $('profile-views-close')?.addEventListener('click', () => { $('profile-views-overlay').hidden = true; });
  $('profile-views-overlay')?.addEventListener('click', event => {
    if (event.target === $('profile-views-overlay')) $('profile-views-overlay').hidden = true;
  });
  let initialSocialLoadToken = null;

  function startSocialForActiveSession() {
    const currentToken = token();
    if (!currentToken || currentToken === initialSocialLoadToken) return;
    initialSocialLoadToken = currentToken;
    void loadSocial();
  }

  // /meupainel troca primeiro o token temporário por JWT. Não podemos tratar
  // a ausência momentânea do JWT como logout: aguardamos a sessão ser gravada.
  window.addEventListener('tico-auth-session-changed', startSocialForActiveSession);
  window.addEventListener('tico-auth-state-change', event => {
    if (event.detail?.member === true && event.detail?.verifying !== true) {
      startSocialForActiveSession();
    }
  });
  window.addEventListener('tico-social-refresh', () => { void loadSocial({ force: true }); });
  document.addEventListener('tico-auth-guard-verified', () => {
    if (token() && $('profile-edit-overlay')?.hidden !== false) void loadSocial();
  });
  startSocialForActiveSession();
})();

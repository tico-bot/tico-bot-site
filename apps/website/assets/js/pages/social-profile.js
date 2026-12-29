(function () {
  'use strict';

  const $ = id => document.getElementById(id);
  const state = { identifier: '', profile: null, loading: false, loadSequence: 0, connectionsRequests: new Map() };

  function apiBase(path = '') {
    const recordsProfileView = /^\/user\/profile\/[^/]+\/view$/.test(path);
    if (recordsProfileView) {
      return window.TICO_MEDIA_API_BASE
        || window.TICO_API_BASE
        || 'https://tico-media-api.onrender.com/api';
    }
    return window.TICO_API_BASE || 'https://tico-bot-ks6e.onrender.com/api';
  }

  function mediaApiBase() {
    return window.TICO_MEDIA_API_BASE || apiBase();
  }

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

  function headers(json = false) {
    const value = { Accept: 'application/json' };
    if (json) value['Content-Type'] = 'application/json';
    const jwt = token();
    if (jwt) value.Authorization = 'Bearer ' + jwt;
    return value;
  }

  async function requestFrom(base, path, options = {}) {
    const response = await fetch(String(base || '') + path, {
      ...options,
      headers: { ...headers(Boolean(options.body)), ...(options.headers || {}) },
      credentials: 'omit',
      cache: 'no-store',
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error((window.TicoPublicErrorMessage?.(data.error, 'Não foi possível concluir a operação.') ?? 'Não foi possível concluir a operação.'));
    return data;
  }

  function api(path, options = {}) {
    return requestFrom(apiBase(), path, options);
  }

  function mediaApi(path, options = {}) {
    return requestFrom(mediaApiBase(), path, options);
  }

  function initials(name) {
    const parts = String(name || 'U').trim().split(/\s+/).filter(Boolean);
    return (parts.length > 1 ? parts[0][0] + parts[parts.length - 1][0] : (parts[0] || 'U').slice(0, 2)).toUpperCase();
  }

  function formatNumber(value) {
    const number = Number(value);
    return new Intl.NumberFormat('pt-BR').format(Number.isFinite(number) ? Math.max(0, number) : 0);
  }

  function showToast(message) {
    const toast = $('social-toast');
    toast.textContent = message;
    toast.classList.add('show');
    window.clearTimeout(showToast.timer);
    showToast.timer = window.setTimeout(() => toast.classList.remove('show'), 2600);
  }

  function profileShareUrl() {
    const profile = state.profile;
    if (!profile) return null;

    const identifier = profile.username || profile.profileId || state.identifier;
    if (!identifier) return null;

    const url = new URL('usuario.html', window.location.href);
    url.search = '';
    url.searchParams.set(profile.username ? 'u' : 'id', identifier);
    return url.toString();
  }

  async function copyText(value) {
    if (navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(value);
        return;
      } catch {}
    }

    const temporary = document.createElement('textarea');
    temporary.value = value;
    temporary.setAttribute('readonly', '');
    temporary.style.position = 'fixed';
    temporary.style.opacity = '0';
    document.body.append(temporary);
    temporary.select();
    const copied = document.execCommand('copy');
    temporary.remove();
    if (!copied) throw new Error('O navegador não permitiu copiar o link.');
  }

  async function shareProfile() {
    const button = $('social-share-profile');
    const originalLabel = 'Compartilhar perfil';
    const url = profileShareUrl();
    if (!url || button.disabled) return;

    button.disabled = true;
    button.setAttribute('aria-label', 'Copiando link do perfil');
    button.title = 'Copiando link...';
    try {
      await copyText(url);
      button.setAttribute('aria-label', 'Link copiado');
      button.title = 'Link copiado';
      showToast('Link do perfil copiado. Pronto para compartilhar.');
      window.setTimeout(() => {
        button.setAttribute('aria-label', originalLabel);
        button.title = originalLabel;
      }, 1900);
    } catch (error) {
      button.setAttribute('aria-label', originalLabel);
      button.title = originalLabel;
      showToast(error.message || 'Não foi possível copiar o link do perfil.');
    } finally {
      button.disabled = false;
    }
  }

  function showError(message) {
    $('social-loading').hidden = true;
    $('social-profile-card').hidden = true;
    $('social-error').hidden = false;
    $('social-error-message').textContent = message;
    $('social-refresh-status').hidden = true;
    state.profile = null;
    window.TicoSocialProfileUpdates?.clear();
  }

  function activateProfileTab(tabName = 'posts') {
    const isStats = tabName === 'stats' && Boolean(state.profile?.stats);
    $('social-posts-tab').classList.toggle('is-active', !isStats);
    $('social-stats-tab').classList.toggle('is-active', isStats);
    $('social-posts-tab').setAttribute('aria-selected', String(!isStats));
    $('social-stats-tab').setAttribute('aria-selected', String(isStats));
    $('social-posts-tab').tabIndex = isStats ? -1 : 0;
    $('social-stats-tab').tabIndex = isStats ? 0 : -1;
    $('social-posts-panel').hidden = isStats;
    $('social-profile-details').hidden = !isStats;
  }

  function renderProfile(profile) {
    state.profile = profile;
    $('social-loading').hidden = true;
    $('social-error').hidden = true;
    $('social-profile-card').hidden = false;
    const handle = profile.username ? '@' + profile.username : 'Participante da comunidade';
    document.title = (profile.name || 'Participante') + ' — Tico Bot';

    if (window.TicoProfileAvatar) {
      window.TicoProfileAvatar.render($('social-avatar'), profile.name, profile.profileId, profile.avatarVersion);
    } else $('social-avatar').textContent = initials(profile.name);
    window.TicoSocialProfileUpdates?.clear();
    $('social-name').textContent = profile.name || profile.username || 'Participante';
    $('social-username').textContent = handle;
    const titleChip=$('social-cosmetic-title');if(titleChip){const shown=!profile.locked&&(!profile.blockStatus||profile.blockStatus==='none')&&profile.cosmeticTitle;titleChip.hidden=!shown;titleChip.textContent=shown?(profile.cosmeticTitle.emoji||'')+' '+profile.cosmeticTitle.name:'';}
    const showBio = !profile.locked && (!profile.blockStatus || profile.blockStatus === 'none');
    $('social-bio').textContent = showBio ? (profile.bio || '') : '';
    $('social-bio').hidden = !showBio || !profile.bio;
    $('social-privacy-badge').textContent = profile.profilePrivate ? 'Conta privada' : 'Conta pública';
    $('social-followers').textContent = formatNumber(profile.followersCount);
    $('social-following').textContent = formatNumber(profile.followingCount);
    const blocked = Boolean(profile.blockStatus && profile.blockStatus !== 'none');
    const restricted = Boolean(profile.locked || blocked);
    const hasStats = !restricted && Boolean(profile.stats);
    $('social-messages-metric').hidden = !hasStats;
    $('social-messages-count').textContent = hasStats ? formatNumber(profile.stats.messages) : '—';
    $('social-profile-content').hidden = restricted;
    $('social-stats-tab').hidden = !hasStats;
    activateProfileTab('posts');

    const followButton = $('social-follow-action');
    const blockStatus = profile.blockStatus || 'none';

    followButton.hidden = profile.isOwner || blocked;
    $('social-edit-own').hidden = !profile.isOwner;
    $('social-share-profile').hidden = profile.isOwner;
    $('social-more-action').hidden = profile.isOwner || blockStatus === 'blocked_you';
    $('social-more-action').disabled = false;
    $('social-share-profile').disabled = false;
    $('social-more-action').setAttribute('aria-expanded', 'false');
    $('social-more-menu').hidden = true;
    $('social-block-action').textContent = blockStatus === 'blocked_by_you' ? 'Desbloquear perfil' : 'Bloquear perfil';
    document.querySelectorAll('[data-connections]').forEach(button => {
      button.disabled = blocked;
    });
    followButton.classList.toggle('is-following', profile.followStatus === 'following' || profile.followStatus === 'accepted' || profile.followStatus === 'pending');
    followButton.disabled = false;

    if (profile.followStatus === 'pending') {
      followButton.textContent = 'Solicitação enviada · cancelar';
      followButton.dataset.action = 'cancel';
    } else if (profile.followStatus === 'following' || profile.followStatus === 'accepted') {
      followButton.textContent = 'Seguindo · deixar de seguir';
      followButton.dataset.action = 'unfollow';
    } else if (profile.profilePrivate) {
      followButton.textContent = 'Solicitar para seguir';
      followButton.dataset.action = 'follow';
    } else {
      followButton.textContent = 'Seguir';
      followButton.dataset.action = 'follow';
    }

    $('social-private-lock').hidden = !restricted;
    $('social-private-lock').querySelector('strong').textContent = 'Esta conta é privada';
    $('social-private-lock').querySelector('p').textContent = 'Envie uma solicitação para seguir. As informações ampliadas ficam disponíveis depois que o proprietário aprovar seu pedido.';
    if (hasStats) {
      $('social-level').textContent = formatNumber(profile.stats.level);
      $('social-xp').textContent = formatNumber(profile.stats.xp) + ' XP';
      $('social-messages').textContent = formatNumber(profile.stats.messages);
    } else {
      ['social-level','social-xp','social-messages'].forEach(id => { $(id).textContent = '-'; });
    }
    $('social-feedback').textContent = profile.isOwner
      ? 'Este é o seu perfil público. As configurações ficam na sua área pessoal.'
      : (blockStatus === 'blocked_by_you'
        ? 'Você bloqueou este perfil. Desbloqueie-o em Mais opções para voltar a interagir.'
        : blockStatus === 'blocked_you'
          ? 'Este perfil não está disponível para sua conta.'
          : (profile.profilePrivate && profile.locked
            ? 'Somente seguidores aprovados conseguem ver as informações ampliadas.'
            : ''));

    if (blockStatus !== 'none') {
      $('social-private-lock').hidden = false;
      $('social-private-lock').querySelector('strong').textContent = blockStatus === 'blocked_by_you'
        ? 'Você bloqueou este perfil'
        : 'Este perfil não está disponível';
      $('social-private-lock').querySelector('p').textContent = blockStatus === 'blocked_by_you'
        ? 'Você não poderá seguir nem ver as informações deste perfil enquanto o bloqueio estiver ativo.'
        : 'A interação com este perfil não está disponível.';
    }
  }

  async function loadProfile({ force = false } = {}) {
    const sequence = ++state.loadSequence;
    const params = new URLSearchParams(window.location.search);
    const byUsername = String(params.get('u') || '').trim().replace(/^@/, '').toLowerCase();
    const byId = String(params.get('id') || '').trim().toLowerCase();
    state.identifier = byUsername || byId;
    if (!/^(?:[a-z0-9_]{3,30}|[a-f0-9]{24})$/i.test(state.identifier)) {
      showError('Informe um perfil válido para abrir.');
      return;
    }
    const requestToken = token();
    const cacheScope = apiBase() + ':' + state.identifier;
    const cached = !force ? window.TicoSessionCache?.read('social-profile', cacheScope, 2 * 60 * 1000) : null;
    const preview = cached?.data?.profile;
    const status = $('social-refresh-status');
    // Dados ampliados de contas privadas nunca são reapresentados antes de nova autorização.
    const canPreview = Boolean(preview && !preview.profilePrivate && !preview.locked
      && (!preview.blockStatus || preview.blockStatus === 'none'));
    if (force) {
      window.TicoSessionCache?.remove('social-profile', cacheScope);
      ['following','followers'].forEach(type => window.TicoSessionCache?.remove('social-connections', cacheScope + ':' + type));
      $('connections-overlay').hidden = true;
      state.connectionsRequests.clear();
    }
    if (canPreview) {
      // Prévia limitada à identidade pública; autorização atual é necessária para
      // exibir conteúdo, estatísticas e habilitar interações.
      renderProfile({ ...preview, bio: '', stats: null });
      $('social-profile-content').hidden = true;
      $('social-follow-action').disabled = true;
      $('social-more-action').disabled = true;
      $('social-share-profile').disabled = true;
      document.querySelectorAll('[data-connections]').forEach(button => { button.disabled = true; });
      status.textContent = 'Atualizando informações do perfil…';
      status.hidden = false;
    } else {
      state.profile = null;
      window.TicoSocialProfileUpdates?.clear();
      $('social-profile-card').hidden = true;
      $('social-error').hidden = true;
      $('social-loading').hidden = false;
      status.hidden = true;
    }
    try {
      const data = await api('/user/profile/' + encodeURIComponent(state.identifier));
      if (sequence !== state.loadSequence || requestToken !== token()) return;
      if (!data.profile) throw new Error('Perfil não encontrado.');
      window.TicoSessionCache?.write('social-profile', cacheScope, { profile: data.profile });
      renderProfile(data.profile);
      status.hidden = true;
      void window.TicoSocialProfileUpdates?.load(data.profile);

      // A API só persiste a visita quando as duas contas aderiram ao recurso.
      // A falha de registro nunca deve bloquear a abertura do perfil público.
      if (token() && !data.profile.isOwner) {
        mediaApi('/user/profile/' + encodeURIComponent(state.identifier) + '/view', {
          method: 'POST',
        }).catch(() => {});
      }
    } catch (error) {
      if (sequence !== state.loadSequence || requestToken !== token()) return;
      // Em caso de erro, não exibir dados possivelmente revogados.
      window.TicoSessionCache?.remove('social-profile', cacheScope);
      showError(error.message || 'Não foi possível carregar este perfil.');
    }
  }

  async function toggleFollow() {
    const profile = state.profile;
    if (!profile || profile.isOwner || state.loading) return;
    if (!token()) {
      showToast('Entre na sua conta para seguir pessoas.');
      return;
    }
    const button = $('social-follow-action');
    const action = button.dataset.action;
    const remove = action === 'cancel' || action === 'unfollow';
    state.loading = true;
    button.disabled = true;
    button.textContent = remove ? 'Atualizando...' : 'Enviando...';
    try {
      if (remove) {
        await api('/user/follow/' + encodeURIComponent(state.identifier), { method: 'DELETE' });
        showToast(action === 'cancel' ? 'Solicitação cancelada.' : 'Você deixou de seguir este perfil.');
      } else {
        const result = await api('/user/follow/' + encodeURIComponent(state.identifier), { method: 'POST' });
        showToast(result.status === 'pending' ? 'Solicitação enviada.' : 'Você está seguindo este perfil.');
      }
      await loadProfile({ force: true });
      window.dispatchEvent(new Event('tico-social-refresh'));
    } catch (error) {
      showToast(error.message || 'Não foi possível atualizar o acompanhamento.');
      button.disabled = false;
      renderProfile(profile);
    } finally {
      state.loading = false;
    }
  }

  function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, char => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    }[char]));
  }

  async function toggleBlock() {
    const profile = state.profile;
    if (!profile || profile.isOwner || state.loading) return;
    if (!token()) {
      showToast('Entre na sua conta para bloquear perfis.');
      return;
    }
    const blockedByYou = profile.blockStatus === 'blocked_by_you';
    if (!blockedByYou && !window.confirm('Bloquear este perfil? Vocês deixarão de seguir um ao outro e não poderão voltar a seguir enquanto o bloqueio estiver ativo.')) return;

    const button = $('social-block-action');
    state.loading = true;
    button.disabled = true;
    try {
      await api('/user/block/' + encodeURIComponent(state.identifier), {
        method: blockedByYou ? 'DELETE' : 'POST',
      });
      showToast(blockedByYou ? 'Perfil desbloqueado.' : 'Perfil bloqueado.');
      await loadProfile({ force: true });
      window.dispatchEvent(new Event('tico-social-refresh'));
    } catch (error) {
      showToast(error.message || 'Não foi possível atualizar o bloqueio.');
    } finally {
      button.disabled = false;
      state.loading = false;
    }
  }

  function openReportDialog() {
    if (!token()) {
      showToast('Entre na sua conta para denunciar perfis.');
      return;
    }
    $('social-more-menu').hidden = true;
    $('social-more-action').setAttribute('aria-expanded', 'false');
    $('social-report-feedback').textContent = '';
    $('social-report-form').reset();
    $('social-report-overlay').hidden = false;
    $('social-report-reason').focus();
  }

  async function submitReport(event) {
    event.preventDefault();
    if (!state.profile || state.profile.isOwner) return;
    const button = $('social-report-submit');
    const feedback = $('social-report-feedback');
    const reason = $('social-report-reason').value;
    const details = $('social-report-details').value.trim();
    if (!reason) {
      feedback.textContent = 'Selecione o motivo da denúncia.';
      return;
    }

    button.disabled = true;
    button.textContent = 'Enviando...';
    feedback.textContent = 'A enviar denúncia...';
    try {
      await api('/user/report/' + encodeURIComponent(state.identifier), {
        method: 'POST',
        body: JSON.stringify({ reason, details }),
      });
      feedback.textContent = 'Denúncia enviada para análise.';
      showToast('Obrigado. A denúncia foi registada.');
      window.setTimeout(() => { $('social-report-overlay').hidden = true; }, 1100);
    } catch (error) {
      feedback.textContent = error.message || 'Não foi possível enviar a denúncia.';
    } finally {
      button.disabled = false;
      button.textContent = 'Enviar denúncia';
    }
  }

  function connectionAvatarHtml(person) {
    const source = window.TicoProfileAvatar?.url(person.profileId, person.avatarVersion);
    if (!source) return '<span class="connection-avatar">' + escapeHtml(initials(person.name)) + '</span>';
    return '<span class="connection-avatar has-profile-avatar"><img class="tico-profile-avatar-image" src="' + escapeHtml(source) + '" alt="" loading="lazy" decoding="async"></span>';
  }

  function renderConnections(data) {
    const people = Array.isArray(data.connections) ? data.connections : [];
    if (!people.length) {
      $('connections-list').innerHTML = '<p>Ainda não há contas nesta lista.</p>';
      return;
    }
    $('connections-list').innerHTML = people.map(person => {
      const name = escapeHtml(person.name || person.username || 'Participante');
      const handle = person.username ? '@' + escapeHtml(person.username) : 'Participante da comunidade';
      const query = person.username
        ? 'u=' + encodeURIComponent(person.username)
        : 'id=' + encodeURIComponent(person.profileId || '');
      return '<a class="connection-row" href="usuario.html?' + query + '">' +
        connectionAvatarHtml(person) +
        '<span><strong>' + name + '</strong><small>' + handle + '</small></span></a>';
    }).join('');
  }

  async function openConnections(type) {
    const overlay = $('connections-overlay');
    const identifier = state.identifier;
    const requestToken = token();
    const sequence = state.loadSequence;
    const cacheScope = apiBase() + ':' + identifier + ':' + type;
    const cached = window.TicoSessionCache?.read('social-connections', cacheScope, 2 * 60 * 1000);
    $('connections-title').textContent = type === 'followers' ? 'Seguidores' : 'Seguindo';
    overlay.hidden = false;
    if (cached?.data && Array.isArray(cached.data.connections)) {
      renderConnections(cached.data);
      if (cached.age <= 20 * 1000) return;
    } else {
      $('connections-list').innerHTML = '<p>Carregando conexões...</p>';
    }

    const requestKey = identifier + ':' + type;
    if (state.connectionsRequests.has(requestKey)) return state.connectionsRequests.get(requestKey);
    const request = (async () => {
      try {
        const data = await api('/user/profile/' + encodeURIComponent(identifier) + '/connections?type=' + type);
        if (requestToken !== token() || sequence !== state.loadSequence || identifier !== state.identifier || overlay.hidden
            || $('connections-title').textContent !== (type === 'followers' ? 'Seguidores' : 'Seguindo')) return;
        if (!Array.isArray(data.connections)) throw new Error('Não foi possível carregar a lista. Tente novamente.');
        window.TicoSessionCache?.write('social-connections', cacheScope, data);
        renderConnections(data);
      } catch (error) {
        if (!cached?.data && requestToken === token() && sequence === state.loadSequence && identifier === state.identifier && !overlay.hidden) {
          $('connections-list').innerHTML = '<p>' + escapeHtml(error.message || 'Lista indisponível.') + '</p>';
        }
      } finally {
        if (state.connectionsRequests.get(requestKey) === request) state.connectionsRequests.delete(requestKey);
      }
    })();
    state.connectionsRequests.set(requestKey, request);
    return request;
  }

  $('social-retry').addEventListener('click', () => loadProfile({ force: true }));
  window.addEventListener('tico-auth-session-changed', () => loadProfile({ force: true }));
  $('social-follow-action').addEventListener('click', toggleFollow);
  $('social-share-profile').addEventListener('click', shareProfile);
  document.querySelectorAll('[data-profile-tab]').forEach(button => {
    button.addEventListener('click', () => activateProfileTab(button.dataset.profileTab));
    button.addEventListener('keydown', event => {
      if (!['ArrowLeft','ArrowRight','Home','End'].includes(event.key)) return;
      const visible = [...document.querySelectorAll('[data-profile-tab]')].filter(tab => !tab.hidden);
      const current = visible.indexOf(button);
      const next = event.key === 'Home' ? visible[0] : event.key === 'End' ? visible.at(-1)
        : visible[(current + (event.key === 'ArrowRight' ? 1 : visible.length - 1)) % visible.length];
      if (!next) return;
      event.preventDefault();
      activateProfileTab(next.dataset.profileTab);
      next.focus();
    });
  });
  $('social-more-action').addEventListener('click', () => {
    const menu = $('social-more-menu');
    menu.hidden = !menu.hidden;
    $('social-more-action').setAttribute('aria-expanded', String(!menu.hidden));
  });
  document.addEventListener('click', event => {
    if (!event.target.closest('.social-more-wrap')) {
      $('social-more-menu').hidden = true;
      $('social-more-action').setAttribute('aria-expanded', 'false');
    }
  });
  $('social-block-action').addEventListener('click', toggleBlock);
  $('social-report-open').addEventListener('click', openReportDialog);
  $('social-report-form').addEventListener('submit', submitReport);
  $('social-report-close').addEventListener('click', () => { $('social-report-overlay').hidden = true; });
  $('social-report-overlay').addEventListener('click', event => {
    if (event.target === $('social-report-overlay')) $('social-report-overlay').hidden = true;
  });
  document.querySelectorAll('[data-connections]').forEach(button => {
    button.addEventListener('click', () => openConnections(button.dataset.connections));
  });
  $('connections-close').addEventListener('click', () => { $('connections-overlay').hidden = true; });
  $('connections-overlay').addEventListener('click', event => {
    if (event.target === $('connections-overlay')) $('connections-overlay').hidden = true;
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      $('connections-overlay').hidden = true;
      $('social-report-overlay').hidden = true;
      $('social-more-menu').hidden = true;
      $('social-more-action').setAttribute('aria-expanded', 'false');
    }
  });

  loadProfile();
})();

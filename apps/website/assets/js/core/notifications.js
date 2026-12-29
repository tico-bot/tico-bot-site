'use strict';

(() => {
  if (window.__ticoNotificationsInitialized) return;
  window.__ticoNotificationsInitialized = true;

  const scriptUrl = document.currentScript?.src || new URL('assets/js/core/notifications.js', location.href).href;
  const styleUrl = new URL('../../css/shared/notifications.css?v=20261228-nav-lote2', scriptUrl).href;
  if (!document.querySelector('link[data-tico-notifications-style]')) {
    const stylesheet = document.createElement('link');
    stylesheet.rel = 'stylesheet';
    stylesheet.href = styleUrl;
    stylesheet.dataset.ticoNotificationsStyle = 'true';
    document.head.append(stylesheet);
  }

  const host = document.createElement('div');
  host.className = 'profile-notification-anchor tico-notifications-anchor';
  host.hidden = true;
  host.innerHTML = [
    '<button id="toggle-notifications" class="profile-notification-toggle" type="button" aria-controls="notifications-panel" aria-expanded="false" aria-label="Notificações">',
    '  <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"></path><path d="M10 21h4"></path></svg>',
    '  <span>Notificações</span><span id="notifications-unread-badge" class="profile-notification-badge" hidden>0</span>',
    '</button>',
    '<a id="tico-notification-account" class="tico-notification-account" href="perfil.html" aria-label="Abrir meu perfil" hidden>',
    '  <span id="tico-notification-account-avatar" class="tico-notification-account-avatar"><span class="tico-notification-account-fallback">U</span></span>',
    '  <span class="tico-notification-account-copy"><strong id="tico-notification-account-name">Minha conta</strong><small id="tico-notification-account-username">Perfil</small></span>',
    '</a>',
    '<section id="notifications-panel" class="profile-notifications-panel" aria-label="Central de notificações" aria-hidden="true" hidden>',
    '  <header class="profile-notifications-head"><div><span class="profile-eyebrow">CENTRAL</span><h2>Notificações</h2></div>',
    '    <div class="profile-notifications-head-actions"><button id="notifications-mark-read" class="notifications-mark-read" type="button" disabled>Marcar todas como lidas</button><button id="close-notifications" class="notifications-close" type="button" aria-label="Fechar notificações">&times;</button></div>',
    '  </header>',
    '  <div id="notifications-list" class="profile-notifications-list" role="status" aria-live="polite" aria-busy="true"><p class="notification-empty">Carregando notificações...</p></div>',
    '</section>',
  ].join('');

  const topbar = document.querySelector('.profile-topbar-actions') || document.querySelector('.top-nav .nav-inner')
    || document.querySelector('.checkout-page .com-nav, .group-panel .gp-topbar, .com-nav:has([data-session-entry])');
  if (topbar) {
    host.classList.add('tico-notifications-anchor--topbar');
    topbar.append(host);
  } else {
    host.classList.add('tico-notifications-anchor--floating');
    document.body.append(host);
  }

  const toggle = host.querySelector('#toggle-notifications');
  const panel = host.querySelector('#notifications-panel');
  // O painel fica no nível superior do documento para escapar das camadas
  // criadas por cabeçalhos com blur, transforms ou animações.
  document.body.append(panel);
  const closeButton = panel.querySelector('#close-notifications');
  const markReadButton = panel.querySelector('#notifications-mark-read');
  const list = panel.querySelector('#notifications-list');
  const badge = host.querySelector('#notifications-unread-badge');
  const accountLink = host.querySelector('#tico-notification-account');
  const accountAvatar = host.querySelector('#tico-notification-account-avatar');
  const accountName = host.querySelector('#tico-notification-account-name');
  const accountUsername = host.querySelector('#tico-notification-account-username');

  let memberAuthenticated = false;
  let accountSignInRequired = false;
  let refreshSequence = 0;
  let accountRequestSequence = 0;
  let accountToken = null;
  let currentAccount = null;
  let accountLoadedAt = 0;
  let closeTimer = null;
  let refreshPromise = null;
  let refreshToken = null;
  const NOTIFICATION_CACHE_MAX_AGE_MS = 2 * 60 * 1000;
  const NOTIFICATION_CACHE_FRESH_MS = 12 * 1000;

  function readToken() {
    try {
      const legacy = window.localStorage.getItem('jwt');
      if (legacy && !window.sessionStorage.getItem('piro_jwt')) {
        window.sessionStorage.setItem('piro_jwt', legacy);
      }
      if (legacy) window.localStorage.removeItem('jwt');
      return window.sessionStorage.getItem('piro_jwt');
    } catch {
      return null;
    }
  }

  function hasAccountSession() {
    const token = readToken();
    if (!token) return false;
    try {
      const payloadPart = token.split('.')[1];
      if (!payloadPart) return false;
      const normalized = payloadPart.replace(/-/g, '+').replace(/_/g, '/');
      const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '=');
      const payload = JSON.parse(window.atob(padded));
      return payload?.tokenType !== 'profile';
    } catch {
      return false;
    }
  }

  function apiBase() {
    return window.TICO_API_BASE || 'https://tico-bot-ks6e.onrender.com/api';
  }

  async function request(path, options = {}) {
    const token = readToken();
    const response = await window.fetch(apiBase() + path, {
      ...options,
      headers: {
        Accept: 'application/json',
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: 'Bearer ' + token } : {}),
      },
      credentials: 'omit',
      cache: 'no-store',
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = new Error((window.TicoPublicErrorMessage?.(data.error, 'Não foi possível carregar os recursos sociais.') ?? 'Não foi possível carregar os recursos sociais.'));
      error.status = response.status;
      throw error;
    }
    return data;
  }

  function mediaApiBase() {
    return String(window.TICO_MEDIA_API_BASE || '').replace(/\/+$/, '');
  }

  function accountAvatarUrl(profileId, version) {
    if (window.TicoProfileAvatar?.url) return window.TicoProfileAvatar.url(profileId, version);
    const id = String(profileId || '').toLowerCase();
    const base = mediaApiBase();
    if (!/^[a-f0-9]{24}$/.test(id) || !base) return null;
    return base + '/user/avatar/' + encodeURIComponent(id)
      + '?v=' + encodeURIComponent(String(version || Date.now()));
  }

  function renderAccountAvatar(profile = {}, version, removed = false) {
    const name = String(profile.displayName || profile.name || profile.nome || profile.username || 'U');
    const fallback = document.createElement('span');
    fallback.className = 'tico-notification-account-fallback';
    fallback.textContent = name.trim().split(/\s+/).filter(Boolean)
      .slice(0, 2).map(part => part[0]).join('').toUpperCase() || 'U';
    accountAvatar.replaceChildren(fallback);

    const activeVersion = version || profile.avatarVersion || profile.avatarUpdatedAt || null;
    const cachedSource = profile.avatarUrl
      && String(profile.avatarUrlVersion || '') === String(activeVersion || '')
      ? profile.avatarUrl : null;
    const source = removed ? null : cachedSource || accountAvatarUrl(profile.profileId, activeVersion);
    if (!source) return;
    const image = document.createElement('img');
    image.className = 'tico-notification-account-image';
    image.alt = '';
    image.setAttribute('aria-hidden', 'true');
    image.decoding = 'async';
    image.loading = 'eager';
    image.addEventListener('load', () => { fallback.hidden = true; }, { once: true });
    image.addEventListener('error', () => image.remove(), { once: true });
    image.src = source;
    accountAvatar.append(image);
  }

  function renderAccount(profile = {}, version) {
    currentAccount = { ...(currentAccount || {}), ...profile };
    const name = String(currentAccount.displayName || currentAccount.nome
      || currentAccount.username || 'Minha conta').trim();
    const username = String(currentAccount.username || '').trim().replace(/^@+/, '');
    const prefix = window.location.pathname.toLowerCase().includes('/jogos/') ? '../' : '';
    accountName.textContent = name || 'Minha conta';
    accountUsername.textContent = username ? '@' + username : 'Conta Tico Bot';
    accountLink.href = prefix + 'perfil.html';
    accountLink.setAttribute('aria-label', 'Abrir o perfil de ' + (name || 'Minha conta'));
    accountLink.hidden = false;
    renderAccountAvatar(currentAccount, version || currentAccount.avatarVersion);
    window.TicoSessionCache?.write('notification-account', apiBase(), currentAccount);
  }

  function clearAccount() {
    currentAccount = null;
    accountToken = null;
    accountLoadedAt = 0;
    accountLink.hidden = true;
    accountAvatar.replaceChildren();
    accountRequestSequence += 1;
  }

  async function loadAccount() {
    const token = readToken();
    if (!memberAuthenticated || !token) return;
    if (currentAccount && accountToken === token && Date.now() - accountLoadedAt < 60 * 1000) return;

    const cached = window.TicoSessionCache?.read('notification-account', apiBase(), 5 * 60 * 1000);
    if (cached?.data && typeof cached.data === 'object') {
      accountToken = token;
      accountLoadedAt = Date.now();
      renderAccount(cached.data, cached.data.avatarVersion);
      if (cached.age <= 60 * 1000) return;
    }

    const sequence = ++accountRequestSequence;
    try {
      // O Tico Inteligente compartilha a sessão autenticada e prepara o avatar em segundo plano.
      const centralProfilePromise = window.TicoInteligente?.getAccountIdentity?.()
        || window.TicoInteligente?.getUserProfile?.();
      const centralProfile = centralProfilePromise
        ? await centralProfilePromise.catch(() => null)
        : null;
      if (sequence !== accountRequestSequence || !memberAuthenticated || token !== readToken()) return;
      if (centralProfile && typeof centralProfile === 'object') {
        accountToken = token;
        accountLoadedAt = Date.now();
        renderAccount(centralProfile, centralProfile.avatarVersion);
        return;
      }

      const verified = await window.TICO_USER_PROFILE_PROMISE?.catch(() => null);
      if (sequence !== accountRequestSequence || !memberAuthenticated || token !== readToken()) return;
      const profile = verified?.valid && verified.token === token ? verified.profile : null;
      if (profile && typeof profile === 'object') {
        accountToken = token;
        accountLoadedAt = Date.now();
        renderAccount(profile, profile.avatarVersion);
        return;
      }
      if (currentAccount && accountToken === token) return;
      const freshProfile = await request('/user/me');
      if (sequence !== accountRequestSequence || !memberAuthenticated || token !== readToken()) return;
      accountToken = token;
      accountLoadedAt = Date.now();
      renderAccount(freshProfile, freshProfile.avatarVersion);
    } catch {
      if (sequence === accountRequestSequence && !currentAccount) accountLink.hidden = true;
    }
  }

  function setBadge(count) {
    const unread = Math.max(0, Number(count) || 0);
    badge.textContent = unread > 99 ? '99+' : String(unread);
    badge.hidden = unread === 0;
    toggle.setAttribute('aria-label', unread
      ? 'Notificações, ' + unread + ' não lidas'
      : 'Notificações');
    markReadButton.disabled = unread === 0;
  }

  function profileUrl(actor) {
    if (!actor) return '';
    const prefix = /\/Jogos\//i.test(window.location.pathname) ? '../' : '';
    if (actor.username) return prefix + 'usuario.html?u=' + encodeURIComponent(actor.username);
    if (actor.profileId) return prefix + 'usuario.html?id=' + encodeURIComponent(actor.profileId);
    return '';
  }

  function formatDate(value) {
    if (!value) return '';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '';
    return new Intl.DateTimeFormat('pt-BR', {
      day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit',
    }).format(date);
  }

  function showMessage(container, message, unavailable = false) {
    container.replaceChildren();
    const item = document.createElement('p');
    item.className = unavailable ? 'notification-empty is-unavailable' : 'notification-empty';
    item.textContent = message;
    container.append(item);
  }

  function initialsForActor(name) {
    if (window.TicoProfileAvatar?.initials) return window.TicoProfileAvatar.initials(name);
    const parts = String(name || 'U').trim().split(/\s+/).filter(Boolean);
    return (parts.length > 1
      ? parts[0][0] + parts[parts.length - 1][0]
      : (parts[0] || 'U').slice(0, 2)).toUpperCase();
  }

  function notificationAvatar(actor) {
    if (!actor) return null;
    const avatar = document.createElement('span');
    avatar.className = 'notification-item-avatar';
    avatar.setAttribute('aria-hidden', 'true');

    const fallback = document.createElement('span');
    fallback.className = 'notification-item-avatar-fallback';
    fallback.textContent = initialsForActor(actor.name);
    avatar.append(fallback);

    const profileId = String(actor.profileId || '').toLowerCase();
    const source = window.TicoProfileAvatar?.url?.(profileId)
      || (/^[a-f0-9]{24}$/.test(profileId) && mediaApiBase()
        ? mediaApiBase() + '/user/avatar/' + encodeURIComponent(profileId)
        : null);
    if (!source) return avatar;

    const image = document.createElement('img');
    image.className = 'notification-item-avatar-image';
    image.alt = '';
    image.loading = 'lazy';
    image.decoding = 'async';
    image.addEventListener('load', () => { fallback.hidden = true; }, { once: true });
    image.addEventListener('error', () => image.remove(), { once: true });
    image.src = source;
    avatar.append(image);
    return avatar;
  }

  function renderNotifications(items, requests = []) {
    list.replaceChildren();
    const notifications = Array.isArray(items) ? items : [];
    const pendingRequests = (Array.isArray(requests) ? requests : [])
      .map(person => {
        const identifier = getIdentifier(person);
        if (!identifier) return null;
        const actor = {
          name: person.name || person.username || 'Alguém',
          username: person.username || null,
          profileId: person.profileId || null,
        };
        const identifiers = [actor.username, actor.profileId].filter(Boolean);
        const previous = notifications.find(item => item.type === 'follow_request'
          && [item.actor?.username, item.actor?.profileId]
            .some(value => value && identifiers.includes(value)));
        return {
          ...(previous || {}),
          id: previous?.id || 'follow-request-' + identifier,
          type: 'follow_request',
          title: 'Novo pedido para acompanhar você',
          message: actor.name + ' deseja acompanhar seu perfil.',
          actor,
          createdAt: previous?.createdAt || person.createdAt || null,
          requestIdentifier: identifier,
          read: previous ? previous.read : false,
        };
      })
      .filter(Boolean);

    // Troca a notificação do mesmo autor pelo cartão acionável, sem ocultar
    // notificações antigas de pedidos já resolvidos.
    const pendingIdentifiers = new Set(pendingRequests.flatMap(item => (
      [item.actor?.username, item.actor?.profileId]
        .filter(Boolean).map(value => String(value).toLowerCase())
    )));
    const combined = [
      ...pendingRequests,
      ...notifications.filter(item => {
        if (item.type !== 'follow_request') return true;
        const identifiers = [item.actor?.username, item.actor?.profileId]
          .filter(Boolean).map(value => String(value).toLowerCase());
        return !identifiers.some(value => pendingIdentifiers.has(value));
      }),
    ];
    combined.sort((a, b) => {
      const aTime = Date.parse(a.createdAt || '');
      const bTime = Date.parse(b.createdAt || '');
      if (!Number.isFinite(aTime)) return Number.isFinite(bTime) ? -1 : 0;
      if (!Number.isFinite(bTime)) return 1;
      return bTime - aTime;
    });

    if (!combined.length) {
      showMessage(list, 'Nenhuma notificação por enquanto.');
      return;
    }

    for (const item of combined) {
      const card = document.createElement('article');
      card.className = 'notification-item' + (item.read ? '' : ' is-unread')
        + (item.type === 'ppp_match' ? ' is-ppp-match'
          : item.type === 'ppp_interest' ? ' is-ppp-interest' : '');
      card.style.setProperty('--notification-order', String(list.childElementCount));

      const marker = document.createElement('span');
      marker.className = 'notification-item-marker';
      marker.setAttribute('aria-hidden', 'true');
      marker.textContent = item.type === 'ppp_match' ? '✦'
        : item.type === 'ppp_interest' ? '♡'
          : item.type === 'follow_accepted' ? '✓'
            : item.type === 'follow_rejected' ? '–'
              : item.type === 'follow_request' ? '↗'
                : item.type === 'note_mention' ? '@' : '+';

      const body = document.createElement('div');
      body.className = 'notification-item-content';
      const historicalRequest = item.type === 'follow_request' && !item.requestIdentifier;
      const title = document.createElement('strong');
      title.textContent = historicalRequest ? 'Pedido de acompanhamento'
        : item.title || 'Atualização social';
      const message = document.createElement('p');
      message.textContent = historicalRequest
        ? (item.actor?.name || 'Alguém') + ' enviou um pedido para acompanhar seu perfil.'
        : item.message || '';
      body.append(title, message);
      const formattedDate = formatDate(item.createdAt);
      if (formattedDate) {
        const date = document.createElement('time');
        date.className = 'notification-item-date';
        date.textContent = formattedDate;
        body.append(date);
      }

      const action = document.createElement('div');
      action.className = 'notification-item-action';
      const url = profileUrl(item.actor);
      if (item.type === 'follow_request' && item.requestIdentifier) {
        const controls = document.createElement('div');
        controls.className = 'notification-request-actions';
        for (const actionName of ['accept', 'reject']) {
          const button = document.createElement('button');
          button.type = 'button';
          button.dataset.action = actionName;
          button.dataset.identifier = item.requestIdentifier;
          button.textContent = actionName === 'accept' ? 'Aceitar' : 'Recusar';
          controls.append(button);
        }
        action.append(controls);
      } else if (item.action === 'notes') {
        const link = document.createElement('a');
        const prefix = window.location.pathname.toLowerCase().includes('/jogos/') ? '../' : '';
        link.href = prefix + 'buscar.html?notes=replies';
        link.textContent = 'Ver resposta';
        action.append(link);
      } else if (item.action === 'note_mention' && /^[a-f0-9]{24}$/i.test(String(item.resourceId || ''))) {
        const link = document.createElement('a');
        const prefix = window.location.pathname.toLowerCase().includes('/jogos/') ? '../' : '';
        link.href = prefix + 'buscar.html?notes=tagged&note=' + encodeURIComponent(item.resourceId);
        link.textContent = 'Ver Nota';
        action.append(link);
      } else if (url) {
        const link = document.createElement('a');
        link.href = url;
        link.textContent = 'Ver perfil';
        action.append(link);
      }
      card.append(notificationAvatar(item.actor) || marker, body);
      if (action.childElementCount) card.append(action);
      list.append(card);
    }
  }

  function getIdentifier(person) {
    return person?.username || person?.profileId || '';
  }

  function socialApiUnavailable(error) {
    if (error.status === 404) {
      return 'As notificações estão temporariamente indisponíveis. Tente novamente em instantes.';
    }
    if (error.status === 401 || error.status === 403) {
      return 'Sua sessão precisa ser renovada. Entre novamente para consultar as notificações.';
    }
    return window.TicoPublicErrorMessage?.(error.message, 'Não foi possível carregar os recursos sociais.') ?? (error.message || 'Não foi possível carregar os recursos sociais.');
  }

  function applyNotificationSnapshot(data = {}) {
    if (Array.isArray(data.notifications)) setBadge(data.unreadCount);
    if (Array.isArray(data.notifications) || Array.isArray(data.requests)) {
      renderNotifications(data.notifications || [], data.requests || []);
    }
  }

  function appendLoadNotice(message) {
    const notice = document.createElement('p');
    notice.className = 'notification-empty is-unavailable';
    notice.textContent = message;
    list.append(notice);
  }

  async function refresh({ force = false } = {}) {
    if (!memberAuthenticated || !readToken()) return;
    const token = readToken();
    const cached = window.TicoSessionCache?.read(
      'notifications', apiBase(), NOTIFICATION_CACHE_MAX_AGE_MS,
    );
    if (cached?.data) applyNotificationSnapshot(cached.data);
    if (refreshPromise && refreshToken === token) return refreshPromise;
    if (!force && cached && cached.age <= NOTIFICATION_CACHE_FRESH_MS) return;

    const sequence = ++refreshSequence;
    refreshToken = token;
    list.setAttribute('aria-busy', 'true');
    refreshPromise = (async () => {
      const read = path => window.TicoInteligente?.getJSON(path, { force }) || request(path);
      const [notificationsResult, requestsResult] = await Promise.allSettled([
        read('/user/notifications'),
        read('/user/follow-requests'),
      ]);
      if (sequence !== refreshSequence || !memberAuthenticated || token !== readToken()) return;

      const snapshot = { ...(cached?.data || {}) };
      let notificationsError = null;
      let requestsError = null;

      if (notificationsResult.status === 'fulfilled') {
        const data = notificationsResult.value;
        snapshot.notifications = Array.isArray(data.notifications) ? data.notifications : [];
        snapshot.unreadCount = data.unreadCount;
        setBadge(snapshot.unreadCount);
      } else if (!Array.isArray(snapshot.notifications)) {
        notificationsError = notificationsResult.reason;
        if (notificationsError?.status === 401 || notificationsError?.status === 403) {
          window.TicoSessionCache?.remove('notifications', apiBase());
          setBadge(0);
        }
      }

      if (requestsResult.status === 'fulfilled') {
        const data = requestsResult.value;
        snapshot.requests = Array.isArray(data.requests) ? data.requests : [];
      } else if (!Array.isArray(snapshot.requests)) {
        requestsError = requestsResult.reason;
      }

      if (Array.isArray(snapshot.notifications) || Array.isArray(snapshot.requests)) {
        renderNotifications(snapshot.notifications || [], snapshot.requests || []);
        if (notificationsError) appendLoadNotice(socialApiUnavailable(notificationsError));
        if (requestsError) {
          appendLoadNotice('Não foi possível carregar os pedidos de acompanhamento: '
            + socialApiUnavailable(requestsError));
        }
        window.TicoSessionCache?.write('notifications', apiBase(), snapshot);
      } else {
        showMessage(list, socialApiUnavailable(notificationsError || requestsError), true);
      }
    })().finally(() => {
      if (sequence === refreshSequence) {
        list.setAttribute('aria-busy', 'false');
        refreshPromise = null;
        refreshToken = null;
      }
    });
    return refreshPromise;
  }

  function finishPanelClose() {
    if (!panel.classList.contains('is-closing')) return;
    panel.hidden = true;
    panel.inert = true;
    panel.classList.remove('is-closing');
    panel.setAttribute('aria-hidden', 'true');
    closeTimer = null;
  }

  function positionPanel() {
    const anchor = host.getBoundingClientRect();
    const viewportWidth = document.documentElement.clientWidth || window.innerWidth;
    const viewportHeight = window.innerHeight || document.documentElement.clientHeight;
    const compact = viewportWidth <= 600;
    const gutter = compact ? 10 : 16;
    const width = Math.min(460, Math.max(180, viewportWidth - gutter * 2));
    const desiredTop = anchor.bottom + (compact ? 10 : 13);
    const topLimit = Math.max(gutter, viewportHeight - 180 - gutter);
    const top = Math.min(Math.max(gutter, desiredTop), topLimit);
    const availableHeight = Math.max(160, viewportHeight - top - gutter);
    const maxHeight = Math.max(160, Math.min(760, viewportHeight * .78, availableHeight));
    const left = compact
      ? gutter
      : Math.max(gutter, Math.min(anchor.right - width, viewportWidth - width - gutter));

    panel.style.top = Math.round(top) + 'px';
    panel.style.left = Math.round(left) + 'px';
    panel.style.right = 'auto';
    panel.style.width = Math.round(width) + 'px';
    panel.style.maxHeight = Math.round(maxHeight) + 'px';
  }

  function openPanel() {
    if (closeTimer) {
      window.clearTimeout(closeTimer);
      closeTimer = null;
    }
    positionPanel();
    panel.hidden = false;
    panel.inert = false;
    panel.setAttribute('aria-hidden', 'false');
    panel.classList.remove('is-closing', 'is-visible');
    toggle.setAttribute('aria-expanded', 'true');
    refresh();
    window.requestAnimationFrame(() => {
      panel.classList.add('is-visible');
      closeButton.focus();
    });
  }

  function closePanel(restoreFocus = true, immediate = false) {
    if (panel.hidden) return;
    toggle.setAttribute('aria-expanded', 'false');
    panel.classList.remove('is-visible');
    panel.setAttribute('aria-hidden', 'true');

    if (closeTimer) {
      window.clearTimeout(closeTimer);
      closeTimer = null;
    }

    if (immediate) {
      panel.hidden = true;
      panel.inert = true;
      panel.classList.remove('is-closing');
    } else {
      panel.classList.add('is-closing');
      panel.inert = true;
      closeTimer = window.setTimeout(finishPanelClose, 300);
    }

    if (restoreFocus) toggle.focus();
  }

  panel.addEventListener('transitionend', event => {
    if (event.target === panel && event.propertyName === 'transform') finishPanelClose();
  });

  async function handleRequestAction(button) {
    const identifier = button.dataset.identifier;
    const action = button.dataset.action;
    if (!identifier || !['accept', 'reject'].includes(action) || button.disabled) return;
    const controls = button.closest('.notification-request-actions');
    const card = button.closest('.notification-item');
    const buttons = [...(controls?.querySelectorAll('button') || [button])];
    for (const control of buttons) {
      control.disabled = true;
      control.textContent = 'Aguarde...';
    }

    try {
      await request('/user/follow-requests/' + encodeURIComponent(identifier), {
        method: 'PATCH',
        body: JSON.stringify({ action }),
      });
      window.dispatchEvent(new Event('tico-social-refresh'));
      await refresh({ force: true });
    } catch (error) {
      const feedback = document.createElement('p');
      feedback.className = 'notification-item-feedback';
      feedback.textContent = error.message || 'Não foi possível atualizar a solicitação.';
      card?.querySelector('.notification-item-content')?.append(feedback);
      for (const control of buttons) {
        control.disabled = false;
        control.textContent = control.dataset.action === 'accept' ? 'Aceitar' : 'Recusar';
      }
    }
  }

  function applyAuthState(state) {
    const authenticated = state?.member === true && hasAccountSession();
    memberAuthenticated = authenticated;
    accountSignInRequired = !authenticated && state?.admin === true && Boolean(topbar);
    host.hidden = !(authenticated || accountSignInRequired);
    if (!authenticated) {
      refreshSequence += 1;
      refreshPromise = null;
      refreshToken = null;
      closePanel(false, true);
      clearAccount();
      setBadge(0);
      if (accountSignInRequired) {
        const navigation = window.TicoNavigation || window.TicoCheckoutNavigation;
        const login = navigation?.loginForPage?.(window.location.pathname, window.location.search) || 'login.html';
        accountLink.href = login;
        accountLink.setAttribute('aria-label', 'Entrar na conta para acessar o perfil');
        accountName.textContent = 'Entrar na conta';
        accountUsername.textContent = 'Perfil e notificações';
        renderAccountAvatar({ displayName: 'Conta' });
        accountLink.hidden = false;
        toggle.title = 'Entre na sua conta para consultar as notificações';
      }
      return;
    }
    toggle.removeAttribute('title');
    const token = readToken();
    if (token && token !== accountToken) {
      refreshSequence += 1;
      refreshPromise = null;
      refreshToken = null;
      clearAccount();
      // A página do próprio perfil já consulta /user/me; usa o evento
      // emitido pelo renderizador para alimentar o sino sem outra consulta.
      if (window.location.pathname.toLowerCase().endsWith('/perfil.html')) {
        const profileCache = window.TicoSessionCache?.read('profile-me', apiBase(), 2 * 60 * 1000);
        if (profileCache?.data?.profileId) {
          accountToken = token;
          accountLoadedAt = Date.now();
          renderAccount(profileCache.data, profileCache.data.avatarVersion);
        } else {
          accountToken = token;
        }
      } else {
        loadAccount();
      }
      refresh({ force: true });
      return;
    }
    refresh();
  }

  window.addEventListener('tico-profile-loaded', event => {
    if (!memberAuthenticated || !readToken()) return;
    const detail = event.detail || {};
    if (!detail.profileId || (currentAccount && detail.profileId !== currentAccount.profileId)) return;
    const previous = currentAccount || {};
    accountToken = readToken();
    accountLoadedAt = Date.now();
    renderAccount({
      ...previous,
      profileId: detail.profileId,
      displayName: detail.name || detail.displayName || previous.displayName || 'Minha conta',
      avatarVersion: detail.version || previous.avatarVersion,
    }, detail.version);
  });
  window.addEventListener('tico-avatar-updated', event => {
    const detail = event.detail || {};
    if (!currentAccount || detail.profileId !== currentAccount.profileId) return;
    renderAccount(currentAccount, detail.version || Date.now());
    if (detail.removed) renderAccountAvatar(currentAccount, null, true);
  });
  window.addEventListener('tico-profile-username-updated', event => {
    if (!currentAccount || typeof event.detail?.username !== 'string') return;
    renderAccount({ ...currentAccount, username: event.detail.username });
  });

  toggle.addEventListener('click', () => {
    if (accountSignInRequired) { window.location.assign(accountLink.href); return; }
    if (panel.hidden) openPanel();
    else closePanel();
  });
  closeButton.addEventListener('click', () => closePanel());
  document.addEventListener('click', event => {
    if (!panel.hidden && !host.contains(event.target) && !panel.contains(event.target)) {
      closePanel(false);
    }
  });
  window.addEventListener('resize', () => {
    if (!panel.hidden) positionPanel();
  }, { passive: true });
  window.addEventListener('scroll', event => {
    if (!panel.hidden && !panel.contains(event.target)) positionPanel();
  }, true);
  document.addEventListener('keydown', event => {
    if (!panel.hidden && event.key === 'Escape') {
      event.preventDefault();
      closePanel();
    }
  });
  markReadButton.addEventListener('click', async () => {
    markReadButton.disabled = true;
    try {
      await request('/user/notifications/read', { method: 'PATCH' });
      setBadge(0);
      await refresh({ force: true });
    } catch (error) {
      showMessage(list, error.message || 'Não foi possível marcar as notificações.', true);
    }
  });
  list.addEventListener('click', event => {
    const button = event.target.closest('button[data-action][data-identifier]');
    if (button) void handleRequestAction(button);
  });

  window.addEventListener('tico-auth-state-change', event => applyAuthState(event.detail));
  document.addEventListener('tico-auth-guard-verified', event => applyAuthState(event.detail));
  window.addEventListener('tico-auth-session-changed', () => {
    applyAuthState(window.TICO_AUTH_STATE);
  });
  window.addEventListener('tico-notifications-refresh', () => refresh({ force: true }));
  window.addEventListener('tico-social-refresh', () => refresh({ force: true }));
  window.addEventListener('pageshow', () => {
    if (memberAuthenticated) refresh();
  });
  window.addEventListener('focus', () => {
    if (memberAuthenticated) refresh();
  });
  // Mantém o contador do sino atualizado mesmo quando a janela de Notificações está fechada.
  window.setInterval(() => {
    if (memberAuthenticated && document.visibilityState !== 'hidden') refresh();
  }, 30000);

  if (window.TICO_AUTH_STATE) applyAuthState(window.TICO_AUTH_STATE);
})();

'use strict';

(() => {
  const currentScriptUrl = document.currentScript?.src
    || new URL('assets/js/core/floating-nav.js', window.location.href).href;
  function loadNotificationsModule() {
    if (window.__ticoNotificationsScriptRequested) return;
    window.__ticoNotificationsScriptRequested = true;
    const notificationsScript = document.createElement('script');
    notificationsScript.src = new URL('notifications.js?v=20261212-inline-follow-requests', currentScriptUrl).href;
    notificationsScript.defer = true;
    document.head.append(notificationsScript);
  }

  // A camada de cache de sessão também é usada pela central de notificações.
  // Páginas antigas que ainda não a declaram carregam o helper antes dela.
  if (window.TicoSessionCache) loadNotificationsModule();
  else {
    const cacheScript = document.createElement('script');
    cacheScript.src = new URL('session-cache.js?v=20261212-session-cache', currentScriptUrl).href;
    cacheScript.onload = loadNotificationsModule;
    cacheScript.onerror = loadNotificationsModule;
    document.head.append(cacheScript);
  }

  const nav = document.querySelector('.tico-floating-nav');
  if (!nav) return;

  // Prepara a próxima página ao passar o cursor, focar ou tocar num link.
  // O pré-carregamento só ocorre para páginas HTML internas e não consome
  // dados em ligações marcadas pelo navegador como lentas ou limitadas.
  const prefetchedPages = new Set();
  const connection = window.navigator.connection;
  const networkIsLimited = Boolean(
    connection?.saveData || /^(slow-2g|2g)$/i.test(connection?.effectiveType || ''),
  );

  function prefetchPage(anchor) {
    if (networkIsLimited || !anchor || anchor.target || anchor.hasAttribute('download')) return;
    try {
      const url = new URL(anchor.href, window.location.href);
      if (url.origin !== window.location.origin || url.search || url.hash
          || !/\.html$/i.test(url.pathname) || url.href === window.location.href
          || prefetchedPages.has(url.href)) return;

      prefetchedPages.add(url.href);
      const hint = document.createElement('link');
      hint.rel = 'prefetch';
      hint.as = 'document';
      hint.href = url.href;
      hint.dataset.ticoNavigationPrefetch = 'true';
      document.head.append(hint);
    } catch {}
  }

  nav.addEventListener('pointerover', event => {
    if (event.pointerType !== 'mouse') return;
    const anchor = event.target.closest?.('a[href]');
    if (anchor && nav.contains(anchor)) prefetchPage(anchor);
  });
  nav.addEventListener('focusin', event => {
    const anchor = event.target.closest?.('a[href]');
    if (anchor && nav.contains(anchor)) prefetchPage(anchor);
  });
  nav.addEventListener('touchstart', event => {
    const anchor = event.target.closest?.('a[href]');
    if (anchor && nav.contains(anchor)) prefetchPage(anchor);
  }, { passive: true });

  // Deixa até duas páginas vizinhas prontas sem competir com o primeiro ecrã.
  if (!networkIsLimited) {
    const nearbyPages = [...nav.querySelectorAll('a[href]')].filter(anchor => (
      !anchor.target && !anchor.hasAttribute('download')
    ));
    const prefetchNearbyPages = () => nearbyPages.slice(0, 2).forEach(prefetchPage);
    if (typeof window.requestIdleCallback === 'function') {
      window.requestIdleCallback(prefetchNearbyPages, { timeout: 5000 });
    } else {
      window.setTimeout(prefetchNearbyPages, 1400);
    }
  }

  // Mantém Buscar sempre na mesma posição, independentemente da página atual.
  const searchLink = [...nav.querySelectorAll('.tico-floating-nav__item')]
    .find(link => link.querySelector('.tico-floating-nav__label')?.textContent.trim() === 'Buscar');
  const pppLink = [...nav.querySelectorAll('.tico-floating-nav__item')]
    .find(link => link.querySelector('.tico-floating-nav__label')?.textContent.trim() === 'PPP');
  if (searchLink && pppLink) nav.insertBefore(searchLink, pppLink);

  function publishAuthState(member, admin, verifying = false) {
    const state = { member: Boolean(member), admin: Boolean(admin), verifying: Boolean(verifying) };
    window.TICO_AUTH_STATE = state;
    window.dispatchEvent(new CustomEvent(
      verifying ? 'tico-session-verifying' : 'tico-auth-state-change',
      { detail: state },
    ));
  }

  const adminLink = [...nav.querySelectorAll('.tico-floating-nav__item')]
    .find(link => link.querySelector('.tico-floating-nav__label')?.textContent.trim() === 'Admin');

  // A gestão de grupos usa a sessão comum; a administração global continua isolada.
  let groupLink = [...nav.querySelectorAll('.tico-floating-nav__item')]
    .find(link => link.querySelector('.tico-floating-nav__label')?.textContent.trim() === 'Grupos');
  if (!groupLink && adminLink && typeof adminLink.cloneNode === 'function') {
    groupLink = adminLink.cloneNode(true);
    groupLink.href = adminLink.href.replace(/admin\.html(?:[?#].*)?$/i, 'grupos.html');
    groupLink.classList.remove('is-active');
    groupLink.removeAttribute('aria-current');
    groupLink.querySelector('.tico-floating-nav__label').textContent = 'Grupos';
    const icon = groupLink.querySelector('use');
    if (icon) icon.setAttribute('href', (icon.getAttribute('href') || '').replace(/#.*$/, '#users-round'));
    nav.insertBefore(groupLink, adminLink);
  }
  if (groupLink) groupLink.hidden = true;
  // A barra começa oculta no HTML. Só é revelada depois de a API confirmar
  // uma sessão de membro ou uma sessão administrativa válida.
  nav.hidden = true;
  if (adminLink) adminLink.hidden = true;

  let verificationSequence = 0;
  let expirationTimer = null;
  let authStateResolved = false;
  let lastConfirmedAuthState = { member: false, admin: false };
  let lastConfirmedTokens = { user: null, admin: null };

  function lerTokens() {
    try {
      const legacyToken = window.localStorage.getItem('jwt');
      if (legacyToken && !window.sessionStorage.getItem('piro_jwt')) {
        window.sessionStorage.setItem('piro_jwt', legacyToken);
      }
      if (legacyToken) window.localStorage.removeItem('jwt');

      return {
        user: window.sessionStorage.getItem('piro_jwt'),
        admin: window.sessionStorage.getItem('piro_admin_token'),
      };
    } catch {
      return { user: null, admin: null };
    }
  }

  function limparToken(chave) {
    try {
      window.sessionStorage.removeItem(chave);
    } catch {}
  }

  function obterExpiracaoJwt(token) {
    try {
      const parte = token.split('.')[1];
      if (!parte || typeof window.atob !== 'function') return null;
      const base64 = parte.replace(/-/g, '+').replace(/_/g, '/');
      const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=');
      const payload = JSON.parse(window.atob(padded));
      const expiresAt = Number(payload?.exp) * 1000;
      return Number.isFinite(expiresAt) && expiresAt > Date.now() ? expiresAt : null;
    } catch {
      return null;
    }
  }

  function agendarNovaVerificacao(expiracoes) {
    if (expirationTimer) {
      window.clearTimeout(expirationTimer);
      expirationTimer = null;
    }
    const proximas = expiracoes.filter(value => Number.isFinite(value) && value > Date.now());
    if (!proximas.length) return;
    const maisProxima = Math.min(...proximas);
    expirationTimer = window.setTimeout(
      () => verificarSessoes(true),
      Math.min(Math.max(maisProxima - Date.now(), 1000), 2147483647),
    );
  }

  function apiBase() {
    return window.TICO_API_BASE || 'https://tico-bot-mt64.onrender.com/api';
  }

  async function verificarUsuario(api, token, localMode) {
    if (!token) return { valid: false, verified: true, expiresAt: null };
    try {
      const response = await window.fetch(api + '/user/me', {
        method: 'GET',
        headers: { Authorization: 'Bearer ' + token, Accept: 'application/json' },
        cache: 'no-store',
        credentials: 'omit',
        ...(localMode ? { targetAddressSpace: 'loopback' } : {}),
      });
      const verified = response.ok || response.status === 401 || response.status === 403;
      if (!response.ok && (response.status === 401 || response.status === 403)) {
        limparToken('piro_jwt');
      }
      return { valid: response.ok, verified, expiresAt: obterExpiracaoJwt(token) };
    } catch {
      return { valid: false, verified: false, expiresAt: obterExpiracaoJwt(token) };
    }
  }

  async function verificarAdmin(api, token, localMode) {
    if (!token) return { valid: false, verified: true, expiresAt: null };
    try {
      const response = await window.fetch(api + '/admin/verify', {
        method: 'GET',
        headers: { Authorization: 'Bearer ' + token, Accept: 'application/json' },
        cache: 'no-store',
        credentials: 'omit',
        ...(localMode ? { targetAddressSpace: 'loopback' } : {}),
      });
      const data = await response.json().catch(() => null);
      const expiresAt = Number(data?.expiresAt);
      const valid = response.ok && data?.ok === true
        && Number.isFinite(expiresAt) && expiresAt > Date.now();
      const verified = valid || response.status === 401 || response.status === 403;

      if (!valid && (response.status === 401 || response.status === 403)) {
        limparToken('piro_admin_token');
      }
      return { valid, verified, expiresAt: valid ? expiresAt : null };
    } catch {
      return { valid: false, verified: false, expiresAt: null };
    }
  }

  function aplicarEstadoAutenticacao(state) {
    if (!state) return;
    const member = Boolean(state.member);
    const admin = Boolean(state.admin);
    nav.hidden = !(member || admin);
    if (adminLink) adminLink.hidden = !admin;
    if (groupLink) groupLink.hidden = !member;

    authStateResolved = true;
    lastConfirmedAuthState = { member, admin };
    lastConfirmedTokens = lerTokens();

    const expiracoes = [];
    if (member) {
      const expiresAt = obterExpiracaoJwt(lastConfirmedTokens.user);
      if (expiresAt) expiracoes.push(expiresAt);
    }
    if (admin) {
      const expiresAt = obterExpiracaoJwt(lastConfirmedTokens.admin);
      if (expiresAt) expiracoes.push(expiresAt);
    }
    agendarNovaVerificacao(expiracoes);
  }

  async function verificarSessoes(force = false) {
    // Em páginas com auth-guard, reutiliza o estado publicado por ele e evita
    // uma segunda ida ao Render durante a mesma navegação.
    if (!force && window.TICO_AUTH_STATE) {
      aplicarEstadoAutenticacao(window.TICO_AUTH_STATE);
      return;
    }

    const sequence = ++verificationSequence;
    if (!authStateResolved) {
      nav.hidden = true;
      if (adminLink) adminLink.hidden = true;
      publishAuthState(false, false, true);
    }

    if (expirationTimer) {
      window.clearTimeout(expirationTimer);
      expirationTimer = null;
    }

    const tokens = lerTokens();
    if (!tokens.user && !tokens.admin) {
      authStateResolved = true;
      lastConfirmedAuthState = { member: false, admin: false };
      lastConfirmedTokens = { user: null, admin: null };
      nav.hidden = true;
      if (adminLink) adminLink.hidden = true;
      publishAuthState(false, false);
      return;
    }

    const localMode = window.TICO_API_MODE === 'local';
    const api = apiBase();
    const [userSession, adminSession] = await Promise.all([
      verificarUsuario(api, tokens.user, localMode),
      verificarAdmin(api, tokens.admin, localMode),
    ]);

    if (sequence !== verificationSequence) return;

    // Uma falha temporária/rede indisponível não equivale a logout. Mantém o
    // último estado confirmado apenas para o mesmo token que já foi validado.
    const memberAuthenticated = userSession.verified
      ? userSession.valid
      : Boolean(tokens.user && tokens.user === lastConfirmedTokens.user && lastConfirmedAuthState.member);
    const adminAuthenticated = adminSession.verified
      ? adminSession.valid
      : Boolean(tokens.admin && tokens.admin === lastConfirmedTokens.admin && lastConfirmedAuthState.admin);

    authStateResolved = true;
    lastConfirmedAuthState = { member: memberAuthenticated, admin: adminAuthenticated };
    if (userSession.verified) lastConfirmedTokens.user = userSession.valid ? tokens.user : null;
    if (adminSession.verified) lastConfirmedTokens.admin = adminSession.valid ? tokens.admin : null;

    nav.hidden = !(memberAuthenticated || adminAuthenticated);
    if (adminLink) adminLink.hidden = !adminAuthenticated;
    if (groupLink) groupLink.hidden = !memberAuthenticated;
    publishAuthState(memberAuthenticated, adminAuthenticated);

    const expiracoes = [];
    if (memberAuthenticated && userSession.expiresAt) expiracoes.push(userSession.expiresAt);
    if (adminAuthenticated && adminSession.expiresAt) expiracoes.push(adminSession.expiresAt);
    agendarNovaVerificacao(expiracoes);
  }

  window.addEventListener('tico-session-verifying', event => {
    aplicarEstadoAutenticacao(event.detail);
  });
  window.addEventListener('tico-auth-state-change', event => {
    aplicarEstadoAutenticacao(event.detail);
  });
  window.addEventListener('tico-auth-session-changed', () => verificarSessoes(true));
  window.addEventListener('tico-admin-session-changed', () => verificarSessoes(true));
  window.addEventListener('pageshow', () => verificarSessoes(false));
  document.addEventListener('visibilitychange', () => {
    // A verificação inicial e o temporizador de expiração já validam o JWT.
    // Focar a aba não deve disparar outra chamada /user/me sem necessidade.
    if (!document.hidden) verificarSessoes(false);
  });

  if (window.TICO_AUTH_STATE) aplicarEstadoAutenticacao(window.TICO_AUTH_STATE);
  else verificarSessoes();
})();

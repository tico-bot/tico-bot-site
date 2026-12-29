'use strict';

(() => {
  const root = document.documentElement;
  const path = window.location.pathname.toLowerCase();
  const isMagicProfileLink = /\/perfil\.html$/i.test(path)
    && new URLSearchParams(window.location.search).has('token');

  // O link mágico do bot é validado e trocado por JWT pelo próprio perfil.
  if (isMagicProfileLink) {
    root.classList.remove('auth-pending');
    return;
  }

  let sequence = 0;

  function readTokens() {
    try {
      const legacy = window.localStorage.getItem('jwt');
      if (legacy && !window.sessionStorage.getItem('piro_jwt')) {
        window.sessionStorage.setItem('piro_jwt', legacy);
      }
      if (legacy) window.localStorage.removeItem('jwt');

      return {
        user: window.sessionStorage.getItem('piro_jwt'),
        admin: window.sessionStorage.getItem('piro_admin_token'),
      };
    } catch {
      return { user: null, admin: null };
    }
  }

  function removeToken(key) {
    try {
      if (key === 'piro_jwt') window.TicoSessionCache?.clearSession?.(window.sessionStorage.getItem(key));
      window.sessionStorage.removeItem(key);
    } catch {}
  }

  function jwtExpiresAt(token) {
    try {
      const payloadPart = String(token || '').split('.')[1];
      if (!payloadPart || typeof window.atob !== 'function') return null;
      const normalized = payloadPart.replace(/-/g, '+').replace(/_/g, '/');
      const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '=');
      const payload = JSON.parse(window.atob(padded));
      const expiresAt = Number(payload?.exp) * 1000;
      return Number.isFinite(expiresAt) ? expiresAt : null;
    } catch {
      return null;
    }
  }

  function apiBase() {
    return window.TICO_API_BASE || 'https://tico-bot-mt64.onrender.com/api';
  }

  function fetchOptions(token) {
    return {
      method: 'GET',
      headers: {
        Authorization: 'Bearer ' + token,
        Accept: 'application/json',
      },
      cache: 'no-store',
      credentials: 'omit',
      signal: typeof window.AbortSignal?.timeout === 'function' ? window.AbortSignal.timeout(8000) : undefined,
    };
  }

  async function verifyMember(token) {
    if (!token) return { valid: false, verified: true, profile: null, token: null };
    try {
      const response = await window.fetch(apiBase() + '/user/me', fetchOptions(token));
      const rejected = response.status === 401 || response.status === 403;
      if (!response.ok && rejected && readTokens().user === token) removeToken('piro_jwt');
      const profile = response.ok ? await response.json().catch(() => null) : null;
      if (profile && typeof profile === 'object' && !Array.isArray(profile) && readTokens().user === token) {
        window.TicoSessionCache?.write('profile-me', apiBase(), profile);
      }
      return {
        valid: response.ok,
        verified: response.ok || rejected,
        profile,
        token,
      };
    } catch {
      return { valid: false, verified: false, profile: null, token };
    }
  }

  async function verifyAdmin(token) {
    if (!token) return { valid: false, verified: true };
    try {
      const response = await window.fetch(apiBase() + '/admin/verify', fetchOptions(token));
      const data = await response.json().catch(() => null);
      const expiresAt = Number(data && data.expiresAt);
      const valid = response.ok && data && data.ok === true
        && Number.isFinite(expiresAt) && expiresAt > Date.now();
      const rejected = response.status === 401 || response.status === 403;

      if (!valid && rejected && readTokens().admin === token) removeToken('piro_admin_token');
      return {
        valid: Boolean(valid),
        verified: Boolean(valid || rejected),
      };
    } catch {
      return { valid: false, verified: false };
    }
  }

  function redirectToLogin() {
    const relativeLogin = /\/jogos\//i.test(path) ? '../login.html' : 'login.html';
    const navigation = window.TicoNavigation || window.TicoCheckoutNavigation;
    const target = navigation?.loginForPage?.(window.location.pathname, window.location.search) || relativeLogin;
    const destination = new URL(target, window.location.href);
    destination.searchParams.set('motivo', 'sessao-necessaria');
    window.location.replace(destination.href);
  }

  function publishAuthState(member, admin, verifying = false) {
    const state = {
      member: Boolean(member),
      admin: Boolean(admin),
      verifying: Boolean(verifying),
    };
    window.TICO_AUTH_STATE = state;
    window.dispatchEvent(new CustomEvent(
      verifying ? 'tico-session-verifying' : 'tico-auth-state-change',
      { detail: state },
    ));
  }

  async function enforceAuthentication() {
    const currentSequence = ++sequence;
    const tokens = readTokens();

    if (!tokens.user && !tokens.admin) {
      publishAuthState(false, false);
      redirectToLogin();
      return;
    }

    // A expiração do JWT permite renderizar a estrutura imediatamente. A API
    // continua a validar o token em segundo plano e rejeita todos os pedidos
    // protegidos; uma revogação explícita continua a redireccionar para o login.
    const optimisticMember = Boolean(
      tokens.user && Number(jwtExpiresAt(tokens.user)) > Date.now(),
    );
    const userSessionPromise = verifyMember(tokens.user);
    window.TICO_USER_PROFILE_PROMISE = userSessionPromise;

    if (optimisticMember) {
      root.classList.remove('auth-pending');
      publishAuthState(true, false, true);
    } else {
      publishAuthState(false, false, true);
    }
    const [userSession, adminSession] = await Promise.all([
      userSessionPromise,
      verifyAdmin(tokens.admin),
    ]);

    if (currentSequence !== sequence) return;
    const current = readTokens();
    if ((current.user !== tokens.user && !(current.user === null && userSession.verified && !userSession.valid))
        || (current.admin !== tokens.admin && !(current.admin === null && adminSession.verified && !adminSession.valid))) {
      void enforceAuthentication();
      return;
    }

    const memberAuthenticated = userSession.verified
      ? userSession.valid
      : optimisticMember;
    const adminAuthenticated = adminSession.verified
      ? adminSession.valid
      : false;

    if (!memberAuthenticated && !adminAuthenticated) {
      publishAuthState(false, false);
      redirectToLogin();
      return;
    }

    root.classList.remove('auth-pending');
    publishAuthState(memberAuthenticated, adminAuthenticated);
    document.dispatchEvent(new CustomEvent('tico-auth-guard-verified', {
      detail: { member: memberAuthenticated, admin: adminAuthenticated },
    }));
  }

  window.addEventListener('pageshow', event => {
    if (!event.persisted) return;
    root.classList.add('auth-pending');
    enforceAuthentication();
  });

  enforceAuthentication();
})();

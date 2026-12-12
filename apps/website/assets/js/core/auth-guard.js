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
    try { window.sessionStorage.removeItem(key); } catch {}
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
      ...(window.TICO_API_MODE === 'local' ? { targetAddressSpace: 'loopback' } : {}),
    };
  }

  async function verifyMember(token) {
    if (!token) return false;
    try {
      const response = await window.fetch(apiBase() + '/user/me', fetchOptions(token));
      if (!response.ok && (response.status === 401 || response.status === 403)) {
        removeToken('piro_jwt');
      }
      return response.ok;
    } catch {
      return false;
    }
  }

  async function verifyAdmin(token) {
    if (!token) return false;
    try {
      const response = await window.fetch(apiBase() + '/admin/verify', fetchOptions(token));
      const data = await response.json().catch(() => null);
      const expiresAt = Number(data && data.expiresAt);
      const valid = response.ok && data && data.ok === true
        && Number.isFinite(expiresAt) && expiresAt > Date.now();

      if (!valid && (response.status === 401 || response.status === 403)) {
        removeToken('piro_admin_token');
      }
      return Boolean(valid);
    } catch {
      return false;
    }
  }

  function redirectToLogin() {
    const relativeLogin = /\/jogos\//i.test(path) ? '../login.html' : 'login.html';
    const destination = new URL(relativeLogin, window.location.href);
    destination.searchParams.set('motivo', 'sessao-necessaria');
    window.location.replace(destination.href);
  }

  async function enforceAuthentication() {
    const currentSequence = ++sequence;
    const tokens = readTokens();

    if (!tokens.user && !tokens.admin) {
      redirectToLogin();
      return;
    }

    const checks = await Promise.all([
      verifyMember(tokens.user),
      verifyAdmin(tokens.admin),
    ]);

    if (currentSequence !== sequence) return;

    const authenticated = checks[0] || checks[1];
    if (!authenticated) {
      redirectToLogin();
      return;
    }

    root.classList.remove('auth-pending');
    document.dispatchEvent(new CustomEvent('tico-auth-guard-verified', {
      detail: { member: checks[0], admin: checks[1] },
    }));
  }

  window.addEventListener('pageshow', event => {
    if (!event.persisted) return;
    root.classList.add('auth-pending');
    enforceAuthentication();
  });

  enforceAuthentication();
})();

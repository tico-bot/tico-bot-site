(() => {
  'use strict';

  const SESSION_KEY = 'piro_jwt';

  class PppRequestError extends Error {
    constructor(message, status = 0, code = 'REQUEST_FAILED') {
      super(message);
      this.name = 'PppRequestError';
      this.status = status;
      this.code = code;
    }
  }

  function getSessionToken() {
    try {
      return window.sessionStorage.getItem(SESSION_KEY) || '';
    } catch {
      return '';
    }
  }

  function getSessionState() {
    return getSessionToken() ? 'stored' : 'missing';
  }

  function getApiBase() {
    const base = window.TICO_API_BASE || '';
    return String(base).replace(/\/+$/, '');
  }

  async function request(path, options = {}) {
    const token = getSessionToken();
    if (!token) {
      throw new PppRequestError('Faça login com usuário e senha para acessar o PPP.', 401, 'NO_SESSION');
    }

    const apiBase = getApiBase();
    if (!apiBase) {
      throw new PppRequestError('O PPP está temporariamente indisponível.', 503, 'API_NOT_CONFIGURED');
    }

    const headers = { Authorization: 'Bearer ' + token };
    const init = {
      method: options.method || 'GET',
      headers,
      cache: 'no-store',
      credentials: 'omit',
    };

    if (options.body !== undefined) {
      headers['Content-Type'] = 'application/json';
      init.body = JSON.stringify(options.body);
    }

    let response;
    try {
      response = await window.fetch(apiBase + path, init);
    } catch {
      throw new PppRequestError(
        'Não foi possível acessar o PPP. Tente novamente em instantes.',
        0,
        'NETWORK_ERROR'
      );
    }

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      if (response.status === 401) {
        try { if (getSessionToken() === token) window.sessionStorage.removeItem(SESSION_KEY); } catch {}
        window.dispatchEvent(new CustomEvent('tico-session-expired'));
      }
      throw new PppRequestError(
        (window.TicoPublicErrorMessage?.(data?.error, 'Não foi possível concluir a solicitação.') ?? 'Não foi possível concluir a solicitação.'),
        response.status,
        data?.code || 'HTTP_ERROR'
      );
    }
    return data;
  }

  async function requestBlob(path) {
    const token = getSessionToken();
    if (!token) throw new PppRequestError('Faça login com usuário e senha para acessar o PPP.', 401, 'NO_SESSION');
    const apiBase = getApiBase();
    if (!apiBase) throw new PppRequestError('O PPP está temporariamente indisponível.', 503, 'API_NOT_CONFIGURED');

    let response;
    try {
      response = await window.fetch(apiBase + path, {
        method: 'GET',
        headers: { Authorization: 'Bearer ' + token },
        cache: 'no-store',
        credentials: 'omit',
      });
    } catch {
      throw new PppRequestError('Não foi possível carregar a foto deste perfil.', 0, 'NETWORK_ERROR');
    }
    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      if (response.status === 401) {
        try { if (getSessionToken() === token) window.sessionStorage.removeItem(SESSION_KEY); } catch {}
        window.dispatchEvent(new CustomEvent('tico-session-expired'));
      }
      throw new PppRequestError((window.TicoPublicErrorMessage?.(data?.error, 'A foto não está disponível.') ?? 'A foto não está disponível.'), response.status, data?.code || 'HTTP_ERROR');
    }
    return response.blob();
  }

  const api = Object.freeze({
    bootstrap: ({ force = false } = {}) => !force && window.TicoInteligente?.getJSON
      ? window.TicoInteligente.getJSON('/ppp', { base: getApiBase() })
      : request('/ppp'),
    profiles: () => request('/ppp/profiles'),
    createProfile: body => request('/ppp/profiles', { method: 'POST', body }),
    updateProfile: (code, body) => request('/ppp/profiles/' + encodeURIComponent(code), { method: 'PATCH', body }),
    uploadPhoto: (code, image) => request('/ppp/profiles/' + encodeURIComponent(code) + '/photo', { method: 'POST', body: { image } }),
    photo: code => requestBlob('/ppp/profiles/' + encodeURIComponent(code) + '/photo'),
    deleteProfile: code => request('/ppp/profiles/' + encodeURIComponent(code), { method: 'DELETE' }),
    discovery: (code, limit = 24) => request('/ppp/discovery?profileCode=' + encodeURIComponent(code) + '&limit=' + encodeURIComponent(limit)),
    action: body => request('/ppp/actions', { method: 'POST', body }),
    matches: () => request('/ppp/matches'),
    block: targetCode => request('/ppp/blocks', { method: 'POST', body: { targetCode } }),
    report: body => request('/ppp/reports', { method: 'POST', body }),
    contact: code => request('/ppp/contact/' + encodeURIComponent(code)),
  });

  window.TicoPPPState = Object.freeze({
    getSessionToken,
    getSessionState,
    getApiBase,
    request,
    api,
    PppRequestError,
  });
})();

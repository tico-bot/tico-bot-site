'use strict';

(() => {
  async function request(path, { method = 'GET', body, signal, timeoutMs = 15000 } = {}) {
    const token = window.sessionStorage.getItem('piro_jwt');
    if (!token) throw Object.assign(new Error('Entre com sua conta do Tico.'), { status: 401 });
    const base = window.TICO_API_BASE;
    if (typeof base !== 'string' || !base) throw new Error('Este recurso está temporariamente indisponível.');
    const timeout = window.AbortSignal?.timeout?.(Math.max(1000,Math.min(180000,Number(timeoutMs)||15000)));
    const requestSignal = signal && timeout && window.AbortSignal?.any ? window.AbortSignal.any([signal, timeout]) : signal || timeout;
    const response = await window.fetch(base + path, {
      method, signal: requestSignal, cache: 'no-store', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer',
      headers: { Authorization: 'Bearer ' + token, Accept: 'application/json',
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const data = await response.json().catch(() => ({}));
    if (window.sessionStorage.getItem('piro_jwt') !== token) throw new DOMException('Sessão alterada.','AbortError');
    if (!response.ok) throw Object.assign(new Error((window.TicoPublicErrorMessage?.(data.error, 'Não foi possível concluir a operação.') ?? 'Não foi possível concluir a operação.')), { status: response.status, code: typeof data.code === 'string' ? data.code : undefined });
    return data;
  }
  const group = id => '/groups/' + encodeURIComponent(id);
  window.TicoMemberApi = Object.freeze({ request });
  window.TicoGroupPanelApi = Object.freeze({ request: (path, options) => request('/group-panel' + path, options), group });
})();

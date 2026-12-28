'use strict';

(() => {
  async function request(path, { method = 'GET', body, signal } = {}) {
    const token = window.sessionStorage.getItem('piro_jwt');
    if (!token) throw Object.assign(new Error('Entre com sua conta do Tico.'), { status: 401 });
    const base = window.TICO_API_BASE;
    if (typeof base !== 'string' || !base) throw new Error('A API do Tico não está disponível.');
    const timeout = window.AbortSignal?.timeout?.(15000);
    const requestSignal = signal && timeout && window.AbortSignal?.any ? window.AbortSignal.any([signal, timeout]) : signal || timeout;
    const response = await window.fetch(base + '/group-panel' + path, {
      method, signal: requestSignal, cache: 'no-store', credentials: 'omit',
      headers: { Authorization: 'Bearer ' + token, Accept: 'application/json',
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw Object.assign(new Error(data.error || 'Não foi possível concluir a operação.'), { status: response.status });
    return data;
  }
  const group = id => '/groups/' + encodeURIComponent(id);
  window.TicoGroupPanelApi = Object.freeze({ request, group });
})();

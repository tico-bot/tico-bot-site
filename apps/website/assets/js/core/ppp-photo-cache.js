(() => {
  'use strict';
  function create({ getApiBase, getToken, getTokenKey, isAllowed }) {
    const blobs = new Map();
    const requests = new Map();
    const MAX_CACHE_ENTRIES = 4;
    async function load(code) {
      const profileCode = String(code || '').trim().toUpperCase();
      if (!/^[A-F0-9]{8}$/.test(profileCode)) throw new Error('Código PPP inválido.');
      const token = getToken();
      if (!token) throw new Error('Sessão não disponível para carregar a foto PPP.');
      const base = String(getApiBase() || '').replace(/\/+$/, '');
      if (!base) throw new Error('API PPP não configurada.');
      const key = base + '|' + getTokenKey(token) + '|' + profileCode;
      if (blobs.has(key)) return blobs.get(key);
      if (requests.has(key)) return requests.get(key);
      const pending = (async () => {
        const response = await fetch(base + '/ppp/profiles/' + encodeURIComponent(profileCode) + '/photo', {
          method: 'GET',
          headers: { Authorization: 'Bearer ' + token, Accept: 'image/webp' },
          cache: 'no-store', credentials: 'omit',
          ...(window.TICO_API_MODE === 'local' ? { targetAddressSpace: 'loopback' } : {}),
        });
        if (!response.ok) {
          const data = await response.json().catch(() => ({}));
          if (response.status === 401) {
            try { window.sessionStorage.removeItem('piro_jwt'); } catch {}
            window.dispatchEvent(new CustomEvent('tico-session-expired'));
          }
          throw new Error(data?.error || 'Não foi possível carregar a foto PPP.');
        }
        const blob = await response.blob();
        if (!blob || !blob.size) throw new Error('A foto PPP está vazia.');
        blobs.set(key, blob);
        while (blobs.size > MAX_CACHE_ENTRIES) blobs.delete(blobs.keys().next().value);
        return blob;
      })();
      requests.set(key, pending);
      pending.finally(() => { if (requests.get(key) === pending) requests.delete(key); }).catch(() => undefined);
      return pending;
    }
    async function preload(home) {
      if (typeof isAllowed === 'function' && !isAllowed()) return null;
      const profile = Array.isArray(home?.profiles)
        ? home.profiles.find(item => item && ['custom', 'whatsapp'].includes(item.photoType) && /^[A-F0-9]{8}$/i.test(String(item.code || '')))
        : null;
      if (!profile) return null;
      try { return await load(profile.code); } catch { return null; }
    }
    function clear() { blobs.clear(); }
    return Object.freeze({ load, preload, clear });
  }
  window.TicoPPPPhotoCache = Object.freeze({ create });
})();

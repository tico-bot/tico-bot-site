(() => {
  'use strict';

  function sessionFingerprint() {
    try {
      const token = sessionStorage.getItem('piro_jwt');
      return token ? (token.split('.')[2] || token).slice(-20) : 'public';
    } catch {
      return 'unavailable';
    }
  }

  function storageKey(namespace, scope) {
    return 'tico:session-cache:v1:' + String(namespace) + ':'
      + encodeURIComponent(String(scope || 'default')) + ':' + sessionFingerprint();
  }

  function read(namespace, scope, maxAgeMs) {
    const key = storageKey(namespace, scope);
    try {
      const record = JSON.parse(sessionStorage.getItem(key) || 'null');
      const age = Date.now() - Number(record?.savedAt || 0);
      if (!record || !Number.isFinite(age) || age < 0 || age > maxAgeMs) {
        sessionStorage.removeItem(key);
        return null;
      }
      return { data: record.data, age };
    } catch {
      return null;
    }
  }

  function write(namespace, scope, data, maxLength = 1_500_000) {
    try {
      const value = JSON.stringify({ savedAt: Date.now(), data });
      if (value.length <= maxLength) {
        sessionStorage.setItem(storageKey(namespace, scope), value);
      }
    } catch {}
  }

  function remove(namespace, scope) {
    try { sessionStorage.removeItem(storageKey(namespace, scope)); } catch {}
  }

  function clearSession(token = sessionStorage.getItem('piro_jwt')) {
    if (!token) return;
    const fingerprint = (String(token).split('.')[2] || String(token)).slice(-20);
    try {
      const keys = [];
      for (let i = 0; i < sessionStorage.length; i++) {
        const key = sessionStorage.key(i);
        if (key?.startsWith('tico:session-cache:v1:') && key.endsWith(':' + fingerprint)) keys.push(key);
      }
      for (const key of keys) sessionStorage.removeItem(key);
    } catch {}
  }

  window.TicoSessionCache = Object.freeze({ read, write, remove, clearSession });
})();

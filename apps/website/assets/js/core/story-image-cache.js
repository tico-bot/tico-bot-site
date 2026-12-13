(() => {
  'use strict';

  const CACHE_TTL_MS = 10 * 60 * 1000;
  const CACHE_MAX_ENTRIES = 8;
  const DB_NAME = 'tico-story-media-cache';
  const cache = new Map();
  const requests = new Map();
  let databasePromise = null;

  function apiBase() {
    return window.TICO_SITE_API_BASE || 'https://tico-media-api.onrender.com/api';
  }

  function readToken() {
    try {
      return sessionStorage.getItem('piro_jwt') || localStorage.getItem('jwt');
    } catch {
      return null;
    }
  }

  function tokenFingerprint(token) {
    let first = 2166136261;
    let second = 0x9e3779b9;
    for (let index = 0; index < token.length; index += 1) {
      const code = token.charCodeAt(index);
      first = Math.imul(first ^ code, 16777619);
      second = Math.imul(second ^ code, 2246822519);
    }
    return (first >>> 0).toString(36) + (second >>> 0).toString(36);
  }

  function cacheKey(path, token) {
    if (!token) return null;
    return apiBase() + '|' + tokenFingerprint(token) + '|' + String(path || '');
  }

  function openDatabase() {
    if (!window.indexedDB) return Promise.resolve(null);
    if (!databasePromise) {
      databasePromise = new Promise(resolve => {
        let request;
        try {
          request = window.indexedDB.open(DB_NAME, 1);
        } catch {
          resolve(null);
          return;
        }
        request.onupgradeneeded = () => {
          const database = request.result;
          if (!database.objectStoreNames.contains('images')) {
            database.createObjectStore('images', { keyPath: 'key' });
          }
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => resolve(null);
        request.onblocked = () => resolve(null);
      });
    }
    return databasePromise;
  }

  async function readPersisted(key) {
    const database = await openDatabase();
    if (!database) return null;
    return new Promise(resolve => {
      try {
        const request = database.transaction('images', 'readonly').objectStore('images').get(key);
        request.onsuccess = () => {
          const record = request.result;
          const age = Date.now() - Number(record?.savedAt || 0);
          if (record?.blob && Number.isFinite(age) && age >= 0 && age <= CACHE_TTL_MS) {
            resolve(record);
            return;
          }
          if (record) {
            try {
              database.transaction('images', 'readwrite').objectStore('images').delete(key);
            } catch {}
          }
          resolve(null);
        };
        request.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }

  async function persist(key, blob) {
    if (!blob || blob.size > 6 * 1024 * 1024) return;
    const database = await openDatabase();
    if (!database) return;
    return new Promise(resolve => {
      try {
        const transaction = database.transaction('images', 'readwrite');
        const store = transaction.objectStore('images');
        store.put({ key, blob, savedAt: Date.now() });
        const all = store.getAll();
        all.onsuccess = () => {
          const records = Array.isArray(all.result) ? all.result : [];
          const now = Date.now();
          const valid = records
            .filter(record => {
              const age = now - Number(record.savedAt || 0);
              return age >= 0 && age <= CACHE_TTL_MS;
            })
            .sort((a, b) => Number(a.savedAt || 0) - Number(b.savedAt || 0));
          const remove = records.filter(record => !valid.includes(record));
          while (valid.length > CACHE_MAX_ENTRIES) remove.push(valid.shift());
          remove.forEach(record => store.delete(record.key));
        };
        transaction.oncomplete = () => resolve();
        transaction.onerror = () => resolve();
        transaction.onabort = () => resolve();
      } catch {
        resolve();
      }
    });
  }

  function remember(key, blob, savedAt = Date.now()) {
    const previous = cache.get(key);
    if (previous) URL.revokeObjectURL(previous.url);
    const entry = { url: URL.createObjectURL(blob), savedAt, lastUsed: Date.now() };
    cache.set(key, entry);
    while (cache.size > CACHE_MAX_ENTRIES) {
      const oldest = [...cache.entries()].sort((a, b) => a[1].lastUsed - b[1].lastUsed)[0];
      if (!oldest) break;
      URL.revokeObjectURL(oldest[1].url);
      cache.delete(oldest[0]);
    }
    return entry.url;
  }

  async function load(path) {
    const token = readToken();
    const key = cacheKey(path, token);
    const now = Date.now();
    const cached = key ? cache.get(key) : null;
    if (cached && now - cached.savedAt >= 0 && now - cached.savedAt <= CACHE_TTL_MS) {
      cached.lastUsed = now;
      return cached.url;
    }
    if (cached) {
      URL.revokeObjectURL(cached.url);
      cache.delete(key);
    }
    if (key && requests.has(key)) return requests.get(key);

    const request = (async () => {
      if (key) {
        const persisted = await readPersisted(key);
        if (persisted) return remember(key, persisted.blob, persisted.savedAt);
      }
      const response = await fetch(apiBase() + path, {
        headers: { Authorization: 'Bearer ' + token, Accept: 'image/webp' },
        cache: 'no-store',
        credentials: 'omit',
        ...(window.TICO_API_MODE === 'local' ? { targetAddressSpace: 'loopback' } : {}),
      });
      if (!response.ok) throw new Error('Imagem indisponível.');
      const blob = await response.blob();
      if (!blob.size) throw new Error('Imagem indisponível.');
      if (!key) return URL.createObjectURL(blob);
      const url = remember(key, blob);
      persist(key, blob).catch(() => undefined);
      return url;
    })();

    if (key) requests.set(key, request);
    try {
      return await request;
    } finally {
      if (key && requests.get(key) === request) requests.delete(key);
    }
  }

  function release(url) {
    if (!url) return;
    const retained = [...cache.values()].some(entry => entry.url === url);
    if (!retained) URL.revokeObjectURL(url);
  }

  async function remove(path) {
    const key = cacheKey(path, readToken());
    if (!key) return;
    const entry = cache.get(key);
    if (entry) URL.revokeObjectURL(entry.url);
    cache.delete(key);
    const database = await openDatabase();
    if (!database) return;
    try {
      database.transaction('images', 'readwrite').objectStore('images').delete(key);
    } catch {}
  }

  function clear() {
    cache.forEach(entry => URL.revokeObjectURL(entry.url));
    cache.clear();
  }

  window.addEventListener('pagehide', event => {
    if (!event.persisted) clear();
  });
  window.TicoStoryImageCache = Object.freeze({ load, release, remove, clear });
})();

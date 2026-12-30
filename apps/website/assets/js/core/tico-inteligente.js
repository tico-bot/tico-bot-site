(() => {
  'use strict';

  const DATA_REFRESH_MS = 45 * 1000;
  const REQUEST_DEDUPE_MS = 12 * 1000;
  const PROFILE_CACHE_MAX_AGE_MS = 2 * 60 * 1000;
  let profileRevision = 0, socialRevision = 0;
  const IMAGE_LIMIT = 6;
  const AVATAR_LIMIT = 12;
  const imageReferences = new Map();
  const requests = new Map();
  const responses = new Map();
  let running = false;
  let started = false;
  let refreshTimer = null;
  let lastRunAt = 0;

  function apiBase() {
    return window.TICO_MEDIA_API_BASE || window.TICO_SITE_API_BASE
      || window.TICO_API_BASE || 'https://tico-media-api.onrender.com/api';
  }
  function socialApiBase() {
    return window.TICO_API_BASE || window.TICO_SITE_API_BASE
      || window.TICO_MEDIA_API_BASE || apiBase();
  }
  function mediaApiBase() {
    return window.TICO_MEDIA_API_BASE || window.TICO_SITE_API_BASE
      || window.TICO_API_BASE || apiBase();
  }
  function readToken() {
    try {
      const legacy = localStorage.getItem('jwt');
      if (legacy && !sessionStorage.getItem('piro_jwt')) sessionStorage.setItem('piro_jwt', legacy);
      if (legacy) localStorage.removeItem('jwt');
      return sessionStorage.getItem('piro_jwt');
    } catch {
      return null;
    }
  }
  function tokenKey(token) {
    let hash = 2166136261;
    for (let index = 0; index < token.length; index += 1) {
      hash = Math.imul(hash ^ token.charCodeAt(index), 16777619);
    }
    return (hash >>> 0).toString(36);
  }
  function getJSON(path, { force = false, base = apiBase() } = {}) {
    const token = readToken();
    if (!token) return Promise.reject(new Error('Sessão não disponível.'));
    const requestBase = String(base || apiBase());
    const key = requestBase + '|' + tokenKey(token) + '|' + path;
    const cached = responses.get(key);
    if (!force && cached && Date.now() - cached.savedAt <= REQUEST_DEDUPE_MS) {
      return Promise.resolve(cached.data);
    }
    if (requests.has(key)) return requests.get(key);
    const request = (async () => {
      const response = await fetch(requestBase + path, {
        headers: { Authorization: 'Bearer ' + token, Accept: 'application/json' },
        cache: 'no-store',
        credentials: 'omit',
      });
      const data = await response.json().catch(() => ({}));
      if (readToken() !== token) throw new Error('Sessão alterada durante a consulta.');
      if (!response.ok) {
        const error = new Error((window.TicoPublicErrorMessage?.(data.error, 'Não foi possível carregar os dados.') ?? 'Não foi possível carregar os dados.'));
        error.status = response.status;
        throw error;
      }
      if (requests.get(key) === request) responses.set(key, { data, savedAt: Date.now() });
      while (responses.size > 24) responses.delete(responses.keys().next().value);
      return data;
    })();
    requests.set(key, request);
    request.finally(() => {
      if (requests.get(key) === request) requests.delete(key);
    }).catch(() => undefined);
    return request;
  }
  function getCachedUserProfile() {
    const cached = readToken() ? cacheRead('profile-me', socialApiBase(), PROFILE_CACHE_MAX_AGE_MS) : null;
    return cached ? { ...cached, freshUntil: Date.now() - cached.age + DATA_REFRESH_MS } : null;
  }
  function clearJSON(path, base, token) {
    const key = base + '|' + tokenKey(token) + '|' + path;
    responses.delete(key); requests.delete(key);
  }
  function invalidateUserProfile(token = readToken()) {
    if (!token || readToken() !== token) return;
    profileRevision++; clearJSON('/user/me', socialApiBase(), token);
    window.TicoSessionCache?.remove('profile-me', socialApiBase());
  }
  async function getUserProfile({ force = false } = {}) {
    const token = readToken(), revision = profileRevision;
    if (!token) return null;
    const cached = getCachedUserProfile();
    if (!force && cached?.age <= DATA_REFRESH_MS && cached.data) return cached.data;
    // A verificação ativa do guard vale apenas para a sessão atual; não renova o
    // prazo do cache a partir de uma promessa antiga durante a mesma página.
    const shared = window.TICO_USER_PROFILE_PROMISE;
    if (!force && shared && (window.TICO_AUTH_STATE?.verifying || window.TICO_USER_PROFILE_PENDING)) {
      const verified = await shared.catch(() => null);
      if (readToken() !== token || revision !== profileRevision) return null;
      if (verified?.valid && verified.token === token && verified.profile) return verified.profile;
      if (verified?.token === token) throw Object.assign(new Error('Não foi possível verificar a sessão.'), { status: verified.verified ? 401 : 0 });
    }
    const profile = await getJSON('/user/me', { force, base: socialApiBase() });
    if (readToken() !== token || revision !== profileRevision) return null;
    cacheWrite('profile-me', profile, socialApiBase());
    return profile;
  }
  function cacheRead(namespace, scope = apiBase(), maxAge = 5 * 60 * 1000) {
    return window.TicoSessionCache?.read(namespace, scope, maxAge) || null;
  }
  function cacheWrite(namespace, data, scope = apiBase()) {
    window.TicoSessionCache?.write(namespace, scope, data);
  }
  function isDataLimited() {
    const connection = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    return Boolean(connection?.saveData || /^(slow-2g|2g)$/i.test(connection?.effectiveType || ''));
  }
  function isMediaLimited() {
    const connection = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    return isDataLimited() || /3g/i.test(connection?.effectiveType || '');
  }
  function createStoryImageCache() {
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
    return Object.freeze({ load, release, remove, clear });
  }

  function createStoryCommentsCache({ getJSON, cacheRead, cacheWrite, apiBase, tokenKey, readToken, isAllowed, preloadAuthors }) {
    const CACHE_MAX_AGE_MS = 45 * 1000;
    const PREFETCH_LIMIT = 6;
    const BATCH_SIZE = 2;

    function validId(value) { return /^[a-f0-9]{24}$/i.test(String(value || '')); }
    function cacheNamespace(id) { return 'story-comments:' + id; }
    function cacheScope(base) { return String(base || apiBase()) + '|' + tokenKey(readToken() || ''); }
    function endpoint(id) { return '/ticobox/stories/' + encodeURIComponent(id) + '/comments'; }

    async function load(storyId, { force = false, base = apiBase() } = {}) {
      const id = String(storyId || '');
      if (!validId(id)) throw new Error('Story inválido.');
      const scope = cacheScope(base);
      const cached = cacheRead(cacheNamespace(id), scope, CACHE_MAX_AGE_MS);
      if (!force && cached) {
        void Promise.resolve(preloadAuthors?.(cached.data)).catch(() => undefined);
        return cached.data;
      }
      const data = await getJSON(endpoint(id), { force: true, base });
      cacheWrite(cacheNamespace(id), data, scope);
      void Promise.resolve(preloadAuthors?.(data)).catch(() => undefined);
      return data;
    }

    function save(storyId, data, { base = apiBase() } = {}) {
      const id = String(storyId || '');
      if (!validId(id) || !data || typeof data !== 'object') return false;
      cacheWrite(cacheNamespace(id), data, cacheScope(base));
      void Promise.resolve(preloadAuthors?.(data)).catch(() => undefined);
      return true;
    }

    async function preload(stories, { base = apiBase() } = {}) {
      if (!isAllowed()) return;
      const ids = [], seen = new Set();
      for (const group of stories?.feed || []) {
        for (const story of group.stories || []) {
          const id = String(story?.id || '');
          if (!validId(id) || seen.has(id)) continue;
          seen.add(id);
          ids.push(id);
          if (ids.length >= PREFETCH_LIMIT) break;
        }
        if (ids.length >= PREFETCH_LIMIT) break;
      }
      for (let index = 0; index < ids.length; index += BATCH_SIZE) {
        if (!isAllowed()) return;
        await Promise.allSettled(ids.slice(index, index + BATCH_SIZE).map(id => load(id, { base })));
      }
    }

    return Object.freeze({ load, save, preload });
  }

  function createPPPPhotoCache({ getApiBase, getToken, getTokenKey, isAllowed }) {
    const blobs = new Map();
    const requests = new Map();
    const MAX_CACHE_ENTRIES = 4;
    async function load(code, { force = false } = {}) {
      const profileCode = String(code || '').trim().toUpperCase();
      if (!/^[A-F0-9]{8}$/.test(profileCode)) throw new Error('Código PPP inválido.');
      const token = getToken();
      if (!token) throw new Error('Sessão não disponível para carregar a foto PPP.');
      const base = String(getApiBase() || '').replace(/\/+$/, '');
      if (!base) throw new Error('Não foi possível carregar a foto. Tente novamente em instantes.');
      const key = base + '|' + getTokenKey(token) + '|' + profileCode;
      if (!force && blobs.has(key)) return blobs.get(key);
      if (requests.has(key)) { if (!force) return requests.get(key); await requests.get(key).catch(() => {}); }
      if (token !== getToken()) throw new Error('Sessão alterada.');
      const pending = (async () => {
        const response = await fetch(base + '/ppp/profiles/' + encodeURIComponent(profileCode) + '/photo', {
          method: 'GET',
          headers: { Authorization: 'Bearer ' + token, Accept: 'image/webp' },
          cache: 'no-store', credentials: 'omit',
        });
        if (!response.ok) {
          const data = await response.json().catch(() => ({}));
          if (response.status === 401) {
            try { if (getToken() === token) window.sessionStorage.removeItem('piro_jwt'); } catch {}
            window.dispatchEvent(new CustomEvent('tico-session-expired'));
          }
          throw new Error((window.TicoPublicErrorMessage?.(data?.error, 'Não foi possível carregar a foto PPP.') ?? 'Não foi possível carregar a foto PPP.'));
        }
        const blob = await response.blob();
        if (!blob || !blob.size || token !== getToken()) throw new Error('A foto PPP não está disponível.');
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
  const storyImageCache = createStoryImageCache();
  const storyCommentsCache = createStoryCommentsCache({
    getJSON, cacheRead, cacheWrite, apiBase, tokenKey, readToken,
    isAllowed: () => !isDataLimited() && document.visibilityState !== 'hidden',
    preloadAuthors: preloadStoryCommentAvatars,
  });
  const pppPhotoCache = createPPPPhotoCache({
    getApiBase: socialApiBase, getToken: readToken, getTokenKey: tokenKey,
    isAllowed: () => !isMediaLimited() && document.visibilityState !== 'hidden',
  });

  async function loadStories() {
    const token = readToken(), startedAt = Date.now(), cached = cacheRead('stories-feed');
    if (cached && cached.age <= DATA_REFRESH_MS) return cached.data;
    const data = await getJSON('/ticobox/stories/feed', { force: true });
    const snapshot = { feed: Array.isArray(data.feed) ? data.feed : [] };
    if (readToken() !== token) return null;
    const latest = cacheRead('stories-feed');
    if (latest && latest.age < Date.now() - startedAt) return latest.data;
    cacheWrite('stories-feed', snapshot);
    return snapshot;
  }

  async function loadNotes() {
    const cached = cacheRead('notes-feed');
    if (cached && cached.age <= DATA_REFRESH_MS) return cached.data;
    const [data, replies] = await Promise.all([
      getJSON('/user/notes/feed', { force: true }),
      getJSON('/user/notes/replies', { force: true }).catch(() => null),
    ]);
    const snapshot = {
      notes: Array.isArray(data.notes) ? data.notes : [],
      viewer: data.viewer && typeof data.viewer === 'object' ? data.viewer : {},
      replyCount: Number.isFinite(Number(replies?.total)) ? Math.max(0, Number(replies.total)) : null,
    };
    cacheWrite('notes-feed', snapshot);
    return snapshot;
  }

  async function loadNotifications() {
    const token=readToken();
    const cached = cacheRead('notifications', apiBase(), 2 * 60 * 1000);
    if (cached && cached.age <= DATA_REFRESH_MS) return cached.data;
    const [notifications, requestsResult] = await Promise.allSettled([
      getJSON('/user/notifications', { force: true }),
      getJSON('/user/follow-requests', { force: true }),
    ]);
    if (readToken() !== token) return null;
    const snapshot = { ...(cached?.data || {}) };
    if (notifications.status === 'fulfilled') {
      snapshot.notifications = Array.isArray(notifications.value.notifications)
        ? notifications.value.notifications : [];
      snapshot.unreadCount = notifications.value.unreadCount;
    }
    if (requestsResult.status === 'fulfilled') {
      snapshot.requests = Array.isArray(requestsResult.value.requests)
        ? requestsResult.value.requests : [];
    }
    if (Array.isArray(snapshot.notifications) || Array.isArray(snapshot.requests)) {
      cacheWrite('notifications', snapshot);
    }
    return snapshot;
  }
  function safeProfileCount(value) {
    if (value === null || value === undefined || value === '') return null;
    const count = Number(value);
    return Number.isSafeInteger(count) && count >= 0 ? count : null;
  }
  function createProfileCounters(social, views) {
    return Object.freeze({
      following: safeProfileCount(social?.followingCount),
      followers: safeProfileCount(social?.followersCount),
      views: safeProfileCount(views?.total),
      viewsHasMore: views?.hasMore === true,
      requests: safeProfileCount(social?.pendingCount),
    });
  }
  const profileStatsScope = () => socialApiBase() + '|' + mediaApiBase() + '|' + tokenKey(readToken() || '');
  const getCachedProfileStats = () => readToken() ? cacheRead('profile-social-stats', profileStatsScope(), PROFILE_CACHE_MAX_AGE_MS) : null;
  function invalidateProfileStats() {
    const token = readToken(); if (!token) return;
    socialRevision++; clearJSON('/user/social/me', socialApiBase(), token); clearJSON('/user/profile-views', mediaApiBase(), token);
    window.TicoSessionCache?.remove('profile-social-stats', profileStatsScope());
  }
  async function loadProfileStats({ force = false } = {}) {
    const token = readToken(), revision = socialRevision, scope = profileStatsScope();
    const cached = getCachedProfileStats();
    if (!force && cached && cached.age <= DATA_REFRESH_MS && cached.data?.social) {
      const snapshot = {
        ...cached.data,
        counters: cached.data.counters || createProfileCounters(cached.data.social, cached.data.views),
      };
      if (!cached.data.counters) cacheWrite('profile-social-stats', snapshot, scope);
      return snapshot;
    }
    const [socialResult, viewsResult] = await Promise.allSettled([
      getJSON('/user/social/me', { force, base: socialApiBase() }),
      getJSON('/user/profile-views', { force, base: mediaApiBase() }),
    ]);
    if (readToken() !== token || revision !== socialRevision) throw new Error('Sessão ou perfil alterado durante a consulta.');
    const snapshot = {
      social: socialResult.status === 'fulfilled' ? socialResult.value : null,
      views: viewsResult.status === 'fulfilled' ? viewsResult.value : null,
      counters: createProfileCounters(
        socialResult.status === 'fulfilled' ? socialResult.value : null,
        viewsResult.status === 'fulfilled' ? viewsResult.value : null,
      ),
      socialError: socialResult.status === 'rejected' ? {
        status: Number(socialResult.reason?.status) || 0,
        message: String(socialResult.reason?.message || 'Não foi possível carregar os dados sociais.'),
      } : null,
    };
    if (snapshot.social) cacheWrite('profile-social-stats', snapshot, scope);
    return snapshot;
  }
  function getProfileCounters() {
    const cached = getCachedProfileStats();
    if (!cached?.data) return null;
    return cached.data.counters || createProfileCounters(cached.data.social, cached.data.views);
  }
  async function loadProfileCounters(options = {}) {
    const snapshot = await loadProfileStats(options);
    return snapshot.counters || createProfileCounters(snapshot.social, snapshot.views);
  }
  function pppCacheScope() {
    return socialApiBase() + '|' + tokenKey(readToken() || '');
  }

  function normalizePPPProfile(profile) {
    if (!profile || typeof profile !== 'object') return null;
    const code = String(profile.code || '').trim().toUpperCase();
    const name = String(profile.name || '').trim();
    const age = Number(profile.age);
    const ageBand = ['13-17', '18+'].includes(profile.ageBand) ? profile.ageBand : 'Faixa inconsistente';
    const photoType = ['custom', 'whatsapp'].includes(profile.photoType) ? profile.photoType : 'none';
    const sexLabels = { masculino: 'Masculino', feminino: 'Feminino', intersexo: 'Intersexo' };
    const genderLabels = {
      homem: 'Homem', mulher: 'Mulher', 'nao-binario': 'Não-binário', agenero: 'Agênero',
      outro: 'Outro',
    };
    const photoLabels = { custom: 'Foto personalizada', whatsapp: 'Foto do WhatsApp', none: 'Sem foto' };
    const sex = sexLabels[profile.sex] || '';
    const gender = genderLabels[profile.gender] || '';
    const genderOther = profile.gender === 'outro' ? String(profile.genderOther || '').trim() : '';
    const details = [];
    if (sex) details.push('Sexo: ' + sex);
    if (gender) details.push('Gênero: ' + gender + (genderOther ? ' — ' + genderOther : ''));
    if (photoLabels[photoType]) details.push(photoLabels[photoType]);

    return Object.freeze({
      code: /^[A-F0-9]{8}$/.test(code) ? code : null,
      name,
      age: Number.isSafeInteger(age) && age >= 13 && age <= 120 ? age : null,
      ageBand,
      type: 'Perfil',
      photoType,
      photoLabel: photoLabels[photoType],
      hasPhoto: photoType !== 'none' && /^[A-F0-9]{8}$/.test(code),
      photoAlt: name ? 'Foto PPP de ' + name : 'Foto do perfil PPP',
      sex,
      gender,
      genderOther,
      details: Object.freeze(details),
    });
  }

  function createPPPPersonalArea(home) {
    const profiles = Array.isArray(home?.profiles) ? home.profiles : [];
    const profile = normalizePPPProfile(profiles[0]);
    return Object.freeze({
      section: 'ÁREA PESSOAL',
      title: 'Seu espaço PPP',
      status: profile ? 'Perfil ativo' : 'Sem perfil',
      profile,
      privacyNote: 'Somente perfis associados à sua identidade autenticada.',
      actionLabel: 'Administrar perfil',
      profileCount: profile ? 1 : 0,
    });
  }

  function safePPPMatchCount(home, matchesData) {
    const list = Array.isArray(matchesData) ? matchesData
      : Array.isArray(matchesData?.matches) ? matchesData.matches : null;
    if (list) return list.length;
    const value = Number(home?.summary?.matches);
    return Number.isSafeInteger(value) && value >= 0 ? value : 0;
  }

  function cachePPPMatches(matchesData) {
    const cached = getPPPStats();
    if (!cached) return null;
    const list = Array.isArray(matchesData) ? matchesData
      : Array.isArray(matchesData?.matches) ? matchesData.matches : [];
    const stats = {
      ...cached,
      matches: list.length,
      metrics: {
        ...cached.metrics,
        matches: {
          ...cached.metrics?.matches,
          value: list.length,
        },
      },
    };
    cacheWrite('ppp-summary', stats, pppCacheScope());
    return stats;
  }

  function cachePPPStats(home, matchesData) {
    const safety = home?.safety || {};
    const ageBands = Array.isArray(safety.ageBands)
      ? [...new Set(safety.ageBands.filter(band => band === '13-17' || band === '18+'))] : [];
    const verifiedSafety = {
      ageBands,
      ageIsSelfDeclared: safety.ageIsSelfDeclared === true,
      adultFieldsRestricted: safety.adultFieldsRestricted === true,
      contactRequiresMutualAdultMatch: safety.contactRequiresMutualAdultMatch === true, contactRequiresMutualConsent: safety.contactRequiresMutualConsent === true,
      universalProfile: safety.universalProfile === true,
      profileScope: String(safety.profileScope || ''),
    };
    const personalArea = createPPPPersonalArea(home);
    const profiles = personalArea.profileCount;
    const matches = safePPPMatchCount(home, matchesData);
    const reach = verifiedSafety.universalProfile && verifiedSafety.profileScope === 'global'
      ? 'Global' : 'Indisponível';
    const ageBandsLabel = ageBands.map(band => band === '13-17' ? '13–17' : band).join(' / ') || 'Indisponível';
    const stats = {
      profiles,
      matches,
      reach,
      ageBands,
      safety: verifiedSafety,
      personalArea,
      metrics: {
        profile: {
          label: 'Meu perfil',
          value: profiles,
          description: 'Cadastro único por número de WhatsApp',
        },
        reach: {
          label: 'Alcance',
          value: reach,
          description: 'Um perfil em toda a Rede PPP',
        },
        matches: {
          label: 'Matches',
          value: matches,
          description: 'Conexões recíprocas',
        },
        ageBands: {
          label: 'Faixas etárias',
          value: ageBandsLabel,
          bands: ageBands,
          description: 'Separação no servidor',
        },
      },
    };
    cacheWrite('ppp-summary', stats, pppCacheScope());
    return stats;
  }

  async function loadPPPStats({ force = false } = {}) {
    const token = readToken(), home = await getJSON('/ppp', { force, base: socialApiBase() });
    if (token !== readToken()) throw new Error('Sessão alterada.');
    return { home, stats: cachePPPStats(home) };
  }

  async function loadPPPPersonalArea(options = {}) {
    const result = await loadPPPStats(options);
    return result.stats.personalArea;
  }

  function getPPPStats() {
    return cacheRead('ppp-summary', pppCacheScope(), 2 * 60 * 1000)?.data || null;
  }

  function getPPPPersonalArea() {
    return getPPPStats()?.personalArea || null;
  }

  function accountIdentity(profile) {
    if (!profile || typeof profile !== 'object') return null;
    const profileId = String(profile.profileId || profile.publicProfileId || '');
    const displayName = String(profile.displayName || profile.name || profile.nome || '').trim();
    const username = String(profile.username || '').trim().replace(/^@+/, '');
    const avatarVersion = profile.avatarVersion || profile.avatarUpdatedAt || null;
    const validProfileId = /^[a-f0-9]{24}$/i.test(profileId) ? profileId : null;
    const avatarUrl = validProfileId && window.TicoProfileAvatar?.url
      ? window.TicoProfileAvatar.url(validProfileId, avatarVersion)
      : null;

    return Object.freeze({
      profileId: validProfileId,
      name: displayName,
      displayName,
      username,
      avatarVersion,
      avatarUrl,
      avatarUrlVersion: avatarVersion,
    });
  }

  function preloadAvatar(person, priority = 'low') {
    const id = String(person?.id || person?.profileId || '');
    const version = person?.version || person?.avatarVersion || null;
    if (!/^[a-f0-9]{24}$/i.test(id) || !window.TicoProfileAvatar) return Promise.resolve(null);
    const key = id + '|' + version;
    const existing = imageReferences.get(key);
    if (existing) return existing.__ticoPreloadPromise || Promise.resolve(existing);

    const source = window.TicoProfileAvatar.url(id, version);
    if (!source) return Promise.resolve(null);

    const image = new Image();
    image.decoding = 'async';
    image.fetchPriority = priority;
    const loaded = new Promise(resolve => {
      image.onload = () => resolve(image);
      image.onerror = () => {
        imageReferences.delete(key);
        resolve(null);
      };
    });
    image.__ticoPreloadPromise = loaded;
    imageReferences.set(key, image);
    image.src = source;
    return loaded;
  }

  async function getAccountIdentity({ force = false } = {}) {
    const profile = await getUserProfile({ force });
    const identity = accountIdentity(profile);
    if (identity?.profileId && identity.avatarUrl) {
      void preloadAvatar({
        id: identity.profileId,
        version: identity.avatarVersion,
      }, 'high');
    }
    return identity;
  }

  function addAvatarCandidate(list, seen, person) {
    if (!person || typeof person !== 'object') return;
    const id = String(person.profileId || person.publicProfileId || '');
    if (!/^[a-f0-9]{24}$/i.test(id) || seen.has(id)) return;
    seen.add(id);
    list.push({
      id,
      name: String(person.name || person.displayName || person.nome || person.username || 'Participante'),
      version: person.avatarVersion || person.avatarUpdatedAt || null,
    });
  }

  async function loadTicoBox() {
    const token = readToken(), startedAt = Date.now();
    if (!token) return;
    const settingsCache = cacheRead('ticobox-settings');
    const inboxScope = apiBase() + ':active';
    const inboxCache = cacheRead('ticobox-inbox', inboxScope, 5 * 60 * 1000);
    const settingsTask = settingsCache && settingsCache.age <= DATA_REFRESH_MS
      ? Promise.resolve(settingsCache.data)
      : getJSON('/ticobox/me', { force: true }).then(data => {
        const latest = cacheRead('ticobox-settings');
        if (readToken() === token && (!latest || latest.age >= Date.now() - startedAt)) cacheWrite('ticobox-settings', data);
        return data;
      });
    const inboxTask = inboxCache && inboxCache.age <= DATA_REFRESH_MS
      ? Promise.resolve(inboxCache.data)
      : getJSON('/ticobox/inbox?view=active', { force: true }).then(data => {
        const latest = cacheRead('ticobox-inbox', inboxScope);
        if (readToken() === token && (!latest || latest.age >= Date.now() - startedAt)) cacheWrite('ticobox-inbox', data, inboxScope);
        return data;
      });
    await Promise.allSettled([settingsTask, inboxTask]);
  }

  function collectPeople(stories, notes, notifications, currentProfile) {
    const people = [];
    const seen = new Set();
    addAvatarCandidate(people, seen, currentProfile);
    (stories?.feed || []).forEach(group => addAvatarCandidate(people, seen, group.owner));
    (notes?.notes || []).forEach(note => addAvatarCandidate(people, seen, note));
    addAvatarCandidate(people, seen, notes?.viewer);
    (notifications?.notifications || []).forEach(item => {
      addAvatarCandidate(people, seen, item.actor);
      addAvatarCandidate(people, seen, item.user);
      addAvatarCandidate(people, seen, item.profile);
    });
    (notifications?.requests || []).forEach(item => {
      addAvatarCandidate(people, seen, item.requester);
      addAvatarCandidate(people, seen, item.user);
      addAvatarCandidate(people, seen, item.profile);
    });
    return people.slice(0, AVATAR_LIMIT);
  }

  async function preloadAvatars(people, priority = 'low') {
    if (!window.TicoProfileAvatar || isMediaLimited() || document.visibilityState === 'hidden') return;
    for (let index = 0; index < people.length; index += 3) {
      if (isMediaLimited() || document.visibilityState === 'hidden') return;
      await Promise.all(people.slice(index, index + 3).map(person => preloadAvatar(person, priority)));
    }
  }

  function profileCandidates(profiles) {
    const people = [], seen = new Set();
    (Array.isArray(profiles) ? profiles : []).forEach(item => addAvatarCandidate(people, seen, item?.author || item));
    return people.slice(0, AVATAR_LIMIT);
  }

  async function preloadProfileAvatars(profiles, priority = 'low') {
    const people = profileCandidates(profiles);
    await preloadAvatars(people, priority);
    return people.length;
  }

  function preloadStoryCommentAvatars(payload) {
    const comments = Array.isArray(payload) ? payload : payload?.comments;
    return preloadProfileAvatars((Array.isArray(comments) ? comments : []).map(item => item?.author), 'low');
  }

  function renderProfileAvatar(target, profile) {
    if (!target || !window.TicoProfileAvatar) return null;
    const profileId = profile?.profileId || profile?.publicProfileId || profile?.uid;
    const name = profile?.name || profile?.displayName || profile?.username || 'Participante';
    return window.TicoProfileAvatar.render(target, name, profileId, profile?.avatarVersion || profile?.avatarUpdatedAt);
  }

  async function preloadStoryImages(stories) {
    if (!storyImageCache || isMediaLimited() || document.visibilityState === 'hidden') return;
    const paths = [];
    (stories?.feed || []).forEach(group => (group.stories || []).forEach(story => {
      if (story.type === 'photo' && story.imagePath && paths.length < IMAGE_LIMIT) paths.push(story.imagePath);
    }));
    for (let index = 0; index < paths.length; index += 2) {
      if (isMediaLimited() || document.visibilityState === 'hidden') return;
      await Promise.all(paths.slice(index, index + 2).map(path => (
        storyImageCache.load(path).catch(() => null)
      )));
    }
  }

  function scheduleIdle(callback, timeout = 1800) {
    const run = () => {
      if (document.visibilityState !== 'hidden') callback();
    };
    if (typeof window.requestIdleCallback === 'function') {
      window.requestIdleCallback(run, { timeout });
    } else {
      window.setTimeout(run, 350);
    }
  }

  async function runPreload({ force = false } = {}) {
    if (running || !readToken() || isDataLimited() || document.visibilityState === 'hidden') return;
    const accountOnly = document.body?.dataset.ticoPreload === 'account';
    if (accountOnly) {
      try { const payload=JSON.parse(atob(readToken().split('.')[1].replace(/-/g,'+').replace(/_/g,'/'))); if(payload.tokenType!==undefined || !window.TICO_AUTH_STATE?.member || window.TICO_AUTH_STATE.verifying) return; } catch { return; }
    }
    if (!force && Date.now() - lastRunAt < DATA_REFRESH_MS) return;
    running = true;
    lastRunAt = Date.now();

    try {
      if (accountOnly) {
        const token=readToken(), [profile,notifications]=await Promise.allSettled([getAccountIdentity(),loadNotifications()]);
        if (started && readToken()===token) await preloadAvatars(collectPeople(null,null,notifications.status==='fulfilled'?notifications.value:null,profile.status==='fulfilled'?profile.value:null));
        return;
      }
      const [storiesResult, notesResult, , pppResult, profileResult] = await Promise.allSettled([
        loadStories(), loadNotes(), loadProfileStats(), loadPPPStats({ force }), getAccountIdentity(),
      ]);
      const stories = storiesResult.status === 'fulfilled' ? storiesResult.value : null;
      const notes = notesResult.status === 'fulfilled' ? notesResult.value : null;
      const profile = profileResult.status === 'fulfilled' ? profileResult.value : null;

      scheduleIdle(async () => {
        const [notificationsResult] = await Promise.allSettled([
          loadNotifications(),
          loadTicoBox(),
        ]);
        const notifications = notificationsResult.status === 'fulfilled'
          ? notificationsResult.value : null;
        const people = collectPeople(stories, notes, notifications, profile);
        await preloadAvatars(people);
      });
      scheduleIdle(() => pppPhotoCache?.preload(pppResult.status === 'fulfilled' ? pppResult.value.home : null), 1400);
      scheduleIdle(() => storyCommentsCache?.preload(stories, { base: window.TICO_SITE_API_BASE || apiBase() }), 1800);
      scheduleIdle(() => preloadStoryImages(stories), 2600);
    } finally {
      running = false;
      if(started && readToken())scheduleNextRefresh();
    }
  }

  function scheduleNextRefresh() {
    if (refreshTimer) window.clearTimeout(refreshTimer);
    refreshTimer = window.setTimeout(() => {
      if (document.visibilityState === 'visible') runPreload({ force: true });
      else scheduleNextRefresh();
    }, 90 * 1000);
  }

  function start() {
    if (started || !readToken()) return;
    started = true;
    window.setTimeout(() => runPreload({ force: true }), 160);
  }

  function onAuthState(event) {
    if (event?.detail?.member === true && event.detail.verifying !== true) start();
    if (event?.detail?.member === false && event.detail.verifying !== true) {
      started = false;
      if (refreshTimer) window.clearTimeout(refreshTimer);
      refreshTimer = null;
      pppPhotoCache?.clear();
    }
  }

  window.addEventListener('tico-avatar-updated', () => invalidateUserProfile());
  window.addEventListener('tico-social-refresh', () => invalidateProfileStats());
  window.addEventListener('tico-auth-state-change', onAuthState);
  document.addEventListener('tico-auth-guard-verified', onAuthState);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && started
        && Date.now() - lastRunAt >= DATA_REFRESH_MS) runPreload({ force: true });
  });
  window.addEventListener('online', () => {
    if (started) runPreload({ force: true });
  });
  const connection = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
  connection?.addEventListener?.('change', () => {
    if (started && !isDataLimited()) runPreload({ force: true });
  });

  window.TicoInteligente = Object.freeze({
    scheduleIdle, getJSON,
    getUserProfile, getCachedUserProfile, invalidateUserProfile, profileCacheRevision: () => profileRevision,
    getAccountIdentity,
    renderProfileAvatar,
    preloadProfileAvatars,
    preloadStoryCommentAvatars,
    loadStoryComments: (...args) => storyCommentsCache?.load(...args),
    cacheStoryComments: (...args) => storyCommentsCache?.save(...args),
    loadProfileStats, getCachedProfileStats, invalidateProfileStats,
    getProfileCounters,
    loadProfileCounters,
    loadPPPStats,
    loadPPPPersonalArea,
    getPPPStats,
    getPPPPersonalArea,
    cachePPPStats,
    cachePPPMatches,
    loadPPPPhoto: (code, options) => pppPhotoCache?.load(code, options),
    loadStoryImage: (...args) => storyImageCache?.load(...args),
    releaseStoryImage: (...args) => storyImageCache?.release(...args),
    removeStoryImage: (...args) => storyImageCache?.remove(...args),
    clearStoryImages: (...args) => storyImageCache?.clear(...args),
    start,
    refresh: runPreload,
  });
  if (window.TICO_AUTH_STATE?.member === true && window.TICO_AUTH_STATE.verifying !== true) start();
})();

(() => {
  'use strict';

  const DATA_REFRESH_MS = 45 * 1000;
  const REQUEST_DEDUPE_MS = 12 * 1000;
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
        ...(window.TICO_API_MODE === 'local' ? { targetAddressSpace: 'loopback' } : {}),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        const error = new Error(data.error || 'Não foi possível carregar os dados.');
        error.status = response.status;
        throw error;
      }
      responses.set(key, { data, savedAt: Date.now() });
      while (responses.size > 24) responses.delete(responses.keys().next().value);
      return data;
    })();

    requests.set(key, request);
    request.finally(() => {
      if (requests.get(key) === request) requests.delete(key);
    }).catch(() => undefined);
    return request;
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

  const storyCommentsCache = window.TicoStoryCommentsCache?.create({
    getJSON, cacheRead, cacheWrite, apiBase, tokenKey, readToken,
    isAllowed: () => !isDataLimited() && document.visibilityState !== 'hidden',
  });
  const pppPhotoCache = window.TicoPPPPhotoCache?.create({
    getApiBase: socialApiBase, getToken: readToken, getTokenKey: tokenKey,
    isAllowed: () => !isMediaLimited() && document.visibilityState !== 'hidden',
  });

  async function loadStories() {
    const cached = cacheRead('stories-feed');
    if (cached && cached.age <= DATA_REFRESH_MS) return cached.data;
    const data = await getJSON('/ticobox/stories/feed', { force: true });
    const snapshot = { feed: Array.isArray(data.feed) ? data.feed : [] };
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
    const cached = cacheRead('notifications', apiBase(), 2 * 60 * 1000);
    if (cached && cached.age <= DATA_REFRESH_MS) return cached.data;
    const [notifications, requestsResult] = await Promise.allSettled([
      getJSON('/user/notifications', { force: true }),
      getJSON('/user/follow-requests', { force: true }),
    ]);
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

  async function loadProfileStats({ force = false } = {}) {
    const scope = socialApiBase() + '|' + mediaApiBase() + '|' + tokenKey(readToken() || '');
    const cached = cacheRead('profile-social-stats', scope, 2 * 60 * 1000);
    if (!force && cached && cached.age <= DATA_REFRESH_MS && cached.data?.social) {
      return cached.data;
    }

    const [socialResult, viewsResult] = await Promise.allSettled([
      getJSON('/user/social/me', { force, base: socialApiBase() }),
      getJSON('/user/profile-views', { force, base: mediaApiBase() }),
    ]);
    const snapshot = {
      social: socialResult.status === 'fulfilled' ? socialResult.value : null,
      views: viewsResult.status === 'fulfilled' ? viewsResult.value : null,
      socialError: socialResult.status === 'rejected' ? {
        status: Number(socialResult.reason?.status) || 0,
        message: String(socialResult.reason?.message || 'Não foi possível carregar os dados sociais.'),
      } : null,
    };
    if (snapshot.social) cacheWrite('profile-social-stats', snapshot, scope);
    return snapshot;
  }

  function cachePPPStats(home) {
    const safety = home?.safety || {};
    const ageBands = Array.isArray(safety.ageBands)
      ? safety.ageBands.filter(band => band === '13-17' || band === '18+') : [];
    const matches = Number(home?.summary?.matches);
    const verifiedSafety = {
      ageBands,
      ageIsSelfDeclared: safety.ageIsSelfDeclared === true,
      adultFieldsRestricted: safety.adultFieldsRestricted === true,
      contactRequiresMutualAdultMatch: safety.contactRequiresMutualAdultMatch === true,
      universalProfile: safety.universalProfile === true,
      profileScope: String(safety.profileScope || ''),
    };
    const stats = {
      profiles: Array.isArray(home?.profiles) && home.profiles.length ? 1 : 0,
      matches: Number.isSafeInteger(matches) && matches >= 0 ? matches : 0,
      reach: verifiedSafety.universalProfile && verifiedSafety.profileScope === 'global' ? 'Global' : 'Indisponível',
      ageBands,
      safety: verifiedSafety,
    };
    cacheWrite('ppp-summary', stats, socialApiBase());
    return stats;
  }

  async function loadPPPStats({ force = false } = {}) {
    const home = await getJSON('/ppp', { force, base: socialApiBase() });
    return { home, stats: cachePPPStats(home) };
  }

  function getPPPStats() {
    return cacheRead('ppp-summary', socialApiBase(), 2 * 60 * 1000)?.data || null;
  }

  function addAvatarCandidate(list, seen, person) {
    if (!person || typeof person !== 'object') return;
    const id = String(person.profileId || person.publicProfileId || '');
    if (!/^[a-f0-9]{24}$/i.test(id) || seen.has(id)) return;
    seen.add(id);
    list.push({
      id,
      name: String(person.name || person.displayName || person.username || 'Participante'),
      version: person.avatarVersion || person.avatarUpdatedAt || null,
    });
  }

  async function loadTicoBox() {
    const settingsCache = cacheRead('ticobox-settings');
    const inboxScope = apiBase() + ':active';
    const inboxCache = cacheRead('ticobox-inbox', inboxScope, 5 * 60 * 1000);
    const settingsTask = settingsCache && settingsCache.age <= DATA_REFRESH_MS
      ? Promise.resolve(settingsCache.data)
      : getJSON('/ticobox/me', { force: true }).then(data => {
        cacheWrite('ticobox-settings', data);
        return data;
      });
    const inboxTask = inboxCache && inboxCache.age <= DATA_REFRESH_MS
      ? Promise.resolve(inboxCache.data)
      : getJSON('/ticobox/inbox?view=active', { force: true }).then(data => {
        cacheWrite('ticobox-inbox', data, inboxScope);
        return data;
      });
    await Promise.allSettled([settingsTask, inboxTask]);
  }

  function collectPeople(stories, notes, notifications) {
    const people = [];
    const seen = new Set();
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

  async function preloadAvatars(people) {
    if (!window.TicoProfileAvatar || isMediaLimited() || document.visibilityState === 'hidden') return;
    const candidates = people.filter(person => !imageReferences.has(person.id + '|' + person.version));
    for (let index = 0; index < candidates.length; index += 3) {
      if (isMediaLimited() || document.visibilityState === 'hidden') return;
      await Promise.all(candidates.slice(index, index + 3).map(person => new Promise(resolve => {
        const source = window.TicoProfileAvatar.url(person.id, person.version);
        if (!source) return resolve();
        const image = new Image();
        image.decoding = 'async';
        image.fetchPriority = 'low';
        image.onload = () => resolve();
        image.onerror = () => {
          imageReferences.delete(person.id + '|' + person.version);
          resolve();
        };
        imageReferences.set(person.id + '|' + person.version, image);
        image.src = source;
      })));
    }
  }

  async function preloadStoryImages(stories) {
    if (!window.TicoStoryImageCache || isMediaLimited() || document.visibilityState === 'hidden') return;
    const paths = [];
    (stories?.feed || []).forEach(group => (group.stories || []).forEach(story => {
      if (story.type === 'photo' && story.imagePath && paths.length < IMAGE_LIMIT) paths.push(story.imagePath);
    }));
    for (let index = 0; index < paths.length; index += 2) {
      if (isMediaLimited() || document.visibilityState === 'hidden') return;
      await Promise.all(paths.slice(index, index + 2).map(path => (
        window.TicoStoryImageCache.load(path).catch(() => null)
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
    if (!force && Date.now() - lastRunAt < DATA_REFRESH_MS) return;
    running = true;
    lastRunAt = Date.now();

    try {
      const [storiesResult, notesResult, , pppResult] = await Promise.allSettled([
        loadStories(), loadNotes(), loadProfileStats(), loadPPPStats({ force }),
      ]);
      const stories = storiesResult.status === 'fulfilled' ? storiesResult.value : null;
      const notes = notesResult.status === 'fulfilled' ? notesResult.value : null;

      scheduleIdle(async () => {
        const [notificationsResult] = await Promise.allSettled([
          loadNotifications(),
          loadTicoBox(),
        ]);
        const notifications = notificationsResult.status === 'fulfilled'
          ? notificationsResult.value : null;
        const people = collectPeople(stories, notes, notifications);
        await preloadAvatars(people);
      });
      scheduleIdle(() => pppPhotoCache?.preload(pppResult.status === 'fulfilled' ? pppResult.value.home : null), 1400);
      scheduleIdle(() => storyCommentsCache?.preload(stories, { base: window.TICO_SITE_API_BASE || apiBase() }), 1800);
      scheduleIdle(() => preloadStoryImages(stories), 2600);
    } finally {
      running = false;
      scheduleNextRefresh();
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

  window.TicoBackgroundPreloader = Object.freeze({
    getJSON,
    loadStoryComments: (...args) => storyCommentsCache?.load(...args),
    cacheStoryComments: (...args) => storyCommentsCache?.save(...args),
    loadProfileStats,
    loadPPPStats,
    getPPPStats,
    cachePPPStats,
    loadPPPPhoto: code => pppPhotoCache?.load(code),
    start,
    refresh: runPreload,
  });
  if (window.TICO_AUTH_STATE?.member === true && window.TICO_AUTH_STATE.verifying !== true) start();
})();

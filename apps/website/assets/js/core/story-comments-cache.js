(() => {
  'use strict';

  const CACHE_MAX_AGE_MS = 45 * 1000;
  const PREFETCH_LIMIT = 6;
  const BATCH_SIZE = 2;

  function create({ getJSON, cacheRead, cacheWrite, apiBase, tokenKey, readToken, isAllowed }) {
    function validId(value) { return /^[a-f0-9]{24}$/i.test(String(value || '')); }
    function cacheNamespace(id) { return 'story-comments:' + id; }
    function cacheScope(base) { return String(base || apiBase()) + '|' + tokenKey(readToken() || ''); }
    function endpoint(id) { return '/ticobox/stories/' + encodeURIComponent(id) + '/comments'; }

    async function load(storyId, { force = false, base = apiBase() } = {}) {
      const id = String(storyId || '');
      if (!validId(id)) throw new Error('Story inválido.');
      const scope = cacheScope(base);
      const cached = cacheRead(cacheNamespace(id), scope, CACHE_MAX_AGE_MS);
      if (!force && cached) return cached.data;
      const data = await getJSON(endpoint(id), { force: true, base });
      cacheWrite(cacheNamespace(id), data, scope);
      return data;
    }

    function save(storyId, data, { base = apiBase() } = {}) {
      const id = String(storyId || '');
      if (!validId(id) || !data || typeof data !== 'object') return false;
      cacheWrite(cacheNamespace(id), data, cacheScope(base));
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

  window.TicoStoryCommentsCache = Object.freeze({ create });
})();

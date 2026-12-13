(() => {
  'use strict';

  const $ = id => document.getElementById(id);
  const state = {
    story: null,
    owner: null,
    result: null,
    busy: false,
    open: false,
    filter: 'all',
    requestId: 0,
    request: null,
    onFeedback: null,
  };

  function initials(name) {
    const words = String(name || 'T').trim().split(/\s+/).filter(Boolean);
    return (words.length > 1 ? words[0][0] + words[words.length - 1][0] : (words[0] || 'T').slice(0, 2)).toUpperCase();
  }

  function renderViewers() {
    const list = $('ticobox-story-insights-list');
    const empty = $('ticobox-story-insights-empty');
    const viewers = Array.isArray(state.result?.viewers) ? state.result.viewers : [];
    const filtered = state.filter === 'liked' ? viewers.filter(person => person.liked) : viewers;
    list.replaceChildren();

    if (state.busy && !state.result) {
      empty.textContent = 'Carregando atividade...';
      empty.hidden = false;
      return;
    }
    if (!filtered.length) {
      empty.textContent = state.filter === 'liked'
        ? 'Ninguém curtiu este Story ainda.'
        : 'Este Story ainda não recebeu visualizações.';
      empty.hidden = false;
      return;
    }
    empty.hidden = true;

    filtered.forEach(person => {
      const item = document.createElement('div');
      item.className = 'ticobox-story-insights-person';
      item.setAttribute('role', 'listitem');

      const avatar = document.createElement('span');
      avatar.className = 'ticobox-story-insights-avatar';
      avatar.textContent = initials(person.name);
      if (window.TicoProfileAvatar && person.profileId) {
        window.TicoProfileAvatar.render(avatar, person.name, person.profileId, person.avatarVersion);
      }

      const identity = document.createElement('span');
      identity.className = 'ticobox-story-insights-identity';
      const name = document.createElement('strong');
      name.textContent = person.name || 'Participante';
      identity.append(name);
      if (person.username) {
        const handle = document.createElement('small');
        handle.textContent = '@' + person.username;
        identity.append(handle);
      }

      item.append(avatar, identity);
      if (person.liked) {
        const liked = document.createElement('span');
        liked.className = 'ticobox-story-insights-liked';
        liked.setAttribute('aria-label', 'Curtiu este Story');
        liked.title = 'Curtiu este Story';
        liked.textContent = String.fromCharCode(9829);
        item.append(liked);
      }
      list.append(item);
    });
  }

  function render() {
    const wrap = $('ticobox-story-insights-wrap');
    const button = $('ticobox-story-insights-toggle');
    const panel = $('ticobox-story-insights-panel');
    if (!wrap || !button || !panel) return;
    const isOwn = state.owner?.isMine === true && Boolean(state.story?.id);
    wrap.hidden = !isOwn;
    const viewsCount = Math.max(0, Number(state.result?.viewsCount ?? state.story?.viewsCount) || 0);
    button.setAttribute('aria-expanded', String(state.open));
    button.classList.toggle('is-open', state.open);
    $('ticobox-story-insights-count').textContent = String(viewsCount);
    panel.hidden = !isOwn || !state.open;

    const likesCount = Math.max(0, Number(state.result?.likesCount ?? state.story?.likesCount) || 0);
    $('ticobox-story-insights-total-views').textContent = String(viewsCount);
    $('ticobox-story-insights-total-likes').textContent = String(likesCount);
    document.querySelectorAll('[data-story-insights-filter]').forEach(tab => {
      const selected = tab.dataset.storyInsightsFilter === state.filter;
      tab.classList.toggle('is-active', selected);
      tab.setAttribute('aria-pressed', String(selected));
    });
    if (!panel.hidden) renderViewers();
  }

  async function loadInsights() {
    const story = state.story;
    if (!story?.id || state.owner?.isMine !== true || !state.request || state.busy) return;
    const requestId = ++state.requestId;
    state.busy = true;
    render();
    try {
      const result = await state.request(story.id);
      if (state.requestId !== requestId || state.story?.id !== story.id) return;
      state.result = result;
      story.viewsCount = Math.max(0, Number(result.viewsCount) || 0);
      story.likesCount = Math.max(0, Number(result.likesCount) || 0);
      window.TicoStoryLikes?.refresh?.();
    } catch (error) {
      if (state.requestId === requestId && state.open) {
        state.onFeedback?.(error?.message || 'Não foi possível carregar as visualizações.');
      }
    } finally {
      if (state.requestId === requestId) {
        state.busy = false;
        render();
      }
    }
  }

  function setActive(story, owner) {
    state.requestId += 1;
    state.story = story || null;
    state.owner = owner || null;
    state.result = null;
    state.busy = false;
    state.open = false;
    state.filter = 'all';
    render();
    if (state.owner?.isMine === true) loadInsights();
  }

  function togglePanel(force) {
    state.open = typeof force === 'boolean' ? force : !state.open;
    render();
    if (state.open && !state.result) loadInsights();
  }

  function init({ request, onFeedback } = {}) {
    state.request = request;
    state.onFeedback = onFeedback;
    $('ticobox-story-insights-toggle')?.addEventListener('click', () => togglePanel());
    $('ticobox-story-insights-close')?.addEventListener('click', () => togglePanel(false));
    $('ticobox-story-insights-tabs')?.addEventListener('click', event => {
      const tab = event.target.closest('[data-story-insights-filter]');
      if (!tab) return;
      state.filter = tab.dataset.storyInsightsFilter === 'liked' ? 'liked' : 'all';
      render();
    });
    render();
  }

  window.TicoStoryInsights = Object.freeze({ init, setActive });
})();

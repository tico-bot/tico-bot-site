(() => {
  'use strict';
  const $ = id => document.getElementById(id), FEED_CACHE_MAX_AGE_MS = 5 * 60 * 1000, FEED_CACHE_FRESH_MS = 45 * 1000;
  const state = { feed: [], authorIndex: 0, storyIndex: 0, imageUrl: null, previousFocus: null, menuOpen: false, renderId: 0, storyTimer: null };
  function apiBase() {
    return window.TICO_SITE_API_BASE || 'https://tico-media-api.onrender.com/api';
  }
  function readToken() {
    try {
      const legacy = localStorage.getItem('jwt');
      if (legacy && !sessionStorage.getItem('piro_jwt')) sessionStorage.setItem('piro_jwt', legacy);
      if (legacy) localStorage.removeItem('jwt');
      return sessionStorage.getItem('piro_jwt');
    } catch { return null; }
  }
  function readFeedCache() {
    if (!readToken()) return null;
    const cached = window.TicoSessionCache?.read('stories-feed', apiBase(), FEED_CACHE_MAX_AGE_MS);
    return cached?.data?.feed ? { feed: cached.data.feed, age: cached.age } : null;
  }
  function writeFeedCache(feed) {
    if (readToken() && Array.isArray(feed)) {
      window.TicoSessionCache?.write('stories-feed', apiBase(), { feed });
    }
  }
  function applyFeed(feed) {
    state.feed = Array.isArray(feed) ? feed : [];
    window.TicoSocialUpdates?.setStories(state.feed);
    window.TicoSocialUpdates?.setStatus('stories', '');
  }
  async function api(path, options = {}) {
    const response = await fetch(apiBase() + path, {
      method: options.method || 'GET',
      headers: {
        Authorization: 'Bearer ' + readToken(),
        Accept: 'application/json',
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      },
      ...(options.body ? { body: JSON.stringify(options.body) } : {}),
      cache: 'no-store',
      credentials: 'omit',
      ...(window.TICO_API_MODE === 'local' ? { targetAddressSpace: 'loopback' } : {}),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'Não foi possível carregar os Stories.');
    return data;
  }
  function initials(name) {
    const words = String(name || 'T').trim().split(/\s+/).filter(Boolean);
    return (words.length > 1 ? words[0][0] + words[words.length - 1][0] : (words[0] || 'T').slice(0, 2)).toUpperCase();
  }
  function profileUrl(profile) { const username = String(profile?.username || '').replace(/^@/, '').trim(); return profile?.profileId ? 'usuario.html?id=' + encodeURIComponent(profile.profileId) : username ? 'usuario.html?u=' + encodeURIComponent(username) : ''; }
  function setProfileLink(link, profile, label) { const url = profileUrl(profile); if (url) { link.href = url; link.removeAttribute('aria-disabled'); link.tabIndex = 0; link.setAttribute('aria-label', label); } else { link.removeAttribute('href'); link.setAttribute('aria-disabled', 'true'); link.tabIndex = -1; } }
  function readApi(path) {
    return window.TicoInteligente?.getJSON(path) || api(path);
  }
  async function loadFeed() {
    const cached = readFeedCache();
    if (cached) {
      applyFeed(cached.feed);
      // Voltar a Buscar no mesmo separador mostra o conteúdo imediatamente.
      if (cached.age <= FEED_CACHE_FRESH_MS && !new URLSearchParams(location.search).has('story')) return;
      openSharedStoryFromUrl(false);
    }
    try {
      const data = await readApi('/ticobox/stories/feed');
      applyFeed(data.feed);
      writeFeedCache(state.feed);
      openSharedStoryFromUrl(true);
    } catch (error) {
      if (!cached) {
        state.feed = [];
        window.TicoSocialUpdates?.setStories([]);
        window.TicoSocialUpdates?.setStatus('stories', error.message, true);
      } else {
        window.TicoSocialUpdates?.setStatus('stories', 'Não foi possível atualizar os Stories agora. Exibindo os dados recentes.', true);
      }
    }
  }
  function activeGroup() { return state.feed[state.authorIndex] || null; } function activeStory() { return activeGroup()?.stories?.[state.storyIndex] || null; }
  function releaseImage() {
    window.TicoInteligente?.releaseStoryImage?.(state.imageUrl);
    state.imageUrl = null;
  }
  function renderProgress() {
    const target = $('ticobox-story-progress');
    target.replaceChildren();
    const stories = activeGroup()?.stories || [];
    stories.forEach((story, index) => {
      const bar = document.createElement('span');
      if (index < state.storyIndex) bar.className = 'is-done';
      if (index === state.storyIndex) bar.className = 'is-active';
      target.append(bar);
    });
  }
  function stopStoryTimer() { if (state.storyTimer) clearTimeout(state.storyTimer); state.storyTimer = null; }
  function startStoryTimer(story, renderId) {
    const duration = Math.min(10, Math.max(1, Number(story?.durationSeconds) || 10)), bar = $('ticobox-story-progress').querySelector('.is-active');
    if (bar) { bar.style.setProperty('--story-duration', duration + 's'); bar.classList.add('is-timed'); } state.storyTimer = setTimeout(() => { if (renderId === state.renderId && !$('ticobox-story-overlay').hidden) nextStory(); }, duration * 1000);
  }
  async function renderStory() {
    const renderId = ++state.renderId; stopStoryTimer(); releaseImage();
    const group = activeGroup();
    const story = activeStory();
    if (!group || !story) return closeViewer();
    closeStoryMenu();
    $('ticobox-story-feedback').textContent = '';
    $('ticobox-story-menu').querySelector('[data-story-action="delete"]').hidden = group.owner?.isMine !== true;
    $('ticobox-story-menu').querySelector('[data-story-action="report"]').hidden = group.owner?.isMine === true;
    $('ticobox-story-report-form').hidden = true;
    renderProgress();
    const owner = group.owner || {};
    window.TicoStoryLikes?.setActive(story, owner); window.TicoStoryComments?.setActive(story, owner);
    window.TicoStoryInsights?.setActive(story, owner);
    if (owner.isMine !== true && story.id) {
      api('/ticobox/stories/' + encodeURIComponent(story.id) + '/view', { method: 'POST' }).catch(() => undefined);
    }
    const ownerName = String(owner.name || owner.displayName || owner.username || 'Participante').trim() || 'Participante'; $('ticobox-story-viewer-name').textContent = ownerName; setProfileLink($('ticobox-story-viewer-name-link'), owner, 'Abrir perfil de ' + ownerName); setProfileLink($('ticobox-story-viewer-avatar-link'), owner, 'Abrir perfil de ' + ownerName);
    $('ticobox-story-viewer-time').textContent = 'Publicado em ' + new Intl.DateTimeFormat('pt-BR', {
      hour: '2-digit', minute: '2-digit',
    }).format(new Date(story.createdAt)) + ' · até ' + Math.min(10, Number(story.durationSeconds) || 10) + ' s';
    const avatar = $('ticobox-story-viewer-avatar');
    avatar.replaceChildren(document.createTextNode(initials(ownerName)));
    if (owner.profileId) window.TicoInteligente?.renderProfileAvatar?.(avatar, owner)
      || window.TicoProfileAvatar?.render(avatar, ownerName, owner.profileId, owner.avatarVersion);
    const content = $('ticobox-story-content');
    content.replaceChildren();
    $('ticobox-story-caption').textContent = story.caption || '';
    $('ticobox-story-prev').disabled = false;
    $('ticobox-story-next').disabled = false;
    startStoryTimer(story, renderId);
    if (story.type === 'photo') {
      const image = document.createElement('img');
      image.className = 'ticobox-story-image';
      image.alt = story.caption || 'Foto publicada em um Story';
      image.decoding = 'async';
      image.fetchPriority = 'high';
      content.append(image);
      try {
        const data = await window.TicoInteligente.loadStoryImage(story.imagePath);
        if (renderId !== state.renderId || !content.contains(image)) return;
        state.imageUrl = data;
        image.src = data;
      } catch {
        if (renderId !== state.renderId || !content.contains(image)) return;
        image.alt = 'Imagem indisponível';
        image.removeAttribute('src');
        content.append(createMessage('Imagem temporariamente indisponível.'));
      }
    } else if (story.type === 'question') {
      const card = document.createElement('div');
      card.className = 'ticobox-story-question-card';
      card.append(createLabel('PERGUNTA ANÔNIMA'));
      const question = document.createElement('h2');
      question.textContent = story.question || '';
      card.append(question, createLabel('MINHA RESPOSTA'));
      const answer = document.createElement('div');
      answer.className = 'ticobox-story-answer';
      answer.textContent = story.answer || '';
      card.append(answer);
      content.append(card);
    } else {
      const text = document.createElement('div');
      text.className = 'ticobox-story-text';
      text.textContent = story.text || '';
      content.append(text);
    }
  }
  function createLabel(text) { const label = document.createElement('span'); label.textContent = text; return label; } function createMessage(text) { const node = document.createElement('p'); node.className = 'ticobox-story-text'; node.textContent = text; return node; }
  function openViewer(authorIndex, storyIndex = 0) {
    state.previousFocus = document.activeElement;
    state.authorIndex = authorIndex;
    state.storyIndex = Math.max(0, Math.min(storyIndex, (state.feed[authorIndex]?.stories?.length || 1) - 1));
    $('ticobox-story-overlay').hidden = false;
    document.body.classList.add('ticobox-story-open');
    $('ticobox-story-viewer')?.focus();
    renderStory();
  }
  function openFor(person) {
    const index = state.feed.findIndex(group => {
      if (person?.isMine) return group.owner.isMine === true;
      if (person?.profileId && group.owner.profileId) {
        return String(person.profileId).toLowerCase() === String(group.owner.profileId).toLowerCase();
      }
      return Boolean(person?.username && group.owner.username
        && person.username.toLowerCase() === group.owner.username.toLowerCase());
    });
    if (index >= 0) openViewer(index);
  }
  window.TicoBoxStories = Object.freeze({ openFor });
  function closeViewer() {
    window.TicoStoryComments?.close({ resume: false, restoreFocus: false, animate: false }); state.renderId += 1; closeStoryMenu();
    stopStoryTimer(); releaseImage();
    $('ticobox-story-overlay').hidden = true;
    document.body.classList.remove('ticobox-story-open');
    window.TicoStoryGestures?.reset();
    if (state.previousFocus?.focus) state.previousFocus.focus();
  }
  function nextStory() {
    const group = activeGroup();
    if (state.storyIndex < group.stories.length - 1) {
      state.storyIndex += 1;
    } else if (state.authorIndex < state.feed.length - 1) {
      state.authorIndex += 1;
      state.storyIndex = 0;
    } else return closeViewer();
    renderStory();
  }
  function previousStory() {
    if (state.storyIndex > 0) {
      state.storyIndex -= 1;
    } else if (state.authorIndex > 0) {
      state.authorIndex -= 1;
      state.storyIndex = Math.max(0, state.feed[state.authorIndex].stories.length - 1);
    } else return closeViewer();
    renderStory();
  }
  function showStoryFeedback(message) {
    const text = String(message || '');
    if (!$('ticobox-story-overlay').hidden) {
      $('ticobox-story-feedback').textContent = text;
      return;
    }
    const status = $('social-updates-status');
    status.hidden = !text;
    status.textContent = text;
  }
  function closeStoryMenu(restoreFocus = false) {
    state.menuOpen = false;
    $('ticobox-story-menu').hidden = true;
    $('ticobox-story-menu-toggle').setAttribute('aria-expanded', 'false');
    if (restoreFocus) $('ticobox-story-menu-toggle').focus();
  }
  function toggleStoryMenu() {
    state.menuOpen = !state.menuOpen;
    $('ticobox-story-menu').hidden = !state.menuOpen;
    $('ticobox-story-menu-toggle').setAttribute('aria-expanded', String(state.menuOpen));
    if (state.menuOpen) $('ticobox-story-menu').querySelector('[data-story-action]:not([hidden])')?.focus();
  }
  function showReportForm() {
    $('ticobox-story-report-form').hidden = false;
    $('ticobox-story-menu').querySelector('[data-story-action="share"]').hidden = true;
    $('ticobox-story-menu').querySelector('[data-story-action="report"]').hidden = true;
    $('ticobox-story-report-reason').focus();
  }
  function hideReportForm() {
    $('ticobox-story-report-form').hidden = true;
    $('ticobox-story-menu').querySelector('[data-story-action="share"]').hidden = false;
    $('ticobox-story-menu').querySelector('[data-story-action="report"]').hidden = false;
    $('ticobox-story-menu').querySelector('[data-story-action="report"]')?.focus();
  }
  async function shareActiveStory() {
    const story = activeStory();
    const owner = activeGroup()?.owner || {};
    if (!story?.id) return;
    const url = new URL(window.location.href);
    url.searchParams.set('story', story.id);
    const ownerName = owner.name || owner.username || 'participante';
    const text = story.type === 'text' ? story.text : (story.caption || 'Confira este Story no Tico Bot.');
    const data = { title: 'Story de ' + ownerName, text: String(text || '').slice(0, 240), url: url.href };
    closeStoryMenu();
    try {
      if (navigator.share) {
        await navigator.share(data);
        showStoryFeedback('Story compartilhado.');
        return;
      }
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url.href);
      } else {
        const field = document.createElement('textarea');
        field.value = url.href;
        field.setAttribute('readonly', '');
        field.style.position = 'fixed';
        field.style.opacity = '0';
        document.body.append(field);
        field.select();
        const copied = document.execCommand('copy');
        field.remove();
        if (!copied) throw new Error('Não foi possível copiar o link.');
      }
      showStoryFeedback('Link do Story copiado.');
    } catch (error) {
      if (error?.name !== 'AbortError') showStoryFeedback(error.message || 'Não foi possível compartilhar o Story.');
    }
  }
  async function deleteActiveStory() {
    const story = activeStory();
    const group = activeGroup();
    if (!story?.id || group?.owner?.isMine !== true) return;
    if (!(await window.TicoStoryDeleteDialog?.confirm?.())) return;
    const button = $('ticobox-story-menu').querySelector('[data-story-action="delete"]');
    closeStoryMenu();
    button.disabled = true;
    try {
      await api('/ticobox/stories/' + encodeURIComponent(story.id), { method: 'DELETE' });
      if (story.imagePath) window.TicoInteligente?.removeStoryImage?.(story.imagePath);
      group.stories.splice(state.storyIndex, 1);
      if (!group.stories.length) state.feed.splice(state.authorIndex, 1);
      writeFeedCache(state.feed);
      window.TicoSocialUpdates?.setStories(state.feed);
      closeStoryMenu();
      if (!state.feed.length) {
        closeViewer();
        return;
      }
      state.authorIndex = Math.min(state.authorIndex, state.feed.length - 1);
      state.storyIndex = Math.min(state.storyIndex, state.feed[state.authorIndex].stories.length - 1);
      await renderStory();
      showStoryFeedback('Story excluído.');
    } catch (error) {
      showStoryFeedback(error.message || 'Não foi possível excluir o Story.');
    } finally {
      button.disabled = false;
    }
  }
  async function submitStoryReport(event) {
    event.preventDefault();
    const story = activeStory();
    if (!story?.id) return;
    const reason = $('ticobox-story-report-reason').value;
    const details = $('ticobox-story-report-details').value;
    const submit = $('ticobox-story-report-form').querySelector('[type="submit"]');
    submit.disabled = true;
    try {
      await api('/ticobox/stories/' + encodeURIComponent(story.id) + '/report', {
        method: 'POST', body: { reason, details },
      });
      closeStoryMenu();
      $('ticobox-story-report-reason').value = '';
      $('ticobox-story-report-details').value = '';
      showStoryFeedback('Denúncia enviada. Obrigado por ajudar a manter a comunidade segura.');
    } catch (error) {
      showStoryFeedback(error.message || 'Não foi possível enviar a denúncia.');
    } finally {
      submit.disabled = false;
    }
  }
  function openSharedStoryFromUrl(showMissing = true) {
    const storyId = new URLSearchParams(window.location.search).get('story');
    if (!storyId) return;
    const authorIndex = state.feed.findIndex(group => group.stories?.some(story => String(story.id) === storyId));
    if (authorIndex < 0) {
      if (showMissing) showStoryFeedback('Este Story não está disponível para sua conta ou já expirou.');
      return;
    }
    const storyIndex = state.feed[authorIndex].stories.findIndex(story => String(story.id) === storyId);
    openViewer(authorIndex, storyIndex);
  }
  function bindEvents() {
    window.TicoStoryDeleteDialog?.init();
    $('ticobox-story-close').addEventListener('click', closeViewer); $('ticobox-story-menu-toggle').addEventListener('click', toggleStoryMenu);
    $('ticobox-story-menu').addEventListener('click', event => {
      const action = event.target.closest('[data-story-action]')?.dataset.storyAction;
      if (!action) return;
      if (action === 'share') shareActiveStory();
      if (action === 'delete') deleteActiveStory();
      if (action === 'report') showReportForm();
      if (action === 'report-cancel') hideReportForm();
    });
    $('ticobox-story-report-form').addEventListener('submit', submitStoryReport);
    document.addEventListener('pointerdown', event => {
      if (state.menuOpen && !event.target.closest('.ticobox-story-menu-wrap')) closeStoryMenu();
    });
    $('ticobox-story-next').addEventListener('click', nextStory);
    $('ticobox-story-prev').addEventListener('click', previousStory);
    $('ticobox-story-overlay').addEventListener('click', event => {
      if (event.target === $('ticobox-story-overlay')) closeViewer();
    });
    document.addEventListener('keydown', event => {
      if ($('ticobox-story-delete-dialog').open || $('ticobox-story-overlay').hidden) return;
      if (window.TicoStoryComments?.isOpen()) { if (event.key === 'Escape') { event.preventDefault(); window.TicoStoryComments.close(); } return; }
      if (event.key === 'Escape' && state.menuOpen) {
        event.preventDefault();
        closeStoryMenu(true);
        return;
      }
      if (event.key === 'Escape') closeViewer();
      if (event.key === 'ArrowRight') nextStory();
      if (event.key === 'ArrowLeft') previousStory();
    });
  }
  function init() {
    bindEvents();
    window.TicoStoryGestures?.init({ onNext: nextStory, onPrevious: previousStory, onClose: closeViewer, onLike: () => window.TicoStoryLikes?.likeFromGesture() });
    window.TicoStoryLikes?.init({
      request: storyId => api('/ticobox/stories/' + encodeURIComponent(storyId) + '/like', { method: 'POST' }),
      onFeedback: showStoryFeedback,
    });
    window.TicoStoryComments?.init({request:api,loadComments:id=>window.TicoInteligente?.loadStoryComments?.(id,{base:apiBase()})??api('/ticobox/stories/'+encodeURIComponent(id)+'/comments'),cacheComments:(id,data)=>window.TicoInteligente?.cacheStoryComments?.(id,data,{base:apiBase()}),searchProfiles:q=>api('/user/search?q='+encodeURIComponent(q)),getCurrentProfile:()=>api('/ticobox/me'),onPause:()=>{stopStoryTimer();$('ticobox-story-progress').querySelector('.is-active')?.classList.add('is-paused');},onResume:()=>{const bar=$('ticobox-story-progress').querySelector('.is-active');if(bar){bar.classList.remove('is-timed','is-paused');void bar.offsetWidth;}if(!$('ticobox-story-overlay').hidden&&activeStory())startStoryTimer(activeStory(),state.renderId);}});
    window.TicoStoryInsights?.init({
      request: storyId => api('/ticobox/stories/' + encodeURIComponent(storyId) + '/insights'),
      onFeedback: showStoryFeedback,
    });
    loadFeed();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true }); else init();
})();

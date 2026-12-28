(() => {
  'use strict';

  const $ = id => document.getElementById(id);
  const dashboard = window.TicoBoxDashboard;
  if (!dashboard) return;
  const { api, apiBase, readToken, element, setStatus, formatDate, createButton } = dashboard;
  const state = {
    file: null,
    previewUrl: null,
    storiesRequest: null,
    stories: new Map(),
  };

  async function createTextStory(event) {
    event.preventDefault();
    const token = readToken();
    const button = event.currentTarget.querySelector('button[type="submit"]');
    if (!token || button.disabled) return;
    button.disabled = true;
    try {
      await api('/ticobox/stories/text', {
        method: 'POST',
        json: { text: $('ticobox-story-text').value },
      });
      if (token !== readToken()) return;
      $('ticobox-story-text').value = '';
      $('ticobox-story-count').textContent = '0 / 500';
      setStatus($('ticobox-own-stories-status'), 'Story publicado. Ele ficará disponível por 24 horas.');
      await loadOwnStories({ force: true });
    } catch (error) {
      setStatus($('ticobox-own-stories-status'), error.message, true);
    } finally {
      button.disabled = false;
    }
  }

  function clearPhotoPreview() {
    if (state.previewUrl) URL.revokeObjectURL(state.previewUrl);
    state.previewUrl = null;
    $('ticobox-photo-preview').replaceChildren();
    $('ticobox-photo-preview').hidden = true;
  }

  function selectPhoto() {
    const input = $('ticobox-photo-input');
    const file = input.files?.[0] || null;
    state.file = null;
    clearPhotoPreview();
    const button = $('ticobox-photo-form').querySelector('button[type="submit"]');
    button.disabled = true;
    $('ticobox-photo-label').textContent = file ? file.name : 'Escolher imagem';
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setStatus($('ticobox-own-stories-status'), 'Formato inválido. Utilize JPG, PNG ou WebP.', true);
      input.value = '';
      $('ticobox-photo-label').textContent = 'Escolher imagem';
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setStatus($('ticobox-own-stories-status'), 'A imagem deve ter no máximo 5 MB.', true);
      input.value = '';
      $('ticobox-photo-label').textContent = 'Escolher imagem';
      return;
    }
    state.file = file;
    state.previewUrl = URL.createObjectURL(file);
    const image = document.createElement('img');
    image.src = state.previewUrl;
    image.alt = 'Prévia da imagem selecionada';
    $('ticobox-photo-preview').append(image);
    $('ticobox-photo-preview').hidden = false;
    button.disabled = false;
    setStatus($('ticobox-own-stories-status'), 'Imagem selecionada. A imagem será validada e otimizada no servidor.');
  }

  async function createPhotoStory(event) {
    event.preventDefault();
    const token = readToken();
    if (!state.file || !token) return;
    const form = event.currentTarget;
    const button = form.querySelector('button[type="submit"]');
    if (button.disabled) return;
    const file = state.file;
    const input = $('ticobox-photo-input'), caption = $('ticobox-photo-caption');
    button.disabled = input.disabled = caption.disabled = true;
    try {
      await api('/ticobox/stories/photo', {
        method: 'POST',
        body: file,
        headers: {
          'Content-Type': file.type,
          'X-TicoBox-Caption': $('ticobox-photo-caption').value,
        },
      });
      if (token !== readToken()) return;
      form.reset();
      state.file = null;
      $('ticobox-photo-label').textContent = 'Escolher imagem';
      clearPhotoPreview();
      setStatus($('ticobox-own-stories-status'), 'Foto publicada. O Story expira em 24 horas.');
      await loadOwnStories({ force: true });
    } catch (error) {
      setStatus($('ticobox-own-stories-status'), error.message, true);
      button.disabled = !state.file;
    } finally {
      input.disabled = caption.disabled = false;
    }
  }

  function renderOwnStories(own) {
    const list = $('ticobox-own-stories-list');
    const token = readToken();
    const now = Date.now();
    own = own.filter(story => !story.expiresAt || new Date(story.expiresAt).getTime() > now);
    state.stories = new Map(own.map(story => [story.id, story]));
    list.replaceChildren();
    if (!own.length) {
      setStatus($('ticobox-own-stories-status'), 'Você ainda não publicou Stories.');
      return;
    }
    setStatus($('ticobox-own-stories-status'), '');
    own.slice().reverse().forEach(story => {
      const card = element('article', 'ticobox-own-story-card');
      const preview = element('div', 'ticobox-own-story-preview');
      const label = story.type === 'question' ? story.question
        : story.type === 'text' ? story.text : story.caption || 'Foto publicada';
      preview.append(element('span', '', label));
      if (story.type === 'photo' && window.TicoInteligente?.loadStoryImage) {
        const imagePath = story.imagePath || '/ticobox/stories/' + encodeURIComponent(story.id) + '/image';
        window.TicoInteligente.loadStoryImage(imagePath).then(url => {
          if (!preview.isConnected || token !== readToken()) { window.TicoInteligente.releaseStoryImage?.(url); return; }
          const image = document.createElement('img');
          image.src = url;
          image.alt = 'Foto publicada no Story';
          image.loading = 'lazy';
          image.decoding = 'async';
          preview.replaceChildren(image);
        }).catch(() => {});
      }
      const time = element('small', '', 'Expira ' + formatDate(story.expiresAt));
      card.append(preview, time);
      const remove = createButton('Excluir Story', 'delete-story', story.id);
      card.append(remove);
      list.append(card);
    });
  }

  function readApi(path, options = {}) {
    return window.TicoInteligente?.getJSON(path, options) || api(path);
  }

  async function loadOwnStories({ force = false } = {}) {
    const token = readToken();
    const cacheScope = apiBase() + ':own';
    const cached = window.TicoSessionCache?.read('ticobox-own-stories', cacheScope, 3 * 60 * 1000);
    if (!force && cached?.data && Array.isArray(cached.data.stories)) {
      renderOwnStories(cached.data.stories);
      if (cached.age <= 20 * 1000) return;
    } else {
      setStatus($('ticobox-own-stories-status'), 'Atualizando seus Stories...');
    }
    const previous = state.storiesRequest;
    if (previous && !force) return previous;
    const request = (async () => {
      try {
        if (previous) await previous.catch(() => {});
        if (token !== readToken()) return;
        const data = force ? await api('/ticobox/stories/feed') : await readApi('/ticobox/stories/feed');
        if (token !== readToken() || state.storiesRequest !== request) return;
        if (!Array.isArray(data.feed)) throw new Error('Não foi possível carregar seus Stories.');
        const own = data.feed.find(item => item.owner?.isMine)?.stories || [];
        window.TicoSessionCache?.write('ticobox-own-stories', cacheScope, { stories: own });
        if (force) window.TicoSessionCache?.write('stories-feed', apiBase(), { feed: data.feed });
        renderOwnStories(own);
      } catch (error) {
        if (token === readToken() && state.storiesRequest === request) setStatus($('ticobox-own-stories-status'), error.message, true);
      } finally {
        if (state.storiesRequest === request) state.storiesRequest = null;
      }
    })();
    state.storiesRequest = request;
    return request;
  }

  async function deleteStory(id, button) {
    if (!window.confirm('Excluir este Story?')) return;
    button.disabled = true;
    try {
      await api('/ticobox/stories/' + id, { method: 'DELETE' });
      const story = state.stories.get(id);
      if (story?.imagePath) window.TicoInteligente?.removeStoryImage?.(story.imagePath);
      await loadOwnStories({ force: true });
    } catch (error) {
      button.disabled = false;
      setStatus($('ticobox-own-stories-status'), error.message, true);
    }
  }


  function bindEvents() {
    $('ticobox-text-form').addEventListener('submit', createTextStory);
    $('ticobox-photo-form').addEventListener('submit', createPhotoStory);
    $('ticobox-photo-input').addEventListener('change', selectPhoto);
    $('ticobox-story-text').addEventListener('input', event => {
      $('ticobox-story-count').textContent = Array.from(event.target.value).length + ' / 500';
    });
    $('ticobox-own-stories-list').addEventListener('click', event => {
      const button = event.target.closest('[data-action="delete-story"]');
      if (button) deleteStory(button.dataset.id, button);
    });
    $('ticobox-refresh-stories').addEventListener('click', () => loadOwnStories({ force: true }));
    window.addEventListener('pagehide', clearPhotoPreview);
  }

  window.TicoBoxStoriesManager = { loadOwnStories };
  bindEvents();
})();

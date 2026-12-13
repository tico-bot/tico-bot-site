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
  };

  async function createTextStory(event) {
    event.preventDefault();
    const button = event.currentTarget.querySelector('button[type="submit"]');
    button.disabled = true;
    try {
      await api('/ticobox/stories/text', {
        method: 'POST',
        json: { text: $('ticobox-story-text').value },
      });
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
    if (!state.file) return;
    const button = event.currentTarget.querySelector('button[type="submit"]');
    button.disabled = true;
    try {
      await api('/ticobox/stories/photo', {
        method: 'POST',
        body: state.file,
        headers: {
          'Content-Type': state.file.type,
          'X-TicoBox-Caption': $('ticobox-photo-caption').value,
        },
      });
      event.currentTarget.reset();
      state.file = null;
      $('ticobox-photo-label').textContent = 'Escolher imagem';
      clearPhotoPreview();
      setStatus($('ticobox-own-stories-status'), 'Foto publicada. O Story expira em 24 horas.');
      await loadOwnStories({ force: true });
    } catch (error) {
      setStatus($('ticobox-own-stories-status'), error.message, true);
      button.disabled = !state.file;
    }
  }

  async function fetchStoryImage(id) {
    const token = readToken();
    const response = await fetch(apiBase() + '/ticobox/stories/' + id + '/image', {
      headers: { Authorization: 'Bearer ' + token, Accept: 'image/webp' },
      cache: 'no-store',
      credentials: 'omit',
      ...(window.TICO_API_MODE === 'local' ? { targetAddressSpace: 'loopback' } : {}),
    });
    if (!response.ok) throw new Error('A imagem deste Story não está disponível.');
    return URL.createObjectURL(await response.blob());
  }

  function renderOwnStories(own) {
    const list = $('ticobox-own-stories-list');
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
      if (story.type === 'photo') {
        fetchStoryImage(story.id).then(url => {
          const image = document.createElement('img');
          image.src = url;
          image.alt = 'Foto publicada no Story';
          image.onload = () => URL.revokeObjectURL(url);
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
    return window.TicoBackgroundPreloader?.getJSON(path, options) || api(path);
  }

  async function loadOwnStories({ force = false } = {}) {
    const cacheScope = apiBase() + ':own';
    const cached = window.TicoSessionCache?.read('ticobox-own-stories', cacheScope, 3 * 60 * 1000);
    if (cached?.data && Array.isArray(cached.data.stories)) {
      renderOwnStories(cached.data.stories);
      if (!force && cached.age <= 20 * 1000) return;
    } else {
      setStatus($('ticobox-own-stories-status'), 'Carregando seus Stories...');
    }
    if (state.storiesRequest) return state.storiesRequest;
    state.storiesRequest = (async () => {
      try {
        const data = await readApi('/ticobox/stories/feed', { force });
        const own = Array.isArray(data.feed)
          ? (data.feed.find(item => item.owner?.isMine)?.stories || [])
          : [];
        window.TicoSessionCache?.write('ticobox-own-stories', cacheScope, { stories: own });
        renderOwnStories(own);
      } catch (error) {
        if (!cached?.data) setStatus($('ticobox-own-stories-status'), error.message, true);
      } finally {
        state.storiesRequest = null;
      }
    })();
    return state.storiesRequest;
  }

  async function deleteStory(id, button) {
    if (!window.confirm('Excluir este Story?')) return;
    button.disabled = true;
    try {
      await api('/ticobox/stories/' + id, { method: 'DELETE' });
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

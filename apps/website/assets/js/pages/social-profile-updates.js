(() => {
  'use strict';

  const $ = id => document.getElementById(id);
  let requestSequence = 0;

  function apiBase() {
    return window.TICO_MEDIA_API_BASE || window.TICO_SITE_API_BASE
      || window.TICO_API_BASE || 'https://tico-media-api.onrender.com/api';
  }

  function clear() {
    requestSequence += 1;
    const storyLink = $('social-story-link');
    if (!storyLink) return;
    storyLink.classList.remove('has-story');
    storyLink.removeAttribute('href');
    storyLink.setAttribute('aria-label', 'Foto de perfil');
    const bubble = $('social-note-bubble');
    if (bubble) {
      bubble.hidden = true;
      bubble.removeAttribute('href');
      bubble.textContent = '';
    }
  }

  function matchesProfile(person, profile) {
    if (!person || !profile) return false;
    const profileId = String(profile.profileId || '').toLowerCase();
    const username = String(profile.username || '').replace(/^@/, '').toLowerCase();
    const personId = String(person.profileId || '').toLowerCase();
    const personUsername = String(person.username || '').replace(/^@/, '').toLowerCase();
    return Boolean((profileId && personId && profileId === personId)
      || (username && personUsername && username === personUsername));
  }

  function readFeed(path) {
    const loader = window.TicoInteligente?.getJSON;
    if (!loader) return Promise.reject(new Error('Pré-carregador indisponível.'));
    return loader(path, { base: apiBase() });
  }

  async function load(profile) {
    if (!profile || profile.locked || (profile.blockStatus && profile.blockStatus !== 'none')) { clear(); return; }
    const session = sessionStorage.getItem('piro_jwt');
    if (!session) { clear(); return; }
    const sequence = ++requestSequence;
    const scope = apiBase();
    const storiesCached = window.TicoSessionCache?.read('stories-feed', scope, 5 * 60 * 1000);
    const notesCached = window.TicoSessionCache?.read('notes-feed', scope, 5 * 60 * 1000);
    const storiesTask = storiesCached && storiesCached.age <= 45 * 1000
      ? Promise.resolve(storiesCached.data) : readFeed('/ticobox/stories/feed');
    const notesTask = notesCached && notesCached.age <= 45 * 1000
      ? Promise.resolve(notesCached.data) : readFeed('/user/notes/feed');
    const [storiesResult, notesResult] = await Promise.allSettled([storiesTask, notesTask]);
    if (sequence !== requestSequence || session !== sessionStorage.getItem('piro_jwt')) return;

    const storiesData = storiesResult.status === 'fulfilled'
      ? storiesResult.value : (storiesCached?.data || null);
    const notesData = notesResult.status === 'fulfilled'
      ? notesResult.value : (notesCached?.data || null);
    if (Array.isArray(storiesData?.feed)) {
      window.TicoSessionCache?.write('stories-feed', scope, { feed: storiesData.feed });
    }
    if (Array.isArray(notesData?.notes)) {
      window.TicoSessionCache?.write('notes-feed', scope, {
        notes: notesData.notes,
        viewer: notesData.viewer || {},
        replyCount: notesCached?.data?.replyCount ?? null,
      });
    }

    const now = Date.now();
    const storyGroup = (storiesData?.feed || []).map(group => ({
      ...group,
      stories: (Array.isArray(group.stories) ? group.stories : []).filter(story => (
        !story.expiresAt || new Date(story.expiresAt).getTime() > now
      )),
    })).find(group => matchesProfile(group.owner, profile) && group.stories.length) || null;
    const note = (notesData?.notes || []).find(item => matchesProfile(item, profile)
      && item.id && String(item.text || '').trim()
      && (!item.expiresAt || new Date(item.expiresAt).getTime() > now)) || null;

    if (storyGroup) {
      const latestStory = storyGroup.stories[storyGroup.stories.length - 1];
      if (latestStory?.id) {
        const link = $('social-story-link');
        const url = new URL('buscar.html', window.location.href);
        url.searchParams.set('story', latestStory.id);
        link.href = url.toString();
        link.classList.add('has-story');
        link.setAttribute('aria-label', 'Ver Story de ' + (profile.name || profile.username || 'este perfil'));
      }
    }

    if (note) {
      const bubble = $('social-note-bubble');
      const url = new URL('buscar.html', window.location.href);
      url.searchParams.set('notes', 'tagged');
      url.searchParams.set('note', note.id);
      bubble.href = url.toString();
      bubble.textContent = String(note.text).trim();
      bubble.title = String(note.text).trim();
      bubble.setAttribute('aria-label', 'Ver Nota de '
        + (profile.name || profile.username || 'este perfil') + ': ' + note.text);
      bubble.hidden = false;
    }
  }

  window.TicoSocialProfileUpdates = Object.freeze({ clear, load });
})();

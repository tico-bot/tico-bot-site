(() => {
  'use strict';

  const $ = id => document.getElementById(id);
  const state = {
    story: null,
    owner: null,
    busy: false,
    requestId: 0,
    request: null,
    onFeedback: null,
  };

  function render() {
    const wrap = $('ticobox-story-like-wrap');
    const button = $('ticobox-story-like');
    const story = state.story;
    if (!wrap || !button) return;
    const isOwn = state.owner?.isMine === true;
    wrap.hidden = !story;
    const liked = story?.likedByMe === true;
    const count = Math.max(0, Number(story?.likesCount) || 0);
    button.disabled = state.busy || !story || isOwn;
    button.classList.toggle('is-liked', liked);
    button.classList.toggle('is-own', isOwn);
    button.setAttribute('aria-pressed', String(liked));
    button.setAttribute('aria-label', isOwn
      ? 'Seu Story. ' + count + ' curtidas.'
      : (liked ? 'Descurtir' : 'Curtir') + ' Story. ' + count + ' curtidas.');
    $('ticobox-story-like-label').textContent = isOwn ? 'Seu Story' : liked ? 'Curtido' : 'Curtir';
    $('ticobox-story-like-count').textContent = String(count);
  }

  function setActive(story, owner) {
    state.requestId += 1;
    state.story = story || null;
    state.owner = owner || null;
    state.busy = false;
    render();
  }

  async function toggle() {
    const story = state.story;
    if (!story?.id || state.owner?.isMine === true || state.busy || !state.request) return;
    const requestId = ++state.requestId;
    const wasLiked = story.likedByMe === true;
    const previousCount = Math.max(0, Number(story.likesCount) || 0);
    state.busy = true;
    story.likedByMe = !wasLiked;
    story.likesCount = Math.max(0, previousCount + (wasLiked ? -1 : 1));
    render();

    try {
      const result = await state.request(story.id);
      if (state.requestId !== requestId || state.story?.id !== story.id) return;
      story.likedByMe = result.liked === true;
      story.likesCount = Math.max(0, Number(result.likesCount) || 0);
    } catch (error) {
      if (state.requestId === requestId && state.story?.id === story.id) {
        story.likedByMe = wasLiked;
        story.likesCount = previousCount;
        state.onFeedback?.(error?.message || 'Não foi possível curtir este Story.');
      }
    } finally {
      if (state.requestId === requestId) {
        state.busy = false;
        render();
      }
    }
  }

  function likeFromGesture() {
    if (!state.story?.id || state.owner?.isMine === true) return false;
    if (state.story.likedByMe !== true && !state.busy) toggle();
    return true;
  }

  function refresh() { render(); }

  function init({ request, onFeedback } = {}) {
    state.request = request;
    state.onFeedback = onFeedback;
    $('ticobox-story-like')?.addEventListener('click', toggle);
    render();
  }

  window.TicoStoryLikes = Object.freeze({ init, setActive, likeFromGesture, refresh });
})();

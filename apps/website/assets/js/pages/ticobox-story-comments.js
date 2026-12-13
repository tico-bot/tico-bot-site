(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const state = {
    story: null, owner: null, comments: [], open: false, loading: false, loadError: '',
    sending: false, replyTo: null, currentProfile: null, request: null,
    searchProfiles: null, getCurrentProfile: null, loadComments: null, cacheComments: null,
    onPause: null, onResume: null, searchTimer: null, searchRequest: 0, closeTimer: null,
  };
  function initials(name) {
    const words = String(name || 'T').trim().split(/\s+/).filter(Boolean);
    return (words.length > 1 ? words[0][0] + words[words.length - 1][0] : (words[0] || 'T').slice(0, 2)).toUpperCase();
  }
  function renderAvatar(target, profile) {
    if (!target) return;
    const name = profile?.name || profile?.username || 'Participante';
    target.replaceChildren(document.createTextNode(initials(name)));
    target.classList.add('ticobox-story-comments-avatar');
    if (profile?.profileId) window.TicoInteligente?.renderProfileAvatar?.(target, profile)
      || window.TicoProfileAvatar?.render(target, name, profile.profileId, profile.avatarVersion);
  }
  function profileUrl(profile) {
    if (profile?.profileId) return 'usuario.html?id=' + encodeURIComponent(profile.profileId);
    return profile?.username ? 'usuario.html?u=' + encodeURIComponent(String(profile.username).replace(/^@/, '')) : '';
  }
  function updateCount(count) {
    const total = Math.max(0, Number(count) || 0);
    if (state.story) state.story.commentsCount = total;
    const target = $('ticobox-story-comments-count');
    if (target) target.textContent = total > 99 ? '99+' : String(total);
    $('ticobox-story-comments-open')?.setAttribute('aria-label',
      total + (total === 1 ? ' comentário. Abrir comentários.' : ' comentários. Abrir comentários.'));
  }
  function relativeTime(value) {
    const time = new Date(value || Date.now()).getTime();
    if (!Number.isFinite(time)) return 'agora';
    const seconds = Math.round((time - Date.now()) / 1000);
    const units = [['day', 86400], ['hour', 3600], ['minute', 60], ['second', 1]];
    const [unit, divisor] = units.find(([, size]) => Math.abs(seconds) >= size) || units[3];
    try { return new Intl.RelativeTimeFormat('pt-BR', { numeric: 'auto' }).format(Math.round(seconds / divisor), unit); }
    catch { return 'agora'; }
  }
  function appendCommentText(target, text) {
    const value = String(text || ''), pattern = /@([a-z0-9_]{3,30})/gi;
    let cursor = 0, match;
    while ((match = pattern.exec(value))) {
      target.append(document.createTextNode(value.slice(cursor, match.index)));
      const link = document.createElement('a');
      link.className = 'ticobox-story-comment-mention';
      link.href = 'usuario.html?u=' + encodeURIComponent(match[1].toLowerCase());
      link.textContent = '@' + match[1];
      target.append(link);
      cursor = pattern.lastIndex;
    }
    target.append(document.createTextNode(value.slice(cursor)));
  }
  function createComment(comment, isReply = false) {
    const item = document.createElement('article');
    item.className = 'ticobox-story-comment' + (isReply ? ' is-reply' : '');
    item.dataset.commentId = comment.id || '';
    const authorUrl = profileUrl(comment.author);
    const avatar = document.createElement('span');
    renderAvatar(avatar, comment.author);
    const avatarLink = authorUrl ? document.createElement('a') : null;
    if (avatarLink) {
      avatarLink.className = 'ticobox-story-comment-avatar-link';
      avatarLink.href = authorUrl;
      avatarLink.setAttribute('aria-label', 'Abrir perfil de ' + (comment.author?.name || comment.author?.username || 'Participante'));
      avatarLink.append(avatar);
    }
    const body = document.createElement('div');
    body.className = 'ticobox-story-comment-body';
    const heading = document.createElement('div');
    heading.className = 'ticobox-story-comment-heading';
    const name = document.createElement(authorUrl ? 'a' : 'strong');
    if (authorUrl) { name.className = 'ticobox-story-comment-profile-link'; name.href = authorUrl; }
    name.textContent = comment.author?.username ? '@' + comment.author.username : (comment.author?.name || 'Participante');
    const time = document.createElement('time');
    if (comment.createdAt) {
      const date = new Date(comment.createdAt);
      if (Number.isFinite(date.getTime())) time.dateTime = date.toISOString();
    }
    time.textContent = relativeTime(comment.createdAt);
    heading.append(name, time);
    const message = document.createElement('p');
    appendCommentText(message, comment.text);
    const actions = document.createElement('div');
    actions.className = 'ticobox-story-comment-actions';
    const reply = document.createElement('button');
    reply.type = 'button';
    reply.dataset.commentReply = comment.id || '';
    reply.textContent = 'Responder';
    actions.append(reply);
    if (comment.canDelete) {
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.dataset.commentDelete = comment.id || '';
      remove.textContent = 'Excluir';
      actions.append(remove);
    }
    body.append(heading, message, actions);
    item.append(avatarLink || avatar, body);
    return item;
  }
  function render() {
    const list = $('ticobox-story-comments-list');
    if (!list) return;
    list.replaceChildren();
    if (state.loading || state.loadError) {
      const status = document.createElement('p');
      status.className = 'ticobox-story-comments-empty' + (state.loadError ? ' is-error' : '');
      status.textContent = state.loadError || 'Carregando comentários...';
      list.append(status);
      return;
    }
    if (!state.comments.length) {
      const empty = document.createElement('p');
      empty.className = 'ticobox-story-comments-empty';
      empty.textContent = 'Seja a primeira pessoa a comentar.';
      list.append(empty);
      return;
    }
    const replies = new Map();
    state.comments.filter(comment => comment.parentId).forEach(comment => {
      if (!replies.has(comment.parentId)) replies.set(comment.parentId, []);
      replies.get(comment.parentId).push(comment);
    });
    state.comments.filter(comment => !comment.parentId).forEach(comment => {
      list.append(createComment(comment));
      (replies.get(comment.id) || []).forEach(reply => list.append(createComment(reply, true)));
    });
  }
  function setReply(comment) {
    state.replyTo = comment.parentId || comment.id;
    const username = comment.author?.username;
    $('ticobox-story-comments-replying').hidden = false;
    $('ticobox-story-comments-replying-text').textContent = 'Respondendo a '
      + (username ? '@' + username : (comment.author?.name || 'este comentário'));
    const input = $('ticobox-story-comments-input');
    input.value = username ? '@' + username + ' ' : '';
    updateComposer();
    input.focus();
    input.setSelectionRange(input.value.length, input.value.length);
  }
  function cancelReply() {
    state.replyTo = null;
    $('ticobox-story-comments-replying').hidden = true;
  }
  function updateComposer() {
    const input = $('ticobox-story-comments-input');
    if (!input) return;
    $('ticobox-story-comments-counter').textContent = Array.from(input.value).length + '/60';
    $('ticobox-story-comments-send').disabled = !input.value.trim() || state.sending || !state.story?.id;
  }
  function hideSuggestions() {
    clearTimeout(state.searchTimer);
    $('ticobox-story-comments-suggestions').hidden = true;
    $('ticobox-story-comments-suggestions').replaceChildren();
  }
  function mentionToken() {
    const input = $('ticobox-story-comments-input');
    const before = input.value.slice(0, input.selectionStart);
    const match = /(?:^|\s)@([a-z0-9_]{2,30})$/i.exec(before);
    return match ? { query: match[1], start: match.index + match[0].lastIndexOf('@'), end: before.length } : null;
  }
  function renderSuggestions(profiles, token) {
    const target = $('ticobox-story-comments-suggestions');
    target.replaceChildren();
    const matches = (profiles || []).filter(profile => profile.username);
    void window.TicoInteligente?.preloadProfileAvatars?.(matches, 'high');
    if (!matches.length) { target.hidden = true; return; }
    matches.forEach(profile => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'ticobox-story-comment-suggestion';
      button.dataset.mentionUsername = profile.username;
      const avatar = document.createElement('span');
      renderAvatar(avatar, profile);
      const identity = document.createElement('span');
      identity.className = 'ticobox-story-comment-suggestion-identity';
      const username = document.createElement('strong');
      username.textContent = '@' + profile.username;
      const name = document.createElement('small');
      name.textContent = profile.name || 'Participante';
      identity.append(username, name);
      button.append(avatar, identity);
      target.append(button);
    });
    target.hidden = false;
    target.dataset.tokenStart = String(token.start);
    target.dataset.tokenEnd = String(token.end);
  }
  function searchMentions() {
    const token = mentionToken();
    if (!token || !state.searchProfiles) { hideSuggestions(); return; }
    clearTimeout(state.searchTimer);
    const requestId = ++state.searchRequest;
    state.searchTimer = setTimeout(async () => {
      try {
        const result = await state.searchProfiles(token.query);
        if (requestId !== state.searchRequest || !state.open) return;
        renderSuggestions(result?.profiles || [], token);
      } catch { hideSuggestions(); }
    }, 180);
  }
  function chooseMention(username) {
    const target = $('ticobox-story-comments-suggestions');
    const input = $('ticobox-story-comments-input');
    const start = Number(target.dataset.tokenStart), end = Number(target.dataset.tokenEnd);
    if (!Number.isInteger(start) || !Number.isInteger(end)) return;
    input.setRangeText('@' + username + ' ', start, end, 'end');
    hideSuggestions();
    updateComposer();
    input.focus();
  }
  async function loadComments() {
    if (!state.story?.id || !state.request) return;
    const storyId = String(state.story.id);
    state.loading = true;
    state.loadError = '';
    render();
    try {
      const result = state.loadComments
        ? await state.loadComments(storyId)
        : await state.request('/ticobox/stories/' + encodeURIComponent(storyId) + '/comments');
      if (!state.open || String(state.story?.id || '') !== storyId) return;
      state.comments = Array.isArray(result.comments) ? result.comments : [];
      void window.TicoInteligente?.preloadStoryCommentAvatars?.(state.comments);
      updateCount(result.commentsCount ?? state.comments.length);
    } catch (error) {
      if (String(state.story?.id || '') === storyId) state.loadError = error.message || 'Não foi possível carregar os comentários.';
    } finally {
      if (String(state.story?.id || '') === storyId) {
        state.loading = false;
        render();
      }
    }
  }
  async function loadCurrentProfile() {
    if (state.currentProfile || !state.getCurrentProfile) return;
    try {
      const result = await state.getCurrentProfile();
      state.currentProfile = result?.profile || null;
      if (state.currentProfile) renderAvatar($('ticobox-story-comments-avatar'), state.currentProfile);
    } catch { /* Mantém a inicial como alternativa. */ }
  }

  function open() {
    if (state.open || !state.story?.id) return;
    clearTimeout(state.closeTimer);
    state.closeTimer = null;
    state.open = true;
    const panel = $('ticobox-story-comments-panel'), backdrop = $('ticobox-story-comments-backdrop');
    panel.classList.remove('is-closing', 'is-expanded');
    panel.style.transform = '';
    backdrop.classList.remove('is-closing');
    backdrop.hidden = false;
    panel.hidden = false;
    $('ticobox-story-comments-open').setAttribute('aria-expanded', 'true');
    state.onPause?.();
    loadCurrentProfile();
    loadComments();
    $('ticobox-story-comments-input').focus();
  }
  function close({ resume = true, restoreFocus = true, animate = true } = {}) {
    if (!state.open) return;
    state.open = false;
    hideSuggestions();
    const panel = $('ticobox-story-comments-panel'), backdrop = $('ticobox-story-comments-backdrop');
    $('ticobox-story-comments-open').setAttribute('aria-expanded', 'false');
    if (animate) {
      panel.classList.remove('is-dragging', 'is-expanded');
      panel.classList.add('is-closing');
      backdrop.classList.add('is-closing');
      void panel.offsetHeight;
      panel.style.transform = 'translate3d(0, 100%, 0)';
      state.closeTimer = window.setTimeout(() => {
        state.closeTimer = null;
        if (state.open) return;
        panel.hidden = true; backdrop.hidden = true;
        panel.classList.remove('is-closing'); backdrop.classList.remove('is-closing');
        panel.style.transform = '';
      }, 300);
    } else {
      clearTimeout(state.closeTimer);
      panel.hidden = true; backdrop.hidden = true;
      panel.classList.remove('is-closing', 'is-dragging', 'is-expanded');
      backdrop.classList.remove('is-closing');
      panel.style.transform = '';
    }
    if (restoreFocus) $('ticobox-story-comments-open').focus();
    if (resume) state.onResume?.();
  }
  function setActive(story, owner) {
    const nextId = story?.id ? String(story.id) : null;
    if (nextId !== (state.story?.id ? String(state.story.id) : null)) {
      close({ resume: false, restoreFocus: false, animate: false });
      state.comments = [];
      state.loadError = '';
      cancelReply();
      $('ticobox-story-comments-input').value = '';
    }
    state.story = story || null;
    state.owner = owner || null;
    updateCount(story?.commentsCount || 0);
    updateComposer();
  }
  async function submit(event) {
    event.preventDefault();
    const story = state.story, input = $('ticobox-story-comments-input'), text = input.value.trim();
    if (!story?.id || !text || state.sending) return;
    state.sending = true;
    updateComposer();
    hideSuggestions();
    try {
      const result = await state.request('/ticobox/stories/' + encodeURIComponent(story.id) + '/comments', {
        method: 'POST', body: { text, parentId: state.replyTo },
      });
      if (state.story?.id !== story.id) return;
      if (result.comment) state.comments.push(result.comment);
      const commentsCount = result.commentsCount ?? state.comments.length;
      updateCount(commentsCount);
      state.cacheComments?.(story.id, { comments: state.comments.slice(), commentsCount });
      input.value = '';
      cancelReply();
      render();
      $('ticobox-story-comments-list').scrollTop = $('ticobox-story-comments-list').scrollHeight;
    } catch (error) {
      const status = document.createElement('p');
      status.className = 'ticobox-story-comments-inline-error';
      status.textContent = error.message || 'Não foi possível publicar o comentário.';
      $('ticobox-story-comments-list').append(status);
    } finally {
      state.sending = false;
      updateComposer();
      if (state.open) input.focus();
    }
  }
  async function deleteComment(commentId) {
    const story = state.story;
    if (!story?.id || !commentId) return;
    try {
      const result = await state.request('/ticobox/stories/' + encodeURIComponent(story.id)
        + '/comments/' + encodeURIComponent(commentId), { method: 'DELETE' });
      state.comments = state.comments.filter(comment => comment.id !== commentId && comment.parentId !== commentId);
      const commentsCount = result.commentsCount ?? state.comments.length;
      updateCount(commentsCount);
      state.cacheComments?.(story.id, { comments: state.comments.slice(), commentsCount });
      render();
    } catch (error) {
      const status = document.createElement('p');
      status.className = 'ticobox-story-comments-inline-error';
      status.textContent = error.message || 'Não foi possível excluir o comentário.';
      $('ticobox-story-comments-list').append(status);
    }
  }
  function bindEvents() {
    $('ticobox-story-comments-open')?.addEventListener('click', open);
    $('ticobox-story-comments-backdrop')?.addEventListener('click', () => close());
    $('ticobox-story-comments-close')?.addEventListener('click', () => close());
    window.TicoStoryCommentsPanel?.bind({
      handle: $('ticobox-story-comments-dismiss'), panel: $('ticobox-story-comments-panel'),
      isOpen: () => state.open, onClose: close,
    });
    $('ticobox-story-comments-form')?.addEventListener('submit', submit);
    $('ticobox-story-comments-input')?.addEventListener('input', () => { updateComposer(); searchMentions(); });
    $('ticobox-story-comments-input')?.addEventListener('keydown', event => {
      if (event.key === 'Enter' && !event.shiftKey) {
        event.preventDefault();
        $('ticobox-story-comments-form').requestSubmit();
      }
    });
    $('ticobox-story-comments-cancel-reply')?.addEventListener('click', cancelReply);
    $('ticobox-story-comments-suggestions')?.addEventListener('click', event => {
      const username = event.target.closest('[data-mention-username]')?.dataset.mentionUsername;
      if (username) chooseMention(username);
    });
    $('ticobox-story-comments-list')?.addEventListener('click', event => {
      const replyId = event.target.closest('[data-comment-reply]')?.dataset.commentReply;
      const deleteId = event.target.closest('[data-comment-delete]')?.dataset.commentDelete;
      if (replyId) {
        const comment = state.comments.find(item => item.id === replyId);
        if (comment) setReply(comment);
      } else if (deleteId) deleteComment(deleteId);
    });
  }
  function init(options = {}) {
    state.request = options.request;
    state.loadComments = options.loadComments;
    state.cacheComments = options.cacheComments;
    state.searchProfiles = options.searchProfiles;
    state.getCurrentProfile = options.getCurrentProfile;
    state.onPause = options.onPause;
    state.onResume = options.onResume;
    bindEvents();
    updateComposer();
  }
  window.TicoStoryComments = Object.freeze({ init, setActive, open, close, isOpen: () => state.open });
})();
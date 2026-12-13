(() => {
  'use strict';

  const $ = id => document.getElementById(id);
  const overlay = $('notes-overlay');
  const modalTitle = $('notes-modal-title');
  const composer = $('note-composer');
  const reader = $('note-reader');
  const repliesPanel = $('note-replies-panel');
  const ownText = $('note-text');
  const replyText = $('note-reply-text');
  const NOTES_CACHE_MAX_AGE_MS = 5 * 60 * 1000;
  const NOTES_CACHE_FRESH_MS = 45 * 1000;
  const state = { notes: [], ownNote: null, ownProfile: null, activeNote: null, busy: false, replyCount: null };

  function apiBase() {
    return window.TICO_MEDIA_API_BASE || window.TICO_API_BASE || 'https://tico-media-api.onrender.com/api';
  }

  function readToken() {
    try {
      const legacy = localStorage.getItem('jwt');
      if (legacy && !sessionStorage.getItem('piro_jwt')) sessionStorage.setItem('piro_jwt', legacy);
      if (legacy) localStorage.removeItem('jwt');
      return sessionStorage.getItem('piro_jwt');
    } catch { return null; }
  }

  function readNotesCache() {
    if (!readToken()) return null;
    return window.TicoSessionCache?.read('notes-feed', apiBase(), NOTES_CACHE_MAX_AGE_MS) || null;
  }
  function writeNotesCache(notes = state.notes, viewer = state.ownProfile, replyCount = state.replyCount) {
    if (readToken() && Array.isArray(notes)) {
      window.TicoSessionCache?.write('notes-feed', apiBase(), { notes, viewer: viewer || {}, replyCount });
    }
  }
  function setReplyCount(value) {
    if (!Number.isFinite(Number(value))) return;
    const count = Math.max(0, Number(value));
    state.replyCount = count;
    const button = $('notes-replies-button');
    $('notes-reply-count').textContent = count > 99 ? '99+' : (count ? String(count) : '');
    button.hidden = count === 0;
    button.setAttribute('aria-label', count + ' respostas privadas às suas Notas');
  }
  function openNotesLink() {
    const params = new URLSearchParams(location.search);
    if (params.get('notes') === 'replies') {
      openReplies();
    } else if (params.get('notes') === 'tagged') {
      const noteId = params.get('note') || '';
      const note = state.notes.find(item => item.id === noteId);
      if (note) openReader(note);
      else showStatus('Esta Nota não está mais disponível ou você não pode acessá-la.');
    }
  }

  async function api(path, options = {}) {
    const jwt = readToken();
    const response = await fetch(apiBase() + path, {
      ...options,
      headers: {
        Accept: 'application/json',
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...(jwt ? { Authorization: 'Bearer ' + jwt } : {}),
      },
      credentials: 'omit',
      cache: 'no-store',
      ...(window.TICO_API_MODE === 'local' ? { targetAddressSpace: 'loopback' } : {}),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'Não foi possível concluir esta operação.');
    return data;
  }

  function initials(value) {
    const parts = String(value || 'U').trim().split(/\s+/).filter(Boolean);
    return (parts.length > 1 ? parts[0][0] + parts[parts.length - 1][0] : (parts[0] || 'U').slice(0, 2)).toUpperCase();
  }

  function profileUrl(person) {
    const params = new URLSearchParams();
    if (person.username) params.set('u', person.username);
    else if (person.profileId) params.set('id', person.profileId);
    return params.toString() ? 'usuario.html?' + params : '';
  }

  function showStatus(message, error = false) {
    window.TicoSocialUpdates?.setStatus('notes', message, error);
  }

  function formatPostedAt(value) {
    const date = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(date.getTime())) return '';
    return 'Postada às ' + new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' }).format(date);
  }

  function makeAvatar(name, own = false, profileId = '', avatarData = null) {
    const avatar = document.createElement('span');
    avatar.className = 'profile-note-avatar' + (own ? ' is-own' : '');
    if (window.TicoProfileAvatar) {
      window.TicoProfileAvatar.render(avatar, name, profileId, avatarData?.avatarVersion);
    }
    else avatar.textContent = initials(name);
    return avatar;
  }

  function renderFeed(notes, viewer = {}) {
    state.notes = Array.isArray(notes) ? notes : [];
    state.ownProfile = viewer && typeof viewer === 'object' ? viewer : {};
    state.ownNote = state.notes.find(note => note.isMine) || null;
    const others = state.notes.filter(note => !note.isMine);
    const ownCardData = state.ownNote
      ? {
        ...state.ownNote,
        profileId: state.ownNote.profileId || state.ownProfile.profileId,
        avatarVersion: state.ownNote.avatarVersion || state.ownProfile.avatarVersion,
      }
      : {
        isMine: true,
        name: 'Você',
        text: '',
        profileId: state.ownProfile.profileId,
        avatarVersion: state.ownProfile.avatarVersion,
      };
    window.TicoSocialUpdates?.setNotes([ownCardData, ...others], state.ownProfile);
    showStatus('');
  }

  function readApi(path, options = {}) {
    return window.TicoBackgroundPreloader?.getJSON(path, options) || api(path);
  }

  async function loadReplyCount({ force = false } = {}) {
    try {
      const data = await readApi('/user/notes/replies', { force });
      const count = Number(data.total) || 0;
      setReplyCount(count);
      return count;
    } catch {
      return null;
    }
  }

  async function loadFeed(fallbackOwnNote = null, { useCache = true } = {}) {
    const cached = useCache && !fallbackOwnNote ? readNotesCache() : null;
    if (cached) {
      renderFeed(cached.data.notes, cached.data.viewer);
      if (cached.data.replyCount !== null && cached.data.replyCount !== undefined) setReplyCount(cached.data.replyCount);
      openNotesLink();
      if (cached.age <= NOTES_CACHE_FRESH_MS && !new URLSearchParams(location.search).has('notes')) return;
    }

    try {
      // Feed e contador não dependem um do outro: carregá-los em paralelo
      // remove uma ida sequencial ao servidor a cada abertura da página.
      const [data, replyCount] = await Promise.all([
        readApi('/user/notes/feed', { force: !useCache }),
        loadReplyCount({ force: !useCache }),
      ]);
      const notes = Array.isArray(data.notes) ? [...data.notes] : [];
      if (fallbackOwnNote && !notes.some(note => note.isMine === true)) notes.unshift(fallbackOwnNote);
      renderFeed(notes, data.viewer);
      writeNotesCache(notes, data.viewer, replyCount);
      openNotesLink();
    } catch (error) {
      if (!cached) {
        renderFeed(fallbackOwnNote ? [fallbackOwnNote] : []);
        showStatus(error.message || 'Não foi possível carregar as Notas.', true);
        $('notes-replies-button').disabled = true;
        $('notes-replies-button').hidden = true;
      } else {
        showStatus('Não foi possível atualizar as Notas agora. Exibindo os dados recentes.', true);
      }
    }
  }

  function setModalView(view, title) {
    modalTitle.textContent = title;
    composer.hidden = view !== 'compose';
    reader.hidden = view !== 'read';
    repliesPanel.hidden = view !== 'replies';
    $('notes-feedback').textContent = '';
    $('notes-feedback').classList.remove('is-error');
    overlay.classList.toggle('is-note-reading', view === 'read');
    overlay.classList.toggle('is-note-composing', view === 'compose');
    overlay.hidden = false;
    document.body.classList.add('notes-modal-open');
    if (view === 'compose') ownText.focus();
    else $('notes-close').focus();
  }

  function closeModal() {
    overlay.hidden = true;
    overlay.classList.remove('is-note-reading', 'is-note-composing');
    document.body.classList.remove('notes-modal-open');
    state.activeNote = null;
    window.TicoNoteMentions?.hide();
  }

  function updateComposerAvatar() {
    const avatar = $('note-compose-avatar');
    if (!avatar) return;
    const profile = state.ownProfile || {};
    const note = state.ownNote || {};
    const profileId = note.profileId || profile.profileId;
    const version = note.avatarVersion || profile.avatarVersion;
    if (window.TicoProfileAvatar) {
      window.TicoProfileAvatar.render(avatar, note.name || profile.name || 'Você', profileId, version);
    } else {
      avatar.textContent = initials(note.name || profile.name || 'Você');
    }
  }

  function updateNoteCharacterCount() {
    const counter = $('note-char-count');
    if (!counter) return;
    const count = ownText.value.length;
    counter.textContent = count + ' de 60 caracteres';
    counter.setAttribute('aria-label', count + ' de 60 caracteres');
    counter.classList.toggle('is-near-limit', count >= 50 && count < 60);
    counter.classList.toggle('is-at-limit', count >= 60);
  }

  function openComposer() {
    state.activeNote = null;
    updateComposerAvatar();
    ownText.value = state.ownNote?.text || '';
    updateNoteCharacterCount();
    window.TicoNoteMentions?.set(state.ownNote?.mentioned || []);
    $('note-delete').hidden = !state.ownNote;
    $('note-save').querySelector('span').textContent = state.ownNote ? 'Salvar alterações' : 'Publicar Nota';
    setModalView('compose', state.ownNote ? 'Editar sua Nota' : 'Criar uma Nota');
  }

  function openReader(note) {
    state.activeNote = note;
    if (window.TicoProfileAvatar) window.TicoProfileAvatar.render($('note-author-avatar'), note.name, note.profileId, note.avatarVersion);
    else $('note-author-avatar').textContent = initials(note.name);
    $('note-author-name').textContent = note.name || 'Participante';
    $('note-author-handle').textContent = note.username ? '@' + note.username : 'Comunidade Tico Bot';
    $('note-reader-text').textContent = note.text;
    $('note-reader-text').title = 'Dê dois cliques na Nota para curtir.';
    $('note-reader-like-hint').hidden = note.isMine === true;
    $('note-edit-button').hidden = note.isMine !== true;
    $('note-reply-form').hidden = note.isMine === true;
    const postedAt = $('note-reader-posted-at');
    const postedAtDate = new Date(note.createdAt);
    const postedAtLabel = formatPostedAt(postedAtDate);
    postedAt.textContent = postedAtLabel;
    postedAt.hidden = !postedAtLabel;
    if (postedAtLabel) postedAt.dateTime = postedAtDate.toISOString();
    else postedAt.removeAttribute('datetime');
    replyText.value = '';
    setModalView('read', 'Nota');
    updateLikeControls(note);
  }

  function updateLikeControls(note) {
    const likes = Array.isArray(note?.likes) ? note.likes : [];
    const liked = note?.likedByMe === true;
    const button = $('note-like-button');
    button.hidden = note?.isMine === true;
    button.classList.toggle('is-liked', liked);
    button.setAttribute('aria-pressed', String(liked));
    $('note-like-label').textContent = liked ? 'Curtido' : 'Curtir';
    $('note-like-count').textContent = String(Number(note?.likesCount ?? likes.length) || 0);
    const names = likes.slice(0, 2).map(item => item.name || 'Alguém');
    $('note-likes-summary').textContent = !likes.length
      ? 'Nenhuma curtida ainda.'
      : likes.length === 1
        ? 'Curtida por ' + names[0]
        : likes.length === 2
          ? 'Curtida por ' + names[0] + ' e ' + names[1]
          : 'Curtida por ' + names[0] + ' e mais ' + (likes.length - 1) + ' pessoas';
  }

  function renderReplies(items) {
    const box = $('note-replies-list');
    box.replaceChildren();
    const replies = Array.isArray(items) ? items : [];
    if (!replies.length) {
      const empty = document.createElement('p');
      empty.className = 'profile-notes-empty';
      empty.textContent = 'Quando alguém responder à sua Nota, a mensagem aparecerá aqui.';
      box.append(empty);
      return;
    }
    for (const reply of replies) {
      const row = document.createElement('article');
      row.className = 'profile-note-reply';
      row.append(makeAvatar(reply.name, false, reply.profileId));
      const content = document.createElement('div');
      content.className = 'profile-note-reply-content';
      const heading = document.createElement('div');
      heading.className = 'profile-note-reply-heading';
      const name = document.createElement('strong');
      name.textContent = reply.name || 'Participante';
      const date = document.createElement('time');
      const created = new Date(reply.createdAt);
      date.textContent = Number.isNaN(created.getTime()) ? '' : new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }).format(created);
      heading.append(name, date);
      const message = document.createElement('p');
      message.textContent = reply.text;
      content.append(heading, message);
      const url = profileUrl(reply);
      if (url) {
        const link = document.createElement('a');
        link.href = url;
        link.textContent = 'Ver perfil';
        content.append(link);
      }
      row.append(content);
      box.append(row);
    }
  }

  async function openReplies() {
    setModalView('replies', 'Respostas às suas Notas');
    const box = $('note-replies-list');
    box.replaceChildren();
    const loading = document.createElement('p');
    loading.className = 'profile-notes-empty';
    loading.textContent = 'Carregando respostas...';
    box.append(loading);
    try {
      const data = await api('/user/notes/replies');
      renderReplies(data.replies);
      const count = Number(data.total) || 0;
      $('notes-reply-count').textContent = count > 99 ? '99+' : (count ? String(count) : '');
      $('notes-replies-button').hidden = count === 0;
    } catch (error) {
      box.replaceChildren();
      const message = document.createElement('p');
      message.className = 'profile-notes-empty is-error';
      message.textContent = error.message || 'Não foi possível carregar as respostas.';
      box.append(message);
    }
  }

  async function saveNote(event) {
    event.preventDefault();
    const text = ownText.value.trim();
    if (!text) {
      $('notes-feedback').textContent = 'Escreva uma Nota antes de publicar.';
      $('notes-feedback').classList.add('is-error');
      return;
    }
    const button = $('note-save');
    button.disabled = true;
    try {
      const saved = await api('/user/notes', {
        method: 'POST',
        body: JSON.stringify({
          text,
          mentions: (window.TicoNoteMentions?.get() || []).map(person => person.profileId),
        }),
      });
      const previousOwn = state.ownNote || {};
      const savedOwnNote = {
        ...previousOwn,
        ...(saved.note || {}),
        id: saved.note?.id || previousOwn.id || '',
        text: saved.note?.text || text,
        isMine: true,
        name: previousOwn.name || state.ownProfile?.name || 'Você',
        profileId: previousOwn.profileId || state.ownProfile?.profileId || '',
        avatarVersion: previousOwn.avatarVersion || state.ownProfile?.avatarVersion || null,
        createdAt: saved.note?.createdAt || new Date().toISOString(),
      };
      state.ownNote = savedOwnNote;
      state.notes = [savedOwnNote, ...state.notes.filter(note => !note.isMine)];
      writeNotesCache(state.notes, state.ownProfile || {});
      window.TicoSocialUpdates?.setNotes(state.notes, state.ownProfile || {});
      closeModal();
      window.dispatchEvent(new Event('tico-social-refresh'));
      await loadFeed(savedOwnNote, { useCache: false });
    } catch (error) {
      $('notes-feedback').textContent = error.message || 'Não foi possível publicar sua Nota.';
      $('notes-feedback').classList.add('is-error');
    } finally {
      button.disabled = false;
    }
  }

  async function deleteNote() {
    const button = $('note-delete');
    button.disabled = true;
    try {
      await api('/user/notes/me', { method: 'DELETE' });
      state.ownNote = null;
      state.notes = state.notes.filter(note => !note.isMine);
      renderFeed(state.notes, state.ownProfile || {});
      writeNotesCache(state.notes, state.ownProfile || {});
      closeModal();
      await loadFeed(null, { useCache: false });
    } catch (error) {
      $('notes-feedback').textContent = error.message || 'Não foi possível apagar sua Nota.';
      $('notes-feedback').classList.add('is-error');
    } finally {
      button.disabled = false;
    }
  }

  async function toggleNoteLike(note = state.activeNote) {
    const button = $('note-like-button');
    if (!note || button.disabled) return;
    button.disabled = true;
    try {
      const result = await api('/user/notes/' + encodeURIComponent(note.id) + '/likes', {
        method: 'POST',
      });
      await loadFeed(null, { useCache: false });
      state.activeNote = state.notes.find(item => item.id === note.id) || {
        ...note, likedByMe: result.liked, likesCount: result.likesCount,
      };
      updateLikeControls(state.activeNote);
      if (result.liked) window.TicoNoteLikes?.animate(button);
      $('notes-feedback').textContent = result.liked ? 'Você curtiu esta Nota.' : 'Curtida removida.';
    } catch (error) {
      $('notes-feedback').textContent = error.message || 'Não foi possível atualizar a curtida.';
      $('notes-feedback').classList.add('is-error');
    } finally {
      button.disabled = false;
    }
  }

  async function sendReply(event) {
    event.preventDefault();
    if (!state.activeNote) return;
    const text = replyText.value.trim();
    if (!text) {
      $('notes-feedback').textContent = 'Escreva uma resposta antes de enviar.';
      $('notes-feedback').classList.add('is-error');
      return;
    }
    const button = $('note-send-reply');
    button.disabled = true;
    try {
      await api('/user/notes/' + encodeURIComponent(state.activeNote.id) + '/replies', {
        method: 'POST',
        body: JSON.stringify({ text }),
      });
      $('notes-feedback').textContent = 'Resposta enviada em privado.';
      replyText.value = '';
      const replyCount = await loadReplyCount();
      if (replyCount !== null) writeNotesCache();
    } catch (error) {
      $('notes-feedback').textContent = error.message || 'Não foi possível enviar sua resposta.';
      $('notes-feedback').classList.add('is-error');
    } finally {
      button.disabled = false;
    }
  }

  function openById(noteId) {
    const note = state.notes.find(item => item.id === noteId);
    if (note) openReader(note);
  }

  function openMine() {
    openComposer();
  }

  window.TicoProfileNotes = Object.freeze({ openById, openMine });

  $('note-reader-text').addEventListener('dblclick', event => {
    if (!state.activeNote || state.activeNote.isMine) return;
    event.preventDefault();
    toggleNoteLike(state.activeNote);
  });

  $('notes-replies-button').addEventListener('click', openReplies);
  $('notes-close').addEventListener('click', closeModal);
  overlay.addEventListener('click', event => {
    if (event.target === overlay) closeModal();
  });
  document.addEventListener('keydown', event => {
    if (!overlay.hidden && event.key === 'Escape') closeModal();
  });
  ownText.addEventListener('input', updateNoteCharacterCount);
  composer.addEventListener('submit', saveNote);
  $('note-delete').addEventListener('click', deleteNote);
  $('note-edit-button').addEventListener('click', openComposer);
  $('note-like-button').addEventListener('click', () => toggleNoteLike());
  $('note-reply-form').addEventListener('submit', sendReply);
  loadFeed();
})();

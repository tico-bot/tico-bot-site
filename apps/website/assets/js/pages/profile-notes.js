(() => {
  'use strict';

  const $ = id => document.getElementById(id);
  const overlay = $('notes-overlay');
  const modalTitle = $('notes-modal-title');
  const composer = $('note-composer');
  const reader = $('note-reader');
  const repliesPanel = $('note-replies-panel');
  const strip = $('notes-strip');
  const status = $('notes-status');
  const ownText = $('note-text');
  const EMPTY_NOTE_PROMPTS = window.TicoNotePrompts || ['Compartilhe algo...'];
  const EMPTY_NOTE_PROMPT = EMPTY_NOTE_PROMPTS[
    Math.floor(Math.random() * EMPTY_NOTE_PROMPTS.length)
  ];
  const replyText = $('note-reply-text');
  const state = { notes: [], ownNote: null, ownProfile: null, activeNote: null, busy: false };

  function apiBase() {
    return window.TICO_API_MODE === 'local'
      ? 'http://127.0.0.1:3000/api'
      : (window.TICO_API_BASE || 'https://tico-bot-mt64.onrender.com/api');
  }

  function readToken() {
    try {
      const legacy = localStorage.getItem('jwt');
      if (legacy && !sessionStorage.getItem('piro_jwt')) sessionStorage.setItem('piro_jwt', legacy);
      if (legacy) localStorage.removeItem('jwt');
      return sessionStorage.getItem('piro_jwt');
    } catch { return null; }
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
    status.textContent = message;
    status.classList.toggle('is-error', error);
    status.hidden = !message;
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

  function makeNoteItem(note) {
    const own = note.isMine === true;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'profile-note-item' + (own ? ' is-own' : '');
    button.dataset.noteId = own ? '' : note.id;
    button.dataset.noteAction = own ? 'compose' : 'read';
    button.setAttribute('aria-label', own ? (note.text ? 'Editar sua Nota' : 'Adicionar sua Nota') : 'Ver Nota de ' + note.name);

    const bubble = document.createElement('span');
    bubble.className = 'profile-note-bubble';
    const bubbleText = note.text || (own ? EMPTY_NOTE_PROMPT : '');
    bubble.textContent = bubbleText;
    if (bubbleText) bubble.title = bubbleText;
    const avatar = makeAvatar(own ? 'Você' : note.name, own, note.profileId, note);
    const avatarWrap = document.createElement('span');
    avatarWrap.className = 'profile-note-avatar-wrap';
    avatarWrap.append(avatar);
    if (own && !note.text) {
      const plus = document.createElement('span');
      plus.className = 'profile-note-plus';
      plus.textContent = '+';
      plus.setAttribute('aria-hidden', 'true');
      avatarWrap.append(plus);
    }
    const name = document.createElement('span');
    name.className = 'profile-note-name';
    name.textContent = own ? 'Sua nota' : (note.name || 'Participante');
    button.append(bubble, avatarWrap, name);
    const likePreview = window.TicoNoteLikes?.createPreview(note.likes);
    if (likePreview) button.append(likePreview);
    return button;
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
    const ownCard = makeNoteItem(ownCardData);
    strip.replaceChildren(ownCard, ...others.map(makeNoteItem));
    if (!others.length) {
      showStatus('As Notas dos seus seguidores aparecerão aqui. Você pode começar publicando a sua.');
    } else {
      showStatus('');
    }
  }

  async function loadReplyCount() {
    try {
      const data = await api('/user/notes/replies');
      const count = Number(data.total) || 0;
      const button = $('notes-replies-button');
      $('notes-reply-count').textContent = count > 99 ? '99+' : (count ? String(count) : '');
      button.hidden = count === 0;
      button.setAttribute('aria-label', count + ' respostas privadas às suas Notas');
    } catch {
      $('notes-replies-button').hidden = true;
      $('notes-reply-count').textContent = '';
    }
  }

  async function loadFeed() {
    try {
      const data = await api('/user/notes/feed');
      renderFeed(data.notes, data.viewer);
      await loadReplyCount();
      const params = new URLSearchParams(location.search);
      if (params.get('notes') === 'replies') {
        openReplies();
      } else if (params.get('notes') === 'tagged') {
        const noteId = params.get('note') || '';
        const note = state.notes.find(item => item.id === noteId);
        if (note) openReader(note);
        else showStatus('Esta Nota não está mais disponível ou você não pode acessá-la.');
      }
    } catch (error) {
      renderFeed([]);
      showStatus(error.message || 'Não foi possível carregar as Notas.', true);
      $('notes-replies-button').disabled = true;
      $('notes-replies-button').hidden = true;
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
    if (window.TicoProfileAvatar) window.TicoProfileAvatar.render($('note-author-avatar'), note.name, note.profileId);
    else $('note-author-avatar').textContent = initials(note.name);
    $('note-author-name').textContent = note.name || 'Participante';
    $('note-author-handle').textContent = note.username ? '@' + note.username : 'Comunidade Tico Bot';
    $('note-reader-text').textContent = note.text;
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
      await api('/user/notes', {
        method: 'POST',
        body: JSON.stringify({
          text,
          mentions: (window.TicoNoteMentions?.get() || []).map(person => person.profileId),
        }),
      });
      closeModal();
      window.dispatchEvent(new Event('tico-social-refresh'));
      await loadFeed();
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
      closeModal();
      await loadFeed();
    } catch (error) {
      $('notes-feedback').textContent = error.message || 'Não foi possível apagar sua Nota.';
      $('notes-feedback').classList.add('is-error');
    } finally {
      button.disabled = false;
    }
  }

  async function toggleNoteLike() {
    const note = state.activeNote;
    const button = $('note-like-button');
    if (!note || button.disabled) return;
    button.disabled = true;
    try {
      const result = await api('/user/notes/' + encodeURIComponent(note.id) + '/likes', {
        method: 'POST',
      });
      await loadFeed();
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
    } catch (error) {
      $('notes-feedback').textContent = error.message || 'Não foi possível enviar sua resposta.';
      $('notes-feedback').classList.add('is-error');
    } finally {
      button.disabled = false;
    }
  }

  strip.addEventListener('click', event => {
    const button = event.target.closest('[data-note-action]');
    if (!button) return;
    if (button.dataset.noteAction === 'compose') return openComposer();
    const note = state.notes.find(item => item.id === button.dataset.noteId);
    if (note) openReader(note);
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
  $('note-like-button').addEventListener('click', toggleNoteLike);
  $('note-reply-form').addEventListener('submit', sendReply);
  loadFeed();
})();

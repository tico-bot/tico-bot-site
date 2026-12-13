(() => {
  'use strict';

  const $ = id => document.getElementById(id);
  const strip = $('social-updates-people');
  const status = $('social-updates-status');
  const chooser = $('social-updates-chooser');
  const chooserTitle = $('social-updates-chooser-title');
  const chooserActions = $('social-updates-chooser-actions');
  const state = {
    stories: [],
    notes: [],
    viewer: {},
    activeEntry: null,
    activeTrigger: null,
    status: {
      stories: { loaded: false, message: '', error: false },
      notes: { loaded: false, message: '', error: false },
    },
  };

  function identityKey(person) {
    if (person?.isMine) return 'self';
    if (person?.profileId) return 'profile:' + String(person.profileId).toLowerCase();
    if (person?.username) return 'username:' + String(person.username).toLowerCase();
    return 'name:' + String(person?.name || 'participante').trim().toLowerCase();
  }

  function mergePerson(entry, person) {
    entry.name = entry.name || person.name || 'Participante';
    entry.profileId = entry.profileId || person.profileId || '';
    entry.username = entry.username || person.username || '';
    entry.avatarVersion = entry.avatarVersion || person.avatarVersion || null;
    entry.isMine = entry.isMine || person.isMine === true;
  }

  function hasPublishedNote(entry) {
    return Boolean(entry?.note?.id && String(entry.note.text || '').trim());
  }

  function collectEntries() {
    const entries = new Map();
    let order = 0;
    const getEntry = person => {
      const key = identityKey(person);
      if (!entries.has(key)) entries.set(key, {
        key, name: '', profileId: '', username: '', avatarVersion: null,
        isMine: false, storyGroup: null, note: null, order: order++,
      });
      const entry = entries.get(key);
      mergePerson(entry, person || {});
      return entry;
    };

    state.stories.forEach(group => {
      if (!group?.owner || !Array.isArray(group.stories) || !group.stories.length) return;
      getEntry(group.owner).storyGroup = group;
    });
    state.notes.forEach(note => {
      if (!note || (!note.isMine && !note.id)) return;
      const person = {
        name: note.isMine ? 'Você' : note.name,
        profileId: note.profileId || (note.isMine ? state.viewer.profileId : ''),
        avatarVersion: note.avatarVersion || (note.isMine ? state.viewer.avatarVersion : null),
        username: note.username,
        isMine: note.isMine === true,
      };
      getEntry(person).note = note;
    });

    return [...entries.values()].sort((a, b) => Number(b.isMine) - Number(a.isMine) || a.order - b.order);
  }

  function makeAvatar(entry) {
    const visual = document.createElement('span');
    visual.className = 'social-updates-visual';

    const avatar = document.createElement('span');
    avatar.className = 'social-updates-avatar';
    avatar.textContent = String(entry.name || 'U').trim().slice(0, 2).toUpperCase();
    if (window.TicoProfileAvatar && entry.profileId) {
      window.TicoProfileAvatar.render(avatar, entry.name, entry.profileId, entry.avatarVersion);
    }
    visual.append(avatar);

    const noteText = String(entry.note?.text || '').trim();
    if (hasPublishedNote(entry) && noteText) {
      const bubble = document.createElement('span');
      bubble.className = 'social-updates-note-bubble';
      bubble.textContent = noteText;
      bubble.setAttribute('aria-hidden', 'true');
      visual.append(bubble);
    }

    return visual;
  }

  function renderStatus(entries) {
    const messages = Object.values(state.status)
      .filter(item => item.loaded && item.error && item.message)
      .map(item => item.message);
    if (messages.length) {
      status.hidden = false;
      status.classList.add('is-error');
      status.textContent = messages.join(' ');
      return;
    }
    if (entries.length) {
      status.hidden = true;
      status.textContent = '';
      status.classList.remove('is-error');
      return;
    }
    const allLoaded = Object.values(state.status).every(item => item.loaded);
    status.hidden = false;
    status.classList.remove('is-error');
    status.textContent = !allLoaded
      ? 'Carregando atualizações...'
      : 'Ainda não há Stories ou Notas ativos de quem você segue.';
  }

  function render() {
    closeChooser(false);
    const entries = collectEntries();
    strip.replaceChildren();
    entries.forEach(entry => {
      const button = document.createElement('button');
      button.type = 'button';
      const noteText = String(entry.note?.text || '').trim();
      const hasStory = Boolean(entry.storyGroup?.stories?.length);
      const hasNote = hasPublishedNote(entry);
      const hasBoth = hasStory && hasNote;
      button.className = 'social-updates-person'
        + (hasStory ? ' has-story' : '')
        + (hasNote ? ' has-note' : '')
        + (entry.isMine ? ' is-own' : '');
      button.dataset.socialPerson = entry.key;
      if (hasBoth) button.setAttribute('aria-haspopup', 'dialog');
      button.setAttribute('aria-expanded', 'false');
      const actionLabel = hasBoth ? 'Escolher entre Story e Nota de '
        : hasStory ? 'Ver Story de ' : hasNote ? 'Ver Nota de ' : 'Criar Nota de ';
      button.setAttribute('aria-label', actionLabel + (entry.isMine ? 'você' : entry.name)
        + (hasNote ? '. Nota: ' + noteText : ''));
      button.append(makeAvatar(entry));
      const name = document.createElement('span');
      name.className = 'social-updates-person-name';
      name.textContent = entry.isMine ? 'Você' : entry.name;
      button.append(name);
      button.addEventListener('click', () => openEntry(entry, button));
      strip.append(button);
    });
    renderStatus(entries);
  }

  function addChoice(label, choice, description) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'social-updates-choice';
    button.dataset.socialChoice = choice;
    const title = document.createElement('strong');
    title.textContent = label;
    const detail = document.createElement('small');
    detail.textContent = description;
    button.append(title, detail);
    chooserActions.append(button);
  }

  function closeChooser(restoreFocus = false) {
    chooser.hidden = true;
    if (state.activeTrigger) state.activeTrigger.setAttribute('aria-expanded', 'false');
    const trigger = state.activeTrigger;
    state.activeEntry = null;
    state.activeTrigger = null;
    if (restoreFocus && trigger?.isConnected) trigger.focus();
  }

  function openEntry(entry, trigger) {
    const hasStory = Boolean(entry.storyGroup?.stories?.length);
    const hasNote = hasPublishedNote(entry);
    if (hasStory && hasNote) {
      openChooser(entry, trigger);
      return;
    }
    closeChooser(false);
    if (hasStory) {
      window.TicoBoxStories?.openFor(entry);
    } else if (hasNote) {
      window.TicoProfileNotes?.openById(entry.note.id);
    } else if (entry.isMine && entry.note) {
      window.TicoProfileNotes?.openMine();
    }
  }

  function openChooser(entry, trigger) {
    if (state.activeEntry?.key === entry.key && !chooser.hidden) {
      closeChooser(true);
      return;
    }
    closeChooser(false);
    state.activeEntry = entry;
    state.activeTrigger = trigger;
    trigger.setAttribute('aria-expanded', 'true');
    chooserTitle.textContent = entry.isMine ? 'Seu conteúdo' : entry.name;
    chooserActions.replaceChildren();

    if (entry.storyGroup) {
      addChoice(entry.isMine ? 'Ver seu Story' : 'Ver Story', 'story',
        entry.storyGroup.stories.length === 1 ? '1 publicação disponível' : entry.storyGroup.stories.length + ' publicações disponíveis');
    }
    if (hasPublishedNote(entry)) {
      addChoice(entry.isMine ? 'Ver sua Nota' : 'Ver Nota', 'note',
        'Publicada e disponível por 24 horas');
    }

    chooser.hidden = false;
    const rect = trigger.getBoundingClientRect();
    const width = Math.min(224, window.innerWidth - 24);
    chooser.style.width = width + 'px';
    let left = rect.left + rect.width / 2 - width / 2;
    left = Math.max(12, Math.min(left, window.innerWidth - width - 12));
    chooser.style.left = left + 'px';
    chooser.style.top = (rect.bottom + 9) + 'px';
    const menuHeight = chooser.getBoundingClientRect().height;
    if (rect.bottom + 9 + menuHeight > window.innerHeight - 10) {
      chooser.style.top = Math.max(10, rect.top - menuHeight - 9) + 'px';
    }
    chooserActions.querySelector('button')?.focus({ preventScroll: true });
  }

  function chooseContent(choice) {
    const entry = state.activeEntry;
    if (!entry) return;
    closeChooser(true);
    if (choice === 'story' && entry.storyGroup) {
      window.TicoBoxStories?.openFor(entry);
    } else if (choice === 'note' && entry.note) {
      if (entry.note.isMine && !(entry.note.id && entry.note.text)) {
        window.TicoProfileNotes?.openMine();
      } else {
        window.TicoProfileNotes?.openById(entry.note.id);
      }
    }
  }

  function setStories(groups) {
    state.stories = Array.isArray(groups) ? groups : [];
    state.status.stories = { loaded: true, message: '', error: false };
    render();
  }

  function setNotes(notes, viewer = {}) {
    state.notes = Array.isArray(notes) ? notes : [];
    state.viewer = viewer && typeof viewer === 'object' ? viewer : {};
    state.status.notes = { loaded: true, message: '', error: false };
    render();
  }

  function setStatus(kind, message, error = false) {
    if (!state.status[kind]) return;
    state.status[kind] = { loaded: true, message: String(message || ''), error: error === true };
    renderStatus(collectEntries());
  }

  chooser.addEventListener('click', event => {
    const button = event.target.closest('[data-social-choice]');
    if (button) chooseContent(button.dataset.socialChoice);
  });
  document.addEventListener('pointerdown', event => {
    if (chooser.hidden || chooser.contains(event.target) || state.activeTrigger?.contains(event.target)) return;
    closeChooser(false);
  });
  document.addEventListener('keydown', event => {
    if (chooser.hidden) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      closeChooser(true);
    }
  });
  window.addEventListener('resize', () => closeChooser(false));

  window.TicoSocialUpdates = Object.freeze({ setStories, setNotes, setStatus });
})();

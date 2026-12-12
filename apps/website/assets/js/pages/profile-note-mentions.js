(() => {
  'use strict';

  const input = document.getElementById('note-text');
  const suggestionBox = document.getElementById('note-mention-suggestions');
  const selectedBox = document.getElementById('note-mentions-selected');
  const status = document.getElementById('note-mention-status');
  if (!input || !suggestionBox || !selectedBox || !status) return;

  const selected = new Map();
  let timer = null;
  let controller = null;
  let requestSequence = 0;

  function token() {
    try {
      return sessionStorage.getItem('piro_jwt') || localStorage.getItem('jwt') || '';
    } catch {
      return '';
    }
  }

  function apiBase() {
    if (window.TICO_API_MODE === 'local') return 'http://127.0.0.1:3000/api';
    return window.TICO_API_BASE || 'https://tico-bot-mt64.onrender.com/api';
  }

  function hideSuggestions() {
    suggestionBox.replaceChildren();
    suggestionBox.hidden = true;
  }

  function renderSelected() {
    selectedBox.replaceChildren();
    for (const person of selected.values()) {
      const chip = document.createElement('span');
      chip.className = 'note-mention-chip';
      const label = document.createElement('span');
      label.textContent = '@' + person.username;
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.dataset.removeMention = person.profileId;
      remove.setAttribute('aria-label', 'Remover marcação de ' + person.name);
      remove.textContent = '×';
      chip.append(label, remove);
      selectedBox.append(chip);
    }
    selectedBox.hidden = selected.size === 0;
    status.textContent = selected.size
      ? selected.size + ' de 5 perfis marcados'
      : 'Digite @ e parte do nome de usuário para marcar alguém.';
  }

  function addMention(person) {
    if (!person?.profileId || !person?.username) return;
    if (selected.size >= 5 && !selected.has(person.profileId)) {
      status.textContent = 'Você pode marcar até cinco pessoas por Nota.';
      return;
    }

    selected.set(person.profileId, person);
    const before = input.value.slice(0, input.selectionStart);
    const match = before.match(/(^|\s)@([a-z0-9_]{2,30})$/i);
    if (match) {
      const start = input.selectionStart - match[2].length - 1;
      input.setRangeText('@' + person.username + ' ', start, input.selectionStart, 'end');
    } else {
      const separator = input.value && !/\s$/.test(input.value) ? ' ' : '';
      input.setRangeText(separator + '@' + person.username + ' ', input.selectionStart, input.selectionEnd, 'end');
    }
    hideSuggestions();
    renderSelected();
    input.focus();
  }

  function removeMention(profileId) {
    const person = selected.get(profileId);
    if (!person) return;
    selected.delete(profileId);
    // Usernames só aceitam letras, números e sublinhado; não exigem escape adicional.
    input.value = input.value
      .replace(new RegExp('(^|\\s)@' + person.username + '(?=$|[\\s.,!?;:])', 'gi'), '$1')
      .replace(/ {2,}/g, ' ')
      .trimStart();
    renderSelected();
  }

  async function search(query) {
    if (controller) controller.abort();
    controller = new AbortController();
    const sequence = ++requestSequence;
    const jwt = token();
    if (!jwt) {
      hideSuggestions();
      return;
    }

    suggestionBox.hidden = false;
    suggestionBox.replaceChildren();
    const loading = document.createElement('p');
    loading.className = 'note-mention-empty';
    loading.textContent = 'Buscando perfis...';
    suggestionBox.append(loading);

    try {
      const response = await fetch(apiBase() + '/user/search?q=' + encodeURIComponent(query), {
        headers: { Accept: 'application/json', Authorization: 'Bearer ' + jwt },
        credentials: 'omit',
        cache: 'no-store',
        signal: controller.signal,
        ...(window.TICO_API_MODE === 'local' ? { targetAddressSpace: 'loopback' } : {}),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'Não foi possível pesquisar perfis.');
      if (sequence !== requestSequence) return;

      const profiles = (Array.isArray(data.profiles) ? data.profiles : [])
        .filter(person => person.profileId && person.username && !selected.has(person.profileId))
        .slice(0, 7);
      suggestionBox.replaceChildren();
      if (!profiles.length) {
        const empty = document.createElement('p');
        empty.className = 'note-mention-empty';
        empty.textContent = 'Nenhum perfil encontrado.';
        suggestionBox.append(empty);
        return;
      }

      for (const person of profiles) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'note-mention-option';
        button.dataset.profileId = person.profileId;
        const name = document.createElement('strong');
        name.textContent = person.name || person.username;
        const username = document.createElement('small');
        username.textContent = '@' + person.username;
        button.append(name, username);
        suggestionBox.append(button);
      }
    } catch (error) {
      if (error.name === 'AbortError' || sequence !== requestSequence) return;
      suggestionBox.replaceChildren();
      const message = document.createElement('p');
      message.className = 'note-mention-empty is-error';
      message.textContent = error.message || 'Não foi possível pesquisar perfis.';
      suggestionBox.append(message);
    }
  }

  function onInput() {
    if (timer) window.clearTimeout(timer);
    const before = input.value.slice(0, input.selectionStart);
    const match = before.match(/(^|\s)@([a-z0-9_]{2,30})$/i);
    if (!match) {
      hideSuggestions();
      return;
    }
    timer = window.setTimeout(() => search(match[2]), 180);
  }

  input.addEventListener('input', onInput);
  input.addEventListener('click', onInput);
  input.addEventListener('keyup', event => {
    if (['ArrowUp', 'ArrowDown', 'Enter', 'Escape'].includes(event.key)) return;
    onInput();
  });

  suggestionBox.addEventListener('click', event => {
    const button = event.target.closest('button[data-profile-id]');
    if (!button) return;
    const person = [...suggestionBox.querySelectorAll('button[data-profile-id]')]
      .map(item => ({
        profileId: item.dataset.profileId,
        username: item.querySelector('small')?.textContent.replace(/^@/, ''),
        name: item.querySelector('strong')?.textContent,
      }))
      .find(item => item.profileId === button.dataset.profileId);
    if (person) addMention(person);
  });

  selectedBox.addEventListener('click', event => {
    const button = event.target.closest('button[data-remove-mention]');
    if (button) removeMention(button.dataset.removeMention);
  });

  window.TicoNoteMentions = Object.freeze({
    get: () => [...selected.values()].filter(person => input.value.split(/\s+/).some(token => (
      token.toLowerCase().replace(/[.,!?;:]$/, '') === '@' + person.username.toLowerCase()
    ))),
    set: people => {
      selected.clear();
      for (const person of Array.isArray(people) ? people : []) {
        if (person?.profileId && person?.username) selected.set(person.profileId, person);
      }
      renderSelected();
      hideSuggestions();
    },
    clear: () => {
      selected.clear();
      renderSelected();
      hideSuggestions();
    },
    hide: hideSuggestions,
  });

  renderSelected();
})();

(() => {
  'use strict';

  const $ = id => document.getElementById(id);
  const input = $('profile-search-input');
  const form = $('profile-search-form');
  const clearButton = $('profile-search-clear');
  const stateBox = $('profile-search-state');
  const resultsBox = $('profile-search-results');
  const countLabel = $('profile-search-count');
  const feedback = $('profile-search-feedback');
  const retry = $('profile-search-retry');

  let debounceTimer = null;
  let requestSequence = 0;
  let activeRequest = null;

  function apiBase() {
    return window.TICO_API_BASE || 'https://tico-bot-ks6e.onrender.com/api';
  }

  function readToken() {
    try {
      const legacy = localStorage.getItem('jwt');
      if (legacy && !sessionStorage.getItem('piro_jwt')) sessionStorage.setItem('piro_jwt', legacy);
      if (legacy) localStorage.removeItem('jwt');
      return sessionStorage.getItem('piro_jwt');
    } catch {
      return null;
    }
  }

  function initials(name) {
    const parts = String(name || 'U').trim().split(/\s+/).filter(Boolean);
    return (parts.length > 1
      ? parts[0][0] + parts[parts.length - 1][0]
      : (parts[0] || 'U').slice(0, 2)).toUpperCase();
  }

  function setFeedback(message = '') {
    feedback.textContent = message;
    feedback.hidden = !message;
  }

  function setState(title, description, type = 'idle') {
    stateBox.hidden = false;
    stateBox.dataset.state = type;
    resultsBox.setAttribute('aria-busy', String(type === 'loading'));
    retry.hidden = type !== 'error';
    setFeedback();
    stateBox.querySelector('strong').textContent = title;
    stateBox.querySelector('p').textContent = description;
    resultsBox.replaceChildren();
    countLabel.textContent = type === 'empty' ? '0 perfis encontrados' : 'Perfis da comunidade';
  }

  function profileHref(profile) {
    const params = new URLSearchParams();
    if (profile.username) params.set('u', profile.username);
    else if (profile.profileId) params.set('id', profile.profileId);
    return 'usuario.html?' + params.toString();
  }

  function buildResult(profile, index) {
    const link = document.createElement('a');
    link.className = 'profile-search-result';
    link.href = profileHref(profile);
    link.style.setProperty('--result-order', String(Math.min(index, 8)));
    link.setAttribute('aria-label', 'Abrir perfil de ' + (profile.name || profile.username || 'participante'));

    const avatar = document.createElement('span');
    avatar.className = 'profile-search-avatar';
    if (window.TicoProfileAvatar) window.TicoProfileAvatar.render(avatar, profile.name || profile.username, profile.profileId, profile.avatarVersion);
    else avatar.textContent = initials(profile.name || profile.username);

    const person = document.createElement('span');
    person.className = 'profile-search-person';
    const name = document.createElement('strong');
    name.className = 'profile-search-name';
    name.textContent = profile.name || profile.username || 'Participante';
    const handle = document.createElement('small');
    handle.className = 'profile-search-handle';
    handle.textContent = profile.username ? '@' + profile.username : 'Perfil da comunidade';
    person.append(name, handle);

    link.append(avatar, person);
    if (profile.profilePrivate) {
      const privacy = document.createElement('span');
      privacy.className = 'profile-search-privacy';
      privacy.textContent = 'Privado';
      link.append(privacy);
    }

    const open = document.createElement('span');
    open.className = 'profile-search-open';
    open.setAttribute('aria-hidden', 'true');
    open.textContent = '›';
    link.append(open);
    return link;
  }

  function renderProfiles(profiles, query) {
    stateBox.hidden = true;
    retry.hidden = true;
    setFeedback();
    resultsBox.setAttribute('aria-busy', 'false');
    const valid = profiles.filter(profile => profile && (profile.username || profile.profileId));
    resultsBox.replaceChildren(...valid.map(buildResult));
    window.TicoInteligente?.preloadProfileAvatars?.(valid);
    const total = valid.length;
    countLabel.textContent = total === 1 ? '1 perfil encontrado' : total + ' perfis encontrados';
    if (!total) {
      setState('Nenhum perfil encontrado', 'Não encontramos resultados para “' + query + '”. Confira a escrita ou tente outro nome.', 'empty');
    }
  }

  async function searchProfiles({ force = false } = {}) {
    const query = input.value.trim().replace(/^@/, '');
    clearButton.hidden = !input.value;
    const sequence = ++requestSequence;
    activeRequest?.abort();
    activeRequest = null;

    if (query.length < 2) {
      setState('Quem você procura?', 'Digite pelo menos dois caracteres para começar a busca.', 'idle');
      return;
    }

    const cacheScope = apiBase() + ':' + query.toLocaleLowerCase('pt-BR');
    const cached = window.TicoSessionCache?.read('profile-search', cacheScope, 3 * 60 * 1000);
    if (cached?.data && Array.isArray(cached.data.profiles)) {
      renderProfiles(cached.data.profiles, query);
      if (!force && cached.age <= 30 * 1000) return;
    } else {
      setState('Buscando perfis…', 'Estamos procurando participantes na comunidade.', 'loading');
    }

    activeRequest = new AbortController();

    try {
      const jwt = readToken();
      const response = await fetch(apiBase() + '/user/search?q=' + encodeURIComponent(query), {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          ...(jwt ? { Authorization: 'Bearer ' + jwt } : {}),
        },
        credentials: 'omit',
        cache: 'no-store',
        signal: activeRequest.signal,
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error((window.TicoPublicErrorMessage?.(data.error, 'Não foi possível pesquisar perfis.') ?? 'Não foi possível pesquisar perfis.'));
      if (sequence !== requestSequence) return;
      const profiles = Array.isArray(data.profiles) ? data.profiles : [];
      window.TicoSessionCache?.write('profile-search', cacheScope, { profiles }, 600_000);
      renderProfiles(profiles, query);
    } catch (error) {
      if (error.name === 'AbortError' || sequence !== requestSequence) return;
      resultsBox.setAttribute('aria-busy','false');
      if (!cached?.data) setState('Busca indisponível', error.message || 'Verifique sua conexão e tente novamente.', 'error');
      else { setFeedback('Não foi possível atualizar. Os resultados anteriores foram mantidos.'); retry.hidden = false; }
    }
  }

  function scheduleSearch() {
    window.clearTimeout(debounceTimer);
    ++requestSequence;
    activeRequest?.abort();
    clearButton.hidden = !input.value;
    if(input.value.trim().replace(/^@/, '').length < 2){searchProfiles();return;}
    setState('Buscando perfis…', 'Estamos procurando participantes na comunidade.', 'loading');
    debounceTimer = window.setTimeout(searchProfiles, 260);
  }

  input.addEventListener('input', scheduleSearch);
  form.addEventListener('submit', event => {
    event.preventDefault();
    window.clearTimeout(debounceTimer);
    searchProfiles({ force: true });
  });
  retry.addEventListener('click', () => searchProfiles({ force: true }));
  clearButton.addEventListener('click', () => {
    input.value = '';
    clearButton.hidden = true;
    input.focus();
    scheduleSearch();
  });

  setState('Quem você procura?', 'Digite pelo menos dois caracteres para começar a busca.', 'idle');
})();

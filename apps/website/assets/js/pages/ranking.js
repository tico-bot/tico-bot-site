(function () {
  'use strict';

  const API = window.TICO_MEDIA_API_BASE || window.TICO_API_BASE || 'https://tico-media-api.onrender.com/api';
  const View = window.TicoRankingView;
  const F = window.TicoRankingFormat;
  const $ = id => document.getElementById(id);
  const PAGE_LIMIT = 200;
  const PAGE_STEP = 25;
  const RANKING_CACHE_FRESH_MS = 30 * 1000;
  const RANKING_CACHE_MAX_AGE_MS = 10 * 60 * 1000;

  const state = {
    ranking: [],
    total: 0,
    totalMensagens: 0,
    atualizadoEm: null,
    sortBy: 'xp',
    query: '',
    visibleCount: PAGE_STEP,
    loadedSort: null,
    loading: false,
  };

  let requestController = null;
  let requestSequence = 0;

  function readRankingCache(sortBy) {
    const cached = window.TicoSessionCache?.read('ranking-grupos-v2', API + ':' + sortBy, RANKING_CACHE_MAX_AGE_MS);
    return cached?.data?.ranking ? cached : null;
  }

  function writeRankingCache(sortBy, data) {
    window.TicoSessionCache?.write('ranking-grupos-v2', API + ':' + sortBy, data);
  }

  function applyRankingData(data) {
    if (!Array.isArray(data?.ranking)) throw new Error('O servidor não confirmou a classificação.');
    state.ranking = F.sortRanking(data.ranking, state.sortBy);
    state.loadedSort = state.sortBy;
    state.total = Number(data.total) || state.ranking.length;
    state.totalMensagens = Number(data.totalMensagens) || 0;
    state.atualizadoEm = data.atualizadoEm || new Date().toISOString();
    state.visibleCount = PAGE_STEP;
    View.updateStats({
      total: state.total,
      totalMensagens: state.totalMensagens,
      atualizadoEm: state.atualizadoEm,
    });
    render();
    window.TicoInteligente?.preloadProfileAvatars?.(state.ranking.filter(user => user.avatarAvailable === true));
  }

  function migrateLegacySession() {
    const legacyToken = localStorage.getItem('jwt');
    if (legacyToken && !sessionStorage.getItem('piro_jwt')) {
      sessionStorage.setItem('piro_jwt', legacyToken);
    }
    localStorage.removeItem('jwt');
  }

  async function exchangeMagicToken() {
    const params = new URLSearchParams(window.location.search);
    const token = params.get('token');
    if (!token) return;

    try {
      const response = await fetch(API + '/auth/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token }),
      });
      const data = await response.json();
      if (!response.ok || !data.jwt) return;

      sessionStorage.setItem('piro_jwt', data.jwt);
      localStorage.removeItem('jwt');
      window.history.replaceState({}, document.title, window.location.origin + window.location.pathname);
      window.location.reload();
    } catch (error) {
      console.error('[Ranking] Falha ao validar o acesso por link:', error);
    }
  }

  function render() {
    if (state.loading && state.loadedSort !== state.sortBy) return;
    View.render({
      ranking: state.ranking,
      total: state.total,
      sortBy: state.sortBy,
      query: state.query,
      visibleCount: state.visibleCount,
    });
  }

  function setSortSelection() {
    document.querySelectorAll('.sort-chip').forEach(button => {
      const active = button.dataset.sort === state.sortBy;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });
  }

  async function loadRanking({ notify = false, preserve = false, force = false } = {}) {
    const sequence = ++requestSequence;
    if (requestController) requestController.abort();
    requestController = null;
    const sortBy = state.sortBy;
    const cached = readRankingCache(sortBy);
    if (cached && Array.isArray(cached.data?.ranking) && (!state.ranking.length || preserve || state.loadedSort !== sortBy)) {
      state.loading = false;
      applyRankingData(cached.data);
      preserve = true;
    }
    if (!force && !notify && cached && Array.isArray(cached.data?.ranking) && cached.age <= RANKING_CACHE_FRESH_MS) {
      state.loading = false;
      View.setLoading(false);
      return;
    }
    if (state.loadedSort !== sortBy) {
      state.ranking = [];
      preserve = false;
    }
    requestController = new AbortController();
    state.loading = true;
    View.setLoading(true, !preserve && state.ranking.length === 0);
    try {
      const params = new URLSearchParams({
        sort: state.sortBy,
        limit: String(PAGE_LIMIT),
      });
      const response = await fetch(API + '/user/ranking?' + params.toString(), {
        signal: requestController.signal,
        headers: { Accept: 'application/json' },
      });

      let data;
      try {
        data = await response.json();
      } catch {
        throw new Error('O servidor retornou uma resposta inválida.');
      }
      if (!response.ok) {
        throw new Error((window.TicoPublicErrorMessage?.(data?.error, 'Não foi possível consultar o ranking.') ?? 'Não foi possível consultar o ranking.'));
      }
      if (sequence !== requestSequence) return;

      // Reordena o conjunto recebido para cobrir bots ainda em execução com a API antiga,
      // que aceita `sort` mas não o aplica. O backend novo usa a mesma regra.
      if (!Array.isArray(data?.ranking)) throw new Error('O servidor não confirmou a classificação.');
      writeRankingCache(sortBy, data);
      state.loading = false;
      applyRankingData(data);
      if(sessionStorage.getItem('piro_jwt')){
        void window.TicoInteligente?.getAccountIdentity?.().then(identity=>{
          if(sequence!==requestSequence||state.loadedSort!==sortBy||!identity?.profileId)return;
          const mine=state.ranking.find(row=>row.profileId===identity.profileId);
          if(mine)window.TicoMascot?.observe('rank',Number(mine.posicao),sortBy);
        }).catch(()=>{});
      }
      if (notify) View.showToast('Classificação atualizada.');
    } catch (error) {
      if (error.name === 'AbortError' || sequence !== requestSequence) return;
      console.error('[Ranking] Falha ao carregar classificação:', error);
      if (state.loadedSort === sortBy && state.ranking.length && preserve) {
        View.showToast('Não foi possível atualizar. Os dados anteriores foram mantidos.');
      } else {
        View.showError(error.message);
      }
    } finally {
      if (sequence === requestSequence) { state.loading = false; View.setLoading(false); }
    }
  }

  function updateSearch(value) {
    state.query = String(value || '').trim();
    state.visibleCount = PAGE_STEP;
    const clearButton = $('clear-search');
    if (clearButton) clearButton.hidden = !state.query;
    render();
  }

  function bindEvents() {
    $('refresh-global')?.addEventListener('click', () => loadRanking({ notify: true, preserve: true, force: true }));

    $('search-global')?.addEventListener('input', event => updateSearch(event.target.value));
    $('clear-search')?.addEventListener('click', () => {
      $('search-global').value = '';
      updateSearch('');
      $('search-global').focus();
    });

    document.querySelectorAll('.sort-chip').forEach(button => {
      button.addEventListener('click', () => {
        const sortBy = button.dataset.sort;
        if (!['xp', 'gold', 'mensagens'].includes(sortBy) || sortBy === state.sortBy) return;
        state.sortBy = sortBy;
        state.visibleCount = PAGE_STEP;
        setSortSelection();
        loadRanking({ preserve: true });
      });
    });

    $('load-more-global')?.addEventListener('click', () => {
      state.visibleCount = Math.min(PAGE_LIMIT, state.visibleCount + PAGE_STEP);
      render();
    });

    $('podium-global')?.addEventListener('click', event => {
      const target = event.target.closest('[data-user-position]');
      if (!target) return;
      const position = Number(target.dataset.userPosition);
      const user = state.ranking.find(item => Number(item.posicao) === position);
      if (user) View.openModal(user);
    });

    $('list-global')?.addEventListener('click', event => {
      const retry = event.target.closest('#retry-ranking');
      if (retry) {
        loadRanking();
        return;
      }
      const target = event.target.closest('[data-user-position]');
      if (!target) return;
      const position = Number(target.dataset.userPosition);
      const user = state.ranking.find(item => Number(item.posicao) === position);
      if (user) View.openModal(user);
    });

    document.addEventListener('keydown', event => {
      const activeTag = document.activeElement?.tagName;
      const typing = ['INPUT', 'TEXTAREA', 'SELECT'].includes(activeTag) || document.activeElement?.isContentEditable;
      if (event.key === '/' && !typing) {
        event.preventDefault();
        $('search-global')?.focus();
      }
      if (event.key === 'Escape' && $('search-global') === document.activeElement && state.query) {
        $('search-global').value = '';
        updateSearch('');
      }
    });
  }

  function showLoggedInShortcut(auth = window.TICO_AUTH_STATE) {
    const card = $('cassino-card');
    if (card) card.hidden = !(auth?.member === true || auth?.admin === true);
  }
  window.addEventListener('tico-auth-state-change', event => showLoggedInShortcut(event.detail));

  function init() {
    migrateLegacySession();
    View.bindModalEvents();
    bindEvents();
    setSortSelection();
    showLoggedInShortcut();
    exchangeMagicToken();
    const cached = readRankingCache(state.sortBy);
    if (cached) applyRankingData(cached.data);
    loadRanking({ preserve: Boolean(cached) });
    window.setInterval(() => {
      if (state.atualizadoEm && $('stat-updated')) {
        $('stat-updated').textContent = F.timeAgo(state.atualizadoEm);
      }
    }, 30000);
  }

  init();
})();
(() => {
  'use strict';

  const $ = id => document.getElementById(id);
  const state = {
    view: 'active',
    questions: new Map(),
    settingsBusy: false,
    inboxRequests: new Map(),
    drafts: new Map(),
    busyQuestions: new Set(),
    settings: null,
  };

  function apiBase() {
    return window.TICO_SITE_API_BASE || 'https://tico-media-api.onrender.com/api';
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
    const token = readToken();
    const headers = {
      Accept: 'application/json',
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
      ...(options.headers || {}),
    };
    if (options.json !== undefined) headers['Content-Type'] = 'application/json';
    const response = await fetch(apiBase() + path, {
      method: options.method || 'GET',
      headers,
      ...(options.json !== undefined ? { body: JSON.stringify(options.json) } : {}),
      ...(options.body !== undefined ? { body: options.body } : {}),
      cache: 'no-store',
      credentials: 'omit',
    });
    const contentType = String(response.headers.get('content-type') || '').toLowerCase();
    const data = contentType.includes('application/json') ? await response.json().catch(() => ({})) : {};
    if (!response.ok) throw new Error((window.TicoPublicErrorMessage?.(data.error, 'Não foi possível concluir a operação.') ?? 'Não foi possível concluir a operação.'));
    return data;
  }

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function setStatus(target, message, error = false) {
    target.textContent = message || '';
    target.classList.toggle('is-error', error);
  }

  function formatDate(value) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return 'Data indisponível';
    return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(date);
  }

  function createButton(label, action, id, extraClass = '') {
    const button = element('button', extraClass, label);
    button.type = 'button';
    button.dataset.action = action;
    button.dataset.id = id;
    return button;
  }

  function readApi(path, options = {}) {
    return window.TicoInteligente?.getJSON(path, options) || api(path);
  }

  function renderSettings(data) {
    const link = new URL(data.publicPath, window.location.href);
    if (link.origin !== location.origin || !link.pathname.endsWith('/perguntas.html')) throw new Error('Link TicoBox inválido.');
    state.settings = data;
    $('ticobox-public-link').value = link.href;
    $('ticobox-copy-link').disabled = false;
    const toggle = $('ticobox-questions-enabled');
    toggle.checked = data.questionsEnabled !== false;
    $('ticobox-switch-label').textContent = toggle.checked ? 'Ativo' : 'Desativado';
  }

  async function loadSettings() {
    const token = readToken();
    const toggle = $('ticobox-questions-enabled');
    const retry = $('ticobox-settings-retry');
    retry.hidden = true;
    toggle.disabled = true;
    try {
      const cached = window.TicoSessionCache?.read('ticobox-settings', apiBase(), 5 * 60 * 1000);
      if (cached?.data) renderSettings(cached.data);
      const data = await readApi('/ticobox/me', { force: true });
      if (token !== readToken()) return;
      renderSettings(data);
      window.TicoSessionCache?.write('ticobox-settings', apiBase(), data);
      toggle.disabled = false;
      setStatus($('ticobox-share-feedback'), '');
    } catch (error) {
      if (token !== readToken()) return;
      setStatus($('ticobox-share-feedback'), 'Não foi possível verificar as configurações. ' + error.message, true);
      retry.hidden = false;
    }
  }

  async function copyLink() {
    const value = $('ticobox-public-link').value;
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      const input = $('ticobox-public-link');
      input.focus();
      input.select();
      if (!document.execCommand('copy')) throw new Error('Não foi possível copiar o link neste navegador.');
    }
    setStatus($('ticobox-share-feedback'), 'Link copiado. Compartilhe com quem quiser receber perguntas.');
  }

  async function updateSettings() {
    const toggle = $('ticobox-questions-enabled');
    const token = readToken();
    if (state.settingsBusy || !token) return;
    state.settingsBusy = true;
    toggle.disabled = true;
    try {
      const data = await api('/ticobox/settings', {
        method: 'PATCH',
        json: { questionsEnabled: toggle.checked },
      });
      if (token !== readToken()) return;
      toggle.checked = data.questionsEnabled;
      state.settings = { ...state.settings, questionsEnabled: data.questionsEnabled };
      window.TicoSessionCache?.write('ticobox-settings', apiBase(), state.settings);
      $('ticobox-switch-label').textContent = data.questionsEnabled ? 'Ativo' : 'Desativado';
      setStatus($('ticobox-share-feedback'), data.questionsEnabled
        ? 'Seu link voltou a receber perguntas.'
        : 'O recebimento de novas perguntas foi desativado.');
    } catch (error) {
      if (token !== readToken()) return;
      toggle.checked = !toggle.checked;
      setStatus($('ticobox-share-feedback'), error.message, true);
    } finally {
      state.settingsBusy = false;
      toggle.disabled = token !== readToken();
    }
  }

  function setTab(tab) {
    document.querySelectorAll('[data-ticobox-tab]').forEach(button => {
      const active = button.dataset.ticoboxTab === tab;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-selected', String(active));
      button.tabIndex = active ? 0 : -1;
    });
    $('ticobox-inbox-panel').hidden = tab !== 'inbox';
    $('ticobox-stories-panel').hidden = tab !== 'stories';
    if (tab === 'inbox') loadInbox();
    if (tab === 'stories') window.TicoBoxStoriesManager?.loadOwnStories();
  }

  function renderQuestion(question) {
    const card = element('article', 'ticobox-question-card');
    card.dataset.questionId = question.id;
    const meta = element('div', 'ticobox-question-meta');
    const badge = element('span', 'ticobox-question-status' + (question.status === 'new' ? ' is-new' : ''),
      question.status === 'new' ? 'Nova' : question.status === 'answered' ? 'Respondida' : 'Arquivada');
    const time = element('time', '', formatDate(question.createdAt));
    if (question.createdAt) time.dateTime = question.createdAt;
    meta.append(badge, time);
    card.append(meta, element('p', 'ticobox-question-text', question.text));

    if (question.status !== 'archived') {
      const answerBox = element('div', 'ticobox-answer-box');
      const label = element('label', '', question.status === 'answered' ? 'SUA RESPOSTA' : 'RESPONDER');
      const textarea = document.createElement('textarea');
      textarea.maxLength = 700;
      textarea.dataset.answerInput = question.id;
      textarea.value = state.drafts.get(question.id) ?? question.answer ?? '';
      textarea.id = 'ticobox-answer-' + question.id;
      label.htmlFor = textarea.id;
      textarea.placeholder = 'Escreva sua resposta...';
      const count = element('small', 'ticobox-answer-count', Array.from(textarea.value).length + ' / 700');
      textarea.addEventListener('input', () => {
        state.drafts.set(question.id, textarea.value);
        count.textContent = Array.from(textarea.value).length + ' / 700';
      });
      answerBox.append(label, textarea, count);
      card.append(answerBox);
    } else if (question.answer) {
      const answerBox = element('div', 'ticobox-answer-box');
      answerBox.append(element('label', '', 'SUA RESPOSTA'), element('p', 'ticobox-answer-saved', question.answer));
      card.append(answerBox);
    }

    const actions = element('div', 'ticobox-question-actions');
    if (question.status !== 'archived') {
      actions.append(createButton('Salvar resposta', 'answer', question.id, 'is-primary'));
      if (question.status === 'answered') {
        const publish = createButton(question.storyPublished ? 'Já publicado' : 'Publicar no Story', 'publish', question.id);
        publish.disabled = question.storyPublished;
        actions.append(publish);
      }
      actions.append(createButton('Arquivar', 'archive', question.id));
      actions.append(createButton('Denunciar', 'report', question.id, 'is-danger'));
    } else {
      actions.append(createButton('Restaurar', 'restore', question.id));
    }
    actions.append(createButton('Excluir', 'delete', question.id, 'is-danger'));
    if (state.busyQuestions.has(question.id)) actions.querySelectorAll('button').forEach(button => { button.disabled = true; });
    card.append(actions);
    return card;
  }

  function renderInbox(data, view) {
    if (state.view !== view) return;
    const questions = Array.isArray(data.questions) ? data.questions : [];
    state.questions = new Map(questions.map(item => [item.id, item]));
    const normalize = value => String(value || '').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().trim();
    const query = normalize($('ticobox-inbox-search').value);
    const filtered = query ? questions.filter(question => normalize(question.text + ' ' + (question.answer || '')).includes(query)) : questions;
    $('ticobox-inbox-count').textContent = query ? filtered.length + ' / ' + questions.length : String(data.total ?? questions.length);
    const list = $('ticobox-question-list');
    list.replaceChildren();
    if (!filtered.length) {
      list.append(element('div', 'ticobox-question-card', query ? 'Nenhuma pergunta corresponde à pesquisa.' : 'Nenhuma pergunta nesta seção.'));
      setStatus($('ticobox-inbox-status'), query ? 'Experimente outro termo.' : view === 'archived'
        ? 'As perguntas arquivadas aparecerão aqui.'
        : 'Quando alguém enviar uma pergunta pelo seu link, ela aparecerá aqui.');
    } else {
      filtered.forEach(question => list.append(renderQuestion(question)));
      setStatus($('ticobox-inbox-status'), '');
    }
  }

  async function loadInbox({ force = false } = {}) {
    const view = state.view;
    const token = readToken();
    const cacheScope = apiBase() + ':' + view;
    const cached = window.TicoSessionCache?.read('ticobox-inbox', cacheScope, 5 * 60 * 1000);
    if (!force && cached?.data && Array.isArray(cached.data.questions)) {
      renderInbox(cached.data, view);
      if (cached.age <= 20 * 1000) return;
    } else if (!force) {
      state.questions.clear();
      $('ticobox-question-list').replaceChildren();
      $('ticobox-inbox-count').textContent = '-';
      setStatus($('ticobox-inbox-status'), 'Carregando perguntas...');
    } else {
      setStatus($('ticobox-inbox-status'), 'Atualizando perguntas...');
    }
    const previous = state.inboxRequests.get(view);
    if (previous && !force) return previous;
    const request = (async () => {
      try {
        if (previous) await previous.catch(() => {});
        if (token !== readToken()) return;
        // A leitura após uma alteração usa a API compartilhada, sem reapresentar o cache anterior.
        const data = force ? await api('/ticobox/inbox?view=' + encodeURIComponent(view))
          : await readApi('/ticobox/inbox?view=' + encodeURIComponent(view));
        if (token !== readToken() || state.inboxRequests.get(view) !== request) return;
        if (!Array.isArray(data.questions)) throw new Error('Não foi possível carregar sua caixa de entrada.');
        window.TicoSessionCache?.write('ticobox-inbox', cacheScope, data);
        renderInbox(data, view);
      } catch (error) {
        if (token === readToken() && state.view === view && state.inboxRequests.get(view) === request) {
          setStatus($('ticobox-inbox-status'), error.message, true);
        }
      } finally {
        if (state.inboxRequests.get(view) === request) state.inboxRequests.delete(view);
      }
    })();
    state.inboxRequests.set(view, request);
    return request;
  }

  async function handleQuestionAction(button) {
    const id = button.dataset.id;
    const action = button.dataset.action;
    const question = state.questions.get(id);
    if (!question || state.busyQuestions.has(id)) return;
    const token = readToken();
    if (!token) return;
    // Confirmação antes de desabilitar os controles.
    if (action === 'delete' && !window.confirm('Excluir esta pergunta permanentemente?')) return;
    if (action === 'report' && !window.confirm('Denunciar esta pergunta e movê-la para o arquivo?')) return;
    state.busyQuestions.add(id);
    const card = button.closest('.ticobox-question-card');
    card?.querySelectorAll('button').forEach(item => { item.disabled = true; });
    try {
      if (action === 'answer') {
        const input = document.querySelector('[data-answer-input="' + id + '"]');
        const answer = input?.value.trim() || '';
        if (!answer) throw new Error('Escreva uma resposta antes de salvar.');
        await api('/ticobox/questions/' + id + '/answer', { method: 'POST', json: { answer } });
        if (state.drafts.get(id)?.trim() === answer) state.drafts.delete(id);
      } else if (action === 'publish') {
        await api('/ticobox/stories/question/' + id, { method: 'POST', json: {} });
        if (token !== readToken()) return;
        window.TicoSessionCache?.remove('ticobox-own-stories', apiBase() + ':own');
        window.TicoSessionCache?.remove('stories-feed', apiBase());
        setTab('stories');
      } else if (action === 'archive' || action === 'restore') {
        await api('/ticobox/questions/' + id + '/' + action, { method: 'PATCH', json: {} });
      } else if (action === 'delete') {
        await api('/ticobox/questions/' + id, { method: 'DELETE' });
      } else if (action === 'report') {
        await api('/ticobox/questions/' + id + '/report', {
          method: 'POST',
          json: { reason: 'other', details: '' },
        });
      }
      if (token !== readToken()) return;
      if (action === 'delete' || action === 'archive' || action === 'report') state.drafts.delete(id);
      ['active','archived'].forEach(view => window.TicoSessionCache?.remove('ticobox-inbox', apiBase() + ':' + view));
      state.busyQuestions.delete(id);
      await loadInbox({ force: true });
      if (action === 'publish') await window.TicoBoxStoriesManager?.loadOwnStories({ force: true });
    } catch (error) {
      if (token === readToken()) setStatus($('ticobox-inbox-status'), error.message, true);
    } finally {
      state.busyQuestions.delete(id);
      document.querySelectorAll('button[data-id]').forEach(item => {
        if (item.dataset.id === id) item.disabled = item.dataset.action === 'publish' && Boolean(state.questions.get(id)?.storyPublished);
      });
    }
  }


  function bindEvents() {
    $('ticobox-copy-link').addEventListener('click', () => copyLink().catch(error => setStatus($('ticobox-share-feedback'), error.message, true)));
    $('ticobox-questions-enabled').addEventListener('change', updateSettings);
    $('ticobox-settings-retry').addEventListener('click', loadSettings);
    $('ticobox-refresh-inbox').addEventListener('click', () => loadInbox({ force: true }));
    $('ticobox-inbox-search').addEventListener('input', () => renderInbox({ questions: [...state.questions.values()] }, state.view));
    document.querySelectorAll('[data-ticobox-tab]').forEach(button => {
      button.addEventListener('click', () => setTab(button.dataset.ticoboxTab));
      button.addEventListener('keydown', event => {
        if (!['ArrowLeft','ArrowRight','Home','End'].includes(event.key)) return;
        const tabs = [...document.querySelectorAll('[data-ticobox-tab]')];
        const next = event.key === 'Home' ? tabs[0] : event.key === 'End' ? tabs.at(-1) : tabs.find(tab => tab !== button);
        event.preventDefault(); setTab(next.dataset.ticoboxTab); next.focus();
      });
    });
    document.querySelectorAll('[data-inbox-view]').forEach(button => {
      button.addEventListener('click', () => {
        state.view = button.dataset.inboxView;
        $('ticobox-inbox-search').value = '';
        document.querySelectorAll('[data-inbox-view]').forEach(item => {
          const active = item === button;
          item.classList.toggle('is-active', active);
          item.setAttribute('aria-pressed', String(active));
        });
        loadInbox();
      });
    });
    $('ticobox-question-list').addEventListener('click', event => {
      const button = event.target.closest('button[data-action]');
      if (button) handleQuestionAction(button);
    });
  }

  window.TicoBoxDashboard = { api, apiBase, readToken, element, setStatus, formatDate, createButton };
  async function init() {
    bindEvents();
    try {
      const results = await Promise.allSettled([loadSettings(), loadInbox()]);
      const failure = results.find(result => result.status === 'rejected');
      if (failure) throw failure.reason;
    } catch (error) {
      setStatus($('ticobox-share-feedback'), error.message, true);
      setStatus($('ticobox-inbox-status'), error.message, true);
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();

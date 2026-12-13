(() => {
  'use strict';

  const $ = id => document.getElementById(id);
  const state = {
    view: 'active',
    questions: new Map(),
    settingsBusy: false,
    inboxRequests: new Map(),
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
      ...(window.TICO_API_MODE === 'local' ? { targetAddressSpace: 'loopback' } : {}),
    });
    const contentType = String(response.headers.get('content-type') || '').toLowerCase();
    const data = contentType.includes('application/json') ? await response.json().catch(() => ({})) : {};
    if (!response.ok) throw new Error(data.error || 'Não foi possível concluir a operação.');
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
    return window.TicoBackgroundPreloader?.getJSON(path, options) || api(path);
  }

  async function loadSettings() {
    const cached = window.TicoSessionCache?.read('ticobox-settings', apiBase(), 5 * 60 * 1000);
    const data = cached?.data || await readApi('/ticobox/me');
    if (!cached) window.TicoSessionCache?.write('ticobox-settings', apiBase(), data);
    const link = new URL(data.publicPath, window.location.href);
    $('ticobox-public-link').value = link.href;
    $('ticobox-copy-link').disabled = false;
    const toggle = $('ticobox-questions-enabled');
    toggle.checked = data.questionsEnabled !== false;
    toggle.disabled = false;
    $('ticobox-switch-label').textContent = toggle.checked ? 'Ativo' : 'Desativado';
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
    if (state.settingsBusy) return;
    state.settingsBusy = true;
    toggle.disabled = true;
    try {
      const data = await api('/ticobox/settings', {
        method: 'PATCH',
        json: { questionsEnabled: toggle.checked },
      });
      toggle.checked = data.questionsEnabled;
      $('ticobox-switch-label').textContent = data.questionsEnabled ? 'Ativo' : 'Desativado';
      setStatus($('ticobox-share-feedback'), data.questionsEnabled
        ? 'Seu link voltou a receber perguntas.'
        : 'O recebimento de novas perguntas foi desativado.');
    } catch (error) {
      toggle.checked = !toggle.checked;
      setStatus($('ticobox-share-feedback'), error.message, true);
    } finally {
      state.settingsBusy = false;
      toggle.disabled = false;
    }
  }

  function setTab(tab) {
    document.querySelectorAll('[data-ticobox-tab]').forEach(button => {
      const active = button.dataset.ticoboxTab === tab;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-selected', String(active));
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
    meta.append(badge, time);
    card.append(meta, element('p', 'ticobox-question-text', question.text));

    if (question.status !== 'archived') {
      const answerBox = element('div', 'ticobox-answer-box');
      const label = element('label', '', question.status === 'answered' ? 'SUA RESPOSTA' : 'RESPONDER');
      const textarea = document.createElement('textarea');
      textarea.maxLength = 700;
      textarea.dataset.answerInput = question.id;
      textarea.value = question.answer || '';
      textarea.placeholder = 'Escreva sua resposta...';
      answerBox.append(label, textarea);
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
    card.append(actions);
    return card;
  }

  function renderInbox(data, view) {
    if (state.view !== view) return;
    const questions = Array.isArray(data.questions) ? data.questions : [];
    state.questions = new Map(questions.map(item => [item.id, item]));
    $('ticobox-inbox-count').textContent = String(data.total ?? questions.length);
    const list = $('ticobox-question-list');
    list.replaceChildren();
    if (!questions.length) {
      list.append(element('div', 'ticobox-question-card', 'Nenhuma pergunta nesta seção.'));
      setStatus($('ticobox-inbox-status'), view === 'archived'
        ? 'As perguntas arquivadas aparecerão aqui.'
        : 'Quando alguém enviar uma pergunta pelo seu link, ela aparecerá aqui.');
    } else {
      questions.forEach(question => list.append(renderQuestion(question)));
      setStatus($('ticobox-inbox-status'), '');
    }
  }

  async function loadInbox({ force = false } = {}) {
    const view = state.view;
    const cacheScope = apiBase() + ':' + view;
    const cached = window.TicoSessionCache?.read('ticobox-inbox', cacheScope, 5 * 60 * 1000);
    if (cached?.data && Array.isArray(cached.data.questions)) {
      renderInbox(cached.data, view);
      if (!force && cached.age <= 20 * 1000) return;
    } else {
      setStatus($('ticobox-inbox-status'), 'Carregando perguntas...');
    }

    if (state.inboxRequests.has(view)) return state.inboxRequests.get(view);
    const request = (async () => {
      try {
        const data = await readApi('/ticobox/inbox?view=' + encodeURIComponent(view), { force });
        if (!Array.isArray(data.questions)) throw new Error('A API retornou uma caixa de entrada inválida.');
        window.TicoSessionCache?.write('ticobox-inbox', cacheScope, data);
        renderInbox(data, view);
      } catch (error) {
        if (!cached?.data) setStatus($('ticobox-inbox-status'), error.message, true);
      } finally {
        state.inboxRequests.delete(view);
      }
    })();
    state.inboxRequests.set(view, request);
    return request;
  }

  async function handleQuestionAction(button) {
    const id = button.dataset.id;
    const action = button.dataset.action;
    const question = state.questions.get(id);
    if (!question) return;
    button.disabled = true;
    try {
      if (action === 'answer') {
        const input = document.querySelector('[data-answer-input="' + id + '"]');
        await api('/ticobox/questions/' + id + '/answer', { method: 'POST', json: { answer: input?.value || '' } });
      } else if (action === 'publish') {
        await api('/ticobox/stories/question/' + id, { method: 'POST', json: {} });
        setTab('stories');
        return;
      } else if (action === 'archive' || action === 'restore') {
        await api('/ticobox/questions/' + id + '/' + action, { method: 'PATCH', json: {} });
      } else if (action === 'delete') {
        if (!window.confirm('Excluir esta pergunta permanentemente?')) return;
        await api('/ticobox/questions/' + id, { method: 'DELETE' });
      } else if (action === 'report') {
        if (!window.confirm('Denunciar esta pergunta e movê-la para o arquivo?')) return;
        await api('/ticobox/questions/' + id + '/report', {
          method: 'POST',
          json: { reason: 'other', details: '' },
        });
      }
      await loadInbox({ force: true });
    } catch (error) {
      button.disabled = false;
      setStatus($('ticobox-inbox-status'), error.message, true);
    }
  }


  function bindEvents() {
    $('ticobox-copy-link').addEventListener('click', () => copyLink().catch(error => setStatus($('ticobox-share-feedback'), error.message, true)));
    $('ticobox-questions-enabled').addEventListener('change', updateSettings);
    document.querySelectorAll('[data-ticobox-tab]').forEach(button => {
      button.addEventListener('click', () => setTab(button.dataset.ticoboxTab));
    });
    document.querySelectorAll('[data-inbox-view]').forEach(button => {
      button.addEventListener('click', () => {
        state.view = button.dataset.inboxView;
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

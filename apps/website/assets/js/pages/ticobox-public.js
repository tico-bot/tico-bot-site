(() => {
  'use strict';

  const $ = id => document.getElementById(id);
  const params = new URLSearchParams(window.location.search);
  const username = String(params.get('u') || '').trim().replace(/^@/, '').toLowerCase();
  const form = $('ticobox-public-form');
  let sending = false;
  let loading = false;
  let sent = false;
  let questionLimit = 500;

  function apiBase() {
    return window.TICO_SITE_API_BASE || 'https://tico-media-api.onrender.com/api';
  }

  async function api(path, options = {}) {
    const response = await fetch(apiBase() + path, {
      method: options.method || 'GET',
      headers: {
        Accept: 'application/json',
        ...(options.json ? { 'Content-Type': 'application/json' } : {}),
      },
      ...(options.json ? { body: JSON.stringify(options.json) } : {}),
      cache: 'no-store',
      referrerPolicy: 'no-referrer',
      credentials: 'omit',
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error((window.TicoPublicErrorMessage?.(data.error, 'Não foi possível abrir este link.') ?? 'Não foi possível abrir este link.'));
    return data;
  }

  function setFeedback(message, type = '') {
    const target = $('ticobox-public-feedback');
    target.textContent = message;
    target.classList.toggle('is-success', type === 'success');
    target.classList.toggle('is-error', type === 'error');
  }

  function initials(name) {
    const words = String(name || 'Tico').trim().split(/\s+/).filter(Boolean);
    return (words.length > 1 ? words[0][0] + words[words.length - 1][0] : (words[0] || 'T').slice(0, 2)).toUpperCase();
  }

  async function loadProfile() {
    if (!/^[a-z0-9_]{3,30}$/.test(username)) throw new Error('Este link de perguntas é inválido.');
    const data = await api('/ticobox/public/' + encodeURIComponent(username));
    $('ticobox-public-name').textContent = data.profile.name;
    $('ticobox-public-handle').textContent = '@' + data.profile.username;
    const avatar = $('ticobox-public-avatar');
    if (window.TicoProfileAvatar?.render) {
      window.TicoProfileAvatar.render(
        avatar,
        data.profile.name,
        data.profile.profileId,
        data.profile.avatarVersion,
      );
    } else {
      avatar.textContent = initials(data.profile.name);
    }
    $('ticobox-public-profile').hidden = false;
    $('ticobox-public-title').textContent = 'Faça uma pergunta';
    $('ticobox-public-description').textContent = 'Envie uma pergunta para ' + data.profile.name + '. Seu nome não será mostrado.';
    const limit = Number(data.maxQuestionLength);
    questionLimit = Number.isSafeInteger(limit) && limit > 0 ? Math.min(500, limit) : 500;
    $('ticobox-public-question').maxLength = questionLimit;
    $('ticobox-public-count').textContent = Array.from($('ticobox-public-question').value).length + ' / ' + questionLimit;
    $('ticobox-public-form').hidden = false;
  }

  async function submitQuestion(event) {
    event.preventDefault();
    if (sending || sent || form.hidden) return;
    const input = $('ticobox-public-question');
    const text = input.value.trim();
    if (!text) {
      setFeedback('Escreva sua pergunta antes de enviar.', 'error');
      input.focus();
      return;
    }
    if (Array.from(text).length > questionLimit) {
      setFeedback('A pergunta deve ter no máximo ' + questionLimit + ' caracteres.', 'error');
      return;
    }

    sending = true;
    const button = $('ticobox-public-submit');
    button.disabled = true;
    button.textContent = 'Enviando...';
    try {
      await api('/ticobox/public/' + encodeURIComponent(username) + '/questions', {
        method: 'POST',
        json: {
          text,
          website: $('ticobox-website').value,
        },
      });
      sent = true;
      form.reset();
      form.hidden = true;
      $('ticobox-public-title').textContent = 'Pergunta enviada';
      $('ticobox-public-description').textContent = 'Sua pergunta foi entregue. Obrigado por participar!';
      $('ticobox-public-icon').hidden = true;
      setFeedback('Sua mensagem foi recebida anonimamente.', 'success');
    } catch (error) {
      setFeedback(error.message, 'error');
      button.disabled = false;
      button.textContent = 'Enviar pergunta';
    } finally {
      sending = false;
    }
  }

  async function refreshProfile() {
    if (loading || sent) return;
    loading = true;
    const retry = $('ticobox-public-retry');
    retry.hidden = true;
    form.hidden = true;
    $('ticobox-public-profile').hidden = true;
    $('ticobox-public-title').textContent = 'Carregando a caixa de perguntas';
    $('ticobox-public-description').textContent = 'Estamos verificando se este link está disponível.';
    setFeedback('');
    try {
      await loadProfile();
    } catch (error) {
      $('ticobox-public-title').textContent = 'Link indisponível';
      $('ticobox-public-description').textContent = error.message;
      setFeedback('Confira o endereço ou tente novamente mais tarde.', 'error');
      retry.hidden = false;
    } finally {
      loading = false;
    }
  }

  function init() {
    form.addEventListener('submit', submitQuestion);
    $('ticobox-public-retry').addEventListener('click', refreshProfile);
    $('ticobox-public-question').addEventListener('input', event => {
      $('ticobox-public-count').textContent = Array.from(event.target.value).length + ' / ' + questionLimit;
    });
    refreshProfile();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();

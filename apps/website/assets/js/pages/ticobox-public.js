(() => {
  'use strict';

  const $ = id => document.getElementById(id);
  const params = new URLSearchParams(window.location.search);
  const username = String(params.get('u') || '').trim().replace(/^@/, '').toLowerCase();
  const form = $('ticobox-public-form');
  let sending = false;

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
      credentials: 'omit',
      ...(window.TICO_API_MODE === 'local' ? { targetAddressSpace: 'loopback' } : {}),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'Não foi possível abrir este link.');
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
    $('ticobox-public-question').maxLength = data.maxQuestionLength || 500;
    $('ticobox-public-form').hidden = false;
  }

  async function submitQuestion(event) {
    event.preventDefault();
    if (sending) return;
    const input = $('ticobox-public-question');
    const text = input.value.trim();
    if (!text) {
      setFeedback('Escreva sua pergunta antes de enviar.', 'error');
      input.focus();
      return;
    }
    if (Array.from(text).length > 500) {
      setFeedback('A pergunta deve ter no máximo 500 caracteres.', 'error');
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

  function init() {
    form.addEventListener('submit', submitQuestion);
    $('ticobox-public-question').addEventListener('input', event => {
      $('ticobox-public-count').textContent = Array.from(event.target.value).length + ' / 500';
    });
    loadProfile().catch(error => {
      $('ticobox-public-form').hidden = true;
      $('ticobox-public-title').textContent = 'Link indisponível';
      $('ticobox-public-description').textContent = error.message;
      setFeedback('Confira o endereço e tente novamente mais tarde.', 'error');
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();

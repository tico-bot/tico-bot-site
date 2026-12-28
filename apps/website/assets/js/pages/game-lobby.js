'use strict';

(() => {
  const params = new URLSearchParams(window.location.search);
  const token = params.get('token');
  const categories = { 'slots.html': 'sorte', 'cara-ou-coroa.html': 'sorte', 'corrida.html': 'corrida', 'minas.html': 'estrategia' };
  document.querySelectorAll('[data-category]').forEach(button => {
    button.addEventListener('click', () => {
      document.querySelectorAll('[data-category]').forEach(item => item.setAttribute('aria-pressed', String(item === button)));
      document.querySelectorAll('[data-game-link]').forEach(link => {
        const filename = new URL(link.href).pathname.split('/').pop();
        link.hidden = button.dataset.category !== 'all' && categories[filename] !== button.dataset.category;
      });
    });
  });
  if (!token) return;

  document.querySelectorAll('[data-game-link]').forEach(link => {
    const target = new URL(link.href, window.location.href);
    target.searchParams.set('token', token);
    link.href = target.href;
  });
})();

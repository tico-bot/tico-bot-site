'use strict';

(() => {
  const params = new URLSearchParams(window.location.search);
  const token = params.get('token');
  if (!token) return;

  document.querySelectorAll('[data-game-link]').forEach(link => {
    const target = new URL(link.href, window.location.href);
    target.searchParams.set('token', token);
    link.href = target.href;
  });
})();

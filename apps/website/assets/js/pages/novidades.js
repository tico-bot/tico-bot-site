'use strict';
(() => {
  const filters = document.querySelector('.tico-news-filters');
  const count = document.querySelector('.tico-news-count');
  const cards = Array.from(document.querySelectorAll('[data-news-category]'));
  if (!filters || !count || !cards.length) return;
  const buttons = Array.from(filters.querySelectorAll('[data-news-filter]'));
  function select(category) {
    let visible = 0;
    for (const card of cards) {
      card.hidden = category !== 'all' && card.dataset.newsCategory !== category;
      if (!card.hidden) visible++;
    }
    for (const button of buttons) {
      button.setAttribute('aria-pressed', String(button.dataset.newsFilter === category));
    }
    count.textContent = visible === 1 ? '1 atualização' : visible + ' atualizações';
  }
  for (const button of buttons) button.addEventListener('click', () => {select(button.dataset.newsFilter);window.TicoMascot?.react('announce');});
  select('all');
  filters.hidden = false;
  count.hidden = false;
})();

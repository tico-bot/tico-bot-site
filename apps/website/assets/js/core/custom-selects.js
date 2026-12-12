'use strict';

(() => {
  const SELECTOR = 'select:not([multiple]):not([data-native-select])';
  const instances = new WeakMap();
  const activeMenus = new Set();
  let sequence = 0;
  let globalObserver;

  const icon = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="m5 7.5 5 5 5-5" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  function optionLabel(option) {
    return option?.label || option?.textContent?.trim() || 'Selecione uma opção';
  }

  function getOptions(select, query = '') {
    const term = query.trim().toLocaleLowerCase('pt-BR');
    return Array.from(select.options).map((option, index) => ({ option, index }))
      .filter(({ option }) => !term || optionLabel(option).toLocaleLowerCase('pt-BR').includes(term));
  }

  function init(select) {
    if (!(select instanceof HTMLSelectElement) || instances.has(select) || select.multiple) return;

    const originalLabels = Array.from(select.labels || []);
    const id = 'tico-select-' + (++sequence);
    const listId = id + '-list';
    const wrap = document.createElement('div');
    wrap.className = 'tico-select';
    wrap.dataset.ticoSelect = 'true';

    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'tico-select__trigger';
    trigger.id = id;
    trigger.setAttribute('role', 'combobox');
    trigger.setAttribute('aria-haspopup', 'listbox');
    trigger.setAttribute('aria-expanded', 'false');
    trigger.setAttribute('aria-controls', listId);
    trigger.setAttribute('aria-autocomplete', 'none');
    trigger.innerHTML = '<span class="tico-select__value"></span><span class="tico-select__chevron">' + icon + '</span>';

    const menu = document.createElement('div');
    menu.className = 'tico-select__menu';
    menu.hidden = true;
    menu.setAttribute('data-tico-select-menu', '');
    menu.setAttribute('role', 'presentation');

    const searchWrap = document.createElement('div');
    searchWrap.className = 'tico-select__search-wrap';
    const search = document.createElement('input');
    search.type = 'search';
    search.className = 'tico-select__search';
    search.placeholder = 'Buscar opção…';
    search.autocomplete = 'off';
    search.setAttribute('aria-label', 'Buscar opções');
    searchWrap.append(search);

    const list = document.createElement('div');
    list.className = 'tico-select__options';
    list.id = listId;
    list.setAttribute('role', 'listbox');
    list.setAttribute('aria-labelledby', id);

    menu.append(searchWrap, list);
    document.body.append(menu);

    select.classList.add('tico-select__native');
    select.setAttribute('tabindex', '-1');
    select.setAttribute('aria-hidden', 'true');
    select.insertAdjacentElement('afterend', wrap);
    wrap.append(trigger);

    for (const label of originalLabels) {
      if (!label.id) label.id = id + '-label';
      label.htmlFor = id;
      trigger.setAttribute('aria-labelledby', label.id);
    }
    if (!originalLabels.length) {
      const ariaLabel = select.getAttribute('aria-label') || select.name || 'Selecionar opção';
      trigger.setAttribute('aria-label', ariaLabel);
    }

    const state = {
      select, wrap, trigger, menu, list, searchWrap, search,
      options: [], active: -1, open: false, typeTimer: null, typeBuffer: '',
      observer: null,
    };
    instances.set(select, state);

    function currentIndex() {
      return select.selectedIndex >= 0 ? select.selectedIndex : 0;
    }

    function sync() {
      const selected = select.selectedIndex >= 0 ? select.options[select.selectedIndex] : null;
      const value = trigger.querySelector('.tico-select__value');
      value.textContent = selected ? optionLabel(selected) : 'Selecione uma opção';
      trigger.classList.toggle('is-placeholder', !selected || selected.value === '');
      trigger.disabled = select.disabled;
      trigger.setAttribute('aria-required', String(select.required));
      trigger.setAttribute('aria-invalid', String(!select.validity.valid));
      wrap.classList.toggle('is-disabled', select.disabled);
      if (state.open) renderOptions();
    }
    state.sync = sync;

    function renderOptions() {
      const source = getOptions(select, search.value);
      state.options = source;
      list.replaceChildren();

      if (!source.length) {
        const empty = document.createElement('div');
        empty.className = 'tico-select__empty';
        empty.textContent = select.options.length ? 'Nenhuma opção encontrada' : 'Nenhum grupo encontrado';
        list.append(empty);
        state.active = -1;
        return;
      }

      source.forEach(({ option, index }, visibleIndex) => {
        const item = document.createElement('button');
        item.type = 'button';
        item.className = 'tico-select__option';
        item.id = id + '-option-' + index;
        item.setAttribute('role', 'option');
        item.setAttribute('aria-selected', String(index === select.selectedIndex));
        item.disabled = option.disabled || (option.parentElement instanceof HTMLOptGroupElement && option.parentElement.disabled);

        const title = document.createElement('span');
        title.className = 'tico-select__option-title';
        const label = optionLabel(option);
        const split = label.match(/^(.*?)\s+[—–-]\s+(.+)$/);
        if (split && split[1].trim()) {
          title.textContent = split[1].trim();
        } else {
          title.textContent = label;
        }
        item.append(title);

        if (split && split[2].trim()) {
          const detail = document.createElement('small');
          detail.className = 'tico-select__option-detail';
          detail.textContent = split[2].trim().replace(/💰/g, 'Prata');
          item.append(detail);
        }

        if (index === select.selectedIndex) {
          const check = document.createElement('span');
          check.className = 'tico-select__check';
          check.setAttribute('aria-hidden', 'true');
          check.textContent = '✓';
          item.append(check);
        }

        item.addEventListener('mouseenter', () => setActive(visibleIndex));
        item.addEventListener('click', () => choose(index));
        list.append(item);
      });

      if (state.active >= source.length || state.active < 0 || source[state.active]?.option.disabled) {
        const selectedVisible = source.findIndex(entry => entry.index === select.selectedIndex);
        state.active = selectedVisible >= 0 ? selectedVisible : source.findIndex(entry => !entry.option.disabled);
      }
      setActive(state.active, false);
    }

    function setActive(index, scroll = true) {
      if (!state.options.length) return;
      let next = Math.max(0, Math.min(index, state.options.length - 1));
      if (state.options[next].option.disabled) {
        const direction = index >= state.active ? 1 : -1;
        while (next >= 0 && next < state.options.length && state.options[next].option.disabled) next += direction;
        if (next < 0 || next >= state.options.length) return;
      }
      state.active = next;
      const entry = state.options[next];
      trigger.setAttribute('aria-activedescendant', id + '-option-' + entry.index);
      list.querySelectorAll('.tico-select__option').forEach((item, i) => {
        item.classList.toggle('is-active', i === next);
      });
      if (scroll) list.querySelector('.is-active')?.scrollIntoView({ block: 'nearest' });
    }

    function positionMenu() {
      if (!state.open) return;
      const rect = trigger.getBoundingClientRect();
      const margin = 10;
      const spaceBelow = window.innerHeight - rect.bottom - margin;
      const spaceAbove = rect.top - margin;
      const above = spaceBelow < 230 && spaceAbove > spaceBelow;
      const available = Math.max(150, (above ? spaceAbove : spaceBelow) - 8);
      menu.classList.toggle('is-above', above);
      menu.style.left = Math.max(margin, Math.min(rect.left, window.innerWidth - rect.width - margin)) + 'px';
      menu.style.width = Math.min(rect.width, window.innerWidth - margin * 2) + 'px';
      menu.style.maxHeight = Math.min(340, available) + 'px';
      menu.style.top = above ? 'auto' : Math.min(window.innerHeight - margin, rect.bottom + 7) + 'px';
      menu.style.bottom = above ? (window.innerHeight - rect.top + 7) + 'px' : 'auto';
    }

    function openMenu() {
      if (select.disabled || state.open) return;
      for (const active of activeMenus) closeMenu(active);
      state.open = true;
      activeMenus.add(state);
      sync();
      menu.hidden = false;
      trigger.setAttribute('aria-expanded', 'true');
      search.value = '';
      searchWrap.hidden = select.options.length < 9;
      renderOptions();
      positionMenu();
      if (!searchWrap.hidden) search.focus({ preventScroll: true });
    }

    function closeMenu(target = state, restoreFocus = false) {
      target.open = false;
      activeMenus.delete(target);
      target.menu.hidden = true;
      target.trigger.setAttribute('aria-expanded', 'false');
      target.trigger.removeAttribute('aria-activedescendant');
      if (restoreFocus) target.trigger.focus({ preventScroll: true });
    }

    function choose(index) {
      const option = select.options[index];
      if (!option || option.disabled || (option.parentElement instanceof HTMLOptGroupElement && option.parentElement.disabled)) return;
      select.selectedIndex = index;
      select.dispatchEvent(new Event('input', { bubbles: true }));
      select.dispatchEvent(new Event('change', { bubbles: true }));
      sync();
      closeMenu();
      trigger.focus({ preventScroll: true });
    }

    function moveActive(delta) {
      if (!state.options.length) return;
      let index = state.active < 0 ? (delta > 0 ? -1 : state.options.length) : state.active;
      for (let i = 0; i < state.options.length; i++) {
        index = (index + delta + state.options.length) % state.options.length;
        if (!state.options[index].option.disabled) {
          setActive(index);
          break;
        }
      }
    }

    function handleKey(event) {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        if (!state.open) openMenu();
        if (state.open) moveActive(event.key === 'ArrowDown' ? 1 : -1);
      } else if (event.key === 'Enter' || event.key === ' ') {
        if (!state.open) { event.preventDefault(); openMenu(); }
        else if (state.active >= 0) { event.preventDefault(); choose(state.options[state.active].index); }
      } else if (event.key === 'Escape' && state.open) {
        event.preventDefault();
        closeMenu(state, true);
      } else if (event.key === 'Tab' && state.open) {
        closeMenu();
      } else if (event.key === 'Home' && state.open) {
        event.preventDefault(); setActive(0);
      } else if (event.key === 'End' && state.open) {
        event.preventDefault(); setActive(state.options.length - 1);
      } else if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !state.open) {
        state.typeBuffer += event.key.toLocaleLowerCase('pt-BR');
        clearTimeout(state.typeTimer);
        state.typeTimer = setTimeout(() => { state.typeBuffer = ''; }, 650);
        const match = getOptions(select).find(({ option }) => optionLabel(option).toLocaleLowerCase('pt-BR').startsWith(state.typeBuffer));
        if (match) choose(match.index);
      }
    }

    trigger.addEventListener('click', event => {
      event.preventDefault();
      state.open ? closeMenu() : openMenu();
    });
    trigger.addEventListener('keydown', handleKey);
    search.addEventListener('input', () => { state.active = 0; renderOptions(); });
    search.addEventListener('keydown', event => {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { event.preventDefault(); moveActive(event.key === 'ArrowDown' ? 1 : -1); }
      else if (event.key === 'Enter' && state.active >= 0) { event.preventDefault(); choose(state.options[state.active].index); }
      else if (event.key === 'Escape') { event.preventDefault(); closeMenu(state, true); }
      else if (event.key === 'Tab') closeMenu();
    });
    select.addEventListener('change', sync);
    select.addEventListener('input', sync);
    select.form?.addEventListener('reset', () => queueMicrotask(sync));
    select.addEventListener('invalid', () => {
      trigger.setAttribute('aria-invalid', 'true');
      trigger.focus();
    });

    document.addEventListener('pointerdown', event => {
      if (!wrap.contains(event.target) && !menu.contains(event.target)) closeMenu();
    });
    window.addEventListener('resize', positionMenu);
    window.addEventListener('scroll', positionMenu, true);

    state.observer = new MutationObserver(sync);
    state.observer.observe(select, { childList: true, subtree: true, characterData: true, attributes: true });
    sync();
  }

  function scan(root = document) {
    if (root instanceof HTMLSelectElement) init(root);
    root.querySelectorAll?.(SELECTOR).forEach(init);
  }

  function start() {
    scan();
    globalObserver = new MutationObserver(records => {
      for (const record of records) {
        record.addedNodes.forEach(node => {
          if (node.nodeType === Node.ELEMENT_NODE) scan(node);
        });
      }
    });
    globalObserver.observe(document.body, { childList: true, subtree: true });
  }

  window.TicoCustomSelects = {
    refresh(select) {
      const state = instances.get(select);
      if (state) state.sync();
      else init(select);
    },
    refreshAll: scan,
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
})();

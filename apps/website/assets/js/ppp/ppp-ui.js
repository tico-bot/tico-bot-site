(() => {
  'use strict';

  const VIEWS = Object.freeze(['overview', 'profile', 'discovery', 'matches', 'safety']);

  function init() {
    const tabs = [...document.querySelectorAll('[data-view-target]')];
    const panels = [...document.querySelectorAll('[data-view-panel]')];
    if (!tabs.length || !panels.length) return;

    const tabByView = new Map(tabs.map(tab => [tab.dataset.viewTarget, tab]));
    const panelByView = new Map(panels.map(panel => [panel.dataset.viewPanel, panel]));

    function selectView(view, moveFocus = false) {
      if (!VIEWS.includes(view) || !tabByView.has(view) || !panelByView.has(view)) return;

      for (const [name, tab] of tabByView) {
        const active = name === view;
        tab.classList.toggle('is-active', active);
        tab.setAttribute('aria-selected', String(active));
        tab.tabIndex = active ? 0 : -1;
      }

      for (const [name, panel] of panelByView) {
        panel.hidden = name !== view;
      }

      if (moveFocus) tabByView.get(view).focus();
    }

    tabs.forEach((tab, index) => {
      tab.addEventListener('click', () => selectView(tab.dataset.viewTarget));

      tab.addEventListener('keydown', event => {
        let nextIndex = index;
        if (event.key === 'ArrowRight') nextIndex = (index + 1) % tabs.length;
        else if (event.key === 'ArrowLeft') nextIndex = (index - 1 + tabs.length) % tabs.length;
        else if (event.key === 'Home') nextIndex = 0;
        else if (event.key === 'End') nextIndex = tabs.length - 1;
        else return;

        event.preventDefault();
        selectView(tabs[nextIndex].dataset.viewTarget, true);
      });
    });

    document.querySelectorAll('[data-open-view]').forEach(button => {
      button.addEventListener('click', () => {
        const view = button.dataset.openView;
        selectView(view, false);
        tabByView.get(view)?.focus();
      });
    });

    selectView('overview');
  }

  window.TicoPPPUI = Object.freeze({ init });
})();

(() => {
  'use strict';
  const $ = id => document.getElementById(id);

  function init() {
    const dialog = $('ticobox-story-delete-dialog');
    if (!dialog || dialog.dataset.bound === 'true') return;
    dialog.dataset.bound = 'true';
    $('ticobox-story-delete-cancel').addEventListener('click', () => dialog.close('cancel'));
    $('ticobox-story-delete-confirm').addEventListener('click', () => dialog.close('confirm'));
    dialog.addEventListener('click', event => {
      if (event.target === dialog) dialog.close('cancel');
    });
  }

  function confirm() {
    const dialog = $('ticobox-story-delete-dialog');
    if (!dialog || typeof dialog.showModal !== 'function') return Promise.resolve(false);
    return new Promise(resolve => {
      dialog.addEventListener('close', () => resolve(dialog.returnValue === 'confirm'), { once: true });
      dialog.showModal();
      $('ticobox-story-delete-cancel').focus();
    });
  }

  window.TicoStoryDeleteDialog = { init, confirm };
})();

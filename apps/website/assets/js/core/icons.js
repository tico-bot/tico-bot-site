(() => {
  'use strict';
  const SPRITE='/assets/icons/tico.svg#';
  const VALID=/^[a-z0-9-]+$/;
  function svg(name,className='tico-icon'){
    if(typeof name!=='string'||!VALID.test(name))return '';
    const cls=String(className).replace(/[^a-z0-9 _-]/gi,'');
    return '<svg class="'+cls+'" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><use href="'+SPRITE+name+'"></use></svg>';
  }
  window.TicoIcons=Object.freeze({svg});
})();

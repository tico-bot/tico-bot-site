(() => {
  'use strict';

  function bind({ handle, panel, isOpen, onClose }) {
    if (!handle || !panel || typeof onClose !== 'function') return;

    const heading = panel.querySelector('.ticobox-story-comments-heading');
    const surfaces = [handle, heading].filter(Boolean);
    let startY = null, deltaY = 0, lastY = 0, lastAt = 0;
    let velocity = 0, pointerId = null, activeSurface = null;

    function start(event) {
      if (!isOpen() || startY !== null) return;
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      if (event.currentTarget === heading
        && event.target.closest?.('button, a, input, textarea, select, [role="button"]')) return;

      activeSurface = event.currentTarget;
      pointerId = event.pointerId;
      startY = lastY = event.clientY;
      lastAt = performance.now();
      deltaY = velocity = 0;
      panel.classList.add('is-dragging');

      try { activeSurface.setPointerCapture(pointerId); } catch { /* Captura indisponível. */ }
      event.preventDefault();
    }

    function move(event) {
      if (startY === null || event.pointerId !== pointerId) return;
      const now = performance.now();
      velocity = (event.clientY - lastY) / Math.max(1, now - lastAt);
      lastY = event.clientY;
      lastAt = now;
      deltaY = event.clientY - startY;

      const offset = Math.max(-110, Math.min(deltaY, panel.offsetHeight + 24));
      panel.style.transform = 'translate3d(0,' + offset + 'px,0)';
    }

    const finish = cancelled => {
      if (startY === null) return;
      startY = null;
      pointerId = null;
      activeSurface = null;
      panel.classList.remove('is-dragging');

      if (cancelled) {
        panel.style.transform = '';
        deltaY = 0;
        return;
      }

      const expanded = panel.classList.contains('is-expanded');
      const shouldClose = deltaY > (expanded ? 140 : 82) || (deltaY > 24 && velocity > .65);
      panel.style.transform = '';

      if (shouldClose) onClose();
      else if (deltaY < -55 || (deltaY < -24 && velocity < -.65)) panel.classList.add('is-expanded');
      else if (expanded && deltaY > 40) panel.classList.remove('is-expanded');
      deltaY = 0;
    };

    surfaces.forEach(surface => {
      surface.addEventListener('pointerdown', start);
      surface.addEventListener('pointermove', move);
      surface.addEventListener('pointerup', () => finish(false));
      surface.addEventListener('pointercancel', () => finish(true));
      surface.addEventListener('lostpointercapture', () => finish(true));
    });

    handle.addEventListener('keydown', event => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        onClose();
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        panel.classList.add('is-expanded');
      } else if (event.key === 'ArrowDown') {
        event.preventDefault();
        if (panel.classList.contains('is-expanded')) panel.classList.remove('is-expanded');
        else onClose();
      }
    });
  }

  window.TicoStoryCommentsPanel = Object.freeze({ bind });
})();
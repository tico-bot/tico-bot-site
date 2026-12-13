(() => {
  'use strict';

  const $ = id => document.getElementById(id);
  const state = {
    callbacks: {},
    pointer: null,
    pendingTap: null,
    tapTimer: null,
    closing: false,
  };

  function clearPendingTap() {
    if (state.tapTimer) clearTimeout(state.tapTimer);
    state.tapTimer = null;
    state.pendingTap = null;
  }

  function ignoredTarget(target) {
    return Boolean(target.closest(
      'button, a, input, textarea, select, form, [role="menu"], .ticobox-story-menu-wrap'
    ));
  }

  function showHeartBurst() {
    const viewer = $('ticobox-story-viewer');
    let burst = $('ticobox-story-heart-burst');
    if (!burst) {
      burst = document.createElement('span');
      burst.id = 'ticobox-story-heart-burst';
      burst.className = 'ticobox-story-heart-burst';
      burst.setAttribute('aria-hidden', 'true');
      burst.innerHTML = '<svg viewBox="0 0 24 24"><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1.1L12 21l7.8-7.5 1.1-1.1a5.5 5.5 0 0 0-.1-7.8Z"/></svg>';
      viewer.append(burst);
    }
    burst.classList.remove('is-visible');
    void burst.getBoundingClientRect();
    burst.classList.add('is-visible');
  }

  function completeTap(point) {
    const previous = state.pendingTap;
    if (previous && Date.now() - previous.time <= 320
        && Math.hypot(point.x - previous.x, point.y - previous.y) <= 48) {
      clearPendingTap();
      if (state.callbacks.onLike?.() !== false) showHeartBurst();
      return;
    }

    clearPendingTap();
    state.pendingTap = point;
    state.tapTimer = setTimeout(() => {
      const tap = state.pendingTap;
      clearPendingTap();
      if (!tap) return;
      if (tap.ratio <= 0.32) state.callbacks.onPrevious?.();
      else if (tap.ratio >= 0.68) state.callbacks.onNext?.();
    }, 340);
  }

  function resetViewerStyles(viewer, overlay) {
    viewer.classList.remove('is-dragging', 'is-returning', 'is-dismissing');
    viewer.style.removeProperty('transform');
    viewer.style.removeProperty('opacity');
    viewer.style.removeProperty('transition');
    overlay.classList.remove('is-dragging');
    overlay.style.removeProperty('--story-drag-progress');
    overlay.style.removeProperty('background-color');
    overlay.style.removeProperty('transition');
    state.closing = false;
  }

  function returnViewer(viewer, overlay) {
    viewer.classList.remove('is-dragging');
    viewer.classList.add('is-returning');
    viewer.style.transform = '';
    viewer.style.opacity = '';
    overlay.classList.remove('is-dragging');
    overlay.style.removeProperty('--story-drag-progress');
    overlay.style.removeProperty('background-color');
    window.setTimeout(() => resetViewerStyles(viewer, overlay), 280);
  }

  function dismissViewer(viewer, overlay) {
    if (state.closing) return;
    state.closing = true;
    viewer.classList.remove('is-dragging', 'is-returning');
    viewer.classList.add('is-dismissing');
    viewer.style.transform = 'translate3d(0, -110vh, 0) scale(.94)';
    viewer.style.opacity = '0';
    overlay.style.transition = 'background-color .24s ease';
    overlay.style.backgroundColor = 'rgba(0, 0, 0, 0)';
    window.setTimeout(() => {
      resetViewerStyles(viewer, overlay);
      state.callbacks.onClose?.();
    }, 260);
  }

  function onPointerDown(event) {
    const viewer = $('ticobox-story-viewer');
    const overlay = $('ticobox-story-overlay');
    if (overlay.hidden || state.closing || !event.isPrimary || event.button !== 0
        || ignoredTarget(event.target)) return;
    state.pointer = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      lastY: event.clientY,
      startedAt: Date.now(),
      startTarget: event.target,
      dragging: false,
    };
    try { viewer.setPointerCapture(event.pointerId); } catch {}
  }

  function onPointerMove(event) {
    const pointer = state.pointer;
    if (!pointer || pointer.id !== event.pointerId) return;
    const dy = event.clientY - pointer.y;
    if (dy < -8) pointer.dragging = true;
    if (!pointer.dragging) return;
    event.preventDefault();
    pointer.lastY = event.clientY;
    const distance = Math.max(0, -dy);
    const progress = Math.min(1, distance / Math.max(300, window.innerHeight * .72));
    const viewer = $('ticobox-story-viewer');
    const overlay = $('ticobox-story-overlay');
    viewer.classList.add('is-dragging');
    viewer.style.transform = 'translate3d(0, ' + (-distance) + 'px, 0) scale(' + (1 - progress * .035) + ')';
    viewer.style.opacity = String(1 - progress * .2);
    overlay.classList.add('is-dragging');
    overlay.style.setProperty('--story-drag-progress', String(progress));
    overlay.style.backgroundColor = 'rgba(0, 0, 0, ' + (0.88 - progress * .42) + ')';
  }

  function onPointerUp(event) {
    const pointer = state.pointer;
    if (!pointer || pointer.id !== event.pointerId) return;
    state.pointer = null;
    const viewer = $('ticobox-story-viewer');
    const overlay = $('ticobox-story-overlay');
    const dy = event.clientY - pointer.y;
    const duration = Math.max(1, Date.now() - pointer.startedAt);
    const velocity = Math.max(0, -dy) / duration;

    if (pointer.dragging) {
      if (dy <= -105 || (dy < -55 && velocity > .55)) dismissViewer(viewer, overlay);
      else returnViewer(viewer, overlay);
      return;
    }

    if (Math.abs(event.clientX - pointer.x) > 14 || Math.abs(dy) > 14) return;
    if (!pointer.startTarget.closest('.ticobox-story-content')) return;
    const bounds = viewer.getBoundingClientRect();
    completeTap({
      x: event.clientX,
      y: event.clientY,
      time: Date.now(),
      ratio: (event.clientX - bounds.left) / Math.max(1, bounds.width),
    });
  }

  function onPointerCancel(event) {
    if (!state.pointer || state.pointer.id !== event.pointerId) return;
    state.pointer = null;
    returnViewer($('ticobox-story-viewer'), $('ticobox-story-overlay'));
  }

  function bind() {
    const viewer = $('ticobox-story-viewer');
    viewer.addEventListener('pointerdown', onPointerDown);
    viewer.addEventListener('pointermove', onPointerMove, { passive: false });
    viewer.addEventListener('pointerup', onPointerUp);
    viewer.addEventListener('pointercancel', onPointerCancel);
    viewer.addEventListener('lostpointercapture', onPointerCancel);
  }

  function reset() {
    clearPendingTap();
    state.pointer = null;
    const viewer = $('ticobox-story-viewer');
    const overlay = $('ticobox-story-overlay');
    if (viewer && overlay) resetViewerStyles(viewer, overlay);
  }

  function init(callbacks = {}) {
    state.callbacks = callbacks;
    bind();
  }

  window.TicoStoryGestures = Object.freeze({ init, reset });
})();

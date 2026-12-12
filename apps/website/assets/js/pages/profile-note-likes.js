'use strict';

(() => {
  const SVG_NS = 'http://www.w3.org/2000/svg';

  function initials(name) {
    const parts = String(name || 'U').trim().split(/\s+/).filter(Boolean);
    return (parts.length > 1
      ? parts[0][0] + parts[parts.length - 1][0]
      : (parts[0] || 'U').slice(0, 2)).toUpperCase();
  }

  function makeHeartIcon() {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.classList.add('profile-note-like-icon');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');

    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', 'M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1.1L12 21l7.8-7.5 1.1-1.1a5.5 5.5 0 0 0-.1-7.8Z');
    path.setAttribute('fill', 'currentColor');
    svg.append(path);
    return svg;
  }

  function makeLikerAvatar(person) {
    const avatar = document.createElement('span');
    avatar.className = 'profile-note-like-avatar';
    avatar.setAttribute('aria-hidden', 'true');

    const fallback = document.createElement('span');
    fallback.className = 'profile-note-like-avatar-fallback';
    fallback.textContent = initials(person.name);
    avatar.append(fallback);

    const source = window.TicoProfileAvatar?.url?.(person.profileId);
    if (!source) return avatar;

    const image = document.createElement('img');
    image.className = 'profile-note-like-avatar-image';
    image.alt = '';
    image.loading = 'lazy';
    image.decoding = 'async';
    image.addEventListener('load', () => { fallback.hidden = true; }, { once: true });
    image.addEventListener('error', () => image.remove(), { once: true });
    image.src = source;
    avatar.append(image);
    return avatar;
  }

  function createPreview(rawLikes) {
    const likes = Array.isArray(rawLikes)
      ? rawLikes.filter(person => person && typeof person === 'object')
      : [];
    if (!likes.length) return null;

    const latest = likes[likes.length - 1];
    const name = String(latest.name || 'Alguém').trim() || 'Alguém';
    const preview = document.createElement('span');
    preview.className = 'profile-note-like-preview';
    preview.setAttribute('aria-hidden', 'true');

    const summary = likes.length === 1
      ? name + ' curtiu'
      : likes.length === 2
        ? name + ' e ' + (likes[0].name || 'alguém') + ' curtiram'
        : name + ' e mais ' + (likes.length - 1) + ' curtiram';
    preview.title = 'Curtidas: ' + likes.map(person => person.name || 'Alguém').join(', ');

    preview.append(makeLikerAvatar(latest), makeHeartIcon());
    const label = document.createElement('span');
    label.className = 'profile-note-like-label';
    label.textContent = summary;
    preview.append(label);
    return preview;
  }

  function animate(button) {
    const icon = button?.querySelector('.tico-icon');
    if (!icon) return;
    button.classList.remove('is-like-animating');
    void icon.getBoundingClientRect();
    button.classList.add('is-like-animating');
    icon.addEventListener('animationend', () => {
      button.classList.remove('is-like-animating');
    }, { once: true });
  }

  window.TicoNoteLikes = Object.freeze({ createPreview, animate });
})();

(() => {
  'use strict';

  const PROFILE_ID = /^[a-f0-9]{24}$/i;

  function initials(name) {
    const parts = String(name || 'U').trim().split(/\s+/).filter(Boolean);
    return (parts.length > 1
      ? parts[0][0] + parts[parts.length - 1][0]
      : (parts[0] || 'U').slice(0, 2)).toUpperCase();
  }

  function baseUrl() {
    return String(window.TICO_MEDIA_API_BASE || '').replace(/\/+$/, '');
  }

  function url(profileId, version) {
    if (!PROFILE_ID.test(String(profileId || '')) || !baseUrl()) return null;
    const suffix = version ? '?v=' + encodeURIComponent(String(version)) : '';
    return baseUrl() + '/user/avatar/' + encodeURIComponent(profileId) + suffix;
  }

  function render(element, name, profileId, version) {
    if (!element) return null;
    const fallback = document.createElement('span');
    fallback.className = 'tico-profile-avatar-fallback';
    fallback.textContent = initials(name);
    element.replaceChildren(fallback);
    element.classList.remove('has-profile-photo', 'has-profile-avatar');

    const source = url(profileId, version);
    if (!source) return null;
    element.classList.add('has-profile-avatar');

    const image = document.createElement('img');
    image.className = 'tico-profile-avatar-image';
    image.alt = '';
    image.setAttribute('aria-hidden', 'true');
    const isPrimaryProfileAvatar = element.id === 'profile-avatar-preview' || element.id === 'social-avatar';
    image.loading = isPrimaryProfileAvatar ? 'eager' : 'lazy';
    image.decoding = 'async';
    if (isPrimaryProfileAvatar) image.fetchPriority = 'high';
    image.addEventListener('load', () => {
      fallback.hidden = true;
      element.classList.add('has-profile-photo');
      window.dispatchEvent(new CustomEvent('tico-avatar-image-loaded', {
        detail: { profileId, element },
      }));
    }, { once: true });
    image.addEventListener('error', () => {
      image.remove();
      fallback.hidden = false;
      element.classList.remove('has-profile-photo');
    }, { once: true });
    image.src = source;
    element.append(image);
    return image;
  }

  window.TicoProfileAvatar = Object.freeze({ initials, url, render });
})();

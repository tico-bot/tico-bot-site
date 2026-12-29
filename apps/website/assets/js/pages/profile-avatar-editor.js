(() => {
  'use strict';

  const $ = id => document.getElementById(id);
  const input = $('profile-avatar-input');
  const choose = $('profile-avatar-choose');
  const remove = $('profile-avatar-remove');
  const feedback = $('profile-avatar-msg');
  const preview = $('profile-avatar-preview');
  const MAX_INPUT_SIZE = 8 * 1024 * 1024;

  let profile = null;
  let busy = false;

  function apiBase() {
    return String(window.TICO_MEDIA_API_BASE || '').replace(/\/+$/, '');
  }

  function token() {
    try {
      return sessionStorage.getItem('piro_jwt') || localStorage.getItem('jwt');
    } catch {
      return null;
    }
  }

  function renderAvatar(version) {
    if (!profile) return;
    window.TicoProfileAvatar?.render(
      preview,
      profile.name,
      profile.profileId,
      version || profile.version,
    );
    const hero = $('avatar-iniciais');
    if (hero) window.TicoProfileAvatar?.render(
      hero,
      profile.name,
      profile.profileId,
      version || profile.version,
    );
  }

  function setFeedback(message, error = false) {
    feedback.textContent = message;
    feedback.classList.toggle('is-error', error);
  }

  function setBusy(value) {
    busy = value;
    choose.disabled = value;
    remove.disabled = value || !profile?.hasPhoto;
    choose.textContent = value ? 'Processando...' : 'Escolher foto';
  }

  async function optimizedImage(file) {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      throw new Error('Escolha uma imagem JPEG, PNG ou WebP.');
    }
    if (file.size > MAX_INPUT_SIZE) {
      throw new Error('A imagem deve ter no máximo 8 MB.');
    }
    if (!('createImageBitmap' in window)) {
      throw new Error('Este navegador não oferece suporte ao processamento de imagens.');
    }

    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
    try {
      const scale = Math.min(1, 512 / Math.max(bitmap.width, bitmap.height));
      const width = Math.max(1, Math.round(bitmap.width * scale));
      const height = Math.max(1, Math.round(bitmap.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext('2d', { alpha: false });
      if (!context) throw new Error('Não foi possível preparar a imagem.');
      context.drawImage(bitmap, 0, 0, width, height);
      return await new Promise((resolve, reject) => {
        canvas.toBlob(blob => blob
          ? resolve(blob)
          : reject(new Error('Não foi possível converter a imagem.')), 'image/webp', 0.88);
      });
    } finally {
      bitmap.close?.();
    }
  }

  async function request(path, options = {}) {
    const base = apiBase();
    const jwt = token();
    if (!base) throw new Error('Não foi possível carregar o recurso de fotos. Tente novamente em instantes.');
    if (!jwt) throw new Error('Sua sessão expirou. Entre novamente.');
    const response = await fetch(base + path, {
      ...options,
      headers: {
        Accept: 'application/json',
        Authorization: 'Bearer ' + jwt,
        ...(options.headers || {}),
      },
      credentials: 'omit',
      cache: 'no-store',
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error((window.TicoPublicErrorMessage?.(data.error, 'Não foi possível atualizar a foto.') ?? 'Não foi possível atualizar a foto.'));
    return data;
  }

  async function upload(file) {
    if (busy || !profile) return;
    setBusy(true);
    setFeedback('Preparando sua foto...');
    try {
      const blob = await optimizedImage(file);
      setFeedback('Enviando foto...');
      const result = await request('/user/avatar', {
        method: 'PUT',
        headers: { 'Content-Type': 'image/webp' },
        body: blob,
      });
      profile.hasPhoto = true;
      profile.version = result.version || Date.now();
      renderAvatar(profile.version);
      remove.hidden = false;
      setFeedback('Foto de perfil atualizada.');
      window.dispatchEvent(new CustomEvent('tico-avatar-updated', {
        detail: { profileId: profile.profileId, version: profile.version },
      }));
    } catch (error) {
      setFeedback(error.message || 'Não foi possível enviar a foto.', true);
    } finally {
      input.value = '';
      setBusy(false);
    }
  }

  async function deletePhoto() {
    if (busy || !profile?.hasPhoto) return;
    setBusy(true);
    setFeedback('Removendo foto...');
    try {
      await request('/user/avatar', { method: 'DELETE' });
      profile.hasPhoto = false;
      profile.version = Date.now();
      renderAvatar(profile.version);
      remove.hidden = true;
      setFeedback('Foto removida. Suas iniciais voltaram a aparecer.');
      window.dispatchEvent(new CustomEvent('tico-avatar-updated', {
        detail: { profileId: profile.profileId, version: profile.version, removed: true },
      }));
    } catch (error) {
      setFeedback(error.message || 'Não foi possível remover a foto.', true);
    } finally {
      setBusy(false);
    }
  }

  window.addEventListener('tico-profile-loaded', event => {
    profile = { ...(event.detail || {}), hasPhoto: false };
    if (!profile.profileId) return;
    renderAvatar(profile.version);
    remove.hidden = true;
  });

  window.addEventListener('tico-avatar-image-loaded', event => {
    if (!profile || event.detail?.profileId !== profile.profileId || event.detail?.element !== preview) return;
    profile.hasPhoto = true;
    remove.hidden = false;
  });

  choose.addEventListener('click', () => input.click());
  input.addEventListener('change', async () => {
    const file = input.files?.[0];
    if (!file) return;
    try {
      const cropped = await window.TicoImageCropper.open(file);
      if (cropped) await upload(cropped);
      else input.value = '';
    } catch (error) {
      input.value = '';
      setFeedback(error.message || 'Não foi possível preparar a foto.', true);
    }
  });
  remove.addEventListener('click', () => void deletePhoto());
})();

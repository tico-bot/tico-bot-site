(() => {
  'use strict';

  const state = {
    api: null,
    profiles: [],
    matches: [],
    discovery: [],
    discoverySource: '',
    photoUrls: new Map(),
    reloadSequence: 0,
    photoEpoch: 0,
  };

  const $ = id => document.getElementById(id);
  let render = null;
  const { setFeedback, setBusy, notify } = window.TicoPPPUI || {};

  function clearPhotoUrls() {
    for (const url of state.photoUrls.values()) URL.revokeObjectURL(url);
    state.photoUrls.clear();
    state.photoEpoch += 1;
  }

  async function loadPhotoImages(profiles, { force = false } = {}) {
    const token = window.TicoPPPState.getSessionToken();
    const epoch = state.photoEpoch;
    const codes = [...new Set(profiles
      .filter(profile => ['custom', 'whatsapp'].includes(profile?.photoType))
      .map(profile => profile.code).filter(code => /^[A-Fa-f0-9]{8}$/.test(code)))];
    await Promise.allSettled(codes.map(async code => {
      let url = state.photoUrls.get(code);
      if (!url) {
        const blob = window.TicoInteligente?.loadPPPPhoto
          ? await window.TicoInteligente.loadPPPPhoto(code, { force })
          : await state.api.photo(code);
        if (epoch !== state.photoEpoch || token !== window.TicoPPPState.getSessionToken() || !blob) return;
        url = URL.createObjectURL(blob);
        state.photoUrls.set(code, url);
      }
      if (epoch !== state.photoEpoch || token !== window.TicoPPPState.getSessionToken()) return;
      document.querySelectorAll('img[data-profile-photo="' + code + '"]').forEach(image => {
        image.src = url;
        image.hidden = false;
      });
    }));
  }

  async function loadMatches() {
    const result = await state.api.matches();
    state.matches = Array.isArray(result.matches) ? result.matches : [];
    const stats = window.TicoInteligente?.cachePPPMatches?.(result);
    render.renderMatches(state);
    $('ppp-metric-matches').textContent = String(stats?.matches ?? state.matches.length);
  }

  async function loadDiscovery(code) {
    if (!code) {
      window.TicoPPPUI.closeDiscovery();
      notify('Crie seu perfil antes de iniciar a descoberta.', 'warning');
      return;
    }
    state.discoverySource = code;
    const button = $('ppp-discovery-load');
    setBusy(button, true, 'Buscando…');
    $('ppp-discovery-screen')?.setAttribute('aria-busy', 'true');
    notify('', '');
    try {
      const result = await state.api.discovery(code);
      state.discovery = Array.isArray(result.profiles) ? result.profiles : []; render.renderDiscovery(state);
      if (state.discovery.length) await loadPhotoImages([state.discovery[0]]);
    } catch (error) {
      render.renderDiscoveryMessage(error.message);
    } finally {
      $('ppp-discovery-screen')?.setAttribute('aria-busy', 'false');
      setBusy(button, false);
    }
  }
  async function handleCreateProfile(event) {
    event.preventDefault();
    const button = $('ppp-create-submit');
    setFeedback('ppp-create-feedback', '');
    let collected;
    try {
      collected = window.TicoPPPForm.collect('create', { creating: true });
    } catch (error) {
      setFeedback('ppp-create-feedback', error.message, 'error');
      return;
    }
    setBusy(button, true, 'Criando…');
    try {
      if (collected.photoFile) {
        const cropped = await window.TicoImageCropper.open(collected.photoFile);
        if (!cropped) {
          setFeedback('ppp-create-feedback', 'Recorte cancelado. Ajuste a foto para criar o perfil.', 'error');
          return;
        }
        collected.photoFile = cropped;
      }
      if (collected.photoType === 'custom') {
        if (!collected.photoFile) throw new Error('Escolha uma foto para concluir o cadastro.');
        collected.body.fotoTipo = 'custom';
        collected.body.image = await window.TicoPPPForm.imageToDataUrl(collected.photoFile);
      }
      await state.api.createProfile(collected.body);
      await reloadData();
      $('ppp-create-form').reset();
      notify('Seu perfil PPP foi criado e salvo com sucesso.', 'success');
    } catch (error) {
      await reloadData().catch(() => {});
      setFeedback('ppp-create-feedback', error.message, 'error');
      notify(error.message, 'error');
    } finally {
      setBusy(button, false);
    }
  }

  async function handleEditProfile(event) {
    event.preventDefault();
    const code = $('ppp-edit-code').value;
    const profile = state.profiles.find(item => item.code === code);
    if (!profile) return;
    let collected;
    try {
      collected = window.TicoPPPForm.collect('edit', {
        currentPhotoType: profile.photoType || 'whatsapp',
      });
    } catch (error) {
      setFeedback('ppp-edit-feedback', error.message, 'error');
      return;
    }

    const button = $('ppp-edit-submit');
    setFeedback('ppp-edit-feedback', '');
    setBusy(button, true, 'Salvando…');
    try {
      if (collected.photoFile) {
        const cropped = await window.TicoImageCropper.open(collected.photoFile);
        if (!cropped) {
          setFeedback('ppp-edit-feedback', 'Recorte cancelado. Ajuste a foto para salvar as alterações.', 'error');
          return;
        }
        collected.photoFile = cropped;
      }
      await state.api.updateProfile(code, collected.body);
      if (collected.photoFile) {
        const image = await window.TicoPPPForm.imageToDataUrl(collected.photoFile);
        await state.api.uploadPhoto(code, image);
      }
      await reloadData();
      const updated = state.profiles.find(item => item.code === code);
      if (updated) {
        render.openEditor(state, code);
        syncProfileFields('edit');
      }
      setFeedback('ppp-edit-feedback', 'Alterações salvas.', 'success');
    } catch (error) {
      setFeedback('ppp-edit-feedback', error.message, 'error');
    } finally {
      setBusy(button, false);
    }
  }

  async function handleProfileListClick(event) {
    const editButton = event.target.closest('[data-profile-edit]');
    if (editButton) {
      render.openEditor(state, editButton.dataset.profileEdit);
      syncProfileFields('edit');
      return;
    }
    const deleteButton = event.target.closest('[data-profile-delete]');
    if (!deleteButton) return;
    const code = deleteButton.dataset.profileDelete;
    if (!window.confirm('Excluir este perfil e os registos PPP associados? Esta ação não pode ser desfeita.')) return;
    setBusy(deleteButton, true, 'Excluindo…');
    try {
      await state.api.deleteProfile(code);
      if ($('ppp-edit-code').value === code) $('ppp-edit-card').hidden = true;
      await reloadData();
      notify('Perfil excluído e dados relacionados removidos.', 'success');
    } catch (error) {
      notify(error.message, 'error');
      setBusy(deleteButton, false);
    }
  }

  async function handleDiscoveryClick(event) {
    if (event.target.closest('[data-discovery-retry]')) { void loadDiscovery(state.discoverySource); return; }
    const button = event.target.closest('[data-ppp-choice]');
    if (!button) return;
    const choice = button.dataset.pppChoice;
    const targetCode = button.dataset.targetCode;
    const sourceCode = state.discoverySource;
    if (!sourceCode || !targetCode) return;
    setBusy(button, true, 'Registrando…');
    try {
      const result = await state.api.action({ sourceCode, targetCode, choice });
      if (result.match?.confirmed) {
        await window.TicoPPPMatchCelebration?.show?.(result.match.name);
        await loadMatches();
      } else {
        notify(choice === 'pega' ? 'Interesse registrado.' : choice === 'pensa' ? 'PENSO registrado.' : 'Perfil passado.', 'success');
      }
      state.discovery = state.discovery.filter(profile => profile.code !== targetCode);
      render.renderDiscovery(state);
      if (state.discovery.length) { await loadPhotoImages([state.discovery[0]]); if (result.match?.confirmed) $('ppp-discovery-list').querySelector('[data-ppp-choice]')?.focus(); }
      else await loadDiscovery(sourceCode);
    } catch (error) {
      render.renderDiscoveryMessage(error.message);
      setBusy(button, false);
    }
  }

  async function handleMatchClick(event) {
    const button = event.target.closest('[data-contact-code]');
    if (!button) return;
    const code = button.dataset.contactCode;
    if (!window.confirm('Solicitar o número deste Match? A API só o fornecerá se ambos forem adultos e tiverem autorizado a partilha.')) return;
    setBusy(button, true, 'Verificando…');
    const row = button.closest('[data-match-code]');
    const result = row?.querySelector('[data-contact-result]');
    try {
      const data = await state.api.contact(code);
      if (result) result.textContent = 'Contato autorizado: ' + (window.TicoPhoneDisplay.format(data.phone) || 'indisponível');
      button.hidden = true;
    } catch (error) {
      if (result) result.textContent = error.message;
      setBusy(button, false);
    }
  }

  async function handleBlock(event) {
    event.preventDefault();
    const code = $('ppp-block-code').value.trim().toUpperCase();
    const button = $('ppp-block-submit');
    setFeedback('ppp-block-feedback', '');
    setBusy(button, true, 'Bloqueando…');
    try {
      await state.api.block(code);
      $('ppp-block-form').reset();
      setFeedback('ppp-block-feedback', 'Perfil bloqueado na sua rede PPP.', 'success');
      await loadMatches();
    } catch (error) {
      setFeedback('ppp-block-feedback', error.message, 'error');
    } finally {
      setBusy(button, false);
    }
  }

  async function handleReport(event) {
    event.preventDefault();
    const body = {
      targetCode: $('ppp-report-code').value.trim().toUpperCase(),
      reason: $('ppp-report-reason').value.trim(),
    };
    const button = $('ppp-report-submit');
    setFeedback('ppp-report-feedback', '');
    setBusy(button, true, 'Enviando…');
    try {
      await state.api.report(body);
      $('ppp-report-form').reset();
      setFeedback('ppp-report-feedback', 'Denúncia registrada. O perfil também foi bloqueado.', 'success');
      await loadMatches();
    } catch (error) {
      setFeedback('ppp-report-feedback', error.message, 'error');
    } finally {
      setBusy(button, false);
    }
  }

  async function reloadData({ force = true } = {}) {
    const token = window.TicoPPPState.getSessionToken();
    const sequence = ++state.reloadSequence;
    const refresh = $('ppp-reload');
    setBusy(refresh, true, 'Atualizando…');
    notify('', '');
    try {
      const [homeResult, matchResult] = await Promise.allSettled([
        state.api.bootstrap({ force }),
        state.api.matches(),
      ]);
      if (sequence !== state.reloadSequence || token !== window.TicoPPPState.getSessionToken()) return;
      if (homeResult.status === 'rejected') {
        const error = homeResult.reason;
        render.renderSafetyState(null);
        $('ppp-overview-status').textContent = 'Não atualizado';
        notify(error.message, 'error', error.status === 401 || error.code === 'NO_SESSION');
        throw error;
      }

      const home = homeResult.value;
      state.profiles = Array.isArray(home.profiles) ? home.profiles : [];
      if (force) clearPhotoUrls();
      state.matches = matchResult.status === 'fulfilled' && Array.isArray(matchResult.value.matches)
        ? matchResult.value.matches : [];
      const stats = window.TicoInteligente?.cachePPPStats?.(home, matchResult.status === 'fulfilled' ? matchResult.value : null);
      render.renderSafetyState(home.safety);
      render.updateProfileSelectors(state);
      render.renderOverview(state);
      render.renderProfiles(state);
      render.renderMatches(state);
      await loadPhotoImages(state.profiles, { force });
      if (sequence !== state.reloadSequence || token !== window.TicoPPPState.getSessionToken()) return;
      $('ppp-metric-matches').textContent = matchResult.status === 'rejected' ? '—' : String(stats?.matches ?? state.matches.length);

      if (matchResult.status === 'rejected') {
        $('ppp-match-list').textContent = 'Não foi possível carregar os Matches. Utilize Atualizar.';
        notify('Seu perfil foi carregado, mas os Matches não puderam ser atualizados: ' + matchResult.reason.message, 'warning');
      }
    } finally {
      if (sequence === state.reloadSequence) setBusy(refresh, false);
    }
  }

  function syncProfileFields(prefix) {
    const form = window.TicoPPPForm;
    if (!form) return;
    form.syncAgeFields(prefix);
    form.syncGenderFields(prefix);
    form.syncPhotoFields(prefix);
  }

  function bindEvents() {
    for (const prefix of ['create', 'edit']) {
      $(`ppp-${prefix}-age`)?.addEventListener('input', () => syncProfileFields(prefix));
      $(`ppp-${prefix}-gender`)?.addEventListener('change', () => syncProfileFields(prefix));
      $(`ppp-${prefix}-photo-type`)?.addEventListener('change', () => syncProfileFields(prefix));
    }
    syncProfileFields('create');
    $('ppp-reload')?.addEventListener('click', () => reloadData({ force: true }).catch(() => {}));
    $('ppp-create-form')?.addEventListener('submit', handleCreateProfile);
    $('ppp-edit-form')?.addEventListener('submit', handleEditProfile);
    $('ppp-profile-list')?.addEventListener('click', handleProfileListClick);
    $('ppp-edit-cancel')?.addEventListener('click', () => { $('ppp-edit-card').hidden = true; });
    $('ppp-discovery-load')?.addEventListener('click', () => { window.TicoPPPUI.openDiscovery(); void loadDiscovery(state.profiles[0]?.code); });
    $('ppp-discovery-list')?.addEventListener('click', handleDiscoveryClick);
    $('ppp-match-list')?.addEventListener('click', handleMatchClick);
    $('ppp-matches-refresh')?.addEventListener('click', async event => {
      const button = event.currentTarget;
      setBusy(button, true, 'Atualizando…');
      try { await loadMatches(); } catch (error) { notify(error.message, 'error'); }
      finally { setBusy(button, false); }
    });
    $('ppp-block-form')?.addEventListener('submit', handleBlock);
    $('ppp-report-form')?.addEventListener('submit', handleReport);
  }

  window.addEventListener('pagehide', clearPhotoUrls, { once: true });

  async function iniciarPPP() {
    const stateApi = window.TicoPPPState;
    if (!stateApi || !window.TicoPPPUI || !window.TicoPPPRender || !window.TicoPPPForm) return;
    state.api = stateApi.api;
    render = window.TicoPPPRender;
    window.TicoPPPUI.init();
    bindEvents();

    if (stateApi.getSessionState() !== 'stored') {
      notify('Entre com sua conta do painel para acessar os perfis PPP.', 'warning', true);
      render.renderSafetyState(null);
      return;
    }

    const cachedPPP = window.TicoInteligente?.getPPPStats?.();
    if (cachedPPP) {
      $('ppp-metric-profiles').textContent = String(cachedPPP.profiles);
      $('ppp-metric-groups').textContent = cachedPPP.reach;
      $('ppp-metric-matches').textContent = String(cachedPPP.matches);
      $('ppp-metric-safety').textContent = cachedPPP.metrics?.ageBands?.value || cachedPPP.ageBands.join(' / ');
      // A confirmação das proteções só aparece após a leitura atual do servidor.
    }

    try {
      await reloadData({ force: false });
    } catch (error) {
      if (error.status === 401) return;
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', iniciarPPP, { once: true });
  } else {
    iniciarPPP();
  }
})();

(() => {
  'use strict';

  const $ = id => document.getElementById(id);
  const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[char]);

  const sexLabels = { masculino: 'Masculino', feminino: 'Feminino', intersexo: 'Intersexo' };
  const genderLabels = {
    homem: 'Homem', mulher: 'Mulher', 'nao-binario': 'Não-binário', agenero: 'Agênero',
  };
  const orientationLabels = {
    heterossexual: 'Heterossexual', homossexual: 'Homossexual', bissexual: 'Bissexual',
    pansexual: 'Pansexual', assexual: 'Assexual', demissexual: 'Demissexual',
    queer: 'Queer', outro: 'Outro',
  };
  const preferenceLabels = {
    todos: 'Todos os gêneros', homem: 'Homens', mulher: 'Mulheres',
    'nao-binario': 'Pessoas não-binárias', agenero: 'Pessoas agênero', outro: 'Outra identidade',
  };
  const photoLabels = {
    whatsapp: 'Foto do WhatsApp', custom: 'Foto personalizada', none: 'Sem foto',
  };

  function publicDetails(profile) {
    const details = [];
    if (profile.sex && sexLabels[profile.sex]) details.push('Sexo: ' + sexLabels[profile.sex]);
    if (profile.gender) {
      const gender = genderLabels[profile.gender] || (profile.gender === 'outro'
        ? 'Outro' + (profile.genderOther ? ' — ' + profile.genderOther : '')
        : '');
      if (gender) details.push('Gênero: ' + gender);
    }
    if (profile.orientation && orientationLabels[profile.orientation]) {
      details.push('Orientação: ' + orientationLabels[profile.orientation]);
    }
    if (photoLabels[profile.photoType]) details.push(photoLabels[profile.photoType]);
    return details;
  }

  function privateDetails(profile) {
    const details = publicDetails(profile);
    details.push('Preferência: ' + (preferenceLabels[profile.preferenceGender] || 'Todos os gêneros'));
    const min = Number.isInteger(profile.ageFilterMin) ? profile.ageFilterMin : null;
    const max = Number.isInteger(profile.ageFilterMax) ? profile.ageFilterMax : null;
    if (min !== null && max !== null) details.push('Busca: ' + min + '–' + max + ' anos');
    details.push('Contacto: ' + (profile.contactEnabled ? 'autorizado para Match' : 'não autorizado'));
    return details;
  }

  function updateProfileSelectors(state) {
    $('ppp-profile-count').textContent = state.profiles.length + (state.profiles.length === 1 ? ' perfil' : ' perfis');

    const hasProfile = state.profiles.length > 0;
    const createForm = $('ppp-create-form');
    const limitNotice = $('ppp-create-limit-notice');
    if (createForm) createForm.hidden = hasProfile;
    if (limitNotice) {
      limitNotice.hidden = !hasProfile;
      if (hasProfile) {
        const countText = state.profiles.length === 1
          ? 'Este número já possui um perfil PPP ativo.'
          : 'Foram encontrados ' + state.profiles.length + ' perfis ativos antigos associados a este número.';
        const nextStep = state.profiles.length === 1
          ? ' Use Editar para atualizar os dados, preferências ou foto do seu perfil.'
          : ' Revise os registros antigos e exclua os duplicados, mantendo apenas o perfil que deseja utilizar.';
        limitNotice.textContent = countText +
          ' O limite é de um único perfil por número de WhatsApp em toda a Rede PPP.' + nextStep;
      }
    }
  }

  function renderOverview(state) {
    const stats = window.TicoInteligente?.getPPPStats?.() || {};
    const personalArea = window.TicoInteligente?.getPPPPersonalArea?.() || {};
    const first = personalArea.profile || state.profiles[0];
    const profileArea = $('ppp-overview-profile');
    const groupsArea = $('ppp-overview-groups');
    const hasPhoto = first && (first.hasPhoto ?? ['custom', 'whatsapp'].includes(first.photoType));
    const details = first && (Array.isArray(first.details) ? first.details : publicDetails(first));
    const metrics = stats.metrics || {};
    const ageBandsLabel = metrics.ageBands?.value
      || (Array.isArray(stats.ageBands) ? stats.ageBands.join(' / ') : 'Indisponível');
    [
      ['profile', 'ppp-metric-profile-label', 'ppp-metric-profile-description'],
      ['reach', 'ppp-metric-reach-label', 'ppp-metric-reach-description'],
      ['matches', 'ppp-metric-matches-label', 'ppp-metric-matches-description'],
      ['ageBands', 'ppp-metric-age-bands-label', 'ppp-metric-age-bands-description'],
    ].forEach(([key, labelId, descriptionId]) => {
      const metric = metrics[key];
      if (!metric) return;
      const label = $(labelId), description = $(descriptionId);
      if (label) label.textContent = metric.label;
      if (description) description.textContent = metric.description;
    });

    $('ppp-metric-profiles').textContent = String(metrics.profile?.value ?? stats.profiles ?? (state.profiles.length ? 1 : 0));
    $('ppp-metric-groups').textContent = metrics.reach?.value || stats.reach || 'Indisponível';
    $('ppp-metric-matches').textContent = String(metrics.matches?.value ?? stats.matches ?? state.matches.length);
    $('ppp-metric-safety').textContent = ageBandsLabel;
    $('ppp-overview-status').textContent = personalArea.status || (first ? 'Perfil ativo' : 'Sem perfil');

    const section = $('ppp-overview-section');
    const title = $('ppp-overview-title');
    const privacy = $('ppp-overview-privacy');
    const admin = $('ppp-overview-admin-label');
    if (section) section.textContent = personalArea.section || 'ÁREA PESSOAL';
    if (title) title.textContent = personalArea.title || 'Seu espaço PPP';
    if (privacy) privacy.textContent = personalArea.privacyNote || 'Somente perfis associados à sua identidade autenticada.';
    if (admin) admin.textContent = personalArea.actionLabel || 'Administrar perfil';

    profileArea.innerHTML = first
      ? '<span class="ppp-avatar-placeholder"><svg class="tico-icon" viewBox="0 0 24 24" aria-hidden="true"><use href="' + window.TICO_SPRITE_URL + 'user-round"></use></svg>' +
        (hasPhoto
          ? '<img class="ppp-overview-avatar-image" data-profile-photo="' + escapeHtml(first.code) + '" alt="' + escapeHtml(first.photoAlt || ('Foto PPP de ' + first.name)) + '" hidden />'
          : '') + '</span>' +
        '<div><strong>' + escapeHtml(first.name) + '</strong><p>' + escapeHtml(first.age ?? '—') + ' anos · ' +
        escapeHtml(first.ageBand || 'Faixa a corrigir') + ' · ' + escapeHtml(first.type || 'Perfil') + '<br>Código: ' +
        escapeHtml(first.code || 'Indisponível') + '</p><small>' + escapeHtml(details.join(' · ')) + '</small></div>'
      : '<span class="ppp-avatar-placeholder">T</span><div><strong>Nenhum perfil ativo</strong><p>Crie seu perfil para participar de toda a Rede PPP.</p></div>';

    groupsArea.innerHTML = '<div class="ppp-overview-group"><span>Mesmo perfil em todos os grupos PPP</span><strong>' +
      escapeHtml(stats.reach || 'Indisponível') + '</strong></div>';
    $('ppp-overview-group-status').textContent = stats.safety?.profileScope === 'global'
      ? 'Perfil associado à identidade autenticada em toda a Rede PPP'
      : 'O alcance global ainda não foi confirmado pelo servidor';
  }

  function renderProfiles(state) {
    const list = $('ppp-profile-list');
    if (!state.profiles.length) {
      list.innerHTML = '<div class="ppp-empty-inline">Você ainda não possui um perfil PPP. Crie seu perfil acima.</div>';
      return;
    }
    list.innerHTML = state.profiles.map(profile =>
      '<article class="ppp-profile-row" data-profile-code="' + escapeHtml(profile.code) + '">' +
        '<div class="ppp-profile-photo-wrap">' +
          (['custom','whatsapp'].includes(profile.photoType)
            ? '<img class="ppp-profile-photo" data-profile-photo="' + escapeHtml(profile.code) + '" alt="Foto de ' + escapeHtml(profile.name) + '" hidden />'
            : '<span class="ppp-profile-photo-placeholder">PPP</span>') +
        '</div>' +
        '<div class="ppp-profile-row-main"><span class="ppp-profile-code">' + escapeHtml(profile.code) + '</span>' +
        '<strong>' + escapeHtml(profile.name) + '</strong><small>Perfil · ' +
        escapeHtml(profile.age) + ' anos · ' + escapeHtml(profile.ageBand || 'Faixa inconsistente') + '</small>' +
        (profile.bio ? '<p>' + escapeHtml(profile.bio) + '</p>' : '') +
        '<small>' + escapeHtml(privateDetails(profile).join(' · ')) + '</small></div>' +
        '<div class="ppp-row-actions"><button class="ppp-button ppp-button-secondary" type="button" data-profile-edit="' + escapeHtml(profile.code) + '">Editar</button>' +
        '<button class="ppp-button ppp-button-danger" type="button" data-profile-delete="' + escapeHtml(profile.code) + '">Excluir</button></div></article>'
    ).join('');
  }

  function openEditor(state, code) {
    const profile = state.profiles.find(item => item.code === code);
    if (!profile) return false;
    $('ppp-edit-card').hidden = false;
    $('ppp-edit-code').value = profile.code;
    $('ppp-edit-name').value = profile.name || '';
    $('ppp-edit-age').value = profile.age || '';
    $('ppp-edit-bio').value = profile.bio || '';
    $('ppp-edit-sex').value = profile.sex || '';
    $('ppp-edit-gender').value = profile.gender || '';
    $('ppp-edit-gender-other').value = profile.genderOther || '';
    $('ppp-edit-preference').value = profile.preferenceGender || 'todos';
    $('ppp-edit-age-min').value = profile.ageFilterMin ?? '';
    $('ppp-edit-age-max').value = profile.ageFilterMax ?? '';
    $('ppp-edit-orientation').value = profile.orientation || '';
    $('ppp-edit-contact').checked = profile.ageBand === '18+' && profile.contactEnabled === true;
    $('ppp-edit-contact').disabled = profile.ageBand !== '18+';
    $('ppp-edit-photo-type').value = photoLabels[profile.photoType] ? profile.photoType : 'whatsapp';
    $('ppp-edit-photo-status').textContent = 'Atual: ' + (photoLabels[profile.photoType] || 'Foto do WhatsApp');
    $('ppp-edit-band').textContent = profile.ageBand || 'Faixa inconsistente';
    $('ppp-edit-adult-fields').hidden = profile.ageBand !== '18+';
    $('ppp-edit-gender-other-wrap').hidden = profile.gender !== 'outro';
    $('ppp-edit-photo-file-wrap').hidden = profile.photoType !== 'custom';
    $('ppp-edit-card').scrollIntoView({ behavior: 'smooth', block: 'start' });
    $('ppp-edit-name').focus({ preventScroll: true });
    return true;
  }

  function renderDiscovery(state) {
    const list = $('ppp-discovery-list');
    const count = $('ppp-discovery-count');
    const profile = state.discovery[0];
    if (count) count.textContent = state.discovery.length
      ? state.discovery.length + (state.discovery.length === 1 ? ' perfil disponível' : ' perfis disponíveis')
      : 'Fim da busca';
    if (!profile) {
      list.innerHTML = '<div class="ppp-discovery-empty"><span class="ppp-discovery-empty-icon" aria-hidden="true">✓</span><strong>Você viu todos os perfis disponíveis.</strong><p>Não há novos perfis compatíveis para mostrar agora. Volte ao PPP e tente novamente mais tarde.</p><button class="ppp-button ppp-button-secondary" type="button" data-discovery-close>Voltar ao PPP</button></div>';
      return;
    }
    list.innerHTML =
      '<article class="ppp-discovery-card"><div class="ppp-discovery-card-top">' +
      '<span class="ppp-section-kicker">PERFIL PARA CONHECER</span>' +
      '<span class="ppp-chip">' + escapeHtml(profile.ageBand) + '</span></div>' +
      '<div class="ppp-discovery-photo-wrap">' +
      (profile.photoType === 'custom'
        ? '<img class="ppp-discovery-photo" data-profile-photo="' + escapeHtml(profile.code) + '" alt="Foto de ' + escapeHtml(profile.name) + '" hidden />'
        : '<div class="ppp-discovery-photo-placeholder" aria-hidden="true"><span>' + escapeHtml(String(profile.name || '?').trim().charAt(0).toUpperCase()) + '</span></div>') +
      '</div><div class="ppp-discovery-identity"><h2>' + escapeHtml(profile.name) + '</h2><p class="ppp-discovery-age">' + escapeHtml(profile.age) +
      ' anos · idade autodeclarada</p><p class="ppp-discovery-bio">' + escapeHtml(profile.bio || 'Sem apresentação.') +
      '</p><small class="ppp-profile-details">' + escapeHtml(publicDetails(profile).join(' · ')) + '</small></div>' +
      '<div class="ppp-discovery-actions"><button class="ppp-button" type="button" data-ppp-choice="pega" data-target-code="' +
      escapeHtml(profile.code) + '">PEGO</button><button class="ppp-button ppp-button-secondary" type="button" data-ppp-choice="pensa" data-target-code="' +
      escapeHtml(profile.code) + '">PENSO</button><button class="ppp-button ppp-button-secondary" type="button" data-ppp-choice="passa" data-target-code="' +
      escapeHtml(profile.code) + '">PASSO</button></div></article>';
  }

  function renderDiscoveryMessage(message) {
    const list = $('ppp-discovery-list');
    const count = $('ppp-discovery-count');
    if (count) count.textContent = 'Busca indisponível';
    if (list) list.innerHTML = '<div class="ppp-discovery-empty ppp-discovery-error" role="alert">' +
      '<span class="ppp-discovery-empty-icon" aria-hidden="true">!</span>' +
      '<strong>Não foi possível carregar os perfis.</strong><p>' +
      escapeHtml(message || 'A rede PPP está temporariamente indisponível. Tente novamente em instantes.') +
      '</p><div class="ppp-discovery-empty-actions">' +
      '<button class="ppp-button" type="button" data-discovery-retry>Tentar novamente</button>' +
      '<button class="ppp-button ppp-button-secondary" type="button" data-discovery-close>Voltar ao PPP</button>' +
      '</div></div>';
  }

  function renderMatches(state) {
    const list = $('ppp-match-list');
    if (!state.matches.length) {
      list.innerHTML = '<div class="ppp-empty-inline">Você ainda não possui Matches ativos na Rede PPP. Continue participando da descoberta global.</div>';
      return;
    }
    list.innerHTML = state.matches.map(match => {
      const identifier = match.username
        ? 'u=' + encodeURIComponent(match.username)
        : (match.profileId ? 'id=' + encodeURIComponent(match.profileId) : '');
      const profileHref = identifier ? 'usuario.html?' + identifier : '';
      const handle = match.username ? '@' + match.username : 'Arroba não cadastrado';
      return '<article class="ppp-match-row" data-match-code="' + escapeHtml(match.code) + '">' +
        '<span class="ppp-match-mark" aria-hidden="true">💘</span><div class="ppp-match-content"><strong>' +
        escapeHtml(match.name) + '</strong><small>' + escapeHtml(match.age) + ' anos · código ' +
        escapeHtml(match.code) + '</small><span class="ppp-match-handle">' + escapeHtml(handle) + '</span>' +
        (profileHref
          ? '<a class="ppp-match-profile-link" href="' + escapeHtml(profileHref) + '">Conhecer perfil completo</a>'
          : '<span class="ppp-match-profile-unavailable">Perfil social não disponível</span>') +
        '<p>' + escapeHtml(match.bio || 'Sem apresentação.') + '</p>' +
        '<span class="ppp-inline-feedback" data-contact-result></span></div>' +
        (match.contactAvailable ? '<button class="ppp-button ppp-button-secondary" type="button" data-contact-code="' +
          escapeHtml(match.code) + '">Ver telefone</button>' :
          '<span class="ppp-chip">Telefone não autorizado pelos dois perfis</span>') +
      '</article>';
    }).join('');
  }

  function renderSafetyState(safety) {
    const banner = $('ppp-safety-banner');
    const description = $('ppp-safety-description');
    const badge = $('ppp-safety-state');
    const title = $('ppp-safety-title');
    const safe = safety?.ageIsSelfDeclared === true
      && Array.isArray(safety?.ageBands)
      && safety.ageBands.includes('13-17')
      && safety.ageBands.includes('18+')
      && safety.adultFieldsRestricted === true
      && (safety.contactRequiresMutualConsent === true || safety.contactRequiresMutualAdultMatch === true)
      && safety.universalProfile === true
      && safety.profileScope === 'global';
    description.textContent = safe
      ? 'O servidor confirma a separação das faixas 13-17 e 18+, a restrição dos campos adultos e as regras de consentimento. A idade é autodeclarada, não verificada pelo Tico.'
      : 'Não foi possível confirmar todas as regras de segurança do perfil. Atualize os dados antes de continuar.';
    if (title) title.textContent = safe ? 'Regras de segurança confirmadas' : 'Segurança do PPP';
    badge.textContent = safe ? 'Regras confirmadas' : 'Verificação pendente';
    banner.dataset.state = safe ? 'ready' : 'warning';
  }

  window.TicoPPPRender = Object.freeze({
    updateProfileSelectors,
    renderOverview,
    renderProfiles,
    openEditor,
    renderDiscovery,
    renderDiscoveryMessage,
    renderMatches,
    renderSafetyState,
  });
})();

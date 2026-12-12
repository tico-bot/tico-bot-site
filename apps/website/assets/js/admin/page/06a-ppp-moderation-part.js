    /* ===== CENTRAL DE AVERIGUAÇÃO PPP ===== */
    (() => {
      const root = $('aba-ppp');
      if (!root) return;

      let view = 'reports';
      let records = [];
      let selected = null;
      let loading = false;
      let searchTimer = null;
      let photoObjectUrl = null;
      let photoRequestVersion = 0;

      const el = id => $(id);
      const escape = value => escapeHtml(value ?? '');
      const formatDate = value => {
        if (!value) return 'Data não disponível';
        const date = new Date(value);
        return Number.isNaN(date.getTime())
          ? 'Data não disponível'
          : date.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
      };
      const labelStatus = status => ({
        pendente: 'Pendente',
        analisada: 'Analisada',
        descartada: 'Descartada',
      }[status] || 'Sem estado');
      const request = async (path, options = {}) => {
        const response = await fetch(API + path, {
          ...options,
          headers: { ...adminHeaders(), ...(options.headers || {}) },
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || 'Não foi possível consultar a Rede PPP.');
        return data;
      };

      function feedback(message, error = false) {
        const state = el('ppp-admin-list-state');
        state.textContent = message;
        state.dataset.state = error ? 'error' : '';
      }

      function atualizarResumo() {
        return request('/admin/ppp/summary').then(data => {
          el('ppp-admin-stat-total').textContent = formatNum(data.profilesTotal);
          el('ppp-admin-stat-active').textContent = formatNum(data.profilesActive);
          el('ppp-admin-stat-blocked').textContent = formatNum(data.profilesBlocked);
          el('ppp-admin-stat-pending').textContent = formatNum(data.reportsPending);
        });
      }

      function renderLista() {
        const list = el('ppp-admin-list');
        const term = el('ppp-admin-search').value.trim().toLocaleLowerCase('pt-BR');
        const visible = view === 'reports'
          ? records.filter(item => !term || [
              item.profileCode, item.profile?.name, item.reason,
            ].some(value => String(value || '').toLocaleLowerCase('pt-BR').includes(term)))
          : records.filter(item => !term || [
              item.code, item.name, item.bio,
            ].some(value => String(value || '').toLocaleLowerCase('pt-BR').includes(term)));

        el('ppp-admin-list-count').textContent = String(visible.length);
        if (!visible.length) {
          list.innerHTML = '';
          feedback(term ? 'Nenhum registro corresponde à pesquisa.' :
            (view === 'reports' ? 'Não há denúncias neste filtro.' : 'Não há perfis neste filtro.'));
          return;
        }
        feedback('');
        list.innerHTML = visible.map(item => {
          if (view === 'reports') {
            const active = item.profile?.active;
            return `
              <button type="button" class="ppp-admin-record ${selected?.report?.id === item.id ? 'is-selected' : ''}"
                data-ppp-report="${escape(item.id)}">
                <span class="ppp-admin-record-top">
                  <strong>${escape(item.profile?.name || 'Perfil não encontrado')}</strong>
                  <span class="ppp-admin-status ppp-admin-status--${escape(item.status)}">${labelStatus(item.status)}</span>
                </span>
                <span class="ppp-admin-record-meta">Código ${escape(item.profileCode)} · ${item.profile?.age ? escape(item.profile.age) + ' anos' : 'idade não disponível'}</span>
                <span class="ppp-admin-record-reason">${escape(item.reason)}</span>
                <span class="ppp-admin-record-date">${formatDate(item.createdAt)} · Perfil ${active ? 'ativo' : 'indisponível'}</span>
              </button>`;
          }
          return `
            <button type="button" class="ppp-admin-record ${selected?.profile?.code === item.code ? 'is-selected' : ''}"
              data-ppp-profile="${escape(item.code)}">
              <span class="ppp-admin-record-top">
                <strong>${escape(item.name)}</strong>
                <span class="ppp-admin-status ${item.active ? 'ppp-admin-status--active' : 'ppp-admin-status--blocked'}">${item.active ? 'Ativo' : 'Bloqueado'}</span>
              </span>
              <span class="ppp-admin-record-meta">Código ${escape(item.code)} · ${item.age} anos · ${escape(item.ageBand || 'faixa não informada')}</span>
              <span class="ppp-admin-record-reason">${escape(item.bio || 'Este perfil não possui biografia.')}</span>
              <span class="ppp-admin-record-date">Atualizado em ${formatDate(item.updatedAt || item.createdAt)}</span>
            </button>`;
        }).join('');
      }

      function renderHistorico(reports = []) {
        if (!reports.length) return '<p class="ppp-admin-muted">Nenhuma denúncia registrada para este perfil.</p>';
        return `<div class="ppp-admin-history">${reports.map(report => `
          <article class="ppp-admin-history-item">
            <div><span class="ppp-admin-status ppp-admin-status--${escape(report.status)}">${labelStatus(report.status)}</span>
              <time>${formatDate(report.createdAt)}</time></div>
            <p>${escape(report.reason)}</p>
          </article>`).join('')}</div>`;
      }

      function limparFotoAnterior() {
        photoRequestVersion += 1;
        if (photoObjectUrl) URL.revokeObjectURL(photoObjectUrl);
        photoObjectUrl = null;
      }

      async function carregarFotoPerfil(code, photoType) {
        const frame = el('ppp-admin-photo-frame');
        if (!frame) return;
        limparFotoAnterior();
        frame.textContent = photoType === 'none' ? 'Este perfil está sem foto.' : 'Carregando foto…';
        if (photoType === 'none') return;

        const requestVersion = photoRequestVersion;
        try {
          const response = await fetch(
            API + '/admin/ppp/profiles/' + encodeURIComponent(code) + '/photo',
            { headers: adminHeaders(), cache: 'no-store' }
          );
          if (!response.ok) {
            const data = await response.json().catch(() => ({}));
            throw new Error(data.error || 'Foto indisponível.');
          }
          const blob = await response.blob();
          if (!blob.type.startsWith('image/') || !blob.size || blob.size > 360 * 1024) {
            throw new Error('A imagem recebida não é válida.');
          }
          const objectUrl = URL.createObjectURL(blob);
          if (requestVersion !== photoRequestVersion || selected?.profile?.code !== code) {
            URL.revokeObjectURL(objectUrl);
            return;
          }
          photoObjectUrl = objectUrl;
          const image = document.createElement('img');
          image.src = objectUrl;
          image.alt = 'Foto utilizada no perfil PPP de ' + code;
          image.decoding = 'async';
          frame.replaceChildren(image);
        } catch (error) {
          if (requestVersion !== photoRequestVersion || selected?.profile?.code !== code) return;
          frame.textContent = error.message || 'Não foi possível carregar a foto.';
        }
      }

      function renderProfile(profile, reports = [], report = null) {
        const details = [
          ['Código PPP', profile.code],
          ['Idade', profile.age ? profile.age + ' anos' : '—'],
          ['Faixa etária', profile.ageBand || '—'],
          ['Sexo', profile.sex || 'Não informado'],
          ['Gênero', profile.genderOther || profile.gender || 'Não informado'],
          ['Orientação', profile.orientation || 'Não informada'],
          ['Preferência', profile.preference || '—'],
          ['Faixa de busca', profile.ageSearchMin || profile.ageSearchMax
            ? (profile.ageSearchMin || '—') + ' a ' + (profile.ageSearchMax || '—') + ' anos' : 'Não definida'],
          ['Partilha de contacto', profile.contactAllowed ? 'Permitida após Match elegível' : 'Desativada'],
          ['Foto', profile.photoType || '—'],
          ['Criado em', formatDate(profile.createdAt)],
        ];
        el('ppp-admin-detail').innerHTML = `
          <div class="ppp-admin-detail-header">
            <div><span class="ppp-admin-eyebrow">${report ? 'DENÚNCIA EM ANÁLISE' : 'PERFIL PPP'}</span>
              <h3>${escape(profile.name)}</h3>
              <span class="ppp-admin-record-meta">Código ${escape(profile.code)}</span></div>
            <span class="ppp-admin-status ${profile.active ? 'ppp-admin-status--active' : 'ppp-admin-status--blocked'}">${profile.active ? 'Ativo' : 'Bloqueado'}</span>
          </div>
          <section class="ppp-admin-photo-panel">
            <div class="ppp-admin-photo-frame" id="ppp-admin-photo-frame" aria-live="polite">Carregando foto…</div>
            <div class="ppp-admin-photo-copy">
              <h4>Foto utilizada no PPP</h4>
              <p>${profile.photoType === 'custom' ? 'Imagem personalizada enviada pelo usuário.' :
                profile.photoType === 'whatsapp' ? 'Imagem de perfil vinculada ao WhatsApp.' :
                  'O usuário optou por não utilizar foto.'}</p>
            </div>
          </section>
          <section class="ppp-admin-detail-section">
            <h4>Apresentação</h4><p class="ppp-admin-bio">${escape(profile.bio || 'Sem biografia.')}</p>
          </section>
          <section class="ppp-admin-detail-section">
            <h4>Dados do perfil</h4>
            <dl class="ppp-admin-detail-grid">${details.map(([label, value]) => `<div><dt>${escape(label)}</dt><dd>${escape(value)}</dd></div>`).join('')}</dl>
          </section>
          ${report ? `
            <section class="ppp-admin-detail-section ppp-admin-current-report">
              <h4>Denúncia selecionada</h4>
              <p>${escape(report.reason)}</p>
              <div class="ppp-admin-report-meta">Origem: ${report.source === 'admin' ? 'Administrativa' : 'Usuário'} · ${formatDate(report.createdAt)}</div>
            </section>` : ''}
          <section class="ppp-admin-detail-section">
            <h4>Histórico de denúncias</h4>${renderHistorico(reports)}
          </section>
          <div class="ppp-admin-detail-actions">
            ${report?.status === 'pendente' ? `
              <button type="button" class="ppp-admin-action ppp-admin-action--soft" data-ppp-action="analisada">Marcar como analisada</button>
              <button type="button" class="ppp-admin-action ppp-admin-action--muted" data-ppp-action="descartada">Descartar denúncia</button>` : ''}
            ${profile.active ? '<button type="button" class="ppp-admin-action ppp-admin-action--danger" data-ppp-action="block">Bloquear perfil PPP</button>' : ''}
          </div>`;
        carregarFotoPerfil(profile.code, profile.photoType);
      }

      async function abrirRegistro(kind, key) {
        limparFotoAnterior();
        selected = null;
        try {
          feedback('Carregando detalhes…');
          if (kind === 'report') {
            const report = records.find(item => item.id === key);
            if (!report) return;
            const data = await request('/admin/ppp/profiles/' + encodeURIComponent(report.profileCode));
            selected = { report, profile: data.profile, reports: data.reports || [] };
            renderProfile(selected.profile, selected.reports, report);
          } else {
            const data = await request('/admin/ppp/profiles/' + encodeURIComponent(key));
            selected = { profile: data.profile, reports: data.reports || [] };
            renderProfile(selected.profile, selected.reports);
          }
          renderLista();
          feedback('');
        } catch (error) {
          selected = null;
          el('ppp-admin-detail').innerHTML = '<div class="ppp-admin-detail-empty"><h3>Não foi possível abrir o registro</h3><p>' + escape(error.message) + '</p></div>';
          feedback(error.message, true);
        }
      }

      async function carregarLista() {
        if (loading) return;
        loading = true;
        el('ppp-admin-list').innerHTML = '';
        feedback('Consultando o MongoDB…');
        try {
          const query = view === 'reports'
            ? '?status=' + encodeURIComponent(el('ppp-admin-report-filter').value) + '&limit=100'
            : '?status=' + encodeURIComponent(el('ppp-admin-profile-filter').value) + '&q=' + encodeURIComponent(el('ppp-admin-search').value.trim()) + '&limit=200';
          const data = await request('/admin/ppp/' + (view === 'reports' ? 'reports' : 'profiles') + query);
          records = view === 'reports' ? (data.reports || []) : (data.profiles || []);
          el('ppp-admin-list-title').textContent = view === 'reports' ? 'Denúncias recebidas' : 'Perfis cadastrados';
          renderLista();
        } catch (error) {
          feedback(error.message || 'Falha ao carregar registros PPP.', true);
        } finally {
          loading = false;
        }
      }

      async function carregarModeracaoPPP() {
        try {
          await Promise.all([atualizarResumo(), carregarLista()]);
        } catch (error) {
          feedback(error.message || 'Não foi possível conectar à central PPP.', true);
        }
      }

      function trocarView(next) {
        if (!['reports', 'profiles'].includes(next) || view === next) return;
        limparFotoAnterior();
        view = next;
        selected = null;
        document.querySelectorAll('[data-ppp-view]').forEach(button => {
          const active = button.dataset.pppView === view;
          button.classList.toggle('is-active', active);
          button.setAttribute('aria-selected', String(active));
        });
        el('ppp-admin-report-filter-wrap').classList.toggle('hidden', view !== 'reports');
        el('ppp-admin-profile-filter-wrap').classList.toggle('hidden', view !== 'profiles');
        el('ppp-admin-search').value = '';
        el('ppp-admin-detail').innerHTML = '<div class="ppp-admin-detail-empty"><span class="ppp-admin-detail-mark">PPP</span><h3>Selecione um registro</h3><p>Os detalhes do perfil e o histórico de denúncias aparecerão aqui para análise.</p></div>';
        carregarLista();
      }

      async function alterarEstadoDenuncia(status) {
        const report = selected?.report;
        if (!report) return;
        const labels = { analisada: 'marcar esta denúncia como analisada', descartada: 'descartar esta denúncia' };
        abrirModal('Confirmar moderação', 'Deseja ' + labels[status] + '? Esta ação ficará registada no histórico.', async () => {
          try {
            await request('/admin/ppp/reports/' + encodeURIComponent(report.id) + '/status', {
              method: 'PATCH',
              body: JSON.stringify({ status }),
            });
            toast('Denúncia atualizada.');
            await carregarModeracaoPPP();
            await abrirRegistro('report', report.id);
          } catch (error) {
            toast(error.message || 'Não foi possível atualizar a denúncia.', 'erro');
          }
        });
      }

      function bloquearPerfilSelecionado() {
        const profile = selected?.profile;
        if (!profile?.code || !profile.active) return;
        abrirModal('Bloquear perfil PPP', 'O perfil ' + profile.code + ' será desativado e os Matches associados serão encerrados. A conta do WhatsApp não será banida. Deseja continuar?', async () => {
          try {
            const result = await request('/admin/ppp/profiles/' + encodeURIComponent(profile.code) + '/block', {
              method: 'POST',
              body: JSON.stringify({}),
            });
            toast(result.message || 'Perfil PPP bloqueado.');
            selected = null;
            await carregarModeracaoPPP();
            await abrirRegistro('profile', profile.code);
          } catch (error) {
            toast(error.message || 'Não foi possível bloquear o perfil.', 'erro');
          }
        });
      }

      root.querySelectorAll('[data-ppp-view]').forEach(button =>
        button.addEventListener('click', () => trocarView(button.dataset.pppView)));
      el('ppp-admin-report-filter').addEventListener('change', () => { selected = null; carregarLista(); });
      el('ppp-admin-profile-filter').addEventListener('change', () => { selected = null; carregarLista(); });
      el('ppp-admin-search').addEventListener('input', () => {
        clearTimeout(searchTimer);
        searchTimer = setTimeout(() => view === 'profiles' ? carregarLista() : renderLista(), 220);
      });
      el('ppp-admin-refresh').addEventListener('click', carregarModeracaoPPP);
      el('ppp-admin-list').addEventListener('click', event => {
        const report = event.target.closest('[data-ppp-report]');
        const profile = event.target.closest('[data-ppp-profile]');
        if (report) abrirRegistro('report', report.dataset.pppReport);
        if (profile) abrirRegistro('profile', profile.dataset.pppProfile);
      });
      el('ppp-admin-detail').addEventListener('click', event => {
        const action = event.target.closest('[data-ppp-action]')?.dataset.pppAction;
        if (action === 'analisada' || action === 'descartada') alterarEstadoDenuncia(action);
        if (action === 'block') bloquearPerfilSelecionado();
      });

      window.carregarModeracaoPPP = carregarModeracaoPPP;
    })();

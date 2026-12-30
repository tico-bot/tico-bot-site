    // A API base é escolhida centralmente entre Render e o backend local unificado.
    const API = window.TICO_API_BASE || 'https://tico-bot-ks6e.onrender.com/api';
    let profileInitSequence = 0, renderedProfile = null, renderedToken = null;

    const $    = id => document.getElementById(id);
    let ownProfilePublicUrl = '';
    const show = id => $(id).classList.remove('hidden');
    const hide = id => $(id).classList.add('hidden');

    function iniciais(nome) {
      if (!nome || typeof nome !== 'string') return '??';
      const limpo = nome.trim().replace(/[^\p{L}\s]/gu, '').trim();
      if (!limpo) return nome.slice(0, 2).toUpperCase();
      const partes = limpo.split(/\s+/);
      return partes.length >= 2
        ? (partes[0][0] + partes[partes.length - 1][0]).toUpperCase()
        : limpo.slice(0, 2).toUpperCase();
    }

    function corAvatar() {
      return {
        bg: 'rgba(255,255,255,.08)',
        border: '#555555',
        text: '#ffffff',
        glow: 'rgba(255,255,255,.12)',
      };
    }

    function fmtNum(n) {
      const valor = Number(n);
      if (!Number.isFinite(valor)) return '0';
      const absoluto = Math.abs(valor);
      const compactar = (divisor, sufixo) =>
        `${(valor / divisor).toFixed(1).replace(/\.0$/, '')}${sufixo}`;
      if (absoluto >= 1e9) return compactar(1e9, 'B');
      if (absoluto >= 1e6) return compactar(1e6, 'M');
      if (absoluto >= 1e3) return compactar(1e3, 'k');
      return valor.toLocaleString('pt-BR', { maximumFractionDigits: 1 });
    }

    function fmtData(iso) {
      if (!iso) return null;

      // Datas sem horário são datas de calendário: não devem voltar um dia por fuso UTC.
      if (typeof iso === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(iso)) {
        const [ano, mes, dia] = iso.split('-').map(Number);
        const dataCalendario = new Date(ano, mes - 1, dia);
        if (dataCalendario.getFullYear() !== ano || dataCalendario.getMonth() !== mes - 1 || dataCalendario.getDate() !== dia) {
          return null;
        }
        return dataCalendario.toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' });
      }

      const data = new Date(iso);
      if (Number.isNaN(data.getTime())) return null;
      return data.toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' });
    }

    function escapeHtml(str) {
      return String(str ?? '').replace(/[&<>"']/g, c => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
      }[c]));
    }

    let chartXP        = null;
    let chartAtividade = null;
    let currentProfileAvatar = { profileId: '', name: 'U', version: null };

    const CHART_FONT = { family: "'Inter', sans-serif", size: 11 };
    const CHART_GRID = '#303030';
    const CHART_TICK = '#a3a3a3';

    function renderChartXP(xpHistory) {
      if (chartXP) { chartXP.destroy(); chartXP = null; }
      const canvas = $('chart-xp');
      if (!canvas || typeof Chart === 'undefined') return;

      const historico = xpHistory && typeof xpHistory === 'object' && !Array.isArray(xpHistory)
        ? xpHistory
        : {};
      const hoje   = new Date();
      hoje.setUTCHours(0, 0, 0, 0);
      const labels = [];
      const dados  = [];
      const nomesMes = ['jan','fev','mar','abr','mai','jun','jul','ago','set','out','nov','dez'];
      for (let i = 29; i >= 0; i--) {
        const d = new Date(hoje);
        d.setUTCDate(d.getUTCDate() - i);
        const chave = d.toISOString().slice(0, 10);
        labels.push(`${d.getUTCDate()} ${nomesMes[d.getUTCMonth()]}`);
        const valor = Number(historico[chave] ?? 0);
        dados.push(Number.isFinite(valor) && valor > 0 ? Math.round(valor) : 0);
      }
      chartXP = new Chart($('chart-xp').getContext('2d'), {
        type: 'line',
        data: {
          labels,
          datasets: [{
            label: 'XP ganho',
            data: dados,
            borderColor: '#f5f5f5',
            backgroundColor: ctx => {
              const g = ctx.chart.ctx.createLinearGradient(0, 0, 0, 220);
              g.addColorStop(0, 'rgba(255,255,255,0.16)');
              g.addColorStop(1, 'rgba(255,255,255,0)');
              return g;
            },
            pointBackgroundColor: '#f5f5f5',
            pointBorderColor: '#111111',
            pointBorderWidth: 2,
            pointRadius: 3.5,
            pointHoverRadius: 6,
            tension: 0.45,
            fill: true,
            borderWidth: 2,
          }],
        },
        options: {
          responsive: true,
          animation: { duration: 900, easing: 'easeOutQuart' },
          plugins: {
            legend: { display: false },
            tooltip: {
              backgroundColor: '#171717',
              borderColor: '#f5f5f5',
              borderWidth: 1,
              titleColor: '#e8eaf0',
              bodyColor: '#f5f5f5',
              padding: 10,
              callbacks: { label: ctx => ` ${fmtNum(ctx.raw)} XP` },
            },
          },
          scales: {
            x: { ticks: { color: CHART_TICK, font: CHART_FONT, maxTicksLimit: 8 }, grid: { color: CHART_GRID } },
            y: { ticks: { color: CHART_TICK, font: CHART_FONT }, grid: { color: CHART_GRID }, beginAtZero: true },
          },
        },
      });
    }

    function renderChartAtividade(atividadeSemanal) {
      if (chartAtividade) { chartAtividade.destroy(); chartAtividade = null; }
      const canvas = $('chart-atividade');
      if (!canvas || typeof Chart === 'undefined') return;
      const dias = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
      const origem = Array.isArray(atividadeSemanal) ? atividadeSemanal : [];
      const dados = Array.from({ length: 7 }, (_, i) => {
        const valor = Number(origem[i] ?? 0);
        return Number.isFinite(valor) && valor > 0 ? valor : 0;
      });
      chartAtividade = new Chart(canvas.getContext('2d'), {
        type: 'bar',
        data: {
          labels: dias,
          datasets: [{
            label: 'Mensagens',
            data: dados,
            backgroundColor: ctx => {
              const g = ctx.chart.ctx.createLinearGradient(0, 0, 0, 160);
              g.addColorStop(0, 'rgba(255,255,255,0.14)');
              g.addColorStop(1, 'rgba(255,255,255,0.025)');
              return g;
            },
            borderColor: '#d4d4d4',
            borderWidth: 2,
            borderRadius: 8,
            borderSkipped: false,
          }],
        },
        options: {
          responsive: true,
          animation: { duration: 900, easing: 'easeOutQuart' },
          plugins: {
            legend: { display: false },
            tooltip: {
              backgroundColor: '#171717',
              borderColor: '#d4d4d4',
              borderWidth: 1,
              titleColor: '#e8eaf0',
              bodyColor: '#d4d4d4',
              padding: 10,
              callbacks: { label: ctx => ` ${fmtNum(ctx.raw)} msgs` },
            },
          },
          scales: {
            x: { ticks: { color: CHART_TICK, font: CHART_FONT }, grid: { display: false } },
            y: { ticks: { color: CHART_TICK, font: CHART_FONT }, grid: { color: CHART_GRID }, beginAtZero: true },
          },
        },
      });
    }

    function renderRelacionamento(u) {
      const container = $('rel-conteudo');
      const cas = u.casamento || {};

      if (!u.casadoCom && !cas.ativo) {
        container.innerHTML = `
          <div class="rel-vazio">
            💔 Você ainda não tem um relacionamento no bot.<br/>
            Use <strong>!casar @pessoa</strong> ou <strong>!namorar @pessoa</strong> em um grupo!
          </div>`;
        return;
      }

      const tipoEmoji = (cas.tipo || u.casadoTipo) === 'casamento' ? '💍' : '💕';
      const tipoLabel = (cas.tipo || u.casadoTipo) === 'casamento' ? 'Casado(a) com' : 'Namorando com';
      const nomeParceiro = cas.nomeParceiro || u.nomeParceiro || (cas.idWhatsApp || u.casadoCom || '').split('@')[0] || 'Parceiro(a)';
      const telParceiro = window.TicoPhoneDisplay.format(cas.telefoneParceiro);

      const desdeData = fmtData(cas.desde || u.casadoDesde);
      const duracao = cas.duracao ? `${cas.duracao} de união` : '';
      const nomeGrupo = cas.nomeGrupo ? `📍 Unídos no grupo <strong>${escapeHtml(cas.nomeGrupo)}</strong>` : '';

      container.innerHTML = `
        <div class="rel-card">
          <div class="rel-ring-icon">${tipoEmoji}</div>
          <div class="rel-info">
            <div class="rel-nome">${escapeHtml(nomeParceiro)} ${telParceiro ? `<span class="rel-tel">(${escapeHtml(telParceiro)})</span>` : ''}</div>
            <div class="rel-tipo">${tipoLabel}</div>
            <div class="rel-meta">
              ${desdeData ? `<span>📅 Desde ${desdeData}</span>` : ''}
              ${duracao ? `<span class="rel-badge-duracao">⏳ ${escapeHtml(duracao)}</span>` : ''}
            </div>
            ${nomeGrupo ? `<div class="rel-grupo-info">${nomeGrupo}</div>` : ''}
          </div>
        </div>`;
    }

    const PET_IMAGE_MAP = Object.freeze({
      'arrogante': 'assets/images/pets/arrogante.jpg',
      'bolsonaro': 'assets/images/pets/bolsonaro.jpg',
      'douglas': 'assets/images/pets/douglas.jpg',
      'flavio-bolsonaro': 'assets/images/pets/flavio-bolsonaro.jpeg',
      'lula': 'assets/images/pets/lula.jpeg',
      'manoel-gomes-judeo': 'assets/images/pets/manoel-gomes-judeo.jpg',
      'oruam': 'assets/images/pets/oruam.jpg',
      'rodney': 'assets/images/pets/rodney.jpg',
      'seu-ze': 'assets/images/pets/seu-ze.jpg',
      'mbappeditador': 'assets/images/pets/mbappeditador.jpg',
      'yuri22': 'assets/images/pets/yuri22.jpg',
    });

    function renderPet(pet, creatureMode=false) {
      if(creatureMode){
        const title=$('pet-title');if(title)title.textContent='Companheiro de Teralume';
        const empty=$('pet-vazio');if(empty){empty.querySelector('p').textContent='Você ainda não tem um companheiro.';empty.querySelector('span').textContent='Use !menucriaturas em um grupo para começar.';}
      }
      const card = $('pet-card');
      if (!card) return;

      if (!pet || (!pet.nome && !pet.name)) {
        card.replaceChildren();
        show('pet-vazio');
        return;
      }

      hide('pet-vazio');
      const nomePet = pet.nome ?? pet.name;
      const tipoPet = typeof pet.type === 'string' ? pet.type.trim().toLowerCase() : '';
      // Usa apenas caminhos de imagens predefinidos para não transformar o campo
      // `type` do MongoDB em um caminho arbitrário controlado por dados do usuário.
      const imagemPet = creatureMode?null:(PET_IMAGE_MAP[tipoPet] || null);
      const raridade = typeof pet.rarity === 'string' && pet.rarity.trim()
        ? pet.rarity.trim()
        : 'Comum';
      const nivelRaw = Number(pet.level);
      const nivelPet = Number.isFinite(nivelRaw) && nivelRaw >= 1 ? Math.floor(nivelRaw) : 1;

      const barraHtml = (label, valorOriginal, max, cor) => {
        const numero = Number(valorOriginal);
        const valor = Number.isFinite(numero) ? Math.min(max, Math.max(0, numero)) : 0;
        const pct = Math.round((valor / max) * 100);
        return `
          <div class="pet-stat-row">
            <span class="pet-stat-label">${label}</span>
            <div class="pet-barra-outer">
              <div class="pet-barra-inner" style="width:${pct}%;background:${cor};"></div>
            </div>
            <span class="pet-stat-num">${fmtNum(valor)}/${max}</span>
          </div>`;
      };

      const rarityColor = { comum: '#d4d4d4', incomum: '#d4d4d4', raro: '#e5e5e5', epico: '#ffffff', lendario: '#ffffff' };
      const cor = rarityColor[raridade.toLowerCase()] || '#a0a3b4';

      card.innerHTML = `
        <div class="pet-card-wrap">
          <div class="pet-avatar" style="border-color:${cor};box-shadow:0 0 18px ${cor}33;">
            ${imagemPet
              ? `<img src="${imagemPet}" alt="${escapeHtml(nomePet)}" loading="lazy" decoding="async" />`
              : (creatureMode?'<span aria-hidden="true">🐉</span>':'<span aria-hidden="true">🐾</span>')}
          </div>
          <div class="pet-info">
            <div class="pet-nome">${escapeHtml(nomePet)}</div>
            <div class="pet-meta">
              <span class="pet-badge" style="color:${cor};border-color:${cor}33;background:${cor}11;">
                ${escapeHtml(raridade)}
              </span>
              <span class="pet-nivel">Nível ${nivelPet}</span>
            </div>
            <div class="pet-barras">
              ${barraHtml('❤️ Vida', (creatureMode?pet.health:pet.energy) ?? 100, 100, '#ff6482')}
              ${barraHtml(creatureMode?'🍖 Saciedade':'🍖 Fome', pet.fullness ?? 100, 100, '#ffd060')}
              ${barraHtml('😊 Humor', pet.happiness ?? 100, 100, '#d4d4d4')}
            </div>
          </div>
        </div>`;
    }

    function renderGrupos(grupos) {
      const grid = $('grupos-grid');
      if (!grid) return;
      if (!Array.isArray(grupos) || grupos.length === 0) {
        grid.replaceChildren();
        show('grupos-vazio');
        return;
      }

      hide('grupos-vazio');
      grid.innerHTML = grupos.map(g => {
        const jid = typeof g?.jid === 'string' ? g.jid : '';
        const nome = typeof g?.nome === 'string' && g.nome.trim()
          ? g.nome.trim()
          : (jid.split('@')[0] || 'Grupo sem nome');
        const nivelRaw = Number(g?.level);
        const nivel = Number.isFinite(nivelRaw) && nivelRaw >= 1 ? Math.floor(nivelRaw) : 1;
        const tier = tierLevel(nivel);
        return `
          <div class="grupo-card">
            <div class="grupo-card-nome" title="${escapeHtml(nome)}">
              ${escapeHtml(nome)}
            </div>
            <div class="grupo-card-stats">
              <div class="grupo-stat">
                <span class="grupo-stat-label">XP</span>
                <span class="grupo-stat-val neon-roxo">${fmtNum(g?.xp)}</span>
              </div>
              <div class="grupo-stat">
                <span class="grupo-stat-label">Prata</span>
                <span class="grupo-stat-val neon-gold">${fmtNum(g?.gold)}</span>
              </div>
              <div class="grupo-stat">
                <span class="grupo-stat-label">Nível</span>
                <span class="grupo-stat-val">${nivel} <span style="font-size:0.7rem;opacity:0.7;">${tier.emoji}</span></span>
              </div>
              <div class="grupo-stat">
                <span class="grupo-stat-label">Msgs</span>
                <span class="grupo-stat-val">${fmtNum(g?.mensagens)}</span>
              </div>
            </div>
          </div>`;
      }).join('');
    }

    function tierLevel(level) {
      const n = level || 1;
      if (n <= 10) return { classe: 'tier-gray', emoji: '⚔️',  label: 'Novato'   };
      if (n <= 30) return { classe: 'tier-roxo', emoji: '🔮',  label: 'Veterano' };
      if (n <= 60) return { classe: 'tier-gold', emoji: '👑',  label: 'Élite'    };
      return              { classe: 'tier-mint', emoji: '💎',  label: 'Lendário' };
    }

    document.getElementById('save-display-name').addEventListener('click', async () => {
      const input = document.getElementById('display-name-input');
      const msg = document.getElementById('display-name-msg');
      const displayName = input.value.trim();
      const token = sessionStorage.getItem('piro_jwt') || localStorage.getItem('jwt');

      if (!displayName || displayName.length > 40 || /[\r\n\u0000-\u001f\u007f]/.test(displayName)) {
        msg.textContent = 'Use de 1 a 40 caracteres em uma única linha.';
        return;
      }
      if (!token) {
        msg.textContent = 'Sua sessão expirou. Entre novamente.';
        return;
      }

      const botao = document.getElementById('save-display-name');
      botao.disabled = true;
      msg.textContent = 'Salvando…';
      try {
        const res = await fetch(`${API}/user/display-name`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
          body: JSON.stringify({ displayName }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error((window.TicoPublicErrorMessage?.(data.error, 'Não foi possível salvar.') ?? 'Não foi possível salvar.'));

        window.TicoInteligente?.invalidateUserProfile(token);
        const nomeSalvo = typeof data.displayName === 'string' ? data.displayName : displayName;
        document.getElementById('perfil-nome').textContent = nomeSalvo;
        const avatar = document.getElementById('avatar-iniciais');
        const cor = corAvatar(nomeSalvo);
        currentProfileAvatar.name = nomeSalvo;
        if (window.TicoProfileAvatar) {
          window.TicoProfileAvatar.render(avatar, nomeSalvo, currentProfileAvatar.profileId, currentProfileAvatar.version);
          window.TicoProfileAvatar.render(document.getElementById('profile-avatar-preview'), nomeSalvo, currentProfileAvatar.profileId, currentProfileAvatar.version);
          if (typeof CustomEvent !== 'undefined') window.dispatchEvent(new CustomEvent('tico-profile-loaded', { detail: currentProfileAvatar }));
        } else {
          avatar.textContent = iniciais(nomeSalvo);
          avatar.style.background = cor.bg;
          avatar.style.color = cor.text;
          avatar.style.boxShadow = `0 0 0 2px ${cor.border}, 0 0 22px ${cor.glow}`;
        }
        input.value = nomeSalvo;
        msg.textContent = 'Nome atualizado!';
      } catch (err) {
        msg.textContent = err.message || 'Erro ao salvar nome.';
      } finally {
        botao.disabled = false;
      }
    });

    document.getElementById('save-username')?.addEventListener('click', async () => {
      const input = document.getElementById('username-input');
      const msg = document.getElementById('username-msg');
      const button = document.getElementById('save-username');
      const username = input.value.trim().toLowerCase();
      const token = sessionStorage.getItem('piro_jwt') || localStorage.getItem('jwt');

      if (!/^[a-z0-9_]{3,30}$/.test(username)) {
        msg.textContent = 'Use de 3 a 30 caracteres: letras, n\u00FAmeros ou _.';
        return;
      }
      if (!token) {
        msg.textContent = 'Sua sess\u00E3o expirou. Entre novamente.';
        return;
      }

      button.disabled = true;
      msg.textContent = 'Salvando nome de usu\u00E1rio...';
      try {
        const response = await fetch(`${API}/user/username`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ username }),
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error((window.TicoPublicErrorMessage?.(data.error, 'Nao foi possivel salvar o nome de usuario.') ?? 'Nao foi possivel salvar o nome de usuario.'));

        window.TicoInteligente?.invalidateUserProfile(token);
        const salvo = typeof data.username === 'string' ? data.username : username;
        input.value = salvo;
        const accountUsername = document.getElementById('account-username-value');
        if (accountUsername) accountUsername.textContent = '@' + salvo;
        const usernameLabel = document.getElementById('perfil-username');
        if (usernameLabel) usernameLabel.textContent = '@' + salvo;
        window.dispatchEvent(new CustomEvent('tico-profile-username-updated', { detail: { username: salvo } }));
        ownProfilePublicUrl = 'usuario.html?u=' + encodeURIComponent(salvo);
        const shareOwnProfile = document.getElementById('share-own-profile');
        if (shareOwnProfile) shareOwnProfile.hidden = false;
        msg.textContent = 'Nome de usu\u00E1rio atualizado. Use-o no pr\u00F3ximo login.';
      } catch (error) {
        msg.textContent = error.message || 'Erro ao salvar nome de usu\u00E1rio.';
      } finally {
        button.disabled = false;
      }
    });
    const bioInput = document.getElementById('bio-input');
    bioInput?.addEventListener('input', () => {
      document.getElementById('bio-char-count').textContent = bioInput.value.length + ' / 150';
    });

    document.getElementById('save-bio')?.addEventListener('click', async () => {
      const input = document.getElementById('bio-input');
      const msg = document.getElementById('bio-msg');
      const button = document.getElementById('save-bio');
      const token = sessionStorage.getItem('piro_jwt') || localStorage.getItem('jwt');
      const bio = input.value.trim();
      if (bio.length > 150) {
        msg.textContent = 'A apresentação deve ter no máximo 150 caracteres.';
        return;
      }
      if (!token) {
        msg.textContent = 'Sua sessão expirou. Entre novamente.';
        return;
      }
      button.disabled = true;
      msg.textContent = 'Salvando apresentação…';
      try {
        const response = await fetch(API + '/user/bio', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
          body: JSON.stringify({ bio }),
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error((window.TicoPublicErrorMessage?.(data.error, 'Não foi possível salvar a apresentação.') ?? 'Não foi possível salvar a apresentação.'));
        window.TicoInteligente?.invalidateUserProfile(token);
        const bioSalva = typeof data.bio === 'string' ? data.bio : '';
        input.value = bioSalva;
        document.getElementById('bio-char-count').textContent = bioSalva.length + ' / 150';
        const bioVisivel = document.getElementById('perfil-bio');
        bioVisivel.textContent = bioSalva;
        bioVisivel.classList.toggle('hidden', !bioSalva);
        msg.textContent = bioSalva ? 'Apresentação atualizada.' : 'Apresentação removida.';
      } catch (error) {
        msg.textContent = error.message || 'Erro ao salvar a apresentação.';
      } finally {
        button.disabled = false;
      }
    });
    document.getElementById('save-privacy-phone').addEventListener('click', async () => {
      const checkbox = document.getElementById('mostrar-telefone-publico');
      const button = document.getElementById('save-privacy-phone');
      const message = document.getElementById('privacy-phone-msg');
      const token = sessionStorage.getItem('piro_jwt') || localStorage.getItem('jwt');
      if (!token) {
        message.textContent = 'Sua sessão expirou. Entre novamente.';
        return;
      }

      button.disabled = true;
      message.textContent = 'Salvando…';
      try {
        const response = await fetch(`${API}/user/privacy`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ mostrarTelefonePublico: checkbox.checked }),
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error((window.TicoPublicErrorMessage?.(data.error, 'Não foi possível salvar a preferência.') ?? 'Não foi possível salvar a preferência.'));
        window.TicoInteligente?.invalidateUserProfile(token);
        checkbox.checked = data.mostrarTelefonePublico !== false;
        message.textContent = checkbox.checked
          ? 'Seu telefone aparecerá no ranking público.'
          : 'Seu telefone ficará oculto no ranking público.';
      } catch (error) {
        message.textContent = error.message || 'Erro ao salvar a preferência.';
      } finally {
        button.disabled = false;
      }
    });

    function preencherPerfil(u) {
      const nomePerfil = u.displayName || u.nome;
      const ini = iniciais(nomePerfil);
      const cor = corAvatar(nomePerfil);
      const el  = $('avatar-iniciais');
      currentProfileAvatar = { profileId: String(u.profileId || ''), name: nomePerfil || 'U', version: u.avatarVersion || null };
      if (window.TicoProfileAvatar) {
        window.TicoProfileAvatar.render(el, currentProfileAvatar.name, currentProfileAvatar.profileId, currentProfileAvatar.version);
      } else {
        el.textContent = ini;
        el.style.background  = cor.bg;
        el.style.color       = cor.text;
        el.style.boxShadow   = `0 0 0 2px ${cor.border}, 0 0 22px ${cor.glow}`;
      }
      $('perfil-nome').textContent   = nomePerfil || 'Sem nome';
      $('perfil-username').textContent = u.username ? '@' + u.username : '';
      const titleChip=$('perfil-cosmetic-title');if(titleChip){titleChip.hidden=!u.cosmeticTitle;titleChip.textContent=u.cosmeticTitle?(u.cosmeticTitle.emoji||'')+' '+u.cosmeticTitle.name:'';}
      ownProfilePublicUrl = u.username
        ? 'usuario.html?u=' + encodeURIComponent(u.username)
        : u.profileId ? 'usuario.html?id=' + encodeURIComponent(u.profileId) : '';
      const shareOwnProfile = $('share-own-profile');
      if (shareOwnProfile) shareOwnProfile.hidden = !ownProfilePublicUrl;
      $('username-input').value = u.username || '';
      $('username-msg').textContent = '';
      const emailConta = String(u.email ?? '').trim();
      $('account-email-value').textContent = emailConta || 'Não cadastrado';
      $('account-username-value').textContent = u.username ? '@' + u.username : 'Não definido';
      $('display-name-input').value = u.displayName || '';
      $('bio-input').value = u.bio || '';
      $('bio-char-count').textContent = (u.bio || '').length + ' / 150';
      const dataCadastro = fmtData(u.criadoEm);
      $('profile-created-at').textContent = dataCadastro ? 'Membro desde ' + dataCadastro : 'Conta Tico Bot';
      $('mostrar-telefone-publico').checked = u.mostrarTelefonePublico !== false;
      $('privacy-phone-msg').textContent = '';
      const telefone = window.TicoPhoneDisplay.format(u.telefone);
      $('account-phone-value').textContent = telefone || 'Não cadastrado';
      $('perfil-numero').textContent = telefone || '—';
      $('perfil-bio').textContent = u.bio || '';
      if (u.bio) show('perfil-bio');
      else hide('perfil-bio');
      const tier = tierLevel(u.level);
      $('stat-level').innerHTML = `
        ${u.level ?? '—'}
        <span class="level-badge ${tier.classe}" style="margin-top:0.3rem;">
          ${tier.emoji} ${tier.label}
        </span>`;
      $('stat-xp').textContent   = fmtNum(u.xp);
      $('stat-gold').textContent = fmtNum(u.gold);
      $('stat-rank').textContent = u.posicaoRanking ? `#${u.posicaoRanking}` : '—';
      const nivelAtual = Number.isFinite(Number(u.level)) && Number(u.level) >= 1
        ? Math.floor(Number(u.level))
        : 1;
      const xpTotal = Math.max(0, Number(u.xp) || 0);
      const calcularXpNivel = nivel => Math.floor(80 * Math.pow(Math.max(0, nivel - 1), 1.4));
      const inicioRaw = Number(u.xpInicioNivel);
      const proximoRaw = Number(u.xpParaProximo);
      const xpInicioNivel = Number.isFinite(inicioRaw) && inicioRaw >= 0
        ? inicioRaw
        : calcularXpNivel(nivelAtual);
      const xpParaProximo = Number.isFinite(proximoRaw) && proximoRaw >= xpInicioNivel
        ? proximoRaw
        : calcularXpNivel(nivelAtual + 1);
      const xpAtualNivel = Math.max(0, xpTotal - xpInicioNivel);
      const xpNecessarioNivel = Math.max(0, xpParaProximo - xpInicioNivel);
      const pctCalculado = xpNecessarioNivel > 0
        ? (xpAtualNivel / xpNecessarioNivel) * 100
        : 100;
      // Calcula a barra a partir dos mesmos valores que aparecem no texto.
      const pct = Math.min(100, Math.max(0, Number.isFinite(pctCalculado) ? Math.floor(pctCalculado) : 0));
      $('xp-atual-txt').textContent = `${fmtNum(xpAtualNivel)} / ${fmtNum(xpNecessarioNivel)} XP neste nível`;
      $('xp-prox-txt').textContent  = `Nível ${nivelAtual + 1}: ${fmtNum(xpParaProximo)} XP total`;
      $('barra-xp').parentElement?.setAttribute('aria-valuenow', String(pct));
      requestAnimationFrame(() => {
        $('barra-xp').style.width = pct + '%';
      });
      // Falha em Chart.js não pode interromper o restante do perfil.
      try { renderChartXP(u.xpHistory || {}); }
      catch (err) { console.error('Erro ao renderizar gráfico de XP:', err); }
      try { renderChartAtividade(u.atividadeSemanal); }
      catch (err) { console.error('Erro ao renderizar atividade semanal:', err); }
      $('act-mensagens').textContent = fmtNum(u.mensagens);
      $('act-quiz').textContent      = fmtNum(u.quizPoints);
      $('act-pet').textContent       = (u.pet?.nome ?? u.pet?.name)
        ? `${u.pet.nome ?? u.pet.name} nv${u.pet.level ?? 1}`
        : 'Nenhum';
      renderGrupos(u.grupos);
      renderRelacionamento(u);
      renderPet(u.creaturesMode?u.creatureCompanion:u.pet,Boolean(u.creaturesMode));
      window.TicoMascot?.companion(Boolean(u.creaturesMode&&(u.creatureCompanion?.nome||u.creatureCompanion?.name)));
      if (typeof CustomEvent !== 'undefined') window.dispatchEvent(new CustomEvent('tico-profile-loaded', { detail: currentProfileAvatar }));
    }

    /* ════════════════════════════════════════
       INIT — fluxo de autenticação
    ════════════════════════════════════════ */
    function validProfile(profile) {
      return profile && typeof profile === 'object' && !Array.isArray(profile)
        && Number.isFinite(profile.xp) && Number.isFinite(profile.level);
    }

    function showProfile(profile, token) {
      hide('tela-loading'); show('painel');
      if (renderedToken !== token || JSON.stringify(renderedProfile) !== JSON.stringify(profile)) {
        // Uma sincronização silenciosa não apaga campos enquanto a pessoa edita.
        if (renderedToken !== token || $('profile-edit-overlay')?.hidden !== false) {
          preencherPerfil(profile); renderedProfile = profile; renderedToken = token;
        }
      }
      const navCassino = document.getElementById('nav-cassino');
      if (navCassino) navCassino.style.display = 'flex';
    }

    async function init({ force = false } = {}) {
      const sequence = ++profileInitSequence;
      const params     = new URLSearchParams(window.location.search);
      const tokenParam = params.get('token');

      // Migra tokens antigos para armazenamento limitado à aba e remove a cópia persistente.
      const jwtAntigo = localStorage.getItem('jwt');
      let jwtSalvo = sessionStorage.getItem('piro_jwt') || jwtAntigo;
      if (jwtAntigo) {
        if (!sessionStorage.getItem('piro_jwt')) sessionStorage.setItem('piro_jwt', jwtAntigo);
        localStorage.removeItem('jwt');
      }

      // Sem nenhuma autenticação → redireciona pro login
      if (!tokenParam && !jwtSalvo) {
        window.location.replace('login.html');
        return;
      }

      hide('tela-erro');
      $('profile-refresh-status').hidden = true;
      show('tela-loading');

      let cachedProfileAvailable = false;

      try {
        // ── Limpa o token da URL antes de qualquer fetch
        if (tokenParam) {
          history.replaceState(null, '', 'perfil.html');
        }

        // ── Troca token temporário (link do bot) por JWT de sessão
        if (tokenParam) {
          const res  = await fetch(`${API}/auth/token`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ token: tokenParam }),
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok) throw new Error((window.TicoPublicErrorMessage?.(data.error, 'Token inválido ou expirado.') ?? 'Token inválido ou expirado.'));
          jwtSalvo = data.jwt;
          if (!jwtSalvo) throw new Error('Não foi possível confirmar sua sessão.');
          // Links mágicos são temporários; não persistir essa sessão no localStorage.
          localStorage.removeItem('jwt');
          sessionStorage.setItem('piro_jwt', jwtSalvo);
          window.dispatchEvent?.(new Event('tico-auth-session-changed'));
        }

        // Usa o retrato da sessão pré-carregado pelo Tico Inteligente, sem banner.
        // O guard continua verificando a revogação em segundo plano.
        let cached = null;
        if (!tokenParam) {
          cached = window.TicoInteligente?.getCachedUserProfile?.();
          if (validProfile(cached?.data)) {
            cachedProfileAvailable = true;
            showProfile(cached.data, jwtSalvo);
          }
        }
        const revision = window.TicoInteligente?.profileCacheRevision?.();
        const shared = !force && window.TICO_USER_PROFILE_PROMISE;
        const verified = shared ? await shared.catch(() => null) : null;
        if (sequence !== profileInitSequence) return;
        if (sessionStorage.getItem('piro_jwt') !== jwtSalvo) {
          hide('painel'); hide('tela-loading');
          window.location.replace(sessionStorage.getItem('piro_jwt') ? 'perfil.html' : 'login.html');
          return;
        }
        let meData = null;
        if (verified?.token === jwtSalvo) {
          if (!verified.valid) throw Object.assign(new Error('Não foi possível sincronizar o perfil.'), { status: verified.verified ? 401 : 0 });
          meData = verified.profile;
        } else {
          meData = await window.TicoInteligente.getUserProfile({ force });
        }
        if (sequence !== profileInitSequence) return;
        if (sessionStorage.getItem('piro_jwt') !== jwtSalvo) {
          hide('painel'); hide('tela-loading');
          window.location.replace(sessionStorage.getItem('piro_jwt') ? 'perfil.html' : 'login.html');
          return;
        }
        if (revision !== window.TicoInteligente?.profileCacheRevision?.()) return;
        if (!validProfile(meData)) throw new Error('Não foi possível carregar seu perfil. Tente novamente.');
        window.confirmarApiLocalTico?.();
        showProfile(meData, jwtSalvo);
        window.TicoMascot?.observe('level',Number(meData.level));
        $('profile-refresh-status').hidden = true;
      } catch (err) {
        if (sequence !== profileInitSequence) return;
        if (err.status === 401 || err.status === 403) {
          hide('painel'); hide('tela-loading');
          if (sessionStorage.getItem('piro_jwt') === jwtSalvo) {
            window.TicoSessionCache?.clearSession?.(jwtSalvo);
            sessionStorage.removeItem('piro_jwt'); localStorage.removeItem('jwt');
            window.dispatchEvent(new Event('tico-auth-session-changed'));
          }
          window.location.replace('login.html'); return;
        }
        if (cachedProfileAvailable && sessionStorage.getItem('piro_jwt') === jwtSalvo) {
          hide('tela-loading');
          show('painel');
          $('profile-refresh-status').textContent = 'Últimos dados disponíveis • atualização temporariamente indisponível.';
          $('profile-refresh-status').hidden = false;
          return;
        }
        hide('painel');
        hide('tela-loading');
        $('erro-msg').textContent = 'Não foi possível carregar seu perfil.';
        show('tela-erro');
      }
    }

    function sairConta() {
      window.TicoSessionCache?.clearSession?.(sessionStorage.getItem('piro_jwt') || localStorage.getItem('jwt'));
      localStorage.removeItem('jwt');
      sessionStorage.removeItem('piro_jwt');
      sessionStorage.removeItem('piro_admin_token');
      window.dispatchEvent(new Event('tico-auth-session-changed'));
      window.dispatchEvent(new Event('tico-admin-session-changed'));
      window.location.replace('login.html');
    }

    async function apagarConta() {
      const confirmado = confirm('Encerrar seu cadastro no site? As credenciais serão removidas e a sessão encerrada. Outros dados, como jogos e registros associados, permanecem. Para pedir eliminação dos dados, abra primeiro um protocolo de privacidade.');
      if (!confirmado) return;

      const jwt = sessionStorage.getItem('piro_jwt') || localStorage.getItem('jwt');
      if (!jwt) {
        alert('Sua sessão expirou. Entre novamente.');
        sairConta();
        return;
      }

      try {
        const res = await fetch(`${API}/auth/conta`, {
          method: 'DELETE',
          headers: { 'Authorization': `Bearer ${jwt}` },
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error((window.TicoPublicErrorMessage?.(data.error, 'Não foi possível apagar a conta.') ?? 'Não foi possível apagar a conta.'));
        window.TicoSessionCache?.clearSession?.(jwt);
        localStorage.removeItem('jwt');
        sessionStorage.removeItem('piro_jwt');
        sessionStorage.removeItem('piro_admin_token');
        window.dispatchEvent(new Event('tico-admin-session-changed'));
        alert('✅ Cadastro web encerrado. A eliminação dos demais dados não foi executada.');
        window.location.replace('login.html');
      } catch (err) {
        alert(err.message || 'Erro ao apagar conta. Tente novamente.');
      }
    }

    async function compartilharPerfilProprio() {
      const button = $('share-own-profile');
      const status = $('share-own-profile-status');
      const url = ownProfilePublicUrl;
      if (!url || button.disabled) return;

      button.disabled = true;
      status.textContent = 'Copiando link…';
      try {
        const fullUrl = new URL(url, window.location.href).toString();
        if (navigator.clipboard?.writeText) {
          try {
            await navigator.clipboard.writeText(fullUrl);
          } catch {
            const temporary = document.createElement('textarea');
            temporary.value = fullUrl;
            temporary.setAttribute('readonly', '');
            temporary.style.position = 'fixed';
            temporary.style.opacity = '0';
            document.body.append(temporary);
            temporary.select();
            const copied = document.execCommand('copy');
            temporary.remove();
            if (!copied) throw new Error('O navegador não permitiu copiar o link.');
          }
        } else {
          const temporary = document.createElement('textarea');
          temporary.value = fullUrl;
          temporary.setAttribute('readonly', '');
          temporary.style.position = 'fixed';
          temporary.style.opacity = '0';
          document.body.append(temporary);
          temporary.select();
          const copied = document.execCommand('copy');
          temporary.remove();
          if (!copied) throw new Error('O navegador não permitiu copiar o link.');
        }
        status.textContent = 'Link do seu perfil copiado.';
      } catch (error) {
        status.textContent = error.message || 'Não foi possível copiar o link.';
      } finally {
        button.disabled = false;
      }
    }

    function configurarVisibilidadeEstatisticas() {
      const button = $('toggle-profile-quick-stats');
      const stats = $('profile-quick-stats');
      if (!button || !stats) return;

      const storageKey = 'tico-profile-quick-stats-hidden';
      const label = button.querySelector?.('[data-toggle-label]');
      const icon = button.querySelector?.('use');

      const aplicarVisibilidade = ocultar => {
        stats.hidden = ocultar;
        button.setAttribute?.('aria-expanded', String(!ocultar));
        if (label) label.textContent = ocultar ? 'Mostrar estatísticas' : 'Ocultar estatísticas';
        if (icon && window.TICO_SPRITE_URL) icon.setAttribute('href', window.TICO_SPRITE_URL + (ocultar ? 'eye' : 'eye-off'));
      };

      let ocultarInicialmente = false;
      try {
        ocultarInicialmente = localStorage.getItem(storageKey) === 'true';
      } catch {
        // A página continua utilizável mesmo quando o navegador bloqueia o armazenamento.
      }
      aplicarVisibilidade(ocultarInicialmente);

      button.addEventListener('click', () => {
        const ocultar = !stats.hidden;
        aplicarVisibilidade(ocultar);
        try {
          localStorage.setItem(storageKey, String(ocultar));
        } catch {
          // A preferência vale até a navegação atual quando o armazenamento está indisponível.
        }
      });
    }

    document.getElementById('share-own-profile')?.addEventListener('click', compartilharPerfilProprio);
    document.getElementById('btn-sair-conta')?.addEventListener('click', sairConta);
    document.getElementById('btn-apagar-conta')?.addEventListener('click', apagarConta);

    $('profile-retry').addEventListener('click', () => init({ force: true }));
    window.addEventListener('pageshow', event => { if (event.persisted) void init(); });
    document.addEventListener('tico-auth-guard-verified', async () => {
      const token = sessionStorage.getItem('piro_jwt');
      if (!token || renderedToken !== token) return;
      const verified = await window.TICO_USER_PROFILE_PROMISE?.catch(() => null);
      if (sessionStorage.getItem('piro_jwt') !== token || verified?.token !== token) return;
      const cached = window.TicoInteligente?.getCachedUserProfile?.();
      if (verified.valid && validProfile(cached?.data)) {
        showProfile(cached.data, token); $('profile-refresh-status').hidden = true;
      } else if (!verified.verified) {
        $('profile-refresh-status').textContent = 'Últimos dados disponíveis • atualização temporariamente indisponível.';
        $('profile-refresh-status').hidden = false;
      }
    });
    configurarVisibilidadeEstatisticas();
    init();

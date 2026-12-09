    const API = window.TICO_API_BASE || 'https://tico-bot-mt64.onrender.com/api';

    const $    = id => document.getElementById(id);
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

    function corAvatar(nome) {
      const paleta = [
        { bg: 'rgba(184,85,255,0.12)',  border: '#b855ff', text: '#b855ff', glow: 'rgba(184,85,255,0.35)' },
        { bg: 'rgba(0,255,176,0.10)',   border: '#00ffb0', text: '#00ffb0', glow: 'rgba(0,255,176,0.30)'  },
        { bg: 'rgba(255,208,96,0.10)',  border: '#ffd060', text: '#ffd060', glow: 'rgba(255,208,96,0.30)' },
        { bg: 'rgba(96,165,255,0.12)',  border: '#60a5ff', text: '#60a5ff', glow: 'rgba(96,165,255,0.30)' },
        { bg: 'rgba(255,100,130,0.11)', border: '#ff6482', text: '#ff6482', glow: 'rgba(255,100,130,0.30)'},
        { bg: 'rgba(80,220,160,0.10)',  border: '#50dca0', text: '#50dca0', glow: 'rgba(80,220,160,0.30)' },
      ];
      const str = nome || '?';
      const idx = [...str].reduce((acc, c) => acc + c.charCodeAt(0), 0) % paleta.length;
      return paleta[idx];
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

    const CHART_FONT = { family: "'Inter', sans-serif", size: 11 };
    const CHART_GRID = '#1a1b2e';
    const CHART_TICK = '#5a5f72';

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
            borderColor: '#b855ff',
            backgroundColor: ctx => {
              const g = ctx.chart.ctx.createLinearGradient(0, 0, 0, 220);
              g.addColorStop(0, 'rgba(184,85,255,0.22)');
              g.addColorStop(1, 'rgba(184,85,255,0)');
              return g;
            },
            pointBackgroundColor: '#b855ff',
            pointBorderColor: '#07080d',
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
              backgroundColor: '#13141f',
              borderColor: '#b855ff',
              borderWidth: 1,
              titleColor: '#e8eaf0',
              bodyColor: '#b855ff',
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
              g.addColorStop(0, 'rgba(0,255,176,0.35)');
              g.addColorStop(1, 'rgba(0,255,176,0.05)');
              return g;
            },
            borderColor: '#00ffb0',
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
              backgroundColor: '#13141f',
              borderColor: '#00ffb0',
              borderWidth: 1,
              titleColor: '#e8eaf0',
              bodyColor: '#00ffb0',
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
      const telParceiro = cas.telefoneParceiro ? `+${cas.telefoneParceiro}` : (u.casadoCom ? '+' + u.casadoCom.split('@')[0] : '');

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

    function renderPet(pet) {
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
      const imagemPet = PET_IMAGE_MAP[tipoPet] || null;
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

      const rarityColor = {
        comum:    '#a0a3b4',
        incomum:  '#00ffb0',
        raro:     '#60a5ff',
        epico:    '#b855ff',
        lendario: '#ffd060',
      };
      const cor = rarityColor[raridade.toLowerCase()] || '#a0a3b4';

      card.innerHTML = `
        <div class="pet-card-wrap">
          <div class="pet-avatar" style="border-color:${cor};box-shadow:0 0 18px ${cor}33;">
            ${imagemPet
              ? `<img src="${imagemPet}" alt="${escapeHtml(nomePet)}" loading="lazy" decoding="async" />`
              : '<span aria-hidden="true">🐾</span>'}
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
              ${barraHtml('❤️ Vida', pet.energy ?? 100, 100, '#ff6482')}
              ${barraHtml('🍖 Fome', pet.fullness ?? 100, 100, '#ffd060')}
              ${barraHtml('😊 Humor', pet.happiness ?? 100, 100, '#00ffb0')}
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
        if (!res.ok) throw new Error(data.error || 'Não foi possível salvar.');

        const nomeSalvo = typeof data.displayName === 'string' ? data.displayName : displayName;
        document.getElementById('perfil-nome').textContent = nomeSalvo;
        const avatar = document.getElementById('avatar-iniciais');
        const cor = corAvatar(nomeSalvo);
        avatar.textContent = iniciais(nomeSalvo);
        avatar.style.background = cor.bg;
        avatar.style.color = cor.text;
        avatar.style.boxShadow = `0 0 0 2px ${cor.border}, 0 0 22px ${cor.glow}`;
        input.value = nomeSalvo;
        msg.textContent = 'Nome atualizado!';
      } catch (err) {
        msg.textContent = err.message || 'Erro ao salvar nome.';
      } finally {
        botao.disabled = false;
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
        if (!response.ok) throw new Error(data.error || 'Não foi possível salvar a preferência.');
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
      el.textContent = ini;
      el.style.background  = cor.bg;
      el.style.color       = cor.text;
      el.style.boxShadow   = `0 0 0 2px ${cor.border}, 0 0 22px ${cor.glow}`;
      $('perfil-nome').textContent   = nomePerfil || 'Sem nome';
      $('display-name-input').value = u.displayName || '';
      $('mostrar-telefone-publico').checked = u.mostrarTelefonePublico !== false;
      $('privacy-phone-msg').textContent = '';
      const telefone = String(u.telefone ?? '').trim();
      $('perfil-numero').textContent = telefone
        ? (telefone.startsWith('+') ? telefone : `+${telefone}`)
        : '—';
      if (u.bio) {
        $('perfil-bio').textContent = u.bio;
        show('perfil-bio');
      }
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
      requestAnimationFrame(() => {
        setTimeout(() => { $('barra-xp').style.width = pct + '%'; }, 150);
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
      renderPet(u.pet);
    }

    /* ════════════════════════════════════════
       INIT — fluxo de autenticação
    ════════════════════════════════════════ */
    async function init() {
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

      show('tela-loading');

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
          if (!res.ok) throw new Error(data.error || 'Token inválido ou expirado.');
          jwtSalvo = data.jwt;
          if (!jwtSalvo) throw new Error('Resposta inesperada da API.');
          // Links mágicos são temporários; não persistir essa sessão no localStorage.
          localStorage.removeItem('jwt');
          sessionStorage.setItem('piro_jwt', jwtSalvo);
        }

        // ── Busca dados do usuário
        const meRes  = await fetch(`${API}/user/me`, {
          headers: { 'Authorization': `Bearer ${jwtSalvo}` },
        });
        const meData = await meRes.json().catch(() => ({}));

        if (!meRes.ok) {
          if (meRes.status === 401) {
            // Limpa ambos os storages e redireciona pro login
            sessionStorage.removeItem('piro_jwt');
            localStorage.removeItem('jwt');
            window.location.replace('login.html');
            return;
          }
          throw new Error(meData.error || 'Erro ao carregar perfil.');
        }
        if (!meData || typeof meData !== 'object' || Array.isArray(meData) ||
            !Number.isFinite(meData.xp) || !Number.isFinite(meData.level)) {
          throw new Error('A API retornou dados inválidos para o perfil. Atualize a página e tente novamente.');
        }

        // Só memoriza a origem temporária depois de a autenticação e o perfil serem aceites.
        window.confirmarApiLocalTico?.();

        // ── Renderiza
        hide('tela-loading');
        show('painel');
        preencherPerfil(meData);

        const navCassino = document.getElementById('nav-cassino');
        if (navCassino) navCassino.style.display = 'flex';

      } catch (err) {
        hide('tela-loading');
        $('erro-msg').textContent = err.message || 'Erro desconhecido.';
        show('tela-erro');
      }
    }

    function sairConta() {
      localStorage.removeItem('jwt');
      sessionStorage.removeItem('piro_jwt');
      window.location.replace('login.html');
    }

    async function apagarConta() {
      const confirmado = confirm('⚠️ Tem certeza? Sua conta será apagada.\nSeus dados de jogo (XP, Prata e grupos) serão mantidos.');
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
        if (!res.ok) throw new Error(data.error || 'Não foi possível apagar a conta.');
        localStorage.removeItem('jwt');
        sessionStorage.removeItem('piro_jwt');
        alert('✅ Conta apagada com sucesso!');
        window.location.replace('login.html');
      } catch (err) {
        alert(err.message || 'Erro ao apagar conta. Tente novamente.');
      }
    }

    document.getElementById('btn-sair-conta')?.addEventListener('click', sairConta);
    document.getElementById('btn-apagar-conta')?.addEventListener('click', apagarConta);

    init();

(function () {
  'use strict';

  const numberFormat = new Intl.NumberFormat('pt-BR');
  const compactFormat = new Intl.NumberFormat('pt-BR', {
    notation: 'compact',
    maximumFractionDigits: 1,
  });

  function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, char => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    }[char]));
  }

  function normalize(value) {
    return String(value ?? '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLocaleLowerCase('pt-BR')
      .trim();
  }

  function matchesParticipant(user, query) {
    const term = normalize(query).replace(/^@/, '');
    return !term || normalize(user?.nome || 'Participante').includes(term) || normalize(user?.username).replace(/^@/, '').includes(term);
  }

  function initials(name) {
    const clean = String(name || 'Participante').trim().replace(/[^\p{L}\p{N}\s]/gu, '');
    const parts = clean.split(/\s+/).filter(Boolean);
    if (!parts.length) return 'P';
    return (parts.length > 1 ? parts[0][0] + parts[parts.length - 1][0] : parts[0].slice(0, 2))
      .toLocaleUpperCase('pt-BR');
  }

  function formatNumber(value) {
    const number = Number(value);
    return numberFormat.format(Number.isFinite(number) ? Math.max(0, number) : 0);
  }

  function formatCompact(value) {
    const number = Number(value);
    return compactFormat.format(Number.isFinite(number) ? Math.max(0, number) : 0);
  }

  function formatMetric(user, field) {
    const value = Number(user?.[field]) || 0;
    if (field === 'gold') return formatCompact(value) + ' Prata';
    if (field === 'mensagens') return formatNumber(value) + ' mensagens';
    return formatCompact(value) + ' XP';
  }

  function metricLabel(field) {
    return ({ xp: 'Experiência', gold: 'Prata', mensagens: 'Mensagens' })[field] || 'Experiência';
  }

  function sortRanking(users, sortBy = 'xp') {
    const criterion = ['xp', 'gold', 'mensagens'].includes(sortBy) ? sortBy : 'xp';
    const tieBreakers = ['xp', 'gold', 'mensagens'].filter(field => field !== criterion);
    const ranked = (Array.isArray(users) ? users : [])
      .map((user, originalIndex) => ({ user, originalIndex }))
      .sort((a, b) => {
        const metric = field => {
          const value = Number(a.user?.[field]);
          const other = Number(b.user?.[field]);
          const safeValue = Number.isFinite(value) ? Math.max(0, value) : 0;
          const safeOther = Number.isFinite(other) ? Math.max(0, other) : 0;
          return safeOther - safeValue;
        };

        for (const field of [criterion, ...tieBreakers]) {
          const difference = metric(field);
          if (difference) return difference;
        }

        const byName = String(a.user?.nome || '').localeCompare(
          String(b.user?.nome || ''),
          'pt-BR',
          { sensitivity: 'base' }
        );
        return byName || a.originalIndex - b.originalIndex;
      });

    return ranked.map(({ user }, index) => ({ ...user, posicao: index + 1 }));
  }

  function timeAgo(date) {
    const timestamp = date ? new Date(date).getTime() : NaN;
    if (!Number.isFinite(timestamp)) return 'Agora';
    const seconds = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
    if (seconds < 60) return 'Agora';
    if (seconds < 3600) return Math.floor(seconds / 60) + ' min atrás';
    if (seconds < 86400) return Math.floor(seconds / 3600) + ' h atrás';
    return Math.floor(seconds / 86400) + ' d atrás';
  }

  window.TicoRankingFormat = Object.freeze({
    escapeHtml,
    normalize,
    matchesParticipant,
    initials,
    formatNumber,
    formatCompact,
    formatMetric,
    metricLabel,
    sortRanking,
    timeAgo,
  });
})();
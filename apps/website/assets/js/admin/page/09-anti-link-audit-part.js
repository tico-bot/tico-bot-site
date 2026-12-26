/* ===== AUDITORIA ANTI-LINK — consulta administrativa somente de leitura ===== */
const ANTI_AUDIT_INCIDENT_RE = /^al-[a-f0-9]{61}$/u;
const ANTI_AUDIT_CORRELATION_RE = /^wa(?:-sem-id)?-[a-f0-9]{64}$/u;
const ANTI_AUDIT_PAGE_SIZE = 25;
const ANTI_AUDIT_TIMELINE_LIMIT = 500;

let antiAuditPage = 1;
let antiAuditPageCount = 0;
let antiAuditTotal = 0;
let antiAuditCurrentIncidents = [];
let antiAuditActiveTimeline = null;
let antiAuditRequestSequence = 0;
let antiAuditTimelineSequence = 0;

if (!ABAS_VALIDAS.includes('auditoria')) ABAS_VALIDAS.push('auditoria');
titulosAbas.auditoria = 'Auditoria Anti-Link';

function antiAuditElement(id) {
  return document.getElementById(id);
}

function antiAuditSetHidden(id, hidden) {
  const element = antiAuditElement(id);
  if (element) element.classList.toggle('hidden', Boolean(hidden));
}

function antiAuditDateTime(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return '—';
  return date.toLocaleString('pt-BR', {
    day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
  });
}

function antiAuditGroupLabel(groupId) {
  const groups = typeof gruposCache !== 'undefined' && Array.isArray(gruposCache)
    ? gruposCache : [];
  const group = groups.find(item => item && item.idGrupo === groupId);
  if (!group) return 'Grupo WhatsApp';
  return typeof nomeExibicao === 'function'
    ? nomeExibicao(group)
    : (group.nomeCustom || group.nome || 'Grupo WhatsApp');
}

function antiAuditPopulateGroups() {
  const select = antiAuditElement('anti-audit-grupo');
  if (!select) return;
  const selected = select.value;
  const groups = typeof gruposCache !== 'undefined' && Array.isArray(gruposCache)
    ? gruposCache : [];
  const unique = new Map();
  groups.forEach(group => {
    if (group && typeof group.idGrupo === 'string' && /^[0-9A-Za-z._:-]{1,150}@g\.us$/u.test(group.idGrupo)) {
      unique.set(group.idGrupo, antiAuditGroupLabel(group.idGrupo));
    }
  });
  const options = ['<option value="">Todos os grupos</option>'];
  [...unique.entries()]
    .sort((a, b) => a[1].localeCompare(b[1], 'pt-BR'))
    .forEach(([jid, label]) => {
      options.push('<option value="' + escapeHtml(jid) + '">' + escapeHtml(label) + '</option>');
    });
  select.innerHTML = options.join('');
  if (unique.has(selected)) select.value = selected;
}

function antiAuditResultLabel(value) {
  const labels = {
    iniciado: 'Iniciado',
    sucesso: 'Sucesso',
    falha: 'Falha',
    ignorado: 'Ignorado',
    'nao-confirmado': 'Não confirmado',
    indeterminado: 'Indeterminado',
  };
  return labels[value] || 'Indeterminado';
}

function antiAuditStageLabel(value) {
  const labels = {
    recepcao: 'Recepção',
    deduplicacao: 'Deduplicação',
    encaminhamento: 'Encaminhamento',
    analise: 'Análise',
    extracao: 'Extração',
    deteccao: 'Detecção',
    configuracao: 'Configuração',
    identidade: 'Identidade',
    decisao: 'Decisão',
    exclusao: 'Exclusão',
    remocao: 'Remoção',
    notificacao: 'Notificação',
    erro: 'Erro',
  };
  return labels[value] || 'Evento';
}

function antiAuditSocketLabel(value) {
  if (value === 'sentinela') return 'Sentinela · observadora';
  if (value === 'tico-principal') return 'Tico principal';
  return 'Origem não identificada';
}

function antiAuditActorLabel(value) {
  if (value === 'sentinela') return 'Sentinela';
  if (value === 'tico-principal') return 'Tico principal';
  if (value === 'anti-link') return 'Filtro Anti-Link';
  return value ? String(value) : 'Sistema';
}

function antiAuditModeLabel(value) {
  const labels = { del: 'Apagar', adv: 'Advertir', ban: 'Remover', adv_del: 'Advertir + apagar' };
  return labels[value] || value || '—';
}

function antiAuditConsequenceLabel(value) {
  const labels = {
    'participante-removido-mensagem-apagada': 'Participante removido e mensagem apagada',
    'participante-removido-mensagem-nao-apagada': 'Participante removido; mensagem não apagada',
    'mensagem-apagada-e-advertencia-enviada': 'Mensagem apagada e advertência enviada',
    'mensagem-apagada': 'Mensagem apagada',
    'advertencia-enviada': 'Advertência enviada',
    'mensagem-apagada-sem-advertencia-confirmada': 'Mensagem apagada; advertência não confirmada',
    'advertencia-enviada-sem-exclusao-confirmada': 'Advertência enviada; exclusão não confirmada',
    'remocao-nao-confirmada': 'Remoção não confirmada',
    falha: 'Falha',
    nenhuma: 'Nenhuma',
  };
  return labels[value] || value || 'Não registada';
}

function antiAuditModerationState(moderation) {
  if (!moderation || typeof moderation !== 'object') return null;
  if (moderation.confirmadoPeloWhatsapp === true) return 'Confirmada pelo WhatsApp';
  if (moderation.estado === 'nao-confirmada' || moderation.confirmadoPeloWhatsapp === false) {
    return 'Não confirmada';
  }
  const labels = {
    solicitada: 'Solicitada',
    tentativa: 'Tentativa registada',
    concluida: 'Concluída · resposta recebida',
    confirmada: 'Confirmada',
    falhou: 'Falhou',
    'nao-confirmada': 'Não confirmada',
  };
  if (labels[moderation.estado]) return labels[moderation.estado];
  return moderation.tentativa === true ? 'Tentativa registada' : null;
}

function antiAuditStatusClass(value) {
  if (value === 'sucesso') return 'success';
  if (value === 'falha') return 'danger';
  if (value === 'nao-confirmado' || value === 'indeterminado') return 'warning';
  if (value === 'iniciado') return 'info';
  return 'neutral';
}

function antiAuditBuildListQuery(page) {
  const query = new URLSearchParams({
    pagina: String(page),
    limite: String(ANTI_AUDIT_PAGE_SIZE),
  });
  const values = {
    etapa: antiAuditElement('anti-audit-etapa').value,
    resultado: antiAuditElement('anti-audit-resultado').value,
    origemSocket: antiAuditElement('anti-audit-origem').value,
    modo: antiAuditElement('anti-audit-modo').value,
    grupo: antiAuditElement('anti-audit-grupo').value,
    consequencia: antiAuditElement('anti-audit-consequencia').value,
  };
  Object.entries(values).forEach(([key, value]) => {
    if (value) query.set(key, value);
  });
  const inicio = antiAuditElement('anti-audit-inicio').value;
  const fim = antiAuditElement('anti-audit-fim').value;
  // Converte o início/fim do dia no fuso local do navegador para ISO UTC,
  // evitando deslocamento de data entre Mato Grosso e o servidor em UTC.
  if (inicio) query.set('inicio', new Date(inicio + 'T00:00:00').toISOString());
  if (fim) query.set('fim', new Date(fim + 'T23:59:59.999').toISOString());
  return query;
}

async function antiAuditFetchJson(url) {
  const response = await fetch(url, {
    method: 'GET',
    headers: adminHeaders(),
    cache: 'no-store',
    credentials: 'omit',
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 401 || response.status === 403) {
      throw new Error('A sessão administrativa expirou ou não tem autorização. Entre novamente no painel.');
    }
    throw new Error(data.error || 'A API não conseguiu concluir a consulta.');
  }
  return data;
}

function antiAuditRenderIncidents(incidents) {
  const container = antiAuditElement('anti-audit-list');
  if (!container) return;
  antiAuditCurrentIncidents = incidents;
  if (!incidents.length) {
    container.textContent = '';
    antiAuditSetHidden('anti-audit-list', true);
    antiAuditSetHidden('anti-audit-empty', false);
    return;
  }

  const html = incidents.map(incident => {
    const incidentId = typeof incident.incidenteId === 'string' ? incident.incidenteId : '';
    const correlationId = typeof incident.correlacaoId === 'string' ? incident.correlacaoId : '';
    const validIncident = ANTI_AUDIT_INCIDENT_RE.test(incidentId);
    const validCorrelation = ANTI_AUDIT_CORRELATION_RE.test(correlationId);
    const latest = incident.ultimo || {};
    const result = latest.resultado || 'indeterminado';
    const sources = Array.isArray(incident.origensSocket) ? incident.origensSocket : [];
    const sourceLabels = sources.map(antiAuditSocketLabel);
    const moderation = latest.moderacao || {};
    const moderationState = antiAuditModerationState(moderation);
    const consequence = antiAuditConsequenceLabel(moderation.consequenciaFinal);
    const shortId = validIncident
      ? incidentId.slice(0, 10) + '…' + incidentId.slice(-7)
      : 'Identificador indisponível';
    const actions = [
      validIncident
        ? '<button type="button" class="anti-audit-action" data-audit-kind="incident" data-audit-id="' + escapeHtml(incidentId) + '">Ver incidente</button>'
        : '',
      validCorrelation
        ? '<button type="button" class="anti-audit-action anti-audit-action-secondary" data-audit-kind="correlation" data-audit-id="' + escapeHtml(correlationId) + '">Ver fluxo correlacionado</button>'
        : '',
    ].filter(Boolean).join('');
    return [
      '<article class="anti-audit-card">',
      '<div class="anti-audit-card-main">',
      '<div class="anti-audit-card-top">',
      '<span class="anti-audit-card-time">' + escapeHtml(antiAuditDateTime(incident.ultimoEvento)) + '</span>',
      '<span class="anti-audit-status anti-audit-status--' + antiAuditStatusClass(result) + '">' + escapeHtml(antiAuditResultLabel(result)) + '</span>',
      '</div>',
      '<h4>' + escapeHtml(antiAuditGroupLabel(incident.grupo)) + '</h4>',
      '<div class="anti-audit-card-meta">',
      '<span>' + escapeHtml(antiAuditStageLabel(latest.etapa)) + '</span>',
      '<span>' + escapeHtml(String(incident.quantidadeEventos || 0)) + ' eventos</span>',
      '<span>' + escapeHtml(sourceLabels.length ? sourceLabels.join(' + ') : antiAuditSocketLabel(latest.origemSocket)) + '</span>',
      '</div>',
      '<div class="anti-audit-card-reason">' + escapeHtml(latest.acao || latest.motivo || 'Evento de auditoria registado') + '</div>',
      moderationState ? '<div class="anti-audit-card-consequence">Estado: <strong>' + escapeHtml(moderationState) + '</strong></div>' : '',
      moderation.consequenciaFinal ? '<div class="anti-audit-card-consequence">Consequência: <strong>' + escapeHtml(consequence) + '</strong></div>' : '',
      '<div class="anti-audit-card-id">Incidente <code>' + escapeHtml(shortId) + '</code></div>',
      '</div>',
      '<div class="anti-audit-card-actions">' + actions + '</div>',
      '</article>',
    ].join('');
  }).join('');

  container.innerHTML = html;
  antiAuditSetHidden('anti-audit-empty', true);
  antiAuditSetHidden('anti-audit-list', false);
}

function antiAuditRenderPagination() {
  const pagination = antiAuditElement('anti-audit-pagination');
  if (antiAuditPageCount <= 1) {
    antiAuditSetHidden('anti-audit-pagination', true);
    return;
  }
  antiAuditElement('anti-audit-page-info').textContent =
    'Página ' + antiAuditPage + ' de ' + antiAuditPageCount;
  antiAuditElement('anti-audit-prev').disabled = antiAuditPage <= 1;
  antiAuditElement('anti-audit-next').disabled = antiAuditPage >= antiAuditPageCount;
  pagination.classList.remove('hidden');
}

async function antiAuditLoadIncidents(page = 1) {
  const sequence = ++antiAuditRequestSequence;
  antiAuditPage = page;
  antiAuditSetHidden('anti-audit-error', true);
  antiAuditSetHidden('anti-audit-empty', true);
  antiAuditSetHidden('anti-audit-list', true);
  antiAuditSetHidden('anti-audit-pagination', true);
  antiAuditSetHidden('anti-audit-loading', false);
  antiAuditElement('anti-audit-count').textContent = 'Consultando…';
  const startDate = antiAuditElement('anti-audit-inicio').value;
  const endDate = antiAuditElement('anti-audit-fim').value;
  if (startDate && endDate && startDate > endDate) {
    antiAuditSetHidden('anti-audit-loading', true);
    antiAuditElement('anti-audit-count').textContent = '—';
    antiAuditElement('anti-audit-error-message').textContent =
      'A data inicial não pode ser posterior à data final.';
    antiAuditSetHidden('anti-audit-error', false);
    return;
  }

  try {
    const query = antiAuditBuildListQuery(page);
    const data = await antiAuditFetchJson(API + '/admin/anti-link-audit/incidentes?' + query.toString());
    if (sequence !== antiAuditRequestSequence) return;
    const incidents = Array.isArray(data.incidentes) ? data.incidentes : [];
    antiAuditTotal = Number(data.total) || 0;
    antiAuditPageCount = Number(data.paginas) || 0;
    antiAuditElement('anti-audit-count').textContent =
      antiAuditTotal.toLocaleString('pt-BR') + (antiAuditTotal === 1 ? ' incidente' : ' incidentes');
    antiAuditRenderIncidents(incidents);
    antiAuditRenderPagination();
  } catch (error) {
    if (sequence !== antiAuditRequestSequence) return;
    antiAuditElement('anti-audit-error-message').textContent =
      error && error.message ? error.message : 'Não foi possível consultar a auditoria.';
    antiAuditSetHidden('anti-audit-error', false);
  } finally {
    if (sequence === antiAuditRequestSequence) antiAuditSetHidden('anti-audit-loading', true);
  }
}

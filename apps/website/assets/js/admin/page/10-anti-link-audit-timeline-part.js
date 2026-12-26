/* ===== AUDITORIA ANTI-LINK — diagnóstico e linha temporal ===== */
let antiAuditTimelineEvents = [];
let antiAuditTimelineCursor = null;
let antiAuditTimelineTotal = 0;
let antiAuditTimelineMoreLoading = false;

function antiAuditFieldHtml(label, value) {
  if (value === undefined || value === null || value === '') return '';
  let display;
  if (typeof value === 'boolean') display = value ? 'Sim' : 'Não';
  else if (Array.isArray(value)) display = value.filter(Boolean).join(', ');
  else display = String(value);
  if (!display) return '';
  return '<div class="anti-audit-detail-field"><span>' + escapeHtml(label) + '</span><strong>' +
    escapeHtml(display) + '</strong></div>';
}

function antiAuditDetailGroup(title, fields) {
  const content = fields.map(([label, value]) => antiAuditFieldHtml(label, value)).join('');
  if (!content) return '';
  return '<section class="anti-audit-detail-group"><h5>' + escapeHtml(title) +
    '</h5><div class="anti-audit-detail-grid">' + content + '</div></section>';
}

function antiAuditDiagnostics(event) {
  const reception = event.recepcao || {};
  const analysis = event.analise || {};
  const detection = event.deteccao || {};
  const configuration = event.configuracao || {};
  const identity = event.identidade || {};
  const moderation = event.moderacao || {};
  return [
    antiAuditDetailGroup('Recepção', [
      ['Tipo de atualização', reception.tipoUpsert],
      ['Elegível pela política', reception.elegivelPorPolitica],
      ['Elegível para processamento', reception.elegivelParaProcessamento],
      ['Motivo de elegibilidade', reception.motivoElegibilidade],
      ['Payload disponível', reception.payloadDisponivel],
      ['Evento originado pelo próprio socket', reception.fromMe],
      ['Tipo de conversa', reception.tipoJidConversa],
      ['ID da mensagem disponível', reception.idMensagemDisponivel],
      ['Correlação confiável', reception.correlacaoConfiavel],
      ['Socket principal disponível', reception.socketPrincipalDisponivel],
    ]),
    antiAuditDetailGroup('Análise e normalização', [
      ['Campos de texto extraídos', analysis.quantidadeCamposTexto],
      ['Caracteres extraídos', analysis.caracteresExtraidos],
      ['Caracteres após normalização', analysis.caracteresNormalizados],
      ['Texto alterado', analysis.textoAlterado],
      ['Normalização NFKC alterou o texto', analysis.nfkcAlterouTexto],
      ['Caracteres invisíveis identificados', analysis.caracteresFormatacaoInvisivel],
      ['Esquemas ofuscados', analysis.esquemasObfuscados],
      ['Separadores de domínio ofuscados', analysis.separadoresDominioObfuscados],
      ['Metadados de pagamento presentes', analysis.metadadosPagamentoPresentes],
      ['Campos de pagamento analisados', analysis.quantidadeCamposUrlPagamento],
      ['Campos de texto analisados', analysis.camposTextoExtraidos],
      ['Campos de pagamento analisados', analysis.camposUrlPagamento],
    ]),
    antiAuditDetailGroup('Detecção', [
      ['Tipo de sinal', detection.tipo],
      ['Regra', detection.regra],
      ['Quantidade de sinais', detection.quantidadeSinais],
      ['Indicadores', detection.indicadores],
      ['Campos analisados', detection.camposAnalisados],
      ['Convite nativo de grupo', detection.conviteGrupoNativo],
      ['Menção externa a grupos', detection.gruposMencionadosExternos],
      ['Link de convite WhatsApp', detection.linkConviteWhatsApp],
      ['Spam de migração', detection.spamMigracaoGrupo],
      ['Mensagem de pagamento', detection.mensagemPagamento],
      ['Link bloqueado', detection.linkBloqueado],
    ]),
    antiAuditDetailGroup('Configuração aplicada', [
      ['Anti-Link activo', configuration.antiLinkAtivo],
      ['Anti-convites activo', configuration.antiLinkGpAtivo],
      ['Modo Anti-Link', configuration.antiLinkMode ? antiAuditModeLabel(configuration.antiLinkMode) : null],
      ['Modo Anti-convites', configuration.antiLinkGpMode ? antiAuditModeLabel(configuration.antiLinkGpMode) : null],
      ['Links permitidos', configuration.quantidadeLinksPermitidos],
      ['Origem da configuração', configuration.origemConfiguracao],
    ]),
    antiAuditDetailGroup('Identidade e permissões', [
      ['Estado da identificação', identity.estado],
      ['Tipo do remetente', identity.tipoRemetente],
      ['Tipo do participante', identity.tipoParticipante],
      ['Fonte de validação', identity.fonteValidacao],
      ['Papel no grupo', identity.papelNoGrupo],
      ['Verificação administrativa', identity.verificacaoAdmin],
      ['Identidades alternativas verificadas', identity.quantidadeIdentidadesAlternativas],
    ]),
    antiAuditDetailGroup('Consequência de moderação', [
      ['Operação', moderation.operacao],
      ['Estado', antiAuditModerationState(moderation)],
      ['Modo solicitado', antiAuditModeLabel(moderation.modoSolicitado)],
      ['Modo executado', antiAuditModeLabel(moderation.modoExecutado)],
      ['Filtros que solicitaram', moderation.fontesFiltros],
      ['Tentativa realizada', moderation.tentativa],
      ['Contingência utilizada', moderation.contingencia],
      ['Tipo de identidade de destino', moderation.alvoTipo],
      ['Código de resposta', moderation.codigoResposta],
      ['Resposta recebida', moderation.respostaRecebida],
      ['Resposta correspondeu ao alvo', moderation.alvoCorrespondenteResposta],
      ['Confirmação explícita do WhatsApp', moderation.confirmadoPeloWhatsapp],
      ['Consequência final', antiAuditConsequenceLabel(moderation.consequenciaFinal)],
    ]),
  ].join('');
}

function antiAuditRenderTimeline(events) {
  const container = antiAuditElement('anti-audit-timeline-list');
  if (!events.length) {
    container.textContent = '';
    antiAuditSetHidden('anti-audit-timeline-list', true);
    antiAuditSetHidden('anti-audit-timeline-empty', false);
    return;
  }
  const html = events.map((event, index) => {
    const result = event.resultado || 'indeterminado';
    const actor = antiAuditActorLabel(event.ator);
    const socket = antiAuditSocketLabel(event.origemSocket);
    const details = antiAuditDiagnostics(event);
    const summary = antiAuditModerationState(event.moderacao);
    const eventName = event.acao || antiAuditStageLabel(event.etapa);
    return [
      '<article class="anti-audit-event">',
      '<div class="anti-audit-event-rail"><span class="anti-audit-event-dot"></span><span class="anti-audit-event-index">' +
        String(index + 1).padStart(2, '0') + '</span></div>',
      '<div class="anti-audit-event-body">',
      '<div class="anti-audit-event-top">',
      '<span class="anti-audit-event-time">' + escapeHtml(antiAuditDateTime(event.timestamp)) + '</span>',
      '<span class="anti-audit-status anti-audit-status--' + antiAuditStatusClass(result) + '">' +
        escapeHtml(antiAuditResultLabel(result)) + '</span>',
      '</div>',
      '<h4>' + escapeHtml(antiAuditStageLabel(event.etapa)) + ' · ' + escapeHtml(eventName) + '</h4>',
      '<div class="anti-audit-event-meta">',
      '<span>' + escapeHtml(socket) + '</span><span>Responsável: ' + escapeHtml(actor) + '</span>',
      '</div>',
      event.motivo ? '<p class="anti-audit-event-reason">' + escapeHtml(event.motivo) + '</p>' : '',
      summary ? '<div class="anti-audit-moderation-state">Estado da consequência: <strong>' +
        escapeHtml(summary) + '</strong></div>' : '',
      details ? '<details class="anti-audit-event-details"><summary>Ver diagnóstico técnico sanitizado</summary>' +
        '<div class="anti-audit-diagnostics">' + details + '</div></details>' : '',
      '</div></article>',
    ].join('');
  }).join('');
  container.innerHTML = html;
  antiAuditSetHidden('anti-audit-timeline-empty', true);
  antiAuditSetHidden('anti-audit-timeline-list', false);
}

function antiAuditTimelinePath(kind, id) {
  return kind === 'correlation'
    ? '/admin/anti-link-audit/correlacao/' + encodeURIComponent(id)
    : '/admin/anti-link-audit/incidentes/' + encodeURIComponent(id);
}

function antiAuditUpdateTimelinePagination() {
  const button = antiAuditElement('btn-anti-audit-timeline-more');
  if (!antiAuditTimelineCursor) {
    antiAuditSetHidden('anti-audit-timeline-more', true);
    return;
  }
  antiAuditElement('anti-audit-timeline-limit').textContent =
    'Exibindo ' + antiAuditTimelineEvents.length.toLocaleString('pt-BR') +
    ' de ' + antiAuditTimelineTotal.toLocaleString('pt-BR') + ' eventos.';
  button.disabled = antiAuditTimelineMoreLoading;
  button.textContent = antiAuditTimelineMoreLoading ? 'Carregando…' : 'Carregar eventos anteriores';
  antiAuditSetHidden('anti-audit-timeline-more', false);
}

async function antiAuditLoadTimeline(kind, id) {
  const valid = kind === 'incident'
    ? ANTI_AUDIT_INCIDENT_RE.test(id)
    : kind === 'correlation' && ANTI_AUDIT_CORRELATION_RE.test(id);
  if (!valid) return;
  const sequence = ++antiAuditTimelineSequence;
  antiAuditActiveTimeline = { kind, id };
  antiAuditTimelineEvents = [];
  antiAuditTimelineCursor = null;
  antiAuditTimelineTotal = 0;
  antiAuditTimelineMoreLoading = false;
  antiAuditSetHidden('anti-audit-timeline-panel', false);
  antiAuditSetHidden('anti-audit-timeline-error', true);
  antiAuditSetHidden('anti-audit-timeline-empty', true);
  antiAuditSetHidden('anti-audit-timeline-list', true);
  antiAuditSetHidden('anti-audit-timeline-more', true);
  antiAuditSetHidden('anti-audit-timeline-loading', false);
  antiAuditElement('anti-audit-timeline-title').textContent =
    kind === 'correlation' ? 'Fluxo correlacionado dos sockets' : 'Linha temporal do incidente';
  antiAuditElement('anti-audit-timeline-subtitle').textContent =
    kind === 'correlation'
      ? 'Eventos ligados pela mesma correlação entre Tico principal e Sentinela.'
      : 'Eventos cronológicos associados a este incidente.';
  antiAuditElement('anti-audit-timeline-panel').scrollIntoView({ behavior: 'smooth', block: 'start' });
  try {
    const query = new URLSearchParams({ limite: String(ANTI_AUDIT_TIMELINE_LIMIT) });
    const data = await antiAuditFetchJson(
      API + antiAuditTimelinePath(kind, id) + '?' + query.toString()
    );
    if (sequence !== antiAuditTimelineSequence) return;
    antiAuditTimelineEvents = Array.isArray(data.eventos) ? data.eventos : [];
    antiAuditTimelineCursor = data.temMaisAntigos && typeof data.proximoCursor === 'string'
      ? data.proximoCursor : null;
    antiAuditTimelineTotal = Number(data.total) || antiAuditTimelineEvents.length;
    antiAuditRenderTimeline(antiAuditTimelineEvents);
    antiAuditUpdateTimelinePagination();
  } catch (error) {
    if (sequence !== antiAuditTimelineSequence) return;
    antiAuditElement('anti-audit-timeline-error').textContent =
      error && error.message ? error.message : 'Não foi possível carregar a linha temporal.';
    antiAuditSetHidden('anti-audit-timeline-error', false);
  } finally {
    if (sequence === antiAuditTimelineSequence) antiAuditSetHidden('anti-audit-timeline-loading', true);
  }
}

async function antiAuditLoadOlderTimeline() {
  const active = antiAuditActiveTimeline;
  const cursor = antiAuditTimelineCursor;
  if (!active || !cursor || antiAuditTimelineMoreLoading) return;

  const sequence = antiAuditTimelineSequence;
  antiAuditTimelineMoreLoading = true;
  antiAuditSetHidden('anti-audit-timeline-error', true);
  antiAuditSetHidden('anti-audit-timeline-loading', false);
  antiAuditUpdateTimelinePagination();
  try {
    const query = new URLSearchParams({
      limite: String(ANTI_AUDIT_TIMELINE_LIMIT),
      cursor,
    });
    const data = await antiAuditFetchJson(
      API + antiAuditTimelinePath(active.kind, active.id) + '?' + query.toString()
    );
    if (sequence !== antiAuditTimelineSequence) return;

    const olderEvents = Array.isArray(data.eventos) ? data.eventos : [];
    const knownIds = new Set(antiAuditTimelineEvents.map(event => event.id).filter(Boolean));
    const uniqueOlder = olderEvents.filter(event => !event.id || !knownIds.has(event.id));
    antiAuditTimelineEvents = [...uniqueOlder, ...antiAuditTimelineEvents];
    antiAuditTimelineCursor = data.temMaisAntigos && typeof data.proximoCursor === 'string'
      ? data.proximoCursor : null;
    antiAuditTimelineTotal = Number(data.total) || antiAuditTimelineTotal;
    antiAuditRenderTimeline(antiAuditTimelineEvents);
    antiAuditUpdateTimelinePagination();
  } catch (error) {
    if (sequence !== antiAuditTimelineSequence) return;
    antiAuditElement('anti-audit-timeline-error').textContent =
      error && error.message ? error.message : 'Não foi possível carregar eventos anteriores.';
    antiAuditSetHidden('anti-audit-timeline-error', false);
  } finally {
    if (sequence === antiAuditTimelineSequence) {
      antiAuditTimelineMoreLoading = false;
      antiAuditSetHidden('anti-audit-timeline-loading', true);
      antiAuditUpdateTimelinePagination();
    }
  }
}

function antiAuditOpen() {
  antiAuditPopulateGroups();
  void antiAuditLoadIncidents(1);
}

const antiAuditOriginalActivateTab = ativarAba;
ativarAba = function (aba) {
  antiAuditOriginalActivateTab(aba);
  if (aba === 'auditoria') antiAuditOpen();
};

antiAuditElement('btn-anti-audit-refresh').addEventListener('click', () => {
  void antiAuditLoadIncidents(antiAuditPage);
});
antiAuditElement('btn-anti-audit-apply').addEventListener('click', () => {
  antiAuditSetHidden('anti-audit-timeline-panel', true);
  void antiAuditLoadIncidents(1);
});
antiAuditElement('btn-anti-audit-reset').addEventListener('click', () => {
  [
    'anti-audit-inicio', 'anti-audit-fim', 'anti-audit-etapa', 'anti-audit-resultado',
    'anti-audit-origem', 'anti-audit-modo', 'anti-audit-grupo', 'anti-audit-consequencia',
  ].forEach(id => { antiAuditElement(id).value = ''; });
  antiAuditSetHidden('anti-audit-timeline-panel', true);
  void antiAuditLoadIncidents(1);
});
antiAuditElement('btn-anti-audit-retry').addEventListener('click', () => {
  void antiAuditLoadIncidents(antiAuditPage);
});
antiAuditElement('anti-audit-prev').addEventListener('click', () => {
  if (antiAuditPage > 1) void antiAuditLoadIncidents(antiAuditPage - 1);
});
antiAuditElement('anti-audit-next').addEventListener('click', () => {
  if (antiAuditPage < antiAuditPageCount) void antiAuditLoadIncidents(antiAuditPage + 1);
});
antiAuditElement('btn-anti-audit-close-timeline').addEventListener('click', () => {
  ++antiAuditTimelineSequence;
  antiAuditActiveTimeline = null;
  antiAuditTimelineEvents = [];
  antiAuditTimelineCursor = null;
  antiAuditTimelineTotal = 0;
  antiAuditTimelineMoreLoading = false;
  antiAuditSetHidden('anti-audit-timeline-panel', true);
});
antiAuditElement('btn-anti-audit-timeline-more').addEventListener('click', () => {
  void antiAuditLoadOlderTimeline();
});
document.addEventListener('tico-admin-groups-loaded', () => {
  antiAuditPopulateGroups();
  if (antiAuditCurrentIncidents.length) antiAuditRenderIncidents(antiAuditCurrentIncidents);
});

antiAuditElement('anti-audit-list').addEventListener('click', event => {
  const button = event.target.closest('[data-audit-kind][data-audit-id]');
  if (!button) return;
  void antiAuditLoadTimeline(button.dataset.auditKind, button.dataset.auditId);
});

'use strict';

(() => {
  const { request, group } = window.TicoGroupPanelApi;
  const $ = id => document.getElementById(id);
  const section = $('gp-section');
  const heading = $('gp-heading');
  const search = $('gp-search');
  const directory = $('gp-directory');
  const status = $('gp-status');
  const tabs = [...document.querySelectorAll('.gp-tabs button')];
  const state = { groups: [], id: null, tab: 'overview', controller: null, generation: 0, busy: false, refreshSeq: 0, accountToken: window.sessionStorage.getItem('piro_jwt') };
  const roles = { owner: 'Proprietário', admin: 'Administrador', moderator: 'Moderador Tico', member: 'Membro' };
  const labels = {
    overview: ['Visão geral', 'Acompanhe os principais números e o estado do Tico no seu grupo.'],
    security: ['Segurança', 'Controle quais mensagens podem circular e a consequência de cada infração.'],
    automation: ['Automações', 'Organize respostas automáticas, horários do grupo e mensagens programadas.'],
    settings: ['Configurações', 'Personalize a experiência, mensagens e atividade do seu grupo.'],
    members: ['Membros', 'Consulte os participantes atuais e as ações disponíveis.'],
    activity: ['Atividade semanal', 'Acompanhe a participação no ciclo semanal vigente.'],
    audit: ['Auditoria Anti-Link', 'Consulte incidentes recentes e os eventos associados.'],
  };
  const modes = { del: 'Apagar', adv: 'Advertir', ban: 'Remover', adv_del: 'Advertir e apagar' };
  const auditStages = { recepcao: 'Recepção', deduplicacao: 'Deduplicação', encaminhamento: 'Encaminhamento', analise: 'Análise', extracao: 'Extração', deteccao: 'Detecção', configuracao: 'Configuração', identidade: 'Identidade', decisao: 'Decisão', exclusao: 'Exclusão', remocao: 'Remoção', notificacao: 'Notificação', erro: 'Erro' };
  const auditLabels = { configuracao: 'Configurações alteradas', 'remover-participante': 'Remoção de participante', 'gatilho-add': 'Gatilho adicionado', 'gatilho-edit': 'Gatilho editado', 'gatilho-remove': 'Gatilho removido', 'mensagem-programada-add': 'Mensagem programada criada', 'mensagem-programada-edit': 'Mensagem programada editada', 'mensagem-programada-pause': 'Mensagem pausada', 'mensagem-programada-resume': 'Mensagem retomada', 'mensagem-programada-cancel': 'Mensagem cancelada', mute: 'Participante silenciado', unmute: 'Silêncio removido', 'clear-warnings': 'Advertências zeradas', concluida: 'Confirmada', falha: 'Não confirmada' };
  const format = n => Number(n || 0).toLocaleString('pt-BR');
  const date = value => value ? new Date(value).toLocaleString('pt-BR') : '—';
  function el(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = String(text);
    return node;
  }
  function message(text, kind = '') {
    status.textContent = text || '';
    status.dataset.state = kind;
  }
  function button(text, handler, secondary = false, danger = false) {
    const node = el('button', 'gp-button' + (secondary ? ' gp-secondary' : '') + (danger ? ' gp-danger' : ''), text);
    node.type = 'button';
    node.addEventListener('click', handler);
    return node;
  }
  function card(title, description) {
    const node = el('article', 'gp-card');
    if (title) node.append(el('h3', '', title));
    if (description) node.append(el('p', '', description));
    return node;
  }
  function row(label, detail, right) {
    const node = el('div', 'gp-row');
    const left = el('div');
    left.append(el('strong', '', label));
    if (detail) left.append(el('small', '', detail));
    node.append(left);
    if (right) node.append(right);
    return node;
  }
  function badge(text) { return el('span', 'gp-badge', text); }
  function stat(label, value) {
    const node = el('article', 'gp-card gp-stat');
    node.append(el('span', '', label), el('strong', '', value));
    return node;
  }
  function grid(...items) {
    const node = el('div', 'gp-grid');
    node.append(...items);
    return node;
  }
  function noRows(target, text) { target.append(el('p', 'gp-note', text)); }
  function setBusy(busy) {
    state.busy = busy;
    search.disabled = busy;
    directory.querySelectorAll('button').forEach(node => { node.disabled = busy; });
    $('gp-refresh').disabled = busy;
    tabs.forEach(tab => { tab.disabled = busy; });
    if (busy) section.querySelectorAll('button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled)').forEach(node => { node.dataset.gpBusy = 'true'; node.disabled = true; });
    else section.querySelectorAll('[data-gp-busy]').forEach(node => { node.disabled = false; delete node.dataset.gpBusy; });
  }
  function contextError(error) {
    if (error?.name === 'AbortError') return;
    if (error.status === 401 || error.status === 403) {
      state.controller?.abort();
      state.generation++;
      section.replaceChildren();
      message(error.message + ' Atualize os grupos ou entre novamente.', 'error');
      return;
    }
    message(error.name === 'TimeoutError' ? 'A consulta demorou além do esperado. Tente novamente.' : error.message || 'Não foi possível carregar esta seção. Tente novamente.', 'error');
  }
  function selected() { return state.groups.find(item => item.id === state.id); }
  async function save(patch) {
    if (state.busy) return;
    const id = state.id;
    setBusy(true);
    message('Salvando alterações...');
    try {
      const data = await request(group(id) + '/config', { method: 'PATCH', body: patch });
      if (state.id !== id) return;
      if (!await openSection(state.tab, true)) {
        message('Configurações salvas. ' + status.textContent, 'error');
        return;
      }
      message(data.auditSaved === false ? 'Configurações salvas, mas o registro de auditoria está indisponível.' : 'Configurações salvas.', 'success');
    } catch (error) { contextError(error); }
    finally { setBusy(false); }
  }
  async function mutateAutomation(endpoint, body, success) {
    if (state.busy) return;
    const id = state.id;
    setBusy(true); message('Salvando alterações...');
    try {
      const result = await request(group(id) + endpoint, { method: 'POST', body });
      if (state.id !== id) return;
      if (!await openSection('automation', true)) return;
      message(result.auditSaved === false ? success + ' O registro de auditoria está indisponível.' : success, 'success');
    } catch (error) { contextError(error); }
    finally { setBusy(false); }
  }
  function automationForm(title, fields, submit, cancel) {
    const form = el('form', 'gp-editor');
    form.append(el('h4', '', title), ...fields.map(f => f.wrap));
    const bar = el('div', 'gp-actions');
    if (cancel) bar.append(button('Cancelar', cancel, true));
    const submitBtn = el('button', 'gp-button', 'Salvar'); submitBtn.type = 'submit';
    bar.append(submitBtn); form.append(bar);
    form.addEventListener('submit', event => { event.preventDefault(); if (!state.busy) submit(); });
    return form;
  }
  function triggerEditor(target, item = null) {
    const phrase = inputField('Frase reconhecida', item?.phrase || '', 'text', { maxlength: 80, required: '' });
    const response = inputField('Resposta automática', item?.response || '', 'textarea', { maxlength: 500, required: '' });
    target.replaceChildren(automationForm(item ? 'Editar gatilho' : 'Novo gatilho', [phrase, response],
      () => mutateAutomation('/triggers', { action: item ? 'edit' : 'add', phrase: phrase.field.value, response: response.field.value,
        ...(item ? { previous: item.phrase } : {}) }, 'Gatilho salvo.'), () => target.replaceChildren()));
    phrase.field.focus();
  }
  function scheduleEditor(target, item = null) {
    const time = inputField('Horário (Brasília)', item?.time || '', 'time', { required: '' });
    const text = inputField('Mensagem', item?.message || '', 'textarea', { maxlength: 1000, required: '' });
    const days = el('fieldset', 'gp-day-field'); days.append(el('legend', 'gp-label', 'Dias da semana (nenhum selecionado = todos os dias)'));
    const checks = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'].map((name, i) => {
      const label = el('label', 'gp-day'); const check = el('input'); check.type = 'checkbox'; check.value = i;
      check.checked = (item?.weekdays || []).includes(i); label.append(check, el('span', '', name)); days.append(label); return check;
    });
    target.replaceChildren(automationForm(item ? 'Editar mensagem' : 'Nova mensagem programada',
      [time, { wrap: days }, text], () => mutateAutomation('/schedules', { action: item ? 'edit' : 'add',
        ...(item ? { id: item.id } : {}), time: time.field.value, weekdays: checks.filter(c => c.checked).map(c => Number(c.value)),
        message: text.field.value }, 'Mensagem programada salva.'), () => target.replaceChildren()));
    time.field.focus();
  }
  async function renderAutomation(signal) {
    const data = await request(group(state.id) + '/automation', { signal });
    if (data.plan !== 'full') return [card('Automações indisponíveis', data.plan === 'limited' ? 'O grupo precisa de acesso completo ao Tico.' : 'Não foi possível confirmar o plano.')];
    const cfg = data.config;
    const hours = card('Abertura e fechamento', 'Defina dois horários distintos. A programação é diária, no fuso ' + data.timeZone + '.');
    const opening = inputField('Abertura do grupo', cfg.horaAbrir, 'time');
    const closing = inputField('Fechamento do grupo', cfg.horaFechar, 'time');
    const timeGrid = el('div', 'gp-form-grid'); timeGrid.append(opening.wrap, closing.wrap);
    const enabled = el('input', 'gp-toggle'); enabled.type = 'checkbox'; enabled.checked = cfg.autoFecharAtivo;
    enabled.setAttribute('aria-label', 'Ativar abertura e fechamento automáticos');
    if (!data.botAdmin) {
      enabled.disabled = !cfg.autoFecharAtivo;
      hours.append(el('p', 'gp-note', 'O Tico precisa ser administrador para ativar a programação.'));
    }
    hours.append(row('Automação diária', 'Salve para aplicar os horários.', enabled), timeGrid);
    actions(hours, () => {
      if (enabled.checked && (!opening.field.value || !closing.field.value || opening.field.value === closing.field.value)) {
        message('Informe dois horários diferentes para ativar a automação.', 'error'); return;
      }
      save({ autoFecharAtivo: enabled.checked, horaAbrir: opening.field.value, horaFechar: closing.field.value });
    });
    const triggers = card('Gatilhos e respostas', 'Uma resposta automática é enviada quando a frase cadastrada aparece em uma mensagem. Não diferencia acentos ou maiúsculas.');
    triggers.append(switchField('Respostas automáticas', cfg.gatilhosAtivo ? 'Ativas' : 'Desativadas', cfg.gatilhosAtivo, v => save({ gatilhosAtivo: v })));
    const triggerForm = el('div');
    const triggerToolbar = el('div', 'gp-toolbar'); triggerToolbar.append(badge(data.triggers.length + ' / ' + data.triggerLimit + ' gatilhos'));
    const addTrigger = button('Novo gatilho', () => triggerEditor(triggerForm)); addTrigger.disabled = data.triggers.length >= data.triggerLimit;
    triggerToolbar.append(addTrigger); triggers.append(triggerToolbar, triggerForm);
    for (const item of data.triggers) {
      const control = el('div', 'gp-control');
      control.append(button('Editar', () => triggerEditor(triggerForm, item), true), button('Remover', () => {
        if (window.confirm('Remover esta resposta automática?')) mutateAutomation('/triggers', { action: 'remove', previous: item.phrase }, 'Gatilho removido.');
      }, false, true));
      triggers.append(row(item.phrase, item.response, control));
    }
    if (!data.triggers.length) noRows(triggers, 'Nenhum gatilho cadastrado. Crie uma resposta para começar.');
    const scheduled = card('Mensagens programadas', 'Configure comunicados recorrentes no próprio grupo, sem alterar a assinatura ou o plano.');
    if (!data.scheduled.available) scheduled.append(el('p', 'gp-note', data.scheduled.reason));
    else {
      const items = data.scheduled.items || [], scheduleForm = el('div');
      const toolbar = el('div', 'gp-toolbar');
      const active = items.filter(item => item.status === 'active').length;
      const add = button('Nova mensagem', () => scheduleEditor(scheduleForm)); add.disabled = active >= 10;
      toolbar.append(badge(active + ' / 10 ativas'), add); scheduled.append(toolbar, scheduleForm);
      for (const item of items) {
        const entry = el('article', 'gp-scheduled-entry');
        const info = el('div', 'gp-scheduled-heading');
        info.append(el('strong', '', item.time + ' · ' + ((item.weekdays || []).length ? item.weekdays.map(i => ['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'][i]).join(', ') : 'Todos os dias')),
          badge(item.status === 'paused' ? 'Pausada' : 'Ativa'));
        entry.append(info, el('p', 'gp-scheduled-text', item.message));
        const bar = el('div', 'gp-actions');
        bar.append(button('Editar', () => scheduleEditor(scheduleForm, item), true),
          button(item.status === 'paused' ? 'Retomar' : 'Pausar', () => mutateAutomation('/schedules', { action: item.status === 'paused' ? 'resume' : 'pause', id: item.id }, 'Estado atualizado.'), true),
          button('Cancelar envio', () => { if (window.confirm('Cancelar permanentemente esta mensagem programada?')) mutateAutomation('/schedules', { action: 'cancel', id: item.id }, 'Mensagem cancelada.'); }, false, true));
        entry.append(bar); scheduled.append(entry);
      }
      if (!items.length) noRows(scheduled, 'Nenhuma mensagem programada neste grupo.');
    }
    return [hours, triggers, scheduled];
  }
  function switchField(label, description, value, onChange) {
    const input = el('input', 'gp-toggle'); input.type = 'checkbox'; input.checked = !!value;
    input.setAttribute('aria-label', label);
    input.addEventListener('change', () => {
      const requested = input.checked;
      input.checked = !!value;
      onChange(requested);
    });
    return row(label, description, input);
  }
  function inputField(label, value, type = 'text', options = {}) {
    const wrap = el('div', 'gp-field');
    const field = type === 'textarea' ? el('textarea', 'gp-textarea') : el('input', 'gp-input');
    if (type !== 'textarea') field.type = type;
    field.value = value ?? '';
    field.setAttribute('aria-label', label);
    for (const [key, val] of Object.entries(options)) field.setAttribute(key, val);
    const caption = el('label', 'gp-label', label);
    caption.append(field); wrap.append(caption);
    return { wrap, field };
  }
  function actions(node, handler, text = 'Salvar alterações') {
    const bar = el('div', 'gp-actions');
    bar.append(button(text, () => {
      for (const field of node.querySelectorAll('input, textarea, select')) if (!field.reportValidity()) return;
      handler();
    })); node.append(bar);
  }
  async function renderOverview(signal) {
    const data = await request(group(state.id) + '/overview', { signal });
    const permission = card('Status do Tico', data.botAdmin
      ? 'O Tico está presente e possui permissão administrativa para moderar o grupo.'
      : 'O Tico está presente, mas não é administrador. Ações de moderação podem ficar indisponíveis.');
    permission.append(row('Seu cargo', 'Permissão verificada no WhatsApp', badge(roles[data.role] || data.role)));
    permission.append(row('Acesso do grupo', 'Recursos do plano atual', badge(data.plan === 'full' ? 'Completo' : data.plan === 'limited' ? 'Limitado' : 'Não confirmado')));
    return [grid(stat('Participantes', format(data.members)), stat('Administradores', format(data.admins)),
      stat('Filtros ativos', format(data.activeFilters))), permission,
      card('Atividade semanal', data.weeklyActivity ? 'Fiscalização semanal ativa.' : 'Fiscalização semanal desativada.')];
  }
  function renderSecurity(data) {
    if (data.plan !== 'full') return [card('Recursos de segurança', data.plan === 'limited' ? 'Os filtros de segurança exigem acesso completo do Tico neste grupo.' : 'Não foi possível confirmar o plano deste grupo. Atualize e tente novamente.')];
    const cfg = data.config, pending = {};
    const filters = card('Filtros de mensagens', 'Selecione os filtros e a ação correspondente. As mudanças serão aplicadas ao salvar.');
    for (const filter of data.filters) {
      const ctrl = el('div', 'gp-control');
      const toggle = el('input', 'gp-toggle');
      toggle.type = 'checkbox'; toggle.checked = !!cfg[filter.active];
      toggle.setAttribute('aria-label', 'Ativar ' + filter.title);
      const mode = el('select', 'gp-select');
      mode.setAttribute('aria-label', 'Consequência de ' + filter.title);
      for (const [value, label] of Object.entries(modes)) {
        const option = el('option', '', label); option.value = value; mode.append(option);
      }
      mode.value = cfg[filter.mode];
      toggle.addEventListener('change', () => { pending[filter.active] = toggle.checked; });
      mode.addEventListener('change', () => { pending[filter.mode] = mode.value; });
      ctrl.append(toggle, mode); filters.append(row(filter.title, null, ctrl));
    }
    actions(filters, () => {
      if (Object.keys(pending).length) save(pending); else message('Nenhuma alteração pendente.');
    });
    const words = card('Palavras proibidas', 'Configure até 100 expressões para o Anti-Palavrão, uma por linha.');
    const input = inputField('Lista de palavras', cfg.antiPalavrasProibidas.join('\n'), 'textarea');
    words.append(input.wrap);
    actions(words, () => save({ antiPalavrasProibidas: input.field.value.split('\n').map(x => x.trim()).filter(Boolean) }));
    const rate = card('Ritmo de mensagens', 'Limites gerais para reduzir mensagens repetitivas e excesso de envios.');
    rate.append(switchField('Slow mode', 'Limita a frequência de mensagens.', cfg.slowModeAtivo,
      v => save({ slowModeAtivo: v })));
    rate.append(switchField('Anti-Flood', cfg.atividadeSemanalAtiva ? 'A atividade semanal tem regras próprias de Anti-Flood.' : 'Controla o volume de mensagens.', cfg.antiFloodAtivo,
      v => save({ antiFloodAtivo: v })));
    const delay = inputField('Intervalo do slow mode (segundos)', cfg.slowModeSegundos, 'number', { min: 1, max: 3600 });
    const max = inputField('Mensagens por janela', cfg.antiFloodLimite, 'number', { min: 5, max: 50 });
    const windowTime = inputField('Janela do Anti-Flood (segundos)', cfg.antiFloodJanelaMs / 1000, 'number', { min: 5, max: 60 });
    rate.append(delay.wrap, max.wrap, windowTime.wrap);
    actions(rate, () => save({ slowModeSegundos: Number(delay.field.value), antiFloodLimite: Number(max.field.value),
      antiFloodJanelaMs: Number(windowTime.field.value) * 1000 }));
    return [filters, words, rate];
  }
  function renderSettings(data) {
    const cfg = data.config;
    const general = card('Preferências gerais');
    const prefix = inputField('Prefixo dos comandos', cfg.prefixo, 'text', { maxlength: 2 });
    general.append(prefix.wrap);
    actions(general, () => save({ prefixo: prefix.field.value }), 'Salvar prefixo');
    if (data.plan !== 'full') return [general, card('Outras configurações', data.plan === 'limited' ? 'As demais configurações exigem acesso completo do Tico.' : 'Não foi possível confirmar o plano. O prefixo permanece disponível.')];
    general.append(switchField('Experiência (XP)', 'Permite progressão de níveis neste grupo.', cfg.xpAtivo, v => save({ xpAtivo: v })));
    const welcome = card('Boas-vindas e regras', 'Personalize a apresentação para novos participantes.');
    const text = inputField('Mensagem de boas-vindas em texto', cfg.boasVindasTextoMensagem, 'textarea', { maxlength: 5000 });
    const photo = inputField('Legenda de boas-vindas com imagem', cfg.boasVindasFotoMensagem, 'textarea', { maxlength: 5000 });
    const rules = inputField('Regras do grupo', cfg.regras, 'textarea', { maxlength: 5000 });
    const welcomeMode = el('select', 'gp-select');
    welcomeMode.setAttribute('aria-label', 'Formato das boas-vindas');
    for (const [value, label] of Object.entries({ off: 'Desativado', texto: 'Texto / padrão', foto: 'Mídia personalizada' })) {
      const option = el('option', '', label); option.value = value; welcomeMode.append(option);
    }
    welcomeMode.value = cfg.boasVindasModo;
    welcome.append(row('Formato das boas-vindas', 'Escolha um formato ou desative o sistema.', welcomeMode), text.wrap, photo.wrap, rules.wrap);
    actions(welcome, () => save({ boasVindasModo: welcomeMode.value, boasVindasTextoMensagem: text.field.value, boasVindasFotoMensagem: photo.field.value, regras: rules.field.value }));
    const activity = card('Atividade semanal', 'O ciclo semanal e as regras Anti-Flood continuam sendo gerenciados pelo Tico.');
    activity.append(switchField('Fiscalização semanal', '', cfg.atividadeSemanalAtiva, v => save({ atividadeSemanalAtiva: v })));
    const goal = inputField('Meta mínima de mensagens', cfg.atividadeMinimaSemanal, 'number', { min: 1, max: 10000 });
    activity.append(goal.wrap); actions(activity, () => save({ atividadeMinimaSemanal: Number(goal.field.value) }));
    return [general, welcome, activity];
  }
  async function loadMembers(signal, page = 1, query = '') {
    const groupId = state.id;
    const result = await request(group(groupId) + '/members?page=' + page + '&q=' + encodeURIComponent(query), { signal });
    const node = card('Participantes', format(result.total) + ' encontrados');
    const toolbar = el('div', 'gp-toolbar');
    const search = el('input', 'gp-input');
    search.type = 'search'; search.placeholder = 'Buscar por nome'; search.value = query; search.setAttribute('aria-label', 'Buscar participante');
    const go = () => reloadMembers(1, search.value);
    search.addEventListener('keydown', event => { if (event.key === 'Enter') go(); });
    toolbar.append(search, button('Buscar', go, true)); node.append(toolbar);
    for (const item of result.members) {
      const ctrl = el('div', 'gp-control'); ctrl.append(badge(roles[item.role] || 'Membro'));
      if (item.muted) ctrl.append(badge('Silenciado'));
      const moderate = async (action, prompt, success) => {
        if (state.busy || state.id !== groupId || !window.confirm(prompt)) return;
        setBusy(true); message('Aplicando alteração...');
        try {
          const data = await request(group(groupId) + '/members/' + encodeURIComponent(item.ref) + '/moderate', { method: 'POST', body: { action } });
          if (!await reloadMembers(page, query, true)) return;
          message(data.auditSaved === false ? success + ' O registro de auditoria falhou.' : success, 'success');
        } catch (error) { contextError(error); }
        finally { setBusy(false); }
      };
      if (item.canMute) ctrl.append(button(item.muted ? 'Desmutar' : 'Silenciar', () => moderate(item.muted ? 'unmute' : 'mute',
        item.muted ? 'Liberar ' + item.name + '?' : 'Silenciar ' + item.name + '? Se voltar a falar, o Tico poderá removê-lo.',
        item.muted ? 'Participante liberado.' : 'Participante silenciado.'), true));
      if (item.canClearWarnings) ctrl.append(button('Zerar advertências', () => moderate('clear-warnings',
        'Zerar as advertências de ' + item.name + ' apenas neste grupo?', 'Advertências zeradas.'), true));
      if (item.canRemove) ctrl.append(button('Remover', async () => {
        if (state.busy || state.id !== groupId || !window.confirm('Remover ' + item.name + ' deste grupo?')) return;
        setBusy(true); message('Enviando solicitação ao WhatsApp...');
        try {
          const data = await request(group(groupId) + '/members/' + encodeURIComponent(item.ref) + '/remove', { method: 'POST' });
          if (!await reloadMembers(page, query, true)) return;
          message(data.auditSaved === false ? 'Remoção confirmada, mas o registro de auditoria falhou.' : 'Remoção confirmada pelo WhatsApp.', 'success');
        } catch (error) { contextError(error); }
        finally { setBusy(false); }
      }, false, true));
      node.append(row(item.name || 'Participante', Number(item.warnings) > 0 ? item.warnings + ' advertência(s) neste grupo' : null, ctrl));
    }
    if (!result.members.length) noRows(node, 'Nenhum participante encontrado.');
    const controls = el('div', 'gp-pagination');
    const prev = button('Anterior', () => reloadMembers(page - 1, query), true); prev.disabled = page <= 1;
    const next = button('Próxima', () => reloadMembers(page + 1, query), true); next.disabled = page * result.pageSize >= result.total;
    controls.append(prev, badge('Página ' + page), next); node.append(controls);
    return [node];
  }
  async function reloadMembers(page, q, force = false) {
    if (state.busy && !force) return;
    return openSection('members', force, { page, q });
  }
  async function renderActivity(signal) {
    const data = await request(group(state.id) + '/activity', { signal });
    const list = card('Participação individual', 'Ciclo: ' + date(data.week.inicio) + ' a ' + date(data.week.fim));
    for (const item of data.rows) list.append(row(item.name, format(item.violations) + ' violações Anti-Flood', badge(format(item.messages) + ' mensagens')));
    if (!data.rows.length) noRows(list, 'Ainda não há registros para o ciclo atual.');
    return [grid(stat('Fiscalização', data.enabled ? 'Ativa' : 'Inativa'), stat('Meta individual', format(data.goal)),
      stat('Mensagens', format(data.totalMessages))), list];
  }
  async function renderAudit(signal, page = 1) {
    const groupId = state.id;
    const data = await request(group(groupId) + '/audit?pagina=' + page, { signal });
    const node = card('Incidentes do grupo', format(data.total) + ' ocorrências registradas.');
    for (const item of data.incidentes) {
      const detail = button('Ver detalhes', async () => {
        const generation = state.generation;
        detail.disabled = true;
        try {
          const events = await request(group(groupId) + '/audit/' + encodeURIComponent(item.id), { signal: state.controller.signal });
          if (generation !== state.generation) return;
          const timeline = card('Linha do tempo', 'Eventos recentes deste incidente.');
          for (const event of events.events) timeline.append(row(auditStages[event.stage] || 'Evento', date(event.timestamp), badge(auditLabels[event.result] || String(event.result || '—').replaceAll('-', ' '))));
          if (events.nextCursor) timeline.append(el('p', 'gp-note', 'Existem eventos anteriores neste incidente.'));
          detail.closest('.gp-row').after(timeline);
          detail.remove();
        } catch (error) {
          if (generation === state.generation) { contextError(error); detail.disabled = false; }
        }
      }, true);
      node.append(row('Ocorrência Anti-Link', date(item.last) + ' · ' + format(item.count) + ' eventos', detail));
    }
    if (!data.incidentes.length) noRows(node, 'Nenhum incidente registrado.');
    const controls = el('div', 'gp-pagination');
    const prev = button('Anterior', () => openSection('audit', false, { page: page - 1 }), true); prev.disabled = page <= 1;
    const next = button('Próxima', () => openSection('audit', false, { page: page + 1 }), true); next.disabled = page >= data.paginas;
    controls.append(prev, badge('Página ' + page), next); node.append(controls);
    const history = card('Histórico do painel', 'Últimas 30 ações realizadas neste grupo pelo painel web.');
    for (const item of data.changes || []) history.append(row(auditLabels[item.command] || 'Ação administrativa', date(item.timestamp), badge(auditLabels[item.status] || '—')));
    if (!data.changes?.length) noRows(history, 'Ainda não há alterações registradas pelo painel.');
    return [node, history];
  }
  async function openSection(tab, force = false, options = {}) {
    if (!state.id || (state.busy && !force)) return;
    const generation = ++state.generation;
    state.controller?.abort(); const controller = new AbortController(); state.controller = controller;
    state.tab = tab;
    tabs.forEach(btn => btn.dataset.section === tab ? btn.setAttribute('aria-current', 'page') : btn.removeAttribute('aria-current'));
    heading.replaceChildren(el('h2', '', labels[tab][0]), el('p', '', labels[tab][1]));
    section.replaceChildren(el('p', 'gp-note', 'Carregando informações...'));
    message('');
    try {
      let nodes;
      if (tab === 'overview') nodes = await renderOverview(controller.signal);
      else if (tab === 'security' || tab === 'settings') {
        const data = await request(group(state.id) + '/config', { signal: controller.signal });
        nodes = tab === 'security' ? renderSecurity(data) : renderSettings(data);
      } else if (tab === 'automation') nodes = await renderAutomation(controller.signal);
      else if (tab === 'members') nodes = await loadMembers(controller.signal, options.page || 1, options.q || '');
      else if (tab === 'activity') nodes = await renderActivity(controller.signal);
      else nodes = await renderAudit(controller.signal, options.page || 1);
      if (generation !== state.generation) return false;
      section.replaceChildren(...nodes);
      return true;
    } catch (error) {
      if (generation === state.generation) {
        section.replaceChildren();
        contextError(error);
        if (error.status !== 401 && error.status !== 403) {
          section.append(button('Tentar novamente', () => openSection(tab, false, options), true));
        }
      }
      return false;
    }
  }
  function searchKey(value) {
    return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR').trim();
  }
  function renderDirectory() {
    const query = searchKey(search.value);
    const buttons = state.groups.filter(item => searchKey(item.name).includes(query)).map(item => {
      const entry = button('', () => choose(item.id));
      entry.className = 'gp-group-entry';
      entry.dataset.id = item.id;
      entry.setAttribute('aria-pressed', String(item.id === state.id));
      entry.append(el('strong', '', item.name), el('small', '', roles[item.role] || 'Permissão limitada'));
      return entry;
    });
    directory.replaceChildren(...buttons);
    if (!buttons.length) noRows(directory, 'Nenhum grupo corresponde à busca.');
  }
  function choose(id) {
    if (state.busy || state.id === id) return;
    state.id = id; const current = selected();
    if (!current) return;
    $('gp-name').textContent = current.name;
    $('gp-role').textContent = [roles[current.role] || 'Permissão limitada', format(current.members) + ' participantes'].join(' · ');
    for (const entry of directory.querySelectorAll('button')) entry.setAttribute('aria-pressed', String(entry.dataset.id === id));
    for (const tab of tabs) tab.hidden = !current.canConfigure && ['security', 'settings', 'automation'].includes(tab.dataset.section);
    openSection('overview');
  }
  async function refresh() {
    if (state.busy || $('gp-refresh').disabled) return;
    $('gp-refresh').disabled = true;
    const refreshSeq = ++state.refreshSeq;
    state.controller?.abort(); const generation = ++state.generation;
    state.controller = new AbortController();
    const oldId = state.id; state.id = null; state.groups = [];
    directory.replaceChildren(el('p','gp-note','Carregando grupos...'));
    search.disabled = true; section.replaceChildren();
    $('gp-workspace').hidden = true; $('gp-empty').hidden = true;
    message('Consultando seus grupos...');
    try {
      const data = await request('/groups', { signal: state.controller.signal });
      if (generation !== state.generation) return;
      state.groups = Array.isArray(data.groups) ? data.groups : [];
      if (!state.groups.length) { directory.replaceChildren(); $('gp-empty').hidden = false; message(''); return; }
      renderDirectory();
      $('gp-workspace').hidden = false;
      choose(state.groups.some(item => item.id === oldId) ? oldId : state.groups[0].id);
    } catch (error) {
      if (generation === state.generation) { directory.replaceChildren(); contextError(error); }
    }
    finally { if (refreshSeq === state.refreshSeq) { $('gp-refresh').disabled = false; search.disabled = false; } }
  }

  search.addEventListener('input', renderDirectory);
  tabs.forEach(tab => tab.addEventListener('click', () => {
    if (state.tab !== tab.dataset.section) openSection(tab.dataset.section);
  }));
  $('gp-refresh').addEventListener('click', refresh);
  $('gp-empty-refresh').addEventListener('click', refresh);
  function verificarContaDoPainel() {
    const token = window.sessionStorage.getItem('piro_jwt');
    if (token === state.accountToken) return;
    state.accountToken = token; state.controller?.abort(); state.generation++; state.refreshSeq++;
    state.groups = []; state.id = null; state.busy = false; directory.replaceChildren(); section.replaceChildren();
    $('gp-workspace').hidden = true; $('gp-empty').hidden = true;
    $('gp-refresh').disabled = false; search.disabled = false;
    if (token) void refresh(); else message('Sessão encerrada. Entre novamente para acessar seus grupos.', 'error');
  }
  window.addEventListener('tico-auth-state-change', verificarContaDoPainel);
  window.addEventListener('tico-auth-session-changed', verificarContaDoPainel);
  window.addEventListener('pageshow', event => { if (event.persisted) { verificarContaDoPainel(); if (state.accountToken) refresh(); } });
  refresh();
})();

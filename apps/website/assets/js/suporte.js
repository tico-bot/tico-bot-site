'use strict';

(() => {
  const root = document.querySelector('#support-client, #support-admin');
  if (!root) return;
  const admin = root.id === 'support-admin';
  const types = { suporte: 'Suporte técnico', bug: 'Relato de bug', sugestao: 'Sugestão', avaliacao: 'Avaliação', privacidade: 'Privacidade e dados' };
  const privacyTypes = Object.freeze({ access: 'Acesso e cópia de dados', correction: 'Correção de dados', deletion: 'Eliminação ou anonimização', restriction: 'Bloqueio ou oposição', consent: 'Revogação de consentimento', review: 'Revisão de decisão automatizada', other: 'Outros direitos e dúvidas' });
  const states = { open: 'Aberto', review: 'Em análise', waiting: 'Aguardando resposta', resolved: 'Resolvido', closed: 'Encerrado' };
  const priorities = { vip: 'VIP', normal: 'Normal' };
  const date = value => new Date(value).toLocaleString('pt-BR');
  let page = 1;
  let sequence = 0;
  let headers;

  async function request(path, body) {
    const method = body ? 'POST' : 'GET';
    if (!admin) return window.TicoMemberApi.request('/support' + path, { method, body });
    const response = await fetch(window.TICO_API_BASE + '/admin/support' + path, {
      headers: headers(), method, body: JSON.stringify(body), cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(15000),
    });
    const result = await response.json();
    if (!response.ok) throw new Error((window.TicoPublicErrorMessage?.(result.error, 'Falha ao consultar o suporte.') ?? 'Falha ao consultar o suporte.'));
    return result;
  }

  function add(parent, tag, text = '', className = '') {
    const node = document.createElement(tag);
    node.textContent = text;
    node.className = className;
    parent.append(node);
    return node;
  }
  function button(parent, title, handler) {
    const node = add(parent, 'button', title);
    node.type = 'button';
    node.onclick = handler;
    return node;
  }
  function control(parent, title, name, options, tag = 'input') {
    const label = add(parent, 'label', title);
    const node = add(label, options ? 'select' : tag);
    if (options && parent !== filters) node.dataset.nativeSelect = '';
    node.name = name;
    for (const [value, text] of Object.entries(options || {})) node.add(new Option(text, value));
    return node;
  }

  const notice = add(root, 'p', '', 'support-status');
  notice.setAttribute('role', 'status');
  const retry = button(root, 'Tentar novamente', () => load());
  retry.hidden = true;
  const overview = add(root, 'div', '', 'support-summary');
  const editor = add(root, 'div', '', admin ? '' : 'support-editor');
  const filters = add(root, 'form', '', admin ? 'support-grid' : 'support-grid support-filters tico-ui-card');
  if(!admin){const heading=add(filters,'div','','support-filter-heading');add(heading,'span','SEUS PROTOCOLOS','com-eyebrow');add(heading,'h2','Meus chamados');add(heading,'p','Filtre por protocolo, categoria ou situação.');}
  const search = control(filters, admin ? 'Protocolo, nome ou identificador' : 'Protocolo', 'q');
  search.maxLength = 80;
  control(filters, 'Tipo', 'category', { '': 'Todos', ...types });
  control(filters, 'Situação', 'status', { '': 'Todas', ...states });
  if (admin) {
    control(filters, 'Prioridade', 'priority', { '': 'Todas', ...priorities });
    control(filters, 'Abertura', 'days', { '': 'Todo o período', 7: '7 dias', 30: '30 dias', 90: '90 dias' });
    filters.elements.days.value = '';
    control(filters, 'Ordem', 'order', { priority: 'VIP primeiro', recent: 'Atualizados', oldest: 'Mais antigos' });
  }
  const list = add(root, 'div', '', admin ? '' : 'support-ticket-list');
  const navigation = add(root, 'div', '', 'support-actions');
  let timer;
  function refresh() {
    clearTimeout(timer);
    page = 1;
    timer = setTimeout(load, 250);
  }
  filters.oninput = refresh;
  filters.onchange = refresh;
  filters.onsubmit = event => { event.preventDefault(); refresh(); };

  function summary(data) {
    overview.replaceChildren();
    add(overview, 'strong', data.total === 1 ? '1 chamado' : data.total + ' chamados');
    for (const [key, labels] of Object.entries({ status: states, category: types, priority: { vip: 'VIP' } })) {
      for (const [value, label] of Object.entries(labels)) {
        const count = data.counts.filter(item => item._id[key] === value).reduce((n, item) => n + item.count, 0);
        if (admin || count) add(overview, 'span', label + ' · ' + count);
      }
    }
  }

  async function load(success = '') {
    const current = ++sequence;
    const query = new URLSearchParams(new FormData(filters));
    query.set('page', page);
    notice.textContent = 'Consultando chamados…';
    retry.hidden = true;
    list.replaceChildren();
    navigation.replaceChildren();
    overview.replaceChildren();
    try {
      const data = await request('?' + query);
      if (current !== sequence) return;
      summary(data);
      notice.textContent = success || (data.rows.length ? '' : 'Nenhum chamado encontrado.');
      for (const row of data.rows) {
        const card = add(list, 'article', '', 'support-card');
        const title = button(card, row.ticketId + ' · ' + row.subject, () => detail(row.ticketId));
        title.className = 'support-title';
        if(admin) add(card, 'p', [row.ownerName, types[row.category], priorities[row.priority], states[row.status]].filter(Boolean).join(' · '));
        else { const tags=add(card,'div','','support-ticket-tags'); add(tags,'span',types[row.category]||'Chamado','support-tag'); add(tags,'span',states[row.status]||'Situação indisponível','support-tag support-tag--status').dataset.status=row.status; if(row.priority==='vip')add(tags,'span','Prioridade VIP','support-tag support-tag--vip'); }
        add(card, 'small', 'Atualizado em ' + date(row.updatedAt || row.createdAt));
      }
      if (page > 1) button(navigation, 'Anterior', () => { page--; load(); });
      if (data.total) add(navigation, 'span', 'Página ' + page + ' de ' + Math.ceil(data.total / data.limit));
      if (page * data.limit < data.total) button(navigation, 'Próxima', () => { page++; load(); });
    } catch (error) {
      if (current !== sequence) return;
      notice.textContent = [success, error.message].filter(Boolean).join(' · ');
      retry.hidden = false;
    }
  }

  function panel(title) {
    editor.replaceChildren();
    const card = add(editor, 'section', '', admin ? 'support-card' : 'support-card support-detail');
    button(card, 'Voltar à lista', () => editor.replaceChildren());
    const heading = add(card, 'h2', title);
    heading.tabIndex = -1;
    heading.focus();
    return card;
  }
  async function submit(form, path, body) {
    const submitButton = form.querySelector('button[type=submit]');
    submitButton.disabled = true;
    try {
      const result = await request(path, body);
      editor.replaceChildren();
      const ticket = result.ticket || result;
      if(!admin&&!result.repeated&&ticket.ticketId)window.TicoMascot?.react('clap',true);
      filters.reset();
      if (admin) filters.elements.days.value = '';
      for (const select of filters.querySelectorAll('select')) window.TicoCustomSelects?.refresh(select);
      page = 1;
      await load((result.repeated ? 'Protocolo já registrado' : 'Salvo com sucesso') + ' · ' + ticket.ticketId);
      await detail(ticket.ticketId);
    } catch (error) {
      if(!admin)window.TicoMascot?.react('bow');
      form.querySelector('output').textContent = error.message;
    } finally { submitButton.disabled = false; }
  }

  async function detail(id) {
    const card = panel(id);
    const info = add(card, 'p', 'Carregando histórico…');
    try {
      const ticket = await request('/' + encodeURIComponent(id));
      info.textContent = [ticket.subject, types[ticket.category], states[ticket.status], priorities[ticket.priority],
        ticket.relatedGroup, ticket.rating && ticket.rating + '/5', admin && ticket.ownerName, admin && ticket.ownerJid].filter(Boolean).join(' · ');
      add(card, 'small', 'Abertura · ' + date(ticket.createdAt));
      add(card, 'p', ticket.message);
      const timeline=admin?card:add(card,'div','','support-timeline');
      if(!admin && ticket.history.length)add(timeline,'h3','Histórico do atendimento');
      for (const item of ticket.history) {
        const entry=admin?timeline:add(timeline,'article','','support-timeline-entry');
        add(entry, 'small', [date(item.at), item.role === 'admin' ? 'Atendimento' : 'Cliente', item.actor, states[item.status]].filter(Boolean).join(' · '));
        if (item.message) add(entry, 'p', item.message);
      }
      if (ticket.resolvedAt) add(card, 'p', 'Resolvido em ' + date(ticket.resolvedAt));
      if (ticket.status === 'closed' || (!admin && ticket.status === 'resolved')) return;
      const form = add(card, 'form');
      const action = admin && control(form, 'Ação', 'action', ticket.status === 'resolved' ? { closed: 'Encerrar' } :
        { reply: 'Responder', review: 'Marcar em análise', waiting: 'Solicitar informações', resolved: 'Resolver', closed: 'Encerrar' });
      const message = control(form, 'Mensagem', 'message', null, 'textarea');
      message.maxLength = 2000;
      add(form, 'output');
      add(form, 'button', admin ? 'Aplicar ação' : 'Enviar complemento').type = 'submit';
      form.onsubmit = event => {
        event.preventDefault();
        const value = admin ? action.value : 'reply';
        if (['resolved', 'closed'].includes(value) && !window.confirm(action.selectedOptions[0].text + ' o chamado ' + id + '?')) return;
        submit(form, '/' + id, { action: value, message: message.value });
      };
    } catch (error) {
      info.textContent = error.message;
      button(card, 'Tentar novamente', () => detail(id));
    }
  }

  async function create(privacySelection = '') {
    const card = panel('Novo chamado');
    const form = add(card, 'form');
    const type = control(form, 'Tipo', 'category', types);
    if (Object.hasOwn(privacyTypes, privacySelection)) type.value = 'privacidade';
    const privacyRequest = control(form, 'Direito ou solicitação', 'privacyRequest', privacyTypes);
    privacyRequest.value = Object.hasOwn(privacyTypes, privacySelection) ? privacySelection : 'access';
    const privacyHelp = add(form, 'p', 'Sua solicitação é gratuita e será tratada por protocolo. Não envie senhas, documentos, dados bancários ou informações de terceiros. A exclusão não acontece automaticamente.', 'support-privacy-help');
    const rating = control(form, 'Nota', 'rating', { 1: '1', 2: '2', 3: '3', 4: '4', 5: '5' });
    rating.selectedIndex = -1;
    const subject = control(form, 'Assunto', 'subject');
    subject.maxLength = 120;
    const description = control(form, 'Descrição', 'message', null, 'textarea');
    description.maxLength = 2000;
    const group = control(form, 'Grupo relacionado (opcional)', 'relatedGroup', { '': 'Sem grupo' });
    const output = add(form, 'output');
    add(form, 'button', 'Enviar').type = 'submit';
    type.onchange = () => {
      const evaluation = type.value === 'avaliacao';
      const privacy = type.value === 'privacidade';
      privacyRequest.closest('label').hidden = privacyRequest.disabled = !privacy;
      privacyHelp.hidden = !privacy;
      subject.closest('label').hidden = subject.disabled = privacy;
      group.closest('label').hidden = group.disabled = privacy;
      rating.closest('label').hidden = rating.disabled = !evaluation;
      rating.required = evaluation;
      description.required = subject.required = !evaluation && !privacy;
      subject.placeholder = evaluation ? 'Opcional' : 'Resumo do pedido';
      description.minLength = evaluation || privacy ? 0 : 10;
      description.placeholder = privacy ? 'Detalhes opcionais do pedido, sem dados pessoais desnecessários' : evaluation ? 'Comentário opcional' : 'De 10 a 2000 caracteres';
    };
    type.onchange();
    form.onsubmit = event => {
      event.preventDefault();
      const body = Object.fromEntries(new FormData(form));
      if (body.rating) body.rating = Number(body.rating);
      if (!body.subject) delete body.subject;
      submit(form, '', body);
    };
    try {
      for (const row of await request('/groups')) group.add(new Option(row.name, row.id));
    } catch { output.textContent = 'Não foi possível listar os grupos. Você pode enviar sem grupo.'; }
  }

  if (admin) window.addEventListener('tico-admin-session-changed', () => {
    if (headers?.().Authorization) return;
    sequence++;
    for (const node of [overview, editor, list, navigation, notice]) node.replaceChildren();
    filters.reset();
  });
  if (admin) window.abrirSuporteAdmin = getHeaders => {
    headers = getHeaders;
    editor.replaceChildren();
    load();
  };
  else {
    document.getElementById('support-new').onclick = () => create();
    document.getElementById('support-privacy')?.addEventListener('click', () => create('access'));
    const requested = new URLSearchParams(window.location.search).get('privacidade');
    if (Object.hasOwn(privacyTypes, requested)) create(requested);
    load();
  }
})();

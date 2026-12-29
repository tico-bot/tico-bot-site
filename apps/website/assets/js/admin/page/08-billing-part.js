    /* ===== COBRANÇA, PAGAMENTOS E ASSINATURAS ===== */
    let billingView = 'payments';
    let billingPaymentPage = 1;
    let billingSubscriptionPage = 1;
    let billingPaymentPages = 1;
    let billingSubscriptionPages = 1;
    let billingPaymentRows = [];
    let billingSubscriptionRows = [];
    let billingIncludedGroups = [];
    let billingLoading = false;
    let billingSearchTimer = null;

    const BILLING_STATUS_LABELS = Object.freeze({
      awaiting_payment: 'Aguardando pagamento',
      pending_review: 'Aguardando conferência',
      processing: 'Em processamento',
      approved: 'Aprovado',
      rejected: 'Recusado',
      cancelled: 'Cancelado',
      active: 'Activa',
      expired: 'Vencida',
    });
    const BILLING_PLAN_LABELS = Object.freeze({
      basic: 'Plano Básico',
      support: 'Tico VIP',
      transfer: 'Transferência',
      community: 'Tico VIP Comunidade',
    });
    const BILLING_KIND_LABELS = Object.freeze({
      new: 'Nova contratação',
      renewal: 'Renovação',
      transfer: 'Transferência',
    });

    function billingMoney(cents) {
      return (Number(cents || 0) / 100).toLocaleString('pt-BR', {
        style: 'currency', currency: 'BRL',
      });
    }

    function billingDate(value, withTime = false) {
      if (!value) return '—';
      const date = new Date(value);
      if (Number.isNaN(date.getTime())) return '—';
      return date.toLocaleString('pt-BR', withTime
        ? { dateStyle: 'short', timeStyle: 'short' }
        : { dateStyle: 'short' });
    }

    function billingSetError(message) {
      const node = $('billing-error');
      if (!node) return;
      node.textContent = message || 'Não foi possível consultar o sistema de cobrança.';
      show('billing-error');
    }

    function billingClearError() {
      if ($('billing-error')) {
        $('billing-error').textContent = '';
        hide('billing-error');
      }
    }

    async function billingRequest(endpoint, payload = {}) {
      const response = await fetch(API + '/admin/billing/' + endpoint, {
        method: 'POST',
        headers: adminHeaders(),
        body: JSON.stringify(payload),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        const error = new Error(data.error || 'Não foi possível concluir a consulta.');
        error.status = response.status;
        throw error;
      }
      return data;
    }

    function billingRenderOverview(data) {
      $('billing-stat-pending').textContent = formatNum(data.pendingPayments);
      $('billing-stat-active').textContent = formatNum(data.activeSubscriptions);
      $('billing-stat-vip').textContent = formatNum(data.activeVipSubscriptions);
      $('billing-stat-expiring').textContent = formatNum(data.expiringSoon);
      $('billing-stat-revenue').textContent = billingMoney(data.monthlyRevenueCents);
    }

    function billingStatusPill(status, labelOverride = '') {
      const label = labelOverride || BILLING_STATUS_LABELS[status] || status || 'Desconhecido';
      return '<span class="billing-status-pill status-' + escapeHtml(status || 'unknown') + '">' +
        escapeHtml(label) + '</span>';
    }

    function billingRenderPayments(data) {
      billingPaymentRows = Array.isArray(data.items) ? data.items : [];
      billingPaymentPages = Math.max(1, Number(data.pages) || 1);
      const total = Number(data.total) || 0;
      $('billing-payment-count').textContent = formatNum(total) + ' pedido(s) encontrado(s)';
      $('billing-payment-rows').innerHTML = billingPaymentRows.map(payment => {
        const requestId = escapeHtml(payment.requestId);
        const owner = escapeHtml(payment.ownerName || 'Utilizador');
        const phone = escapeHtml(window.TicoPhoneDisplay.format(payment.ownerPhone) || payment.ownerJid || 'Contato indisponível');
        const plan = BILLING_PLAN_LABELS[payment.plan] || payment.plan || '—';
        const kind = BILLING_KIND_LABELS[payment.kind] || payment.kind || '';
        const group = escapeHtml(payment.groupName || payment.groupId || 'Convite pendente');
        const date = billingDate(payment.paymentReportedAt || payment.createdAt, true);
        const canResume = payment.status === 'approved' && payment.canRetryFulfillment === true;
        const needsReview = payment.status === 'pending_review' && !payment.freeTransfer && Number(payment.amountCents) > 0;
        const statusLabel = payment.fulfillmentBlocked === true ? 'Ativação pendente' : payment.status === 'approved' && payment.fulfillmentStatus === 'awaiting_invite'
          ? 'Aprovado · falta convite'
          : '';
        const actions = needsReview
          ? '<div class="billing-row-actions">' +
            '<button type="button" class="billing-action billing-action--approve" data-billing-action="approve" data-request-id="' + requestId + '">Aprovar</button>' +
            '<button type="button" class="billing-action billing-action--reject" data-billing-action="reject" data-request-id="' + requestId + '">Recusar</button>' +
            '</div>'
          : canResume ? '<div class="billing-row-actions"><button type="button" class="billing-action billing-action--approve" data-billing-action="resume" data-request-id="' + requestId + '">Retomar ativação</button></div>'
          : '<span class="billing-cell-sub">Sem acções</span>';
        return '<tr>' +
          '<td><span class="billing-cell-main">' + requestId + '</span><span class="billing-cell-sub">' + escapeHtml(kind) + '</span></td>' +
          '<td><span class="billing-cell-main">' + owner + '</span><span class="billing-cell-sub">' + phone + '</span></td>' +
          '<td><span class="billing-cell-main">' + escapeHtml(plan) + '</span><span class="billing-cell-sub">' + (payment.hasInvite ? 'Convite registado' : 'Sem convite registado') + '</span></td>' +
          '<td><span class="billing-cell-main">' + billingMoney(payment.amountCents) + '</span></td>' +
          '<td>' + billingStatusPill(payment.status, statusLabel) + '</td>' +
          '<td><span class="billing-cell-main">' + group + '</span><span class="billing-cell-sub">' + escapeHtml(payment.groupId || '') + '</span></td>' +
          '<td>' + escapeHtml(date) + '</td>' +
          '<td>' + actions + '</td>' +
          '</tr>';
      }).join('');
      $('billing-payment-empty').classList.toggle('hidden', billingPaymentRows.length > 0);
      $('billing-payment-page-info').textContent = 'Página ' + (data.page || billingPaymentPage) + ' de ' + billingPaymentPages;
      $('billing-payment-prev').disabled = billingPaymentPage <= 1;
      $('billing-payment-next').disabled = billingPaymentPage >= billingPaymentPages;
    }

    function billingRenderSubscriptions(data) {
      billingSubscriptionRows = Array.isArray(data.items) ? data.items : [];
      billingIncludedGroups = Array.isArray(data.includedGroups) ? data.includedGroups : [];
      billingSubscriptionPages = Math.max(1, Number(data.pages) || 1);
      const total = (Number(data.total) || 0) + billingIncludedGroups.length;
      $('billing-subscription-count').textContent = formatNum(total) + ' acesso(s) encontrado(s)';
      const paidRows = billingSubscriptionRows.map(subscription => {
        const status = subscription.active ? 'active' : 'expired';
        const plan = BILLING_PLAN_LABELS[subscription.plan] || subscription.plan || '—';
        return '<tr>' +
          '<td><span class="billing-cell-main">' + escapeHtml(subscription.groupName || subscription.groupId) + '</span><span class="billing-cell-sub">' + escapeHtml(subscription.groupId) + '</span></td>' +
          '<td><span class="billing-cell-main">' + escapeHtml(subscription.ownerName || 'Não informado') + '</span><span class="billing-cell-sub">' + escapeHtml(subscription.ownerPhone || '') + '</span></td>' +
          '<td><span class="billing-plan-pill ' + (subscription.plan === 'support' ? 'plan-support' : '') + '">' + escapeHtml(plan) + '</span></td>' +
          '<td>' + billingMoney(subscription.amountCents) + ' <span class="billing-cell-sub">/ mês</span></td>' +
          '<td>' + billingStatusPill(status) + '</td>' +
          '<td>' + escapeHtml(billingDate(subscription.expiresAt)) + '</td>' +
          '<td><span class="billing-access-pill">Assinatura mensal</span></td>' +
          '</tr>';
      }).join('');
      $('billing-subscription-rows').innerHTML = paidRows;
      $('billing-subscription-empty').classList.toggle('hidden', paidRows.length > 0);
      $('billing-subscription-page-info').textContent = 'Página ' + (data.page || billingSubscriptionPage) + ' de ' + billingSubscriptionPages;
      $('billing-subscription-prev').disabled = billingSubscriptionPage <= 1;
      $('billing-subscription-next').disabled = billingSubscriptionPage >= billingSubscriptionPages;
      $('billing-included-groups').innerHTML = billingIncludedGroups.length
        ? billingIncludedGroups.map(group => '<span>' + escapeHtml(group.groupName || group.name) + '</span>').join('')
        : '<span>Não há grupos permanentes correspondentes a esta pesquisa.</span>';
    }

    async function billingLoadOverview() {
      const overview = await billingRequest('overview');
      billingRenderOverview(overview);
    }

    async function billingLoadPayments() {
      const data = await billingRequest('payments', {
        status: $('billing-payment-status').value,
        kind: $('billing-payment-kind').value,
        search: $('billing-payment-search').value.trim(),
        page: billingPaymentPage,
        limit: 20,
      });
      billingRenderPayments(data);
    }

    async function billingLoadSubscriptions() {
      const data = await billingRequest('subscriptions', {
        status: $('billing-subscription-status').value,
        plan: $('billing-subscription-plan').value,
        search: $('billing-subscription-search').value.trim(),
        page: billingSubscriptionPage,
        limit: 20,
      });
      billingRenderSubscriptions(data);
    }

    async function carregarPainelCobranca() {
      if (billingLoading) return;
      billingLoading = true;
      billingClearError();
      if (!billingPaymentRows.length && !billingSubscriptionRows.length) show('billing-loading');
      try {
        await billingLoadOverview();
        show('billing-content');
        if (billingView === 'payments') await billingLoadPayments();
        else await billingLoadSubscriptions();
        hide('billing-loading');
      } catch (error) {
        hide('billing-loading');
        billingSetError(error.message || 'Não foi possível consultar o sistema de cobrança.');
      } finally {
        billingLoading = false;
      }
    }

    async function billingRefreshAll() {
      if (billingLoading) return;
      billingLoading = true;
      billingClearError();
      try {
        await billingLoadOverview();
        if (billingView === 'payments') await billingLoadPayments();
        else await billingLoadSubscriptions();
        show('billing-content');
        toast('Dados de cobrança actualizados.');
      } catch (error) {
        billingSetError(error.message || 'Não foi possível actualizar os dados.');
      } finally {
        billingLoading = false;
      }
    }

    async function billingSwitchView(view) {
      billingView = view === 'subscriptions' ? 'subscriptions' : 'payments';
      document.querySelectorAll('[data-billing-view]').forEach(button => {
        const active = button.dataset.billingView === billingView;
        button.classList.toggle('active', active);
        button.setAttribute('aria-pressed', String(active));
      });
      $('billing-payments-view').classList.toggle('hidden', billingView !== 'payments');
      $('billing-subscriptions-view').classList.toggle('hidden', billingView !== 'subscriptions');
      if (billingView === 'payments') {
        billingPaymentPage = 1;
        await billingLoadPayments().catch(error => billingSetError(error.message));
      } else {
        billingSubscriptionPage = 1;
        await billingLoadSubscriptions().catch(error => billingSetError(error.message));
      }
    }

    async function billingPaymentAction(requestId, action) {
      const actionLabel = action === 'resume' ? 'retomar a ativação' : action === 'approve' ? 'aprovar o pagamento' : 'recusar o pagamento';
      const question = action === 'resume'
        ? 'Retomar o processamento do pedido ' + requestId + '? O recebimento, quando aplicável, já foi confirmado. Esta ação não gera outra cobrança nem confirma o Pix novamente.'
        : action === 'approve'
        ? 'O Tico irá concluir a aprovação e, quando o convite estiver válido, executar o processo de entrada/activação no grupo. Confirmas a aprovação de ' + requestId + '?'
        : 'O pedido ' + requestId + ' será recusado e o cliente será avisado. Confirmas esta decisão?';
      abrirModal('Confirmar ' + actionLabel, question, async () => {
        const buttons = [...document.querySelectorAll('[data-request-id="' + requestId + '"]')];
        buttons.forEach(button => { button.disabled = true; });
        try {
          await billingRequest('payment-action', { requestId, action });
          toast(action === 'resume' ? 'Ativação retomada. Confira o estado atualizado.' : action === 'approve' ? 'Pagamento aprovado.' : 'Pagamento recusado.');
          await billingRefreshAll();
        } catch (error) {
          toast(error.message || 'Não foi possível concluir a operação.', 'erro');
          buttons.forEach(button => { button.disabled = false; });
        }
      });
    }

    $('billing-refresh')?.addEventListener('click', billingRefreshAll);
    document.querySelectorAll('[data-billing-view]').forEach(button => {
      button.addEventListener('click', () => void billingSwitchView(button.dataset.billingView));
    });
    $('billing-payment-status')?.addEventListener('change', () => {
      billingPaymentPage = 1;
      void billingLoadPayments().catch(error => billingSetError(error.message));
    });
    $('billing-payment-kind')?.addEventListener('change', () => {
      billingPaymentPage = 1;
      void billingLoadPayments().catch(error => billingSetError(error.message));
    });
    $('billing-subscription-status')?.addEventListener('change', () => {
      billingSubscriptionPage = 1;
      void billingLoadSubscriptions().catch(error => billingSetError(error.message));
    });
    $('billing-subscription-plan')?.addEventListener('change', () => {
      billingSubscriptionPage = 1;
      void billingLoadSubscriptions().catch(error => billingSetError(error.message));
    });
    $('billing-payment-search')?.addEventListener('input', () => {
      clearTimeout(billingSearchTimer);
      billingSearchTimer = setTimeout(() => {
        billingPaymentPage = 1;
        void billingLoadPayments().catch(error => billingSetError(error.message));
      }, 280);
    });
    $('billing-subscription-search')?.addEventListener('input', () => {
      clearTimeout(billingSearchTimer);
      billingSearchTimer = setTimeout(() => {
        billingSubscriptionPage = 1;
        void billingLoadSubscriptions().catch(error => billingSetError(error.message));
      }, 280);
    });
    $('billing-payment-prev')?.addEventListener('click', () => {
      if (billingPaymentPage <= 1) return;
      billingPaymentPage -= 1;
      void billingLoadPayments().catch(error => billingSetError(error.message));
    });
    $('billing-payment-next')?.addEventListener('click', () => {
      if (billingPaymentPage >= billingPaymentPages) return;
      billingPaymentPage += 1;
      void billingLoadPayments().catch(error => billingSetError(error.message));
    });
    $('billing-subscription-prev')?.addEventListener('click', () => {
      if (billingSubscriptionPage <= 1) return;
      billingSubscriptionPage -= 1;
      void billingLoadSubscriptions().catch(error => billingSetError(error.message));
    });
    $('billing-subscription-next')?.addEventListener('click', () => {
      if (billingSubscriptionPage >= billingSubscriptionPages) return;
      billingSubscriptionPage += 1;
      void billingLoadSubscriptions().catch(error => billingSetError(error.message));
    });
    $('billing-payment-rows')?.addEventListener('click', event => {
      const button = event.target.closest('[data-billing-action][data-request-id]');
      if (!button || button.disabled) return;
      const requestId = button.dataset.requestId;
      const payment = billingPaymentRows.find(row => row.requestId === requestId);
      if (!payment) return;
      const action = button.dataset.billingAction;
      if (action === 'resume') {
        if (payment.status !== 'approved' || payment.canRetryFulfillment !== true) return;
      } else if (!['approve', 'reject'].includes(action) || payment.status !== 'pending_review' || payment.freeTransfer || !(Number(payment.amountCents) > 0)) return;
      void billingPaymentAction(requestId, action);
    });

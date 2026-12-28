/* Catálogo comercial: somente preços e benefícios públicos, sem autenticação. */
(function (root) {
  'use strict';

  const IDS = ['basic', 'support', 'community'];
  const MONTHS = [1, 2, 3, 6, 12];
  const PARENT = Object.freeze({ basic: null, support: 'basic', community: 'support' });
  const knownBenefitKey = key => typeof key === 'string' && /^[a-z][a-z0-9_]{1,63}$/.test(key);
  const COMMAND_PLAN = Object.freeze({ basic: 'basico', support: 'vip', community: 'comunidade' });
  const SNAPSHOT = 'assets/data/commercial-plans.json';
  const money = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
  const fmt = cents => money.format(cents / 100);
  const validCents = value => Number.isSafeInteger(value) && value >= 0 && value <= 100_000_000;
  const safeText = value => typeof value === 'string' && value.trim().length > 0 && value.length <= 450;

  function normalizeCatalog(data) {
    if (!data || data.schemaVersion !== 1 || data.currency !== 'BRL' || data.privateFree !== true ||
        data.payment?.confirmation !== 'manual' || !validCents(data.transfer?.amountCents) ||
        !Array.isArray(data.plans) || data.plans.length !== IDS.length) return null;
    const plans = [];
    for (const id of IDS) {
      const entries = data.plans.filter(plan => plan?.id === id);
      if (entries.length !== 1) return null;
      const plan = entries[0];
      if (!safeText(plan.label) || !validCents(plan.amountCents) || plan.amountCents === 0 ||
          !Number.isSafeInteger(plan.maxGroups) || plan.maxGroups < 1 || plan.maxGroups > 100 ||
          typeof plan.recommended !== 'boolean' ||
          !(plan.originalAmountCents == null || (validCents(plan.originalAmountCents) && plan.originalAmountCents >= plan.amountCents)) ||
          !(plan.campaignLabel == null || safeText(plan.campaignLabel)) ||
          (plan.inheritsPlan ?? null) !== PARENT[id] ||
          !Array.isArray(plan.benefitKeys) || !plan.benefitKeys.length || plan.benefitKeys.length > 30 ||
          !plan.benefitKeys.every(knownBenefitKey) || new Set(plan.benefitKeys).size !== plan.benefitKeys.length ||
          !Array.isArray(plan.benefitDescriptions) || plan.benefitDescriptions.length > 30 ||
          plan.benefitDescriptions.length === 0 || !plan.benefitDescriptions.every(safeText) ||
          !Array.isArray(plan.packages)) return null;
      const packages = [];
      for (const months of MONTHS) {
        const rows = plan.packages.filter(pkg => pkg?.months === months);
        if (rows.length !== 1) return null;
        const pkg = rows[0];
        if (!validCents(pkg.amountCents) || pkg.amountCents === 0 ||
            !Number.isSafeInteger(pkg.discountPercent) || pkg.discountPercent < 0 || pkg.discountPercent > 100 ||
            !validCents(pkg.discountAmountCents) ||
            pkg.amountCents + pkg.discountAmountCents !== plan.amountCents * months ||
            (months === 1 && (pkg.amountCents !== plan.amountCents || pkg.discountPercent !== 0))) return null;
        packages.push({ months, amountCents: pkg.amountCents, discountPercent: pkg.discountPercent, discountAmountCents: pkg.discountAmountCents });
      }
      plans.push({ id, label: plan.label, amountCents: plan.amountCents, originalAmountCents: plan.originalAmountCents ?? null,
        campaignLabel: plan.campaignLabel ?? null, inheritsPlan: plan.inheritsPlan ?? null, maxGroups: plan.maxGroups, recommended: plan.recommended,
        benefitDescriptions: [...plan.benefitDescriptions], benefitKeys: [...plan.benefitKeys], packages });
    }
    if (plans.filter(plan => plan.recommended).length > 1) return null;
    return { schemaVersion: 1, currency: 'BRL', privateFree: true, plans, transfer: { amountCents: data.transfer.amountCents }, payment: { confirmation: 'manual' } };
  }

  function paymentCommand(id, months) {
    if (!IDS.includes(id) || !MONTHS.includes(months)) return null;
    return '/pagamento ' + COMMAND_PLAN[id] + (months === 1 ? '' : ' ' + months + 'm');
  }

  function liveURL(win, resource = 'plans') {
    if (!['plans', 'commands'].includes(resource)) return null;
    try {
      let candidate = win.TICO_API_BASE;
      const localPage = ['localhost', '127.0.0.1', '::1', '[::1]'].includes(win.location.hostname);
      const configured = new URL(candidate);
      // Não dispara pedidos de rede local a partir da página pública hospedada.
      if (!localPage && ['localhost', '127.0.0.1', '::1', '[::1]'].includes(configured.hostname)) {
        candidate = win.TICO_API_PRODUCTION;
      }
      const url = new URL(candidate);
      const localAPI = ['localhost', '127.0.0.1', '::1', '[::1]'].includes(url.hostname);
      if (url.username || url.password || url.search || url.hash || !/^\/api\/?$/.test(url.pathname) ||
          (url.protocol !== 'https:' && !(localPage && localAPI && url.protocol === 'http:'))) return null;
      if (!localAPI && new URL(win.TICO_API_PRODUCTION).origin !== url.origin) return null;
      return url.origin + '/api/public/' + resource;
    } catch { return null; }
  }

  function el(doc, tag, className, content) {
    const node = doc.createElement(tag);
    if (className) node.className = className;
    if (content !== undefined) node.textContent = content;
    return node;
  }

  function icon(doc, name) {
    const svg = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'tico-icon');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    const use = doc.createElementNS('http://www.w3.org/2000/svg', 'use');
    use.setAttribute('href', 'assets/icons/tico.svg#' + name);
    svg.append(use);
    return svg;
  }

  function renderCard(doc, plan, months, onCopy) {
    const pkg = plan.packages.find(row => row.months === months);
    const card = el(doc, 'article', 'com-plan-card' + (plan.recommended ? ' com-plan-card--recommended' : ''));
    card.dataset.plan = plan.id;
    card.append(el(doc, 'span', 'com-plan-badge', plan.recommended ? 'Plano recomendado' : 'Plano para grupos'));
    card.append(el(doc, 'h3', '', plan.label));
    const price = el(doc, 'div', 'com-price');
    const old = el(doc, 'span', 'com-price-original');
    if (plan.originalAmountCents != null && plan.originalAmountCents > plan.amountCents) {
      const strikethrough = el(doc, 's', '', fmt(plan.originalAmountCents));
      old.append('Preço mensal anterior: ', strikethrough);
    } else old.textContent = months === 1 ? 'Pagamento mensal' : 'Mensalidade de referência: ' + fmt(plan.amountCents);
    price.append(old);
    const total = el(doc, 'div', 'com-price-total');
    total.append(el(doc, 'strong', '', fmt(pkg.amountCents)), el(doc, 'span', 'com-price-period', months === 1 ? '/ 1 mês' : '/ ' + months + ' meses'));
    price.append(total);
    if (pkg.discountAmountCents > 0) {
      price.append(el(doc, 'span', 'com-price-saving', pkg.discountPercent + '% de desconto antecipado · economize ' + fmt(pkg.discountAmountCents)));
    } else if (plan.campaignLabel) {
      price.append(el(doc, 'span', 'com-price-saving', plan.campaignLabel));
    } else price.append(el(doc, 'span', 'com-price-saving', ''));
    if (months > 1 && plan.campaignLabel) price.append(el(doc, 'span', 'com-price-detail', plan.campaignLabel + ' · valor mensal de referência: ' + fmt(plan.amountCents)));
    else if (months > 1) price.append(el(doc, 'span', 'com-price-detail', 'Total para o período selecionado'));
    card.append(price, el(doc, 'p', 'com-plan-limit', 'Até ' + plan.maxGroups + (plan.maxGroups === 1 ? ' grupo' : ' grupos')));
    const benefits = el(doc, 'ul', 'com-benefits');
    benefits.append(...plan.benefitDescriptions.map(text => {
      const item = el(doc, 'li'); item.append(icon(doc, 'check'), el(doc, 'span', '', text)); return item;
    }));
    card.append(benefits);
    const action = el(doc, 'div', 'com-plan-action');
    const button = el(doc, 'button', 'com-btn' + (plan.recommended ? ' com-btn--primary' : ''), 'Copiar comando');
    button.type = 'button';
    button.setAttribute('aria-label', 'Copiar comando de contratação do plano ' + plan.label);
    const command = paymentCommand(plan.id, months);
    const code = el(doc, 'code', 'com-plan-command', command);
    const note = el(doc, 'span', 'com-plan-help', 'Envie o comando no privado do Tico.');
    note.setAttribute('role', 'status');
    button.addEventListener('click', () => onCopy(command, code, note));
    const checkout = el(doc, 'a', 'com-btn com-btn--primary', 'Contratar pelo site');
    checkout.href = 'contratar.html?plano=' + plan.id + '&periodo=' + months;
    action.append(checkout, button, code, note);
    const guide = el(doc, 'a', 'com-text-link', 'Como contratar');
    guide.href = '#como-contratar'; guide.append(icon(doc, 'arrow-up-right'));
    action.append(guide); card.append(action);
    return card;
  }

  // The display is independent of editorial wording and cannot lose inherited
  // benefits when a description changes. Legacy APIs are rejected in favor of the snapshot.
  function comparisonRows(catalog) {
    const byId = new Map(catalog.plans.map(plan => [plan.id, plan]));
    const benefitsFor = plan => new Set([...plan.benefitKeys,
      ...(plan.inheritsPlan ? benefitsFor(byId.get(plan.inheritsPlan)) : [])]);
    const included = (plan, ...keys) => {
      const benefits = benefitsFor(plan);
      return keys.every(key => benefits.has(key));
    };
    const definitions = [
      ['Limite de grupos', plan => String(plan.maxGroups)],
      ['Recursos essenciais e sociais do Tico', plan => included(plan, 'core_tools', 'social_features')],
      ['Suporte prioritário', plan => included(plan, 'priority_support')],
      ['Backup diário e restauração', plan => included(plan, 'daily_group_backups', 'backup_restore')],
      ['Número dedicado e personalização', plan => included(plan, 'dedicated_whatsapp_number', 'custom_bot_name', 'custom_bot_photo')],
      ['Mensagens programadas', plan => included(plan, 'scheduled_group_messages')],
      ['Transferência gratuita semanal na comunidade', plan => included(plan, 'weekly_free_group_transfer')],
    ];
    return definitions.map(([label, value]) => ({ label, values: catalog.plans.map(value) }));
  }

  function renderComparison(doc, catalog) {
    const head = doc.getElementById('comparison-head');
    const body = doc.getElementById('comparison-body');
    const region = doc.getElementById('plan-comparison');
    const heading = el(doc, 'tr');
    const first = el(doc, 'th', '', 'Recurso'); first.scope = 'col';
    heading.append(first, ...catalog.plans.map(plan => {
      const th = el(doc, 'th', '', plan.label); th.scope = 'col'; return th;
    }));
    head.replaceChildren(heading);
    const rows = comparisonRows(catalog);
    body.replaceChildren(...rows.map(({ label, values }) => {
      const tr = el(doc, 'tr'); const th = el(doc, 'th', '', label); th.scope = 'row'; tr.append(th);
      for (const result of values) {
        tr.append(el(doc, 'td', result === true ? 'com-included' : '', result === true ? 'Incluído' : result === false ? 'Não incluído' : result));
      }
      return tr;
    }));
    region.hidden = false;
  }

  async function readPublicCatalog(fetchFn, url, normalizer, timeoutMs = 4500) {
    if (typeof normalizer !== 'function') return null;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetchFn(url, { method: 'GET', credentials: 'omit', cache: 'no-store',
        referrerPolicy: 'no-referrer', redirect: 'error', signal: controller.signal });
      if (!response.ok) return null;
      return normalizer(await response.json());
    } catch { return null; }
    finally { clearTimeout(timer); }
  }

  function readCatalog(fetchFn, url, timeoutMs = 4500) {
    return readPublicCatalog(fetchFn, url, normalizeCatalog, timeoutMs);
  }

  async function init(win) {
    const doc = win.document;
    const cards = doc.getElementById('plan-cards');
    if (!cards) return;
    const status = doc.getElementById('catalog-status');
    const fieldset = doc.getElementById('plan-period');
    const note = doc.getElementById('transfer-note');
    let catalog = null;
    let months = 1;
    const copy = async (command, code, statusNode) => {
      try {
        if (!win.navigator.clipboard?.writeText) throw new Error('Clipboard não disponível');
        await win.navigator.clipboard.writeText(command);
        statusNode.textContent = 'Comando copiado. Cole na conversa privada do Tico.';
      } catch {
        statusNode.textContent = 'Selecione o comando acima e copie manualmente.';
        if (win.getSelection && doc.createRange) {
          const range = doc.createRange(); range.selectNodeContents(code);
          const selection = win.getSelection(); selection.removeAllRanges(); selection.addRange(range);
        }
      }
    };
    const show = (data, source) => {
      catalog = data;
      cards.replaceChildren(...catalog.plans.map(plan => renderCard(doc, plan, months, copy)));
      fieldset.disabled = false;
      renderComparison(doc, catalog);
      note.textContent = 'Transferência comum de grupo: ' + fmt(catalog.transfer.amountCents) + '. No VIP Comunidade, consulte a condição de transferência gratuita semanal. Confirme as condições na cobrança oficial.';
      note.hidden = false;
      status.textContent = source === 'live' ? 'Catálogo oficial consultado agora.' : 'Catálogo da publicação. Confirme o valor na cobrança no WhatsApp.';
    };
    fieldset.addEventListener('change', event => {
      const value = Number(event.target.value);
      if (!catalog || !MONTHS.includes(value)) return;
      months = value;
      cards.replaceChildren(...catalog.plans.map(plan => renderCard(doc, plan, months, copy)));
    });
    const published = await readCatalog(win.fetch.bind(win), SNAPSHOT);
    if (published) show(published, 'snapshot');
    const url = liveURL(win);
    const current = url ? await readCatalog(win.fetch.bind(win), url) : null;
    if (current) show(current, 'live');
    else if (published) status.textContent = 'Catálogo da publicação · consulta ao vivo indisponível. Confirme os valores no bot.';
    else status.textContent = 'Catálogo indisponível. Envie /planos no privado do Tico para consultar os valores oficiais.';
  }

  if (typeof module === 'object' && module.exports) module.exports = { normalizeCatalog, comparisonRows, paymentCommand, liveURL, readCatalog, readPublicCatalog };
  else if (root?.document) { root.TicoPublicCatalog = Object.freeze({ liveURL, readPublicCatalog }); root.TicoCommercialPlans = Object.freeze({ normalizeCatalog, paymentCommand, liveURL, readCatalog }); init(root); }
})(typeof window !== 'undefined' ? window : null);

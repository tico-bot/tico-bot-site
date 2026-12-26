'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const website = path.join(root, 'apps', 'website');
const html = fs.readFileSync(path.join(website, 'admin.html'), 'utf8');
const listingScript = fs.readFileSync(
  path.join(website, 'assets/js/admin/page/09-anti-link-audit-part.js'),
  'utf8',
);
const timelineScript = fs.readFileSync(
  path.join(website, 'assets/js/admin/page/10-anti-link-audit-timeline-part.js'),
  'utf8',
);
const script = listingScript + '\n' + timelineScript;
const css = fs.readFileSync(
  path.join(website, 'assets/css/pages/anti-link-audit.css'),
  'utf8',
);
const build = fs.readFileSync(path.join(root, 'tools/build-site.cjs'), 'utf8');

test('a auditoria tem navegação desktop e mobile integrada ao painel administrativo', () => {
  assert.match(html, /data-aba="auditoria"/);
  assert.match(html, /id="aba-auditoria"/);
  assert.match(html, /Auditoria Anti-Link/);
  assert.match(build, /assets\/js\/admin\/page\/09-anti-link-audit-part\.js/);
  assert.match(build, /assets\/js\/admin\/page\/10-anti-link-audit-timeline-part\.js/);
});

test('os filtros da interface correspondem aos campos suportados pela API', () => {
  for (const id of [
    'anti-audit-inicio',
    'anti-audit-fim',
    'anti-audit-etapa',
    'anti-audit-resultado',
    'anti-audit-origem',
    'anti-audit-modo',
    'anti-audit-grupo',
    'anti-audit-consequencia',
  ]) {
    assert.ok(html.includes('id="' + id + '"'), 'filtro ausente: ' + id);
  }
  for (const field of [
    'etapa', 'resultado', 'origemSocket', 'modo', 'grupo', 'consequencia',
  ]) {
    assert.ok(script.includes(field + ": antiAuditElement("), 'campo não mapeado: ' + field);
  }
  assert.ok(script.includes("query.set('inicio'"));
  assert.ok(script.includes("query.set('fim'"));
  assert.ok(script.includes('pagina: String(page)'));
  assert.ok(script.includes('ANTI_AUDIT_PAGE_SIZE = 25'));
});

test('a interface consulta os três endpoints GET da auditoria com a sessão administrativa existente', () => {
  assert.match(script, /adminHeaders\(\)/);
  assert.match(script, /method: 'GET'/);
  assert.match(script, /\/admin\/anti-link-audit\/incidentes\?/);
  assert.match(script, /\/admin\/anti-link-audit\/incidentes\//);
  assert.match(script, /\/admin\/anti-link-audit\/correlacao\//);
  assert.match(script, /ANTI_AUDIT_TIMELINE_LIMIT = 500/);
  assert.match(script, /proximoCursor/);
  assert.match(script, /cursor,/);
  assert.match(script, /antiAuditLoadOlderTimeline/);
  assert.match(script, /cache: 'no-store'/);
  assert.match(script, /credentials: 'omit'/);
  assert.ok(html.includes('id="btn-anti-audit-timeline-more"'));
});

test('a linha temporal distingue observação da Sentinela e moderação do Tico principal', () => {
  assert.match(html, /A Sentinela é observadora/);
  assert.match(html, /Tico principal executa os filtros/);
  assert.match(script, /Sentinela · observadora/);
  assert.match(script, /Tico principal/);
  assert.match(script, /Confirmada pelo WhatsApp/);
  assert.match(script, /Não confirmada/);
  assert.match(script, /Tentativa registada/);
});

test('a interface usa apenas campos sanitizados e não consulta conteúdo bruto nem JIDs de participantes', () => {
  assert.match(script, /event\.recepcao/);
  assert.match(script, /event\.analise/);
  assert.match(script, /event\.deteccao/);
  assert.match(script, /event\.configuracao/);
  assert.match(script, /event\.identidade/);
  assert.match(script, /event\.moderacao/);
  assert.doesNotMatch(script, /\.conteudoIntegral|\.conteudoOriginal|\.remetenteJid|\.participantJid|\.rawMessage/);
  assert.doesNotMatch(script, /message\.message|message\.text/);
  assert.match(script, /antiAuditGroupLabel/);
  assert.match(script, /Identificador indisponível/);
});

test('a auditoria é somente de leitura e não expõe acções de moderação', () => {
  assert.match(html, /Somente leitura/);
  assert.doesNotMatch(script, /method:\s*'(POST|PATCH|PUT|DELETE)'/);
  assert.doesNotMatch(script, /\/admin\/(ban|kick|remove|moderate|warn)/);
  assert.doesNotMatch(html, /data-audit-action/);
});

test('a interface trata estados de carregamento, erro, lista vazia e paginação', () => {
  for (const id of [
    'anti-audit-loading',
    'anti-audit-error',
    'anti-audit-empty',
    'anti-audit-list',
    'anti-audit-pagination',
    'anti-audit-timeline-loading',
    'anti-audit-timeline-error',
    'anti-audit-timeline-empty',
    'anti-audit-timeline-more',
  ]) {
    assert.ok(html.includes('id="' + id + '"'), 'estado ausente: ' + id);
  }
  assert.match(script, /temMaisAntigos/);
  assert.match(script, /proximoCursor/);
  assert.match(script, /antiAuditTimelineEvents = \[\.\.\.uniqueOlder, \.\.\.antiAuditTimelineEvents\]/);
});

test('o painel acrescenta eventos antigos antes dos mais recentes e esconde o botão ao chegar ao início', async () => {
  class MockElement {
    constructor() {
      this.listeners = {};
      this.value = '';
      this.textContent = '';
      this.innerHTML = '';
      this.disabled = false;
      this.dataset = {};
      this.classes = new Set(['hidden']);
      this.classList = {
        toggle: (name, force) => {
          const enabled = Boolean(force);
          if (enabled) this.classes.add(name);
          else this.classes.delete(name);
        },
        contains: name => this.classes.has(name),
        add: name => this.classes.add(name),
        remove: name => this.classes.delete(name),
      };
    }
    addEventListener(name, callback) { this.listeners[name] = callback; }
    scrollIntoView() {}
  }

  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(match => match[1]);
  const elements = new Map(ids.map(id => [id, new MockElement()]));
  const requests = [];
  const pages = [
    {
      total: 2,
      temMaisAntigos: true,
      proximoCursor: 'm' + 'a'.repeat(24),
      eventos: [{
        id: 'event-new',
        etapa: 'decisao',
        resultado: 'sucesso',
        ator: 'tico-principal',
        origemSocket: 'tico-principal',
        acao: 'Evento mais recente',
        timestamp: '2026-12-26T05:00:03.000Z',
      }],
    },
    {
      total: 2,
      temMaisAntigos: false,
      proximoCursor: null,
      eventos: [{
        id: 'event-old',
        etapa: 'recepcao',
        resultado: 'iniciado',
        ator: 'sentinela',
        origemSocket: 'sentinela',
        acao: 'Evento mais antigo',
        timestamp: '2026-12-26T05:00:01.000Z',
      }],
    },
  ];

  const context = vm.createContext({
    document: {
      getElementById: id => {
        if (!elements.has(id)) elements.set(id, new MockElement());
        return elements.get(id);
      },
      addEventListener() {},
    },
    ABAS_VALIDAS: ['dashboard'],
    titulosAbas: {},
    ativarAba() {},
    API: 'https://api.example.test',
    URLSearchParams,
    adminHeaders: () => ({ Authorization: 'Bearer test-token' }),
    escapeHtml: value => String(value ?? '').replace(/[&<>"']/g, char => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    }[char])),
    gruposCache: [],
    nomeExibicao: () => 'Grupo de teste',
    fetch: async url => {
      requests.push(String(url));
      const page = pages[requests.length - 1];
      return { ok: true, json: async () => page };
    },
  });

  vm.runInContext(script, context, { filename: 'admin-anti-link-audit.js' });
  const incidentId = 'al-' + 'a'.repeat(61);
  await context.antiAuditLoadTimeline('incident', incidentId);

  const timeline = elements.get('anti-audit-timeline-list');
  const more = elements.get('anti-audit-timeline-more');
  assert.ok(
    timeline.innerHTML.includes('Evento mais recente'),
    'erro da linha temporal: ' + elements.get('anti-audit-timeline-error').textContent
  );
  assert.equal(more.classList.contains('hidden'), false);
  assert.equal(elements.get('btn-anti-audit-timeline-more').disabled, false);

  await context.antiAuditLoadOlderTimeline();
  const olderIndex = timeline.innerHTML.indexOf('Evento mais antigo');
  const newerIndex = timeline.innerHTML.indexOf('Evento mais recente');
  assert.ok(olderIndex >= 0 && newerIndex >= 0 && olderIndex < newerIndex);
  assert.equal(more.classList.contains('hidden'), true);
  assert.equal(requests.length, 2);
  const firstUrl = new URL(requests[0]);
  const secondUrl = new URL(requests[1]);
  assert.equal(firstUrl.searchParams.get('limite'), '500');
  assert.equal(firstUrl.searchParams.get('cursor'), null);
  assert.equal(secondUrl.searchParams.get('limite'), '500');
  assert.equal(secondUrl.searchParams.get('cursor'), 'm' + 'a'.repeat(24));
});

test('a página possui estilos responsivos e o módulo JavaScript é sintaticamente válido', () => {
  assert.match(html, /assets\/css\/pages\/anti-link-audit\.css/);
  assert.match(css, /@media \(max-width: 760px\)/);
  assert.match(css, /@media \(max-width: 480px\)/);
  assert.doesNotThrow(() => new vm.Script(script, { filename: '09-anti-link-audit-part.js' }));
});

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const root = path.join(__dirname, '../apps/website');
const source = ['04a-user-directory-part.js', '04b-user-profile-part.js']
  .map(file => fs.readFileSync(path.join(root, 'assets/js/admin/page', file), 'utf8')).join('\n');
const html = fs.readFileSync(path.join(root, 'admin.html'), 'utf8');
const css = fs.readFileSync(path.join(root, 'assets/css/pages/admin-users.css'), 'utf8');

function harness() {
  const nodes = new Map(), requests = [], timers = new Map(), messages = [], confirm = [];
  let timerId = 0, session = 'token';
  function node(id) {
    if (nodes.has(id)) return nodes.get(id);
    const hidden = new Set(['hidden']), events = {};
    const el = {
      id, value: '', textContent: '', innerHTML: '', dataset: {}, disabled: false,
      classList: { add: v => hidden.add(v), remove: v => hidden.delete(v), contains: v => hidden.has(v) },
      addEventListener: (name, handler) => { events[name] = handler; },
      fire: (name, extra = {}) => events[name]?.({ target: el, preventDefault() {}, ...extra }),
      click: () => el.fire('click'), focus() { el.focused = true; },
      replaceChildren() { el.innerHTML = ''; }, add() {}, querySelectorAll() { return []; },
      dispatchEvent(event) { el.fire(event.type); }
    };
    nodes.set(id, el);
    return el;
  }
  const window = node('window');
  const context = vm.createContext({
    API: '/api', $: node, window, URLSearchParams, AbortController, Event,
    Option: function(text, value) { return { text, value }; },
    setTimeout(fn, delay) { timers.set(++timerId, { fn, delay }); return timerId; },
    clearTimeout(id) { timers.delete(id); },
    fetch(url, options) { return new Promise(resolve => requests.push({ url, options, respond(data, status = 200) {
      resolve({ ok: status >= 200 && status < 300, status, json: async () => data });
    } })); },
    show(id) { node(id).classList.remove('hidden'); },
    hide(id) { node(id).classList.add('hidden'); },
    adminHeaders: () => ({ Authorization: 'Bearer ' + session }),
    adminToken: () => session,
    escapeHtml: s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c])),
    formatNum: n => Number(n || 0).toLocaleString('pt-BR'),
    toast: msg => messages.push(msg),
    abrirModal: (title, msg, fn) => confirm.push({ title, msg, fn }),
    atualizarCatalogoInventario() {}, carregarWarnUsers() {}, nomeGrupoPorJid: jid => jid,
    TicoIcons: { svg: () => '' }, invAtual: []
  });
  vm.runInContext(fs.readFileSync(path.join(root,'assets/js/core/phone-display.js'),'utf8'),context);
  vm.runInContext(source, context);
  const settle = () => new Promise(resolve => setImmediate(resolve));
  return { nodes, node, requests, messages, confirm, timers, context, settle,
    input(value) { node('usuarios-busca-input').value = value; node('usuarios-busca-input').fire('input'); },
    flush() { for (const [id, t] of timers) { timers.delete(id); t.fn(); } },
    select(index) { node('usuarios-lista').fire('click', { target: { closest: () => ({ dataset: { userIndex: String(index) } }) } }); },
    logout() { session = ''; window.fire('tico-admin-session-changed'); }
  };
}
const one = { idWhatsApp: '55123@s.whatsapp.net', nome: '<img src=x>', username: 'felipe', uid: 'tico-1', role: 'user', warns: 2 };
const two = { idWhatsApp: '456@lid', nome: 'Outro', role: 'admin', banido: false };
const response = (usuarios, extra = {}) => ({ usuarios, total: usuarios.length, page: 1, limit: 20, hasMore: false, ...extra });

test('digitação de prefixo 65 usa busca, debounce de 300 ms, não detalhe; descarta resposta ultrapassada', async () => {
  const h = harness();
  h.input('6'); h.flush(); assert.equal(h.requests.length, 0);
  h.input('65'); assert.equal([...h.timers.values()][0].delay, 300); h.flush();
  const primeira = h.requests[0];
  assert.match(primeira.url, /\/admin\/usuarios\/busca\?q=65&page=1&limit=20/);
  assert.equal(primeira.options.headers.Authorization, 'Bearer token');
  assert.equal(primeira.options.cache, 'no-store');
  h.input('651'); assert.equal(primeira.options.signal.aborted, true); h.flush();
  h.requests[1].respond(response([one], { total: 24, hasMore: true })); await h.settle();
  primeira.respond(response([two])); await h.settle();
  assert.match(h.node('usuarios-lista').innerHTML, /&lt;img src=x&gt;/);
  assert.doesNotMatch(h.node('usuarios-lista').innerHTML, /Outro|<img/);
  assert.match(h.node('usuarios-busca-status').textContent, /24 resultado/);
  assert.equal(h.node('usuarios-proxima').disabled, false);
  h.node('usuarios-proxima').click();
  assert.match(h.requests[2].url, /q=651&page=2&limit=20/);
  h.requests[2].respond(response([two])); await h.settle();
  assert.match(h.node('usuarios-lista').innerHTML, /Outro/);
  assert.equal(h.node('usuarios-anterior').disabled, false);
  h.node('btn-refresh-usuarios').click();
  assert.equal(h.node('usuarios-lista').innerHTML, '');
  assert.equal(h.node('usuarios-lista-wrap').classList.contains('hidden'), true);
});
test('vazio, erro de busca ampla, retry e nova busca têm estados distintos', async () => {
  const h = harness();
  h.input('65'); h.flush();
  h.requests[0].respond({}, 422); await h.settle();
  assert.match(h.node('usuarios-busca-status').textContent, /Refine/);
  assert.equal(h.node('usuarios-erro').classList.contains('hidden'), false);
  h.node('btn-buscar-usuario').click();
  h.requests[1].respond(response([])); await h.settle();
  assert.equal(h.node('usuarios-vazio').classList.contains('hidden'), false);
  assert.equal(h.node('usuarios-erro').classList.contains('hidden'), true);
});
test('seleção carrega ficha somente por ID, evita troca de alvo em confirmação e limpa no logout', async () => {
  const h = harness();
  h.input('65'); h.flush();
  h.requests[0].respond(response([one, two])); await h.settle();
  h.select(0); h.select(1);
  assert.equal(h.requests[1].options.signal.aborted, true);
  h.requests[2].respond({ usuario: { ...two, grupos: [] } }); await h.settle();
  h.requests[1].respond({ usuario: one }); await h.settle();
  assert.equal(h.node('usr-nome').textContent, 'Outro');
  assert.equal(h.node('usr-banir').hidden, true);
  h.select(0);
  assert.match(h.requests[3].url, /\/admin\/usuario\/55123%40s.whatsapp.net$/);
  h.requests[3].respond({ usuario: { ...one, bancoInvestido: 9, grupos: [{ idGrupo:'g@g.us', nomeGrupo:'Grupo', bancoInvestido:9 }], warnsPorGrupo:{'g@g.us':2} } }); await h.settle();
  assert.equal(h.node('usr-nome').textContent, one.nome);
  assert.equal(h.node('usr-banco-global').textContent, '9');
  assert.match(h.node('usr-grupos-lista').innerHTML, /Banco: 9/);
  assert.equal(h.node('usr-banir').hidden, false);
  h.node('usr-banir').click(); assert.match(h.confirm[0].msg, /Banir/);
  h.select(1); h.requests[4].respond({ usuario: two }); await h.settle();
  await h.confirm[0].fn();
  assert.equal(h.requests.length, 5);
  assert.match(h.messages[0], /selecionada mudou/);
  h.logout();
  assert.equal(h.node('usr-nome').textContent, '');
  assert.equal(h.node('usuarios-lista').innerHTML, '');
  assert.equal(h.node('usuarios-resultado').classList.contains('hidden'), true);
});
test('a interface tem busca acessível, seções, estados e animação reduzida sem dados de contas', () => {
  const fragment = html.slice(html.indexOf('<!-- ===== ABA: USUÁRIOS ===== -->'), html.indexOf('<!-- ===== ABA: ECONOMIA ===== -->'));
  assert.match(fragment, /type="search"/);
  assert.match(fragment, /aria-live="polite"/);
  for (const heading of ['Economia','Nível / XP','Inventário','Moderação']) assert.ok(fragment.includes('<summary>' + heading + '</summary>'));
  assert.doesNotMatch(fragment, /senha|email|token/i);
  assert.match(css, /prefers-reduced-motion: reduce/);
});

// Integration safeguard: the old 04/05 split fell inside setLevelXp().
// The directory/profile fragments must execute at top level, not inside that action.
test('o bundle administrativo mantém a busca e ficha fora da função de alteração de XP', () => {
  const bundle = fs.readFileSync(path.join(__dirname, '../dist/assets/js/pages/admin.js'), 'utf8');
  const directory = bundle.indexOf('function agendarBuscaUsuario()');
  const profile = bundle.indexOf('function renderUsuario(u)');
  const levelAction = bundle.indexOf('async function setLevelXp()');
  assert.ok(directory >= 0 && profile > directory && levelAction > profile);
  assert.match(fs.readFileSync(path.join(root, 'assets/js/admin/page/05-panel-part.js'), 'utf8'), /^\s*async function setLevelXp\(\) \{/u);
  assert.doesNotThrow(() => new vm.Script(bundle));
});

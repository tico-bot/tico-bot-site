'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const base = path.join(__dirname, '../apps/website');
const html = fs.readFileSync(path.join(base, 'admin.html'), 'utf8');
const profileActions = fs.readFileSync(path.join(base, 'assets/js/admin/page/04-panel-part.js'), 'utf8');
const groupActions = fs.readFileSync(path.join(base, 'assets/js/admin/page/02-panel-part.js'), 'utf8');
const section = profileActions.slice(profileActions.indexOf('    function obterMotivoEconomia'), profileActions.indexOf('    /* ===== LEVEL / XP ===== */'));
test('no direct currency grant in user or group panel', () => {
  assert.doesNotMatch(html, /id="btn-dar-gold"/);
  assert.doesNotMatch(groupActions, /data-op="dar"/);
  assert.match(html, /id="usr-gold-motivo"/);
  assert.match(groupActions, /id="gold-motivo-/);
});
test('user debit requires reason, then passes captured reason on confirmed existing action', async () => {
  const nodes = new Map(), requests = [], toasts = [], confirms = [];
  const get = id => {
    if (!nodes.has(id)) nodes.set(id, { value: '', selectedOptions: [{ text: 'Grupo' }],
      addEventListener(_type, cb) { this.click = cb; }, focus() {} });
    return nodes.get(id);
  };
  vm.runInNewContext(section, {
    $: get, usuarioAtual: { idWhatsApp: 'target', nome: 'Teste' }, formatNum: String,
    toast: text => toasts.push(text), confirmarAcaoUsuario: (title, text, cb) => confirms.push(cb),
    adminHeaders: () => ({}), API: '/api',
    atualizarUsuarioSelecionado() {}, fetch: async (url, options) => {
      requests.push({ url, options });
      return { ok: true, json: async () => ({ ok: true, auditoriaId: 'a' }) };
    },
  });
  get('usr-acao-grupo').value = 'grupo';
  get('usr-gold-valor').value = '10';
  await get('btn-remover-gold').click();
  assert.equal(confirms.length, 0);
  assert.match(toasts.at(-1), /motivo/);
  get('usr-gold-motivo').value = 'Correcao de saldo por erro anterior';
  await get('btn-remover-gold').click();
  assert.equal(requests.length, 0);
  assert.equal(confirms.length, 1);
  get('usr-gold-motivo').value = 'Motivo trocado depois da confirmacao';
  await confirms[0]('target');
  assert.deepEqual(JSON.parse(requests[0].options.body), { idGrupo: 'grupo', valor: 10,
    operacao: 'remover', motivo: 'Correcao de saldo por erro anterior' });
});

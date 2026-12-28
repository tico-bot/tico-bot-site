'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

test('snapshot público de comandos é versão 1, rastreável e sem operações privadas do Admin', t => {
  const root = path.resolve(__dirname, '..');
  const snapshotPath = path.join(root, 'apps/website/assets/data/command-catalog.json');
  const raw = fs.readFileSync(snapshotPath, 'utf8');
  const catalog = JSON.parse(raw);
  assert.equal(catalog.schemaVersion, 1);
  assert.equal(catalog.prefix, '/');
  assert.ok(catalog.categories.length >= 12);
  assert.ok(catalog.commands.length >= 400);
  const categoryIds = new Set(catalog.categories.map(category => category.id));
  const ids = new Set();
  const denied = new Set(['pagamentos', 'confirmarpagamento', 'retomarativacao', 'recusarpagamento', 'mensalidades', 'consultarpagamento', 'vipchamados', 'vipresolver', 'vipnovidade', 'comnumero', 'botreset']);
  for (const entry of catalog.commands) {
    assert.ok(!ids.has(entry.id), entry.id);
    ids.add(entry.id);
    assert.ok(categoryIds.has(entry.category));
    assert.ok(entry.usage.startsWith('/' + entry.command));
    assert.ok(entry.examples.length && entry.examples.every(example => example.startsWith('/')));
    assert.ok(['private', 'group', 'both', 'conditional'].includes(entry.context));
    assert.ok(['everyone', 'group-admin', 'group-moderator', 'conditional'].includes(entry.permission));
    assert.ok(['free-group', 'group-plan', 'conditional'].includes(entry.access));
    for (const name of [entry.command, ...entry.aliases]) assert.ok(!denied.has(name), name);
  }
  assert.doesNotMatch(raw, /(?:ownerJid|inviteCode|PIX_KEY|@s\.whatsapp\.net|@g\.us|pixKey|adminKey)/iu);
  const bot = path.resolve(root, '../../Bots/Tico-Bot');
  const exporter = path.join(bot, 'src/scripts/export-command-catalog.cjs');
  if (fs.existsSync(exporter) && fs.existsSync(path.join(bot, 'node_modules'))) {
    assert.equal(raw.replace(/\r\n/g, '\n'), execFileSync(process.execPath, [exporter], { encoding: 'utf8' }));
  } else t.diagnostic('Checkout do Bot não disponível: validação estática do snapshot realizada.');
});

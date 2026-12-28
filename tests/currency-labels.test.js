'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const WEBSITE = path.join(ROOT, 'apps', 'website');
const read = file => fs.readFileSync(path.join(file.startsWith('dist/') ? ROOT : WEBSITE, file), 'utf8');

test('ranking and profile display the currency as Prata', () => {
  const ranking = read('index.html');
  const profile = read('perfil.html') + '\\n' + read('assets/js/pages/profile.js');

  assert.match(ranking, /data-sort="gold"/);
  assert.match(ranking, /class="sort-chip"[^>]*data-sort="gold"[^>]*>[\s\S]*?Prata/);
  assert.match(ranking, /class="modal-stat-label">Saldo em Prata<\/span>/);
  assert.doesNotMatch(ranking, /data-sort="gold">Gold<\/button>/);
  assert.doesNotMatch(ranking, /class="modal-stat-label">Gold<\/span>/);

  assert.match(profile, /class="stat-label">Prata<\/span>/);
  assert.match(profile, /class="grupo-stat-label">Prata<\/span>/);
  assert.doesNotMatch(profile, /class="stat-label">Gold<\/span>/);
  assert.doesNotMatch(profile, /class="grupo-stat-label">Gold<\/span>/);
});

test('Slots and racing pages display currency as Prata in balances, results and validation', () => {
  const pages = [
    ['Jogos/slots.html', 'assets/js/games/casino.js'],
    ['Jogos/corrida.html', 'assets/js/games/racing.js'],
  ];
  for (const [page, scriptPath] of pages) {
    const html = read(page);
    const script = read(scriptPath);
    const source = html + '\n' + script;
    assert.match(html, /— Prata<\/strong>/, page);
    assert.match(script, /fmtNum\(saldoAtual\) \+ ' Prata'/, page);
    assert.match(source, /(Aposta mínima: 10 Prata|Mínimo: 10 Prata)/, page);
    assert.match(script, /fmtNum\(saldoFinal\).*Prata/, page);
    assert.doesNotMatch(source, /Aposte seu gold|Aposta mínima: 10 gold|Aposta máxima: 100\.000 gold/, page);
  }
});

test('admin-facing currency labels and confirmations use Prata', () => {
  const admin = read('admin.html');
  const adminScript = read('dist/assets/js/pages/admin.js');


  for (const text of ['Ver Prata', 'Saldo total em Prata', 'Correções administrativas de Prata', 'Prata em circulação', 'Maior saldo global em Prata']) {
    assert.ok(admin.includes(text) || adminScript.includes(text), 'admin should contain ' + text);
  }
  for (const source of [admin, adminScript]) {
    assert.doesNotMatch(source, /Zerar Gold|Dar Gold|Remover Gold|Ver Gold|Gold em circulação|Maior Gold Global|gold transferido com sucesso/i);
  }
  assert.match(adminScript, /zerar TODO o saldo em Prata de \$\{membro\}/i);
  assert.match(adminScript, /Transferência de \$\{formatNum\(valor\)\} Prata concluída com sucesso/);
});

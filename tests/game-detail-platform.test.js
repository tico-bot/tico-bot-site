'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '../apps/website');
const read = file => fs.readFileSync(path.join(root,file), 'utf8');
const cases = [
  ['cara-ou-coroa','coin',['coin-area','coin-game-card','grupo-select','aposta-input','btn-play','result-title','history-list']],
  ['minas','minas',['minas-area','setup-card','minas-board','grupo-select','aposta-input','btn-start','btn-cashout']],
  ['slots','slots',['cassino-area','slot-machine','grupo-select','aposta-input','btn-spin','reels','paytable','history-list']]
];
test('jogos individuais compartilham composição e pré-carregamento de conta', () => {
  for(const [file, key, ids] of cases){
    const html=read('Jogos/'+file+'.html');
    assert.match(html,new RegExp('class="game-detail game-detail--'+key+'" data-tico-preload="account"'));
    assert.match(html,/game-detail-platform\.css/);
    assert.match(html,/tico-inteligente\.js/);
    assert.match(html,/href="cassino\.html" aria-label="Voltar à central de jogos"/);
    assert.match(html,/<main class=/);
    assert.match(html,/Prata virtual/);
    assert.match(html,/role="status" aria-live="polite"/);
    assert.match(html,/href="\.\.\/admin\.html" hidden/);
    const found=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
    assert.equal(new Set(found).size,found.length,file+' IDs únicos');
    for(const id of ids)assert.ok(found.includes(id),file+': '+id);
  }
});
test('estilos são locais, preservam o estado oculto e respeitam redução de movimento',()=>{
  const css=read('assets/css/pages/game-detail-platform.css');
  assert.match(css,/\.game-detail \[hidden\]/);
  assert.match(css,/prefers-reduced-motion:reduce/);
  assert.match(css,/max-width: 520px/);
  assert.match(css,/tico-ui-surface/);
});

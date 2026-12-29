'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {format}=require('../apps/website/assets/js/core/phone-display');
test('telefone brasileiro usa DDI, DDD e hífen sem mudar os dígitos',()=>{
 assert.equal(format('5511999999999'),'+55 (11) 99999-9999');
 assert.equal(format('+55 (65) 3333-3333'),'+55 (65) 3333-3333');
 assert.equal(format('573001234567'),'+57 300 123-4567');
 assert.equal(format('351912345678'),'+351 912 345 678');
 assert.equal(format('819012345678'),'+819012345678');
});
test('não converte identificadores WhatsApp, placeholders e textos em telefones',()=>{
 for(const value of ['123456789012345@lid','5511999999999@s.whatsapp.net','N/D','?','—','abc123456789','',null])assert.equal(format(value),'');
});
test('telas reutilizam o mesmo formatador e mantêm a escolha de ocultação',()=>{
 const root=path.join(__dirname,'../apps/website');
 for(const file of ['index.html','perfil.html','ppp.html','admin.html']){
  const html=fs.readFileSync(path.join(root,file),'utf8');
  assert.match(html,/phone-display\.js/);
 }
 const source=fs.readFileSync(path.join(root,'assets/js/ranking/ranking-view.js'),'utf8');
 assert.match(source,/user\.telefoneOculto \? '' : window\.TicoPhoneDisplay\.format/);
});

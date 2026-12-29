'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.join(__dirname,'../apps/website');
const read=f=>fs.readFileSync(path.join(root,f),'utf8');
test('cache pessoal é removido por sessão sem afetar outra conta ou cache público',()=>{
 const storage=new Map();const sessionStorage={getItem:key=>storage.get(key)||null,setItem:(key,v)=>storage.set(key,v),removeItem:key=>storage.delete(key),get length(){return storage.size},key:i=>[...storage.keys()][i]};
 const window={};vm.runInNewContext(read('assets/js/core/session-cache.js'),{window,sessionStorage});
 const cache=window.TicoSessionCache;
 sessionStorage.setItem('piro_jwt','header.payload.account-one');cache.write('profile','local',{name:'one'});
 sessionStorage.setItem('piro_jwt','header.payload.account-two');cache.write('profile','local',{name:'two'});
 sessionStorage.removeItem('piro_jwt');cache.write('public','local',{info:1});
 cache.clearSession('header.payload.account-one');
 assert.equal([...storage.keys()].some(key=>key.endsWith(':account-one')),false);
 sessionStorage.setItem('piro_jwt','header.payload.account-two');assert.equal(cache.read('profile','local',60000).data.name,'two');
 sessionStorage.removeItem('piro_jwt');assert.equal(cache.read('public','local',60000).data.info,1);
});
test('perfil separa o cadastro da solicitação de eliminação e usa API central para resumo',()=>{
 const html=read('perfil.html');assert.match(html,/Encerrar cadastro web/);assert.match(html,/suporte\.html\?privacidade=deletion/);
 assert.match(html,/privacy-download-summary/);
 const js=read('assets/js/pages/profile-privacy.js');
 assert.match(js,new RegExp('TicoMemberApi'));
 assert.match(js,/URL\.revokeObjectURL/);
 assert.doesNotMatch(js,/localStorage|sessionStorage/);
});

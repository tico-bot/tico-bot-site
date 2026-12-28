'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const path=require('node:path');
const root=path.join(__dirname,'../apps/website');
const read=f=>fs.readFileSync(path.join(root,f),'utf8');
const part1=read('assets/js/admin/page/01-panel-part.js');
const part4=read('assets/js/admin/page/04-panel-part.js');
test('shell mantém as doze áreas administrativas e a proteção visual inicial',()=>{
  const html=read('admin.html');
  assert.match(html,/<div id="painel" class="hidden">/);
  assert.match(html,/<main class="conteudo" id="admin-main">/);
  assert.match(html,/<\/main><!-- \/conteudo -->/);
  assert.match(html,/id="admin-menu-search"/);
  assert.match(html,/id="admin-api-slot"/);
  assert.match(html,/role="dialog" aria-modal="true" aria-labelledby="modal-titulo"/);
  assert.match(html,/id="dash-feedback"[^>]*role="status"/);
  for(const key of ['dashboard','grupos','cobranca','suporte','mensagens','warns','ppp','usuarios','economia','logs','auditoria','contas']){
    assert.match(html,new RegExp('id="aba-'+key+'"'));
    assert.match(html,new RegExp('data-aba="'+key+'"'));
  }
  assert.doesNotMatch(html,/iframe[^>]*grupos\.html/);
});
test('respostas antigas não atualizam a sessão administrativa ou a consulta mais recente',()=>{
  let token='A';let renders=0;
  const start=part1.indexOf('const adminDashboardSources =');
  const end=part1.indexOf('let adminSessionTimer',start);
  const sandbox={adminToken:()=>token,atualizarDashboard:()=>renders++};
  vm.createContext(sandbox);
  vm.runInContext(part1.slice(start,end)+';globalThis.api={iniciarConsultaAdmin,concluirConsultaAdmin,resetAdminDashboardSources,adminDashboardSources}',sandbox);
  const api=sandbox.api;
  const first=api.iniciarConsultaAdmin('grupos');const second=api.iniciarConsultaAdmin('grupos');
  assert.equal(api.concluirConsultaAdmin('grupos',first,true),false);
  assert.equal(api.concluirConsultaAdmin('grupos',second,true),true);
  assert.equal(api.adminDashboardSources.grupos.loaded,true);
  const third=api.iniciarConsultaAdmin('grupos');
  assert.equal(api.concluirConsultaAdmin('grupos',third,false),true);
  assert.equal(api.adminDashboardSources.grupos.loaded,true,'cache mantém último valor confirmado');
  const pending=api.iniciarConsultaAdmin('warns');token='B';api.resetAdminDashboardSources();
  assert.equal(api.concluirConsultaAdmin('warns',pending,true),false);
  assert.equal(api.adminDashboardSources.warns.loaded,false);
  assert.ok(renders>0);
});
test('dashboard distingue erro de ausência de dados e mostra valores confirmados',()=>{
  const map=new Map();
  const element=id=>{if(!map.has(id)){const cls=new Set();const card={dataset:{}};map.set(id,{textContent:'',innerHTML:'',dataset:{},classList:{toggle(k,active){if(active)cls.add(k);else cls.delete(k);},contains:k=>cls.has(k)},closest:()=>card,querySelector:()=>element('status-dot')});}return map.get(id);};
  const part3=read('assets/js/admin/page/03-panel-part.js');
  const start=part3.indexOf('function atualizarDashboard()');
  const tail=part4.indexOf('function atualizarIndicadoresAdmin()');
  const code=part3.slice(start)+part4.slice(0,tail);
  const sandbox={$:element,gruposCache:[],warnsCache:[{banido:false}],adminDashboardSources:{grupos:{state:'error',loaded:false},warns:{state:'ready',loaded:true}},ordenarGrupos:()=>[],formatNum:n=>String(n),horaAgora:()=> '10:00'};
  vm.createContext(sandbox);vm.runInContext(code+';atualizarDashboard()',sandbox);
  assert.equal(element('dash-total-grupos').textContent,'—');
  assert.equal(element('dash-total-warns').textContent,'1');
  assert.equal(element('dash-feedback').classList.contains('hidden'),false);
  assert.match(element('dash-feedback-text').textContent,/grupos/);
  sandbox.adminDashboardSources.grupos={state:'ready',loaded:true};
  vm.runInContext('atualizarDashboard()',sandbox);
  assert.equal(element('dash-total-grupos').textContent,'0');
  assert.equal(element('dash-feedback').classList.contains('hidden'),true);
});
test('modal cancela callback e perde permissão ao encerrar a sessão',()=>{
  assert.match(part1,/function fecharModalConfirmacao[\s\S]*?modalCallback=null/);
  assert.match(part1,/if \(callback && adminToken\(\)\) callback\(\)/);
  assert.match(part1,/resetAdminDashboardSources\(\);\s*fecharSidebar\(\);\s*fecharModalConfirmacao\(false\);/);
});

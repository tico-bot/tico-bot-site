'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.join(__dirname,'../apps/website/assets/js');
const read=f=>fs.readFileSync(path.join(root,f),'utf8');
const tick=()=>new Promise(r=>setImmediate(r));
function setupGuard(){
 const storage=new Map([['piro_jwt','old'],['piro_admin_token','old-admin']]);
 const sessionStorage={getItem:k=>storage.get(k)||null,removeItem:k=>storage.delete(k),setItem:(k,v)=>storage.set(k,v)};
 const calls=[],writes=[],redirects=[],events=[];
 const window={
  location:{pathname:'/perfil.html',search:'',href:'https://example.test/perfil.html',replace:url=>redirects.push(url)},
  sessionStorage,localStorage:{getItem:()=>null,removeItem:()=>{}},
  TICO_API_BASE:'https://example.test/api',atob:globalThis.atob,
  fetch:(url,options)=>new Promise(resolve=>calls.push({url,token:options.headers.Authorization,resolve})),
  addEventListener:()=>{},dispatchEvent:e=>events.push(e.detail),
  setTimeout:()=>1,clearTimeout:()=>{},
  TicoSessionCache:{write:(...args)=>writes.push(args)},
 };
 const doc={documentElement:{classList:{remove:()=>{},add:()=>{}}},dispatchEvent:()=>{}};
 vm.runInNewContext(read('core/auth-guard.js'),{window,document:doc,URL,URLSearchParams,CustomEvent:class{constructor(type,options){this.detail=options.detail;}}});
 return {storage,window,calls,writes,redirects,events};
}
const response=(status,data={})=>({ok:status===200,status,json:async()=>data});
test('a rejeição de uma verificação anterior não apaga tokens novos nem restaura informações antigas',async()=>{
 const s=setupGuard();assert.equal(s.calls.length,2);
 s.storage.set('piro_jwt','new');s.storage.set('piro_admin_token','new-admin');
 s.calls[0].resolve(response(401));s.calls[1].resolve(response(403));await tick();
 assert.equal(s.storage.get('piro_jwt'),'new');assert.equal(s.storage.get('piro_admin_token'),'new-admin');
 assert.equal(s.calls.length,4);s.calls[2].resolve(response(200,{name:'Nova conta'}));s.calls[3].resolve(response(200,{ok:true,expiresAt:Date.now()+100000}));await tick();
 assert.equal(s.window.TICO_AUTH_STATE.member,true);assert.equal(s.window.TICO_AUTH_STATE.admin,true);
 assert.equal(s.writes.length,1);assert.equal(s.writes[0][2].name,'Nova conta');assert.equal(s.redirects.length,0);
});
test('uma resposta de sucesso atrasada não reabre a sessão encerrada',async()=>{
 const s=setupGuard();s.storage.clear();s.calls[0].resolve(response(200,{name:'Conta anterior'}));s.calls[1].resolve(response(200,{ok:true,expiresAt:Date.now()+100000}));await tick();
 assert.equal(s.writes.length,0);assert.equal(s.window.TICO_AUTH_STATE.member,false);assert.equal(s.window.TICO_AUTH_STATE.admin,false);assert.equal(s.redirects.length,1);
});
test('a API compartilhada de conta descarta dados de uma sessão que mudou enquanto a resposta aguardava',async()=>{
 let token='old',resolve;const window={TICO_API_BASE:'https://example.test/api',sessionStorage:{getItem:()=>token},fetch:()=>new Promise(r=>resolve=r)};
 vm.runInNewContext(read('core/group-panel-api.js'),{window,DOMException});
 const request=window.TicoGroupPanelApi.request('/groups');token='new';resolve(response(200,{groups:[{id:'old'}]}));
 await assert.rejects(request,{name:'AbortError'});
});
test('rejeição de membro não encerra a sessão administrativa independente',()=>{
 for(const f of ['auth/login.js','auth/register.js']){
  const code=read(f);const block=code.slice(code.indexOf('if (response.status === 401 || response.status === 403)'),code.indexOf('} catch {',code.indexOf('if (response.status === 401 || response.status === 403)')));
  assert.match(block,/sessionStorage\.getItem\('piro_jwt'\) === existingToken/);assert.doesNotMatch(block,/removeItem\('piro_admin_token'\)/);
 }
});

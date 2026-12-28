'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const base=path.join(__dirname,'../apps/website');
const read=file=>fs.readFileSync(path.join(base,file),'utf8');
const {normalizeOrder,payloadFor,description,requiresAccount}=require('../apps/website/assets/js/pages/checkout.js');
const nav=require('../apps/website/assets/js/core/checkout-navigation.js');
function order(status='awaiting_payment'){return {requestId:'PEDIDO-SIMULADO',plan:'basic',planLabel:'Básico',months:3,amountCents:1270,status,fulfillmentStatus:'awaiting_invite',pixKey:'CHAVE-FICTICIA',canReportPaid:true,canCancel:true}}
test('checkout uses the canonical commercial catalog, existing account guard, and safe linked plan parameters',()=>{
 const html=read('contratar.html'),js=read('assets/js/pages/checkout.js'),plans=read('assets/js/pages/commercial-plans.js');
 assert.match(html,/auth-pending\.js/);assert.match(html,/auth-guard\.js/);assert.match(html,/noindex, nofollow/);
 assert.ok(html.indexOf('auth-guard.js')<html.indexOf('checkout.js'));
 assert.match(plans,/contratar\.html\?plano=/);assert.match(plans,/Copiar comando/);
 assert.match(js,/catalogApi\.readCatalog/);assert.match(js,/TicoMemberApi/);
 assert.doesNotMatch(html,/R\$\s*\d|wa\.me\/\d|<script\b(?![^>]*\bsrc\s*=)/i);
 assert.doesNotMatch(js,/innerHTML\s*=|insertAdjacentHTML|piro_admin_token/);
});
test('login continuation is allowlisted, drops arbitrary URLs and secrets',()=>{
 assert.equal(nav.continuation('?continuar=contratar&plano=community&periodo=6&token=secret'),'contratar.html?plano=community&periodo=6');
 assert.equal(nav.continuation('?continuar=https://evil.example&plano=coin'),'perfil.html');
 assert.equal(nav.login('?plano=../../evil&periodo=999&invite=secret',true),'login.html?continuar=contratar&plano=basic&periodo=1&reauth=1');
 assert.equal(nav.forceLogin('?continuar=contratar&reauth=1'),true);assert.equal(nav.forceLogin('?reauth=1'),false);
});
test('checkout payload sends only plan duration idempotency and one valid group/invite; community never binds before approval',()=>{
 const key='some-request-key';
 assert.deepEqual(payloadFor('community',6,'123@g.us','https://evil.example',key),{plan:'community',months:6,requestKey:key});
 assert.deepEqual(payloadFor('basic',3,'','https://chat.whatsapp.com/FAKE_INVITE_CODE123',key),{plan:'basic',months:3,requestKey:key,inviteLink:'https://chat.whatsapp.com/FAKE_INVITE_CODE123'});
 assert.equal(payloadFor('basic',3,'123@g.us','https://chat.whatsapp.com/FAKE_INVITE_CODE123',key),null);
 for(const invalid of ['https://chat.whatsapp.com.evil.net/FAKE_INVITE_CODE123','http://chat.whatsapp.com/FAKE_INVITE_CODE123','https://x@chat.whatsapp.com/FAKE_INVITE_CODE123','https://chat.whatsapp.com/FAKE_INVITE_CODE123?secret=1'])assert.equal(payloadFor('basic',3,'',invalid,key),null);
 assert.equal(payloadFor('coin',3,'','',key),null);
});
test('the Pix key and report/cancel controls are removed outside awaiting-payment regardless of API flags',()=>{
 for(const status of ['pending_review','processing','approved','rejected','cancelled']){
  const result=normalizeOrder(order(status));assert.equal(result.pixKey,'');assert.equal(result.canReportPaid,false);assert.equal(result.canCancel,false);
 }
 const pending=normalizeOrder(order());assert.equal(pending.pixKey,'CHAVE-FICTICIA');assert.equal(pending.canReportPaid,true);
 assert.match(description(normalizeOrder(order('pending_review'))),/conferência manual/);
 assert.match(description(normalizeOrder(order('approved'))),/Envie o link atualizado/);
 assert.equal(normalizeOrder({...order(),amountCents:-1}),null);
});
test('member API only sends ordinary account bearer, to scoped endpoint with no-store and no redirect',async()=>{
 const calls=[];const window={sessionStorage:{getItem:k=>k==='piro_jwt'?'normal':'admin'},TICO_API_BASE:'https://test.example/api',fetch:async(url,opts)=>{calls.push({url,opts});return {ok:true,json:async()=>({order:order()})}}};
 vm.runInNewContext(read('assets/js/core/group-panel-api.js'),{window});
 await window.TicoMemberApi.request('/checkout/orders',{method:'POST',body:{plan:'basic',months:3,requestKey:'test'}});
 assert.equal(calls[0].url,'https://test.example/api/checkout/orders');
 assert.equal(calls[0].opts.headers.Authorization,'Bearer normal');assert.equal(calls[0].opts.cache,'no-store');assert.equal(calls[0].opts.credentials,'omit');assert.equal(calls[0].opts.redirect,'error');
 window.sessionStorage.getItem=()=>null; await assert.rejects(window.TicoMemberApi.request('/checkout/context'),{status:401});
 assert.equal(calls.length,1);
});
test('a falha de autorização do grupo preserva a sessão e somente o login explícito é solicitado novamente',()=>{
 assert.equal(requiresAccount({status:403,message:'Você não administra este grupo.'}),false);
 assert.equal(requiresAccount({status:403,message:'Esta conta não possui acesso à contratação.'}),false);
 assert.equal(requiresAccount({status:403,message:'Entre com sua conta para usar os recursos sociais.'}),true);
 assert.equal(requiresAccount({status:403,message:'Entre com sua conta para contratar.'}),true);
 assert.equal(requiresAccount({status:403,code:'ACCOUNT_REQUIRED'}),true);
 assert.equal(requiresAccount({status:401,message:'Sessão encerrada.'}),true);
 assert.equal(requiresAccount({status:503}),false);
});
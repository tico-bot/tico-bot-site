'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const base=path.join(__dirname,'../apps/website');
const read=file=>fs.readFileSync(path.join(base,file),'utf8');
const {normalizeSubscription,normalizeInvite,actionPayload,historyPath,remainingDays,displayStatus,remainingLabel,estimatedPrice}=require('../apps/website/assets/js/pages/subscriptions.js');
const {normalizeOrder,description}=require('../apps/website/assets/js/pages/checkout.js');
const nav=require('../apps/website/assets/js/core/checkout-navigation.js');
const catalog=JSON.parse(read('assets/data/commercial-plans.json'));
const regular={id:'123@g.us',kind:'group',plan:'basic',planLabel:'Básico',status:'active',statusLabel:'Ativa',groupId:'123@g.us',groupName:'Grupo de teste',amountCents:499,expiresAt:'2027-01-10T00:00:00Z',canRenew:true,canTransfer:true};
const invite='https://chat.whatsapp.com/FAKE_INVITE_CODE123';
test('central is included in build, uses shared auth, catalog, ordinary member request and one order renderer',()=>{
 const html=read('assinaturas.html'), js=read('assets/js/pages/subscriptions.js');
 assert.match(html,/auth-guard\.js/);assert.match(html,/noindex, nofollow/);assert.match(html,/checkout\.js/);assert.match(js,/TicoMemberApi/);assert.match(js,/TicoCheckoutOrder/);assert.match(js,/nav\.orderHref/);assert.match(js,/catalogApi\.readCatalog/);
 assert.doesNotMatch(js,/innerHTML\s*=|insertAdjacentHTML|piro_admin_token|wa\.me\/\d/);assert.doesNotMatch(html,/R\$\s*\d|<script\b(?![^>]*\bsrc\s*=)/);
 assert.match(read('perfil.html'),/href="assinaturas.html"/);assert.match(read('planos.html'),/href="assinaturas.html"/);
});
test('private continuation allows only central or strictly formatted order, dropping secrets and arbitrary URLs',()=>{
 assert.equal(nav.orderHref('TK-A1B2C3D4'),'contratar.html?pedido=TK-A1B2C3D4');
 for(const id of ['TK-123','https://evil.example','TK-ABCDEFGH&token=1','TK-ABCDEFGH/../'])assert.equal(nav.orderHref(id),null);
 assert.equal(nav.login('?pedido=TK-12345678&token=secret',true),'login.html?continuar=contratar&pedido=TK-12345678&reauth=1');
 assert.equal(nav.continuation('?continuar=contratar&pedido=TK-12345678&invite=secret'),'contratar.html?pedido=TK-12345678');
 assert.equal(nav.continuation('?continuar=assinaturas&token=secret'),'assinaturas.html');
 assert.equal(nav.subscriptionsLogin(true),'login.html?continuar=assinaturas&reauth=1');
 assert.equal(nav.forceLogin('?continuar=assinaturas&reauth=1'),true);
 assert.equal(nav.continuation('?continuar=//evil.example&pedido=TK-12345678'),'perfil.html');
});
test('permanent and community scope do not allow a paid transfer; expired renewal requires original invite',()=>{
 const p=normalizeSubscription({...regular,kind:'permanent',status:'permanent',amountCents:499});
 assert.equal(p.amountCents,0);assert.equal(p.canRenew,false);assert.equal(p.canTransfer,false);assert.equal(actionPayload(p,'renewal',3,''),null);
 const c=normalizeSubscription({...regular,kind:'community',plan:'community'});assert.equal(c.canTransfer,false);assert.equal(actionPayload(c,'transfer',1,invite),null);
 const expired=normalizeSubscription({...regular,status:'expired',renewRequiresInvite:true});
 assert.equal(actionPayload(expired,'renewal',3,''),null);assert.equal(actionPayload(expired,'transfer',1,invite),null);
 assert.deepEqual(actionPayload(expired,'renewal',3,invite),{subscriptionId:'123@g.us',months:3,inviteLink:invite});
 assert.deepEqual(actionPayload(normalizeSubscription(regular),'transfer',1,invite),{subscriptionId:'123@g.us',inviteLink:invite});
 assert.deepEqual(actionPayload(normalizeSubscription(regular),'renewal',6,''),{subscriptionId:'123@g.us',months:6});
 for(const invalid of ['https://chat.whatsapp.com.evil.net/FAKE_INVITE_CODE123','http://chat.whatsapp.com/FAKE_INVITE_CODE123','https://x@chat.whatsapp.com/FAKE_INVITE_CODE123','https://chat.whatsapp.com/FAKE_INVITE_CODE123?x=1'])assert.equal(normalizeInvite(invalid),null);
});
test('central computes estimates exclusively from catalog and derives safe pagination and dates',()=>{
 const sub=normalizeSubscription(regular);
 assert.equal(estimatedPrice(catalog,sub,'renewal',3).amountCents,1270);
 assert.equal(estimatedPrice(catalog,sub,'transfer',1).amountCents,catalog.transfer.amountCents);
 assert.equal(estimatedPrice(null,sub,'transfer',1),null);
 assert.equal(historyPath(2,'pending_review'),'/checkout/history?page=2&limit=20&status=pending_review');
 assert.equal(historyPath(-1,'bad&owner=123'),'/checkout/history?page=1&limit=20');
 assert.equal(remainingDays('2027-01-02T00:00:00Z',Date.parse('2027-01-01T00:00:00Z')),1);
 assert.equal(remainingDays(null),null);
});
test('existing order viewer supports renewals and transfers and never shows Pix for zero charge',()=>{
 const dto={requestId:'TK-12345678',plan:'basic',planLabel:'Básico',kind:'renewal',months:5,amountCents:2120,status:'awaiting_payment',pixKey:'TESTE',canReportPaid:true,canCancel:true};
 let order=normalizeOrder(dto);assert.equal(order.kind,'renewal');assert.equal(order.months,5);assert.equal(order.pixKey,'TESTE');
 order=normalizeOrder({...dto,kind:'transfer',plan:'transfer',months:null,amountCents:199});assert.equal(order.kind,'transfer');assert.equal(order.months,null);assert.equal(order.canReportPaid,true);
 order=normalizeOrder({...dto,kind:'transfer',plan:'transfer',months:null,freeTransfer:true,amountCents:0,status:'pending_review'});assert.equal(order.pixKey,'');assert.equal(order.canReportPaid,false);assert.match(description(order),/não tem custo nem exige Pix/);assert.doesNotMatch(order.statusLabel,/conferência manual/);
 order=normalizeOrder({...dto,status:'approved',pixKey:'TESTE',canReportPaid:true,canCancel:true});assert.equal(order.pixKey,'');assert.equal(order.canCancel,false);assert.match(description(order),/vencimento atualizado/);
});

test('vencidas e inativas não exibem contagem contraditória; data vencida não aparece ativa',()=>{
 const now=Date.parse('2026-12-28T00:00:00Z');
 const active=normalizeSubscription({...regular,expiresAt:'2027-01-21T00:00:00Z'});
 assert.equal(remainingLabel(active,now),'24 dias');
 assert.equal(remainingLabel({...active,status:'expired'},now),'Vencida');
 assert.equal(remainingLabel({...active,status:'suspended'},now),'Inativa');
 assert.equal(remainingLabel({...active,status:'cancelled'},now),'Inativa');
 assert.equal(displayStatus({...active,expiresAt:'2026-12-27T00:00:00Z'},now),'expired');
 assert.equal(remainingLabel({...active,expiresAt:'2026-12-27T00:00:00Z'},now),'Vencida');
 assert.equal(remainingLabel({...active,status:'permanent'},now),null);
});

 test('resumo mostra somente ativas e vencidas, sem apagar os benefícios permanentes da listagem',()=>{
  const html=read('assinaturas.html'),js=read('assets/js/pages/subscriptions.js'),css=read('assets/css/pages/subscriptions.css');
  assert.match(html,/id="metric-active"/);assert.match(html,/id="metric-inactive"/);
  assert.doesNotMatch(html,/metric-permanent|ACESSO PERMANENTE|Benefícios sem cobrança/);
  assert.doesNotMatch(js,/metric-permanent/);assert.match(js,/items\.map\(card\)/);
  assert.match(css,/\.subs-metrics \{ display:grid; grid-template-columns:repeat\(2,/);
  assert.equal(normalizeSubscription({...regular,kind:'permanent',status:'permanent'}).kind,'permanent');
});

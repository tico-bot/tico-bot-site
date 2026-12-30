'use strict';
(function(root){
 const months=[1,2,3,6,12], plans=['basic','support','community'], kinds=['group','community','permanent'];
 const subscriptionStatuses=['active','expired','suspended','cancelled','permanent'];
 const historyStatuses=['awaiting_payment','pending_review','processing','approved','rejected','cancelled'];
 const statusNames={active:'Ativa',expired:'Vencida',suspended:'Suspensa',cancelled:'Cancelada',permanent:'Permanente'};
 const safe=(value,max=180)=>typeof value==='string'?value.slice(0,max):'';
 const cents=value=>Number.isSafeInteger(value)&&value>=0&&value<=100000000;
 const date=value=>typeof value==='string'&&Number.isFinite(Date.parse(value))?value:null;
 const fmt=value=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(value/100);
 const formatDate=value=>value?new Intl.DateTimeFormat('pt-BR',{dateStyle:'medium'}).format(new Date(value)):'—';
 const kindLabels={new:'Nova contratação',community:'VIP Comunidade',renewal:'Renovação',transfer:'Transferência'};
 function normalizeSubscription(raw){
  if(!raw||typeof raw.id!=='string'||raw.id.length<1||raw.id.length>150||!kinds.includes(raw.kind)||!plans.includes(raw.plan)||!subscriptionStatuses.includes(raw.status)||!cents(raw.amountCents))return null;
  const permanent=raw.kind==='permanent'||raw.status==='permanent';
  const expiresAt=date(raw.expiresAt);
  const groups=Array.isArray(raw.groups)?raw.groups.slice(0,100).filter(x=>x&&typeof x.id==='string'&&x.id.length<=150).map(x=>({id:x.id,name:safe(x.name)||'Grupo do WhatsApp'})):[];
  if(!groups.length&&typeof raw.groupId==='string')groups.push({id:safe(raw.groupId,150),name:safe(raw.groupName)||'Grupo do WhatsApp'});
  return {id:raw.id,kind:permanent?'permanent':raw.kind,plan:raw.plan,planLabel:safe(raw.planLabel)||raw.plan,status:permanent?'permanent':raw.status,statusLabel:safe(raw.statusLabel)||statusNames[raw.status],groups,
   groupId:safe(raw.groupId,150),amountCents:permanent?0:raw.amountCents,expiresAt:permanent?null:expiresAt,startedAt:date(raw.startedAt),canRenew:!permanent&&raw.canRenew===true,
   canTransfer:!permanent&&raw.kind==='group'&&raw.status==='active'&&raw.canTransfer===true,renewRequiresInvite:raw.renewRequiresInvite===true,transferGuidance:safe(raw.transferGuidance,500)};
 }
 function normalizeInvite(value){
  if(typeof value!=='string')return null;
  let url;try{url=new URL(value.trim())}catch{return null}
  if(url.protocol!=='https:'||url.hostname!=='chat.whatsapp.com'||url.port||url.username||url.password||url.hash||url.search||!/^\/[A-Za-z0-9_-]{10,64}\/?$/.test(url.pathname))return null;
  return url.origin+url.pathname.replace(/\/$/,'');
 }
 function actionPayload(sub,type,period,inviteLink){
  if(!sub||sub.kind==='permanent')return null;
  const payload={subscriptionId:sub.id};
  if(type==='renewal'){
   if(!sub.canRenew||!months.includes(period))return null;
   payload.months=period;
   if(sub.renewRequiresInvite&&!inviteLink)return null;
   if(inviteLink){const normalized=normalizeInvite(inviteLink);if(!normalized)return null;payload.inviteLink=normalized;}
   return payload;
  }
  if(type==='transfer'&&sub.canTransfer&&sub.kind==='group'){
   const normalized=normalizeInvite(inviteLink);if(!normalized)return null;
   payload.inviteLink=normalized;
   return payload;
  }
  return null;
 }
 function historyPath(page,status){
  if(!Number.isSafeInteger(page)||page<1)page=1;
  return '/checkout/history?page='+page+'&limit=20'+(historyStatuses.includes(status)?'&status='+encodeURIComponent(status):'');
 }
 function remainingDays(value,now=Date.now()){if(!value)return null;const ms=Date.parse(value)-now;return Number.isFinite(ms)?Math.max(0,Math.ceil(ms/86400000)):null;}
 function displayStatus(sub,now=Date.now()){
  return sub.status==='active'&&remainingDays(sub.expiresAt,now)===0?'expired':sub.status;
 }
 function remainingLabel(sub,now=Date.now()){
  const status=displayStatus(sub,now);
  if(status==='permanent')return null;
  if(status==='expired')return 'Vencida';
  if(status!=='active')return 'Inativa';
  const days=remainingDays(sub.expiresAt,now);
  return days===null?null:days+' '+(days===1?'dia':'dias');
 }
 function estimatedPrice(catalog,sub,type,period){
  if(!catalog)return null;
  if(type==='transfer')return cents(catalog.transfer?.amountCents)?{amountCents:catalog.transfer.amountCents,discountAmountCents:0,discountPercent:0}:null;
  return catalog.plans.find(p=>p.id===sub.plan)?.packages.find(p=>p.months===period)||null;
 }
 const api={normalizeSubscription,normalizeInvite,actionPayload,historyPath,remainingDays,displayStatus,remainingLabel,estimatedPrice};
 if(typeof module==='object'&&module.exports){module.exports=api;return;}
 const win=root,doc=win.document,$=id=>doc.getElementById(id), request=win.TicoMemberApi?.request, nav=win.TicoCheckoutNavigation, orderApi=win.TicoCheckoutOrder,catalogApi=win.TicoCommercialPlans;
 if(!$('subscriptions-list'))return;
 let items=[],catalog=null,active=null,review=null,busy=false,started=false,epoch=0,historyEpoch=0,page=1,hasMore=false;
 function show(id,value=true){$(id).hidden=!value;}
 function notice(text,error=false){$('subs-notice').textContent=text;$('subs-notice').dataset.error=String(error);show('subs-notice',Boolean(text));}
 function actionError(text){$('action-error').textContent=text;show('action-error',Boolean(text));}
 function el(tag,cls,text){const n=doc.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;}
 function btn(text,handler,primary=false){const b=el('button','com-btn'+(primary?' com-btn--primary':''),text);b.type='button';b.addEventListener('click',handler);return b;}
 function link(text,href,primary=false){const a=el('a','com-btn'+(primary?' com-btn--primary':''),text);a.href=href;return a;}
 function authError(error){
  if(!orderApi.requiresAccount(error))return false;
  epoch++;historyEpoch++;items=[];catalog=null;active=null;review=null;
  $('subscriptions-list').replaceChildren();$('history-list').replaceChildren();$('action-invite').value='';
  show('subs-content',false);show('subscription-action',false);show('subs-retry');show('subs-login');$('subs-login').href=nav.subscriptionsLogin(true);
  notice('Entre com sua conta comum do Tico para consultar suas assinaturas.',true);return true;
 }
 function lock(state){
  busy=state;
  for(const id of ['action-review','action-send','action-edit','close-action','refresh-subscriptions','retry-subscriptions'])$(id).disabled=state;
 }
 function badge(status,label){const b=el('span','subs-status',label);b.dataset.status=status;return b;}
 function row(label,value){const d=el('div');d.append(el('dt','',label),el('dd','',value));return d;}
 function card(sub){
  const node=el('article','checkout-card subs-card');const top=el('div','subs-card-top');
  const title=el('div');title.append(el('h3','',sub.planLabel),el('small','',sub.kind==='community'?'Plano Comunidade':sub.kind==='permanent'?'Benefício permanente':'Plano para grupo'));
  const shownStatus=displayStatus(sub);
  top.append(title,badge(shownStatus,shownStatus===sub.status?sub.statusLabel:statusNames[shownStatus]));node.append(top);
  if(sub.groups.length){const list=el('ul','subs-group-list');for(const g of sub.groups)list.append(el('li','',g.name));node.append(list);}
  else node.append(el('p','checkout-small','Nenhum grupo vinculado no momento.'));
  const details=el('dl','subs-details');
  details.append(row('Mensalidade',sub.kind==='permanent'?'Sem cobrança':fmt(sub.amountCents)),row('Vencimento',sub.kind==='permanent'?'Sem vencimento':formatDate(sub.expiresAt)));
  const prazo=remainingLabel(sub);
  if(prazo!==null)details.append(row('Prazo restante',prazo));
  node.append(details);
  const actions=el('div','checkout-actions');
  if(sub.canRenew)actions.append(btn('Renovar',()=>openAction(sub,'renewal'),true));
  if(sub.canTransfer&&shownStatus==='active')actions.append(btn('Transferir grupo',()=>openAction(sub,'transfer')));
  if(sub.groups.length)actions.append(link('Meus grupos','grupos.html'));
  if(actions.childNodes.length)node.append(actions);
  if(sub.kind==='community'){
   node.append(el('p','checkout-small',sub.transferGuidance||'Para transferir grupos da Comunidade, utilize o comando indicado pelo Tico no WhatsApp da instância dedicada.'));
  }else if(sub.kind==='permanent')node.append(el('p','checkout-small','Este acesso não gera cobranças nem exige renovação.'));
  return node;
 }
 function renderSubscriptions(result){
  if(!result||!Array.isArray(result.subscriptions))throw Error('Não foi possível consultar suas assinaturas.');
  items=result.subscriptions.map(normalizeSubscription).filter(Boolean);
  win.TicoMascot?.observe('subscriptions',items.filter(x=>displayStatus(x)==='active').map(x=>x.id));
  $('metric-active').textContent=items.filter(x=>displayStatus(x)==='active').length;

  $('metric-inactive').textContent=items.filter(x=>displayStatus(x)!=='active'&&x.kind!=='permanent').length;
  $('subscriptions-list').replaceChildren(...items.map(card));
  show('subs-empty',items.length===0);show('community-warning',result.communityAvailable===false);
  show('support-vip',items.some(x=>['support','community'].includes(x.plan)&&['active','permanent'].includes(displayStatus(x))));
 }
 async function load(){
  if(busy)return;const e=++epoch;
  ++historyEpoch;show('subs-content',false);show('subs-retry',false);show('subs-login',false);closeAction();
  lock(true);notice('Consultando suas assinaturas...');
  try{
   const [result,snapshot]=await Promise.all([request('/checkout/subscriptions'),catalogApi.readCatalog(win.fetch.bind(win),'assets/data/commercial-plans.json')]);
   if(e!==epoch)return;
   const liveURL=catalogApi.liveURL(win);const live=liveURL?await catalogApi.readCatalog(win.fetch.bind(win),liveURL):null;
   if(e!==epoch)return;
   catalog=live||snapshot;renderSubscriptions(result);show('subs-content');notice('');page=1;await loadHistory(1);
  }catch(error){if(e!==epoch)return;if(!authError(error)){notice(error?.message||'Não foi possível consultar as assinaturas.',true);show('subs-retry');}}
  finally{lock(false);}
 }
 async function loadHistory(next){
  const seq=++historyEpoch,status=$('history-filter').value;
  $('history-notice').textContent='Consultando pedidos...';show('history-notice');$('history-list').replaceChildren();show('history-pagination',false);
  $('history-prev').disabled=true;$('history-next').disabled=true;
  try{
   const result=await request(historyPath(next,status));
   if(seq!==historyEpoch)return;
   if(!result||!Array.isArray(result.orders)||!Number.isSafeInteger(result.page)||result.page<1||!Number.isSafeInteger(result.total)||result.total<0)throw Error('Não foi possível consultar o histórico.');
   page=result.page;hasMore=result.hasMore===true;
   const rows=[];
   for(const raw of result.orders){
    const order=orderApi.normalizeOrder(raw);if(!order)continue;
    const href=nav.orderHref(order.requestId);if(!href)continue;
    const item=el('article','subs-history-row');const title=el('div');
    title.append(el('strong','',order.planLabel),el('small','',(kindLabels[order.kind]||'Pedido')+' · '+order.requestId));
    const amount=el('div');amount.append(el('strong','',order.freeTransfer?'Gratuito':fmt(order.amountCents)),el('small','',formatDate(date(order.createdAt))));
    if(order.fulfillmentBlocked)title.append(el('small','','Ativação pendente · '+(order.freeTransfer?'sem cobrança':'Pix confirmado; não pague novamente')));item.append(title,amount,badge(order.status,order.statusLabel),link('Ver pedido',href));rows.push(item);
   }
   $('history-list').replaceChildren(...rows);
   show('history-notice',rows.length===0);$('history-notice').textContent='Nenhum pedido encontrado para este filtro.';
   $('history-page').textContent='Página '+page+' · '+result.total+' '+(result.total===1?'pedido':'pedidos');
   $('history-prev').disabled=page<=1;$('history-next').disabled=!hasMore;
   show('history-pagination',page>1||hasMore);
  }catch(error){if(seq!==historyEpoch)return;if(!authError(error)){$('history-notice').textContent=error?.message||'Histórico indisponível. Atualize para tentar novamente.';show('history-notice');}}
 }
 const legal=win.TicoLegal,legalBox=$('subscription-legal-consent');
 function closeAction(){
  active=null;review=null;$('action-invite').value='';show('subscription-action',false);show('action-confirm',false);show('action-form');actionError('');
 }
 function updatePrice(){
  if(!active)return;
  const pkg=estimatedPrice(catalog,active.sub,active.type,Number($('action-period').value));
  $('action-subtotal').textContent=pkg?fmt(pkg.amountCents+pkg.discountAmountCents):'—';
  $('action-discount').textContent=pkg&&pkg.discountAmountCents?pkg.discountPercent+'% · '+fmt(pkg.discountAmountCents):'—';
  $('action-total').textContent=pkg?fmt(pkg.amountCents):'Indisponível';$('action-review').disabled=busy||!pkg;
 }
 function openAction(sub,type){
  if(busy)return;closeAction();active={sub,type};show('subscription-action');$('action-title').textContent=type==='renewal'?'Renovar assinatura':'Transferir grupo';
  $('action-target').textContent=sub.planLabel+(sub.groups.length?' · '+sub.groups.map(x=>x.name).join(', '):'');
  const renewal=type==='renewal';show('action-period-wrap',renewal);$('action-period').disabled=!renewal;$('action-period').value='1';
  const inviteRequired=!renewal||sub.renewRequiresInvite;
  show('action-invite-wrap',inviteRequired);$('action-invite').disabled=!inviteRequired;$('action-invite').required=inviteRequired;
  $('action-help').textContent=renewal?(inviteRequired?'Informe o convite atualizado do grupo original. Após a confirmação manual do Pix, o Tico concluirá a renovação quando as condições de acesso forem atendidas.':'O período escolhido será acrescido conforme as regras do plano após a confirmação manual do Pix.'):'Informe o convite válido do novo grupo. A transferência não muda o titular e será processada pelo Tico após a confirmação manual do Pix e a validação das condições do grupo.';
  updatePrice();$('action-title').focus();
 }
 $('action-period').append(...months.map(n=>{const option=el('option','',n+' '+(n===1?'mês':'meses'));option.value=String(n);return option;}));
 $('action-period').addEventListener('change',updatePrice);
 $('action-form').addEventListener('submit',event=>{
  event.preventDefault();if(busy||!active)return;
  const period=Number($('action-period').value),payload=actionPayload(active.sub,active.type,period,$('action-invite').value.trim()),pkg=estimatedPrice(catalog,active.sub,active.type,period);
  if(!payload||!pkg){actionError('Confira o período e o convite do grupo. Não foi possível revisar a solicitação.');return;}
  legal.reset(legalBox);review={type:active.type,payload};$('action-review-summary').textContent=active.sub.planLabel+' · '+(active.type==='renewal'?period+' '+(period===1?'mês':'meses'):'Transferência de grupo')+' · '+fmt(pkg.amountCents)+' (estimativa). O servidor confirmará o total.';
  show('action-form',false);show('action-confirm');actionError('');$('action-confirm-title').focus();
 });
 $('action-edit').addEventListener('click',()=>{review=null;show('action-confirm',false);show('action-form');actionError('');});
 $('action-send').addEventListener('click',async()=>{
  if(!review||busy)return;lock(true);actionError('');
  try{
   const legalAcceptance=await legal.collect(legalBox,'checkout');
   const {key,storeKey}=await nav.stableKey(win,{kind:review.type,...review.payload});
   const endpoint=review.type==='renewal'?'/checkout/renewals':'/checkout/transfers';
   const result=await request(endpoint,{method:'POST',body:{...review.payload,requestKey:key,...(legalAcceptance?{legalAcceptance}:{})}});
   const order=orderApi.normalizeOrder(result.order),href=order&&nav.orderHref(order.requestId);
   if(!href)throw Error('O servidor não confirmou o pedido. Consulte o histórico antes de tentar novamente.');
   try{win.sessionStorage.removeItem(storeKey)}catch{}
   $('action-invite').value='';win.location.assign(href);
  }catch(error){legal.showError(legalBox,error);if(!authError(error))actionError(error?.message||'Não foi possível gerar o pedido. Confira o histórico antes de tentar novamente.');}
  finally{lock(false);}
 });
 $('close-action').addEventListener('click',closeAction);
 $('refresh-subscriptions').addEventListener('click',load);$('retry-subscriptions').addEventListener('click',load);
 $('history-filter').addEventListener('change',()=>loadHistory(1));$('history-prev').addEventListener('click',()=>{if(page>1)loadHistory(page-1);});$('history-next').addEventListener('click',()=>{if(hasMore)loadHistory(page+1);});
 function start(state){
  if(!state||state.verifying)return;
  if(!state.member){if(!started){started=true;authError({status:401});}return;}
  if(started)return;started=true;
  if(!request||!catalogApi||!orderApi){notice('Não foi possível carregar a central. Atualize a página.',true);return;}
  load();
 }
 win.addEventListener('tico-auth-state-change',event=>start(event.detail));start(win.TICO_AUTH_STATE);
 win.addEventListener('pagehide',()=>{epoch++;historyEpoch++;});
 win.addEventListener('pageshow',event=>{if(event.persisted){started=false;lock(false);start(win.TICO_AUTH_STATE);}});
})(typeof window!=='undefined'?window:null);

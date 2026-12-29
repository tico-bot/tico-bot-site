'use strict';
(function(root) {
 const IDS = ['basic','support','community'];
 const MONTHS = [1,2,3,6,12];
 const statuses = {
  awaiting_payment:'Aguardando pagamento', pending_review:'Aguardando conferência manual',
  processing:'Em processamento', approved:'Pagamento aprovado', rejected:'Pedido recusado', cancelled:'Pedido cancelado'
 };
 const validCents = n => Number.isSafeInteger(n) && n >= 0 && n <= 100000000;
 const currency = new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'});
 const fmt = n => currency.format(n/100);
 const periodLabel = n => n + (n===1?' mês':' meses');
 function normalizeOrder(raw) {
  if(!raw || typeof raw.requestId!=='string' || !/^[a-zA-Z0-9_-]{1,100}$/.test(raw.requestId) ||
     !validCents(raw.amountCents) || !Object.hasOwn(statuses,raw.status)) return null;
  const kind=raw.kind||'new', isTransfer=kind==='transfer'||raw.plan==='transfer';
  if(!['new','renewal','transfer','community'].includes(kind)||(!IDS.includes(raw.plan)&&raw.plan!=='transfer')||(!isTransfer&&(!Number.isSafeInteger(raw.months)||raw.months<1||raw.months>1200)))return null;
  const freeTransfer=isTransfer&&raw.freeTransfer===true&&raw.amountCents===0;
  const fulfillmentBlocked=raw.status==='approved'&&Boolean(raw.fulfillmentBlocked);
  const safe = (v,max=250) => typeof v==='string' ? v.slice(0,max) : '';
  return {requestId:raw.requestId,plan:raw.plan,planLabel:safe(raw.planLabel)||raw.plan,months:isTransfer?null:raw.months,amountCents:raw.amountCents,kind:isTransfer?'transfer':kind,freeTransfer,fulfillmentBlocked,reviewedAt:safe(raw.reviewedAt,40),createdAt:safe(raw.createdAt,40),subscriptionId:safe(raw.subscriptionId),
   status:raw.status, statusLabel:fulfillmentBlocked?'Ativação pendente':freeTransfer?({awaiting_payment:'Aguardando processamento',pending_review:'Aguardando processamento',processing:'Em processamento',approved:'Solicitação concluída',rejected:'Pedido recusado',cancelled:'Pedido cancelado'}[raw.status]):safe(raw.statusLabel)||statuses[raw.status], fulfillmentStatus:['not_required','awaiting_invite','processing','completed'].includes(raw.fulfillmentStatus)?raw.fulfillmentStatus:'',
   groupName:safe(raw.groupName),groupId:safe(raw.groupId),inviteLinked:raw.inviteLinked===true,
   pixKey:raw.status==='awaiting_payment'&&!freeTransfer&&raw.amountCents>0?safe(raw.pixKey,250):'',canReportPaid:raw.status==='awaiting_payment'&&!freeTransfer&&raw.amountCents>0&&raw.canReportPaid===true,
   canCancel:raw.status==='awaiting_payment'&&raw.canCancel===true};
 }
 function payloadFor(plan, months, groupId, inviteLink, requestKey) {
  if(!IDS.includes(plan)||!MONTHS.includes(months)||typeof requestKey!=='string') return null;
  const result={plan,months,requestKey};
  if(plan==='community') return result;
  if(groupId && inviteLink) return null;
  if(groupId) result.groupId=groupId;
  if(inviteLink){
   let url;try{url=new URL(inviteLink)}catch{return null}
   if(url.protocol!=='https:'||url.hostname!=='chat.whatsapp.com'||url.port||url.username||url.password||url.hash||url.search||!/^\/[A-Za-z0-9_-]{10,64}\/?$/.test(url.pathname))return null;
   result.inviteLink=url.origin+url.pathname.replace(/\/$/,'');
  }
  return result;
 }
 function description(order) {
  if(order.fulfillmentBlocked)return order.freeTransfer?'Esta solicitação não tem custo. A ativação aguarda uma nova tentativa do Tico.':'O recebimento já foi confirmado. Não faça outro Pix. A ativação pelo Tico aguarda uma nova tentativa; consulte o responsável se necessário.';
  if(order.freeTransfer){
   if(order.status==='approved')return 'Transferência gratuita processada. Confira seus grupos na central de assinaturas.';
   if(['awaiting_payment','pending_review','processing'].includes(order.status))return 'Esta transferência não tem custo nem exige Pix. Aguarde o processamento da solicitação.';
   if(order.status==='rejected')return 'A transferência gratuita foi recusada. Consulte o Tico antes de tentar novamente.';
   return 'A transferência gratuita foi cancelada.';
  }
  if(order.status==='awaiting_payment') return 'O pedido foi gerado. Pague o valor exato pelo banco e informe o pagamento por aqui.';
  if(order.status==='pending_review') return 'Seu pagamento foi informado. Aguarde a conferência manual pelo responsável; isso ainda não confirma o recebimento.';
  if(order.status==='processing') return 'O pedido está em processamento. Aguarde a conclusão da conferência e atualização do status.';
  if(order.status==='approved') {
   if(order.kind==='transfer')return 'O pagamento foi confirmado. O Tico concluirá o vínculo automaticamente quando o grupo e o convite estiverem válidos. Confira seus grupos na central de assinaturas.';
   if(order.kind==='renewal'&&order.fulfillmentStatus!=='awaiting_invite')return 'O pagamento foi aprovado. Confira o vencimento atualizado na central de assinaturas.';
   if(order.plan==='community') return 'O pagamento foi confirmado. O Tico processará a assinatura; a configuração da instância dedicada e dos grupos depende das condições de acesso.';
   if(order.fulfillmentStatus==='awaiting_invite') return 'O pagamento foi aprovado. Envie o link atualizado do grupo na conversa privada do Tico para concluir o vínculo.';
   if(order.fulfillmentStatus==='completed') return 'O pagamento foi aprovado e a vinculação foi registrada.';
   return 'O pagamento foi confirmado. O Tico concluirá a ativação automaticamente quando as condições de acesso estiverem atendidas.';
  }
  if(order.status==='rejected') return 'O pedido foi recusado. Caso já tenha realizado um Pix, entre em contato com o responsável pelo Tico antes de gerar outro pedido.';
  return 'O pedido foi cancelado. Não faça pagamentos usando este código.';
 }
 function requiresAccount(err) {
  // accountAuth rejects profile/magic links with one of these explicit messages.
  // A group authorization denial is not a login failure.
  return err?.status === 401 || (err?.status === 403 && (
    err.code === 'ACCOUNT_REQUIRED' ||
    ['Entre com sua conta para contratar.', 'Entre com sua conta para usar os recursos sociais.'].includes(err.message)
  ));
 }
 const exports = {normalizeOrder,payloadFor,description,requiresAccount};
 if(typeof module === 'object'&&module.exports){module.exports=exports;return}
 root.TicoCheckoutOrder=Object.freeze(exports);
 const win=root, doc=win.document, $=id=>doc.getElementById(id), catalogApi=win.TicoCommercialPlans;
 if(!$('checkout-form'))return;
 const request=win.TicoMemberApi?.request;
 const legal=win.TicoLegal,legalBox=$('checkout-legal-consent');
 const form=$('checkout-form'), planSelect=$('checkout-plan'), monthSelect=$('checkout-months'), groupSelect=$('checkout-group'), invite=$('checkout-invite');
 let catalog=null, context=null, current=null, review=null, busy=false, timer=null, started=false, epoch=0;
 const selected=win.TicoCheckoutNavigation.selection(win.location.search);
 const deepOrder=win.TicoCheckoutNavigation.orderId(win.location.search);
 function show(id,value=true){$(id).hidden=!value}
 function info(message,error=false){const node=$('checkout-notice');node.textContent=message||'';node.hidden=!message;node.dataset.error=String(error)}
 function step(n){
   for(const li of doc.querySelectorAll('[data-step]')){const i=Number(li.dataset.step);li.classList.toggle('is-complete',i<n);if(i===n)li.setAttribute('aria-current','step');else li.removeAttribute('aria-current')}
 }
 function setBusy(value){busy=value;for(const id of ['create-order','edit-selection','review-request','report-paid','cancel-order','refresh-order','new-order','retry-context'])$(id).disabled=value}
 function stopPoll(){if(timer!==null){win.clearTimeout(timer);timer=null}}
 function scheduledPoll(){stopPoll();if(!current||doc.hidden||!['awaiting_payment','pending_review','processing'].includes(current.status))return;timer=win.setTimeout(()=>refresh(false),15000)}
 function authError(err){
   if(!requiresAccount(err))return false;
   stopPoll();current=null;show('checkout-order',false);show('checkout-workspace',false);show('checkout-pending',false);$('pix-key').textContent='';show('checkout-retry');show('checkout-login');$('checkout-login').href=win.TicoCheckoutNavigation.login(deepOrder?'?pedido='+deepOrder:'?plano='+(planSelect.value||selected.plan)+'&periodo='+(monthSelect.value||selected.months),true);
   info('Entre com uma conta comum do Tico para fazer ou consultar pedidos.',true);return true;
 }
 function fail(err,fallback){if(!authError(err))info(err?.message||fallback,true)}
 function option(value,label){const el=doc.createElement('option');el.value=value;el.textContent=label;return el}
 function refreshSummary(){
  if(!catalog)return;
  const plan=catalog.plans.find(p=>p.id===planSelect.value);
  const pkg=plan?.packages.find(p=>p.months===Number(monthSelect.value));
  if(!plan||!pkg)return;
  $('summary-plan').textContent=plan.label;$('summary-months').textContent=periodLabel(pkg.months);
  $('summary-subtotal').textContent=fmt(pkg.amountCents+pkg.discountAmountCents);
  $('summary-discount').textContent=pkg.discountAmountCents?pkg.discountPercent+'% · '+fmt(pkg.discountAmountCents):'—';
  $('summary-total').textContent=fmt(pkg.amountCents);
  const community=plan.id==='community';show('checkout-community',community);show('checkout-group-options',!community);
  groupSelect.disabled=community;invite.disabled=community||Boolean(groupSelect.value);
  if(groupSelect.value)invite.value='';
  $('review-request').disabled=busy||(community&&context?.communityAvailable===false);
 }
 function renderPending(){
  const list=$('pending-orders');list.replaceChildren();
  const pending=(context?.pendingOrders||[]).map(normalizeOrder).filter(Boolean);
  for(const order of pending){
   const row=doc.createElement('div');row.className='checkout-pending-item';const details=doc.createElement('div');
   const title=doc.createElement('strong');title.textContent=order.planLabel+' · '+fmt(order.amountCents);
   const sub=doc.createElement('small');sub.textContent=order.requestId+' · '+order.statusLabel;details.append(title,sub);
   const button=doc.createElement('button');button.type='button';button.className='com-btn';button.textContent='Retomar pedido';button.addEventListener('click',()=>openOrder(order.requestId));row.append(details,button);list.append(row);
  }
  show('checkout-pending',pending.length>0);
 }
 async function load(){
  if(busy)return;
  const currentEpoch=++epoch;
  stopPoll();current=null;review=null;show('checkout-order',false);show('checkout-workspace',false);show('checkout-review',false);show('checkout-retry',false);show('checkout-pending',false);show('checkout-form');setBusy(true);step(1);info('Consultando sua conta e os planos...');
  try{
   const [ctx,published]=await Promise.all([request('/checkout/context'),catalogApi.readCatalog(win.fetch.bind(win),'assets/data/commercial-plans.json')]);
   if(currentEpoch!==epoch)return;
   if(!ctx||!Array.isArray(ctx.groups)||!Array.isArray(ctx.pendingOrders))throw new Error('Não foi possível consultar os dados da contratação.');
   const liveUrl=catalogApi.liveURL(win);
   const live=liveUrl?await catalogApi.readCatalog(win.fetch.bind(win),liveUrl):null;
   if(currentEpoch!==epoch)return;
   catalog=live||published;if(!catalog)throw new Error('Catálogo indisponível. Tente novamente ou consulte /planos no Tico.');
   context=ctx;
   const p=planSelect.value||selected.plan,m=Number(monthSelect.value)||selected.months;
   planSelect.replaceChildren(...catalog.plans.map(x=>option(x.id,x.label)));
   monthSelect.replaceChildren(...MONTHS.map(n=>option(String(n),periodLabel(n))));
   planSelect.value=IDS.includes(p)?p:selected.plan;monthSelect.value=String(MONTHS.includes(m)?m:selected.months);
   groupSelect.replaceChildren(option('','Vincular depois / usar convite'));
   for(const group of ctx.groups){if(typeof group?.id==='string'&&typeof group.name==='string')groupSelect.append(option(group.id,group.name.slice(0,180)))}
   $('checkout-group-hint').textContent=ctx.groupsAvailable===false?'Não foi possível consultar seus grupos. Informe um convite válido ou vincule depois da aprovação.':'Escolha um grupo disponível ou informe um convite válido. Também pode vincular depois da aprovação.';
   $('catalog-source').textContent=live?'Catálogo atual consultado. O total será confirmado pelo servidor.':'Catálogo da publicação. O total será confirmado pelo servidor.';
   renderPending();show('checkout-workspace');info('');refreshSummary();
  }catch(err){if(currentEpoch!==epoch)return;show('checkout-retry');fail(err,'Não foi possível carregar a contratação.')}
  finally{if(currentEpoch===epoch){setBusy(false);refreshSummary()}}
 }
 function renderOrder(raw,focus=false){
  const order=normalizeOrder(raw);if(!order)throw new Error('O servidor não confirmou o pedido. Atualize a página para consultar pedidos existentes.');
  if(current?.requestId!==order.requestId){$('order-contract-links').replaceChildren();$('order-contract-status').textContent='';}
  current=order;show('checkout-pending',false);show('checkout-workspace',false);show('checkout-order');show('checkout-retry',false);
  $('order-status').textContent=order.statusLabel;$('order-status').dataset.status=order.fulfillmentBlocked?'fulfillment_pending':order.status;$('order-description').textContent=description(order);
  $('order-code').textContent=order.requestId;$('order-plan').textContent=order.planLabel+' · '+(order.kind==='transfer'?'Transferência':periodLabel(order.months));
  $('order-group').textContent=order.plan==='community'&&order.kind!=='transfer'?'Vínculo após aprovação':order.groupName||order.groupId||(order.inviteLinked?'Convite informado':'Vínculo pendente');
  $('order-total').textContent=fmt(order.amountCents);
  $('pix-key').textContent=order.pixKey;$('pix-value').textContent=order.pixKey?fmt(order.amountCents):'';
  show('checkout-pix',Boolean(order.pixKey));show('paid-reminder',!order.freeTransfer);show('report-paid',order.canReportPaid);show('cancel-order',order.canCancel);
  step(order.status==='awaiting_payment'?3:4);info('');scheduledPoll();
  if(focus)$('order-title').focus();
 }
 async function openOrder(id){
  if(busy)return;setBusy(true);info('Consultando pedido...');
  try{renderOrder((await request('/checkout/orders/'+encodeURIComponent(id))).order,true)}
  catch(err){if(deepOrder)show('checkout-retry');fail(err,'Não foi possível consultar o pedido.')}
  finally{setBusy(false)}
 }
 async function refresh(manual=true){
  if(!current)return;
  if(busy){scheduledPoll();return}
  stopPoll();setBusy(true);const id=current.requestId;
  if(manual)info('Consultando status...');
  try{const res=await request('/checkout/orders/'+encodeURIComponent(id));if(current?.requestId===id)renderOrder(res.order)}
  catch(err){if(!authError(err))info('Não foi possível confirmar o status agora. Tente atualizar novamente.',true)}
  finally{setBusy(false);scheduledPoll()}
 }
 async function action(kind){
  if(!current||busy)return;
  if(kind==='report-paid'&&!current.canReportPaid||kind==='cancel'&&!current.canCancel)return;
  if(!win.confirm(kind==='report-paid'?'Você já fez o Pix com o valor exato? Esta ação somente informa o pagamento para conferência manual.':'Cancelar o pedido? Se você já fez o Pix, não cancele.'))return;
  stopPoll();setBusy(true);info('Enviando solicitação...');
  try{renderOrder((await request('/checkout/orders/'+encodeURIComponent(current.requestId)+'/'+kind,{method:'POST',body:{}})).order,true)}
  catch(err){fail(err,'Não foi possível confirmar a solicitação. Atualize o status antes de tentar novamente.')}
  finally{setBusy(false);scheduledPoll()}
 }
 form.addEventListener('submit',event=>{
  event.preventDefault();if(busy||!context)return;
  const selectedPayload=payloadFor(planSelect.value,Number(monthSelect.value),groupSelect.value,invite.value.trim(),'review');
  if(!selectedPayload){info('Informe um convite válido do WhatsApp ou escolha vincular depois.',true);invite.focus();return}
  delete selectedPayload.requestKey;review=selectedPayload;legal.reset(legalBox);
  const plan=catalog.plans.find(p=>p.id===review.plan),pkg=plan.packages.find(p=>p.months===review.months);
  $('review-description').textContent=plan.label+' · '+periodLabel(review.months)+' · '+fmt(pkg.amountCents)+' (estimativa). '+(review.plan==='community'?'Grupos vinculados após aprovação.':review.groupId?'Grupo: '+groupSelect.selectedOptions[0].textContent:review.inviteLink?'Convite será validado pelo servidor.':'Grupo será vinculado depois da aprovação.');
  show('checkout-form',false);show('checkout-review');step(2);$('review-title').focus();info('');
 });
 $('edit-selection').addEventListener('click',()=>{review=null;show('checkout-review',false);show('checkout-form');step(1);planSelect.focus()});
 $('create-order').addEventListener('click',async()=>{
  if(!review||busy)return;setBusy(true);info('Gerando pedido...');
  try{
   const legalAcceptance=await legal.collect(legalBox,'checkout');
   const {key,storeKey}=await win.TicoCheckoutNavigation.stableKey(win,review);
   const result=await request('/checkout/orders',{method:'POST',body:{...review,requestKey:key,...(legalAcceptance?{legalAcceptance}:{})}});
   renderOrder(result.order,true);try{win.sessionStorage.removeItem(storeKey)}catch{};review=null;invite.value='';
  }catch(err){legal.showError(legalBox,err);fail(err,'Não foi possível confirmar a criação do pedido. Tente novamente com a mesma escolha.')}
  finally{setBusy(false)}
 });
 async function copy(value,target){
  try{await win.navigator.clipboard.writeText(value);$('copy-status').textContent='Copiado.'}
  catch{$('copy-status').textContent='Selecione o valor e copie manualmente.';const range=doc.createRange();range.selectNodeContents(target);const selection=win.getSelection();selection.removeAllRanges();selection.addRange(range)}
 }
 $('download-order-contract').addEventListener('click',async()=>{
  if(!current||$('download-order-contract').disabled)return;
  const id=current.requestId,button=$('download-order-contract'),status=$('order-contract-status');button.disabled=true;status.textContent='Consultando documentos...';
  try{
   const contract=await request('/checkout/orders/'+encodeURIComponent(id)+'/contract');
   if(current?.requestId!==id)return;
   legal.downloadOrderContract(contract,id,$('order-contract-links'));status.textContent=contract.receipt?'Resumo baixado. As cópias da versão aceita estão abaixo.':'Resumo baixado. Este pedido não possui aceite jurídico registrado.';
  }catch(error){status.textContent=error.message||'Não foi possível consultar os documentos do pedido.';}
  finally{button.disabled=false;}
 });
 $('copy-key').addEventListener('click',()=>{if(current?.pixKey)copy(current.pixKey,$('pix-key'))});
 $('copy-value').addEventListener('click',()=>{if(current?.pixKey)copy((current.amountCents/100).toFixed(2).replace('.',','),$('pix-value'))});
 $('report-paid').addEventListener('click',()=>action('report-paid'));
 $('cancel-order').addEventListener('click',()=>action('cancel'));
 $('refresh-order').addEventListener('click',()=>refresh());
 $('new-order').addEventListener('click',()=>{if(deepOrder)win.location.href='assinaturas.html';else load()});
 $('retry-context').addEventListener('click',()=>deepOrder?openOrder(deepOrder):load());
 for(const node of [planSelect,monthSelect,groupSelect])node.addEventListener('change',refreshSummary);
 doc.addEventListener('visibilitychange',()=>{if(doc.hidden)stopPoll();else if(current)refresh(false)});
 win.addEventListener('pagehide',()=>{stopPoll();epoch++});
 win.addEventListener('pageshow',event=>{if(event.persisted){started=false;setBusy(false);start(win.TICO_AUTH_STATE)}});
 function start(state){
  if(!state||state.verifying)return;
  if(!state.member){if(!started){started=true;authError({status:401})}return}
  if(started)return;started=true;
  if(!request||!catalogApi){info('A contratação não pôde ser carregada. Atualize a página.',true);return}
  if(deepOrder){$('new-order').textContent='Voltar às assinaturas';openOrder(deepOrder);}else load();
 }
 win.addEventListener('tico-auth-state-change',event=>start(event.detail));start(win.TICO_AUTH_STATE);
})(typeof window !== 'undefined'?window:null);

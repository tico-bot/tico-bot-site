'use strict';
(()=>{
 const panel=document.getElementById('account-legal-panel'),box=document.getElementById('account-legal-consent'),status=document.getElementById('account-legal-status'),check=document.getElementById('account-legal-check'),save=document.getElementById('account-legal-save');
 if(!panel||!box||!status||!check||!save)return;
 const api=window.TicoMemberApi,legal=window.TicoLegal,history=document.getElementById('account-legal-history');
 function renderHistory(receipts,manifest){
  history.replaceChildren();history.hidden=true;
  if(!Array.isArray(receipts)||!receipts.length)return;
  const title=document.createElement('h4');title.textContent='Histórico de versões aceitas';history.append(title);
  for(const receipt of receipts){const links=legal.archiveLinks(receipt,manifest.documents,window.TicoNavigation?.ROUTES);if(!links.length)continue;
   const card=document.createElement('section'),date=document.createElement('p'),nav=document.createElement('div');card.className='tico-legal-history-card';nav.className='tico-legal-links';
   const stamp=new Date(receipt.acceptedAt);date.textContent='Versão '+receipt.version+' · '+(Number.isNaN(stamp.getTime())?'Data não disponível':stamp.toLocaleString('pt-BR'));
   for(const info of links){const a=document.createElement('a');a.href=info.href;a.download='';a.textContent=info.label;nav.append(a);}card.append(date,nav);history.append(card);
  }
  history.hidden=history.children.length<2;
 }
 let busy=false;
 async function refresh(){
  if(busy)return;busy=true;check.disabled=true;box.hidden=true;save.hidden=true;history.hidden=true;history.replaceChildren();
  status.textContent='Consultando a versão e o histórico de aceite…';
  try{
   const data=await api.request('/user/legal');
   legal.validateManifest(data.manifest,box.dataset.legalVersion,box.dataset.legalState,box.dataset.legalHash);
   renderHistory(data.receipts,data.manifest);
   if(data.manifest.status==='draft'){status.textContent='Nenhum aceite jurídico foi registrado nesta conta.';return;}
   if(data.accepted){const r=data.receipts?.find(r=>r.version===data.manifest.version);status.textContent='Aceite registrado para a versão '+data.manifest.version+(r?.acceptedAt?' em '+new Date(r.acceptedAt).toLocaleDateString('pt-BR'):'')+'.';return;}
   status.textContent='Leia a versão vigente e confirme o aceite. Seus direitos de privacidade continuam acessíveis.';
   legal.reset(box);box.hidden=false;save.hidden=false;
  }catch(e){status.textContent=e.message||'Não foi possível consultar o aceite.';}
  finally{busy=false;check.disabled=false;}
 }
 check.addEventListener('click',refresh);
 save.addEventListener('click',async()=>{
  if(busy)return;busy=true;save.disabled=true;
  try{const payload=await legal.collect(box,'account');if(!payload)throw Error('Os documentos ainda não estão em vigor.');
   const data=await api.request('/user/legal',{method:'POST',body:payload});
   if(!data?.accepted)throw Error('O servidor não confirmou o aceite.');
   status.textContent='Aceite registrado com sucesso.';box.hidden=true;save.hidden=true;
   try{const refreshed=await api.request('/user/legal');legal.validateManifest(refreshed.manifest,box.dataset.legalVersion,box.dataset.legalState,box.dataset.legalHash);renderHistory(refreshed.receipts,refreshed.manifest);}catch{/* Receipt already confirmed; history can be refreshed separately. */}
  }catch(e){status.textContent=e.message||'Não foi possível registrar o aceite.';legal.showError(box,e);}
  finally{busy=false;save.disabled=false;}
 });
})();
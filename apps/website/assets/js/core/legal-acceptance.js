'use strict';
(function(root){
  const requiredDocs=['terms','privacy','community','cookies','safety','subscriptions'];
  function validateManifest(data, expectedVersion, expectedStatus, expectedHash) {
    if(!data||data.version!==expectedVersion||data.status!==expectedStatus||!['active','draft'].includes(data.status)
      ||!Array.isArray(data.documents)||!requiredDocs.every(id=>data.documents.some(d=>d.id===id))) {
      throw Object.assign(new Error('Os documentos mudaram ou ainda não estão disponíveis. Atualize a página antes de continuar.'),{code:'LEGAL_VERSION_CHANGED'});
    }
    if(data.status==='active'&&(!data.effectiveAt||!Number.isFinite(Date.parse(data.effectiveAt))||!(/^[a-f0-9]{64}$/).test(data.documentSetHash||'')||data.documentSetHash!==expectedHash))throw Error('Os documentos vigentes não estão disponíveis.');
    return data;
  }
  function buildPayload(data,context,checked) {
    if(checked.terms!==true||checked.notice!==true||(context==='checkout'&&checked.commercial!==true))throw Object.assign(new Error('Marque as caixas de leitura e concordância antes de continuar.'),{code:'LEGAL_ACCEPTANCE_REQUIRED'});
    if(data.status==='draft')return null; // A demonstracao nunca gera aceite juridico.
    return {version:data.version,documentSetHash:data.documentSetHash,termsAccepted:true,privacyAcknowledged:true,...(context==='checkout'?{commercialAccepted:true}:{})};
  }
  const legalRouteKeys=Object.freeze({terms:'termos',privacy:'privacidade',community:'diretrizes',cookies:'cookies',safety:'seguranca',subscriptions:'politica-assinaturas'});
  function archiveLinks(receipt,documents,routes) {
    if(!receipt||!(/^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/).test(receipt.version||'')||receipt.version.includes('..')||!(/^[a-f0-9]{64}$/).test(receipt.documentSetHash||''))return [];
    const ids=new Set([...(Array.isArray(receipt.acceptedDocuments)?receipt.acceptedDocuments:[]),...(Array.isArray(receipt.acknowledgedDocuments)?receipt.acknowledgedDocuments:[])]);
    return (Array.isArray(documents)?documents:[]).filter(d=>d&&Object.hasOwn(legalRouteKeys,d.id)&&ids.has(d.id)&&routes?.[legalRouteKeys[d.id]]?.href===d.href).map(d=>({label:routes[legalRouteKeys[d.id]].label,href:'legal/versions/'+encodeURIComponent(receipt.version)+'/'+d.href}));
  }
  function contractText(contract,requestId,routes,baseUrl){
    if(contract?.scope!=='order-contract'||contract.order?.requestId!==requestId||!(/^TK-[A-Z0-9]{8}$/).test(requestId)||!Number.isSafeInteger(contract.order.amountCents)||contract.order.amountCents<0)throw Error('O servidor não confirmou os dados do pedido.');
    const o=contract.order,receipt=contract.receipt;
    const money=new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(o.amountCents/100);
    const clean=v=>typeof v==='string'?v.replace(/[\u0000-\u001f\u007f]/g,' ').slice(0,250):'';
    const lines=['TICO BOT — RESUMO DO PEDIDO','Código: '+requestId,'Plano: '+clean(o.planLabel),'Tipo: '+clean(o.kind),'Período: '+(o.months??'Não se aplica'),'Valor: '+money,'Situação: '+clean(o.statusLabel),'Criação: '+clean(o.createdAt)];
    if(o.groupName)lines.push('Grupo: '+clean(o.groupName));if(o.destinationGroupName)lines.push('Destino: '+clean(o.destinationGroupName));
    const links=archiveLinks(receipt,contract.documents,routes);
    if(receipt&&links.length){lines.push('Versão dos documentos: '+receipt.version,'Aceite: '+clean(receipt.acceptedAt),'Integridade SHA-256: '+receipt.documentSetHash,'Documentos da versão:');for(const link of links)lines.push(link.label+': '+new URL(link.href,baseUrl).href);}
    else lines.push('Nenhum aceite jurídico versionado registrado neste pedido.');
    return {text:lines.join('\n')+'\n',links};
  }

  if(typeof module==='object'&&module.exports){module.exports={validateManifest,buildPayload,archiveLinks,contractText};return;}
  const win=root;
  function reset(box){for(const input of box?.querySelectorAll('input[type=checkbox]')||[]){input.checked=false;input.removeAttribute('aria-invalid');}}
  function checked(box,context){
    const types=context==='checkout'?['terms','notice','commercial']:['terms','notice'];
    const values={};
    for(const name of types){const input=box?.querySelector('[data-legal-check="'+name+'"]');values[name]=input?.checked===true;
      if(!values[name]){input?.setAttribute('aria-invalid','true');input?.focus();throw Object.assign(new Error('Confirme a leitura e marque todas as caixas obrigatórias.'),{code:'LEGAL_ACCEPTANCE_REQUIRED'});}
      input.removeAttribute('aria-invalid');
    }
    return values;
  }
  async function loadManifest(box){
    if(!box||!win.TICO_API_BASE)throw Error('A Central Jurídica está temporariamente indisponível.');
    const response=await win.fetch(win.TICO_API_BASE+'/legal/documents',{cache:'no-store',credentials:'omit',headers:{Accept:'application/json'},signal:win.AbortSignal?.timeout?.(8000)});
    if(!response.ok)throw Error('Não foi possível verificar os documentos. Tente novamente.');
    return validateManifest(await response.json(),box.dataset.legalVersion,box.dataset.legalState,box.dataset.legalHash);
  }
  async function collect(box,context){
    const values=checked(box,context);
    try{return buildPayload(await loadManifest(box),context,values);}catch(error){if(error?.code==='LEGAL_VERSION_CHANGED')reset(box);throw error;}
  }
  function showError(box,error){if(error?.code==='LEGAL_VERSION_CHANGED')reset(box);}
  function downloadText(filename,content,mime='text/plain;charset=utf-8'){
    const blob=new Blob([content],{type:mime}),url=win.URL.createObjectURL(blob),a=win.document.createElement('a');
    a.href=url;a.download=filename;win.document.body.append(a);a.click();a.remove();win.setTimeout(()=>win.URL.revokeObjectURL(url),1000);
  }
  function downloadOrderContract(contract,requestId,container){
    const result=contractText(contract,requestId,win.TicoNavigation?.ROUTES,win.location.href);
    downloadText('tico-pedido-'+requestId+'.txt',result.text);
    container.replaceChildren(...result.links.map(link=>{const a=win.document.createElement('a');a.className='com-btn';a.href=link.href;a.download='';a.textContent=link.label;return a;}));
  }

  win.TicoLegal=Object.freeze({collect,reset,loadManifest,validateManifest,showError,archiveLinks,downloadText,downloadOrderContract});
})(typeof window!=='undefined'?window:null);
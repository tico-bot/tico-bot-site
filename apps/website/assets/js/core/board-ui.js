'use strict';
(()=>{
 const {el,btn,field,input,select,check,card,actions,formGrid,badge,date}=window.TicoAgendaUI;
 const labels={published:'Publicado','awaiting-threshold':'Aguardando reações','awaiting-consent':'Sem autorização',open:'Aberta',accepted:'Aceita',declined:'Recusada'};
 const reasons={spam:'Spam',harassment:'Assédio',privacy:'Privacidade',inappropriate:'Conteúdo inadequado',other:'Outro'};
 const endpoint=item=>'/board/'+encodeURIComponent(item.code)+'/action';
 function configForm(data,mutate){
  const section=card('Configuração do mural','Recursos opcionais. Desativar retira definitivamente os conteúdos atuais do recurso.');
  if(!data.canConfigure){section.append(el('p','Somente administradores podem alterar as configurações.','gp-note'));return section;}
  const form=formGrid(),highlights=check('Ativar destaques por reações ⭐ / 🌟',data.config.highlights),suggestions=check('Ativar sugestões e votação da comunidade',data.config.suggestions);
  const threshold=input('number',String(data.config.threshold),{required:true,min:2,max:20});
  form.append(highlights.el,field('Reações necessárias para publicar',threshold),suggestions.el);
  const bar=actions();bar.append(btn('Salvar configuração',()=>form.requestSubmit()));form.append(bar);
  form.onsubmit=e=>{e.preventDefault();if(!form.reportValidity())return;
   if((data.config.highlights&&!highlights.input.checked||data.config.suggestions&&!suggestions.input.checked)&&!confirm('Desativar o recurso e retirar seus conteúdos existentes?'))return;
   mutate('/board/config','PATCH',{highlights:highlights.input.checked,threshold:Number(threshold.value),suggestions:suggestions.input.checked},'Configuração do mural atualizada.');
  };section.append(form);return section;
 }
 function suggestionForm(mutate,remove){
  const form=formGrid(),text=el('textarea','','gp-textarea');text.placeholder='Ex.: organizar uma noite de jogos';text.required=true;text.minLength=10;text.maxLength=350;
  const consent=check('Autorizo que esta sugestão seja exibida aos membros deste grupo.');consent.input.required=true;
  form.append(field('Sua ideia',text),consent.el,el('p','Não publique informações pessoais de outras pessoas. Para suporte técnico privado, use a Central de suporte.','gp-note'));
  const bar=actions();bar.append(btn('Publicar sugestão',()=>form.requestSubmit()),btn('Cancelar',remove,{secondary:true}));form.append(bar);
  const requestId=crypto.randomUUID();form.onsubmit=e=>{e.preventDefault();if(form.reportValidity())mutate('/board/suggestions','POST',{text:text.value,consent:consent.input.checked,requestId},'Sugestão publicada para a comunidade.');};return form;
 }
 function itemCard(item,data,mutate){
  const node=el('article','','agenda-event board-item'),head=el('div','','agenda-event-head'),left=el('div');
  left.append(el('span','Código '+item.code,'agenda-eyebrow'),el('h4',item.owner+(item.mine?' · você':'')),el('p',item.text||'Conteúdo ainda não autorizado.'));
  head.append(left,badge(item.hidden?'Em revisão':labels[item.status]||item.status,item.mine?'agenda-own':''));node.append(head);
  const meta=el('div','','agenda-meta');meta.append(badge(item.votes+' '+(item.kind==='highlight'?'reações':'votos')),badge('Até '+date(item.expiresAt)));
  if(item.reports)meta.append(badge(item.reports+' denúncia(s)'));node.append(meta);
  if(item.decision)node.append(el('p','Decisão: '+item.decision,'gp-note'));
  if(item.reportReasons?.length)node.append(el('p','Motivos: '+item.reportReasons.map(x=>reasons[x]||x).join(', '),'gp-note'));
  const bar=actions(),panel=el('div','','agenda-editor');
  const run=(body,message)=>mutate(endpoint(item),'POST',body,message);
  if(item.kind==='suggestion'&&item.status==='open'&&item.visible&&!item.mine)bar.append(btn(item.myVote?'Retirar voto':'Apoiar ideia',()=>run({action:'vote',active:!item.myVote,requestId:crypto.randomUUID()},item.myVote?'Voto retirado.':'Voto registrado.'),{secondary:item.myVote}));
  if(item.visible&&!item.mine)bar.append(btn('Denunciar',()=>{
   const form=formGrid(),reason=select(reasons,'privacy');form.append(field('Motivo da denúncia',reason),el('p','A identidade de quem denuncia não será exibida no mural.','gp-note'));
   const controls=actions();controls.append(btn('Enviar denúncia',()=>form.requestSubmit()),btn('Cancelar',()=>panel.replaceChildren(),{secondary:true}));form.append(controls);
   form.onsubmit=e=>{e.preventDefault();run({action:'report',reason:reason.value},'Denúncia enviada para revisão.');};panel.replaceChildren(form);reason.focus();
  },{secondary:true}));
  if(item.mine)bar.append(btn('Retirar publicação',()=>{if(confirm('Retirar a autorização e ocultar este conteúdo do mural?'))run({action:'withdraw'},'Publicação retirada.');},{danger:true}));
  if(data.canConfigure){
   if(item.kind==='suggestion'&&item.status==='open'&&!item.hidden)for(const [action,title] of [['accept','Aceitar'],['decline','Recusar']])bar.append(btn(title,()=>{
    const form=formGrid(),reason=input('text','',{maxlength:200,placeholder:'Motivo opcional'});form.append(field('Motivo da decisão',reason));
    const controls=actions();controls.append(btn('Confirmar decisão',()=>form.requestSubmit()),btn('Cancelar',()=>panel.replaceChildren(),{secondary:true}));form.append(controls);
    form.onsubmit=e=>{e.preventDefault();run({action,reason:reason.value||undefined},action==='accept'?'Sugestão aceita.':'Sugestão recusada.');};panel.replaceChildren(form);reason.focus();
   },{secondary:true}));
   if(item.hidden&&item.text)bar.append(btn('Restaurar após revisão',()=>{if(confirm('Restaurar o item, desde que continue elegível e autorizado?'))run({action:'restore'},'Revisão concluída.');},{secondary:true}));
   bar.append(btn('Remover item',()=>{if(confirm('Remover definitivamente o conteúdo do mural?'))run({action:'remove'},'Item removido.');},{danger:true}));
  }
  node.append(bar,panel);return node;
 }
 function renderGroup(data,mutate,query=""){
  const highlights=data.highlights||[],suggestions=data.suggestions||[],review=[...highlights,...suggestions].filter(i=>i.hidden||i.reports>0);
  const summary=el('div','','agenda-summary');
  for(const [title,num] of [['Destaques publicados',highlights.filter(i=>i.visible).length],['Sugestões abertas',suggestions.filter(i=>i.status==='open'&&i.visible).length],['Em revisão',review.length]]){const stat=el('div','','agenda-summary-item');stat.append(el('span',title),el('strong',String(num)));summary.append(stat);}
  const nodes=[summary,configForm(data,mutate)];
  const highlightsCard=card('Destaques da comunidade','Indique mensagens no grupo com ⭐ ou 🌟. O autor precisa responder à própria mensagem com /destaque publicar confirmar. Não são publicadas mensagens temporárias.');
  const suggestionsCard=card('Sugestões coletivas','Ideias voluntárias, votação e decisões da administração. Os chamados privados de suporte permanecem separados.');
  if(data.ephemeral)highlightsCard.append(el('p','Destaques indisponíveis: este grupo usa mensagens temporárias.','gp-note'));
  else if(!data.config.highlights)highlightsCard.append(el('p','Destaques desativados neste grupo.','gp-note'));
  if(data.config.suggestions){
   const editor=el('div','','agenda-editor');suggestionsCard.append(btn('Nova sugestão',()=>{editor.replaceChildren(suggestionForm(mutate,()=>editor.replaceChildren()));editor.querySelector('textarea')?.focus();}));suggestionsCard.append(editor);
  }else suggestionsCard.append(el('p','Sugestões desativadas neste grupo.','gp-note'));
  const filter=el('input','','gp-input');filter.id='board-search';filter.type='search';filter.value=query;filter.placeholder='Pesquisar texto, autor ou código';filter.setAttribute('aria-label','Pesquisar destaques e sugestões');
  const filterCard=card('Encontrar conteúdo');filterCard.append(filter);nodes.push(filterCard);
  const hList=el('div','','board-list'),sList=el('div','','board-list');highlightsCard.append(hList);suggestionsCard.append(sList);
  function fill(list,items,empty){list.replaceChildren(...(items.length?items.map(i=>itemCard(i,data,mutate)):[el('p',empty,'gp-note')]));}
  const reviewCard=data.canConfigure?card('Fila de revisão','Itens denunciados ou temporariamente ocultos. Somente a administração pode decidir.'):null,reviewList=el('div','','board-list');if(reviewCard)reviewCard.append(reviewList);
  const fold=v=>String(v||'').normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase('pt-BR');
  function render(){const q=fold(filter.value.trim()),matches=i=>!q||fold([i.text,i.owner,i.code,i.decision].join(' ')).includes(q);
   fill(hList,highlights.filter(i=>!i.hidden&&(!data.canConfigure||!i.reports)&&matches(i)),'Nenhum destaque disponível.');
   fill(sList,suggestions.filter(i=>!i.hidden&&(!data.canConfigure||!i.reports)&&matches(i)),'Nenhuma sugestão disponível.');
   if(reviewCard)fill(reviewList,review.filter(matches),'Nenhum item aguardando revisão.');
  }
  filter.addEventListener('input',render);render();
  nodes.push(highlightsCard,suggestionsCard);if(reviewCard)nodes.push(reviewCard);
  return nodes;
 }
 window.TicoBoardUI=Object.freeze({renderGroup});
})();

'use strict';
(()=>{
 const $=id=>document.getElementById(id),api=window.TicoMemberApi,{el,btn,actions,badge,date,card}=window.TicoAgendaUI,{status,seasonDetails}=window.TicoProgressUI;
 const state={data:null,seasons:null,busy:false,seq:0,detailSeq:0,token:sessionStorage.getItem('piro_jwt')};
 const say=(value,kind='',target=$('progress-status'))=>{target.textContent=value;target.dataset.state=kind;};
 const searchKey=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt-BR');
 function setBusy(v){state.busy=v;for(const b of document.querySelectorAll('.progress-main button'))if(v&&!b.disabled){b.disabled=true;b.dataset.progressBusy='1';}else if(!v&&b.dataset.progressBusy){delete b.dataset.progressBusy;b.disabled=false;}}
 function renderProgress(){
   if(!state.data)return;const data=state.data,summary=$('progress-summary'),streak=$('progress-streak'),title=$('progress-title');summary.replaceChildren();streak.replaceChildren();
   for(const [label,value] of [['Conquistas',data.unlocked+'/'+data.total],['Dias consecutivos',data.streak.current],['Presenças registradas',data.streak.totalClaims]]){
     const node=el('div','','agenda-summary-item');node.append(el('span',label),el('strong',String(value)));summary.append(node);
   }
   for(const [label,value] of [['Atual',data.streak.current],['Recorde',data.streak.best]]){const node=el('div','','progress-day');node.append(el('span',label),el('strong',String(value)));streak.append(node);}
   $('progress-streak-copy').textContent=data.streak.checkedToday?'Presença de hoje já registrada. Volte amanhã.':'Registre sua presença uma vez por dia no horário de Brasília.';
   $('progress-check-in').textContent=data.streak.checkedToday?'Presença registrada':'Registrar presença';$('progress-check-in').disabled=data.streak.checkedToday;
   title.textContent=data.title?data.title.emoji+' '+data.title.name:'Nenhum título equipado';
   $('progress-title-remove').hidden=!data.title;renderCards();
 }
 function renderCards(){
   if(!state.data)return;const grid=$('progress-grid');grid.replaceChildren();
   const q=searchKey($('progress-search').value),category=$('progress-category').value,filter=$('progress-filter').value;
   const entries=state.data.achievements.filter(x=>(!q||searchKey(x.name+' '+x.description).includes(q))&&(!category||x.category===category)&&(!filter||(filter==='unlocked')===x.unlocked));
   if(!entries.length){grid.append(el('p','Nenhuma conquista corresponde aos filtros.','gp-note'));return;}
   for(const item of entries){
     const row=el('article','','progress-achievement'+(item.unlocked?' is-earned':''));
     const head=el('div','','progress-achievement-head');head.append(el('span',item.emoji,'progress-achievement-icon'),badge(item.unlocked?'Desbloqueada':'Bloqueada'));row.append(head,el('h3',item.name),el('p',item.description));
     const progress=el('div','','progress-metric'),track=el('div','','progress-track'),fill=el('span');fill.style.width=Math.min(100,Math.round(item.progress/item.target*100))+'%';track.append(fill);progress.append(el('span','Progresso'),el('strong',Number(item.progress).toLocaleString('pt-BR')+' / '+Number(item.target).toLocaleString('pt-BR')));row.append(progress,track);
     if(item.unlocked){if(item.earnedAt)row.append(el('small','Desbloqueada em '+date(item.earnedAt),'gp-note'));const equipped=state.data.title?.id===item.id,b=btn(equipped?'Equipado':'Equipar título',()=>mutate('/progress/title','PUT',{id:item.id},'Título equipado. Visível no perfil.'),{secondary:equipped});b.disabled=equipped;row.append(b);}
     grid.append(row);
   }
 }
 function renderSeasons(){
   const mine=$('progress-mine'),available=$('progress-available');mine.replaceChildren();available.replaceChildren();
   const data=state.seasons;if(!data)return;
   function entry(item,joined){
     const row=el('article','','agenda-event progress-season-entry'),head=el('div','','agenda-event-head'),left=el('div');
     left.append(el('span',item.groupName||'Grupo participante','agenda-eyebrow'),el('h4',item.name),el('p','Até '+date(item.endAt)+' · Brasília'));head.append(left,badge(status[item.status]||item.status));row.append(head);
     if(joined){const meta=el('div','','agenda-meta');meta.append(badge(item.points+' pontos'),badge(item.days+' dias ativos'));row.append(meta);}
     const bar=actions();
     if(data.available)bar.append(btn('Consultar classificação',()=>openRank(item.id),{secondary:true}));
     if(joined)bar.append(btn('Retirar participação',()=>{if(confirm('Retirar sua participação e excluir os pontos?'))mutateSeason('/progress/seasons/'+item.id+'/join','DELETE',undefined,'Participação retirada.');},{danger:true}));
     else if(item.canJoin&&item.status==='active')bar.append(btn('Participar',()=>{if(confirm('Sua pontuação será visível no ranking desse grupo. Você pode sair a qualquer momento. Participar?'))mutateSeason('/progress/seasons/'+item.id+'/join','POST',{consent:true},'Participação confirmada.');}));
     row.append(bar);return row;
   }
   if(!data.mine?.length)mine.append(el('p','Você ainda não participa de nenhuma temporada.','gp-note'));else for(const item of data.mine)mine.append(entry(item,true));
   if(!data.available)available.append(el('p','O Tico está desconectado ou indisponível. Você ainda pode consultar ou retirar suas participações registradas.','gp-note'));
   else{const items=(data.items||[]).filter(x=>!x.joined);if(!items.length)available.append(el('p','Nenhuma nova temporada disponível nos seus grupos.','gp-note'));else for(const item of items)available.append(entry(item,false));}
 }
 async function openRank(id){
   const seq=++state.detailSeq,root=$('progress-season-detail');root.replaceChildren(el('p','Consultando classificação…','gp-note'));
   try{const data=await api.request('/progress/seasons/'+encodeURIComponent(id));if(seq!==state.detailSeq)return;root.replaceChildren(btn('Fechar classificação',()=>{state.detailSeq++;root.replaceChildren();},{secondary:true}),seasonDetails(data));root.focus();}
   catch(e){if(seq===state.detailSeq)root.replaceChildren(el('p',e.message,'gp-message'));}
 }
 async function loadProgress(){const seq=++state.seq;say('Consultando progresso…');try{const data=await api.request('/progress');if(seq!==state.seq)return;state.data=data;renderProgress();
   window.TicoMascot?.observe('achievements',data.achievements.filter(a=>a.unlocked).map(a=>a.id));say('');}catch(e){if(seq===state.seq)say(e.message,'error');}}
 async function loadSeasons(){const target=$('progress-season-status');say('Consultando temporadas…','',target);try{state.seasons=await api.request('/progress/seasons');renderSeasons();say('','',target);}catch(e){say(e.message,'error',target);}}
 async function mutate(path,method,body,message){
   if(state.busy)return;setBusy(true);try{const data=await api.request(path,{method,body});await loadProgress();say(path.endsWith('check-in')&&!data.claimed?'Presença já registrada.':message,'success');}catch(e){say(e.message,'error');}finally{setBusy(false);renderProgress();}
 }
 async function mutateSeason(path,method,body,message){
   if(state.busy)return;setBusy(true);const target=$('progress-season-status');
   try{await api.request(path,{method,body});state.detailSeq++;$('progress-season-detail').replaceChildren();await loadSeasons();say(message,'success',target);}catch(e){say(e.message,'error',target);}finally{setBusy(false);}
 }
 $('progress-check-in').onclick=()=>mutate('/progress/check-in','POST',{},'Presença registrada.');
 $('progress-title-remove').onclick=()=>mutate('/progress/title','PUT',{id:null},'Título retirado.');
 $('progress-refresh').onclick=()=>{if(!state.busy)Promise.all([loadProgress(),loadSeasons()]);};
 $('progress-search').oninput=renderCards;$('progress-category').onchange=renderCards;$('progress-filter').onchange=renderCards;
 window.addEventListener('tico-auth-state-change',()=>{if(sessionStorage.getItem('piro_jwt')!==state.token){state.seq++;state.detailSeq++;state.data=null;state.seasons=null;for(const id of ['progress-summary','progress-grid','progress-mine','progress-available','progress-season-detail','progress-title','progress-streak'])$(id).replaceChildren();say('Sessão alterada. Entre novamente.','error');}});
 if(api){loadProgress();loadSeasons();}else say('O progresso está temporariamente indisponível.','error');
})();

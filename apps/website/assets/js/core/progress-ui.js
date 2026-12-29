'use strict';
(()=>{
 const {date,el,btn,field,input,select,check,card,actions,badge,formGrid}=window.TicoAgendaUI;
 const status={active:'Em andamento',closing:'Encerramento em processamento',finalizing:'Encerrando',finished:'Encerrada',cancelled:'Cancelada'};
 function ranking(entries,weekly=false){
   const root=el('div','','progress-rank');
   if(!entries?.length){root.append(el('p','Nenhuma participação pontuada até agora.','gp-note'));return root;}
   for(const item of entries){
     const row=el('div','','progress-rank-row'),position=el('span',item.rank<=3?['🥇','🥈','🥉'][item.rank-1]:'#'+item.rank,'progress-position'),name=el('div','','progress-rank-name');
     name.append(el('strong',item.name),el('small',weekly?'Destaque dos últimos sete dias':item.days+' dias ativos'));
     row.append(position,name,el('strong',Number(item.points||0).toLocaleString('pt-BR')+' pts','progress-points'));root.append(row);
   }return root;
 }
 function seasonSummary(data){
   const root=el('div','','agenda-summary');
   for(const [title,value] of [['Meus pontos',data.mine?.points||0],['Dias ativos',data.mine?.days||0],['Minha posição',data.mine?.rank?'#'+data.mine.rank:'—']]){
     const v=el('div','','agenda-summary-item');v.append(el('span',title),el('strong',String(value)));root.append(v);
   }return root;
 }
 function seasonDetails(data){
   const root=el('div','','progress-season-details'),season=data.season;
   if(!season){root.append(el('p','Nenhuma temporada disponível.','gp-note'));return root;}
   const heading=el('div','','agenda-event-head'),left=el('div');left.append(el('span','TEMPORADA · '+season.code,'agenda-eyebrow'),el('h3',season.name),el('p',date(season.startAt)+' → '+date(season.endAt)+' (Brasília)'));heading.append(left,badge(status[season.status]||season.status));root.append(heading,seasonSummary(data));
   const rank=card('Classificação','Somente participantes que optaram por entrar no grupo.');rank.append(ranking(data.rank));
   const weekly=card('Destaques da semana','Participação nos últimos sete dias.');weekly.append(ranking(data.highlights,true));root.append(rank,weekly);return root;
 }
 function formSeason(mutate,close){
   const form=formGrid(),name=input('text','',{required:true,maxlength:80,placeholder:'Ex.: Comunidade ativa'}),duration=select({7:'7 dias',14:'14 dias',30:'30 dias'},'14'),consent=check('Confirmo a competição voluntária neste grupo, sem recompensas em Prata ou XP.');consent.input.required=true;
   form.append(field('Nome da temporada',name),field('Duração',duration),consent.el);
   const bar=actions(),save=btn('Iniciar temporada',()=>form.requestSubmit());bar.append(save,btn('Cancelar',close,{secondary:true}));form.append(bar);const requestId=crypto.randomUUID();
   form.onsubmit=e=>{e.preventDefault();if(form.reportValidity())mutate('/season','POST',{name:name.value,duration:Number(duration.value),consent:consent.input.checked,requestId},'Temporada iniciada.');};return form;
 }
 function renderGroup(data,mutate,openHistory){
   const nodes=[],intro=card('Temporadas de participação','Competições opcionais por grupo. Uma interação válida por janela de 30 minutos, até 10 pontos por dia. Sem XP adicional, Prata ou itens.');
   const editor=el('div','','agenda-editor'),season=data.season,active=data.hasActiveSeason||['active','closing','finalizing'].includes(season?.status);
   if(data.canConfigure&&data.plan==='full'&&!active)intro.append(btn('Nova temporada',()=>{editor.replaceChildren(formSeason(mutate,()=>editor.replaceChildren()));editor.querySelector('input')?.focus();}));
   intro.append(editor);if(data.plan!=='full')intro.append(el('p','A criação e a pontuação exigem acesso completo do Tico no grupo. Você ainda pode retirar sua participação.'));
   nodes.push(intro);
   if(season){
     const current=card('Temporada selecionada');current.append(seasonDetails(data));
     const bar=actions();
     if(season.status==='active'&&!data.mine.joined&&data.plan==='full')bar.append(btn('Participar',()=>{
       if(confirm('Sua participação e pontuação aparecerão no ranking deste grupo. Você pode sair e retirar os pontos a qualquer momento. Entrar?'))mutate('/season/'+season.code+'/join','POST',{consent:true},'Participação confirmada.');
     }));
     if(data.mine.joined)bar.append(btn('Retirar participação',()=>{if(confirm('Retirar sua participação e excluir os pontos desta temporada?'))mutate('/season/'+season.code+'/join','DELETE',undefined,'Participação removida.');},{danger:true}));
     if(data.canConfigure&&season.status==='active')bar.append(btn('Cancelar temporada',()=>{if(confirm('Cancelar a temporada para todos, sem concessão de títulos finais?'))mutate('/season/'+season.code,'DELETE',undefined,'Temporada cancelada.');},{danger:true}));
     current.append(bar);nodes.push(current);
   }
   if(data.history?.length){const previous=card('Histórico recente','Consulte o resultado de temporadas anteriores.');for(const item of data.history){const row=el('div','','progress-rank-row');const label=el('div','','progress-rank-name');label.append(el('strong',item.name),el('small',date(item.endAt)+' · '+(status[item.status]||item.status)));row.append(label,btn('Ver',()=>openHistory(item.code),{secondary:true}));previous.append(row);}previous.append(btn('Ver temporada atual',()=>openHistory(''),{secondary:true}));nodes.push(previous);}
   return nodes;
 }
 window.TicoProgressUI=Object.freeze({status,ranking,seasonDetails,renderGroup});
})();

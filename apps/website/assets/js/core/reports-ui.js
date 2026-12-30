'use strict';
(()=>{
 const {el,btn,field,select,check,card,actions,badge,date}=window.TicoAgendaUI;
 const num=n=>Number(n||0).toLocaleString('pt-BR');
 const activityLabels={messages:'Texto',commands:'Comandos',stickers:'Figurinhas',images:'Imagens',videos:'Vídeos',audios:'Áudios',documents:'Documentos',interactions:'Reações e interações',other:'Outros'};
 const outcomeLabels={dispatched:'Encaminhados',blocked:'Bloqueados no roteador',error:'Erros não tratados',unhandled:'Não encaminhados'};
 const labelsFallback={other:'Não identificado'};
 const safeNumber=n=>Number.isFinite(Number(n))?Math.max(0,Number(n)):0;
 const stat=(label,value,note)=>{const node=el('article','','report-stat');node.append(el('span',label,'report-stat-label'),el('strong',value));if(note)node.append(el('small',note));return node;};
 function barList(items,{label,value,suffix='',unavailable}={}){
   const grid=el('div','','report-bars'),max=Math.max(1,...items.map(value).map(safeNumber));
   for(const item of items){
     const row=el('div','','report-bar-row'),name=el('span',label(item),'report-bar-label'),track=el('div','','report-track'),fill=el('span');
     const missing=unavailable&&unavailable(item),n=safeNumber(value(item));fill.style.width=missing?'0%':Math.round(n/max*100)+'%';track.append(fill);track.setAttribute('aria-hidden','true');
     row.append(name,track,el('span',missing?'Sem registro':num(n)+suffix,'report-value'));if(missing)row.classList.add('report-missing');grid.append(row);
   }
   return grid;
 }
 function dailyChart(report){
   const panel=card('Evolução diária','Interações encaminhadas à contagem e tentativas de comando, no horário de Brasília.');
   const switcher=select({counted:'Interações',attempts:'Tentativas de comando'},'counted'),content=el('div');
   panel.append(field('Indicador diário',switcher),content);
   const draw=()=>content.replaceChildren(barList(report.daily||[],{label:d=>d.day.slice(8,10)+'/'+d.day.slice(5,7),value:d=>d[switcher.value],unavailable:d=>!d.available}));
   switcher.onchange=draw;draw();return panel;
 }
 function hourlyChart(report){
   const panel=card('Horários mais ativos','Soma das interações por hora local no período. Não indica presença individual em tempo real.');
   const plot=el('div','','report-hour-grid'),max=Math.max(1,...(report.hourly||[]).map(x=>safeNumber(x.counted)));
   for(const item of report.hourly||[]){const label=String(item.hour).padStart(2,'0')+'h',tile=el('div','','report-hour'),track=el('div','','report-hour-track'),fill=el('span');
     fill.style.height=Math.round(safeNumber(item.counted)/max*100)+'%';track.append(fill);track.setAttribute('aria-hidden','true');tile.append(el('b',num(item.counted)),track,el('small',label));tile.setAttribute('aria-label',label+': '+num(item.counted)+' interações');plot.append(tile);}
   panel.append(plot);return panel;
 }
 function commandTable(report,labels){
   const panel=card('Comandos mais utilizados','Aliases são consolidados. Encaminhado significa que o roteador acionou um handler, não que toda operação foi bem-sucedida.');
   if(report.catalogCounts)panel.append(el('p','Catálogo: '+num(report.catalogCounts.totalNames)+' nomes e atalhos. Uso real medido separadamente.','gp-note'));
   const controls=el('div','','report-filters'),search=el('input','','gp-input'),category=select({'':'Todas as categorias',...Object.fromEntries((report.commandCategories||[]).map(x=>[x.category,x.label||labels[x.category]||x.category]))},'');
   category.setAttribute('aria-label','Categoria de comandos');search.type='search';search.placeholder='Pesquisar comando';search.setAttribute('aria-label','Pesquisar comando');controls.append(field('Pesquisar comando',search),field('Categoria',category));
   const list=el('div','','report-command-list'),pagination=actions();let page=1;
   const fold=v=>String(v??'').normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase('pt-BR');
   const draw=()=>{const filtered=(report.commands||[]).filter(c=>(!category.value||c.category===category.value)&&fold(c.command).includes(fold(search.value)));
     const pages=Math.max(1,Math.ceil(filtered.length/12));page=Math.min(page,pages);list.replaceChildren();
     for(const row of filtered.slice((page-1)*12,page*12)){
      const item=el('article','','report-command-row'),title=el('div','','report-command-name');title.append(el('strong',row.command),el('small',labels[row.category]||row.category),badge(num(row.attempts)+' tentativas'));item.append(title);
      const cells=el('div','','report-command-cells');for(const [k,txt] of Object.entries(outcomeLabels)){const cell=el('div');cell.append(el('small',txt),el('b',num(row[k])));cells.append(cell);}item.append(cells);list.append(item);
     }
     if(!filtered.length)list.append(el('p','Nenhum comando registrado neste filtro.','gp-note'));
     const prev=btn('Anterior',()=>{page--;draw();},{secondary:true}),next=btn('Próxima',()=>{page++;draw();},{secondary:true});prev.disabled=page<=1;next.disabled=page>=pages;
     pagination.replaceChildren(prev,el('span','Página '+page+' de '+pages,'gp-note'),next);pagination.hidden=pages===1;
   };
   search.oninput=()=>{page=1;draw();};category.onchange=()=>{page=1;draw();};panel.append(controls,list,pagination);draw();return panel;
 }
 function memberList(report){
   const panel=card('Membros mais ativos','Atividade recente dos membros atuais. Identidades PN/LID confirmadas são reunidas; nenhuma identificação técnica é apresentada.');
   if(!report.members?.length){panel.append(el('p','Nenhum membro com atividade no período registrado.','gp-note'));return panel;}
   for(const member of report.members){
     const row=el('article','','report-member-row'),title=el('div','','report-member-title');title.append(el('span','#'+member.rank,'report-rank'),el('strong',member.name),badge(num(member.total)+' interações'));row.append(title);
     const details=el('div','','report-member-details');for(const [key,amount] of Object.entries(member.categories||{}))if(amount>0)details.append(badge((activityLabels[key]||key)+' · '+num(amount)));
     row.append(details);panel.append(row);
   }
   return panel;
 }
 function renderGroup(report,templates,callbacks){
   const labels={...labelsFallback,...Object.fromEntries((report.commandCategories||[]).map(x=>[x.category,x.label||x.category]))};
   const tool=card('Período de análise','Dados registrados a partir da coleta desta versão; não há reconstrução de histórico anterior.');
   const period=select({7:'Últimos 7 dias',14:'Últimos 14 dias',30:'Últimos 30 dias'},String(report.days));
   const bar=actions();bar.append(field('Período do relatório',period),btn('Atualizar relatório',()=>callbacks.change(Number(period.value)),{secondary:true}),btn('Exportar CSV',()=>callbacks.export(Number(period.value))));
   period.onchange=()=>callbacks.change(Number(period.value));tool.append(bar);
   tool.append(el('p',report.firstRecordedAt?'Primeiro evento disponível: '+date(report.firstRecordedAt)+' · retenção de '+report.retentionDays+' dias.':'Ainda não existem registros dessa coleta neste grupo. Os dados surgirão quando o bot estiver em execução.','gp-note'));
   if(report.partial)tool.append(el('p','A coleta pode estar parcial (limite de processamento ou indisponibilidade).','gp-note'));
   const summary=el('div','','report-metrics');
   summary.append(stat('Interações no período',num(report.counted),'Encaminhadas à contagem existente'),stat('Tentativas de comando',num(report.attempts),'Inclui bloqueadas e não reconhecidas'),stat('Encaminhados ao handler',num(report.outcomes?.dispatched),'Não equivale a sucesso confirmado'),stat('Membros ativos',num(report.activeMembers),'Somente membros atuais'));
   const legacy=card('Acumulado histórico','Mesma fonte de mensagens do /rankativo, limitada ao grupo e aos membros atuais. Não é somada às estatísticas do período.');
   legacy.append(el('strong',report.accumulated?num(report.accumulated.total):'Indisponível','report-total'),el('p','O ranking global do site permanece inalterado.','gp-note'));
   const outcomes=card('Resultado do roteamento','Bloqueios e erros identificados pelo roteador; falhas tratadas internamente pelo handler não são classificadas como erro externo.');
   outcomes.append(barList(Object.entries(report.outcomes||{}).map(([key,value])=>({key,value})),{label:x=>outcomeLabels[x.key]||x.key,value:x=>x.value}));
   const cats=card('Tipos de interação','Cada evento encaminhado à contagem entra em apenas uma categoria.');
   cats.append(barList(Object.entries(report.categories||{}).map(([key,value])=>({key,value})),{label:x=>activityLabels[x.key]||x.key,value:x=>x.value}));
   const grid=el('div','','report-grid');grid.append(dailyChart(report),hourlyChart(report),outcomes,cats);
   return [tool,renderDiagnosis(templates),renderTemplates(templates,callbacks),summary,legacy,grid,commandTable(report,labels),memberList(report)];
 }
 function formatValue(field,value){if(typeof value==='boolean')return value?'Ativo':'Desativado';if(field==='antiFloodJanelaMs')return num(value/1000)+' s';if(field==='slowModeSegundos')return num(value)+' s';return num(value);}
 function renderDiagnosis(data){
   const panel=card('Diagnóstico do grupo','Consulta das configurações atuais. Recursos inativos por escolha do grupo não exigem correção.');
   const labels={ok:'Tudo certo',attention:'Atenção necessária',setup:'Requer configuração',unknown:'Não foi possível verificar'};
   const rows=data?.diagnostics||[];
   if(!rows.length)panel.append(el('p',labels.unknown+'. Atualize o painel para tentar novamente.','gp-note'));
   const grid=el('div','','report-diagnosis');
   for(const item of [...rows.filter(x=>x.status!=='ok'),...rows.filter(x=>x.status==='ok')]){
     const row=el('article','','report-stat');
     row.dataset.state=item.status;
     row.append(el('h4',item.title),el('span',labels[item.status]||labels.unknown),el('p',item.detail));
     grid.append(row);
   }
   panel.append(grid);
   return panel;
 }
 function renderTemplates(data,callbacks){
   const panel=card('Modelos de configuração','Prévia de mudanças apenas em Anti-Flood e Slow Mode. Compare o valor atual com o sugerido (atual → sugerido). Cargos e listas personalizadas são preservados.');
   if(!data?.canApply)panel.append(el('p','Somente administradores de grupos com acesso completo podem aplicar um modelo.','gp-note'));
   for(const template of data?.templates||[]){
     const row=el('article','','agenda-event report-template'),head=el('div','','agenda-event-head'),left=el('div');if(template.audience)left.append(el('small',template.audience));left.append(el('h4',template.title),el('p',template.description));head.append(left,badge(template.changes.length+' alteração(ões)'));row.append(head);
     const changes=el('div','','report-template-changes');
     for(const change of template.changes){const line=el('div');line.append(el('span',change.label),el('small',formatValue(change.field,change.from)+' → '+formatValue(change.field,change.to)));changes.append(line);}
     if(!template.changes.length)changes.append(el('p','O grupo já utiliza os valores deste modelo.','gp-note'));
     row.append(changes);
     if(data.canApply&&template.changes.length){
       const risk=template.requiresRemovalConsent?check('Autorizo o Anti-Flood a remover participantes automaticamente em caso de reincidência.'):null;
       const confirmation=check('Revisei as alterações e autorizo aplicar este modelo ao grupo.');
       const ready=()=>confirmation.input.checked&&(!risk||risk.input.checked);
       const button=btn('Aplicar modelo',()=>{
         if(ready())callbacks.apply({id:template.id,fingerprint:template.fingerprint,confirm:true,...(risk?{acceptRemoval:true}:{})});
       });
       const update=()=>{button.disabled=!ready();};
       if(risk){row.append(risk.el);risk.input.onchange=update;}
       confirmation.input.onchange=update;
       update();
       row.append(confirmation.el,button);
     }
     panel.append(row);
   }
   return panel;
 }
 window.TicoReportsUI=Object.freeze({renderGroup});
})();

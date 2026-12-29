'use strict';
(()=>{
 const TZ='America/Sao_Paulo';
 const date=value=>new Intl.DateTimeFormat('pt-BR',{timeZone:TZ,dateStyle:'medium',timeStyle:'short'}).format(new Date(value));
 const localInput=value=>{
   const p=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:TZ,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date(value)).map(x=>[x.type,x.value]));
   return p.year+'-'+p.month+'-'+p.day+'T'+p.hour+':'+p.minute;
 };
 const labels={pending:'Agendado',claimed:'Verificando envio',sending:'Enviando',sent:'Entregue',cancelled:'Cancelado',failed:'Falhou',uncertain:'Envio não confirmado',expired:'Expirado',active:'Ativo',finished:'Encerrado',open:'Em acompanhamento',closed:'Contagem encerrada',yes:'Confirmado',wait:'Fila de espera',no:'Ausência'};
 const cycles={none:'Sem repetição',daily:'Diariamente',weekly:'Semanalmente'};
 const el=(tag,text='',cls='')=>{const n=document.createElement(tag);if(text!==null)n.textContent=text;if(cls)n.className=cls;return n;};
 const btn=(text,action,{secondary=false,danger=false}={})=>{const b=el('button',text,'gp-button'+(secondary?' gp-secondary':'')+(danger?' gp-danger':''));b.type='button';b.onclick=action;return b;};
 const field=(name,control)=>{const l=el('label','','agenda-field');l.append(el('span',name,'gp-label'),control);return l;};
 const input=(type,value='',attrs={})=>{const e=el('input','','gp-input');e.type=type;e.value=value;for(const [key,v] of Object.entries(attrs)){if(v===true)e.setAttribute(key,'');else if(v!==false)e.setAttribute(key,String(v));}return e;};
 const select=(options,value)=>{const e=el('select','','gp-select');e.dataset.nativeSelect='';for(const [key,label] of Object.entries(options))e.add(new Option(label,key));e.value=value;return e;};
 const check=(label,checked=false)=>{const e=input('checkbox');e.className='agenda-check';e.checked=checked;const l=el('label','','agenda-consent');l.append(e,el('span',label));return {el:l,input:e};};
 const card=(title,description='')=>{const n=el('article','','gp-card agenda-card');n.append(el('h3',title));if(description)n.append(el('p',description));return n;};
 const actions=()=>el('div','','agenda-actions');
 const badge=(text,kind='')=>el('span',text,'gp-badge agenda-badge '+kind);
 const formGrid=()=>el('form','','agenda-form');
 function eventForm(item,mutate,close){
   const form=formGrid(),title=input('text',item?.title||'',{required:true,maxlength:100,placeholder:'Ex.: Noite de jogos'}),desc=el('textarea',item?.description||'','gp-textarea');desc.maxLength=300;
   const start=input('datetime-local',item?localInput(item.startsAt):localInput(Date.now()+3600000),{required:true});
   const cap=input('number',String(item?.capacity||30),{required:true,min:1,max:100});
   const freq=select(cycles,item?.recurrence||'none'),count=input('number',String(item?.remaining>1?item.remaining:2),{min:1,max:8,required:true});
   const notice=select({0:'Sem aviso no grupo',15:'15 minutos antes',30:'30 minutos antes',60:'1 hora antes'},String(item?.notifyMinutes||0));
   const consent=check('Autorizo o aviso do evento no grupo selecionado.',false),repeat=field('Quantidade de ocorrências (incluindo a primeira)',count);
   const reset=check('Confirmo que a alteração redefine todas as respostas de presença.',false);
   const sync=()=>{repeat.hidden=freq.value==='none';count.disabled=repeat.hidden;consent.el.hidden=notice.value==='0';consent.input.required=!consent.el.hidden;};freq.onchange=sync;notice.onchange=sync;sync();
   form.append(field('Título',title),field('Descrição (opcional)',desc),field('Data e hora de Brasília',start),field('Capacidade',cap),field('Recorrência',freq),repeat,field('Aviso no grupo',notice),consent.el);if(item)form.append(reset.el);
   const buttons=actions(),save=btn(item?'Salvar alterações':'Criar evento',()=>form.requestSubmit());buttons.append(save,btn('Cancelar edição',close,{secondary:true}));form.append(buttons);
   const requestId=crypto.randomUUID();
   form.onsubmit=e=>{e.preventDefault();if(!form.reportValidity())return;
     const body={title:title.value,description:desc.value,startsAt:start.value,capacity:Number(cap.value),frequency:freq.value,count:freq.value==='none'?1:Number(count.value),notifyMinutes:Number(notice.value),groupNoticeConsent:notice.value==='0'||consent.input.checked,
       ...(item?{revision:item.revision,resetConsent:reset.input.checked}:{requestId})};
     if(item)mutate('/agenda/events/'+encodeURIComponent(item.code),'PATCH',body,'Evento atualizado. Nenhum lembrete anterior será enviado.');
     else mutate('/agenda/events','POST',body,'Evento criado.');
   };return form;
 }
 function pollForm(mutate,close){
   const form=formGrid(),question=input('text','',{required:true,maxlength:255,placeholder:'Qual horário preferem?'}),opts=el('textarea','','gp-textarea');opts.placeholder='Uma opção por linha. Vazio: Sim, Não e Talvez.';opts.maxLength=1250;
   const multi=check('Permitir múltiplas escolhas.'),consent=check('Confirmo a publicação da enquete no grupo selecionado.');consent.input.required=true;
   form.append(field('Pergunta',question),field('Opções (até 12)',opts),multi.el,consent.el);
   const buttons=actions();buttons.append(btn('Publicar enquete',()=>form.requestSubmit()),btn('Cancelar',close,{secondary:true}));form.append(buttons);const requestId=crypto.randomUUID();
   form.onsubmit=e=>{e.preventDefault();if(form.reportValidity())mutate('/agenda/polls','POST',{question:question.value,options:opts.value.split(/\n/u).map(s=>s.trim()).filter(Boolean),multi:multi.input.checked,consent:consent.input.checked,requestId},'Enquete publicada.');};
   return form;
 }
 function renderGroup(data,mutate){
   const nodes=[],can=data.canConfigure&&data.plan==='full',eventCard=card('Próximos eventos','Organize encontros, controle capacidade e confirme presença. Horários de Brasília.'),pollCard=card('Enquetes','A contagem registra os votos recebidos pelo Tico durante 24 horas. O fechamento não bloqueia o voto nativo no WhatsApp.');
   const summary=el('div','','agenda-summary');
   for(const [title,num] of [['Eventos ativos',(data.events||[]).filter(i=>i.status==='active').length],['Presenças confirmadas',(data.events||[]).reduce((n,i)=>n+i.yes,0)],['Enquetes abertas',(data.polls||[]).filter(i=>i.status==='open').length]]){
     const stat=el('div','','agenda-summary-item');stat.append(el('span',title),el('strong',String(num)));summary.append(stat);
   }
   nodes.push(summary);
   if(!can)nodes.push(card('Consulta disponível','Para criar ou editar eventos e publicar enquetes, é necessário acesso completo e ser administrador do grupo.'));
   const eventEditor=el('div','','agenda-editor'),pollEditor=el('div','','agenda-editor');
   if(can){eventCard.append(btn('Novo evento',()=>{eventEditor.replaceChildren(eventForm(null,mutate,()=>eventEditor.replaceChildren()));eventEditor.querySelector('input')?.focus();}));pollCard.append(btn('Nova enquete',()=>{pollEditor.replaceChildren(pollForm(mutate,()=>pollEditor.replaceChildren()));pollEditor.querySelector('input')?.focus();}));}
   eventCard.append(eventEditor);pollCard.append(pollEditor);
   if(!data.events?.length)eventCard.append(el('p','Nenhum evento agendado para este grupo.','gp-note'));
   for(const item of data.events||[]){
     const row=el('article','','agenda-event');const header=el('div','','agenda-event-head'),left=el('div');
     left.append(el('span',date(item.startsAt)+' · Brasília','agenda-eyebrow'),el('h4',item.title),el('p',item.description||'Sem descrição.'));
     header.append(left,badge(labels[item.status]||item.status));row.append(header);
     const meta=el('div','','agenda-meta');meta.append(badge('Código '+item.code),badge(cycles[item.recurrence]||cycles.none),badge(item.yes+'/'+item.capacity+' confirmados'),badge(item.waiting+' em espera'),badge(item.no+' ausências'));
     if(item.mine)meta.append(badge(labels[item.mine]||item.mine,'agenda-own')); row.append(meta);
     const bar=actions(),notify=check('Receber lembrete privado 30 min antes.',item.notify);
     if(item.status==='active'){
       row.append(notify.el);bar.append(btn(item.mine==='yes'?'Atualizar confirmação':'Confirmar presença',()=>mutate('/agenda/events/'+item.code+'/rsvp','POST',{response:'yes',notify:notify.input.checked,occurrence:item.occurrence},'Resposta atualizada.')));
       bar.append(btn('Não vou',()=>mutate('/agenda/events/'+item.code+'/rsvp','POST',{response:'no',notify:false,occurrence:item.occurrence},'Ausência registrada.'),{secondary:true}));
       if(item.mine)bar.append(btn('Retirar resposta',()=>mutate('/agenda/events/'+item.code+'/rsvp','POST',{response:'withdraw',notify:false,occurrence:item.occurrence},'Resposta retirada.'),{secondary:true}));
       if(can)bar.append(btn('Editar',()=>{eventEditor.replaceChildren(eventForm(item,mutate,()=>eventEditor.replaceChildren()));eventEditor.scrollIntoView({block:'start'});},{secondary:true}));
       if(data.canConfigure)bar.append(btn('Cancelar evento',()=>{if(confirm('Cancelar o evento e as futuras repetições?'))mutate('/agenda/events/'+item.code,'DELETE',undefined,'Evento cancelado.');},{danger:true}));
     }
     row.append(bar);eventCard.append(row);
   }
   if(!data.polls?.length)pollCard.append(el('p','Nenhuma enquete acompanhada neste grupo.','gp-note'));
   for(const item of data.polls||[]){
     const row=el('article','','agenda-event'),header=el('div','','agenda-event-head'),left=el('div');
     left.append(el('span','Código '+item.code,'agenda-eyebrow'),el('h4',item.question),el('p',item.participants+' votante(s) · Até '+date(item.closeAt)));
     header.append(left,badge(labels[item.status]||item.status));row.append(header);
     const max=Math.max(1,...item.counts),bars=el('div','','agenda-bars');
     for(const [i,name] of item.options.entries()){
        const count=item.counts[i]||0,line=el('div','','agenda-bar-row'),caption=el('div','','agenda-bar-label');caption.append(el('span',name),el('strong',String(count)));const track=el('div','','agenda-bar-track'),fill=el('span');fill.style.width=Math.round(count/max*100)+'%';track.append(fill);line.append(caption,track);bars.append(line);
     }row.append(bars);
     if(data.canConfigure&&item.status!=='closed')row.append(btn('Encerrar contagem',()=>{if(confirm('O Tico deixará de registrar votos. A enquete nativa poderá continuar recebendo escolhas. Encerrar?'))mutate('/agenda/polls/'+item.code+'/close','POST',{},'Contagem encerrada.');},{danger:true}));
     pollCard.append(row);
   }
   nodes.push(eventCard,pollCard);return nodes;
 }
 window.TicoAgendaUI=Object.freeze({date,localInput,labels,cycles,el,btn,field,input,select,check,card,actions,formGrid,badge,renderGroup});
})();

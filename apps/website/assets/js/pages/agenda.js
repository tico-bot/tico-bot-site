'use strict';
(()=>{
 const $=id=>document.getElementById(id),api=window.TicoMemberApi,{date,localInput,labels,cycles,el,btn,field,input,check,actions,badge}=window.TicoAgendaUI;
 const form=$('agenda-create'),list=$('agenda-list'),status=$('agenda-status'),summary=$('agenda-summary');
 let sequence=0,controller=null,busy=false,requestId=crypto.randomUUID(),session=sessionStorage.getItem('piro_jwt');
 function say(text,state=''){status.textContent=text;status.dataset.state=state;}
 function setBusy(value){busy=value;for(const x of [ ...form.elements,$('agenda-refresh'),$('agenda-history'),...list.querySelectorAll('button,input,select')]){if(value&&!x.disabled){x.disabled=true;x.dataset.agendaBusy='1';}else if(!value&&x.dataset.agendaBusy){delete x.dataset.agendaBusy;x.disabled=false;}}}
 function sync(){const enabled=$('agenda-repeat').value!=='none';$('agenda-count-field').hidden=!enabled;$('agenda-count').disabled=!enabled;}
 async function mutate(path,method,body,message){
   if(busy)return false;setBusy(true);say('Salvando…');
   try{await api.request(path,{method,body});if(sessionStorage.getItem('piro_jwt')!==session)return false;await load();say(message,'success');return true;}
   catch(error){say(error.message||'Não foi possível concluir.','error');return false;}
   finally{setBusy(false);}
 }
 function render(items){
   list.replaceChildren();summary.replaceChildren();
   const pending=items.filter(i=>['pending','claimed','sending'].includes(i.status));
   for(const [key,val] of [['Agendados',pending.length],['Recorrentes',pending.filter(i=>i.recurrence!=='none').length],['No privado','Grátis']]){
     const item=el('div','','agenda-summary-item');item.append(el('span',key),el('strong',String(val)));summary.append(item);
   }
   if(!items.length){list.append(el('p','Nenhum lembrete nesta seleção.','gp-note'));return;}
   for(const item of items){
     const row=el('article','','agenda-event'),head=el('div','','agenda-event-head'),left=el('div');left.append(el('span',date(item.when)+' · Brasília','agenda-eyebrow'),el('h4',item.text));head.append(left,badge(labels[item.status]||item.status));row.append(head);
     const meta=el('div','','agenda-meta');meta.append(badge('#'+item.code),badge(cycles[item.recurrence]||cycles.none));if(item.recurrence!=='none')meta.append(badge(item.remaining+' restantes'));row.append(meta);
     if(item.error)row.append(el('p',item.error));
     if(['pending','claimed'].includes(item.status)){
       const bar=actions(),editor=el('div','','agenda-editor');
       if(item.status==='pending')bar.append(btn('Remarcar',()=>{
         const newTime=input('datetime-local',localInput(item.when),{required:true}),consent=check('Autorizo o envio no novo horário.');
         const f=el('form','','agenda-form');consent.input.required=true;const save=btn('Salvar horário',()=>f.requestSubmit());f.append(field('Novo horário de Brasília',newTime),consent.el,save,btn('Fechar',()=>editor.replaceChildren(),{secondary:true}));
         f.onsubmit=e=>{e.preventDefault();if(f.reportValidity())mutate('/agenda/reminders/'+item.id,'PATCH',{when:newTime.value,consent:consent.input.checked},'Lembrete remarcado.');};editor.replaceChildren(f);
       },{secondary:true}));
       bar.append(btn('Cancelar lembrete',()=>{if(confirm('Cancelar o lembrete e as futuras repetições?'))mutate('/agenda/reminders/'+item.id,'DELETE',undefined,'Lembrete cancelado.');},{danger:true}));row.append(bar,editor);
     }list.append(row);
   }
 }
 async function load(){
   controller?.abort();controller=new AbortController();const n=++sequence;say('Carregando lembretes…');
   try{const data=await api.request('/agenda/reminders'+($('agenda-history').checked?'?history=1':''),{signal:controller.signal});if(n!==sequence)return;render(data.items||[]);say('');}
   catch(error){if(n===sequence&&error.name!=='AbortError'){list.replaceChildren();say(error.message,'error');}}
 }
 $('agenda-when').value=localInput(Date.now()+3600000);$('agenda-repeat').onchange=sync;sync();
 form.addEventListener('input',()=>{if(!busy)requestId=crypto.randomUUID();});
 form.onsubmit=async e=>{e.preventDefault();if(busy||!form.reportValidity())return;
   if(await mutate('/agenda/reminders','POST',{text:$('agenda-text').value,when:$('agenda-when').value,frequency:$('agenda-repeat').value,count:Number($('agenda-count').value),consent:$('agenda-consent').checked,requestId},'Lembrete agendado.')){form.reset();$('agenda-when').value=localInput(Date.now()+3600000);sync();requestId=crypto.randomUUID();}
 };
 $('agenda-refresh').onclick=load;$('agenda-history').onchange=load;
 window.addEventListener('tico-auth-state-change',()=>{if(sessionStorage.getItem('piro_jwt')!==session){controller?.abort();sequence++;list.replaceChildren();summary.replaceChildren();form.reset();say('Sessão alterada. Entre novamente.','error');}});
 window.addEventListener('pagehide',()=>controller?.abort());if(api)load();else say('A agenda está temporariamente indisponível.','error');
})();

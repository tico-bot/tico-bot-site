'use strict';
(()=>{
  const root=document.getElementById('sticker-review-admin');if(!root)return;
  let headers,sequence=0,page=1,items=[],urls=[];
  const make=(tag,text='',cls='')=>{const e=document.createElement(tag);e.textContent=text;e.className=cls;return e;};
  const status=make('p','','gallery-status');status.setAttribute('role','status');
  const tools=make('div','','gallery-filters'),list=make('div','','gallery-grid'),pagination=make('div','','gallery-pagination');
  const filter=make('select');filter.dataset.nativeSelect='';for(const [v,label] of [['','Aguardando revisão'],['pending','Novas solicitações'],['reported','Denunciadas'],['published','Publicadas'],['rejected','Não aprovadas']])filter.add(new Option(label,v));
  const label=make('label','Situação','gallery-field');label.append(filter);tools.append(label);
  const btn=(parent,text,fn,cls='')=>{const b=make('button',text,'tico-ui-button '+cls);b.type='button';b.onclick=fn;parent.append(b);return b;};
  btn(tools,'Atualizar',()=>load());const prev=btn(pagination,'Anterior',()=>{page--;load();});const pageLabel=make('span');pagination.append(pageLabel);const next=btn(pagination,'Próxima',()=>{page++;load();});
  root.append(tools,status,list,pagination);pagination.hidden=true;
  function say(text,kind=''){status.textContent=text;status.dataset.kind=kind;}
  function dispose(){urls.forEach(url=>URL.revokeObjectURL(url));urls=[];}
  const route=id=>'/'+encodeURIComponent(id);
  async function request(path,body){
    const authHeaders=headers();const token=sessionStorage.getItem('piro_admin_token');if(!token)throw new Error('Sessão administrativa encerrada.');const result=await fetch(window.TICO_API_BASE+'/admin/stickers'+path,{method:body?'POST':'GET',headers:authHeaders,cache:'no-store',redirect:'error',signal:AbortSignal.timeout(15000),...(body?{body:JSON.stringify(body)}:{})});
    const data=await result.json().catch(()=>({}));if(sessionStorage.getItem('piro_admin_token')!==token)throw new DOMException('Sessão alterada.','AbortError');if(!result.ok)throw new Error(data.error||'Falha na revisão.');return data;
  }
  const reasons={rights:'Direitos autorais',privacy:'Privacidade',abuse:'Conteúdo impróprio',other:'Outro motivo'};
  async function load(){
    const run=++sequence;dispose();list.replaceChildren();say('Carregando fila de revisão…');pagination.hidden=true;
    try{
      const data=await request('?'+new URLSearchParams({status:filter.value,page}));if(run!==sequence)return;items=data.items||[];
      for(const item of items){
        const card=make('article','','gallery-review-card'),art=make('div','','gallery-art'),info=make('div','','gallery-card-body');
        art.append(make('span','Prévia sob demanda'));info.append(make('strong',item.name,'gallery-card-name'),make('p','@'+(item.author||'criador')+' · '+(item.category||'Sem categoria')+(item.sound?' · Com áudio':'')+' · '+(reasons[item.reviewReason]||item.reviewReason||item.visibility)));
        const controls=make('div','','gallery-review-actions');info.append(controls);card.append(art,info);list.append(card);
        let loaded=false,working=false;
        const review=btn(controls,'Ver mídia',async()=>{
          if(working)return;working=true;review.disabled=true;
          try{
            const data=await request(route(item.id)+'/media');if(run!==sequence)return;
            const decode=media=>URL.createObjectURL(new Blob([Uint8Array.from(atob(media.base64),c=>c.charCodeAt(0))],{type:media.mime}));
            const image=new Image();const url=decode(data.sticker);urls.push(url);image.src=url;image.alt='Figurinha em revisão';art.replaceChildren(image);
            if(data.audio){const audio=make('audio');audio.controls=true;audio.preload='none';const sound=decode(data.audio);urls.push(sound);audio.src=sound;info.insertBefore(audio,controls);}
            loaded=true;review.textContent='Mídia carregada';for(const b of controls.querySelectorAll('[data-review]'))b.disabled=false;
          }catch(e){say(e.message,'error');review.disabled=false;}finally{working=false;}
        });
        async function decide(decision){
          if(!loaded||working)return;let reason='';
          if(decision==='published'){if(!confirm('Aprovar esta figurinha para a comunidade?'))return;}
          else{reason=prompt('Motivo da não aprovação (até 160 caracteres):','Conteúdo não aprovado.');if(reason===null)return;reason=reason.trim().slice(0,160);if(!reason)return;}
          working=true;for(const b of controls.querySelectorAll('button'))b.disabled=true;
          try{await request(route(item.id)+'/review',{decision,expected:item.visibility,reason,revision:item.updatedAt});if(run!==sequence)return;say('Revisão registrada.','success');load();}
          catch(e){say(e.message,'error');for(const b of controls.querySelectorAll('[data-review]'))b.disabled=false;}finally{working=false;}
        }
        if(['pending','reported'].includes(item.visibility)){const b=btn(controls,'Aprovar',()=>decide('published'),'tico-ui-button--primary');b.dataset.review='1';b.disabled=true;}
        if(['pending','reported','published'].includes(item.visibility)){const b=btn(controls,item.visibility==='published'?'Retirar publicação':'Não aprovar',()=>decide('rejected'),'gallery-danger');b.dataset.review='1';b.disabled=true;}
      }
      say(items.length?'Abra a mídia antes de decidir. '+data.total+' resultado(s).':'Nenhuma figurinha nesta fila.');
      const pages=Math.max(1,Math.ceil(data.total/data.pageSize));if(page>pages){page=pages;return load();}pagination.hidden=pages<=1;pageLabel.textContent='Página '+page+' de '+pages;prev.disabled=page===1;next.disabled=page>=pages;
    }catch(e){if(run===sequence)say(e.message,'error');}
  }
  filter.onchange=()=>{page=1;load();};
  window.abrirGaleriaAdmin=fn=>{headers=fn;page=1;load();};
  window.addEventListener('tico-admin-session-changed',()=>{if(!sessionStorage.getItem('piro_admin_token')){sequence++;dispose();items=[];list.replaceChildren();say('Sessão encerrada.');}});
  window.addEventListener('pagehide',dispose);
})();

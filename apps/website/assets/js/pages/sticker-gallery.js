'use strict';
(()=>{
  const $=id=>document.getElementById(id),api=window.TicoMemberApi;
  const grid=$('gallery-grid'),dialog=$('gallery-dialog'),detailActions=$('gallery-detail-actions');
  const tabs={mine:['Minhas figurinhas','Criações guardadas por você.'],favorites:['Favoritas','Seus atalhos para criações que você gosta.'],public:['Galeria comunitária','Figurinhas compartilhadas voluntariamente e aprovadas.'],group:['Pacotes de grupo','Figurinhas em comum com a comunidade que administra.']};
  const reasons={rights:'Direitos autorais',privacy:'Privacidade',abuse:'Conteúdo impróprio',other:'Outro motivo'};
  const labels={private:'Privada',pending:'Em revisão',published:'Publicada',reported:'Em nova revisão',rejected:'Não aprovada',group:'Grupo'};
  const state={tab:'mine',page:1,total:0,pageSize:12,seq:0,controller:null,detailSeq:0,detail:null,detailGroup:null,detailUrls:[],urls:[],observer:null,groups:[],busy:false,timer:null,token:sessionStorage.getItem('piro_jwt')};
  const node=(tag,text='',cls='')=>{const e=document.createElement(tag);e.className=cls;if(text)e.textContent=text;return e;};
  const say=(text,kind='',target=$('gallery-status'))=>{target.textContent=kind==='error'?window.TicoPublicErrorMessage(text):text;target.dataset.kind=kind;};
  const detailSay=(text,kind='')=>say(text,kind,$('gallery-detail-status'));
  function groupId(){return state.tab==='group'?$('gallery-group').value:'';}
  function suffix(group=''){return group?'?groupId='+encodeURIComponent(group):'';}
  const urlFor=(id,tail='',group='')=>'/gallery/'+encodeURIComponent(id)+tail+suffix(group);
  function blobUrl(media){if(!media?.base64)return null;return URL.createObjectURL(new Blob([Uint8Array.from(atob(media.base64),ch=>ch.charCodeAt(0))],{type:media.mime}));}
  function revoke(urls){urls.forEach(url=>URL.revokeObjectURL(url));urls.length=0;}
  function clearGrid(){state.observer?.disconnect();state.observer=null;revoke(state.urls);grid.replaceChildren();}
  function button(parent,text,fn,cls=''){const el=node('button',text,'tico-ui-button '+cls);el.type='button';el.addEventListener('click',fn);parent.append(el);return el;}
  function empty(text,create=false){const e=node('div',text,'gallery-empty');if(create){const a=node('a','Criar no Tico Studio','tico-ui-button tico-ui-button--primary');a.href='studio.html';e.append(document.createElement('br'),a);}grid.append(e);}
  function groupCanEdit(id){return state.groups.some(g=>g.id===id&&g.canConfigure);}
  const selected=new Set();
  let selecting=false,organizing=false,groupRequest=null;
  function updateSelection(){
    $('gallery-apply').textContent='Organizar ('+selected.size+')';
    $('gallery-unfile').disabled=$('gallery-apply').disabled=organizing||!selected.size;
  }
  function selectMode(enabled){
    selected.clear();selecting=enabled;updateSelection();
    $('gallery-select').setAttribute('aria-pressed',String(enabled));
    $('gallery-select').textContent=enabled?'Cancelar seleção':'Selecionar';
    $('gallery-move').hidden=!enabled;
    $('gallery-move').reset();
    for(const card of grid.querySelectorAll('button')){
      if(enabled)card.setAttribute('aria-pressed','false');else card.removeAttribute('aria-pressed');
    }
    if(enabled)say('Marque as figurinhas desta página e escolha a coleção.');
  }
  $('gallery-select').onclick=()=>selectMode(!selecting);
  async function organize(collection){
    if(organizing||!selected.size||!selecting)return;
    const group=groupId(),seq=state.seq;
    organizing=true;updateSelection();
    try{
      await api.request('/gallery/collection',{method:'PUT',body:{ids:[...selected],collection,...(group?{groupId:group}:{})}});
      if(seq!==state.seq)return;
      await load();
    }catch(error){if(seq===state.seq)say(error.message,'error');}
    finally{organizing=false;updateSelection();}
  }
  $('gallery-move').onsubmit=e=>{e.preventDefault();const name=$('gallery-target').value.trim();if(name)organize(name);};
  $('gallery-unfile').onclick=()=>organize('');
  function resetCollections(){
    $('gallery-collection').replaceChildren(new Option('Todas as coleções',''));
    $('gallery-options').replaceChildren();
  }
  const thumbnails=new WeakMap();
  async function thumb(item,art,seq,group,signal){
    try{const media=await api.request(urlFor(item.id,'/media',group)+(group?'&':'?')+'visual=1',{signal});if(seq!==state.seq)return;const url=blobUrl(media.sticker);if(!url)return;state.urls.push(url);thumbnails.set(item,url);const image=node('img');image.src=url;image.alt='';art.replaceChildren(image);}
    catch(error){if(seq===state.seq&&error.name!=='AbortError')art.replaceChildren(node('span','Prévia indisponível'));}
  }
  function render(items,seq,group,signal){
    const cards=new Map();
    state.observer=typeof IntersectionObserver==='function'?new IntersectionObserver(entries=>{
      for(const entry of entries)if(entry.isIntersecting){state.observer?.unobserve(entry.target);const data=cards.get(entry.target);if(data)thumb(data.item,data.art,seq,group,signal);}
    },{rootMargin:'120px'}):null;
    for(const item of items){
      const card=node('button','','gallery-card');card.type='button';card.setAttribute('aria-label','Abrir '+item.name);
      const art=node('div','','gallery-art');art.append(node('span','Carregando…'));card.append(art);
      const body=node('div','','gallery-card-body'),info=node('div','','gallery-card-info');
      body.append(node('strong',item.name,'gallery-card-name'));
      if(item.category)info.append(node('span',item.category,'gallery-tag'));
      if(item.animated)info.append(node('span','Animada','gallery-tag'));
      if(item.collection)info.append(node('span','▤ '+item.collection,'gallery-tag'));
      if(item.sound)info.append(node('span','🔊 Com áudio','gallery-tag'));
      if(item.favorite)info.append(node('span','★ Favorita','gallery-tag'));
      if(item.own&&item.visibility!=='private')info.append(node('span',labels[item.visibility]||'Privada','gallery-tag'));
      info.append(node('span',Number(item.uses||0).toLocaleString('pt-BR')+(Number(item.uses)===1?' uso':' usos')));body.append(info);card.append(body);
      card.addEventListener('click',()=>{
        if(!selecting)return openDetail(item,group);
        if(organizing)return;
        if(selected.has(item.id))selected.delete(item.id);else selected.add(item.id);
        card.setAttribute('aria-pressed',String(selected.has(item.id)));updateSelection();
      });grid.append(card);cards.set(card,{item,art});
      if(state.observer)state.observer.observe(card);else thumb(item,art,seq,group,signal);
    }
  }
  async function load(){
    clearTimeout(state.timer);state.controller?.abort();state.controller=new AbortController();const signal=state.controller.signal,seq=++state.seq,group=groupId();
    selectMode(false);$('gallery-organizer').hidden=true;
    clearGrid();$('gallery-pagination').hidden=true;
    if(state.tab==='group'&&!group){say('Selecione um grupo para consultar o pacote.');empty('Escolha um grupo administrado por você.');$('gallery-total').textContent='— figurinhas';return;}
    say('Carregando figurinhas…');
    const q=new URLSearchParams({tab:state.tab,page:state.page,sort:$('gallery-sort').value});
    if((state.tab==='mine'||group)&&$('gallery-collection').value)q.set('collection',$('gallery-collection').value);
    if(group)q.set('groupId',group);
    for(const [k,id] of [['q','gallery-search'],['category','gallery-category'],['sound','gallery-sound'],['type','gallery-type']]){const value=$(id).value.trim();if(value)q.set(k,value);}
    try{
      const data=await api.request('/gallery?'+q,{signal});if(seq!==state.seq)return;
      if(state.tab==='mine'||group){
        const current=q.get('collection')||'';
        resetCollections();
        for(const name of data.collections||[]){
          $('gallery-collection').add(new Option(name,name,false,name===current));
          $('gallery-options').append(new Option(name,name));
        }
        if(current&&!$('gallery-collection').value)return load();
        $('gallery-organizer').hidden=false;
        $('gallery-select').hidden=!(state.tab==='mine'||groupCanEdit(group))||!data.items?.length;
      }
      state.total=data.total;state.pageSize=data.pageSize;
      $('gallery-total').textContent=Number(data.total||0).toLocaleString('pt-BR')+(Number(data.total)===1?' figurinha':' figurinhas');
      if(!data.items?.length&&state.page>1&&data.total>0){state.page=Math.ceil(data.total/state.pageSize);return load();}
      if(!data.items?.length){say('Nenhuma figurinha encontrada.');empty(state.tab==='mine'&&!['q','type','sound','category','collection'].some(key=>q.has(key))?'Seu acervo ainda está vazio.':'Não encontramos resultados nesta seleção.',state.tab==='mine');}
      else{say('Selecione uma figurinha para visualizar e usar.');render(data.items,seq,group,signal);}
      const pages=Math.max(1,Math.ceil(state.total/state.pageSize));$('gallery-pagination').hidden=pages<=1;
      $('gallery-page').textContent='Página '+state.page+' de '+pages;
      $('gallery-prev').disabled=state.page===1;$('gallery-next').disabled=state.page>=pages;
    }catch(error){if(seq!==state.seq)return;say(error.message||'Não consegui carregar o acervo.','error');button(grid,'Tentar novamente',()=>load());}
  }
  async function selectTab(tab){
    clearTimeout(state.timer);state.controller?.abort();++state.seq;clearGrid();selectMode(false);resetCollections();
    $('gallery-organizer').hidden=true;$('gallery-pagination').hidden=true;
    state.tab=tab;state.page=1;
    for(const b of document.querySelectorAll('[data-tab]')){b.setAttribute('aria-selected',String(b.dataset.tab===tab));b.tabIndex=b.dataset.tab===tab?0:-1;}
    $('gallery-content').setAttribute('aria-labelledby','tab-'+tab);$('gallery-title').textContent=tabs[tab][0];$('gallery-subtitle').textContent=tabs[tab][1];$('gallery-group-field').hidden=tab!=='group';
    if(tab==='group'&&!state.groups.length){
      $('gallery-group').disabled=true;
      try{
        const request=groupRequest??=window.TicoGroupPanelApi.request('/groups');
        const result=await request;if(request!==groupRequest||state.tab!=='group')return;
        state.groups=result.groups||[];$('gallery-group').replaceChildren(new Option('Selecione um grupo',''),...state.groups.map(g=>new Option(g.name,g.id)));}
      catch(error){groupRequest=null;if(state.tab==='group')say(error.message,'error');}
      finally{$('gallery-group').disabled=false;}
    }
    if(state.tab===tab)load();
  }
  function clearDetail(){
    ++state.detailSeq;state.detail=null;state.detailGroup=null;state.busy=false;revoke(state.detailUrls);
    $('gallery-detail-image').removeAttribute('src');$('gallery-detail-image').hidden=true;
    $('gallery-detail-audio').pause();$('gallery-detail-audio').removeAttribute('src');$('gallery-detail-audio').hidden=true;
    detailActions.replaceChildren();for(const form of [$('gallery-edit'),$('gallery-report')]){form.hidden=true;form.reset();for(const el of form.querySelectorAll('input,select,button'))el.disabled=false;}detailSay('');
  }
  async function perform(path,method,body,message,{close=false,refresh=true}={}){
    if(state.busy||!state.detail)return;const seq=state.detailSeq,item=state.detail,group=state.detailGroup;
    state.busy=true;const controls=[...dialog.querySelectorAll('button:not(:disabled):not(#gallery-close),input:not(:disabled),select:not(:disabled)')];controls.forEach(el=>el.disabled=true);detailSay('Processando…');
    try{
      await api.request(path,{method,body,timeoutMs:45000});if(seq!==state.detailSeq)return;
      if(close){state.refreshOnClose=false;dialog.close();say(message,'success');await load();}
      else{detailSay(message,'success');if(refresh){if(dialog.open)state.refreshOnClose=true;else load();}}
      return true;
    }catch(error){if(seq===state.detailSeq)detailSay(error.message||'Falha na operação.','error');return false;}
    finally{if(seq===state.detailSeq){state.busy=false;controls.forEach(el=>el.disabled=false);}}
  }
  async function openDetail(item,group){
    clearDetail();state.detail={...item};state.detailGroup=group;const seq=state.detailSeq;
    $('gallery-detail-name').textContent=item.name;
    $('gallery-detail-meta').textContent=[item.category||'Sem categoria',item.sound?'Com áudio':'Sem áudio',item.duration?item.duration.toFixed(1)+' s':'',Number(item.uses||0)+' usos',labels[item.visibility],item.author?'Por @'+item.author:''].filter(Boolean).join(' · ');
    $('gallery-detail-review').hidden=!item.reviewReason;$('gallery-detail-review').textContent=item.reviewReason?'Revisão: '+(reasons[item.reviewReason]||item.reviewReason):'';
    $('gallery-tags').value=(item.tags||[]).join(', ');
    if(item.tags?.length)$('gallery-detail-meta').textContent+=' · '+item.tags.map(tag=>'#'+tag).join(' ');
    $('gallery-edit-name').value=item.name;$('gallery-edit-category').value=item.category||'';
    const editAllowed=item.own||(group&&item.visibility==='group'&&groupCanEdit(group));
    if(!group||groupCanEdit(group))button(detailActions,group?'Enviar ao grupo':'Receber no privado',async()=>{
      if(!confirm(group?'Enviar esta figurinha ao grupo selecionado?':'Enviar para sua conversa privada com o Tico?'))return;
      if(await perform(urlFor(item.id,'/send'),'POST',{requestId:crypto.randomUUID(),...(group?{groupId:group}:{})},'Figurinha enviada ao WhatsApp.')){item.uses++; }
    },'tico-ui-button--primary');
    if(!group){
      const fav=button(detailActions,item.favorite?'★ Remover favorito':'☆ Favoritar',async()=>{
        const enabled=fav.getAttribute('aria-pressed')!=='true';
        if(await perform(urlFor(item.id,'/favorite'),'PUT',{enabled},enabled?'Adicionada aos favoritos.':'Removida dos favoritos.')){fav.setAttribute('aria-pressed',String(enabled));fav.textContent=enabled?'★ Remover favorito':'☆ Favoritar';}
      });fav.setAttribute('aria-pressed',String(item.favorite));
    }
    if(item.visibility==='published')button(detailActions,'Copiar código',async()=>{try{await navigator.clipboard.writeText(item.id);detailSay('Código copiado.','success');}catch{detailSay('Código da figurinha: '+item.id);}});
    if(editAllowed){button(detailActions,'Editar nome e categoria',()=>{$('gallery-edit').hidden=!$('gallery-edit').hidden;});
      button(detailActions,'Remover',()=>{if(confirm('Remover esta figurinha do acervo?'))perform(urlFor(item.id,'',group),'DELETE',undefined,'Figurinha removida.',{close:true});},'gallery-danger');}
    if(item.own){
      if(['private','rejected'].includes(item.visibility))button(detailActions,'Enviar para publicação',()=>{
        if(confirm('Você possui os direitos sobre toda a mídia e autoriza a exibição pública para os membros do Tico? A publicação será revisada antes de ficar visível.'))perform(urlFor(item.id,'/publish'),'POST',{enabled:true,rights:true},'Enviada para revisão.',{close:true});
      });
      else button(detailActions,'Tornar privada',()=>{if(confirm('Retirar esta figurinha da exposição comunitária e da revisão?'))perform(urlFor(item.id,'/publish'),'POST',{enabled:false},'Figurinha privada novamente.',{close:true});});
    }else if(item.visibility==='published')button(detailActions,'Denunciar',()=>{$('gallery-report').hidden=!$('gallery-report').hidden;},'gallery-danger');
    dialog.showModal();detailSay('Carregando prévia…');
    try{
      const existing=thumbnails.get(item);
      if(existing&&!item.sound){
        $('gallery-detail-image').src=existing;$('gallery-detail-image').hidden=false;detailSay('');return;
      }
      const data=await api.request(urlFor(item.id,'/media',group));if(seq!==state.detailSeq)return;
      const image=blobUrl(data.sticker);if(image){state.detailUrls.push(image);$('gallery-detail-image').src=image;$('gallery-detail-image').hidden=false;}
      const audio=blobUrl(data.audio);if(audio){state.detailUrls.push(audio);$('gallery-detail-audio').src=audio;$('gallery-detail-audio').hidden=false;}
      detailSay('');
    }catch(error){if(seq===state.detailSeq)detailSay(error.message,'error');}
  }
  $('gallery-edit').addEventListener('submit',e=>{e.preventDefault();const item=state.detail,group=state.detailGroup;if(!item)return; if(item.own&&item.visibility!=='private'&&!confirm('Editar os dados tornará a figurinha privada novamente. Continuar?'))return;
    perform(urlFor(item.id),'PATCH',{name:$('gallery-edit-name').value,category:$('gallery-edit-category').value,tags:$('gallery-tags').value.split(',').map(tag=>tag.trim()).filter(Boolean),...(group?{groupId:group}:{})},'Figurinha atualizada.',{close:true});});
  $('gallery-report').addEventListener('submit',e=>{e.preventDefault();if(!state.detail||!confirm('Enviar esta denúncia para análise?'))return;perform(urlFor(state.detail.id,'/report'),'POST',{reason:$('gallery-report-reason').value},'Denúncia enviada para revisão.',{close:true});});
  $('gallery-close').addEventListener('click',()=>dialog.close());dialog.addEventListener('close',()=>{if(!dialog.open){clearDetail();if(state.refreshOnClose){state.refreshOnClose=false;load();}}});
  for(const b of document.querySelectorAll('[data-tab]')){b.addEventListener('click',()=>selectTab(b.dataset.tab));b.addEventListener('keydown',e=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();const keys=Object.keys(tabs),i=keys.indexOf(b.dataset.tab),next=e.key==='Home'?0:e.key==='End'?keys.length-1:(i+(e.key==='ArrowRight'?1:-1)+keys.length)%keys.length;$('tab-'+keys[next]).focus();selectTab(keys[next]);});}
  $('gallery-filters').addEventListener('submit',e=>{e.preventDefault();state.page=1;load();});
  for(const id of ['gallery-search','gallery-category'])$(id).addEventListener('input',()=>{clearTimeout(state.timer);state.page=1;state.timer=setTimeout(load,350);});
  for(const id of ['gallery-sound','gallery-type','gallery-sort','gallery-group','gallery-collection'])$(id).addEventListener('change',()=>{if(id==='gallery-group')resetCollections();state.page=1;load();});
  $('gallery-prev').onclick=()=>{state.page--;load();};$('gallery-next').onclick=()=>{state.page++;load();};
  window.addEventListener('tico-auth-state-change',()=>{if(sessionStorage.getItem('piro_jwt')!==state.token){
    state.refreshOnClose=false;state.token=sessionStorage.getItem('piro_jwt');clearTimeout(state.timer);groupRequest=null;state.groups=[];
    $('gallery-group').replaceChildren(new Option('Selecione um grupo',''));
    $('gallery-filters').reset();selectMode(false);resetCollections();
    $('gallery-organizer').hidden=true;$('gallery-pagination').hidden=true;$('gallery-total').textContent='';
    for(const id of ['gallery-detail-name','gallery-detail-meta','gallery-detail-review'])$(id).textContent='';
    state.controller?.abort();++state.seq;clearGrid();if(dialog.open)dialog.close();clearDetail();if(state.token)return selectTab('mine');say('Sessão alterada. Entre novamente.','error');}});
  window.addEventListener('pagehide',()=>{state.controller?.abort();clearGrid();clearDetail();});
  window.addEventListener('pageshow',e=>{if(e.persisted)location.reload();});
  if(api)selectTab('mine');else say('A galeria está temporariamente indisponível.','error');
})();

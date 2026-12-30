'use strict';
(() => {
  const $=id=>document.getElementById(id);
  const form=$('studio-form'), status=$('studio-status');
  const modes={silent:10,sa:10,sa15:15,sa20:20,sa25:25};
  const FILE_LIMIT=8*1024*1024,AUDIO_LIMIT=5*1024*1024;
  const state={visual:null,audio:null,visualUrl:null,audioUrl:null,previewUrls:[],visualDuration:null,audioDuration:null,animated:false,result:null,busy:false,sending:false,generation:0,controller:null,expiryTimer:null,token:sessionStorage.getItem('piro_jwt')};
  const api=window.TicoMemberApi;
  let original=null,originalUrl=null,groupsRequest=null,groupsUntil=0;
  function groups(){
    if(!groupsRequest||Date.now()>groupsUntil){
      groupsUntil=Date.now()+60000;
      const request=window.TicoGroupPanelApi.request('/groups').catch(error=>{
        if(request===groupsRequest)groupsRequest=null;
        throw error;
      });
      groupsRequest=request;
    }
    return groupsRequest;
  }
  function say(text,kind=''){status.textContent=kind==='error'?window.TicoPublicErrorMessage(text):text;status.dataset.kind=kind;}
  function revoke(url){if(url)URL.revokeObjectURL(url);}
  function toObjectURL(base64,mime){
    const bytes=Uint8Array.from(atob(base64),c=>c.charCodeAt(0));return URL.createObjectURL(new Blob([bytes],{type:mime}));
  }
  function fileBase64(file){
    if(!file)return Promise.resolve(null);
    return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.onerror=()=>reject(new Error('Não consegui abrir o arquivo.'));reader.readAsDataURL(file);});
  }
  function safeNumber(value){return Number.isFinite(Number(value))?Number(value):0;}
  function maxMode(){return modes[$('studio-mode').value]||10;}
  function discardResult(remote=true){
    $('studio-compare').hidden=true;$('studio-compare').setAttribute('aria-pressed','false');
    $('studio-compare').textContent='Ver original';$('preview-note').hidden=true;
    const result=state.result;state.result=null;$('studio-library').hidden=true;$('studio-library').reset();$('studio-library-group-field').hidden=true;
    clearTimeout(state.expiryTimer);
    state.previewUrls.forEach(revoke);state.previewUrls=[];
    $('preview-image').removeAttribute('src');$('preview-image').hidden=true;
    $('preview-audio').pause();$('preview-audio').removeAttribute('src');$('preview-audio').hidden=true;
    $('studio-download').removeAttribute('href');$('studio-download').hidden=true;
    $('preview-delivery').hidden=true;$('preview-empty').hidden=false;
    $('preview-badge').textContent='Rascunho';$('preview-meta').textContent='Formato WebP · limite de 1 MB';
    $('studio-send').disabled=false;$('studio-send').textContent='Enviar figurinha';
    if(remote&&result?.id&&sessionStorage.getItem('piro_jwt')===state.token)api?.request('/studio/previews/'+encodeURIComponent(result.id),{method:'DELETE'}).catch(()=>{});
  }
  function invalidate(){
    state.generation++;
    if(state.busy){state.controller?.abort();setBusy(false);}
    if(state.result)discardResult();
  }
  function setBusy(value){
    state.busy=value;$('studio-render').disabled=value||state.sending;$('studio-cancel').hidden=!value;
    $('preview-processing').hidden=!value;$('preview-empty').hidden=value||Boolean(state.result);
    $('preview-badge').textContent=value?'Processando':state.result?'Pronta':'Rascunho';
    // Permite cancelar e alterar parâmetros; qualquer alteração invalida o processamento pendente.
    $('studio-reset').disabled=state.sending;
    $('studio-render').textContent=value?'Gerando…':'Gerar figurinha';
  }
  function startTimeline(type,duration){
    const limit=Number.isFinite(duration)&&duration>0?Math.min(duration,35):35;
    const end=Math.min(limit,maxMode());
    for(const suffix of ['start','end','start-range','end-range'])$(type+'-'+suffix).max=String(limit);
    $(type+'-start').value='0';$(type+'-start-range').value='0';
    $(type+'-end').value=String(Number(end.toFixed(3)));$(type+'-end-range').value=String(end);
    updateLength(type);
  }
  function updateLength(type){
    const start=safeNumber($(type+'-start').value),end=safeNumber($(type+'-end').value);
    $(type+'-length').textContent=(Math.max(0,end-start)).toLocaleString('pt-BR',{maximumFractionDigits:2})+' s selecionados';
  }
  function syncTimeline(type,edge,fromRange){
    const num=$(type+'-'+edge),range=$(type+'-'+edge+'-range');
    if(fromRange)num.value=range.value;else range.value=num.value;
    if(edge==='start'&&type==='visual'&&!$('source-video').hidden){
      try{$('source-video').currentTime=Math.min(safeNumber(num.value),state.visualDuration||0);}catch{}
    }
    updateLength(type);invalidate();
  }
  function readTimeline(type){
    const start=Number($(type+'-start').value),endValue=$(type+'-end').value;
    if(type==='visual'&&state.visual?.type==='image/gif'&&endValue===''&&Number.isFinite(start)&&start>=0)return {start,end:null};
    const end=Number(endValue);
    if(!Number.isFinite(start)||!Number.isFinite(end)||start<0||end-start<.25||end-start>maxMode()+.001)throw new Error('Selecione um trecho válido de até '+maxMode()+' segundos.');
    return {start,end};
  }
  function updateSourceOptions(){
    const silent=$('studio-mode').value==='silent',source=$('studio-sound');
    source.disabled=silent;
    source.querySelector('option[value=video]').disabled=!state.animated||state.visual?.type==='image/gif';
    source.querySelector('option[value=none]').disabled=!silent;
    if(silent)source.value='none';
    else if(source.value==='none'||(source.value==='video'&&source.querySelector('option[value=video]').disabled))source.value=state.animated&&!source.querySelector('option[value=video]').disabled?'video':'file';
    $('audio-upload').hidden=source.value!=='file';
    $('audio-timeline').disabled=source.value!=='file';
    if(source.value!=='file')$('source-audio').pause();
    $('source-video').muted=source.value!=='video';
    $('studio-bg').disabled=!state.visual||state.animated;
    if($('studio-bg').disabled)$('studio-bg').checked=false;
    $('studio-crop').hidden=!state.visual||state.animated;
  }
  function clearVisual(keepOriginal=false){
    if(!keepOriginal){original=null;revoke(originalUrl);originalUrl=null;}
    $('studio-restore').hidden=true;
    state.visual=null;revoke(state.visualUrl);state.visualUrl=null;state.visualDuration=null;state.animated=false;
    $('source-video').pause();$('source-video').removeAttribute('src');$('source-video').hidden=true;
    $('source-image').removeAttribute('src');$('source-image').hidden=true;
    $('studio-source').hidden=true;$('visual-timeline').hidden=true;$('visual-file-row').hidden=true;
    $('studio-visual').value='';updateSourceOptions();
  }
  function chooseVisual(file,cropped=false){
    if(!file||state.sending)return;
    if(!file.size||file.size>FILE_LIMIT||!['image/jpeg','image/png','image/webp','image/gif','video/mp4','video/webm'].includes(file.type)){say('Selecione uma mídia compatível de até 8 MB.','error');return;}
    invalidate();clearVisual(cropped);
    if(!cropped){original=file;originalUrl=URL.createObjectURL(file);}
    $('studio-restore').hidden=!cropped;
    state.visual=file;state.visualUrl=URL.createObjectURL(file);
    $('visual-file-name').textContent=file.name||'Imagem recortada';$('visual-file-row').hidden=false;$('studio-source').hidden=false;
    state.animated=file.type.startsWith('video/')||file.type==='image/gif';
    if(file.type.startsWith('video/')){$('source-video').hidden=false;$('source-video').src=state.visualUrl;}
    else {$('source-image').src=state.visualUrl;$('source-image').hidden=false;}
    $('visual-timeline').hidden=!state.animated;$('visual-play').hidden=!file.type.startsWith('video/');
    $('visual-duration').textContent=file.type==='image/gif'?'GIF: informe os segundos do trecho. A duração será conferida pelo Tico.':'Escolha o início e o fim.';
    startTimeline('visual',null);
    if(file.type==='image/gif'){$('visual-end').value='';$('visual-end').placeholder='Automático';$('visual-length').textContent='Até o limite do modo';}
    updateSourceOptions();say('Mídia selecionada. Personalize sua figurinha.');
  }
  function clearAudio(){
    state.audio=null;revoke(state.audioUrl);state.audioUrl=null;state.audioDuration=null;$('source-audio').pause();$('source-audio').removeAttribute('src');$('source-audio').hidden=true;
    $('audio-timeline').hidden=true;$('audio-file-name').textContent='';$('studio-audio').value='';
  }
  function chooseAudio(file){
    if(!file||state.sending)return;
    if(!file.size||file.size>AUDIO_LIMIT||!(/^(audio\/|video\/(mp4|webm))/u.test(file.type))){say('Selecione um áudio compatível de até 5 MB.','error');return;}
    invalidate();clearAudio();state.audio=file;state.audioUrl=URL.createObjectURL(file);
    $('audio-file-name').textContent=file.name;$('source-audio').src=state.audioUrl;$('source-audio').hidden=false;$('audio-timeline').hidden=false;
    startTimeline('audio',null);
  }
  $('mascot').addEventListener('tico-source',event=>{
    if(!state.sending&&event.detail instanceof File)chooseVisual(event.detail);
  });
  $('studio-visual').addEventListener('change',e=>chooseVisual(e.target.files?.[0]));
  $('studio-audio').addEventListener('change',e=>chooseAudio(e.target.files?.[0]));
  $('studio-remove-visual').addEventListener('click',()=>{invalidate();clearVisual();say('Mídia removida.');});
  const drop=$('visual-drop');
  drop.addEventListener('dragover',e=>{e.preventDefault();drop.classList.add('is-dragging');});
  drop.addEventListener('dragleave',()=>drop.classList.remove('is-dragging'));
  drop.addEventListener('drop',e=>{e.preventDefault();drop.classList.remove('is-dragging');chooseVisual(e.dataTransfer?.files?.[0]);});
  $('source-video').addEventListener('loadedmetadata',()=>{
    const duration=state.visual?.ticoSeconds??$('source-video').duration;
    if(!state.visual||!Number.isFinite(duration))return;
    state.visualDuration=duration;startTimeline('visual',duration);
    $('visual-duration').textContent=duration.toLocaleString('pt-BR',{maximumFractionDigits:2})+' segundos'+(duration>35?' · acima do limite de entrada':' de vídeo');
  });
  $('source-audio').addEventListener('loadedmetadata',()=>{
    const duration=$('source-audio').duration;if(!state.audio||!Number.isFinite(duration))return;
    state.audioDuration=duration;startTimeline('audio',duration);
    if(state.animated){const length=safeNumber($('visual-end').value)-safeNumber($('visual-start').value);if(length>0&&length<=duration){$('audio-end').value=String(length);$('audio-end-range').value=String(length);updateLength('audio');}}
  });
  $('source-video').addEventListener('timeupdate',()=>{if(!$('source-video').paused&&$('source-video').currentTime>=safeNumber($('visual-end').value))$('source-video').pause();});
  $('visual-play').addEventListener('click',()=>{const v=$('source-video');v.currentTime=safeNumber($('visual-start').value);v.play().catch(()=>say('Não foi possível reproduzir o trecho.','error'));});
  $('source-audio').addEventListener('timeupdate',()=>{if(!$('source-audio').paused&&$('source-audio').currentTime>=safeNumber($('audio-end').value))$('source-audio').pause();});
  for(const type of ['visual','audio'])for(const edge of ['start','end']){
    $(type+'-'+edge).addEventListener('input',()=>syncTimeline(type,edge,false));
    $(type+'-'+edge+'-range').addEventListener('input',()=>syncTimeline(type,edge,true));
  }
  $('studio-mode').addEventListener('change',()=>{
    invalidate();updateSourceOptions();
    for(const type of ['visual','audio']){
      if(type==='visual'?!state.animated:!state.audio)continue;
      const start=Number($(type+'-start').value),end=Number($(type+'-end').value);
      if(end-start>maxMode())say('O trecho excede o novo limite. Ajuste o fim antes de gerar.','error');
    }
  });
  $('studio-sound').addEventListener('change',()=>{invalidate();updateSourceOptions();});
  for(const id of ['studio-position','studio-style','studio-fit','studio-shape','studio-border','studio-bg','studio-rights'])$(id).addEventListener('change',invalidate);
  $('studio-text').addEventListener('input',()=>{invalidate();$('studio-text-count').textContent=$('studio-text').value.length+' / 100';});
  $('studio-crop').addEventListener('click',async()=>{
    const file=state.visual;if(!file||state.animated)return;
    try{const cropped=await window.TicoImageCropper.open(file,{purpose:'sticker'});if(cropped&&state.visual===file)chooseVisual(new File([cropped],'recorte.png',{type:'image/png'}),true);}
    catch(error){say(error.message,'error');}
  });
  $('studio-restore').onclick=()=>{if(original)chooseVisual(original);};
  $('studio-compare').onclick=()=>{
    if(!state.result||!originalUrl)return;
    const show=$('studio-compare').getAttribute('aria-pressed')!=='true';
    $('studio-compare').setAttribute('aria-pressed',String(show));
    $('studio-compare').textContent=show?'Ver resultado':'Ver original';
    $('preview-image').src=show?originalUrl:state.previewUrls[0];
    $('preview-image').alt=show?'Imagem original':'Prévia da figurinha criada';
  };
  $('audio-play').onclick=()=>{
    const player=$('source-audio');
    try{player.currentTime=readTimeline('audio').start;player.play().catch(()=>say('O navegador não conseguiu reproduzir o áudio.','error'));}
    catch(error){say(error.message,'error');}
  };
  $('preview-audio').onerror=()=>{if(state.result?.audio)say('Este navegador não reproduz o áudio da prévia. O arquivo sonoro continua anexado.');};
  function renderPreview(result){
    if(!result||typeof result.id!=='string'||typeof result.sticker?.base64!=='string'||result.sticker.mime!=='image/webp')throw new Error('Não foi possível gerar a prévia. Tente novamente.');
    const image=toObjectURL(result.sticker.base64,'image/webp');state.previewUrls.push(image);
    $('studio-compare').hidden=!original||original.type.startsWith('video/');
    $('preview-image').alt='Prévia da figurinha criada';
    $('preview-note').hidden=!result.audio;
    $('preview-image').src=image;$('preview-image').hidden=false;$('preview-empty').hidden=true;
    if(result.audio?.base64){const url=toObjectURL(result.audio.base64,result.audio.mime);state.previewUrls.push(url);$('preview-audio').src=url;$('preview-audio').hidden=false;}
    $('preview-meta').textContent=[Math.ceil(result.sticker.bytes/1024)+' KB',result.duration?Number(result.duration).toLocaleString('pt-BR',{maximumFractionDigits:2})+' s':'Estática',result.audio?'Com áudio':'Sem áudio'].join(' · ');
    $('preview-badge').textContent='Pronta';$('preview-delivery').hidden=false;$('studio-library').hidden=false;$('studio-download').href=image;$('studio-download').hidden=false;
    $('studio-destination').value='private';$('studio-group-field').hidden=true;
    state.result=result;state.expiryTimer=setTimeout(()=>{if(state.result===result&&!state.sending){discardResult(false);say('A prévia expirou. Gere novamente para enviar.','error');}},Math.max(0,result.expiresAt-Date.now()));
    say('Figurinha pronta! Confira a prévia e escolha o destino.','success');
  }
  form.addEventListener('submit',async event=>{
    event.preventDefault();if(state.busy||state.sending||state.saving)return;if(!api){say('O estúdio está temporariamente indisponível.','error');return;}
    if(state.result&&state.result.expiresAt>Date.now()){say('A prévia já está pronta. Altere o editor para criar outra.');return;}
    const generation=++state.generation;discardResult();
    try{
      if(!$('studio-rights').checked)throw new Error('Confirme a autorização de uso da mídia.');
      if(!state.visual&&!$('studio-text').value.trim())throw new Error('Selecione uma mídia ou escreva um texto.');
      if(state.visualDuration>35.25||($('studio-sound').value==='file'&&state.audioDuration>35.25))throw new Error('Os vídeos e áudios de entrada devem ter até 35 segundos.');
      const mode=$('studio-mode').value,soundSource=$('studio-sound').value;
      if(soundSource==='file'&&!state.audio)throw new Error('Escolha um arquivo de áudio.');
      const interval=state.animated?readTimeline('visual'):null;
      const audioInterval=soundSource==='file'?readTimeline('audio'):null;
      if(interval&&interval.end!==null&&audioInterval&&Math.abs(interval.end-interval.start-audioInterval.end+audioInterval.start)>.15)throw new Error('Os trechos de vídeo e áudio devem ter a mesma duração.');
      const visual=state.visual,audio=state.audio;
      state.controller=new AbortController();setBusy(true);say('Processando mídia com o motor do Tico...');
      const [visualData,audioData]=await Promise.all([fileBase64(visual),fileBase64(soundSource==='file'?audio:null)]);
      if(generation!==state.generation)return;
      const result=await api.request('/studio/render',{method:'POST',timeoutMs:180000,signal:state.controller.signal,body:{visual:visualData,audio:audioData,mode,soundSource,interval,audioInterval,
        appearance:{position:$('studio-position').value,style:$('studio-style').value,fit:$('studio-fit').value,shape:$('studio-shape').value,border:$('studio-border').checked,text:$('studio-text').value,removeBackground:$('studio-bg').checked},rights:true}});
      if(generation!==state.generation)return;
      renderPreview(result);
    }catch(error){if(generation===state.generation){say(error.name==='AbortError'?'Processamento cancelado. O arquivo não será enviado.':error.name==='TimeoutError'?'A conversão demorou além do esperado. Tente um trecho menor.':error.message||'Não consegui gerar a figurinha.','error');}}
    finally{if(generation===state.generation)setBusy(false);}
  });
  $('studio-cancel').addEventListener('click',()=>{invalidate();say('Processamento cancelado. Nenhuma figurinha foi enviada.');});
  $('studio-reset').addEventListener('click',()=>{
    if(state.sending)return;invalidate();discardResult();clearVisual();clearAudio();form.reset();$('studio-text-count').textContent='0 / 100';updateSourceOptions();say('Editor limpo. Escolha outra mídia.');
  });
  $('studio-destination').addEventListener('change',async()=>{
    const select=$('studio-group'),group=$('studio-destination').value==='group';$('studio-group-field').hidden=!group;
    if(!group)return;select.replaceChildren(new Option('Carregando grupos…',''));select.disabled=true;
    try{const {groups:items}=await groups();if($('studio-destination').value!=='group')return;
      select.replaceChildren(new Option('Selecione um grupo',''),...(items||[]).filter(g=>g.canConfigure).map(g=>new Option(g.name,g.id)));if(select.options.length===1)say('Nenhum grupo autorizado encontrado. Você pode receber no privado.');
    }catch(error){say(error.message||'Não consegui carregar os grupos.','error');select.replaceChildren(new Option('Grupos indisponíveis',''));}
    finally{select.disabled=false;}
  });
  $('studio-library-scope').addEventListener('change',async()=>{
    const group=$('studio-library-scope').value==='group',select=$('studio-library-group');$('studio-library-group-field').hidden=!group;if(!group)return;
    select.disabled=true;select.replaceChildren(new Option('Carregando…',''));
    try{const {groups:items}=await groups();select.replaceChildren(new Option('Selecione um grupo',''),...(items||[]).filter(g=>g.canConfigure).map(g=>new Option(g.name,g.id)));}
    catch(error){say(error.message,'error');select.replaceChildren(new Option('Grupos indisponíveis',''));}finally{select.disabled=false;}
  });
  $('studio-library').addEventListener('submit',async e=>{
    e.preventDefault();const result=state.result;if(!result||state.saving||state.sending||state.busy)return;
    if(result.expiresAt<=Date.now()){say('A prévia expirou. Gere novamente.','error');return;}
    const scope=$('studio-library-scope').value,groupId=$('studio-library-group').value;
    if(scope==='group'&&!groupId){say('Selecione um grupo.','error');return;}
    const name=$('studio-library-name').value,category=$('studio-library-category').value;
    state.saving=true;const btn=$('studio-library-save');btn.disabled=true;say('Guardando a figurinha…');
    try{await api.request('/studio/save',{method:'POST',body:{id:result.id,name,category,scope,...(scope==='group'?{groupId}:{}),rights:$('studio-library-rights').checked}});if(state.result===result){say('Figurinha guardada no acervo.','success');$('studio-library-rights').checked=false;}}
    catch(error){if(state.result===result)say(error.message||'Não consegui guardar a figurinha.','error');}
    finally{state.saving=false;btn.disabled=false;}
  });
  $('studio-send').addEventListener('click',async()=>{
    const result=state.result;if(!result||state.sending||state.saving||state.busy)return;
    if(result.expiresAt<=Date.now()){discardResult(false);say('A prévia expirou.','error');return;}
    const destination=$('studio-destination').value,groupId=$('studio-group').value;
    if(destination==='group'&&!groupId){say('Selecione um grupo.','error');return;}
    if(!confirm(destination==='private'?'Enviar a figurinha para sua conversa privada com o Tico?':'Enviar a figurinha para o grupo selecionado?'))return;
    state.sending=true;$('studio-send').disabled=true;
    const controls=[...form.querySelectorAll('input:not(:disabled),select:not(:disabled),textarea:not(:disabled),button:not(:disabled)')];
    controls.forEach(el=>el.disabled=true); $('studio-destination').disabled=true;$('studio-group').disabled=true;say('Enviando ao WhatsApp...');
    try{await api.request('/studio/send',{method:'POST',timeoutMs:45000,body:{id:result.id,destination,...(destination==='group'?{groupId}:{})}});
      if(state.result===result){$('studio-send').textContent='Enviada';$('preview-badge').textContent='Enviada';say('Figurinha enviada ao WhatsApp.','success');}
    }catch(error){
      if(state.result===result){
        const uncertain=!error.status||error.status===502||error.status===409;
        say(uncertain?'Não foi possível confirmar o envio. Confira seu WhatsApp antes de gerar outra figurinha.':error.message,'error');
        $('studio-send').disabled=uncertain;
      }
    }finally{state.sending=false;controls.forEach(el=>el.disabled=false);$('studio-destination').disabled=false;$('studio-group').disabled=false;updateSourceOptions();}
  });
  window.addEventListener('tico-auth-state-change',()=>{if(sessionStorage.getItem('piro_jwt')!==state.token){
    state.token=sessionStorage.getItem('piro_jwt');groupsRequest=null;
    state.controller?.abort();state.generation++;setBusy(false);discardResult(false);clearVisual();clearAudio();form.reset();
    $('studio-text-count').textContent='0 / 100';$('studio-destination').value='private';$('studio-group-field').hidden=true;
    for(const id of ['studio-group','studio-library-group'])$(id).replaceChildren(new Option('Selecione um grupo',''));
    updateSourceOptions();say('Sessão alterada. Entre novamente.','error');}});
  window.addEventListener('pagehide',()=>{state.controller?.abort();discardResult(false);revoke(originalUrl);revoke(state.visualUrl);revoke(state.audioUrl);});
  window.addEventListener('pageshow',event=>{if(event.persisted)location.reload();});
  updateSourceOptions();
})();

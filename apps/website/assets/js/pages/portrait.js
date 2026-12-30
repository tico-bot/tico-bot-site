'use strict';
(()=>{
 const el=id=>document.getElementById(id),panel=el('mascot');
 const stage=panel.querySelector('.tico-stage'),land=panel.querySelector('.portrait');
 const controls={},status=el('outfit-status');
 let dirty=false;
 for(const [key,[title,options]] of Object.entries(window.TicoWardrobe)){
   const label=document.createElement('label'),select=document.createElement('select');
   controls[key]=select;
   for(const [id,text] of Object.entries(options)){
     select.add(new Option(window.TicoWorld.habitats.find(h=>h.habitatId===id)?.nome||text,id));
   }
   label.append(title,select);el('wardrobe').append(label);
   select.onchange=()=>{dirty=true;preview();};
 }
 const outfit=()=>Object.fromEntries(Object.entries(controls).map(([key,input])=>[key,input.value]));
 function scene(){
   const index=window.TicoWorld.habitats.findIndex(h=>h.habitatId===controls.background.value);
   return index<0?'':'assets/world/'+index+'.svg';
 }
 function frame(phase){
   return stage.sampleFrame({...outfit(),angle:Number(controls.angle.value),phase});
 }
 function preview(){
   land.style.setProperty('background-image',scene()?'url('+scene()+')':'none','important');
   frame(.42);
 }
 function restore(data){
   for(const [key,control] of Object.entries(controls)){
     control.selectedIndex=0;
     if(Object.hasOwn(window.TicoWardrobe[key][1],data[key]))control.value=data[key];
   }
   preview();
 }
 el('classic').onclick=()=>{dirty=true;restore({});status.textContent='Prévia clássica. Salve para manter.';};
 el('equip').onclick=async()=>{
   el('equip').disabled=true;
   try{
     await window.TicoMemberApi.request('/user/mascot',{method:'PATCH',body:outfit()});
     status.textContent='Aparência salva na sua conta.';
   }catch{status.textContent='Não foi possível salvar agora.';}
   finally{el('equip').disabled=false;}
 };
 if(location.hash==='#mascot')panel.open=true;
 preview();
 panel.addEventListener('toggle',()=>{if(panel.open)preview();});
 window.TicoMemberApi.request('/user/mascot').then(({outfit})=>{
   if(!dirty&&outfit)restore(outfit);
 }).catch(()=>{status.textContent='Aparência salva indisponível. Prévia local ativa.';});
 let cancel=null;
 const stop=()=>cancel?.();
 el('stop-clip').onclick=stop;
 stage.addEventListener('tico-stop',stop);
 window.addEventListener('pagehide',stop);
 panel.addEventListener('toggle',()=>{if(!panel.open)stop();});
 panel.closest('form')?.addEventListener('reset',()=>{stop();queueMicrotask(preview);});
 async function capture(animated){
   if(cancel)return;
   const token=sessionStorage.getItem('piro_jwt');
   let recorder,stream,aborted=false;
   cancel=()=>{aborted=true;if(recorder?.state==='recording')recorder.stop();};
   const inputs=[...Object.values(controls),el('classic'),el('snapshot'),el('clip')];
   inputs.forEach(input=>input.disabled=true);el('stop-clip').hidden=false;
   try{
     dirty=true;
     const output=document.createElement('canvas');output.width=output.height=512;
     const ctx=output.getContext('2d'),bg=new Image(),source=frame(.42);
     if(source instanceof HTMLImageElement){
       if(animated)throw Error('Sem WebGL. Use a imagem clássica.');
       await source.decode();
     }
     if(scene()){bg.src=scene();await bg.decode();}
     if(aborted)return;
     function paint(t){
       ctx.clearRect(0,0,512,512);
       if(bg.src)ctx.drawImage(bg,-256,0,1024,512);
       ctx.drawImage(frame(t),0,0,512,512);
     }
     let blob;
     if(animated){
       if(!window.MediaRecorder||!output.captureStream||!MediaRecorder.isTypeSupported('video/webm'))throw Error('Gravação indisponível neste navegador. Use imagem.');
       stream=output.captureStream(20);
       recorder=new MediaRecorder(stream,{mimeType:'video/webm',videoBitsPerSecond:1600000});
       const chunks=[];
       status.textContent='Gravando o gesto…';
       blob=await new Promise((resolve,reject)=>{
         recorder.ondataavailable=e=>chunks.push(e.data);
         recorder.onerror=()=>reject(Error('Falha na gravação.'));
         recorder.onstop=()=>resolve(new Blob(chunks,{type:'video/webm'}));
         let start,lastFrame=-1;
         recorder.start();
         stage.onSample=now=>{
           start??=now;
           const t=(now-start)/3000;
           // A saída de vídeo é limitada a 20 fps, inclusive em monitores rápidos.
           const index=Math.floor((now-start)/50);
           if(index===lastFrame&&t<1)return;
           lastFrame=index;
           paint(Math.min(.999,t));
           if(t>=1){stage.onSample=null;if(recorder.state==='recording')recorder.stop();}
         };
         if(!stage.requestSample())cancel();
       });
     }else{
       paint(.42);
       blob=await new Promise(resolve=>output.toBlob(resolve,'image/png'));
     }
     if(aborted)return;
     if(token!==sessionStorage.getItem('piro_jwt'))throw Error('Sessão alterada. Crie novamente a mídia.');
     if(!blob?.size)throw Error('Não foi possível criar a mídia.');
     const file=new File([blob],animated?'tico.webm':'tico.png',{type:blob.type});
     if(animated)file.ticoSeconds=3;
     panel.dispatchEvent(new CustomEvent('tico-source',{detail:file}));
     status.textContent='Confira a mídia no editor abaixo.';
   }catch(error){status.textContent=error.message;}
   finally{
     stage.onSample=null;cancel=null;
     stream?.getTracks().forEach(t=>t.stop());
     inputs.forEach(input=>input.disabled=false);el('stop-clip').hidden=true;
     if(aborted)status.textContent='Gravação cancelada.';
     preview();
   }
 }
 el('snapshot').onclick=()=>capture(false);
 el('clip').onclick=()=>capture(true);
})();

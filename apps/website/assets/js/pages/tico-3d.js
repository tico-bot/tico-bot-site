'use strict';
(() => {
  const stages=[...document.querySelectorAll('.tico-stage')];
  if(!stages.length)return;
  const assetBase=new URL('../../',document.currentScript.src);
  const asset=name=>new URL(name,assetBase).href;
  let modelPromise;
  function loadModel(){
    if(window.createTicoModel)return Promise.resolve();
    return modelPromise??=new Promise((resolve,reject)=>{
      const script=document.createElement('script');
      script.src=asset('js/pages/tico-model.js');script.onload=resolve;script.onerror=reject;document.head.append(script);
    });
  }
  function mount(stage){
  const context=stage.dataset.context;
  const compact=Boolean(context);
  const presets={
    login:['greeting','wink','curious','point'],register:['greeting','heart','wink','point'],
    profile:['greeting','medal','clap','wink'],trainer:['trainer','greeting','curious','point'],progress:['medal','clap','curious','greeting'],
    ranking:['trophy','point','medal','wink'],games:['games','surprise','dance','wink'],
    support:['greeting','clipboard','curious','point'],plans:['shield','community','card','bow'],
    subscriptions:['card','shield','community','bow'],news:['announce','point','card','greeting'],
    missing:['search','glance','curious'],failure:['repair','curious','adjust'],
    forbidden:['shield','point','greeting'],expired:['point','greeting','curious']
  };
  const actions=presets[context];
  const pause=document.createElement('button');
  let paused=false,disposed=false,publicEvent='',priorityUntil=0,privacy=false;
  try{paused=localStorage.getItem('tico-mascot-paused')==='1';}catch{}
  pause.type='button';
  pause.className='tico-pause';
  function pauseLabel(){
    pause.title=paused?'Ativar animações do Tico':'Pausar animações do Tico';
    pause.setAttribute('aria-label',pause.title);
    pause.textContent=paused?'▶':'Ⅱ';
  }
  pauseLabel();
  stage.append(pause);
  if(compact){
    const figure=stage.querySelector('.tico-figure');
    const view=document.createElement('canvas');
    view.hidden=true;
    view.tabIndex=0;
    view.setAttribute('role','button');
    view.setAttribute('aria-label','Interagir com o Tico. Use Enter ou Espaço.');
    figure.append(view);
    const label=document.createElement('span');
    label.className='tico-hint';label.hidden=true;stage.append(label);
  }
  const prop=document.createElement('span');
  prop.className='tico-prop';
  prop.setAttribute('aria-hidden','true');
  prop.hidden=true;
  if(compact)stage.append(prop);
  const objects={trophy:'trophy',medal:'medal',clipboard:'clipboard-list',repair:'toolbox',
    card:'card',announce:'megaphone',search:'search',shield:'shield-check',community:'users-round',
    trainer:'paw-print',clap:'check-circle'};
  function inspectAngle(name,u){
    return name==='search'||name==='repair'?12*Math.sin(u*4):0;
  }
  function showProp(name){
    prop.hidden=!objects[name];
    if(prop.hidden)return;
    const url=asset('icons/tico.svg')+'#'+objects[name];
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('viewBox','0 0 24 24');
    const use=document.createElementNS(svg.namespaceURI,'use');
    use.setAttribute('href',url);
    svg.append(use);
    prop.replaceChildren(svg);
  }
  const canvas=stage.querySelector('canvas'),poster=stage.querySelector('img');
  const hint=stage.querySelector('.tico-hint');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let visible=false,started=false,draw,frame=0,last=0;
  let yaw=.23,pitch=-.065,target=.23,tilt=-.065,drag=null,release=0,reaction=0;
  const active=()=>visible&&!document.hidden&&!paused&&!disposed;
  function wake(){
    if(draw&&active()&&!frame)frame=requestAnimationFrame(render);
  }
  let gazeX=0,gazeY=0;
  const rig={grip:0,hat:0,mouth:.075,tongue:0,left:.41,right:.41,forward:0,look:0,roll:0,blink:0,breath:0,game:0,steer:0};
  const buttons=[...stage.querySelectorAll('.tico-feature')];
  const effects=[...stage.querySelectorAll('.tico-effects')];
  const reactions=actions||['wink','jump','salute','dance','curious','heart','surprise','bow'];
  const spontaneous=['yawn','stretch','glance','adjust','greeting'];
  const durations={greeting:2450,stickers:3050,shield:3100,games:3600,community:3150,
    clap:2600,point:2400,medal:2900,trophy:3100,search:3100,clipboard:2600,repair:3000,card:2700,announce:3100,trainer:3100,privacy:3000,waiting:2600,
    wink:2200,jump:1600,salute:3000,dance:3100,curious:2300,heart:2700,surprise:2100,bow:2350,
    yawn:2900,stretch:2800,glance:2500,adjust:1800};
  const bag=[];
  let previous='',streak=0,special=false,lastClick=-Infinity;
  function respond(){
    if(privacy||paused||clock<priorityUntil)return;
    if(!bag.length)bag.push(...reactions);
    const choices=bag.filter(name=>name!==previous);
    previous=choices[Math.floor(Math.random()*choices.length)];
    bag.splice(bag.indexOf(previous),1);
    streak=clock-lastClick<6000?streak+1:1;
    lastClick=clock;
    const celebrate=!reduced.matches&&streak>=4&&Math.random()<.13;
    if(celebrate)streak=0;
    transition(previous,celebrate);
    hint.textContent='Toque no Tico ou arraste para girar';
  }
  function postpone(){
    nextWave=clock+22000+Math.random()*25000;
  }
  function expression(strength,u,ease,still){
    const amount=name=>state===name?strength:0;
    const point=amount('point'),clap=amount('clap'),present=objects[state]?strength:0;
    const inspect=Math.max(amount('search'),amount('trainer'),amount('repair'),amount('clipboard'));
    const wink=amount('wink'),dance=amount('dance'),bow=amount('bow'),heart=amount('heart');
    const curious=amount('curious'),salute=amount('salute');
    const yawn=amount('yawn'),stretch=amount('stretch'),glance=amount('glance');
    const surprise=amount('surprise')*(still?1:1-smooth((u-.75)/.55));
    const smile=amount('surprise')-surprise;
    const beat=dance*Math.sin(7*u);
    const stickers=amount('stickers'),games=amount('games'),guard=amount('shield');
    const joy=Math.max(stickers,heart,smile,amount('community'),wink);
    const laugh=Math.max(dance,stickers,special?strength:0);
    const chuckle=laugh*(.68+.32*Math.sin(13*u));
    const talk=Math.max(amount('greeting'),amount('community'),amount('announce'));
    const syllable=talk*(.18+.82*Math.abs(Math.sin(8*u)*Math.cos(3*u)));
    const playing=games*Math.sin(8*u);
    const jump=amount('jump');
    const flight=still?1:Math.max(0,1-((u-.78)/.39)**2);
    const blend=(key,value)=>{
      const from=rig[key]??0;
      rig[key]=from+ease*(value-from);
    };
    blend('wink',wink*(still?1:smooth((u-.42)/.18)*smooth((1.38-u)/.23)));
    blend('eyeX',.031*(glance*Math.sin(3*u)+curious)+.01*playing+gazeX*(1-strength));
    blend('focus',-.009*games-.005*curious+.004*surprise);
    blend('eyeY',.025*(salute+curious)-.018*bow-.021*games+gazeY*(1-strength));
    blend('brow',.044*curious+.025*wink+.011*playing);
    blend('raise',.034*surprise-.018*yawn-.016*guard+.012*joy);
    blend('smile',.19*joy+.105*laugh-.52*surprise-.34*yawn-.12*guard);
    const opening=Math.max(.075,.32*joy,.94*surprise,.98*yawn,.88*chuckle,
      .64*syllable,.44*jump,.14*games+.06*playing);
    blend('mouth',opening);
    blend('tongue',smooth((opening-.32)/.39)*Math.max(yawn,chuckle,syllable,.45*jump,.44*surprise));
    const bounce=still?0:jump*(Math.exp(-((u-.31)**2)/.017)+Math.exp(-((u-1.22)**2)/.014));
    blend('squash',.078*bounce+.026*Math.abs(beat));
    blend('stepL',.117*Math.max(0,beat)+.042*flight*jump);
    blend('stepR',.117*Math.max(0,-beat)+.034*flight*jump);
    blend('flex',.16*(wink+stickers+amount('greeting'))*Math.sin(10*u-.7)-.14*games+.075*beat-.08*salute);
    blend('nod',.53*bow+.155*salute*smooth((u-.98)/.45)*smooth((2.05-u)/.43)-.12*yawn+.07*curious+.052*chuckle+.03*syllable);
    blend('sway',.115*beat-.05*curious);
    blend('heart',heart);
    const framing=variant?strength:Math.max(salute,rig.hat);
    blend('zoom',(variant ? .286:.205)*framing+(variant?0:.122*jump)+.045*stretch);
    blend('extraRoll',.12*inspect+.07*clap*Math.sin(12*u)+.27*curious+.065*beat+.085*wink);
    blend('extraLook',.65*amount('privacy')+.26*inspect*Math.sin(3*u)-.22*point+.19*glance*Math.sin(3*u)-.2*curious);
    blend('extraLeft',-.44*present+.17*clap*Math.sin(14*u)+.065*playing+.65*dance+.44*beat+.86*jump+1.58*stretch-.42*heart+.32*surprise);
    blend('extraRight',.93*point-.44*present+.17*clap*Math.sin(14*u)+-.065*playing+.65*dance-.44*beat+.86*jump+1.58*stretch-.42*heart+.32*surprise+
      wink*(1.96+.24*Math.sin(10*u)));
    blend('extraForward',1.14*present+.38*amount('waiting')+.94*heart+.36*bow+.15*wink);
    blend('rise',jump*(variant ? .155*flight: .278*flight-.095)-(variant ? .285:.19)*framing-.075*bow+.032*Math.abs(beat)+.015*chuckle);
    rig.blink=Math.max(rig.blink,amount("privacy"),.89*yawn,.91*bow,.58*chuckle,.15*joy);
  }
  // Movimento secundário no espaço local. Cada eixo conserva a velocidade
  // da mola e as duas últimas amostras do movimento que a impulsiona.
  const springs=new Map();
  function spring(key,source,target,limit,dt){
    let s=springs.get(key);
    if(!s){
      s={source,speed:0,velocity:0,value:0};
      springs.set(key,s);
    }
    const seconds=Math.min(.08,dt*.001);
    const speed=(source-s.source)/seconds;
    const acceleration=(speed-s.speed)/seconds;
    s.source=source;
    s.speed=speed;
    const force=Math.max(-24,Math.min(24,-.22*acceleration));
    const count=Math.ceil(seconds/.008),h=seconds/count;
    for(let i=0;i<count;i++){
      s.velocity+=(force+270*(target-s.value)-19*s.velocity)*h;
      s.value+=s.velocity*h;
      if(Math.abs(s.value)>limit){
        s.value=Math.sign(s.value)*limit;
        s.velocity=0;
      }
    }
    return s.value;
  }
  let variant='',pending=null;
  const duration=()=>variant?3400:durations[state];
  function accessory(strength,u,still,dt){
    const phase=state==='idle'?0:still ? .5 : elapsed/duration();
    const salute=state==='salute',adjust=state==='adjust';
    const bow=state==='bow',yawn=state==='yawn';
    const toss=variant==='celebration',startled=variant==='startled';
    const handling=salute||adjust||bow||yawn||variant;
    const start=toss ? .34:.23,end=toss ? .62:.54;
    const progress=Math.max(0,Math.min(1,(phase-start)/(end-start)));
    const arc=variant?4*progress*(1-progress):0;
    const reach=handling?smooth((phase-(yawn ? .45:startled ? .26:0))/.2)*smooth((1-phase)/.18):0;
    const lift=smooth((phase-.23)/.17)*smooth((.77-phase)/.17);
    let goal=salute?lift:adjust ? .055*lift:0;
    if(variant){
      const release=toss ? .54:0;
      const fromSeat=release*smooth((phase-.21)/.13);
      goal=(fromSeat+(.62-release)*(startled?smooth((phase-.46)/.08):smooth(progress)))*smooth((.81-phase)/.15);
    }
    const approach=(from,to,ms)=>still?to:from+Math.sign(to-from)*Math.min(Math.abs(to-from),dt/ms);
    const returning=pending&&rig.air===0;
    rig.hat=approach(rig.hat,returning?0:goal,goal>rig.hat&&!returning?320:230);
    rig.grip=rig.hat>0?1:approach(rig.grip,returning?0:reach,reach>rig.grip?310:220);
    rig.air=returning?0:arc*(toss ? .52:.43);
    rig.spin=rig.air?arc*(toss?-.18:.26):0;
    rig.twist=rig.air?arc*(toss ? .48:-.34):0;
    rig.attachment=rig.air?'air':rig.grip<1?'head':returning||phase>.6?'return':'wing';
    if(rig.air){
      rig.eyeY+=.046*arc;
      rig.eyeX+=.018*arc;
    }
    if(still||!dt){
      springs.clear();
      rig.capRoll=rig.capPitch=rig.capLift=rig.capSlide=0;
      return;
    }
    const jump=state==='jump'?strength:0;
    const slip=bow ? .068*strength:yawn ? .076*strength*(1-smooth((phase-.66)/.16)):0;
    const pop=state==='surprise'?smooth(u/.16)*smooth((.64-u)/.4):0;
    const seated=1-smooth(rig.hat*2);
    const roll=rig.roll+rig.sway;
    const height=rig.rise+rig.breath-rig.squash;
    rig.capRoll=seated*spring('roll',roll,-.12*roll+.043*pop,.067,dt);
    rig.capPitch=seated*spring('pitch',rig.nod,slip*1.2,.105,dt);
    rig.capSlide=seated*spring('slide',rig.nod*.17,slip,.081,dt);
    const float=jump*Math.max(0,1-((u-.81)/.37)**2);
    rig.capLift=seated*Math.max(-.017,spring('lift',height,.034*float+.05*pop,.052,dt));
  }
  let state='idle',elapsed=0,clock=0,nextBlink=1700,nextWave=14000,stillTimer;
  const smooth=x=>{x=Math.min(1,Math.max(0,x));return x*x*(3-2*x);};
  function transition(name,celebrate=false){
    if(draw&&!reduced.matches&&name!=='idle'&&(rig.air>0||rig.hat>0||rig.grip===1||pending)){
      pending={name,celebrate};
      return;
    }
    pending=null;
    variant='';
    if(name==='jump'&&!reduced.matches&&draw){
      const chance=Math.random();
      if(chance<.16)variant=chance<.08?'startled':'celebration';
    }
    special=celebrate||variant==='celebration';
    clearTimeout(stillTimer);
    state=name;
    stage.dataset.pose=name;
    if(compact)showProp(name);
    elapsed=0;
    for(const button of buttons)button.setAttribute('aria-pressed',String(button.dataset.action===name));
    for(const effect of effects)effect.hidden=true;
    if(name!=='idle'){
      postpone();
      if(name!=='privacy'&&(reduced.matches||!draw))stillTimer=setTimeout(()=>transition('idle'),durations[name]);
    }
    if(!draw&&!compact)poster.src=asset(['stickers','shield','games','community'].includes(name)?'tico-'+name+'.webp':'tico-3d.webp');
    if(!draw||reduced.matches)animate(0);
    wake();
  }
  function animate(dt){
    const still=reduced.matches||!draw;
    clock+=dt;
    elapsed+=dt;
    if(pending&&rig.hat===0&&rig.grip===0&&!rig.air){
      const next=pending;
      pending=null;
      transition(next.name,next.celebrate);
    }
    if(!privacy&&state!=='idle'&&elapsed>=duration())transition('idle');
    if(state==='idle'&&!still&&!drag&&clock>nextWave)transition(spontaneous[Math.floor(Math.random()*spontaneous.length)]);
    if(clock>nextBlink+185)nextBlink=clock+2250+Math.random()*3450;
    const t=still?0:clock/1000;
    const u=still?1:elapsed/1000;
    const strength=state==='idle'?0:still?1:privacy?smooth(elapsed/230):smooth(elapsed/460)*smooth((duration()-elapsed)/490);
    const wave=state==='greeting'||state==='stickers'?strength:0;
    const open=state==='community'?strength:0;
    const guard=state==='shield'?strength:0;
    const game=state==='games'?strength:0;
    const play=game*Math.sin(u*8);
    const blink=Math.max(0,1-Math.abs(clock-nextBlink-90)/90);
    rig.blink=still?0:smooth(blink);
    rig.breath=still?0:.016*Math.sin(2.1*t);
    const ease=still?1:1-Math.exp(-dt/65);
    expression(strength,variant?u-.32:u,ease,still);
    const rest=.41+.025*Math.sin(1.85*t);
    const spread=rest+.81*open-.56*guard-.46*game;
    rig.left+=(spread+rig.extraLeft-rig.left)*ease;
    rig.right+=(spread+rig.extraRight+wave*(1.97+.21*Math.sin(10*u))-rig.right)*ease;
    rig.forward+=(rig.extraForward+1.15*game+.78*guard+.2*open-rig.forward)*ease;
    rig.roll+=(rig.extraRoll+.047*Math.sin(1.36*t)+.14*wave-.09*open+.045*play-rig.roll)*ease;
    rig.look+=(rig.extraLook+.06*Math.sin(.87*t)-.11*wave+.16*open-rig.look)*ease;
    accessory(strength,u,still,dt);
    // Não sobrepor a pose de coração ou o controle à mão ocupada.
    rig.heart*=1-rig.grip;
    rig.game=rig.grip>0?0:game;
    rig.steer=play*.105;
    if(!prop.hidden){
      prop.style.opacity=strength;
      prop.style.transform='translate(-50%,'+(-35-strength*24+4*Math.sin(u*4))+'%) rotate('+(inspectAngle(state,u))+'deg)';
    }
    for(const effect of effects){
      if(!effect.classList.contains(state)&&!(special&&effect.classList.contains('celebration')))continue;
      effect.hidden=false;
      effect.style.opacity=strength;
      effect.style.transform='scale('+(.75+.25*strength)+') translateY('+(-3*Math.sin(u*3))+'px)';
      if(effect.matches('.stickers,.community'))for(let i=0;i<effect.children.length;i++){
        effect.children[i].style.translate='0 '+(7*Math.sin(u*3+i*2))+'px';
      }
    }
    return rig.rise+.018*Math.sin(t*2.1)+.042*wave+.022*open-.028*guard+.019*play;
  }
  function render(now){
    frame=0;
    if(!active()||!draw)return;
    if(!reduced.matches&&!drag&&now-last<(compact?49:30)){wake();return;}
    const dt=last?Math.min(80,now-last):16;
    last=now;
    if(release && now>=release){target=.23;tilt=-.065;release=0;}
    const speed=reduced.matches||drag?1:1-Math.exp(-dt/190);
    yaw+=(target-yaw)*speed;
    pitch+=(tilt-pitch)*speed;
    const lift=animate(dt);
    // Centraliza o controle sem bloquear a rotação manual.
    draw(yaw-.17*rig.game,pitch,lift,rig);
    if(!reduced.matches)wake();
  }
  function resize(){
    const size=Math.min(compact?340:900,Math.round(canvas.parentElement.clientWidth*Math.min(devicePixelRatio,2)));
    if(size&&canvas.width!==size){canvas.width=canvas.height=size;wake();}
  }
  function reset(){
    gazeX=gazeY=0;drag=null;target=.23;tilt=-.065;release=0;wake();
  }
  function fallback(){
    drag=null;draw=null;poster.hidden=false;canvas.hidden=true;transition(compact&&!paused?(publicEvent||actions?.[0]||'idle'):'idle');
    if(!reaction)hint.textContent='Selecione um recurso';
  }
  async function init(){
    if(!active()||started)return;
    started=true;
    try{
      await loadModel();
      if(disposed)return;
      draw=window.createTicoModel(canvas,!compact||context==='games');
      resize();
      draw(yaw,pitch,0,rig);
      canvas.hidden=paused;poster.hidden=!paused;
      if(!reaction){
        hint.textContent='Toque no Tico ou arraste para girar';
        transition(privacy?'privacy':publicEvent||actions?.[0]||(reduced.matches?'idle':'greeting'));
      }else if(state!=='idle')transition(state);
      sizeObserver=new ResizeObserver(resize);sizeObserver.observe(canvas.parentElement);
      canvas.addEventListener('webglcontextlost',fallback);
    }catch{fallback();}
    wake();
  }
  function sync(){
    stage.querySelectorAll('button').forEach(button=>button.style.animationPlayState=active()?'running':'paused');
    if(!active()){cancelAnimationFrame(frame);frame=0;last=0;return;}
    if(!started)(window.TicoInteligente?.scheduleIdle||window.requestIdleCallback?.bind(window)||queueMicrotask)(init);
    wake();
  }
  let sizeObserver,observer;
  function setPaused(value){
    paused=value;pauseLabel();
    if(paused){canvas.hidden=true;poster.hidden=false;prop.hidden=true;effects.forEach(e=>e.hidden=true);}
    else if(draw){canvas.hidden=false;poster.hidden=true;transition(privacy?'privacy':'idle');}
    sync();
  }
  pause.addEventListener('click',()=>{
    const next=!paused;
    try{localStorage.setItem('tico-mascot-paused',next?'1':'0');}catch{}
    window.dispatchEvent(new CustomEvent('tico-mascot-pause',{detail:next}));
  });
  window.addEventListener('tico-mascot-pause',event=>setPaused(event.detail===true));
  window.addEventListener('pagehide',event=>{
    if(event.persisted)return;
    disposed=true;sync();
    observer?.disconnect();sizeObserver?.disconnect();clearTimeout(stillTimer);
    if(draw)canvas.getContext('webgl')?.getExtension('WEBGL_lose_context')?.loseContext();
  });
  if('IntersectionObserver' in window){
    observer=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;sync();});observer.observe(stage);
  }else{visible=true;sync();}
  document.addEventListener('visibilitychange',sync);
  function react(name,confirmed=false){
    if(paused||disposed||privacy||!Object.hasOwn(durations,name))return;
    if(!confirmed&&clock<priorityUntil)return;
    if(confirmed)priorityUntil=clock+1500;
    if(!draw){publicEvent=name;if(started&&compact)transition(name,confirmed);return;}
    transition(name,confirmed);
  }
  function authenticated(){
    window.TicoSessionCache?.write('mascot','welcome',true);
    react('clap',true);
  }
  function observe(kind,value,scope=''){
    const cache=window.TicoSessionCache;
    if(!cache||!sessionStorage.getItem('piro_jwt'))return;
    if(!Array.isArray(value)&&(!Number.isInteger(value)||value<1))return;
    const key=kind+'-'+scope;
    const previous=cache.read('mascot',key,86400000)?.data;
    cache.write('mascot',key,value);
    if(kind==='rank'&&value<=3&&previous==null)react('medal');
    if(previous==null)return;
    if(kind==='level'&&value>previous)react('dance',true);
    if(kind==='rank'&&value<previous)react(value<=3?'medal':'clap',true);
    if(Array.isArray(value)&&Array.isArray(previous)&&value.some(id=>!previous.includes(id))){
      react(kind==='subscriptions'?'clap':'medal',true);
    }
  }
  if(compact){
    stage.style.setProperty('--size',stage.dataset.size+'px');
    if(context!=='trainer')document.addEventListener('DOMContentLoaded',()=>{
      const cache=window.TicoSessionCache;
      if(cache?.read('mascot','welcome',15000)?.data===true){
        cache.remove('mascot','welcome');
        react('clap',true);
      }
    },{once:true});
  }
  if(context==='login'||context==='register'){
    document.addEventListener('focusin',event=>{
      if(!event.target.matches('input'))return;
      privacy=event.target.matches('[type=password],#password,#passwordConfirm');
      if(draw)transition(privacy?'privacy':'curious');
    });
    document.addEventListener('focusout',()=>{
      if(privacy){privacy=false;if(draw)transition('idle');}
    });
    document.addEventListener('submit',()=>{privacy=false;},true);
  }
  reduced.addEventListener('change',()=>{reset();transition('idle');});
  canvas.addEventListener('pointerdown',e=>{
    if(!e.isPrimary||e.button!==0)return;
    canvas.setPointerCapture(e.pointerId);
    postpone();
    drag={x:e.clientX,y:e.clientY,yaw,id:e.pointerId,moved:false};release=0;
  });
  canvas.addEventListener('pointermove',e=>{
    if(!e.isPrimary)return;
    if(drag){
      if(!drag.moved&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<7)return;
      drag.moved=true;
      target=drag.yaw-(e.clientX-drag.x)*5/canvas.clientWidth;
      wake();
    }else if(!reduced.matches&&e.pointerType==='mouse'){
      gazeX=(e.offsetX/canvas.clientWidth-.5)*.068;
      gazeY=(.5-e.offsetY/canvas.clientHeight)*.052;
      target=.23-(e.offsetX/canvas.clientWidth-.5)*.52;
      tilt=-.065+(e.offsetY/canvas.clientHeight-.5)*.32;
    }
  });
  canvas.addEventListener('pointerup',e=>{
    if(drag?.id===e.pointerId&&!drag.moved&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<7)respond();
  });
  canvas.addEventListener('click',e=>{if(e.detail===0)respond();});
  canvas.addEventListener('lostpointercapture',e=>{
    if(drag?.id!==e.pointerId)return;
    drag=null;
    if(!reduced.matches)release=performance.now()+450;
  });
  canvas.addEventListener('pointerleave',()=>{if(!drag&&!reduced.matches)reset();});
  canvas.addEventListener('keydown',e=>{
    postpone();
    if(e.key==='Enter'||e.key===' '){
      e.preventDefault();
      if(!e.repeat)respond();
      return;
    }
    if(e.key==='Home')return reset();
    if(!['ArrowLeft','ArrowRight'].includes(e.key))return;
    e.preventDefault();
    target+=e.key==='ArrowLeft'?.38:-.38;
    release=reduced.matches?0:performance.now()+1200;
    wake();
  });
  for(const button of buttons){
    function choose(){
      if(button.getAttribute('aria-pressed')==='true'&&performance.now()<reaction)return;

      hint.textContent=button.dataset.tip;
      reaction=performance.now()+350;transition(button.dataset.action);
    }
    button.addEventListener('click',choose);
    // Após arrastar o modelo, alguns navegadores suprimem o clique sintetizado.
    button.addEventListener('pointerup',event=>{
      if(event.pointerType==='touch' && event.isPrimary &&
         button.contains(document.elementFromPoint(event.clientX,event.clientY)))choose();
    });
  }
  return {context,stage,react,authenticated,observe};
  }
  const mounts=stages.map(mount);
  const main=mounts.find(item=>item.context&&item.context!=='trainer');
  if(main)window.TicoMascot=Object.freeze({
    react:main.react,authenticated:main.authenticated,observe:main.observe,
    companion(confirmed){
      const trainer=mounts.find(item=>item.context==='trainer');
      if(!trainer)return;
      trainer.stage.hidden=!confirmed;
      if(confirmed&&!trainer.stage.dataset.confirmed){trainer.stage.dataset.confirmed='1';trainer.react('trainer');}
      if(!confirmed)delete trainer.stage.dataset.confirmed;
    }
  });
})();

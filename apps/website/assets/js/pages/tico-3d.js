'use strict';
(() => {
  const stages=[...document.querySelectorAll('.tico-stage')];
  if(!stages.length)return;
  const assetBase=new URL('../../',document.currentScript.src);
  const asset=name=>new URL(name,assetBase).href;
  let modelPromise,scenePromise;
  function loadScene(){
    return scenePromise??=new Promise((resolve,reject)=>{
      const script=document.createElement('script');
      script.src=asset('js/pages/brazil-scene.js');script.onload=resolve;script.onerror=reject;document.head.append(script);
    });
  }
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
  const editor=context==='editor';
  let badge='';
  if(context==='profile')document.addEventListener('DOMContentLoaded',()=>{
    window.TicoMemberApi?.request('/user/mascot').then(({outfit})=>{
      if(!outfit||disposed)return;
      rig.jersey=Math.max(0,['classic','mint','blue'].indexOf(outfit.shirt));
      badge=['paw-print','heart','zap'].includes(outfit.prop)?outfit.prop:'';
      wake();
    }).catch(()=>{ /* Manter o clássico se a conta estiver indisponível. */ });
  },{once:true});
  let sample=null;
  const presets={
    editor:['greeting','dance','heart'],world:['trainer','curious','point'],login:['greeting','wink','curious','point'],register:['greeting','heart','wink','point'],
    profile:['greeting','medal','clap','wink'],trainer:['trainer','greeting','curious','point'],progress:['medal','clap','curious','greeting'],
    ranking:['trophy','point','medal','wink'],games:['games','surprise','dance','wink'],
    support:['greeting','clipboard','curious','point'],plans:['shield','community','card','bow'],
    subscriptions:['card','shield','community','bow'],news:['announce','point','card','greeting'],
    missing:['search','glance','curious'],failure:['repair','curious','adjust'],
    forbidden:['shield','point','greeting'],expired:['point','greeting','curious']
  };
  const actions=presets[context];
  let disposed=false,publicEvent='',priorityUntil=0,privacy=false;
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
  // Os efeitos flutuantes ocupam coordenadas locais do modelo, enquanto os objetos
  // segurados usam o ponto médio das asas. Ambos passam pela mesma câmera WebGL.
  const floating={
    stickers:[['heart',-.78,.24,.26,-.20],['paw-print',.77,.68,.22,.20],['zap',-.65,.96,.19,-.15]],
    community:[['users-round',-.82,.24,.22,-.18],['message-square',.78,.68,.23,.17],['user-round',-.65,.96,.22,-.15],['message-circle-heart',.83,.17,.28,-.12]],
    celebration:[['sparkle',-.76,.85,.32,0],['sparkle',.66,1.01,.28,.3],['sparkle',.89,.42,.24,-.2],['sparkle',-.88,.35,.21,.15]]
  };
  const brooch=tile=>({tile,x:0,y:-.55,z:.63,size:.15,roll:0,hands:false,opacity:1});
  function sceneProps(name,strength,u,celebrate){
    if(strength<.035)return [];
    const props=[];
    const add=(tile,x,y,z,size,roll=0,hands=false)=>props.push({tile,x,y,z,size,roll,hands,opacity:strength});
    if(name==='shield'&&rig.grip<=.1){
      add('shield-large',0,.21,.085,compact?.25:.39,0,true);
    }else if(compact&&objects[name]&&rig.grip<=.1){
      // A pose de comunidade abre as asas: o símbolo é um emblema no peito,
      // não um objeto suspenso entre as pontas (que podem subir até o rosto).
      if(name==='community')add(objects[name],0,-.49,.62,.22);
      else add(objects[name],0,.13,.065,.25,inspectAngle(name,u)*Math.PI/180,true);
    }
    if(!compact){
      for(const key of [name,celebrate?'celebration':'']){
        for(const [i,[tile,x,y,z,roll]] of (floating[key]||[]).entries()){
          const bob=.055*Math.sin(u*3+i*1.3);
          add(tile,x,y+bob,z,key==='celebration'?.105:.145,roll);
        }
      }
    }
    return props;
  }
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
  const initialPoster=poster.src;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let visible=false,started=false,draw,frame=0,last=0;
  let yaw=.23,pitch=-.065,target=.23,tilt=-.065,drag=null,release=0,reaction=0;
  const active=()=>visible&&!document.hidden&&!disposed;
  function wake(){
    if(draw&&active()&&!frame)frame=requestAnimationFrame(render);
  }
  let gazeX=0,gazeY=0;
  const rig={grip:0,hat:0,mouth:.075,tongue:0,left:.41,right:.41,forward:0,look:0,roll:0,blink:0,breath:0,game:0,steer:0};
  const buttons=[...stage.querySelectorAll('.tico-feature')];
  const effects=[...stage.querySelectorAll('.tico-effects')];
  const jokes=['scratch','suspicious','sneeze','trip','impatient','offended','laugh'];
  const reactions=actions||['wink','jump','salute','dance','curious','heart','surprise','bow',...jokes];
  const spontaneous=['yawn','stretch','glance','adjust','greeting',...(!compact?jokes:[])];
  const durations={greeting:2450,stickers:3050,shield:3100,games:3600,community:3150,
    clap:2600,point:2400,medal:2900,trophy:3100,search:3100,clipboard:2600,repair:3000,card:2700,announce:3100,trainer:3100,privacy:3000,waiting:2600,
    wink:2200,jump:1600,salute:3000,dance:3100,curious:2300,heart:2700,surprise:2100,bow:2350,
    yawn:2900,stretch:2800,glance:2500,adjust:1800,scratch:3100,
    suspicious:2800,sneeze:2600,trip:3000,impatient:3200,offended:3100,laugh:2900};
  const bag=[];
  let previous='',streak=0,special=false,lastClick=-Infinity,gameOutcome=-1;
  function respond(){
    if(stage.scene?.react()){
      window.TicoWorldDialogue?.stop();transition('idle');
      stage.dispatchEvent(new Event('tico-cap-action'));wake();return;
    }
    if(privacy||clock<priorityUntil)return;
    if(!bag.length)bag.push(...reactions);
    let choices=bag.filter(name=>name!==previous&&name!==state);
    // Um clique interrompe inclusive uma gag espontânea, sem repetir a mesma pose.
    if(!choices.length){
      bag.splice(0,bag.length,...reactions);
      choices=bag.filter(name=>name!==previous&&name!==state);
    }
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
    const curious=amount('curious'),salute=amount('salute'),scratch=amount('scratch');
    const suspicious=amount('suspicious'),sneeze=amount('sneeze'),trip=amount('trip');
    const impatient=amount('impatient'),offended=amount('offended'),giggle=amount('laugh');
    // Antecipação, ação e recuperação são fases distintas de cada gag.
    const sniff=sneeze*(still?.55:Math.exp(-((u-.76)**2)/.085));
    const sneezeBurst=sneeze*(still?.65:Math.exp(-((u-1.23)**2)/.028));
    const stumble=trip*(still?.65:Math.exp(-((u-1.28)**2)/.11));
    const recover=trip*(still?0:Math.exp(-((u-1.88)**2)/.10));
    const tripLean=.25*stumble-.14*recover;
    const tap=impatient*(still?.6:Math.pow(Math.max(0,Math.sin(11*u)),3));
    const affront=offended*(1-smooth((u-1.90)/.60));
    const reveal=offended*(still?.6:smooth((u-1.95)/.25)*smooth((2.65-u)/.35));
    const chuckleBeat=giggle*(still?.6:.50+.50*Math.abs(Math.sin(12*u)));
    const yawn=amount('yawn'),stretch=amount('stretch'),glance=amount('glance');
    // Reações lúdicas, sem representar uma vitória ou derrota real do usuário.
    const gameResult=still?0:amount('games')*smooth((u-2.20)/.44);
    const victory=gameOutcome>0?gameResult:0,defeat=gameOutcome<0?gameResult:0;
    const surprise=amount('surprise')*(still?1:1-smooth((u-.75)/.55));
    const smile=amount('surprise')-surprise;
    const beat=dance*Math.sin(7*u);
    const stickers=amount('stickers'),games=amount('games'),guard=amount('shield');
    const joy=Math.max(stickers,heart,smile,amount('community'),wink,victory,giggle,reveal);
    const laugh=Math.max(dance,stickers,special?strength:0,.72*victory,giggle);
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
    blend('wink',Math.max(wink*(still?1:smooth((u-.42)/.18)*smooth((1.38-u)/.23)),reveal));
    blend('eyeX',(context==='world'?.033*point:0)+.031*(glance*Math.sin(3*u)+curious)+.01*playing-.026*scratch*Math.cos(3.8*u)+.056*suspicious*Math.sin(4.8*u)-.025*affront+gazeX*(1-strength));
    blend('focus',-.009*games-.005*curious+.004*surprise);
    blend('eyeY',.025*(salute+curious)-.018*bow-.021*games+.025*sniff-.025*stumble+gazeY*(1-strength));
    blend('brow',.044*curious+.025*wink+.011*playing+.032*defeat+.037*scratch+.055*suspicious-.032*impatient-.042*affront+.039*stumble);
    blend('raise',.034*surprise-.018*yawn-.016*guard+.012*joy+.024*defeat+.038*sniff-.035*affront+.04*stumble);
    blend('smile',.19*joy+.105*laugh-.52*surprise-.34*yawn-.12*guard-.32*defeat+.16*scratch-.26*impatient-.36*affront-.16*suspicious-.18*sneezeBurst);
    const trainerVoice=context==='world'&&!still?Math.max(0,Math.min(1,Number(stage.dataset.speechMouth)||0)):0;
    const opening=Math.max(.075,.32*joy,.94*surprise,.98*yawn,.88*chuckle,.72*trainerVoice,
      .64*syllable,.44*jump,.14*games+.06*playing,.45*victory,.29*defeat,.92*sneezeBurst,.68*sniff,.61*stumble);
    blend('mouth',opening);
    blend('tongue',smooth((opening-.32)/.39)*Math.max(yawn,chuckle,syllable,.45*jump,.44*surprise));
    const bounce=still?0:jump*(Math.exp(-((u-.31)**2)/.017)+Math.exp(-((u-1.22)**2)/.014));
    blend('squash',.078*bounce+.026*Math.abs(beat)+.085*sneezeBurst+.085*stumble+.043*chuckleBeat);
    blend('stepL',.117*Math.max(0,beat)+.042*flight*jump+.115*stumble);
    blend('stepR',.117*Math.max(0,-beat)+.034*flight*jump+.086*recover+.066*tap);
    blend('flex',.16*(wink+stickers+amount('greeting'))*Math.sin(10*u-.7)-.14*games+.075*beat-.08*salute+.19*stumble*Math.sin(12*u)+.055*chuckleBeat);
    blend('nod',.53*bow+.155*salute*smooth((u-.98)/.45)*smooth((2.05-u)/.43)-.12*yawn+.07*curious+.052*chuckle+.03*syllable+.12*defeat-.06*victory-.15*sniff+.42*sneezeBurst-.12*stumble+.08*recover+.04*impatient+.07*chuckleBeat);
    blend('sway',.115*beat-.05*curious+tripLean+.055*giggle*Math.sin(9*u));
    blend('heart',heart);
    // A gag gira o personagem no próprio referencial; o giro do usuário continua livre.
    blend('scratch',scratch);
    blend('scratchRub',still?0:scratch*Math.sin(15*u)*smooth((u-.62)/.25)*smooth((2.55-u)/.30));
    blend('scratchTurn',scratch*1.85);
    blend('crossWings',Math.max(impatient,.76*affront));
    blend('bellyHold',giggle);
    blend('sneezePulse',sneezeBurst);
    const framing=variant?strength:Math.max(salute,rig.hat);
    blend('zoom',(variant ? .286:.205)*framing+(variant?0:.122*jump)+.045*stretch+.12*trip);
    blend('extraRoll',.12*inspect+.07*clap*Math.sin(12*u)+.27*curious+.065*beat+.085*wink-.09*scratch+.12*suspicious*Math.sin(4.8*u)-.10*affront+.12*stumble-.09*recover);
    blend('extraLook',.65*amount('privacy')+.26*inspect*Math.sin(3*u)-.22*point+.19*glance*Math.sin(3*u)-.2*curious-.73*scratch+.13*scratch*Math.sin(3.8*u)+.45*suspicious*Math.sin(4.8*u)+.58*affront);
    blend('extraLeft',-.44*present+.17*clap*Math.sin(14*u)+.065*playing+.65*dance+.44*beat+.86*jump+1.58*stretch-.42*heart+.32*surprise+.28*sniff+.55*sneezeBurst+1.0*stumble+.35*recover-.47*impatient-.42*affront-.39*giggle);
    blend('extraRight',.93*point-.44*present+.17*clap*Math.sin(14*u)+-.065*playing+.65*dance-.44*beat+.86*jump+1.58*stretch-.42*heart+.32*surprise+
      wink*(1.96+.24*Math.sin(10*u))+.45*sniff+.64*sneezeBurst+1.2*stumble+.25*recover-.47*impatient-.42*affront-.39*giggle);
    blend('extraForward',1.14*present+.38*amount('waiting')+.94*heart+.36*bow+.15*wink+.48*sniff+.20*sneezeBurst+.89*impatient+.72*affront+.87*giggle);
    blend('rise',jump*(variant ? .155*flight: .278*flight-.095)-(variant ? .285:.19)*framing-.075*bow+.032*Math.abs(beat)+.015*chuckle-.035*stumble+.06*recover+.045*sneezeBurst+.023*chuckleBeat);
    rig.blink=Math.max(rig.blink,amount("privacy"),.89*yawn,.91*bow,.58*chuckle,.15*joy,.94*sneezeBurst,.46*sniff,.58*affront,.85*chuckleBeat,.23*impatient,.19*suspicious);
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
    rig.capLift=seated*Math.max(-.017,spring('lift',height,.034*float+.05*pop+.052*(rig.sneezePulse||0),.052,dt));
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
    if(name==='games')gameOutcome*=-1;
    stage.dataset.pose=name;
    if(compact){if(draw)prop.hidden=true;else showProp(name);}
    elapsed=0;
    for(const button of buttons)button.setAttribute('aria-pressed',String(button.dataset.action===name));
    for(const effect of effects)effect.hidden=true;
    if(name!=='idle'){
      postpone();
      if(name!=='privacy'&&(reduced.matches||!draw))stillTimer=setTimeout(()=>transition('idle'),durations[name]);
    }
    if(!draw){
      if(name==='heart')poster.src=asset('tico-heart.webp');
      else if(compact)poster.src=initialPoster;
      else poster.src=asset(['stickers','shield','games','community'].includes(name)?'tico-'+name+'.webp':'tico-3d.webp');
    }
    if(!draw||reduced.matches)animate(0);
    wake();
  }
  function animate(dt){
    const still=!sample&&(reduced.matches||!draw);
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
    const ease=sample||still?1:1-Math.exp(-dt/65);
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
    // Entradas independentes e animadas, sem simular qualquer transação ou resultado real.
    const playing=still?0:rig.game;
    const press=(phase,freq)=>playing*Math.pow(Math.max(0,Math.sin(u*freq+phase)),5);
    rig.padLX=playing*.76*Math.sin(u*5.2);
    rig.padLY=playing*.70*Math.cos(u*4.1);
    rig.padRX=playing*.64*Math.sin(u*7.4+.7);
    rig.padRY=playing*.63*Math.cos(u*6.3+.9);
    rig.padA=press(0,10);rig.padB=press(1.8,8);
    rig.padX=press(3.1,7);rig.padY=press(4.4,6);
    rig.padL=press(.8,5);rig.padR=press(2.7,5.5);
    rig.padMood=still?0:gameOutcome*playing*smooth((u-2.20)/.44);
    rig.padLight=still?.83:.70+.30*playing*Math.abs(Math.sin(u*8));
    rig.props=draw?sceneProps(state,strength,u,special):[];
    if(badge&&draw)rig.props.push(brooch(badge));
    if(!prop.hidden){
      prop.style.opacity=strength;
      prop.style.transform='translate(-50%,'+(-35-strength*24+4*Math.sin(u*4))+'%) rotate('+(inspectAngle(state,u))+'deg)';
    }
    for(const effect of effects){
      if(draw){effect.hidden=true;continue;}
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
    if(sample){
      if(stage.onSample){stage.onSample(now);wake();}
      else paint();
      return;
    }
    stage.scene?.tick(dt,reduced.matches);
    const lift=animate(dt);
    // Centraliza o controle sem bloquear a rotação manual.
    draw(yaw-.17*rig.game+(rig.scratchTurn||0),pitch,lift,rig);
    if(!reduced.matches)wake();
  }
  function resize(){
    if(context==='world'&&stage.parentElement.classList.contains('land')){
      const scale=Math.min(1.6,devicePixelRatio,1280/Math.max(1,stage.clientWidth));
      const w=Math.round(stage.clientWidth*scale),h=Math.round(stage.clientHeight*scale);
      if(w&&h&&(canvas.width!==w||canvas.height!==h)){canvas.width=w;canvas.height=h;wake();}
      return;
    }
    const size=editor?512:Math.min(compact?340:900,Math.round(canvas.parentElement.clientWidth*Math.min(devicePixelRatio,2)));
    if(size&&canvas.width!==size){canvas.width=canvas.height=size;wake();}
  }
  function reset(){
    gazeX=gazeY=0;drag=null;target=.23;tilt=-.065;release=0;wake();
  }
  function fallback(){
    delete stage.dataset.live;stage.scene=null;
    drag=null;draw=null;poster.hidden=false;canvas.hidden=true;transition(compact?(publicEvent||actions?.[0]||'idle'):'idle');
    if(!reaction)hint.textContent='Selecione um recurso';
  }
  async function init(){
    if(!active()||started)return;
    started=true;
    try{
      await Promise.all([loadModel(),context==='world'?loadScene():null]);
      if(context==='world'&&!disposed)stage.scene=window.createBrazilScene(stage);
      if(disposed)return;
      draw=window.createTicoModel(canvas,!compact||editor||context==='games',asset('tico-props.svg'));
      const renderer=draw;
      renderer.ready?.then(()=>{if(draw===renderer)wake();});
      resize();
      draw(yaw,pitch,0,rig);
      canvas.hidden=false;poster.hidden=true;
      if(stage.scene){stage.dataset.live='true';stage.dispatchEvent(new Event('tico-world-ready'));}
      if(!reaction){
        hint.textContent='Toque no Tico ou arraste para girar';
        transition(privacy?'privacy':publicEvent||actions?.[0]||(reduced.matches?'idle':'greeting'));
      }else if(state!=='idle')transition(state);
      sizeObserver=new ResizeObserver(resize);sizeObserver.observe(canvas.parentElement);
      canvas.addEventListener('webglcontextlost',()=>{stage.dispatchEvent(new Event('tico-stop'));fallback();});
    }catch{fallback();}
    wake();
  }
  function sync(){
    stage.querySelectorAll('button').forEach(button=>button.style.animationPlayState=active()?'running':'paused');
    if(!active()){if(stage.onSample)stage.dispatchEvent(new Event('tico-stop'));cancelAnimationFrame(frame);frame=0;last=0;return;}
    if(!started)(window.TicoInteligente?.scheduleIdle||window.requestIdleCallback?.bind(window)||queueMicrotask)(init);
    wake();
  }
  let sizeObserver,observer;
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
  if(context==='world')stage.addEventListener('tico-trainer-voice',wake);
  function react(name,confirmed=false){
    if(disposed||privacy||!Object.hasOwn(durations,name))return;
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
  const camera=(da,dz,home=false)=>{
    const scene=stage.scene;
    if(!scene)return;
    scene.angle=home?0:Math.max(-.64,Math.min(.64,scene.angle+da));
    scene.zoom=home?1:Math.max(.84,Math.min(1.24,scene.zoom+dz));
    stage.dataset.camera=[scene.angle.toFixed(2),scene.zoom.toFixed(2)].join(',');
    wake();
  };
  if(context==='world'){
    const capControls=document.getElementById('cap-actions'),capPicker=document.getElementById('cap-action-picker'),capPlay=document.getElementById('cap-action-play'),capStatus=document.getElementById('cap-action-status');
    function updateCapControls(){
      if(!capControls||!capPicker||!capPlay)return;
      capControls.hidden=stage.dataset.model!=='capivara'||!stage.scene;
      capPlay.disabled=reduced.matches||capControls.hidden;
      if(capControls.hidden)return;
      if(!capPicker.options.length){
        for(const group of ['Capivara','Tico e capivara']){
          const g=document.createElement('optgroup');g.label=group;
          for(const item of stage.scene.actions.filter(a=>a.group===group))g.append(new Option(item.label,String(item.id)));
          capPicker.append(g);
        }
      }
      capPlay.disabled=reduced.matches;
      if(capStatus)capStatus.textContent=reduced.matches?'Movimento reduzido ativo.':'Escolha uma animação ou toque nos personagens.';
    }
    stage.addEventListener('tico-cap-action',()=>{if(capPicker&&stage.dataset.capAction!==undefined){capPicker.value=stage.dataset.capAction;if(capStatus)capStatus.textContent=stage.scene.actions[Number(capPicker.value)]?.label||'';}});
    capPlay?.addEventListener('click',()=>{if(!stage.scene||stage.dataset.model!=='capivara'||reduced.matches)return;window.TicoWorldDialogue?.stop();transition('idle');stage.scene.react(Number(capPicker.value));stage.dispatchEvent(new Event('tico-cap-action'));wake();});
    stage.addEventListener('tico-world-ready',updateCapControls);
    reduced.addEventListener('change',updateCapControls);
    stage.addEventListener('tico-species',()=>{camera(0,0,true);stage.scene?.react(stage.dataset.model==='capivara'?0:undefined);updateCapControls();});
    canvas.setAttribute('aria-label','Tico e fauna brasileira. Setas giram, mais e menos ajustam a câmera. Enter chama o animal.');
    for(const b of document.querySelectorAll('[data-camera-action]')){
      b.addEventListener('click',()=>camera(Number(b.dataset.turn||0),Number(b.dataset.zoom||0),b.dataset.cameraAction==='home'));
    }
  }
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
      if(stage.scene){
        camera((e.clientX-drag.x)*2.9/canvas.clientWidth,0);
        drag.x=e.clientX;return;
      }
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
    if(stage.scene&&['Home','ArrowLeft','ArrowRight','+','-','='].includes(e.key)){
      e.preventDefault();camera(e.key==='ArrowLeft'?-.21:e.key==='ArrowRight'?.21:0,
        ['+','='].includes(e.key)?.09:e.key==='-'?-.09:0,e.key==='Home');return;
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
  // A prévia usa o mesmo rig em um instante absoluto, inclusive na exportação.
  function paint(){
    if(!draw||!sample||disposed)return poster;
    const {pose,phase,angle,expression,shirt,prop:tile}=sample;
    state=pose;gameOutcome=0;variant='';pending=null;special=false;
    elapsed=clock=phase*(duration()||2500);
    nextBlink=nextWave=Infinity;
    gazeX=gazeY=0;
    const lift=animate(0);
    rig.jersey=['classic','mint','blue'].indexOf(shirt);
    if(expression==='joy')rig.mouth=.48;
    if(expression==='surprise')rig.mouth=.93;
    if(tile && tile!=='none')rig.props.push(brooch(tile));
    draw(angle,-.065,lift,rig);
    return canvas;
  }
  if(editor){
    stage.requestSample=()=>{if(!active()||!draw)return false;wake();return true;};
    stage.sampleFrame=options=>{
      sample=options;
      if(!draw)poster.src=asset(['games','heart','community'].includes(options.pose)?'tico-'+options.pose+'.webp':'tico-3d.webp');
      return paint();
    };
    canvas.style.pointerEvents='none';
    canvas.setAttribute('aria-label','Prévia do Tico');
    canvas.removeAttribute('role');canvas.removeAttribute('tabindex');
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

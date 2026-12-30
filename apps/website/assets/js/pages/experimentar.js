'use strict';
(async()=>{
  const $=id=>document.getElementById('demo-'+id);
  const input=$('input'),log=$('history'),options=$('options'),category=$('category');
  const catalog=await window.TicoPublicCatalog.readPublicCatalog(window.fetch.bind(window),
    'assets/data/command-catalog.json',window.TicoCommandCatalog.normalizeCommandCatalog);
  if(!catalog){
    $('status').textContent='Não foi possível carregar os comandos. Recarregue a página ou consulte o catálogo.';
    $('reset').disabled=category.disabled=true;
    return;
  }
  let demo,active=-1,last='',lastTime=0,audio;
  function element(tag,text,cls){
    const el=document.createElement(tag);
    if(text)el.textContent=text;
    if(cls)el.className=cls;
    return el;
  }
  function icon(name){
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
    const use=document.createElementNS(svg.namespaceURI,'use');
    use.setAttribute('href','assets/icons/tico.svg#'+name);
    svg.setAttribute('class','tico-icon');svg.setAttribute('aria-hidden','true');svg.append(use);return svg;
  }
  function button(label,fn){
    const el=element('button',label);el.type='button';el.onclick=fn;return el;
  }
  function play(scene){
    scene.classList.remove('playing');void scene.offsetWidth;scene.classList.add('playing');
    try{
      audio??=new AudioContext();
      if(audio.state==='suspended')audio.resume();
      if(audio.busyUntil>audio.currentTime)return;
      const tone=audio.createOscillator(),gain=audio.createGain(),t=audio.currentTime;
      tone.frequency.setValueAtTime(370,t);tone.frequency.exponentialRampToValueAtTime(970,t+.13);
      gain.gain.setValueAtTime(.001,t);gain.gain.exponentialRampToValueAtTime(.095,t+.015);
      gain.gain.exponentialRampToValueAtTime(.001,t+.28);
      tone.connect(gain).connect(audio.destination);tone.start();tone.stop(t+.3);audio.busyUntil=t+.3;
    }catch{$('status').textContent='Áudio indisponível neste navegador.';}
  }
  function sample(type){
    const scene=element('div',null,'demo-scene '+type);
    const plane=element('span','➤','demo-plane');plane.setAttribute('aria-hidden','true');scene.append(plane);
    scene.setAttribute('aria-label','Avião de papel '+(type==='cut'?'sem fundo':'ao pôr do sol'));
    scene.setAttribute('role','img');
    if(type==='source'||type==='sound'){
      const control=button(type==='source'?'Reproduzir exemplo':'Ouvir figurinha',()=>play(scene));
      control.prepend(icon('play'));scene.removeAttribute('role');scene.append(control);
    }
    return scene;
  }
  function bubble(author,text,cls='bot',result={}){
    const el=element('div',null,'demo-bubble '+cls);
    el.append(element('strong',author));
    if(result.title)el.append(element('b',result.title));
    if(result.media)el.append(sample(result.media));
    el.append(element('div',text));
    if(result.catalog){const link=element('a','Consultar comandos ↗');link.href='comandos.html';el.append(link);}
    log.append(el);
    while(log.childElementCount>32)log.firstElementChild.remove();
    log.scrollTop=log.scrollHeight;
  }
  function closeOptions(){
    active=-1;options.hidden=true;options.replaceChildren();
    input.setAttribute('aria-expanded','false');input.removeAttribute('aria-activedescendant');
  }
  function choices(values){
    $('choices').replaceChildren(...values.map(value=>button(value,()=>send(value,true))));
  }
  function send(raw,quick=false){
    const value=raw.trim().slice(0,160),time=performance.now();
    if(!value||value===last&&time-lastTime<450)return;
    last=value;lastTime=time;closeOptions();input.value='';
    const event=quick&&demo.event(value);
    if(event)bubble(event.author,event.message,'friend');
    else bubble('Você',value,'mine');
    const result=event||demo.reply(value);
    bubble('Tico',result.text,'bot',result);
    choices(result.choices||[]);
    if(matchMedia('(max-width: 740px)').matches)$('form').closest('section').scrollIntoView({block:'nearest'});
    if(!quick||matchMedia('(min-width: 741px)').matches)input.focus({preventScroll:true});
  }
  function cards(){
    $('examples').replaceChildren();
    for(const {item,icon:name,label,value} of demo.examples){
      if(category.value&&category.value!==item.category)continue;
      const card=button('',()=>send(value,true));
      card.append(icon(name),element('span',label),element('code','/'+item.command));
      $('examples').append(card);
    }
  }
  function reset(){
    demo=window.TicoDemo.createDemo(catalog);
    last='';category.value='';input.value='';closeOptions();cards();log.replaceChildren();
    bubble('Lia','Será que dá pra transformar isso em figurinha com som?','friend',{media:'source'});
    bubble('Tico','Toque em /sa para responder ao clipe da Lia. Ou escolha outro comando para começar.');
    choices(['/sa','/perfil','/quiz']);
    $('status').textContent='Grupo fictício · Só as últimas 32 mensagens ficam na tela. Recarregar apaga a conversa.';
  }
  reset();
  for(const {id,label} of catalog.categories)if(demo.examples.some(x=>x.item.category===id))category.add(new Option(label,id));
  category.onchange=cards;
  input.disabled=$('form').querySelector('button').disabled=false;
  $('reset').onclick=()=>{reset();input.focus({preventScroll:true});};
  $('form').onsubmit=e=>{e.preventDefault();send(input.value);};
  function choose(value){input.value=value+' ';closeOptions();input.focus();}
  input.onfocus=()=>{
    const form=$('form');
    if(form.getBoundingClientRect().bottom>innerHeight-108)form.scrollIntoView({block:'nearest'});
  };
  input.oninput=()=>{
    closeOptions();
    demo.complete(input.value).forEach(({value,description},i)=>{
      const option=element('div');option.id='demo-option-'+i;option.setAttribute('role','option');
      option.append(element('code',value),element('span',description));
      option.onpointerdown=e=>e.preventDefault();option.onclick=()=>choose(value);options.append(option);
    });
    options.hidden=!options.children.length;input.setAttribute('aria-expanded',String(!options.hidden));
  };
  input.onkeydown=e=>{
    if(e.isComposing)return;
    if(e.key==='Enter'&&e.repeat){e.preventDefault();return;}
    if(options.hidden)return;
    if(e.key==='Escape')closeOptions();
    if(['ArrowDown','ArrowUp'].includes(e.key)){
      e.preventDefault();const count=options.children.length;
      active=e.key==='ArrowDown'?(active+1)%count:active<=0?count-1:active-1;
      for(const el of options.children)el.setAttribute('aria-selected',String(el===options.children[active]));
      input.setAttribute('aria-activedescendant',options.children[active].id);
    }else if(e.key==='Enter'&&active>=0){e.preventDefault();choose(options.children[active].firstChild.textContent);}
  };
  input.onblur=closeOptions;
  window.addEventListener('pagehide',()=>{audio?.close();audio=null;});
})();

'use strict';
(() => {
  const labels = {
    operational:['Operacional','O indicador monitorado está disponível.'],
    partial:['Disponibilidade parcial','Há uma limitação confirmada em parte dos recursos.'],
    unavailable:['Indisponível','Uma interrupção foi confirmada.'],
    maintenance:['Em manutenção','Há manutenção confirmada.'],
    unknown:['Não foi possível verificar','Faltam dados recentes ou confiáveis.']
  };
  const components = {
    whatsapp:['Bot no WhatsApp','Conexão do Tico com o WhatsApp.'],
    web:['Plataforma web','Carregamento desta página no seu navegador.'],
    queries:['Perfil e ranking','Conexão para leitura de dados. As consultas individuais não são testadas.'],
    media:['Ferramentas de mídia','Ainda não há verificação independente das conversões.']
  };
  const byId = id => document.getElementById(id);
  const make = (tag, text) => {
    const node = document.createElement(tag);
    node.textContent = text;
    return node;
  };
  for(const [level,[name,detail]] of Object.entries(labels)){
    const term = make('dt',name);
    term.dataset.level = level;
    byId('legend').append(term,make('dd',detail));
  }
  const refresh = byId('refresh');
  const loaded = Date.now();
  const format = time => new Date(time).toLocaleString('pt-BR');
  let lastAttempt = 0, busy = false, nextCheck;
  const readings = {web:{level:'operational',time:loaded}};
  async function checkPage(){
    if(!lastAttempt)return;
    const controller = new AbortController();
    const timer=setTimeout(()=>controller.abort(),5500);
    try{
      const response=await fetch('status.html',{method:'HEAD',cache:'no-store',credentials:'omit',signal:controller.signal,redirect:'error'});
      if(!response.ok)throw Error();
      readings.web={level:'operational',time:Date.now()};
    }catch{readings.web={level:'unknown',time:readings.web.time,failed:true};}
    finally{clearTimeout(timer);}
  }
  async function read(key,base){
    const controller = new AbortController();
    const timer = setTimeout(()=>controller.abort(),5500);
    try {
      if(!base)throw Error();
      const response = await fetch(base+'/public/status',{
        signal:controller.signal,credentials:'omit',redirect:'error',referrerPolicy:'no-referrer'
      });
      if(!response.ok)throw Error();
      const data = await response.json();
      if(typeof data[key]!=='string'||!Object.hasOwn(labels,data[key])||
         !Number.isSafeInteger(data.checkedAt)||data.checkedAt<=0||data.checkedAt>Date.now()+30000)throw Error();
      readings[key] = {level:data[key],time:data.checkedAt};
    } catch {
      readings[key] = {level:'unknown',time:readings[key]?.time,failed:true};
    } finally { clearTimeout(timer); }
  }
  function render(){
    const grid = byId('components');
    grid.replaceChildren();
    const levels = [];
    for(const [key,[name,note]] of Object.entries(components)){
      const item = readings[key] || {};
      const time = item.time;
      const stale = time && (Date.now()-time>180000 || item.failed);
      const level = stale?'unknown':item.level||'unknown';
      levels.push(level);
      const card = document.createElement('article');
      const badge = make('strong',labels[level][0]);
      badge.dataset.level = level;
      card.append(make('h3',name),badge,make('p',note));
      if(time)card.append(make('small',(stale?'Dados desatualizados · ':'')+format(time)));
      grid.append(card);
    }
    const known = levels.filter(level=>level!=='unknown');
    const overall = !known.length?'unknown':known.every(level=>level===known[0])?
      (known[0]==='operational' && known.length===1?'unknown':known[0]):'partial';
    byId('overall').dataset.level = overall;
    byId('overall').textContent = labels[overall][0];
    byId('coverage').textContent = 'Situação dos componentes verificados · '+known.length+' de '+levels.length+' com dados recentes.';
    byId('checked').textContent = lastAttempt?'Última tentativa de verificação · '+format(lastAttempt):'Verificando…';
  }
  async function update(){
    if(busy||Date.now()-lastAttempt<15000)return;
    busy=true;
    refresh.disabled=true;
    refresh.textContent='Verificando…';
    await Promise.all([checkPage(),read('whatsapp',window.TICO_API_BASE),read('queries',window.TICO_MEDIA_API_BASE)]);
    lastAttempt=Date.now();
    render();
    busy=false;
    refresh.textContent='Atualizar agora';
    clearTimeout(nextCheck);
    nextCheck=setTimeout(resume,120000);
    setTimeout(()=>{refresh.disabled=false;},15000);
  }
  refresh.addEventListener('click',update);
  render();
  update();
  function resume(){
    if(document.hidden||busy)return;
    render();
    if(Date.now()-lastAttempt>=120000)update();
  }

  document.addEventListener('visibilitychange',resume);
})();

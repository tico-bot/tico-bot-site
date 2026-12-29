/* Documentação pública: apenas dados do catálogo, nunca execução de comandos. */
(function (root) {
  'use strict';
  const SNAPSHOT = 'assets/data/command-catalog.json';
  const PAGE_SIZE = 12;
  const CONTEXT_LABEL = Object.freeze({
    private:'Conversa privada', group:'Grupo', both:'Privado e grupos', conditional:'Contexto variável',
  });
  const PERMISSION_LABEL = Object.freeze({
    everyone:'Todos os usuários', 'group-admin':'Admin do grupo', 'group-moderator':'Moderador do grupo', conditional:'Permissão variável',
  });
  const ACCESS_LABEL = Object.freeze({
    'free-group':'Gratuito no grupo', 'group-plan':'Requer plano de grupo', conditional:'Acesso variável no grupo',
  });
  const has = (obj, key) => typeof key === 'string' && Object.hasOwn(obj, key);
  const textValue = (v, max) => typeof v === 'string' && v.trim().length > 0 && v.length <= max && !/[\u0000-\u001f\u007f]/u.test(v);
  const idValue = v => typeof v === 'string' && /^[a-z0-9][a-z0-9_-]{0,79}$/.test(v);
  const bare = v => typeof v === 'string' && /^[\p{L}\p{N}][\p{L}\p{N}_-]{0,79}$/u.test(v);
  const commandText = v => textValue(v, 600) && /^\/[\p{L}\p{N}]/u.test(v);
  const validList = (v, max, predicate) => Array.isArray(v) && v.length <= max && v.every(predicate);

  function normalizeCommandCatalog(raw) {
    if (!raw || raw.schemaVersion !== 1 || raw.prefix !== '/' ||
        !Array.isArray(raw.categories) || raw.categories.length < 1 || raw.categories.length > 60 ||
        !Array.isArray(raw.commands) || raw.commands.length < 1 || raw.commands.length > 3000) return null;
    const categories = [], categoryIds = new Set();
    for (const item of raw.categories) {
      if (!item || !idValue(item.id) || categoryIds.has(item.id) || !textValue(item.label, 100) ||
          !(item.description == null || textValue(item.description, 500))) return null;
      categoryIds.add(item.id);
      categories.push({id:item.id,label:item.label,description:item.description ?? null});
    }
    const commands = [], seen = new Set();
    for (const item of raw.commands) {
      if (!item || !idValue(item.id) || seen.has(item.id) || !bare(item.command) ||
          !categoryIds.has(item.category) || !textValue(item.description, 1000) || !commandText(item.usage) ||
          !validList(item.aliases, 60, bare) || !validList(item.examples, 15, commandText) ||
          !(item.notes == null || validList(item.notes, 15, v => textValue(v, 900))) ||
          !has(CONTEXT_LABEL,item.context) || !has(PERMISSION_LABEL,item.permission) || !has(ACCESS_LABEL,item.access)) return null;
      seen.add(item.id);
      commands.push({
        id:item.id,command:item.command,category:item.category,description:item.description,
        aliases:[...new Set(item.aliases)].filter(alias => alias !== item.command),usage:item.usage,examples:[...item.examples],
        context:item.context,permission:item.permission,access:item.access,notes:[...(item.notes ?? [])],
      });
    }
    // Resumo opcional para aceitar respostas de versões anteriores da API.
    const rawCounts=raw.counts;
    let counts=null;
    if(rawCounts!=null){
      const fields=['primaryCommands','aliases','totalNames','documentedActions','categories'];
      if(!fields.every(key=>Number.isSafeInteger(rawCounts[key])&&rawCounts[key]>=0)||
          rawCounts.primaryCommands>commands.length||rawCounts.totalNames!==rawCounts.primaryCommands+rawCounts.aliases||
          rawCounts.documentedActions!==commands.length||rawCounts.categories!==categories.length||
          rawCounts.totalNames>commands.length*61) return null;
      counts=Object.fromEntries(fields.map(key=>[key,rawCounts[key]]));
    }
    return {schemaVersion:1,prefix:'/',categories,commands,counts};
  }

  function fold(value) {
    return String(value ?? '').normalize('NFD').replace(/\p{M}+/gu,'').toLocaleLowerCase('pt-BR').trim();
  }
  function searchCatalog(catalog, filters = {}) {
    const query = fold(filters.query).replace(/(^|\s)[!/.#,]+(?=[\p{L}\p{N}])/gu,'$1');
    const words = query.split(/\s+/u).filter(Boolean);
    const categoryNames = new Map(catalog.categories.map(c => [c.id,c]));
    const contextMatches = (context, requested) => !requested || context === requested ||
      (context === 'both' && ['private','group'].includes(requested));
    const matches = [];
    for (const command of catalog.commands) {
      if ((filters.category && command.category !== filters.category) ||
          !contextMatches(command.context, filters.context) ||
          (filters.permission && command.permission !== filters.permission) ||
          (filters.access && (command.context === 'private' || command.access !== filters.access))) continue;
      const category = categoryNames.get(command.category);
      const names = [command.command,...command.aliases].map(fold);
      const index = fold([command.command,...command.aliases,category?.label,category?.description,
        command.description,command.usage,...command.examples,...command.notes,
        CONTEXT_LABEL[command.context],PERMISSION_LABEL[command.permission],ACCESS_LABEL[command.access]].join(' '));
      const tokens = index.split(/[^\p{L}\p{N}_-]+/u).filter(Boolean);
      if (!words.every(word => word.length <= 2
        ? names.some(name => name.startsWith(word)) || tokens.includes(word)
        : index.includes(word))) continue;
      const score = !query ? 0 : names[0] === query ? 4 : names.includes(query) ? 3 :
        names.some(name => name.startsWith(query)) ? 2 : 1;
      matches.push({command,score});
    }
    if (query) matches.sort((a,b) => b.score-a.score || a.command.command.localeCompare(b.command.command,'pt-BR'));
    return matches.map(item => item.command);
  }

  function pageOf(items, requested, limit = PAGE_SIZE) {
    const pages = Math.max(1,Math.ceil(items.length/limit));
    const page = Math.min(pages, Math.max(1,Number.isSafeInteger(requested) ? requested : 1));
    return {page,pages,items:items.slice((page-1)*limit,page*limit),total:items.length};
  }
  function el(doc,tag,className,content) {
    const node=doc.createElement(tag);
    if(className) node.className=className;
    if(content!==undefined) node.textContent=content;
    return node;
  }
  function renderCard(win, entry, prefix, category) {
    const doc=win.document;
    const card=el(doc,'article','command-card');
    card.dataset.commandId=entry.id;
    const top=el(doc,'div','command-card-top');
    const title=el(doc,'h3','',prefix+entry.command);
    top.append(title,el(doc,'span','command-category-label',category.label));
    const badges=el(doc,'div','command-badges');
    badges.append(el(doc,'span','command-badge',CONTEXT_LABEL[entry.context]),
      el(doc,'span','command-badge'+(['group-admin','group-moderator'].includes(entry.permission)?' command-badge--admin':''),PERMISSION_LABEL[entry.permission]));
    if(entry.context!=='private') badges.append(el(doc,'span','command-badge'+(entry.access==='free-group'?' command-badge--free':entry.access==='group-plan'?' command-badge--plan':''),ACCESS_LABEL[entry.access]));
    const syntax=el(doc,'div','command-syntax');
    syntax.append(el(doc,'span','command-label','Sintaxe'),el(doc,'code','',entry.usage));
    card.append(top,badges,el(doc,'p','command-description',entry.description),syntax);
    if(entry.aliases.length){
      const aliases=el(doc,'div','command-aliases');
      aliases.append(el(doc,'span','command-label','Atalhos'));
      for(const alias of entry.aliases) aliases.append(el(doc,'code','',prefix+alias));
      card.append(aliases);
    }
    if(entry.examples.length){
      const examples=el(doc,'div','command-examples');
      examples.append(el(doc,'span','command-label','Exemplos e modelos'));
      const feedback=el(doc,'p','command-copy-status','');
      feedback.setAttribute('role','status');
      for(const value of entry.examples){
        const row=el(doc,'div','command-example');
        const code=el(doc,'code','',value);
        const model = /<[^<>]+>|\[[^\[\]]+\]/u.test(value);
        const presentation=el(doc,'div','command-example-content');
        presentation.append(el(doc,'span','command-label',model?'Modelo de comando':'Exemplo de uso'),code);
        const button=el(doc,'button','com-btn',model?'Copiar modelo':'Copiar');
        button.type='button';
        button.setAttribute('aria-label',(model?'Copiar modelo de ':'Copiar exemplo de ')+prefix+entry.command+': '+value);
        button.addEventListener('click',async()=>{
          try{
            if(!win.navigator.clipboard?.writeText) throw new Error('Clipboard indisponível');
            await win.navigator.clipboard.writeText(value);
            feedback.textContent=model?'Modelo copiado. Substitua os campos indicados antes de enviar ao Tico.':'Exemplo copiado. Revise antes de enviar ao Tico.';
          }catch{
            feedback.textContent=model?'Selecione o modelo e copie manualmente.':'Selecione o exemplo e copie manualmente.';
            if(win.getSelection&&doc.createRange){
              const range=doc.createRange();range.selectNodeContents(code);
              const selection=win.getSelection();selection.removeAllRanges();selection.addRange(range);
            }
          }
        });
        row.append(presentation,button);examples.append(row);
      }
      examples.append(feedback);card.append(examples);
    }
    if(entry.notes.length){
      const notes=el(doc,'ul','command-notes');
      for(const note of entry.notes) notes.append(el(doc,'li','',note));
      card.append(notes);
    }
    return card;
  }

  function formatCatalogSource(data,kind) {
    const origin=kind==='live'?'Documentação oficial consultada agora.':
      kind==='offline'?'Documentação da publicação · consulta ao vivo indisponível.':'Documentação da publicação.';
    const totals=data?.counts;
    return totals ? origin+' '+totals.totalNames.toLocaleString('pt-BR')+' comandos e atalhos · '+totals.documentedActions.toLocaleString('pt-BR')+' ações documentadas.' : origin;
  }

  async function init(win) {
    const doc=win.document, list=doc.getElementById('command-list');
    if(!list)return;
    const source=doc.getElementById('command-source'), count=doc.getElementById('command-results-count');
    const empty=doc.getElementById('command-empty'), error=doc.getElementById('command-error');
    const controls={
      query:doc.getElementById('command-search'),category:doc.getElementById('command-category'),
      context:doc.getElementById('command-context'),permission:doc.getElementById('command-permission'),access:doc.getElementById('command-access')
    };
    const clear=doc.getElementById('command-clear'), prev=doc.getElementById('command-prev'), next=doc.getElementById('command-next');
    const pagination=doc.getElementById('command-pagination'), label=doc.getElementById('command-page-label');
    const publicCatalog=win.TicoPublicCatalog || win.TicoCommercialPlans;
    let catalog=null, page=1, loading=false;
    const initialQuery=new URLSearchParams(win.location.search).get('q');
    if(initialQuery&&initialQuery.length<=80)controls.query.value=initialQuery;
    const setEnabled=enabled=>{for(const control of Object.values(controls)) control.disabled=!enabled; clear.disabled=!enabled;};
    const filters=()=>Object.fromEntries(Object.entries(controls).map(([name,node])=>[name,node.value]));
    const render=()=>{
      if(!catalog)return;
      const matches=searchCatalog(catalog,filters()), view=pageOf(matches,page);
      page=view.page;
      const categories=new Map(catalog.categories.map(c=>[c.id,c]));
      list.replaceChildren(...view.items.map(entry=>renderCard(win,entry,catalog.prefix,categories.get(entry.category))));
      count.textContent=matches.length===1?'1 resultado':matches.length+' resultados';
      empty.hidden=matches.length!==0;
      error.hidden=true;
      pagination.hidden=view.pages<=1||matches.length===0;
      prev.disabled=page<=1;next.disabled=page>=view.pages;
      label.textContent='Página '+page+' de '+view.pages;
      clear.disabled=!Object.values(filters()).some(Boolean);
    };
    const reset=()=>{
      for(const [name,control] of Object.entries(controls)){
        control.value='';
        if(name!=='query')win.TicoCustomSelects?.refresh(control);
      }
      page=1;render();controls.query.focus();
    };
    const show=(data,kind)=>{
      const previous=controls.category.value;
      catalog=data;
      const options=[el(doc,'option','','Todas')];options[0].value='';
      for(const category of catalog.categories){
        const option=el(doc,'option','',category.label);option.value=category.id;options.push(option);
      }
      controls.category.replaceChildren(...options);
      controls.category.value=catalog.categories.some(c=>c.id===previous)?previous:'';
      setEnabled(true);for(const [name,control] of Object.entries(controls)){if(name!=='query')win.TicoCustomSelects?.refresh(control);}render();
      source.textContent=formatCatalogSource(data,kind);
    };
    const load=async()=>{
      if(loading)return;
      loading=true;
      error.hidden=true;empty.hidden=true;
      if(!catalog){source.textContent='Carregando a documentação…';setEnabled(false);}
      try{
        if(!publicCatalog?.readPublicCatalog)throw new Error('Catálogo indisponível');
        const fetchFn=win.fetch.bind(win);
        const published=await publicCatalog.readPublicCatalog(fetchFn,SNAPSHOT,normalizeCommandCatalog);
        if(published&&!catalog)show(published,'snapshot');
        const url=publicCatalog.liveURL(win,'commands');
        const current=url?await publicCatalog.readPublicCatalog(fetchFn,url,normalizeCommandCatalog):null;
        if(current)show(current,'live');
        else if(catalog)source.textContent=formatCatalogSource(catalog,'offline');
        else{
          source.textContent='Não foi possível carregar o catálogo.';
          count.textContent='';error.hidden=false;pagination.hidden=true;
        }
      }catch{
        if(catalog) source.textContent=formatCatalogSource(catalog,'offline');
        else {source.textContent='Não foi possível carregar o catálogo.';error.hidden=false;}
      }finally{loading=false;}
    };
    doc.getElementById('command-form').addEventListener('submit',event=>event.preventDefault());
    controls.query.addEventListener('input',()=>{page=1;render();});
    for(const [name,control] of Object.entries(controls)){
      if(name!=='query')control.addEventListener('change',()=>{page=1;render();});
    }
    clear.addEventListener('click',reset);
    doc.getElementById('command-empty-clear').addEventListener('click',reset);
    doc.getElementById('command-retry').addEventListener('click',load);
    const paginate=delta=>{page+=delta;render();doc.getElementById('command-heading').scrollIntoView({block:'start'});};
    prev.addEventListener('click',()=>paginate(-1));next.addEventListener('click',()=>paginate(1));
    await load();
  }

  const exported={normalizeCommandCatalog,fold,searchCatalog,pageOf,PAGE_SIZE,formatCatalogSource};
  if(typeof module==='object'&&module.exports)module.exports=exported;
  else if(root?.document){root.TicoCommandCatalog=Object.freeze(exported);init(root);}
})(typeof window!=='undefined'?window:null);

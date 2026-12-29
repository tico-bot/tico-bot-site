'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ROOT = path.join(__dirname,'..');
const SITE = path.join(ROOT,'apps/website');
const { normalizeCommandCatalog,searchCatalog,fold,pageOf,PAGE_SIZE,formatCatalogSource } = require('../apps/website/assets/js/pages/command-catalog.js');
const { liveURL,readPublicCatalog } = require('../apps/website/assets/js/pages/commercial-plans.js');
const fixture = {
  schemaVersion:1,prefix:'/',
  categories:[{id:'tools',label:'Utilidades',description:'Consultas de informação'},{id:'group',label:'Moderação'}],
  commands:[
    {id:'clima',command:'clima',aliases:['tempo'],category:'tools',description:'Condições meteorológicas',usage:'/clima <cidade>',examples:['/clima Cuiabá'],context:'both',permission:'everyone',access:'free-group'},
    {id:'level',command:'level',aliases:['nível'],category:'tools',description:'Consultar pontuação',usage:'/level',examples:['/level'],context:'both',permission:'everyone',access:'conditional'},
    {id:'level-config',command:'level',aliases:[],category:'group',description:'Configurar sistema de níveis do grupo',usage:'/level on',examples:['/level on'],context:'group',permission:'group-admin',access:'group-plan',notes:['Depende do administrador.']},
    {id:'perfil',command:'perfil',aliases:[],category:'tools',description:'Ver seu perfil',usage:'/perfil',examples:['/perfil'],context:'private',permission:'everyone',access:'conditional'},
  ]
};
const data=normalizeCommandCatalog(fixture);
test('documentação pública acessível, navegação comercial e build integrado',()=>{
  const source=fs.readFileSync(path.join(SITE,'comandos.html'),'utf8');
  const build=fs.readFileSync(path.join(ROOT,'tools/build-site.cjs'),'utf8');
  assert.match(source,/lang="pt-BR"/);
  assert.match(source,/id="conteudo"/);
  assert.match(source,/rol[e]?="search"/);
  assert.match(source,/id="command-results-count" role="status" aria-live="polite"/);
  assert.match(source,/id="command-search" type="search"/);
  assert.match(build,/'comandos\.html'/);
  assert.doesNotMatch(source,/auth-guard|auth-pending|session-token|<script\b(?![^>]*\bsrc\s*=)|<style\b|\son[a-z]+\s*=/i);
  for(const page of ['tico.html','funcionalidades.html','planos.html']){
    const html=fs.readFileSync(path.join(SITE,page),'utf8');
    assert.ok((html.match(/href="comandos\.html"/g)||[]).length>=2,page);
  }
  const css=fs.readFileSync(path.join(SITE,'assets/css/pages/command-catalog.css'),'utf8');
  assert.match(css,/max-width:720px/);
  assert.match(css,/prefers-reduced-motion/);
});
test('validação recusa contrato inválido e ignora propriedades privadas/desconhecidas',()=>{
  const mutate=fn=>{const v=structuredClone(fixture);fn(v);return normalizeCommandCatalog(v);};
  assert.ok(data);
  assert.equal(mutate(v=>v.schemaVersion=9),null);
  assert.equal(mutate(v=>v.commands[0].permission='owner'),null);
  assert.equal(mutate(v=>v.commands[0].category='unknown'),null);
  assert.equal(mutate(v=>v.commands.push(v.commands[0])),null);
  assert.equal(mutate(v=>v.commands[0].usage='javascript:alert(1)'),null);
  assert.equal(mutate(v=>v.commands[0].examples=['https://invalid.example']),null);
  assert.equal(mutate(v=>v.commands[0].aliases=[{value:'tempo'}]),null);
  const safe=mutate(v=>{v.privateKey='private';v.commands[0].secret='secret';});
  assert.equal(safe.privateKey,undefined);
  assert.equal(safe.commands[0].secret,undefined);
});
test('preserva totais publicados e aceita a API anterior sem resumo',()=>{
  assert.equal(data.counts,null);
  const withCounts=structuredClone(fixture);
  withCounts.counts={primaryCommands:3,aliases:2,totalNames:5,documentedActions:4,categories:2,privateKey:'private'};
  assert.deepEqual(normalizeCommandCatalog(withCounts).counts,{primaryCommands:3,aliases:2,totalNames:5,documentedActions:4,categories:2});
  const normalized=normalizeCommandCatalog(withCounts);
  assert.match(formatCatalogSource(normalized,'offline'),/5 comandos e atalhos/);
  assert.match(formatCatalogSource(normalized,'live'),/4 ações documentadas/);
  assert.doesNotMatch(formatCatalogSource(data,'offline'),/comandos e atalhos/);
  withCounts.counts.totalNames=999;
  assert.equal(normalizeCommandCatalog(withCounts),null);
});
test('busca translitera acentos, aceita prefixo, atalhos, exemplos, descrição e categoria',()=>{
  assert.equal(fold('NÍVEL'),'nivel');
  assert.deepEqual(searchCatalog(data,{query:'!TEMPO'}).map(c=>c.id),['clima']);
  assert.equal(searchCatalog(data,{query:'/NIVEL'})[0].id,'level');
  assert.deepEqual(searchCatalog(data,{query:'cuiaba'}).map(c=>c.id),['clima']);
  assert.deepEqual(searchCatalog(data,{query:'meteorologicas'}).map(c=>c.id),['clima']);
  assert.deepEqual(searchCatalog(data,{query:'moderacao'}).map(c=>c.id),['level-config']);
  assert.equal(searchCatalog(data,{query:'level'}).length,2);
  assert.deepEqual(searchCatalog(data,{query:'level on'}).map(c=>c.id),['level-config']);
});
test('filtros combinados preservam variantes, contextos e permissões',()=>{
  assert.deepEqual(searchCatalog(data,{context:'private'}).map(c=>c.id),['clima','level','perfil']);
  assert.deepEqual(searchCatalog(data,{context:'group',permission:'group-admin'}).map(c=>c.id),['level-config']);
  assert.deepEqual(searchCatalog(data,{category:'group',access:'group-plan'}).map(c=>c.id),['level-config']);
  assert.deepEqual(searchCatalog(data,{access:'conditional'}).map(c=>c.id),['level']);
  assert.deepEqual(searchCatalog(data,{query:'silencio',context:'group'}),[]);
});
test('paginação limita resultados e protege páginas inválidas',()=>{
  const many=Array.from({length:PAGE_SIZE*2+1},(_,i)=>i);
  assert.deepEqual(pageOf(many,2).items,many.slice(PAGE_SIZE,PAGE_SIZE*2));
  assert.equal(pageOf(many,999).page,3);
  assert.equal(pageOf([],2).total,0);
  assert.equal(pageOf(many,0).page,1);
});
test('consulta pública compartilhada: snapshot offline, API válida sem credenciais, falhas seguras',async()=>{
  let request;
  const fetcher=async(url,init)=>{request={url,init};return{ok:true,json:async()=>fixture};};
  const offline=await readPublicCatalog(fetcher,'assets/data/command-catalog.json',normalizeCommandCatalog);
  assert.deepEqual(offline,data);
  assert.equal(request.init.method,'GET');
  assert.equal(request.init.credentials,'omit');
  assert.equal(request.init.redirect,'error');
  assert.equal(request.init.headers,undefined);
  const win={TICO_API_PRODUCTION:'https://api.example/api',TICO_API_BASE:'https://api.example/api',location:{hostname:'tico-bot.github.io'}};
  assert.equal(liveURL(win,'commands'),'https://api.example/api/public/commands');
  assert.equal(liveURL(win,'plans'),'https://api.example/api/public/plans');
  assert.equal(liveURL(win,'../checkout'),null);
  assert.equal(liveURL({...win,TICO_API_BASE:'https://evil.example/api'},'commands'),null);
  assert.equal(liveURL({...win,TICO_API_BASE:'http://127.0.0.1:3000/api'},'commands'),'https://api.example/api/public/commands');
  assert.equal(await readPublicCatalog(async()=>{throw new Error('indisponível');},'/public/commands',normalizeCommandCatalog),null);
  assert.equal(await readPublicCatalog(async()=>({ok:true,json:async()=>({bad:true})}),'/public/commands',normalizeCommandCatalog),null);
});

test('o snapshot publicado é compatível com a interface e preserva todas as variantes',()=>{
  const raw=JSON.parse(fs.readFileSync(path.join(SITE,'assets/data/command-catalog.json'),'utf8'));
  const normalized=normalizeCommandCatalog(raw);
  assert.ok(normalized);
  assert.equal(normalized.commands.length,raw.commands.length);
  assert.equal(new Set(normalized.commands.map(c=>c.id)).size,normalized.commands.length);
  assert.deepEqual(new Set(normalized.categories.map(c=>c.id)),new Set(raw.categories.map(c=>c.id)));
  assert.deepEqual(normalized.counts,raw.counts);
  assert.equal(normalized.counts.documentedActions,normalized.commands.length);
});
test('exemplos com campos de preenchimento são identificados como modelos',()=>{
  const source=fs.readFileSync(path.join(SITE,'assets/js/pages/command-catalog.js'),'utf8');
  assert.match(source,/model\?'Modelo de comando':'Exemplo de uso'/);
  assert.match(source,/model\?'Copiar modelo':'Copiar'/);
  assert.match(source,/Substitua os campos indicados/);
});
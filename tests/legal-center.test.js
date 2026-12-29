'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const nav=require('../apps/website/assets/js/core/checkout-navigation');
const {PUBLIC_CONTACT,RELEASE}=require('../apps/api/src/config/tico-legal');
const {format}=require('../apps/website/assets/js/core/phone-display');
const docs=['termos','privacidade','politica-assinaturas','diretrizes','cookies','seguranca'];
const pages=['juridico',...docs];
const read=(f,dir='apps/website')=>fs.readFileSync(path.join(__dirname,'..',dir,f),'utf8');
test('legal hub and all six official documents are public routes, with no auth guard or obligation to accept',()=>{
 for(const key of pages){
  const route=nav.ROUTES[key];assert.equal(route.access,'public');assert.equal(nav.routeForPath('/'+route.href).key,key);
  assert.equal(nav.navVisibility(route,{member:false,admin:false},false),true);
  for(const dir of ['apps/website','dist']){
   const h=read(route.href,dir);
   assert.doesNotMatch(h,/name="robots" content="noindex, nofollow"/);
   assert.ok(h.includes('name="tico-legal-status" content="'+RELEASE.status+'"'));assert.ok(h.includes('name="tico-legal-version" content="'+RELEASE.version+'"'));assert.doesNotMatch(h,/<aside class="legal-draft"|Documento em revis\u00e3o|Documento sem vig\u00eancia/);
   assert.doesNotMatch(h,/auth-guard\.js|auth-pending\.js|Anexo interno|Pontos que impedem publica\u00e7\u00e3o/i);
   assert.ok(h.includes('mailto:'+PUBLIC_CONTACT.email));assert.ok(h.includes('https://wa.me/'+PUBLIC_CONTACT.whatsappDigits));assert.ok(h.includes(format(PUBLIC_CONTACT.whatsappDigits)));
   assert.match(h,/data-session-entry/);assert.match(h,/data-tico-preload="account"/);
   assert.match(h,/suporte\.html\?privacidade=access/);
   assert.match(h,/href="juridico\.html"/);
   assert.equal((h.match(/<h1[ >]/g)||[]).length,1);
  }
 }
 assert.ok(nav.menuRoutes.some(r=>r.key==='juridico'));
 assert.ok(docs.every(k=>!nav.menuRoutes.some(r=>r.key===k)));
});
test('hub links all documents and every document has valid unique contents anchors',()=>{
 const hub=read('juridico.html');
 for(const k of docs){
  const href=nav.ROUTES[k].href;assert.ok(hub.includes('href="'+href+'"'),href);
  const h=read(href);const toc=h.match(/<nav aria-label="\u00cdndice do documento">[\s\S]*?<\/nav>/)[0];
  const ids=[...toc.matchAll(/href="#([^"]+)"/g)].map(m=>m[1]);
  assert.ok(ids.length>=3,href);assert.equal(new Set(ids).size,ids.length);
  for(const id of ids){assert.equal((h.match(new RegExp('id="'+id+'"','g'))||[]).length,1);assert.ok(h.includes('aria-labelledby="'+id+'-title"'));}
  assert.match(h,/legal-related-links/);
 }
 assert.match(read('privacidade.html'),/<table><thead>/);assert.match(read('cookies.html'),/<th scope="row">/);
});
test('existing user entry points link the legal hub and relevant documents',()=>{
 for(const p of ['tico','funcionalidades','comandos','planos','login','cadastro','recuperar','contratar','assinaturas','suporte','index','perfil'])assert.match(read(p+'.html'),/href="juridico\.html"/,p);
 assert.match(read('cadastro.html'),/href="termos\.html"/);assert.match(read('cadastro.html'),/href="privacidade\.html"/);
 assert.match(read('contratar.html'),/href="politica-assinaturas\.html"/);
 assert.match(read('perfil.html'),/href="privacidade\.html"/);assert.match(read('suporte.html'),/href="privacidade\.html"/);
});

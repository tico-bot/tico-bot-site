'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const ui=require('../apps/website/assets/js/core/legal-acceptance');
const legal=require('../apps/api/src/config/tico-legal');
const root=path.join(__dirname,'../apps/website');const read=f=>fs.readFileSync(path.join(root,f),'utf8');
test('signup requires separate unselected boxes and keeps legal links available',()=>{
 for(const f of ['cadastro.html','contratar.html','assinaturas.html','perfil.html']){
  const h=read(f),box=h.match(/<fieldset[^>]*data-legal-version[^>]*>[\s\S]*?<\/fieldset>/)?.[0];assert.ok(box,f);
  assert.match(box,/data-legal-check="terms" required/);assert.match(box,/data-legal-check="notice" required/);
  assert.doesNotMatch(box,/\bchecked\b/);
  assert.ok(box.includes('data-legal-state="active"'));assert.ok(box.includes('data-legal-hash="'+legal.RELEASE.documentSetHash+'"'));assert.match(box,/target="_blank" rel="noopener"/);
  if(['contratar.html','assinaturas.html'].includes(f))assert.match(box,/data-legal-check="commercial" required/);
  assert.match(h,/legal-acceptance\.js/);
 }
 assert.match(read('assets/js/auth/register.js'),/legal\.collect\(legalBox,'registration'\)/);
});
test('legal client refuses unchecked boxes, obsolete manifests and draft receipt generation',()=>{
 const draft=legal.manifest({status:'draft',version:'test-draft',effectiveAt:null,documentSetHash:null});assert.equal(ui.validateManifest(draft,'test-draft','draft').status,'draft');
 assert.throws(()=>ui.buildPayload(draft,'registration',{terms:false,notice:true}),/Marque/);
 assert.throws(()=>ui.buildPayload(draft,'registration',{terms:true,notice:false}),/Marque/);
 assert.equal(ui.buildPayload(draft,'registration',{terms:true,notice:true}),null);
 const active=legal.manifest({status:'active',version:'1.0',effectiveAt:'2026-01-01T00:00:00Z',documentSetHash:'a'.repeat(64)});
 assert.throws(()=>ui.validateManifest(active,'test-draft','draft'),/documentos mudaram/);
 assert.throws(()=>ui.buildPayload(active,'checkout',{terms:true,notice:true,commercial:false}),/Marque/);
 assert.deepEqual(ui.buildPayload(active,'registration',{terms:true,notice:true}),{version:'1.0',documentSetHash:'a'.repeat(64),termsAccepted:true,privacyAcknowledged:true});
});

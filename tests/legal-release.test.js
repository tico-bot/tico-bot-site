'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {RELEASE,DOCUMENTS}=require('../apps/api/src/config/tico-legal');
const {bundleFor,archiveRelease,verifyArchive,copyPublishedArchives,assertPublishable}=require('../tools/legal-release.cjs');
const legal=require('../apps/website/assets/js/core/legal-acceptance');
const routes=require('../apps/website/assets/js/core/checkout-navigation').ROUTES;
function fixture(t){
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'tico-legal-release-'));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 const website=path.join(root,'website'),archive=path.join(root,'archive'),dist=path.join(root,'dist');fs.mkdirSync(website);fs.mkdirSync(dist);
 for(const d of DOCUMENTS)fs.writeFileSync(path.join(website,d.href),'<h1>Test document '+d.id+'</h1><section data-legal-provider data-legal-provider-status="verified"><p>Fixture provider</p><a href="mailto:test@example.invalid">Fixture contact</a></section><article class="legal-article"><p>Original content.</p></article>');
 return {website,archive,dist};
}
test('draft archive is immutable and excluded from public dist, publication blocked',t=>{
 const f=fixture(t),release={version:'test-draft',status:'draft',effectiveAt:null};
 const a=archiveRelease({...f,release});assert.equal(a.documents.length,6);
 assert.equal(verifyArchive({...f,release}).documentSetHash,a.documentSetHash);
 copyPublishedArchives(f.dist,f.archive);assert.equal(fs.existsSync(path.join(f.dist,'legal')),false);
 assert.throws(()=>assertPublishable(release),/Publicação bloqueada/);
 fs.appendFileSync(path.join(f.website,DOCUMENTS[0].href),'<p>changed</p>');
 assert.throws(()=>archiveRelease({...f,release}),/different contents/);
});
test('only the approved active hash can publish archives and tampering is detected',t=>{
 const f=fixture(t),release={version:'test-1',status:'active',effectiveAt:'2026-01-01T00:00:00Z'};
 const manifest=bundleFor(f.website,release).manifest;
 const current={...release,documentSetHash:manifest.documentSetHash};
 assert.throws(()=>assertPublishable(release));assert.doesNotThrow(()=>assertPublishable(current));
 archiveRelease({...f,release:current});assert.equal(verifyArchive({...f,release:current}).documentSetHash,current.documentSetHash);
 assert.throws(()=>verifyArchive({...f,release:{...current,documentSetHash:'b'.repeat(64)}}),/does not match/);
 copyPublishedArchives(f.dist,f.archive);
 assert.ok(fs.existsSync(path.join(f.dist,'legal','versions','test-1','termos.html')));
 fs.appendFileSync(path.join(f.archive,'test-1','termos.html'),'changed');
 assert.throws(()=>copyPublishedArchives(f.dist,f.archive),/was modified/);
});
test('a pending or missing provider identification prevents active archiving',t=>{
 const f=fixture(t),release={version:'test-1',status:'active',effectiveAt:'2026-01-01T00:00:00Z'};
 const p=path.join(f.website,'termos.html');fs.writeFileSync(p,fs.readFileSync(p,'utf8').replace('provider-status="verified"','provider-status="pending"'));
 assert.throws(()=>bundleFor(f.website,release),/confirmed provider identification/);
});
test('downloaded order summary contains only intended fields and verified archive paths',()=>{
 const order={requestId:'TK-ABCDEFGH',amountCents:499,planLabel:'Tico',statusLabel:'Pendente',kind:'new',months:1,pixKey:'do-not-copy',ownerJid:'private'};
 const receipt={version:'test-1',documentSetHash:'a'.repeat(64),acceptedAt:'2026-12-28T00:00:00Z',acceptedDocuments:['terms'],acknowledgedDocuments:['privacy']};
 const result=legal.contractText({scope:'order-contract',order,receipt,documents:[{id:'terms',href:'termos.html'},{id:'privacy',href:'https://evil.example'},{id:'__proto__',href:'termos.html'}]},order.requestId,routes,'https://example.test/contratar.html');
 assert.match(result.text,/TK-ABCDEFGH/);assert.match(result.text,/https:\/\/example.test\/legal\/versions\/test-1\/termos.html/);
 assert.doesNotMatch(result.text,/do-not-copy|private|evil.example/);assert.equal(result.links.length,1);
 assert.throws(()=>legal.contractText({scope:'order-contract',order},'TK-OTHER000',routes,'https://example.test/'),/não confirmou/);
 assert.deepEqual(legal.archiveLinks({...receipt,version:'../x'},[{id:'terms',href:'termos.html'}],routes),[]);
});

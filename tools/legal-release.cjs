'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const { RELEASE,DOCUMENTS }=require('../apps/api/src/config/tico-legal');
const ROOT=path.resolve(__dirname,'..');
const WEBSITE=path.join(ROOT,'apps','website');
const ARCHIVE=path.join(ROOT,'docs','legal','versions');
const digest=value=>crypto.createHash('sha256').update(value,'utf8').digest('hex');
const normalize=value=>value.replace(/\r\n/g,'\n');
const safeVersion=v=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/.test(v)&&!v.includes('..');
const safeHash=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
function validateVersion(release){
 if(!safeVersion(release.version)||!['draft','active'].includes(release.status))throw Error('Invalid legal release');
 if(release.status==='active'&&(!release.effectiveAt||!Number.isFinite(Date.parse(release.effectiveAt))))throw Error('Active legal release requires an effective date');
}
function snapshotDocument(source,doc,release){
 const html=normalize(source);
 const title=html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)?.[1];
 const content=html.match(/<article class="legal-article"[^>]*>([\s\S]*?)<\/article>/)?.[1];
 const identification=html.match(/<section\b[^>]*\bdata-legal-provider\b[^>]*>[\s\S]*?<\/section>/)?.[0];
 if(!title||!content)throw Error('Legal document missing title or article: '+doc.href);
 if(release.status==='active'&&(!identification||!(/data-legal-provider-status="(?:verified|owner-confirmed)"/).test(identification)||/a confirmar|a validar|\[[^\]]+\]/i.test(identification)||!(/mailto:[^"\s]+@[^"\s]+/i).test(identification)))throw Error('Active document requires confirmed provider identification: '+doc.href);
 // Archive includes text and tables, but no live-session or external tracking scripts.
 if(/<script\b|<iframe\b|\son[a-z]+\s*=|javascript:/i.test((identification||'')+content))throw Error('Unexpected executable content in legal document');
 return '<!doctype html>\n<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>Arquivo jurídico | Tico Bot</title></head><body><main><h1>'+title+'</h1><p>Versão '+release.version+' · '+(release.status==='draft'?'MINUTA SEM VIGÊNCIA':'Vigência: '+release.effectiveAt)+'</p>'+(identification||'')+'<article>'+content+'</article></main></body></html>\n';
}
function bundleFor(website=WEBSITE,release=RELEASE,documents=DOCUMENTS){
 validateVersion(release);
 const files=new Map(),entries=[];
 for(const d of documents){
  const source=normalize(fs.readFileSync(path.join(website,d.href),'utf8'));
  const snapshot=snapshotDocument(source,d,release);
  files.set(d.href,snapshot);
  entries.push({id:d.id,href:d.href,kind:d.kind,sourceSha256:digest(source),archiveSha256:digest(snapshot)});
 }
 const metadata={version:release.version,status:release.status,effectiveAt:release.effectiveAt,documents:entries};
 const documentSetHash=digest(JSON.stringify(metadata));
 return {files,manifest:{...metadata,documentSetHash}};
}
function archiveRelease({website=WEBSITE,archive=ARCHIVE,release=RELEASE,documents=DOCUMENTS}={}){
 const bundle=bundleFor(website,release,documents),target=path.join(archive,release.version);
 if(fs.existsSync(target)){
  verifyArchive({website,archive,release,documents});
  return bundle.manifest;
 }
 fs.mkdirSync(target,{recursive:true});
 for(const [name,content] of bundle.files)fs.writeFileSync(path.join(target,name),content,'utf8');
 fs.writeFileSync(path.join(target,'manifest.json'),JSON.stringify(bundle.manifest,null,2)+'\n','utf8');
 return bundle.manifest;
}
function archivedManifest(directory){
 const manifest=JSON.parse(fs.readFileSync(path.join(directory,'manifest.json'),'utf8'));
 validateVersion(manifest);
 if(path.basename(directory)!==manifest.version||!safeHash(manifest.documentSetHash)||!Array.isArray(manifest.documents)||manifest.documents.length!==DOCUMENTS.length)throw Error('Invalid archived manifest');
 const {documentSetHash,...metadata}=manifest;
 if(digest(JSON.stringify(metadata))!==documentSetHash)throw Error('Archived release manifest was modified: '+manifest.version);
 for(const d of manifest.documents){
  if(!DOCUMENTS.some(x=>x.id===d.id&&x.href===d.href&&x.kind===d.kind)||!safeHash(d.sourceSha256)||!safeHash(d.archiveSha256))throw Error('Invalid archived document');
  const content=normalize(fs.readFileSync(path.join(directory,d.href),'utf8'));
  if(digest(content)!==d.archiveSha256)throw Error('Archived document was modified: '+d.href);
 }
 if(new Set(manifest.documents.map(d=>d.id)).size!==DOCUMENTS.length)throw Error('Duplicate archived documents');
 return manifest;
}
function verifyArchive({website=WEBSITE,archive=ARCHIVE,release=RELEASE,documents=DOCUMENTS}={}){
 const expected=bundleFor(website,release,documents).manifest;
 const actual=archivedManifest(path.join(archive,release.version));
 if(actual.documentSetHash!==expected.documentSetHash)throw Error('Legal version already archived with different contents. Create a new version.');
 if(release.status==='active'&&release.documentSetHash!==actual.documentSetHash)throw Error('Legal API manifest does not match the archived release.');
 return actual;
}
function copyPublishedArchives(dist,archive=ARCHIVE){
 if(!fs.existsSync(archive))return;
 for(const entry of fs.readdirSync(archive,{withFileTypes:true})){
  if(!entry.isDirectory())continue;
  const source=path.join(archive,entry.name),m=archivedManifest(source);
  if(m.status!=='active')continue;
  const target=path.join(dist,'legal','versions',m.version);fs.mkdirSync(target,{recursive:true});
  for(const d of m.documents)fs.copyFileSync(path.join(source,d.href),path.join(target,d.href));
  fs.copyFileSync(path.join(source,'manifest.json'),path.join(target,'manifest.json'));
 }
}
function assertPublishable(release=RELEASE){
 if(release.status!=='active'||!safeHash(release.documentSetHash))throw Error('Publicação bloqueada: os documentos jurídicos ainda não foram aprovados e arquivados.');
}
if(require.main===module){
 try{
  if(process.argv.includes('--assert-publishable')){assertPublishable();verifyArchive();console.log('Versão jurídica aprovada para publicação.');}
  else if(process.argv.includes('--archive'))console.log(JSON.stringify(archiveRelease(),null,2));
  else console.log(JSON.stringify(bundleFor().manifest,null,2));
 }catch(error){console.error(error.message);process.exitCode=1;}
}
module.exports={bundleFor,archiveRelease,verifyArchive,copyPublishedArchives,assertPublishable,digest};
'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const net=require('node:net');
const {spawn}=require('node:child_process');
const {once}=require('node:events');
const root=path.resolve(__dirname,'..');

test('páginas de erro estáticas usam o design compartilhado e funcionam sem API',()=>{
  const config=require('../vercel.json');
  assert.equal(config.framework,null);
  assert.equal(config.buildCommand,'npm run build:release');
  assert.equal(config.outputDirectory,'dist');
  for(const code of [403,404,500,503]){
    const html=fs.readFileSync(path.join(root,'dist',code+'.html'),'utf8');
    assert.match(html,new RegExp('HTTP '+code));
    assert.match(html,/<meta name="robots" content="noindex, nofollow"/);
    assert.match(html,/href="\/assets\/css\/pages\/error-platform\.css/);
    assert.match(html,/href="\/index\.html"/);
    assert.match(html,/href="\/suporte\.html"/);
    assert.ok(!html.includes('/api/'));
    assert.deepEqual([...html.matchAll(/<script[^>]*>/g)].map(m=>m[0]),['<script src="/assets/js/pages/tico-3d.js" defer>']);
    assert.match(html,/<img src="\/assets\/tico-3d\.webp"/);
  }
});
test('preview retorna 404 real com página personalizada mesmo em rota aninhada',async t=>{
  const probe=net.createServer().listen(0,'127.0.0.1');
  await once(probe,'listening');const port=probe.address().port;
  await new Promise(r=>probe.close(r));
  const proc=spawn(process.execPath,['tools/preview-server.cjs'],{cwd:root,env:{...process.env,PORT:String(port)},stdio:['ignore','pipe','pipe'],windowsHide:true});
  t.after(()=>proc.kill());
  await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('preview did not start')),5000);proc.stdout.on('data',chunk=>{if(String(chunk).includes(String(port))){clearTimeout(timer);resolve()}});proc.once('error',reject);});
  const base='http://127.0.0.1:'+port;
  const response=await fetch(base+'/rota/inexistente',{headers:{Accept:'text/html'}});
  assert.equal(response.status,404);
  assert.ok(response.headers.get('content-type').startsWith('text/html'));
  assert.match(await response.text(),/ROTA NÃO ENCONTRADA/);
  const head=await fetch(base+'/rota/inexistente',{method:'HEAD',headers:{Accept:'text/html'}});
  assert.equal(head.status,404);assert.equal(await head.text(),'');
  const asset=await fetch(base+'/assets/not-a-real-file.js');
  assert.equal(asset.status,404);assert.ok(asset.headers.get('content-type').startsWith('text/plain'));
  assert.equal((await fetch(base+'/assets/css/pages/error-platform.css')).status,200);
});

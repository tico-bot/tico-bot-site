'use strict';
// Isolated browser verification; no real WhatsApp or production network calls.
const { chromium } = require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const http=require('node:http');
const dist=path.resolve(__dirname,'../../dist');
const mime={'.html':'text/html','.css':'text/css','.js':'application/javascript','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp'};
const server=http.createServer((req,res)=>{
  const file=path.resolve(dist,'.'+new URL(req.url,'http://127.0.0.1').pathname);
  if (!file.startsWith(dist+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()) {res.writeHead(404).end();return;}
  res.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');fs.createReadStream(file).pipe(res);
});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const origin='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||(['C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Google/Chrome/Application/chrome.exe','/usr/bin/chromium'].find(f=>fs.existsSync(f))),headless:true,args:['--no-sandbox']});
 try{
 const page=await browser.newPage({viewport:{width:1280,height:920}});
 const captured=[];
 await page.route('**/*',async route=>{
 const req=route.request();const u=new URL(req.url());
 if(u.origin===origin&&!u.pathname.includes('/api/'))return route.continue();
 if(!u.pathname.includes('/api/'))return route.abort();
 if(req.method()==='OPTIONS')return route.fulfill({status:204,headers:{'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,OPTIONS'}});
 let data={};
 if(u.pathname.endsWith('/admin/verify'))data={ok:true,expiresAt:Date.now()+3600000};
 else if(u.pathname.endsWith('/api/grupos'))data={grupos:[{idGrupo:'120363000000000001@g.us',nome:'Grupo teste',nomeGrupo:'Grupo teste',membros:3}]};
 else if(u.pathname.endsWith('/admin/messages/broadcasts/preview'))data={preview:req.postDataJSON().message};
 else if(u.pathname.endsWith('/admin/messages/broadcasts/image')){captured.push(req.postDataJSON());data={broadcastId:'000000000000000000000001',total:1,status:'queued'};}
 else if(u.pathname.includes('/admin/messages/broadcasts/'))data={broadcast:{status:'completed',total:1,sentCount:1,failedCount:0,targets:[]}};
 else if(u.pathname.endsWith('/user/me'))data={idWhatsApp:'5511999999999@s.whatsapp.net',nome:'Teste'};
 else if(u.pathname.endsWith('/admin/usuarios'))data={usuarios:[]};
 else if(u.pathname.endsWith('/admin/warns'))data={warns:[]};
 await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(data),headers:{'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,OPTIONS'}});
 });
 await page.addInitScript(()=>{
   sessionStorage.setItem('piro_admin_token','fixture-admin');
   sessionStorage.setItem('piro_jwt','e30.'+btoa(JSON.stringify({sub:'5511999999999@s.whatsapp.net',exp:Math.floor(Date.now()/1000)+3600}))+'.fixture');
 });
 await page.goto(origin+'/admin.html#mensagens');
 await page.locator('#msg-comunicado').waitFor({state:'visible'});
 await page.locator('#msg-comunicado').fill('Feliz Ano Novo! Imagem e mensagem juntas.');
 const input=page.locator('#broadcast-image-input');
 // A real PNG, passed through the browser's canvas converter.
 const image=await require('../../apps/api/node_modules/sharp')({create:{width:2200,height:1600,channels:3,background:'#16443b'}}).png().toBuffer();
 await input.setInputFiles({name:'ano-novo.png',mimeType:'image/png',buffer:image});
 await page.locator('#broadcast-image-thumb').waitFor({state:'visible'});
 await page.locator('#btn-preview-broadcast').click();
 await page.locator('#broadcast-preview-image').waitFor({state:'visible'});
 assert.equal(await page.locator('#broadcast-preview-text').textContent(),'Feliz Ano Novo! Imagem e mensagem juntas.');
 assert.match(await page.locator('#broadcast-preview-image').getAttribute('src'),/^data:image\/jpeg;base64,/);
 await page.locator('#btn-send-broadcast').click();
 await page.locator('#modal-confirmar').waitFor({state:'visible'});
 assert.match(await page.locator('#modal-msg').textContent(),/texto como legenda/);
 await page.locator('#modal-confirmar').click();
 await page.waitForFunction(()=>document.getElementById('broadcast-progress-title')?.textContent==='Comunicado enviado');
 assert.equal(captured.length,1);
 assert.equal(captured[0].message,'Feliz Ano Novo! Imagem e mensagem juntas.');
 assert.ok(Buffer.from(captured[0].imageBase64,'base64').length<=640*1024);
 assert.equal((await require('../../apps/api/node_modules/sharp')(Buffer.from(captured[0].imageBase64,'base64')).metadata()).width,1600);
 await page.setViewportSize({width:390,height:844});
 await page.locator('#btn-preview-broadcast').click();
 await page.locator('#broadcast-preview-image').waitFor({state:'visible'});
 assert.equal(await page.locator('#broadcast-preview-image').evaluate(el=>el.getBoundingClientRect().right<=window.innerWidth),true);
 await page.locator('#broadcast-remove-image').click();
 assert.equal(await page.locator('#broadcast-image-thumb').isVisible(),false);
 await page.locator('#btn-preview-broadcast').click();
 await page.locator('#broadcast-preview-text').waitFor({state:'visible'});
 assert.equal(await page.locator('#broadcast-preview-image').isVisible(),false);
 console.log('PASS: desktop e celular, anexar, compactar, pré-visualizar, confirmar, enviar em chamada única, remover e voltar a texto.');
 }finally{await browser.close();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);server.close();process.exitCode=1;});

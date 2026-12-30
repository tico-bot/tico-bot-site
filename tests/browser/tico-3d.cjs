'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {chromium}=require('playwright'),path=require('node:path'),os=require('node:os');
const token='x.'+Buffer.from(JSON.stringify({idWhatsApp:'5511000000001@s.whatsapp.net',exp:Math.floor(Date.now()/1000)+3600})).toString('base64url')+'.x';
test('Tico 3D',async t=>{
  for(const webgl of [true,false]){
    const browser=await chromium.launch({channel:'chrome',args:[webgl?'--enable-unsafe-swiftshader':'--disable-webgl']});
    for(const width of [1920,1440,768,390,320])await t.test(width+' WebGL '+webgl,async t=>{
      const member=[768,390].includes(width);
      const page=await browser.newPage({viewport:{width,height:940},hasTouch:width<800,reducedMotion:width===1920?'no-preference':'reduce'});
      t.after(()=>page.close());
      page.setDefaultTimeout(5000);
      const errors=[];
      page.on('pageerror',e=>errors.push(e.message));
      page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
      if(member)await page.addInitScript(v=>sessionStorage.setItem('piro_jwt',v),token);
      await page.route('**/*',route=>{
        const url=new URL(route.request().url());
        if(url.hostname==='localhost')return route.fulfill({path:path.join(__dirname,'../../dist',url.pathname)});
        const headers={'access-control-allow-origin':'*','access-control-allow-headers':'authorization,content-type','access-control-allow-methods':'GET,OPTIONS'};
        if(url.pathname.includes('/api/'))return route.fulfill({headers,json:url.pathname.endsWith('/user/me')?{idWhatsApp:'5511000000001@s.whatsapp.net',username:'lia',displayName:'Lia'}:{notifications:[],unreadCount:0}});
        return route.fulfill({contentType:'text/css',body:''});
      });
      await page.addInitScript(()=>{
        window.renders=0;
        for(const method of ['uniform2f','uniform3f','uniform4f']){
          const set=WebGLRenderingContext.prototype[method];
          WebGLRenderingContext.prototype[method]=function(location,...values){
            if(!values.every(Number.isFinite))throw new Error('Pose inválida em '+method);
            return set.call(this,location,...values);
          };
        }
        const original=WebGLRenderingContext.prototype.drawElements;
        WebGLRenderingContext.prototype.drawElements=function(...args){
          window.renders++;
          return original.apply(this,args);
        };
      });
      await page.goto('http://localhost/tico.html');
      const canvas=page.locator('.tico-stage canvas');
      if(member)await page.locator('.tico-floating-nav').waitFor();
      await page.waitForFunction(()=>!!window.createTicoModel);
      const visual=webgl?canvas:page.locator('.tico-figure img');
      await visual.waitFor();
      const stage=page.locator('.tico-stage');
      assert.equal(await stage.locator('.tico-pause').count(),0);
      if(webgl && width===1920)assert.equal(await stage.getAttribute('data-pose'),'greeting');
      if(webgl)await page.screenshot({path:path.join(os.tmpdir(),'tico-preview-'+width+'.png')});
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      assert.deepEqual(await page.locator('.com-hero .com-actions a').evaluateAll(links=>links.map(a=>a.getAttribute('href'))),['planos.html','funcionalidades.html','experimentar.html']);
      if(webgl){
        const beforeDrag=await stage.getAttribute('data-pose');
        await canvas.press('ArrowRight');
        await canvas.press('Home');
        const {x,y,width:w}=await canvas.boundingBox();
        if(width<800){
          const client=await page.context().newCDPSession(page);
          for(const [type,dx] of [['touchStart',0],['touchMove',30],['touchEnd',0]])await client.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:x+w/2+dx,y:y+w/2}]});
          await client.detach();
        }else{
          await page.mouse.move(x+w/2,y+w/2);await page.mouse.down();await page.mouse.move(x+w*.75,y+w/2);await page.mouse.up();
        }
        const poses=['wink','jump','salute','dance','curious','heart','surprise','bow'];
        assert.ok([beforeDrag,'idle'].includes(await stage.getAttribute('data-pose')));
        const seen=[];
        for(let i=0;i<9;i++){
          if(i===0){
            if(width<800)await canvas.tap();else await canvas.click();
          }else await canvas.press(i%2?'Enter':'Space');
          seen.push(await stage.getAttribute('data-pose'));
        }
        assert.deepEqual(seen.slice(0,8).sort(),poses.sort());
        assert.notEqual(seen[7],seen[8]);
        assert.equal(await stage.locator('[aria-pressed=true]').count(),0);
      }else assert.ok(await visual.evaluate(el=>el.naturalWidth>0));
      await page.locator('.tico-stage').evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
      for(const action of await page.locator('.tico-feature').all()){
        assert.ok(await action.evaluate(el=>{
          const r=el.getBoundingClientRect();
          return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
        }));
      }
      const game=page.locator('.tico-stage button[aria-label="Jogos"]');
      if(width<800)await game.tap();else await game.click();
      await page.locator('.tico-hint').filter({hasText:'/quiz'}).waitFor();
      for(const [name,cmd] of [['stickers','/sa'],['shield','/antilink'],['games','/quiz'],['community','/rankativo']]){
        const button=stage.locator('[data-action="'+name+'"]');
        await button.press('Enter');
        assert.equal(await stage.getAttribute('data-pose'),name);
        assert.equal(await stage.locator('[aria-pressed=true]').count(),1);
        assert.ok((await stage.locator('.tico-hint').innerText()).endsWith(cmd));
        if(!webgl)await page.waitForFunction(name=>{
          const img=document.querySelector('.tico-figure img');
          return img.src.endsWith('tico-'+name+'.webp')&&img.complete&&img.naturalWidth>0;
        },name);
        if(name!=='games')await stage.locator('.tico-effects.'+name+':not([hidden])').waitFor({state:'visible'});
        assert.equal(await stage.locator('.tico-effects:not([hidden])').count(),name==='games'?0:1);
      }
      if(width===1920){
        await page.waitForFunction(()=>document.querySelector('.tico-stage').dataset.pose==='idle');
        assert.equal(await stage.locator('[aria-pressed=true]').count(),0);
        assert.equal(await stage.locator('.tico-effects:not([hidden])').count(),0);
      }
      if(member)await page.locator('.tico-notifications-anchor').first().waitFor();
      await page.getByRole('tab',{name:'Moderação'}).click();
      assert.match(await page.getByRole('tabpanel').innerText(),/Anti-Flood/);
      if(webgl){
        await page.evaluate(()=>window.scrollTo({top:document.body.scrollHeight,behavior:'instant'}));
        await page.waitForTimeout(150);
        const count=await page.evaluate(()=>window.renders);
        assert.ok(count>0);
        await page.waitForTimeout(150);
        assert.equal(await page.evaluate(()=>window.renders),count);
      }
      assert.deepEqual(errors,[]);
    });
    await browser.close();
  }
});

// Avança o relógio do controlador sem esperar vários minutos de repouso real.
test('gestos espontâneos, interrupções e celebração rara',async t=>{
  const browser=await chromium.launch({channel:'chrome'});
  t.after(()=>browser.close());
  const page=await browser.newPage({reducedMotion:'no-preference'});
  await page.route('**/*',route=>{
    const url=new URL(route.request().url());
    if(url.pathname.endsWith('/tico-model.js'))return route.fulfill({
      contentType:'application/javascript',body:`window.samples=[];
        window.createTicoModel=()=>(x,y,z,rig)=>samples.push({
          pose:document.querySelector('.tico-stage').dataset.pose,...rig
        });`
    });
    if(url.hostname==='localhost')return route.fulfill({path:path.join(__dirname,'../../dist',url.pathname)});
    return route.fulfill({contentType:'text/css',body:''});
  });
  await page.addInitScript(()=>{
    const raf=window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame=fn=>{
      if(fn.name!=='render')return raf(fn);
      window.nextPoseFrame=fn;
      return -1;
    };
  });
  await page.goto('http://localhost/tico.html');
  await page.waitForFunction(()=>!!window.nextPoseFrame,null,{polling:50,timeout:5000});
  const results=await page.evaluate(()=>{
    const stage=document.querySelector('.tico-stage'),canvas=stage.querySelector('canvas');
    let time=performance.now();
    const step=()=>window.nextPoseFrame(time+=80);
    const advance=n=>{for(let i=0;i<n;i++)step();};
    const events=[];
    for(let i=0;i<5;i++){
      Math.random=()=>(i+.5)/5;
      let idle=0;
      while(stage.dataset.pose!=='idle'&&idle++<100)step();
      let wait=0;
      while(stage.dataset.pose==='idle'&&wait++<610)step();
      const name=stage.dataset.pose;
      advance(name==='yawn'?26:16);
      canvas.click();
      // Uma asa ocupada devolve a boina antes de aceitar o gesto.
      advance(7);
      events.push([name,wait,stage.dataset.pose]);
      advance(48);
    }
    advance(40); // Mais de seis segundos desde o último clique.
    Math.random=()=>0;
    const stars=stage.querySelector('.celebration');
    const flashes=[];
    for(let i=0;i<4;i++){
      canvas.click();advance(8);flashes.push(!stars.hidden);
    }
    stage.querySelector('[data-action=games]').click();
    step();
    advance(18);
    const cleared=stars.hidden&&stage.dataset.pose==='games';
    stage.querySelector('[data-action=stickers]').click();
    advance(50);
    for(let i=0;i<15;i++){canvas.click();advance(46);}
    const salutes=[];
    for(const interrupt of [null,8,27,39,55]){
      for(let attempt=0;attempt<16;attempt++){
        canvas.click();
        if(stage.dataset.pose==='salute')break;
        advance(48);
      }
      if(stage.dataset.pose!=='salute')throw Error('Cumprimento ausente');
      const start=samples.length;
      for(let i=0;i<84;i++){
        if(i===interrupt)stage.querySelector('[data-action=games]').click();
        window.nextPoseFrame(time+=40);
      }
      salutes.push(samples.slice(start));
      advance(52);
    }
    const jumps=[];
    for(const [probability,interrupt] of [[.8,false],[.03,false],[.12,false],[.03,true],[.12,true]]){
      Math.random=()=>probability;
      for(let attempt=0;attempt<16;attempt++){
        canvas.click();
        if(stage.dataset.pose==='jump')break;
        advance(52);
      }
      const from=samples.length;
      for(let i=0;i<100;i++){
        if(i===36&&interrupt){
          if(samples.at(-1).attachment!=='air')throw Error('Esperava o voo');
          stage.querySelector('[data-action=games]').click();
          stage.querySelector('[data-action=shield]').click();
        }
        if(i===40)canvas.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight'}));
        window.nextPoseFrame(time+=i===64?500:40);
      }
      jumps.push(samples.slice(from));
      advance(60);
    }
    return {events,flashes,samples:window.samples,cleared,salutes,jumps};
  });
  assert.deepEqual(results.events.map(e=>e[0]),['yawn','stretch','glance','adjust','greeting']);
  for(const [name,wait,reaction] of results.events){
    assert.ok(wait>=200&&wait<610,name);
    assert.notEqual(name,reaction);
  }
  assert.deepEqual(results.flashes,[false,false,false,true]);
  assert.ok(results.cleared);
  for(const frames of results.salutes){
    for(const [i,r] of frames.entries()){
      if(r.hat>0){
        assert.equal(r.grip,1);
        assert.equal(r.game,0);
        assert.equal(r.heart,0);
      }
      if(i>0&&frames[i-1].grip<1)assert.equal(r.hat,0);
      if(i>0)assert.ok(Math.abs(r.hat-frames[i-1].hat)<.18);
    }
    assert.equal(frames.at(-1).hat,0);
    assert.equal(frames.at(-1).grip,0);
  }
  const [normal,startled,toss]=results.jumps;
  assert.ok(normal.every(r=>r.attachment==='head'&&r.air===0));
  assert.ok(normal.some(r=>r.capLift>.012));
  assert.ok(normal.some(r=>r.capLift<-.003));
  assert.ok(Math.abs(normal.at(-1).capLift)<.004);
  for(const [index,frames] of results.jumps.entries()){
    if(!index)continue;
    const release=frames.findIndex(r=>r.attachment==='air');
    const caught=frames.findLastIndex(r=>r.attachment==='air')+1;
    assert.ok(release>0&&caught>release);
    assert.equal(frames[release-1].attachment,index%2?'head':'wing');
    assert.equal(frames[caught].grip,1);
    assert.equal(frames[caught].air,0);
    assert.equal(frames.at(-1).attachment,'head');
    if(index>=3){
      assert.ok(frames.slice(release,caught+1).every(r=>r.pose==='jump'));
      assert.equal(frames.at(-1).pose,'shield');
    }
    for(let i=1;i<frames.length;i++)assert.ok(Math.abs(frames[i].air-frames[i-1].air)<.11);
  }
  assert.ok(Math.max(...toss.map(r=>r.air))>Math.max(...startled.map(r=>r.air)));
  const full=results.salutes[0];
  assert.ok(full.some(r=>r.hat===1));
  assert.ok(full.slice(50).some(r=>r.hat===0&&r.grip===1));
  const poses=name=>results.samples.filter(item=>item.pose===name);
  assert.ok(poses('bow').some(r=>r.grip===1&&r.capSlide>.03));
  assert.ok(poses('yawn').some(r=>r.grip===1));
  for(const r of results.samples.slice(1)){
    assert.ok(Math.abs(r.capRoll)<=.067&&Math.abs(r.capPitch)<=.105);
    assert.ok(Math.abs(r.capSlide)<=.081&&r.capLift>=-.017&&r.capLift<=.052);
  }
  assert.ok(poses('yawn').some(r=>r.mouth>.9&&r.tongue>.85&&r.blink>.8));
  assert.ok(poses('stickers').some(r=>r.smile>.2&&r.mouth>.6&&r.blink>.4));
  assert.ok(poses('greeting').some(r=>r.mouth>.4));
  assert.ok(poses('dance').some(r=>r.stepL>.07));
  assert.ok(poses('dance').some(r=>r.stepR>.07));
  assert.ok(poses('jump').some(r=>r.squash>.04));
  assert.ok(poses('idle').some(r=>r.tongue<.001&&r.mouth<.1));
  assert.ok(results.samples.every(r=>r.mouth>=0&&r.mouth<=1&&r.tongue>=0&&r.tongue<=1));
});

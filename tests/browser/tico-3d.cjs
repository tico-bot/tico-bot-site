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
      assert.equal(await stage.locator('.tico-effects.heart').count(),0);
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
        const poses=['wink','jump','salute','dance','curious','heart','surprise','bow','scratch','suspicious','sneeze','trip','impatient','offended','laugh'];
        assert.ok([beforeDrag,'idle'].includes(await stage.getAttribute('data-pose')));
        const seen=[];
        for(let i=0;i<16;i++){
          if(i===0){
            if(width<800)await canvas.tap();else await canvas.click();
          }else await canvas.press(i%2?'Enter':'Space');
          seen.push(await stage.getAttribute('data-pose'));
        }
        assert.deepEqual(seen.slice(0,15).sort(),poses.sort());
        assert.notEqual(seen[14],seen[15]);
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
        if(!webgl&&name!=='games')await stage.locator('.tico-effects.'+name+':not([hidden])').waitFor({state:'visible'});
        assert.equal(await stage.locator('.tico-effects:not([hidden])').count(),!webgl&&name!=='games'?1:0);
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
    for(let i=0;i<12;i++){
      Math.random=()=>(i+.5)/12;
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
      canvas.click();advance(8);flashes.push(samples.at(-1).props?.some(p=>p.tile==='sparkle')||false);
    }
    stage.querySelector('[data-action=games]').click();
    step();
    advance(18);
    const cleared=stars.hidden&&stage.dataset.pose==='games'&&!samples.at(-1).props?.some(p=>p.tile==='sparkle');
    stage.querySelector('[data-action=stickers]').click();
    advance(50);
    for(let i=0;i<15;i++){canvas.click();advance(46);}
    const salutes=[];
    for(const interrupt of [null,8,27,39,55]){
      for(let attempt=0;attempt<40;attempt++){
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
      for(let attempt=0;attempt<40;attempt++){
        canvas.click();
        if(stage.dataset.pose==='jump')break;
        advance(52);
      }
      if(stage.dataset.pose!=='jump')throw Error('Pulo ausente');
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
  assert.deepEqual(results.events.map(e=>e[0]),['yawn','stretch','glance','adjust','greeting','scratch','suspicious','sneeze','trip','impatient','offended','laugh']);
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
  assert.ok(normal.some(r=>r.capLift>.012),JSON.stringify({poses:[...new Set(normal.map(r=>r.pose))],max:Math.max(...normal.map(r=>r.capLift)),start:normal[0].pose}));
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
  assert.ok(poses('scratch').some(r=>r.scratch>.8&&r.scratchTurn>1.4));
  assert.ok(poses('scratch').some(r=>r.scratchRub>.45)&&poses('scratch').some(r=>r.scratchRub<-.45));
  assert.ok(poses('scratch').some(r=>r.look<-.4));
  assert.ok(poses('suspicious').some(r=>r.look>.26)&&poses('suspicious').some(r=>r.look<-.26));
  assert.ok(poses('sneeze').some(r=>r.sneezePulse>.65&&r.mouth>.55));
  assert.ok(poses('sneeze').some(r=>r.capLift>.015));
  assert.ok(poses('trip').some(r=>r.sway>.12&&r.zoom>.08)&&poses('trip').some(r=>r.sway<-.06));
  assert.ok(poses('impatient').some(r=>r.crossWings>.7&&r.stepR>.035));
  assert.ok(poses('offended').some(r=>r.look>.3&&r.smile<-.15));
  assert.ok(poses('offended').some(r=>r.wink>.4));
  assert.ok(poses('laugh').some(r=>r.bellyHold>.75&&r.mouth>.55&&r.blink>.55));
  assert.ok(poses('idle').some(r=>r.tongue<.001&&r.mouth<.1));
  assert.ok(results.samples.every(r=>r.mouth>=0&&r.mouth<=1&&r.tongue>=0&&r.tongue<=1));
});


// Validação visual do bico real: uma faixa escura deve permanecer entre o
// bico e cada olho, e as expressões devem abrir a boca e revelar a língua.
test('bico mantém olhos livres e articulação em múltiplos ângulos',async t=>{
  const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
  t.after(()=>browser.close());
  const page=await browser.newPage();
  await page.setContent('<canvas width="640" height="640"></canvas>');
  await page.addScriptTag({path:path.join(__dirname,'../../dist/assets/js/pages/tico-model.js')});
  const result=await page.evaluate(()=>{
    const canvas=document.querySelector('canvas');
    const draw=window.createTicoModel(canvas,false);
    const gl=canvas.getContext('webgl');
    const size=canvas.width;
    const data=new Uint8Array(size*size*4);
    const rig={roll:0,look:0,blink:0,breath:0,left:.41,right:.41,forward:0,game:0,steer:0};
    const read=()=>gl.readPixels(0,0,size,size,gl.RGBA,gl.UNSIGNED_BYTE,data);
    const pixel=(x,y)=>{
      const i=4*(Math.round((y*.746+1)*size/2)*size+Math.round((x*.746+1)*size/2));
      return data.subarray(i,i+4);
    };
    const darkGap=[],bridge=[];
    for(const smile of [-.52,0,.3]){
      draw(0,0,0,{...rig,smile,mouth:.075});read();
      for(const x of [-.045,0,.045]){
        const [r,g,b,a]=pixel(x,.247);
        bridge.push(a>200&&r>155&&g>155&&b>155);
      }
      for(const x of [-.24,.24]){
        let dark=0;
        for(let y=.174;y<.201;y+=.003){
          const [r,g,b,a]=pixel(x,y);
          if(a>200&&r<115&&g<125&&b<130)dark++;
        }
        darkGap.push(dark);
      }
    }
    const samples=[];
    for(const yaw of [-1.35,-.7,0,.7,1.35]){
      for(const mouth of [.075,.5,.98]){
        draw(yaw,0,0,{...rig,mouth,smile:.2,tongue:mouth>.8?1:0});read();
        let opening=0,tongue=0;
        for(let i=0;i<data.length;i+=4){
          const r=data[i],g=data[i+1],b=data[i+2];
          if(r>g*1.6&&r>b*1.2&&r>24)opening++;
          if(r>120&&r>g*1.35&&r>b*1.12)tongue++;
        }
        samples.push({yaw,mouth,opening,tongue,error:gl.getError()});
      }
    }
    return {darkGap,bridge,samples};
  });
  assert.ok(result.bridge.every(Boolean),'dorso arredondado entre os olhos: '+JSON.stringify(result.bridge));
  assert.ok(result.darkGap.every(n=>n>=3),'separação entre olhos e bico: '+JSON.stringify(result.darkGap));
  for(const sample of result.samples)assert.equal(sample.error,0);
  for(const yaw of [-1.35,-.7,0,.7,1.35]){
    const [closed,half,open]=result.samples.filter(s=>s.yaw===yaw);
    assert.ok(open.opening>closed.opening&&half.opening>closed.opening,JSON.stringify([closed,half,open]));
    assert.ok(open.tongue>closed.tongue,JSON.stringify([closed,open]));
  }
});


// A plumagem é parte do corpo, não outra malha: pixels internos permanecem
// uniformes e a flexão dos pés afeta apenas o lado que está caminhando.
test('superfície contínua, materiais estáveis e pés independentes',async t=>{
  const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
  t.after(()=>browser.close());
  const page=await browser.newPage();
  await page.setContent('<canvas width="640" height="640"></canvas>');
  await page.addScriptTag({path:path.join(__dirname,'../../dist/assets/js/pages/tico-model.js')});
  const result=await page.evaluate(()=>{
    const canvas=document.querySelector('canvas'),size=canvas.width;
    const draw=createTicoModel(canvas,false),gl=canvas.getContext('webgl');
    const base={roll:0,look:0,blink:0,breath:0,left:.41,right:.41,forward:0,game:0,steer:0,mouth:.075};
    function capture(rig){
      draw(0,0,0,{...base,...rig});
      const data=new Uint8Array(size*size*4);
      gl.readPixels(0,0,size,size,gl.RGBA,gl.UNSIGNED_BYTE,data);
      return data;
    }
    const at=(x,y)=>4*(Math.round((y*.746+1)*size/2)*size+Math.round((x*.746+1)*size/2));
    const rest=capture({}),left=capture({stepL:.12}),right=capture({stepR:.12});
    let white=0,area=0;
    for(let x=-.30;x<=.30;x+=.012)for(let y=-.86;y<=-.35;y+=.012){
      const i=at(x,y);area++;
      if(rest[i]>140&&rest[i+1]>140&&rest[i+2]>140&&rest[i+3]>200)white++;
    }
    function movement(other,side){
      let diff=0;
      for(let x=.04;x<=.65;x+=.008)for(let y=-1.19;y<-.88;y+=.008){
        const i=at(side*x,y);
        for(let k=0;k<4;k++)diff+=Math.abs(rest[i+k]-other[i+k]);
      }
      return diff;
    }
    let neck=0;
    for(const rig of [{nod:0},{nod:.53,roll:.14},{nod:-.12,look:.3}]){
      const data=capture(rig);
      for(let y=-.27;y<-.12;y+=.015)if(data[at(0,y)+3]>200)neck++;
    }
    return {white,area,neck,left:[movement(left,-1),movement(left,1)],right:[movement(right,-1),movement(right,1)],error:gl.getError()};
  });
  assert.ok(result.white/result.area>.99,JSON.stringify(result));
  assert.ok(result.neck>=30,JSON.stringify(result));
  assert.ok(result.left[0]>result.left[1]*3&&result.right[1]>result.right[0]*3,JSON.stringify(result));
  assert.equal(result.error,0);
});

// O coração deve ser parte da cena 3D: a projeção desloca-se com o giro,
// estreita de perfil e desaparece ao ficar atrás do corpo.
test('coração gira com o mascote e respeita a oclusão',async t=>{
  const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
  t.after(()=>browser.close());
  const page=await browser.newPage();
  await page.setContent('<canvas width="640" height="640"></canvas>');
  await page.addScriptTag({path:path.join(__dirname,'../../dist/assets/js/pages/tico-model.js')});
  const result=await page.evaluate(()=>{
    const canvas=document.querySelector('canvas'),size=canvas.width;
    const draw=createTicoModel(canvas,false),gl=canvas.getContext('webgl');
    const rig={roll:0,look:0,blink:0,breath:0,left:-.01,right:-.01,forward:.94,game:0,steer:0,mouth:.075,heart:1};
    function sample(yaw,heart=1){
      draw(yaw,0,0,{...rig,heart});
      const data=new Uint8Array(size*size*4);
      gl.readPixels(0,0,size,size,gl.RGBA,gl.UNSIGNED_BYTE,data);
      let count=0,sum=0,min=size,max=0;
      for(let i=0;i<data.length;i+=4){
        const r=data[i],g=data[i+1],b=data[i+2],a=data[i+3];
        if(a>200&&r>120&&r>g*1.6&&r>b*1.35){
          const x=(i/4)%size;count++;sum+=x;min=Math.min(min,x);max=Math.max(max,x);
        }
      }
      return {count,x:count?sum/count:null,width:count?max-min:0,error:gl.getError()};
    }
    return {idle:sample(0,0),front:sample(0),left:sample(.75),right:sample(-.75),
      side:sample(Math.PI/2),back:sample(Math.PI),small:sample(0,.5)};
  });
  const {idle,front,left,right,side,back,small}=result;
  assert.ok(front.count>2000&&idle.count<10,JSON.stringify(result));
  assert.ok(left.x<front.x-75&&right.x>front.x+75,JSON.stringify(result));
  assert.ok(side.width<front.width*.6,JSON.stringify(result));
  assert.ok(back.count<10,JSON.stringify(result));
  assert.ok(small.count>0&&small.count<front.count,JSON.stringify(result));
  for(const view of Object.values(result))assert.equal(view.error,0);
});

// Todos os acessórios compartilham a textura e as transformações do corpo.
// Comparamos o framebuffer com e sem cada objeto para medir projeção e profundidade.
test('acessórios e partículas acompanham a câmera tridimensional',async t=>{
  const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
  t.after(()=>browser.close());
  const page=await browser.newPage();
  await page.route('http://localhost/props-test',r=>r.fulfill({contentType:'text/html',body:'<canvas width="640" height="640"></canvas>'}));
  await page.route('http://localhost/tico-props.svg',r=>r.fulfill({path:path.join(__dirname,'../../dist/assets/tico-props.svg'),contentType:'image/svg+xml'}));
  await page.goto('http://localhost/props-test');
  await page.addScriptTag({path:path.join(__dirname,'../../dist/assets/js/pages/tico-model.js')});
  const data=await page.evaluate(async()=>{
    const canvas=document.querySelector('canvas'),size=canvas.width;
    // O renderer possui os próprios atributos e o mesmo contexto da página.
    const draw=createTicoModel(canvas,false,'http://localhost/tico-props.svg'),gl=canvas.getContext('webgl');
    const ready=await draw.ready;
    const base={roll:0,look:0,blink:0,breath:0,left:-.03,right:-.03,forward:1.14,game:0,steer:0,mouth:.075};
    function capture(yaw,props){
      draw(yaw,0,0,{...base,props});
      const pixels=new Uint8Array(size*size*4);
      gl.readPixels(0,0,size,size,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
      return pixels;
    }
    function delta(yaw,prop){
      const before=capture(yaw,[]),after=capture(yaw,[prop]);let count=0,sum=0,min=size,max=0;
      for(let i=0;i<before.length;i+=4){
        let diff=0;for(let k=0;k<4;k++)diff+=Math.abs(before[i+k]-after[i+k]);
        if(diff>42){const x=(i/4)%size;count++;sum+=x;min=Math.min(min,x);max=Math.max(max,x);}
      }
      return {count,x:count?sum/count:null,width:count?max-min:0};
    }
    const held={x:0,y:.13,z:.065,size:.3,hands:true,opacity:1};
    const tiles=['trophy','medal','clipboard-list','toolbox','card','megaphone','search','shield-check','users-round','paw-print','check-circle','heart','zap','message-square','user-round','message-circle-heart','shield-large','sparkle'];
    const checked=tiles.map(tile=>({tile,...delta(0,{...held,tile})}));
    const trophy={...held,tile:'trophy'};
    const floating={tile:'sparkle',x:.83,y:.65,z:.23,size:.13,opacity:1};
    return {ready,checked,front:delta(0,trophy),left:delta(.75,trophy),right:delta(-.75,trophy),side:delta(Math.PI/2,trophy),back:delta(Math.PI,trophy),floatFront:delta(0,floating),floatBack:delta(Math.PI,floating),error:gl.getError()};
  });
  assert.ok(data.ready&&data.checked.every(p=>p.count>300),JSON.stringify(data));
  assert.ok(data.front.count>2000&&data.back.count<10,JSON.stringify(data));
  assert.ok(data.left.x<data.front.x-55&&data.right.x>data.front.x+55,JSON.stringify(data));
  assert.ok(data.side.width<data.front.width*.35,JSON.stringify(data));
  assert.ok(data.floatFront.x>345&&data.floatBack.x<295,JSON.stringify(data));
  assert.equal(data.error,0);
});


// O controle possui entradas independentes e LED reativo no espaço local.
test('controle Tico: analógicos, botões, gatilhos e LED articulados',async t=>{
  const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
  t.after(()=>browser.close());
  const page=await browser.newPage();
  await page.setContent('<canvas width="640" height="640"></canvas>');
  await page.addScriptTag({path:path.join(__dirname,'../../dist/assets/js/pages/tico-model.js')});
  const result=await page.evaluate(()=>{
    const canvas=document.querySelector('canvas'),size=canvas.width;
    const draw=createTicoModel(canvas,true),gl=canvas.getContext('webgl');
    const rig={roll:0,look:0,blink:0,breath:0,left:-.05,right:-.05,forward:1.15,game:1,steer:0,mouth:.075,padLight:1};
    function frame(yaw,extra){
      draw(yaw,0,0,{...rig,...extra});
      const data=new Uint8Array(size*size*4);
      gl.readPixels(0,0,size,size,gl.RGBA,gl.UNSIGNED_BYTE,data);
      return data;
    }
    function delta(extra){
      const a=frame(.65,{}),b=frame(.65,extra);let changed=0;
      for(let i=0;i<a.length;i+=4){
        let d=0;for(let k=0;k<4;k++)d+=Math.abs(a[i+k]-b[i+k]);
        if(d>24)changed++;
      }
      return changed;
    }
    function led(mood){
      const a=frame(0,{padMood:mood});let red=0,green=0,count=0;
      for(let x=-.034;x<=.034;x+=.005)for(let y=-.521;y<=-.505;y+=.003){
        const i=4*(Math.round((y*.746+1)*size/2)*size+Math.round((x*.746+1)*size/2));
        red+=a[i];green+=a[i+1];count++;
      }
      return [red/count,green/count];
    }
    return {left:delta({padLX:1,padLY:-1}),right:delta({padRX:-1,padRY:1}),
      a:delta({padA:1}),b:delta({padB:1}),x:delta({padX:1}),y:delta({padY:1}),
      leftTrigger:delta({padL:1}),rightTrigger:delta({padR:1}),win:led(1),loss:led(-1),error:gl.getError()};
  });
  for(const name of ['left','right','a','b','x','y','leftTrigger','rightTrigger'])assert.ok(result[name]>10,name+': '+JSON.stringify(result));
  assert.ok(result.win[1]>result.win[0]&&result.loss[0]>result.loss[1],JSON.stringify(result));
  assert.equal(result.error,0);
});

test('animação do jogo alterna reações fictícias e entradas independentes',async t=>{
  const browser=await chromium.launch({channel:'chrome'});
  t.after(()=>browser.close());
  const page=await browser.newPage({reducedMotion:'no-preference'});
  await page.route('**/*',route=>{
    const url=new URL(route.request().url());
    if(url.pathname.endsWith('/tico-model.js'))return route.fulfill({
      contentType:'application/javascript',body:'window.gameFrames=[];window.createTicoModel=()=>(x,y,z,rig)=>gameFrames.push({...rig});'
    });
    if(url.hostname==='localhost')return route.fulfill({path:path.join(__dirname,'../../dist',url.pathname)});
    return route.fulfill({contentType:'text/css',body:''});
  });
  await page.addInitScript(()=>{
    const raf=window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame=fn=>fn.name==='render'?(window.gameStep=fn,-1):raf(fn);
  });
  await page.goto('http://localhost/tico.html');
  await page.waitForFunction(()=>!!window.gameStep);
  const result=await page.evaluate(()=>{
    let time=performance.now();
    const step=n=>{for(let i=0;i<n;i++)window.gameStep(time+=80);};
    step(45);
    const rounds=[];
    for(let n=0;n<2;n++){
      const start=gameFrames.length;
      document.querySelector('[data-action=games]').click();
      step(47);
      rounds.push(gameFrames.slice(start).filter(r=>r.game>.83));
      step(12);
    }
    return rounds;
  });
  assert.ok(result[0].some(f=>f.padMood>.45&&f.smile>.08));
  assert.ok(result[1].some(f=>f.padMood<-.45&&f.smile<0));
  for(const frames of result){
    assert.ok(frames.some(f=>f.padLX>.4)&&frames.some(f=>f.padLX<-.4));
    assert.ok(frames.some(f=>f.padA>.7)&&frames.some(f=>f.padB>.7)&&frames.some(f=>f.padL>.7));
    assert.ok(frames.every(f=>[f.padLX,f.padLY,f.padRX,f.padRY,f.padA,f.padB,f.padX,f.padY,f.padL,f.padR,f.padLight,f.padMood].every(Number.isFinite)));
  }
});

// A gag move apenas a asa atrás do corpo, mantendo a cabeça e a boina estáveis.
test('gag de coçar o traseiro movimenta a asa na região inferior',async t=>{
  const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
  t.after(()=>browser.close());
  const page=await browser.newPage();
  await page.setContent('<canvas width="640" height="640"></canvas>');
  await page.addScriptTag({path:path.join(__dirname,'../../dist/assets/js/pages/tico-model.js')});
  const result=await page.evaluate(()=>{
    const canvas=document.querySelector('canvas'),size=canvas.width;
    const draw=createTicoModel(canvas,false),gl=canvas.getContext('webgl');
    const rig={roll:-.09,look:-.73,blink:0,breath:0,left:.41,right:.41,forward:0,game:0,steer:0,mouth:.075,smile:.16,scratch:1};
    function frame(rub,scratch=1){
      draw(2.08,-.065,0,{...rig,scratch,scratchRub:rub});
      const data=new Uint8Array(size*size*4);
      gl.readPixels(0,0,size,size,gl.RGBA,gl.UNSIGNED_BYTE,data);
      return data;
    }
    const a=frame(-1),b=frame(1),idle=frame(0,0);
    function delta(first,second){
      let lower=0,upper=0;
      for(let i=0;i<first.length;i+=4){
        let diff=0;for(let k=0;k<4;k++)diff+=Math.abs(first[i+k]-second[i+k]);
        if(diff>24){if(Math.floor(i/4/size)<size/2)lower++;else upper++;}
      }
      return {lower,upper};
    }
    return {rub:delta(a,b),pose:delta(a,idle),error:gl.getError()};
  });
  assert.ok(result.pose.lower>500&&result.rub.lower>100,JSON.stringify(result));
  assert.equal(result.rub.upper,0);
  assert.equal(result.error,0);
});


// As gags com contato das asas não ativam o coração nem recortam a figura.
test('gags de asas cruzadas e risada preservam a geometria',async t=>{
  const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
  t.after(()=>browser.close());
  const page=await browser.newPage();
  await page.setContent('<canvas width="640" height="640"></canvas>');
  await page.addScriptTag({path:path.join(__dirname,'../../dist/assets/js/pages/tico-model.js')});
  const r=await page.evaluate(()=>{
    const canvas=document.querySelector('canvas'),size=canvas.width;
    const draw=createTicoModel(canvas,false),gl=canvas.getContext('webgl');
    const base={roll:0,look:0,blink:0,breath:0,left:-.04,right:-.04,forward:.85,game:0,steer:0,mouth:.075};
    function frame(extra){
      draw(.23,-.065,0,{...base,...extra});
      const data=new Uint8Array(size*size*4);
      gl.readPixels(0,0,size,size,gl.RGBA,gl.UNSIGNED_BYTE,data);
      return data;
    }
    const rest=frame({}),crossed=frame({crossWings:1}),belly=frame({bellyHold:1});
    function changed(a,b){let count=0;
      for(let i=0;i<a.length;i+=4)if(Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2])+Math.abs(a[i+3]-b[i+3])>35)count++;
      return count;
    }
    const trip=frame({left:1.4,right:1.6,sway:.25,stepL:.11,zoom:.12,mouth:.6});
    let border=0;
    for(let x=0;x<size;x++)for(const y of [0,size-1])if(trip[(y*size+x)*4+3]>10)border++;
    for(let y=0;y<size;y++)for(const x of [0,size-1])if(trip[(y*size+x)*4+3]>10)border++;
    let pink=0;
    for(let i=0;i<crossed.length;i+=4)if(crossed[i]>120&&crossed[i]>crossed[i+1]*1.6&&crossed[i]>crossed[i+2]*1.35)pink++;
    return {cross:changed(rest,crossed),belly:changed(rest,belly),distinct:changed(crossed,belly),border,pink,error:gl.getError()};
  });
  assert.ok(r.cross>1000&&r.belly>700&&r.distinct>300,JSON.stringify(r));
  assert.equal(r.border,0);
  assert.equal(r.pink,0);
  assert.equal(r.error,0);
});


// Regressão do CTA comercial: o botão não pode escapar do seu cartão, mesmo
// nas larguras intermediárias em que os itens alternam de linha.
test('CTAs dos banners comerciais permanecem dentro das bordas',async t=>{
  const browser=await chromium.launch({channel:'chrome',args:['--disable-webgl']});
  t.after(()=>browser.close());
  const page=await browser.newPage({reducedMotion:'reduce'});
  await page.route('**/*',route=>{
    const url=new URL(route.request().url());
    if(url.hostname==='localhost')return route.fulfill({path:path.join(__dirname,'../../dist',url.pathname)});
    return route.fulfill({contentType:'text/css',body:''});
  });
  for(const file of ['tico.html','funcionalidades.html','comandos.html','novidades.html']){
    await page.goto('http://localhost/'+file);
    for(const width of [1920,1024,900,883,800,768,721,720,390,320]){
      await page.setViewportSize({width,height:900});
      const overflow=await page.locator('.com-banner').evaluateAll(banners=>banners.flatMap(el=>{
        const c=el.getBoundingClientRect(),css=getComputedStyle(el);
        const left=c.left+parseFloat(css.paddingLeft)-1,right=c.right-parseFloat(css.paddingRight)+1;
        const top=c.top+parseFloat(css.paddingTop)-1,bottom=c.bottom-parseFloat(css.paddingBottom)+1;
        return [...el.querySelectorAll('.com-btn')].filter(btn=>{
          const b=btn.getBoundingClientRect();
          return b.left<left||b.right>right||b.top<top||b.bottom>bottom;
        }).map(btn=>btn.textContent.trim());
      }));
      assert.deepEqual(overflow,[],file+' '+width);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),file+' '+width);
    }
  }
});

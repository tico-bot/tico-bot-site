'use strict';
// Malha paramétrica em coordenadas locais. A frente do mascote aponta para +Z.
window.createTicoModel = function createTico(canvas,withController=true) {
  const gl=canvas.getContext('webgl',{alpha:true,antialias:true});
  if(!gl)throw Error();
  const program=gl.createProgram();
  function shader(type,source){
    const part=gl.createShader(type);
    gl.shaderSource(part,source);
    gl.compileShader(part);
    if(!gl.getShaderParameter(part,gl.COMPILE_STATUS))throw Error();
    gl.attachShader(program,part);
    gl.deleteShader(part);
  }
  shader(gl.VERTEX_SHADER,`
    attribute vec3 point,normal,color;
    attribute float part;
    uniform vec3 pose;
    uniform vec4 face, wings;
    uniform vec2 pad;
    uniform vec4 motion,detail;
    uniform vec4 cap;
    uniform vec3 flight;
    uniform vec4 eyes, expression, gesture;
    varying vec3 n,c;
    varying vec4 material;
    mat2 rot(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
    const vec3 shoulderR=vec3(.49,-.1,.025);
    const vec3 brim=vec3(.644,.775,.155);
    const float span=.865;
    vec3 headRotation(vec3 v){
      v.yz=rot(expression.w)*v.yz;
      v.xy=rot(face.x)*v.xy;
      v.xz=rot(face.y)*v.xz;
      return v;
    }
    vec3 headPoint(vec3 v){
      return headRotation(v-vec3(0.,.24,0.))+vec3(0.,.24+face.w,0.);
    }
    // O encaixe da ponta é calculado antes do balanço e da rotação do corpo.
    // No contato inicial e na devolução ele coincide exatamente com a aba.
    float wristAngle(){return -.22*gesture.x;}
    vec3 padPoint(vec3 v){
      v.xy=rot(pad.y)*v.xy;
      return v+vec3(0.,-.49,.76);
    }
    // A aba da boina e o ponto de contato da asa usam o mesmo referencial.
    vec3 capRotation(vec3 v){
      v.xy=rot(cap.x)*v.xy;
      v.yz=rot(cap.y)*v.yz;
      return v;
    }
    vec3 rightTip(){
      vec3 seat=vec3(0.,.83,0.);
      vec3 anchor=seat+capRotation(brim-seat)+vec3(0.,cap.z,cap.w);
      vec3 arm=headPoint(anchor)-shoulderR;
      arm.xy=rot(wristAngle())*arm.xy;
      return shoulderR+arm*(1.+.43*gesture.x);
    }
    void main(){
      vec3 p=point;
      n=normal;
      c=color;
      material=vec4(point,part);
      if(part==16.){
        float stepHeight=point.x<0.?motion.x:motion.y;
        p.y+=stepHeight;
        p.z+=.65*stepHeight;
        p.yz=vec2(-1.077,.185)+rot(-stepHeight*2.)*(p.yz-vec2(-1.077,.185));
        n.yz=rot(-stepHeight*2.)*n.yz;
      }else if(part==5.){
        p=padPoint(p);
        n.xy=rot(pad.y)*n.xy;

      }else if(part==3.||part==4.){
        float side=part==3.?-1.:1.;
        float angle=side*(part==3.?wings.x:wings.y);
        vec3 shoulder=vec3(side*.49,-.1,.025);
        float grip=part==4.?detail.z:0.;
        float lockPoint=smoothstep(.65,1.,grip);
        vec3 axis=rightTip()-shoulderR;
        if(grip>0.)angle=mix(angle,atan(axis.x,-axis.y),grip);
        p-=shoulder;
        float bend=side*motion.w*smoothstep(.22,.84,-p.y)*(1.-lockPoint);
        p.xy=rot(bend)*(p.xy+vec2(0.,.32))-vec2(0.,.32);
        n.xy=rot(bend)*n.xy;
        p.xy=rot(angle)*p.xy;
        n.xy=rot(angle)*n.xy;
        float forward=mix(wings.z,-atan(axis.z,max(.01,axis.y)),lockPoint);
        p.yz=rot(-forward)*p.yz;
        n.yz=rot(-forward)*n.yz;
        p+=shoulder;
        // As pontas se encontram na frente do peito durante o coração.
        float reach=clamp((-.1-point.y)/span,0.,1.);
        p.x-=side*gesture.w*.47*reach*reach;
        p.y+=gesture.w*.145*sin(3.14159*reach);
        p.z+=gesture.w*.15*reach;
        if(pad.x>0.&&grip==0.){
          // Encaixe nas empunhaduras, inclusive durante a inclinação do controle.
          vec3 tip=vec3(0.,-span,0.);
          tip.xy=rot(side*motion.w)*(tip.xy+vec2(0.,.32))-vec2(0.,.32);
          tip.xy=rot(angle)*tip.xy;
          tip.yz=rot(-forward)*tip.yz;
          tip+=shoulder+gesture.w*vec3(-side*.47,0.,.15);
          vec3 handle=padPoint(vec3(side*.417,-.04,0.));
          p+=smoothstep(.32,.83,pad.x)*reach*reach*(handle-tip);
        }
        if(lockPoint>0.){
          // Preserva o volume transversal da asa e curva o cotovelo para fora.
          vec3 center=vec3(0.,-span*reach,0.);
          center.xy=rot(angle)*center.xy;
          center.yz=rot(-forward)*center.yz;
          p+=lockPoint*(axis*reach-center);
          p.x+=lockPoint*.145*sin(3.14159265*reach);
        }
      }else if(part>=1.){
        float side=sign(point.x);
        if(part==8.){
          p.y+=eyes.w*(side<0.?1.:-.38)+expression.x;
        }
        if(part==7.){
          p.xy+=vec2(eyes.x+side*detail.y,eyes.y);
        }
        if(part==12.||part==13.){
          // Setores elipsoidais giram sobre o globo ocular.
          float lid=part==12.?1.:-1.;
          float closed=max(face.z,side<0.?eyes.z:0.);
          float angle=lid*(1.49-pow(closed,.68)*1.51);
          vec3 center=vec3(side*.244,.46,.505);
          vec3 radius=vec3(.204,.272,.176);
          vec3 q=(p-center)/radius;
          q.yz=rot(-angle)*q.yz;
          p=center+q*radius;
          n=normalize(q/radius);
        }
        if(part==1.){
          float cheek=exp(-35.*pow(abs(abs(p.x)-.39),2.)-42.*(p.y-.29)*(p.y-.29));
          p.z+=.085*cheek*max(0.,expression.y)*step(0.,p.z);
        }
        if((part>=9.&&part<=11.)||part==14.){
          float width=max(0.,1.-p.x*p.x/.145);
          if(part==9.)p.y+=.115*p.x*p.x;
          if(part==14.){
            p.x*=detail.x;
            p.z=.65+(p.z-.65)*detail.x;
          }
          float curve=.113+(.71+expression.y)*p.x*p.x;
          float depth=max(0.,p.z-.53);
          float jaw=clamp(expression.z,0.,1.)*width;
          float weight=part==10.?clamp((.052-p.y)/.116,0.,1.):1.;
          if(part==11.){
            p.y+=.075*jaw*depth;
          }else{
            float hinge=.48*jaw*weight;
            p.yz=vec2(0.,.53)+rot(hinge)*(p.yz-vec2(0.,.53));
            n.yz=rot(hinge)*n.yz;
            if(part==14.){
              p.z+=detail.x*.069;
              p.y+=detail.x*.034-.15*jaw*detail.x*.069;
            }
          }
          p.y+=curve;
        }
        if(part==6.||part==15.){
          p=headRotation(capRotation(p-brim));
          n=headRotation(capRotation(n));
          p.xy=rot(wristAngle())*p.xy;
          n.xy=rot(wristAngle())*n.xy;
          p+=rightTip();
          if(flight.x>0.){
            // Arco no espaço do corpo. A correção é zero na soltura e na captura.
            vec3 pivot=rightTip()+vec3(-.61,.16,0.);
            p-=pivot;
            p.xy=rot(flight.y)*p.xy;
            n.xy=rot(flight.y)*n.xy;
            p.xz=rot(flight.z)*p.xz;
            n.xz=rot(flight.z)*n.xz;
            p+=pivot+vec3(0.,flight.x,0.);
          }
        }else{
          n=headRotation(n);
          p=headPoint(p);
        }
      }else{
        p.xz*=1.+wings.w*max(0.,1.-abs(p.y+.45)*2.);
      }
      p.y=(p.y+1.18)*(1.-motion.z)-1.18;
      p.x*=1.+motion.z*.38;
      p.y+=.96;
      p.xy=rot(gesture.y)*p.xy;
      n.xy=rot(gesture.y)*n.xy;
      p.y-=.96;
      p*=1.-gesture.z;
      p.xz=rot(pose.x)*p.xz;
      n.xz=rot(pose.x)*n.xz;
      p.yz=rot(pose.y)*p.yz;
      n.yz=rot(pose.y)*n.yz;
      p.y+=pose.z;
      gl_Position=vec4(p.xy*.746,-p.z*.4,1.);
    }`);
  shader(gl.FRAGMENT_SHADER,`
    precision mediump float;
    uniform highp vec2 pad;
    varying vec3 n,c;
    varying vec4 material;
    void main(){
      vec3 N=normalize(n);
      float key=max(0.,dot(N,normalize(vec3(-.55,.85,.72))));
      float rim=pow(1.-max(0.,N.z),3.);
      float gloss=pow(max(0.,dot(N,normalize(vec3(-.38,.51,1.)))),28.);
      vec3 mint=vec3(.45,1.,.78);
      vec3 light=c*(.67+.36*key+.1*N.y)+vec3(.08,.09,.105)*gloss;
      light+=mint*rim*(.13+.24*max(0.,N.x));
      light+=mint*.12*pow(max(0.,dot(N,normalize(vec3(.93,.6,-.2)))),4.);
      float id=material.w;
      vec3 local=material.xyz;
      float grain=sin(172.*local.x+36.*local.z)*cos(165.*local.y-31.*local.z);
      if(id==6.)light+=.011*grain;
      if(id<=1.||id==3.||id==4.)light+=.006*grain;
      if(id==7.)light+=vec3(.26,.32,.36)*pow(max(0.,dot(N,normalize(vec3(.34,.6,1.)))),58.);
      if(id==10.)light=c*(.3+.65*smoothstep(.5,.86,local.z));
      if(id==14.)light=c*(.48+.52*key)+.15*gloss;
      if(id==9.||id==11.)light*=.77+.23*smoothstep(.52,.8,local.z);
      if(id==15.)light=vec3(.86,.91,.98)*(.79+.18*N.y+.22*abs(N.x)+.15*cos(33.*local.y));
      gl_FragColor=vec4(light,id==5.?smoothstep(.83,1.,pad.x):1.);
    }`);
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error();
  gl.useProgram(program);
  const compact=(canvas.parentElement?.clientWidth||canvas.width)<330;
  const vertices=[],indices=[],{sin,cos,PI}=Math;
  const ink=[.115,.124,.145],white=[.98,.988,1],black=[.026,.028,.037],felt=[.18,.19,.21];
  // Normais calculadas na superfície para manter as curvas suaves mesmo com poucos segmentos.
  function surface(fn,color,w=36,h=22){
    if(compact){w=Math.ceil(w*.75);h=Math.ceil(h*.75);}
    const base=vertices.length/9;
    for(let j=0;j<=h;j++)for(let i=0;i<=w;i++){
      const u=i/w,v=j/h;
      const diff=(a,b)=>a.map((x,k)=>x-b[k]);
      const [a,b,c]=diff(fn(u+.001,v),fn(u-.001,v));
      const [d,e,f]=diff(fn(u,v+.001),fn(u,v-.001));
      const normal=[b*f-c*e,c*d-a*f,a*e-b*d];
      const len=Math.hypot(...normal)||1;
      vertices.push(...fn(u,v),...normal.map(x=>x/len),...color);
      if(i<w&&j<h){
        const k=base+j*(w+1)+i;
        indices.push(k,k+1,k+w+1,k+1,k+w+2,k+w+1);
      }
    }
  }
  const power=(x,p)=>Math.sign(x)*Math.pow(Math.abs(x),p);
  function oval(color,center,size,angle=0,p=1,warp=null){
    const small=Math.max(...size)<.18;
    surface((u,v)=>{
      const t=(v-.5)*3.1415,r=power(cos(t),p);
      let x=r*sin(u*2*PI)*size[0],y=power(sin(t),p)*size[1],z=r*cos(u*2*PI)*size[2];
      if(warp)[x,y,z]=warp(x,y,z);
      return [center[0]+x*cos(angle)-y*sin(angle),center[1]+y*cos(angle)+x*sin(angle),center[2]+z];
    },color,small?18:44,small?12:28);
  }
  // Cada intervalo de vértices compartilha uma articulação.
  const parts=[];
  function finishPart(id){
    while(parts.length<vertices.length/9)parts.push(id);
  }
  // Corpo, peito e pés.
  oval(ink,[0,-.43,0],[.628,.72,.54],0,.86,(x,y,z)=>[x*(1-.22*y),y,z]);
  oval(white,[0,-.51,.21],[.515,.61,.39]);
  finishPart(0);
  for(const side of [-1,1])oval(felt,[side*.32,-1.077,.185],[.304,.127,.405],side*.07,.85);
  finishPart(16);
  for(const side of [-1,1]){
    oval(ink,[side*.49,-.46,.025],[.167,.505,.194],0,.93,(x,y,z)=>[x*(1+.32*y),y,z]);
    finishPart(side<0?3:4);
  }
  oval(ink,[0,.39,0],[.636,.626,.582],.025,.71);
  finishPart(1);
  for(const s of [-1,1]){
    oval(white,[s*.244,.46,.505],[.19,.258,.105],s*.1);
    finishPart(2);
    oval(black,[s*.237,.422,.583],[.112,.158,.055],s*.07);
    oval(white,[s*.237-.039,.493,.632],[.028,.035,.011]);
    oval(white,[s*.237+.03,.377,.636],[.012,.012,.007]);
    finishPart(7);
    oval([.32,.30,.31],[s*.257,.735,.514],[.106,.018,.025],-s*.17);
    finishPart(8);
    for(const lid of [1,-1]){
      surface((u,v)=>{
        const a=(u-.5)*PI,b=lid*v*1.59;
        return [s*.244+.204*sin(a),.46+.272*cos(a)*sin(b),.505+.176*cos(a)*cos(b)];
      },ink,26,12);
      finishPart(lid>0?12:13);
    }
  }
  // O perfil de cada metade afina nas comissuras. A articulação fica em z=.53.
  oval(white,[0,-.055,.655],[.378,.06,.215],0,.8);
  finishPart(9);
  surface((u,v)=>{
    const x=2*u-1, span=Math.sqrt(Math.max(0,1-x*x));
    return [.363*x,(v-.5)*.124*(.75+.25*span),.555+span*(.237+.069*(2*v-1)**2)];
  },[.165,.026,.048],40,16);
  finishPart(10);
  oval([1,.32,.41],[0,-.044,.743],[.174,.032,.096],0,.92);
  finishPart(14);
  oval(white,[0,.092,.661],[.39,.098,.238],0,.77);
  for(const s of [-1,1])oval(black,[s*.092,.164,.849],[.032,.015,.019],-s*.36);
  finishPart(11);
  // Boina inclinada e estrela de cinco pontas.
  oval(black,[0,.816,0],[.626,.115,.57],-.13,.53);
  oval([.14,.145,.158],[.05,.967,-.015],[.727,.233,.628],-.145,.72);
  finishPart(6);
  const star=(i,r)=>[-.18+r*sin(i*PI/5),1.016+r*cos(i*PI/5),.61];
  for(let i=0;i<10;i++){
    const k=vertices.length/9;
    for(const pt of [[-.18,1.016,.636],star(i,i%2?.055:.121),star(i+1,i%2?.121:.055)])
      vertices.push(...pt,.52*sin((i+.5)*PI/5),.52*cos((i+.5)*PI/5),.85,...white);
    indices.push(k,k+1,k+2);
  }
  finishPart(15);
  const bodyCount=indices.length;
  if(withController){
  // Controle com empunhaduras, direcional, botões e luz central.
  const shell=[.75,.86,.88],mint=[.3,.99,.7];
  oval(shell,[0,0,0],[.426,.17,.112],0,.54);
  for(const side of [-1,1]){
    oval(shell,[side*.351,-.069,0],[.12,.208,.105],side*.31,.76);
    oval(ink,[side*.115,-.057,.111],[.05,.05,.034]);
  }
  oval(ink,[-.263,.032,.115],[.09,.028,.021],0,.42);
  oval(ink,[-.263,.032,.115],[.028,.09,.022],0,.42);
  oval(mint,[0,.068,.115],[.068,.012,.012]);
  for(let i=0;i<4;i++){
    oval([mint,[1,.58,.26],[.36,.59,1],[1,.32,.49]][i],
      [.275+.069*cos(i*PI/2),.027+.069*sin(i*PI/2),.117],[.03,.03,.022]);
  }
  finishPart(5);
  }
  function buffer(type,data){
    gl.bindBuffer(type,gl.createBuffer());
    gl.bufferData(type,data,gl.STATIC_DRAW);
  }
  if(parts.length!==vertices.length/9||parts.length>65536||
     indices.some(index=>index<0||index>=parts.length))throw RangeError('Malha inválida');
  buffer(gl.ARRAY_BUFFER,new Float32Array(vertices));
  buffer(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(indices));
  ['point','normal','color'].forEach((name,i)=>{
    const location=gl.getAttribLocation(program,name);
    gl.enableVertexAttribArray(location);
    gl.vertexAttribPointer(location,3,gl.FLOAT,false,36,i*12);
  });
  buffer(gl.ARRAY_BUFFER,new Uint8Array(parts));
  const part=gl.getAttribLocation(program,'part');
  gl.enableVertexAttribArray(part);
  gl.vertexAttribPointer(part,1,gl.UNSIGNED_BYTE,false,0,0);
  gl.enable(gl.DEPTH_TEST);
  const face=gl.getUniformLocation(program,'face');
  const wings=gl.getUniformLocation(program,'wings');
  const pad=gl.getUniformLocation(program,'pad');
  const pose=gl.getUniformLocation(program,'pose');
  const eyes=gl.getUniformLocation(program,'eyes');
  const expression=gl.getUniformLocation(program,'expression');
  const cap=gl.getUniformLocation(program,'cap');
  const flight=gl.getUniformLocation(program,'flight');
  const motion=gl.getUniformLocation(program,'motion');
  const detail=gl.getUniformLocation(program,'detail');
  const gesture=gl.getUniformLocation(program,'gesture');
  return (yaw,pitch,lift,rig)=>{
    gl.uniform4f(cap,rig.capRoll??0,rig.capPitch??0,rig.capLift??0,rig.capSlide??0);
    gl.uniform3f(flight,rig.air??0,rig.spin??0,rig.twist??0);
    gl.uniform4f(motion,rig.stepL||0,rig.stepR||0,rig.squash||0,rig.flex||0);
    gl.uniform4f(detail,rig.tongue||0,rig.focus||0,rig.grip||0,0);
    gl.uniform4f(eyes,rig.eyeX||0,rig.eyeY||0,rig.wink||0,rig.brow||0);
    gl.uniform4f(expression,rig.raise||0,rig.smile||0,rig.mouth||0,rig.nod||0);
    gl.uniform4f(gesture,rig.hat||0,rig.sway||0,rig.zoom||0,rig.heart||0);
    gl.viewport(0,0,canvas.width,canvas.height);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    gl.uniform3f(pose,yaw,pitch,lift);
    gl.uniform4f(face,rig.roll,rig.look,rig.blink,rig.breath);
    gl.uniform4f(wings,rig.left,rig.right,rig.forward,rig.breath);
    gl.uniform2f(pad,rig.game,rig.steer);
    const showPad=rig.game>.83;
    if(showPad){
      gl.enable(gl.BLEND);
      gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
    }
    gl.drawElements(gl.TRIANGLES,showPad?indices.length:bodyCount,gl.UNSIGNED_SHORT,0);
    if(showPad)gl.disable(gl.BLEND);
  };
};

'use strict';
// Malha paramétrica em coordenadas locais. A frente do mascote aponta para +Z.
// Atlas único reutilizado por todas as instâncias; os nomes são canônicos.
const propTiles=["trophy","medal","clipboard-list","toolbox","card","megaphone","search","shield-check","users-round","paw-print","check-circle","heart","zap","message-square","user-round","message-circle-heart","shield-large","sparkle"];
let propAtlasPromise;
function loadTicoPropAtlas(url){
  return propAtlasPromise??=new Promise((resolve,reject)=>{
    const image=new Image();image.onload=()=>resolve(image);image.onerror=reject;image.src=url;
  });
}
window.createTicoModel = function createTico(canvas,withController=true,atlasURL=null) {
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
    uniform vec4 lens;
    uniform mat4 joint;
    uniform vec4 pigment;
    // Cinemática da fauna: zero para os modelos e acessórios existentes.
    uniform vec4 animalRigA,animalRigB;
    uniform vec4 trainerWorld,trainerHand;
    vec4 projectWorld(vec3 p){
      p.xz=mat2(lens.x,lens.y,-lens.y,lens.x)*p.xz;
      p.y-=.81;
      p.yz=mat2(.975,.222,-.222,.975)*p.yz;
      float depth=7.4-p.z;
      return vec4(p.x*lens.z,p.y*lens.w,1.012*depth-.44,depth);
    }
    uniform vec4 face, wings;
    uniform vec2 pad;
    uniform vec4 motion,detail;
    uniform vec4 cap;
    uniform vec3 flight;
    uniform vec4 eyes, expression, gesture;
    uniform vec4 propPose,propTile;
    uniform vec3 propStyle;
    uniform vec4 padSticks,padButtons;
    uniform vec4 padExtras;
    uniform vec2 scratchPose,gagWings;
    varying vec2 propUV;
    varying vec3 n,c;
    varying vec4 material;
    varying vec3 faunaLocal;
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
    // A ponta de cada asa usa a mesma cinemática da pose de coração.
    vec3 heartTip(float side){
      float angle=side*(side<0.?wings.x:wings.y);
      vec3 shoulder=vec3(side*.49,-.1,.025);
      vec3 tip=vec3(0.,-span,0.);
      tip.xy=rot(side*motion.w)*(tip.xy+vec2(0.,.32))-vec2(0.,.32);
      tip.xy=rot(angle)*tip.xy;
      tip.yz=rot(-wings.z)*tip.yz;
      tip+=shoulder;
      tip.x-=side*gesture.w*.47;
      tip.z+=gesture.w*.15;
      return tip;
    }
    vec2 limbCurve(vec2 a,vec2 b,vec2 ma,vec2 mb,float t){
      float t2=t*t,t3=t2*t;
      return (2.*t3-3.*t2+1.)*a+(t3-2.*t2+t)*ma+(-2.*t3+3.*t2)*b+(t3-t2)*mb;
    }
    vec2 limbTangent(vec2 a,vec2 b,vec2 ma,vec2 mb,float t){
      float t2=t*t;
      return (6.*t2-6.*t)*a+(3.*t2-4.*t+1.)*ma+(-6.*t2+6.*t)*b+(3.*t2-2.*t)*mb;
    }
    void main(){
      vec3 p=point;
      n=normal;
      c=color;
      material=vec4(point,part);
      faunaLocal=point;
      propUV=vec2(0.);
      if(part==90.){
        // Cada pata usa uma só superfície. A curva atravessa ombro, joelho,
        // jarrete e tornozelo; as normais acompanham o eixo deformado.
        vec3 localN=normal;
        if(animalRigB.w==1.){
          vec2 a,b,ma,mb,base=vec2(0.),knee=animalRigA.xy,hock=animalRigA.zw,foot=animalRigB.xy;
          float at=clamp(point.x,0.,1.)*3.;
          float partT;
          if(at<1.){a=base;b=knee;ma=knee;mb=(hock-base)*.5;partT=at;}
          else if(at<2.){a=knee;b=hock;ma=(hock-base)*.5;mb=(foot-knee)*.5;partT=at-1.;}
          else{a=hock;b=foot;ma=(foot-knee)*.5;mb=foot-hock;partT=at-2.;}
          vec2 dir=normalize(limbTangent(a,b,ma,mb,partT)+vec2(0.,-.0001));
          vec2 radial=vec2(-dir.y,dir.x);
          p.xy=limbCurve(a,b,ma,mb,partT)+radial*point.y;
          p.z+=animalRigB.z*smoothstep(.10,.84,point.x);
          localN=vec3(dir*normal.x+radial*normal.y,normal.z);
        }else if(animalRigB.w==2.){
          // A raiz não desliza; o movimento cresce até a ponta da cauda.
          float q=clamp(point.x/.67,0.,1.);
          float flex=q*q;
          p.z+=animalRigB.x*flex;
          p.y+=animalRigB.y*flex;
          localN=normalize(vec3(normal.x-(2.*q/.67)*(normal.z*animalRigB.x+normal.y*animalRigB.y),normal.yz));
        }else if(animalRigB.w==3.){
          // Cabeça, pescoço, peito e garupa da capivara são a mesma superfície.
          vec3 pivot=vec3(-.67,.27,0.),q=point-pivot,v=normal;
          q.xy=rot(animalRigA.z)*q.xy;v.xy=rot(animalRigA.z)*v.xy;
          q.yz=rot(animalRigA.x)*q.yz;v.yz=rot(animalRigA.x)*v.yz;
          q.xz=rot(-animalRigA.y)*q.xz;v.xz=rot(-animalRigA.y)*v.xz;
          float neck=(1.-smoothstep(-.49,-.13,point.x))*mix(1.,smoothstep(-.23,.12,point.y),smoothstep(-.62,-.42,point.x));
          p=mix(point,q+pivot+animalRigB.xyz,neck);
          localN=normalize(mix(normal,v,neck));
        }
        vec3 world=(joint*vec4(p,1.)).xyz;
        n=normalize(mat3(joint)*vec3(localN.x/dot(joint[0].xyz,joint[0].xyz),
          localN.y/dot(joint[1].xyz,joint[1].xyz),localN.z/dot(joint[2].xyz,joint[2].xyz)));
        c=pigment.rgb;
        if(pigment.w==94.||pigment.w>=98.){c*=color;propUV=point.xy;}
        material=vec4(world,max(90.,pigment.w));
        gl_Position=projectWorld(world);
        return;
      }
      if(part==16.){
        float stepHeight=point.x<0.?motion.x:motion.y;
        p.y+=stepHeight;
        p.z+=.65*stepHeight;
        // Os dedos flexionam com o passo, sem deslocar o calcanhar.
        float toes=smoothstep(.22,.54,p.z);
        p.y+=.42*stepHeight*toes;
        p.z-=.16*stepHeight*toes;
        p.yz=vec2(-1.077,.185)+rot(-stepHeight*2.)*(p.yz-vec2(-1.077,.185));
        n.yz=rot(-stepHeight*2.)*n.yz;
      }else if(part==19.){
        propUV=propTile.xy+vec2((point.x+1.)*.5,(1.-point.y)*.5)*propTile.zw;
        p*=propPose.w;
        p.xy=rot(propStyle.x)*p.xy;
        vec3 center=propPose.xyz;
        if(propStyle.z>.5){
          center+=(heartTip(-1.)+heartTip(1.))*.5;
          // Limites anatômicos: a placa fica no peito, mesmo com asas abertas,
          // inclinadas ou erguidas. Considera a altura real após a rotação.
          float extent=propPose.w*(abs(cos(propStyle.x))+abs(sin(propStyle.x)));
          center.y=clamp(center.y,-.99+extent,-.16-extent);
          center.z=max(center.z,.59);
        }
        p+=center;
      }else if(part==18.){
        // Coração volumétrico no referencial do corpo; gira e é ocluído junto ao mascote.
        float strength=clamp(gesture.w,0.,1.);
        vec3 anchor=(heartTip(-1.)+heartTip(1.))*.5;
        p*=smoothstep(.025,1.,strength);
        p+=anchor+vec3(0.,.115,.025);
      }else if(part==5.||(part>=20.&&part<=28.)){
        // Analógicos e botões são articulados no espaço local do controle.
        if(part==20.||part==21.){
          vec2 axis=part==20.?padSticks.xy:padSticks.zw;
          vec3 pivot=vec3(part==20.?-.125:.125,-.052,.12);
          p-=pivot;
          p.xz=rot(-axis.x*.36)*p.xz;
          p.yz=rot(axis.y*.36)*p.yz;
          n.xz=rot(-axis.x*.36)*n.xz;
          n.yz=rot(axis.y*.36)*n.yz;
          p+=pivot;
        }
        if(part>=22.&&part<=25.){
          float pressed=part==22.?padButtons.x:part==23.?padButtons.y:part==24.?padButtons.z:padButtons.w;
          p.z-=.020*pressed;
        }
        if(part==26.||part==27.)p.y-=.024*(part==26.?padExtras.x:padExtras.y);
        p=padPoint(p);
        n.xy=rot(pad.y)*n.xy;

      }else if(part==3.||part==4.){
        float side=part==3.?-1.:1.;
        float angle=side*(part==3.?wings.x:wings.y);
        vec3 shoulder=vec3(side*.49,-.1,.025);
        float grip=part==4.?detail.z:0.;
        float lockPoint=smoothstep(.65,1.,grip);
        float scratch=side>0.?scratchPose.x*(1.-lockPoint)*(1.-smoothstep(.02,.50,pad.x)):0.;
        angle=mix(angle,-.25,scratch);
        vec3 axis=rightTip()-shoulderR;
        if(grip>0.)angle=mix(angle,atan(axis.x,-axis.y),grip);
        p-=shoulder;
        // Torção suave da asa, restrita ao volume intermediário. Não altera os encaixes.
        float tipRatio=clamp(-p.y/span,0.,1.);
        float twist=.29*motion.w*sin(3.14159*tipRatio)*(1.-lockPoint)*(1.-smoothstep(.32,.83,pad.x));
        p.xz=rot(twist)*p.xz;
        n.xz=rot(twist)*n.xz;
        float bend=side*motion.w*smoothstep(.22,.84,-p.y)*(1.-lockPoint);
        p.xy=rot(bend)*(p.xy+vec2(0.,.32))-vec2(0.,.32);
        n.xy=rot(bend)*n.xy;
        p.xy=rot(angle)*p.xy;
        n.xy=rot(angle)*n.xy;
        float forward=mix(wings.z,-atan(axis.z,max(.01,axis.y)),lockPoint);
        forward=mix(forward,-.52,scratch);
        p.yz=rot(-forward)*p.yz;
        n.yz=rot(-forward)*n.yz;
        p+=shoulder;
        // As pontas se encontram na frente do peito durante o coração.
        float reach=clamp((-.1-point.y)/span,0.,1.);
        p.x-=side*gesture.w*.47*reach*reach;
        p.y+=gesture.w*.145*sin(3.14159*reach);
        p.z+=gesture.w*.15*reach;
        // Cruzamento das asas e gesto de segurar a barriga: movimento
        // progressivo até as pontas, com uma asa à frente da outra.
        vec2 gag=gagWings*(1.-lockPoint)*(1.-gesture.w)*(1.-scratch)
          *(1.-smoothstep(.02,.50,pad.x));
        p.x-=side*(.44*gag.x+.34*gag.y)*reach*reach;
        p.y+=(.12*gag.x+.08*gag.y)*sin(3.14159*reach);
        p.z+=(.12*gag.x+.10*gag.y+.035*side*gag.x)*reach;
        // A asa contorna o quadril e a ponta faz movimentos curtos na plumagem.
        p.x+=scratch*.17*sin(3.14159*reach);
        p.z-=scratch*.035*reach*reach;
        p.y+=scratchPose.y*scratch*.055*reach*reach;
        p.z+=scratchPose.y*scratch*.018*reach*reach;
        if(pad.x>0.&&grip==0.){
          // Encaixe nas empunhaduras, inclusive durante a inclinação do controle.
          vec3 tip=vec3(0.,-span,0.);
          tip.xy=rot(side*motion.w)*(tip.xy+vec2(0.,.32))-vec2(0.,.32);
          tip.xy=rot(angle)*tip.xy;
          tip.yz=rot(-forward)*tip.yz;
          tip+=shoulder+gesture.w*vec3(-side*.47,0.,.15);
          vec3 handle=padPoint(vec3(side*.417,-.04,0.));
          p+=smoothstep(.32,.83,pad.x)*reach*reach*(handle-tip);
          // Os pequenos movimentos das pontas das asas acompanham as entradas.
          vec2 inputAxis=side<0.?padSticks.xy:padSticks.zw;
          float push=side<0.?padExtras.x:max(max(padButtons.x,padButtons.y),max(padButtons.z,padButtons.w));
          p+=smoothstep(.83,1.,pad.x)*reach*reach*vec3(.012*inputAxis.x,.014*inputAxis.y,.018*push);
        }
        if(lockPoint>0.){
          // Preserva o volume transversal da asa e curva o cotovelo para fora.
          vec3 center=vec3(0.,-span*reach,0.);
          center.xy=rot(angle)*center.xy;
          center.yz=rot(-forward)*center.yz;
          p+=lockPoint*(axis*reach-center);
          p.x+=lockPoint*.145*sin(3.14159265*reach);
        }
        // A asa direita alcança a cabeça ou o alimento no mesmo espaço 3D.
        if(part==4.&&trainerHand.w>0.&&lockPoint<.1){
          vec3 center=vec3(0.,-span*reach,0.);
          center.xy=rot(bend)*(center.xy+vec2(0.,.32))-vec2(0.,.32);
          center.xy=rot(angle)*center.xy;
          center.yz=rot(-forward)*center.yz;
          vec3 desired=(trainerHand.xyz-shoulder)*reach;
          p+=trainerHand.w*(desired-center);
          p.x+=trainerHand.w*.045*sin(3.14159265*reach);
          p.y+=trainerHand.w*(.12+.16*smoothstep(0.,.32,desired.y))*sin(3.14159265*reach);
        }
      }else if(part==17.){
        // Uma única superfície da cabeça ao tronco. O pescoço distribui a rotação.
        float neck=smoothstep(-.48,-.065,p.y);
        float cheek=exp(-52.*pow(abs(abs(p.x)-.365),2.)-48.*pow(p.y-.22,2.));
        float joy=max(0.,expression.y)*step(0.,p.z);
        p.z+=.105*cheek*joy;
        p.y+=.045*cheek*joy;
        p.xz*=1.+wings.w*(1.-neck)*max(0.,1.-abs(p.y+.45)*2.);
        n=normalize(mix(n,headRotation(n),neck));
        p=mix(p,headPoint(p),neck);
      }else if(part>=1.){
        float side=sign(point.x);
        if(part==8.){
          vec2 center=vec2(side*.257,.735);
          float tilt=side*(expression.x*1.2-eyes.w*.8);
          p.xy=center+rot(tilt)*(p.xy-center);
          n.xy=rot(tilt)*n.xy;
          p.y+=eyes.w*(side<0.?1.:-.38)+expression.x;
        }
        if(part==7.){
          vec2 gaze=vec2(eyes.x+side*detail.y,eyes.y);
          p.xy+=gaze;
          // O olho acompanha a curvatura da esclera, sem se destacar do globo.
          p.z-=.45*dot(gaze,gaze);
        }
        if(part==12.||part==13.){
          // Setores elipsoidais giram sobre o globo ocular.
          float lid=part==12.?1.:-1.;
          float closed=max(face.z,side<0.?eyes.z:0.);
          float squint=max(0.,expression.y)*.22;
          float angle=lid*(1.49-pow(closed,.68)*1.51-squint*(lid<0.?1.:.4));
          vec3 center=vec3(side*.244,.46,.505);
          vec3 radius=vec3(.204,.272,.176);
          vec3 q=(p-center)/radius;
          q.yz=rot(-angle)*q.yz;
          p=center+q*radius;
          n=normalize(q/radius);
        }
        if((part>=9.&&part<=11.)||part==14.){
          // Todas as superfícies compartilham a mesma comissura e curva de repouso.
          if(part==14.){
            p.x*=detail.x;
            p.z=.67+(p.z-.67)*detail.x;
            p.y*=detail.x;
          }
          float sx=clamp(p.x/.352,-1.,1.);
          float span=sqrt(max(0.,1.-sx*sx));
          float smileCurve=.106+.045*clamp(expression.y,-.55,.35);
          float curve=.035+smileCurve*sx*sx;
          float opening=clamp(expression.z,0.,1.);
          float weight=part==10.?clamp(.5-p.y/max(.038*span,.0001),0.,1.):1.;
          if(part!=11.){
            float hinge=.53*opening*span*weight;
            p.yz=vec2(0.,.44)+rot(hinge)*(p.yz-vec2(0.,.44));
            n.yz=rot(hinge)*n.yz;
          }
          if(part==14.){
            p.z+=detail.x*.025;
            p.y+=detail.x*.009;
          }
          n.x-=2.*smileCurve*sx/.352*n.y;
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
      gl_Position=lens.w>0.?projectWorld(p*.84+vec3(-1.17,1.0,.05)+trainerWorld.xyz):vec4(p.xy*.746,-p.z*.4,1.);
    }`);
  shader(gl.FRAGMENT_SHADER,`
    #ifdef GL_FRAGMENT_PRECISION_HIGH
    precision highp float;
    #else
    precision mediump float;
    #endif
    uniform highp vec2 pad;
    uniform sampler2D propAtlas;
    uniform float jersey;
    uniform vec4 climate;
    uniform vec4 propTile;
    uniform vec3 propStyle;
    uniform vec4 padExtras;
    varying vec2 propUV;
    varying vec3 n,c;
    varying vec4 material;
    varying vec3 faunaLocal;
    void main(){
      vec3 N=normalize(n);
      float id=floor(material.w+.5);
      if(id>=90.){
        vec3 pos=material.xyz;
        float sun=max(0.,dot(N,normalize(vec3(-.55,.85,.72))));
        vec3 rgb=c*(.61+.46*sun)+vec3(.08,.11,.12)*max(0.,N.y);
        if(id==91.){
          float ripple=sin(pos.z*29.+sin(pos.x*6.+climate.w)+sin(pos.x*4.+pos.z*15.)+climate.w*1.8);
          ripple*=.54+.42*sin(pos.x*3.+pos.z*8.+climate.w*.3);
          rgb=mix(c,climate.rgb,.29+.14*ripple)+.31*smoothstep(.82,.95,ripple);
          rgb*=.84+.18*sin(pos.x*2.+sin(pos.z*.4)+.7*ripple);
        }
        if(id==92.)rgb=c;
        if(id==90.&&N.y>.4){
          float patches=sin(pos.x*3.4+sin(pos.z*5.))*sin(pos.z*3.1+cos(pos.x*7.));
          rgb*=.94+.065*patches;
        }
        if(id==93.)rgb=mix(climate.rgb,vec3(.96,.91,.72),.61-.5*smoothstep(0.,14.,pos.y));
        if(id==94.||id==101.||id==102.||id==104.){
          float fibre=sin(propUV.x*104.+sin(propUV.y*63.)*1.6)*sin(propUV.y*122.+propUV.x*46.);
          float sheen=pow(max(0.,dot(N,normalize(vec3(-.21,.81,.55)))),12.);
          rgb=c*(.66+.46*sun)*(1.+.012*fibre)+vec3(.085,.053,.025)*sheen;
        }
        // Materiais da fauna usam coordenadas da própria malha: não deslizam
        // quando o animal vira, respira, se curva ou caminha.
        if(id==101.)rgb=mix(rgb,vec3(.092,.071,.058)*(.70+.50*sun),smoothstep(.43,.70,faunaLocal.x));
        if(id==102.){
          vec2 uv=vec2(faunaLocal.x*9.,atan(faunaLocal.z,faunaLocal.y+.0001)*2.8);
          uv.x+=.22*sin(uv.y*2.3);uv.y+=.21*sin(uv.x*3.);
          vec2 cell=floor(uv),f=fract(uv)-.5;
          float seed=fract(sin(dot(cell,vec2(12.9898,78.233)))*43758.5453);
          float r=length(f*vec2(1.+.25*seed,.9));
          float edge=(1.-smoothstep(.29,.36,r))*smoothstep(.115,.20,r);
          float inside=(1.-smoothstep(.12,.18,r))*.26;
          rgb=mix(rgb,vec3(.115,.071,.045)*(.70+.46*sun),edge*.86+inside);
        }
        if(id==104.){
          float vest=(1.-smoothstep(.30,.47,abs(faunaLocal.x+.10)))*smoothstep(-.23,-.06,faunaLocal.y+.28*faunaLocal.x);
          rgb=mix(rgb,vec3(.092,.081,.066)*(.70+.43*sun),vest*.94);
        }
        if(id==98.){
          float vane=sin(faunaLocal.x*74.+faunaLocal.y*15.)*sin(faunaLocal.z*65.+faunaLocal.x*13.);
          rgb=c*(.62+.50*sun)*(1.+.023*vane)+vec3(.05,.045,.037)*pow(sun,8.);
        }
        if(id==99.||id==103.){
          float u=faunaLocal.x*(id==103.?24.:70.);
          float a=atan(faunaLocal.z,faunaLocal.y+.0001)*(id==103.?5.:11.);
          float scales=abs(sin(u+.19*sin(a)))*abs(sin(a+.32*sin(u)));
          rgb=c*(.57+.51*sun)*(.87+.13*smoothstep(.12,.72,scales));
          if(id==103.)rgb*=.81+.19*smoothstep(.05,.19,abs(sin(faunaLocal.x*20.)));
        }
        if(id==100.){
          float sheen=pow(max(0.,dot(N,normalize(vec3(-.36,.77,.62)))),14.);
          rgb=c*(.66+.39*sun)+vec3(.16,.14,.13)*sheen;
        }
        if(id==113.||id==114.){
          // Pelos curtos, crespos e orientados ao longo do corpo da capivara.
          // Coordenadas locais mantêm o pelo estável quando ela respira ou nada.
          float a=atan(faunaLocal.z,faunaLocal.y+.0001);
          float fibre=sin(a*101.+3.*sin(faunaLocal.x*37.)+sin(a*9.+faunaLocal.x*25.));
          float fluff=sin(faunaLocal.x*38.+2.1*sin(a*25.));
          float wet=id==114.?1.:0.;
          rgb=c*(.63+.48*sun)*(1.+(1.-wet*.55)*(.013*fibre+.012*fluff));
          rgb+=vec3(.13,.095,.057)*pow(sun,wet>.5?15.:8.)*(.35+.55*wet);
        }
        if(id==105.){
          float tip=1.-smoothstep(-.64,-.51,faunaLocal.x);
          rgb=mix(c*(.67+.48*sun)+vec3(.08,.07,.015)*max(0.,faunaLocal.y),vec3(.11,.19,.09)*(.67+.48*sun),tip);
        }
        if(id==95.||id==96.||id==97.){
          float sheen=pow(max(0.,dot(N,normalize(vec3(-.32,.72,.65)))),id==96.?30.:14.);
          rgb=c*(.66+.48*sun)+vec3(.23,.21,.18)*sheen*(id==97.?.36:1.);
        }
        gl_FragColor=vec4(mix(rgb,climate.rgb,id==93.?0.:smoothstep(3.,21.,-pos.z)*.68),1.);
        return;
      }
      if(id==19.){
        vec2 uv=propUV;
        if(!gl_FrontFacing)uv.x=2.*propTile.x+propTile.z-uv.x;
        vec4 sticker=texture2D(propAtlas,uv);
        if(sticker.a*propStyle.y<.035)discard;
        gl_FragColor=vec4(sticker.rgb,sticker.a*propStyle.y);
        return;
      }
      vec3 local=material.xyz;
      float key=max(0.,dot(N,normalize(vec3(-.55,.85,.72))));
      float rim=pow(1.-max(0.,N.z),3.);
      float gloss=pow(max(0.,dot(N,normalize(vec3(-.38,.51,1.)))),28.);
      vec3 mint=vec3(.45,1.,.78);
      vec3 base=c;
      float belly=0.;
      if(id==17.){
        // A plumagem branca é pintada na mesma superfície: não há borda de objeto sobreposta.
        vec2 patch=vec2(local.x/(.505*(1.+.12*(local.y+.63))),(local.y+.63)/.50);
        belly=(1.-smoothstep(.965,1.015,dot(patch,patch)))*smoothstep(.02,.20,local.z);
        base=mix(c,vec3(.98,.988,1.),belly);
        if(jersey>.5 && local.y<-.34 && local.y>-.95){
          base=jersey<1.5?vec3(.03,.52,.37):vec3(.21,.29,.71);
          if(local.y>-.38 || abs(local.y+.88)<.018)base=vec3(.83,.96,.90);
        }
      }
      float satin=step(.7,base.r);
      vec3 light=base*(.68+.34*key+.09*N.y)+vec3(.065,.077,.09)*gloss;
      light+=mint*rim*(.10+.17*max(0.,N.x))*(1.-.70*satin);
      light+=mint*.085*pow(max(0.,dot(N,normalize(vec3(.93,.6,-.2)))),4.)*(1.-.65*satin);
      float grain=sin(92.*local.x+22.*local.z)*cos(108.*local.y-19.*local.z);
      if(id==6.)light+=.007*grain+.003*sin(144.*local.y+19.*local.x)*sin(137.*local.x-10.*local.z);
      if(id==17.||id==3.||id==4.)light+=.0025*grain*(1.-.5*belly);
      if(id==7.)light+=vec3(.24,.29,.34)*pow(max(0.,dot(N,normalize(vec3(.34,.6,1.)))),64.);
      if(id==16.){
        float toeX=(abs(local.x)-.32)/.304;
        float groove=exp(-190.*pow(abs(toeX)-.32,2.))*smoothstep(.32,.55,local.z)*smoothstep(-1.08,-1.01,local.y);
        light*=1.-.12*groove;
      }
      if(id==10.)light=c*(.3+.65*smoothstep(.5,.86,local.z));
      if(id==14.)light=c*(.48+.52*key)+.15*gloss;
      if(id==9.||id==11.){
        // Bico acetinado, com transição de luz macia e sem brilho metálico.
        light=base*(.73+.22*key+.045*N.y)+vec3(.035)*pow(max(0.,dot(N,normalize(vec3(-.38,.51,1.)))),16.);
        light*=.88+.12*smoothstep(.48,.8,local.z);
      }
      if(id==18.){
        light=c*(.78+.25*key)+vec3(.11,.052,.057)*gloss;
        light+=vec3(.10,.023,.04)*rim;
      }
      if(id==15.)light=vec3(.86,.91,.98)*(.79+.18*N.y+.22*abs(N.x)+.15*cos(33.*local.y));
      if(id==5.){
        float gripMask=smoothstep(.30,.49,abs(local.x))*smoothstep(.035,.22,-local.y);
        light*=1.-.11*gripMask;
        light+=.002*gripMask*sin(126.*local.x)*sin(132.*local.y);
      }
      if(id==28.){
        vec3 led=mix(vec3(.13,.79,.48),vec3(1.,.35,.19),clamp(-padExtras.w,0.,1.));
        led=mix(led,vec3(.65,1.,.78),clamp(padExtras.w,0.,1.));
        light=led*(.56+.44*padExtras.z)+vec3(.045)*gloss;
      }
      gl_FragColor=vec4(light,(id==5.||(id>=20.&&id<=28.))?smoothstep(.83,1.,pad.x):1.);
    }`);
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error();
  gl.useProgram(program);
  const compact=(canvas.parentElement?.clientWidth||canvas.width)<330;
  let vertices=[],indices=[];
  const {sin,cos,PI}=Math;
  const ink=[.115,.124,.145],white=[.98,.988,1],black=[.026,.028,.037],felt=[.18,.19,.21];
  // Normais calculadas na superfície para manter as curvas suaves mesmo com poucos segmentos.
  function surface(fn,color,w=36,h=22,smoothEnds=false){
    if(compact){w=Math.ceil(w*.75);h=Math.ceil(h*.75);}
    const base=vertices.length/9;
    for(let j=0;j<=h;j++)for(let i=0;i<=w;i++){
      const u=i/w,v=j/h;
      const diff=(a,b)=>a.map((x,k)=>x-b[k]);
      // Normal no polo de uma malha fechada: aproximar pelo interior evita
      // pontos escuros na ponta do focinho, na garupa e nos dedos da capivara.
      const vn=smoothEnds?Math.max(.0015,Math.min(.9985,v)):v;
      const [a,b,c]=diff(fn(u+.001,vn),fn(u-.001,vn));
      const [d,e,f]=diff(fn(u,vn+.001),fn(u,vn-.001));
      const normal=[b*f-c*e,c*d-a*f,a*e-b*d];
      const len=Math.hypot(...normal)||1;
      vertices.push(...fn(u,v),...normal.map(x=>x/len),...(typeof color==='function'?color(u,v):color));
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
  let parts=[];
  function finishPart(id){
    while(parts.length<vertices.length/9)parts.push(id);
  }
  // Perfil contínuo do mascote. Interpolação cúbica monótona evita anéis e vincos.
  const trunk=[[-1.15,0,0],[-1.06,.36,.30],[-.91,.51,.42],[-.68,.595,.505],[-.43,.628,.54],
    [-.21,.575,.501],[-.04,.570,.524],[.15,.625,.57],[.39,.636,.582],
    [.65,.615,.557],[.83,.535,.484],[.96,.355,.322],[1.016,0,0]];
  function radiusAt(y,k){
    let j=0;
    while(j<trunk.length-2&&y>trunk[j+1][0])j++;
    const a=trunk[j],b=trunk[j+1],h=b[0]-a[0],t=Math.max(0,Math.min(1,(y-a[0])/h));
    const slope=i=>{
      if(i===0)return (trunk[1][k]-trunk[0][k])/(trunk[1][0]-trunk[0][0]);
      if(i===trunk.length-1)return (trunk[i][k]-trunk[i-1][k])/(trunk[i][0]-trunk[i-1][0]);
      const l=(trunk[i][k]-trunk[i-1][k])/(trunk[i][0]-trunk[i-1][0]);
      const r=(trunk[i+1][k]-trunk[i][k])/(trunk[i+1][0]-trunk[i][0]);
      return l*r>0?2*l*r/(l+r):0;
    };
    return Math.max(0,(2*t*t*t-3*t*t+1)*a[k]+(t*t*t-2*t*t+t)*h*slope(j)+
      (-2*t*t*t+3*t*t)*b[k]+(t*t*t-t*t)*h*slope(j+1));
  }
  surface((u,v)=>{
    const y=-.067+1.083*sin((v-.5)*PI),a=u*2*PI;
    const exponent=.96-.22*Math.max(0,Math.min(1,(y+.17)/.48));
    return [radiusAt(y,1)*power(sin(a),exponent),y,radiusAt(y,2)*power(cos(a),exponent)];
  },ink,72,60);
  finishPart(17);
  // Pés inteiriços, com ondulações discretas para os três dedos dianteiros.
  for(const side of [-1,1])oval(felt,[side*.32,-1.077,.185],[.304,.127,.405],side*.07,.85,(x,y,z)=>{
    const front=Math.max(0,z/.405),toeX=x/.304;
    return [x,y+.009*front*front*cos(3*PI*toeX),z+.022*front*front*cos(3*PI*toeX)];
  });
  finishPart(16);
  for(const side of [-1,1]){
    oval(ink,[side*.49,-.46,.025],[.169,.505,.194],0,.93,(x,y,z)=>{
      const distal=Math.max(0,-y/.505);
      return [x*(1+.32*y-.10*distal),y,z*(1-.13*distal)+.025*distal*distal];
    });
    finishPart(side<0?3:4);
  }
  for(const s of [-1,1]){
    oval(white,[s*.244,.46,.505],[.19,.258,.105],s*.1);
    finishPart(2);
    // Íris grafite e pupila abaulada; reflexos acompanham o movimento do olho.
    oval([.075,.083,.095],[s*.237,.422,.579],[.123,.168,.047],s*.07);
    oval(black,[s*.237,.422,.599],[.105,.148,.043],s*.07);
    oval(white,[s*.237-.039,.493,.633],[.026,.033,.009]);
    oval([.79,.88,.91],[s*.237+.032,.378,.639],[.011,.012,.006]);
    finishPart(7);
    oval([.24,.235,.25],[s*.257,.735,.514],[.109,.021,.027],-s*.17,
      (x,y,z)=>[x,y+.010*(1-(x/.109)**2),z]);
    finishPart(8);
    for(const lid of [1,-1]){
      surface((u,v)=>{
        const a=(u-.5)*PI,b=lid*v*1.59;
        return [s*.244+.204*sin(a),.46+.272*cos(a)*sin(b),.505+.176*cos(a)*cos(b)];
      },ink,26,12);
      finishPart(lid>0?12:13);
    }
  }
  // Bico superior e mandíbula: volumes fechados, com a mesma linha de encontro.
  // As comissuras ficam dentro da cabeça, em vez de terminarem em peças soltas.
  const mouthWidth=.352;
  const mouthSpan=u=>Math.max(0,cos((u-.5)*PI));
  function beakSection(u,v,upper){
    const span=mouthSpan(u),x=mouthWidth*sin((u-.5)*PI),a=v*2*PI;
    const profile=sin(a),depth=.44+.14*span+.22*span*cos(a);
    // O dorso do nariz sobe apenas no centro, acompanhando o espaço entre os olhos.
    const bridge=.142*Math.exp(-Math.pow(Math.abs(x)/.13,2.6));
    const thickness=upper?(profile>=0?.108+bridge:.018):(profile>=0?.016:.098);
    return [x,(upper?.019:-.019)*span+profile*thickness*span,depth];
  }
  surface((u,v)=>beakSection(u,v,false),white,48,32);
  finishPart(9);
  // Interior recuado, afunilado nos mesmos cantos. A borda inferior acompanha a mandíbula.
  surface((u,v)=>{
    const span=mouthSpan(u),x=mouthWidth*sin((u-.5)*PI);
    return [x,.038*(v-.5)*span,.44+span*(.322-.040*sin(v*PI))];
  },[.13,.023,.035],48,24);
  finishPart(10);
  oval([.91,.26,.36],[0,-.015,.67],[.132,.018,.085],0,.92);
  finishPart(14);
  surface((u,v)=>beakSection(u,v,true),white,48,32);
  // Narinas pequenas assentadas na superfície superior, sem volumes flutuantes.
  for(const side of [-1,1]){
    // Deriva cada narina da coordenada real do dorso, para que acompanhe a malha.
    const u=.5+Math.asin(side*.083/mouthWidth)/PI,v=.137;
    const center=beakSection(u,v,true);
    oval(black,[center[0],center[1]+.003,center[2]+.004],[.024,.006,.012],-side*.26);
  }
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
  // Controle Tico: contorno contínuo, carcaça fosca e empunhaduras integradas.
  const outline=[[0,.19],[.25,.22],[.44,.19],[.55,.09],[.60,-.12],[.55,-.28],[.43,-.32],
    [.31,-.225],[.20,-.105],[0,-.092],[-.20,-.105],[-.31,-.225],[-.43,-.32],[-.55,-.28],
    [-.60,-.12],[-.55,.09],[-.44,.19],[-.25,.22]];
  function outlineAt(u){
    const t=((u%1+1)%1)*outline.length,j=Math.floor(t),f=t-j;
    const at=(i,k)=>outline[(i+outline.length)%outline.length][k];
    return [0,1].map(k=>.5*((2*at(j,k))+(-at(j-1,k)+at(j+1,k))*f+
      (2*at(j-1,k)-5*at(j,k)+4*at(j+1,k)-at(j+2,k))*f*f+
      (-at(j-1,k)+3*at(j,k)-3*at(j+1,k)+at(j+2,k))*f*f*f));
  }
  function gameShell(color,scale,depth,offset){
    surface((u,v)=>{
      const a=(v-.5)*PI,r=cos(a),[x,y]=outlineAt(-u);
      return [x*r*scale,y*r*scale,offset+depth*sin(a)];
    },color,80,32);
  }
  gameShell([.105,.115,.133],1,.125,0);
  gameShell([.165,.177,.195],.94,.085,.054);
  // Revestimento das empunhaduras e bases dos analógicos.
  for(const side of [-1,1]){
    oval([.045,.052,.060],[side*.125,-.052,.109],[.093,.093,.031],0,.84);
    oval([.26,.28,.30],[side*.125,-.052,.128],[.076,.076,.017]);
  }
  // Direcional de quatro pontas, botões auxiliares e botão central.
  oval([.075,.083,.095],[-.30,.057,.112],[.088,.088,.026]);
  oval([.28,.30,.32],[-.30,.057,.146],[.080,.023,.018],0,.47);
  oval([.28,.30,.32],[-.30,.057,.147],[.023,.080,.018],0,.47);
  for(const side of [-1,1])oval([.31,.33,.35],[side*.065,.112,.133],[.025,.012,.010],0,.60);
  oval([.07,.08,.095],[0,.069,.143],[.048,.048,.019]);
  const starPoint=(i,r)=>[r*sin(i*PI/5),.069+r*cos(i*PI/5),.164];
  for(let i=0;i<10;i++){
    const k=vertices.length/9;
    for(const pt of [[0,.069,.165],starPoint(i,i%2?.015:.032),starPoint(i+1,i%2?.032:.015)])
      vertices.push(...pt,0,0,1,.87,.91,.96);
    indices.push(k,k+1,k+2);
  }
  finishPart(5);
  // Analógicos: haste, anel e topo côncavo, ambos inclináveis.
  for(const side of [-1,1]){
    const x=side*.125;
    oval([.08,.09,.11],[x,-.052,.151],[.027,.027,.031]);
    oval([.19,.21,.23],[x,-.052,.181],[.064,.064,.025],0,.78);
    oval([.09,.10,.12],[x,-.052,.202],[.044,.044,.008],0,.9);
    finishPart(side<0?20:21);
  }
  function strokeMark(color,x,y,z,points){
    for(let i=1;i<points.length;i++){
      const [ax,ay]=points[i-1],[bx,by]=points[i];
      const dx=bx-ax,dy=by-ay;
      oval(color,[x+(ax+bx)/2,y+(ay+by)/2,z],[Math.hypot(dx,dy)/2+.002,.0038,.003],
        Math.atan2(dy,dx),.68);
    }
  }
  const buttons=[
    ['A',.30,-.016,[.27,.79,.45],[[[-.011,-.012],[0,.014],[.011,-.012]],[[-.006,-.002],[.006,-.002]]]],
    ['B',.371,.055,[.96,.32,.38],[[[-.008,-.013],[-.008,.013],[.005,.013],[.011,.007],[.004,.001],[-.008,.001]],[[.004,.001],[.011,-.005],[.006,-.013],[-.008,-.013]]]],
    ['X',.229,.055,[.31,.57,.97],[[[-.011,-.013],[.011,.013]],[[-.011,.013],[.011,-.013]]]],
    ['Y',.30,.126,[.97,.72,.29],[[[-.011,.013],[0,0],[.011,.013]],[[0,0],[0,-.013]]]]
  ];
  for(let i=0;i<buttons.length;i++){
    const [,x,y,color,marks]=buttons[i];
    oval([.046,.052,.064],[x,y,.116],[.043,.043,.018]);
    finishPart(5);
    oval(color,[x,y,.142],[.035,.035,.025],0,.78);
    for(const points of marks)strokeMark([.08,.10,.12],x,y,.167,points);
    finishPart(22+i);
  }
  // Ombros e gatilhos superiores com movimento próprio.
  for(const side of [-1,1]){
    oval([.26,.28,.30],[side*.36,.188,-.026],[.151,.037,.070],-side*.09,.65);
    oval([.14,.15,.17],[side*.37,.167,-.093],[.111,.055,.043],-side*.12,.68);
    finishPart(side<0?26:27);
  }
  // Faixa luminosa sob o botão central, alimentada pelo estado da animação.
  oval([.24,.96,.58],[0,-.023,.135],[.064,.013,.010],0,.65);
  finishPart(28);
  }
  const padCount=indices.length-bodyCount;
  // Forma tridimensional arredondada, com frente, verso e espessura própria.
  surface((u,v)=>{
    const a=-u*2*PI,t=(v-.5)*PI,r=cos(t);
    const x=sin(a)**3;
    const y=(13*cos(a)-5*cos(2*a)-2*cos(3*a)-cos(4*a)+2.5)/17;
    return [.225*r*x,.225*r*y,.075*sin(t)];
  },[.96,.20,.34],48,24);
  finishPart(18);
  const heartOffset=bodyCount+padCount,heartCount=indices.length-heartOffset;
  // Uma única placa texturizada, posicionada no espaço 3D para qualquer acessório.
  const propOffset=indices.length,quadStart=vertices.length/9;
  for(const pt of [[-1,-1,0],[1,-1,0],[1,1,0],[-1,1,0]])vertices.push(...pt,0,0,1,1,1,1);
  indices.push(quadStart,quadStart+1,quadStart+2,quadStart,quadStart+2,quadStart+3);
  finishPart(19);
  // Primitivas do diorama compartilham os índices, a câmera e o teste de profundidade.
  const shapes={};
  const stage=canvas.closest?.('[data-context="world"]');
  // Buffers independentes de 16 bits: a expansão da fauna não estoura os
  // índices do Tico nem exige extensão WebGL de 32 bits em celulares antigos.
  const mascotMesh={vertices,indices,parts};
  if(stage){
    vertices=[];indices=[];parts=[];
    for(const [key,w,h,p] of [['round',24,16,1],['leaf',10,7,1],['box',16,10,.16]]){
      const offset=indices.length;
      surface((u,v)=>{
        const t=(v-.5)*3.1415,r=power(cos(t),p);
        return [r*power(sin(u*2*PI),p),power(sin(t),p),r*power(cos(u*2*PI),p)];
      },white,w,h);
      shapes[key]=[offset*2,indices.length-offset];
    }
    // Perfis esculpidos do caramelo: anéis suaves, sem esferas empilhadas.
    function sculpt(key,rings,w,h,gradient,exponent=1){
      const offset=indices.length;
      function sample(v,k){
        const t=Math.max(0,Math.min(1,v))*(rings.length-1),i=Math.min(rings.length-2,Math.floor(t)),f=t-i;
        const a=rings[Math.max(0,i-1)][k],b=rings[i][k],c=rings[i+1][k],d=rings[Math.min(rings.length-1,i+2)][k];
        return .5*((2*b)+(-a+c)*f+(2*a-5*b+4*c-d)*f*f+(-a+3*b-3*c+d)*f*f*f);
      }
      surface((u,v)=>{const a=u*2*PI,p=typeof exponent==='function'?exponent(v):exponent;return [sample(v,0),sample(v,1)+Math.max(0,sample(v,2))*power(cos(a),p),Math.max(0,sample(v,3))*power(sin(a),p)];},gradient||[1,1,1],w,h,key.startsWith('cap'));
      shapes[key]=[offset*2,indices.length-offset];
    }
    const warm=(u,v)=>{const b=(cos(u*2*PI)+1)*.5;return [1.-.12*b,1.-.17*b,1.-.21*b];};
    // Perfil do focinho e da testa em um único volume de cabeça.
    sculpt('dogSkull',[[-.70,-.14,0,0],[-.65,-.11,.105,.13],[-.52,-.10,.148,.19],[-.39,-.065,.207,.235],[-.25,.025,.285,.283],[-.08,.065,.342,.314],[.12,.06,.33,.31],[.29,.015,.245,.249],[.38,-.025,.11,.13],[.40,-.025,0,0]],48,42,warm);
    sculpt('dogBody',[[-.94,.33,0,0],[-.88,.29,.115,.134],[-.77,.235,.210,.227],[-.63,.115,.305,.267],[-.45,-.015,.382,.323],[-.25,-.015,.363,.313],[-.04,.028,.302,.275],[.18,.064,.252,.247],[.36,.066,.279,.278],[.52,.045,.324,.313],[.68,.025,.283,.272],[.79,-.01,.157,.163],[.86,-.028,0,0]],56,48,(u,v)=>{const a=warm(u,v),chest=Math.max(0,-cos(u*2*PI))*Math.exp(-(((v-.24)/.21)**2));return [a[0]+.24*chest,a[1]+.34*chest,a[2]+.44*chest];});
    sculpt('dogMuzzle',[[-.52,.015,0,0],[-.47,.025,.075,.122],[-.32,.012,.126,.181],[-.13,0,.147,.208],[.035,-.015,.114,.185],[.11,-.016,.055,.105],[.16,-.02,0,0]],36,28,[1,1,1]);
    sculpt('dogJaw',[[-.44,0,0,0],[-.375,-.025,.061,.105],[-.21,-.035,.086,.158],[-.07,-.007,.095,.185],[.10,.025,.065,.15],[.17,.03,0,0]],32,24,[1,1,1]);
    // Perfil dos músculos, não bolas: volume dos ombros, cotovelos, canelas,
    // coxas, jarretes e tornozelos. A extensão x é a curva da articulação no shader.
    sculpt('dogForeleg',[[0,0,0,0],[.055,0,.10,.102],[.15,0,.143,.128],[.24,0,.129,.111],[.34,.007,.092,.088],[.43,0,.084,.079],[.59,0,.066,.067],[.69,0,.062,.060],[.82,0,.060,.058],[.95,0,.054,.056],[1,0,0,0]],36,42,warm);
    sculpt('dogHindleg',[[0,0,0,0],[.06,0,.125,.117],[.16,.010,.166,.135],[.25,.014,.150,.122],[.34,0,.109,.092],[.43,0,.103,.081],[.52,0,.076,.070],[.65,0,.069,.062],[.71,0,.064,.059],[.84,0,.052,.054],[.95,0,.048,.049],[1,0,0,0]],36,42,warm);
    // Patas com dorso arqueado e base baixa, dedos e almofadas no mesmo referencial.
    sculpt('dogPaw',[[-.195,-.02,0,0],[-.174,-.013,.036,.083],[-.125,-.009,.056,.105],[-.045,.001,.072,.115],[.034,.012,.070,.102],[.096,.007,.057,.078],[.130,-.015,.032,.041],[.146,-.02,0,0]],36,32,[1,1,1]);
    // Asa de orelha macia: base estreita, lóbulo largo, ponta arredondada e caída.
    sculpt('dogEar',[[-.18,0,0,0],[-.11,0,.054,.087],[.04,.013,.064,.134],[.21,.04,.072,.145],[.38,.066,.062,.126],[.48,.071,.038,.082],[.54,.06,0,0]],36,30,[1,1,1]);
    sculpt('dogTail',[[-.09,-.018,0,0],[-.025,-.005,.094,.092],[.09,.011,.101,.095],[.23,.064,.094,.086],[.38,.157,.082,.078],[.51,.28,.068,.068],[.61,.427,.056,.057],[.66,.56,.044,.048],[.67,.65,.025,.027],[.66,.70,0,0]],36,42,warm);
    // Famílias anatômicas adicionais. Modelos compartilham perfis e rig, mas
    // altura, postura, membros, cabeça e detalhes são específicos da espécie.
    const coat=(u,v)=>{const a=warm(u,v),belly=Math.max(0,-cos(u*2*PI));return [a[0]+.15*belly,a[1]+.18*belly,a[2]+.23*belly];};
    const plume=(u,v)=>{const top=(cos(u*2*PI)+1)*.5;return [1.-.18*top,1.-.18*top,1.-.13*top];};
    sculpt('faunaCatBody',[[-.82,.20,0,0],[-.72,.15,.19,.20],[-.57,.075,.32,.29],[-.38,-.02,.38,.32],[-.11,.01,.33,.29],[.17,.06,.25,.26],[.39,.07,.29,.29],[.59,.03,.34,.32],[.76,.00,.17,.18],[.85,.02,0,0]],38,34,coat);
    sculpt('faunaBarrel',[[-.82,.09,0,0],[-.73,.04,.23,.25],[-.54,-.04,.39,.36],[-.26,-.03,.48,.40],[.07,0,.49,.43],[.35,.035,.44,.39],[.59,.05,.34,.33],[.73,.01,.16,.17],[.79,0,0,0]],40,34,coat);
    sculpt('faunaHoofBody',[[-.89,.34,0,0],[-.77,.29,.13,.14],[-.62,.15,.25,.19],[-.47,.02,.32,.25],[-.22,-.025,.32,.26],[.04,.02,.27,.24],[.30,.07,.24,.22],[.53,.035,.29,.24],[.75,.03,.16,.14],[.82,.03,0,0]],34,30,coat);
    sculpt('faunaBluntHead',[[-.63,-.12,0,0],[-.60,-.10,.14,.17],[-.50,-.065,.20,.23],[-.34,-.02,.25,.26],[-.10,.045,.31,.30],[.09,.05,.31,.31],[.28,-.014,.20,.21],[.36,-.035,0,0]],34,28,coat);
    sculpt('faunaCatHead',[[-.49,-.12,0,0],[-.44,-.09,.12,.17],[-.32,-.055,.18,.245],[-.12,.03,.31,.31],[.10,.06,.333,.34],[.31,.00,.24,.24],[.40,-.04,0,0]],36,30,coat);
    sculpt('faunaConeHead',[[-.91,-.15,0,0],[-.85,-.14,.057,.057],[-.64,-.10,.075,.091],[-.43,-.06,.116,.145],[-.20,.01,.21,.225],[.03,.05,.27,.27],[.20,.025,.25,.24],[.32,-.015,0,0]],38,34,coat);
    sculpt('faunaPointEar',[[-.07,0,0,0],[.015,0,.080,.127],[.13,.005,.071,.139],[.24,.014,.057,.109],[.38,.014,.037,.073],[.48,.008,.019,.033],[.54,0,0,0]],28,24,[1,1,1]);
    sculpt('faunaRoundEar',[[-.04,0,0,0],[.04,0,.071,.106],[.13,0,.081,.132],[.23,-.009,.064,.095],[.30,-.012,0,0]],24,20,[1,1,1]);
    sculpt('faunaLongTail',[[-.09,0,0,0],[-.025,0,.10,.098],[.10,.02,.102,.096],[.28,.061,.093,.083],[.48,.13,.081,.075],[.68,.22,.066,.065],[.86,.30,.048,.056],[1.05,.37,.028,.032],[1.16,.39,0,0]],30,34,coat);
    sculpt('faunaFanTail',[[-.08,0,0,0],[.025,0,.12,.12],[.20,.05,.22,.17],[.43,.11,.30,.21],[.70,.18,.35,.23],[.94,.25,.25,.165],[1.13,.27,.10,.075],[1.20,.27,0,0]],30,30,plume);
    sculpt('faunaWing',[[-.10,0,0,0],[.04,0,.12,.20],[.23,-.025,.135,.31],[.46,-.045,.103,.29],[.71,-.07,.075,.21],[.94,-.10,.040,.118],[1.11,-.11,0,0]],30,30,plume);
    sculpt('faunaFeather',[[0,0,0,0],[.10,0,.025,.071],[.32,-.007,.035,.103],[.60,-.019,.027,.094],[.84,-.03,.016,.047],[1,-.04,0,0]],16,18,plume);
    sculpt('faunaBirdBody',[[-.72,.16,0,0],[-.56,.13,.25,.22],[-.34,.05,.40,.32],[-.05,0,.435,.36],[.23,-.018,.34,.30],[.50,-.035,.19,.19],[.70,-.05,0,0]],34,30,plume);
    sculpt('faunaBirdHead',[[-.39,-.05,0,0],[-.32,-.03,.18,.19],[-.15,.035,.27,.27],[.05,.06,.30,.28],[.23,.025,.205,.20],[.32,0,0,0]],32,26,plume);
    sculpt('faunaBeak',[[-.69,-.08,0,0],[-.63,-.045,.10,.10],[-.48,.015,.16,.13],[-.28,.04,.19,.155],[-.08,.025,.19,.17],[.09,-.005,.13,.12],[.17,-.03,0,0]],32,28,[1,1,1]);
    sculpt('faunaHookBeak',[[-.40,-.13,0,0],[-.38,-.055,.075,.064],[-.28,.025,.125,.11],[-.12,.06,.142,.125],[.05,.025,.10,.105],[.11,-.02,0,0]],28,26,[1,1,1]);
    sculpt('faunaSwimBody',[[-.9,-.05,0,0],[-.78,-.01,.17,.19],[-.56,.02,.32,.30],[-.28,.045,.385,.355],[.01,.055,.365,.345],[.30,.050,.29,.28],[.57,.00,.19,.19],[.80,-.025,.105,.115],[1.04,-.02,.069,.067],[1.16,-.02,0,0]],40,36,coat);
    sculpt('faunaFlipper',[[-.07,0,0,0],[.07,0,.068,.115],[.25,-.035,.061,.18],[.48,-.08,.047,.16],[.72,-.12,.03,.096],[.87,-.14,0,0]],26,28,[1,1,1]);
    sculpt('faunaCrocBody',[[-.91,.02,0,0],[-.76,.03,.202,.21],[-.51,.05,.29,.31],[-.23,.045,.32,.34],[.07,.02,.30,.31],[.37,-.01,.23,.24],[.68,-.037,.16,.175],[.88,-.055,.102,.115],[1.14,-.07,.064,.069],[1.34,-.08,.035,.035],[1.49,-.09,0,0]],40,36,coat);
    sculpt('faunaCrocHead',[[-.85,-.065,0,0],[-.79,-.04,.063,.13],[-.60,-.025,.095,.185],[-.37,-.015,.129,.23],[-.14,.045,.212,.265],[.10,.06,.24,.254],[.30,0,.12,.15],[.38,-.03,0,0]],36,30,[1,1,1]);
    sculpt('faunaCrocJaw',[[-.80,-.015,0,0],[-.74,-.04,.048,.13],[-.48,-.045,.075,.185],[-.21,-.025,.086,.225],[.08,.015,.08,.20],[.22,.03,0,0]],32,24,[1,1,1]);
    // Capivara: cabeça roma e quase retangular, pescoço no perfil do tronco,
    // garupa arredondada, ventre profundo e pés largos de roedor semiaquático.
    const capCoat=(u,v)=>{const a=(cos(u*2*PI)+1)*.5;return [1.-.16*a,1.-.20*a,1.-.23*a];};
    // Perfil da ponta do focinho até a garupa; nenhum colar ou esfera de união.
    sculpt('capContinuous',[[-1.38,.215,0,0],[-1.36,.223,.117,.174],[-1.32,.244,.201,.228],[-1.22,.262,.235,.249],[-1.06,.285,.265,.266],[-.85,.331,.283,.267],[-.66,.320,.277,.260],[-.50,.154,.344,.292],[-.39,.084,.373,.329],[-.25,.008,.430,.356],[-.06,-.041,.485,.416],[.19,-.038,.477,.429],[.42,-.012,.456,.406],[.65,.024,.369,.344],[.84,.01,.233,.257],[.98,-.045,.097,.115],[1.005,-.07,0,0]],56,56,(u,v)=>{const base=capCoat(u,v),snout=Math.exp(-((v/.12)**2));return [base[0]*(1-.40*snout),base[1]*(1-.40*snout),base[2]*(1-.34*snout)];},v=>.61+.27*Math.min(1,Math.max(0,(v-.39)/.24)));
    sculpt('capJaw',[[-.63,-.008,0,0],[-.59,-.015,.043,.13],[-.46,-.027,.088,.206],[-.23,-.025,.113,.245],[.01,.015,.101,.222],[.18,.025,.041,.103],[.25,.025,0,0]],34,24,[1,1,1],.80);
    sculpt('capPaw',[[-.19,-.019,0,0],[-.17,-.02,.042,.100],[-.12,-.006,.061,.135],[-.025,.007,.080,.138],[.07,.013,.074,.103],[.139,-.01,.036,.051],[.165,-.025,0,0]],30,26,[1,1,1],.72);
    // Membro anterior da capivara: úmero escondido pelo peito, antebraço robusto
    // e pulso afilado. Pigmento escurece ao aproximar-se dos quatro dedos.
    sculpt('capForeleg',[[0,0,0,0],[.055,0,.082,.078],[.14,0,.114,.103],[.24,.008,.118,.109],[.33,.005,.110,.100],[.43,0,.092,.087],[.55,0,.078,.079],[.69,0,.075,.072],[.83,0,.073,.074],[.94,0,.061,.066],[1,0,0,0]],36,42,(u,v)=>{const distal=Math.max(0,Math.min(1,(v-.55)/.45)),a=capCoat(u,v);return [a[0]*(.94-.13*distal),a[1]*(.94-.16*distal),a[2]*(.94-.16*distal)];});
    sculpt('capFrontPaw',[[-.184,-.018,0,0],[-.176,-.017,.027,.081],[-.144,-.009,.045,.117],[-.074,.002,.057,.122],[-.004,.008,.065,.111],[.067,.011,.060,.084],[.131,-.014,.031,.045],[.149,-.025,0,0]],34,28,[1,1,1],.78);
    // Anel de superfície real, com espessura, para ondas na margem.
    {const offset=indices.length;surface((u,v)=>{const a=u*2*PI,b=v*2*PI,r=1.+.027*cos(b);return [r*cos(a),.009*sin(b),r*sin(a)];},[1,1,1],40,8);shapes.waterRing=[offset*2,indices.length-offset];}
    finishPart(90);
  }
  function buffer(type,data){
    const handle=gl.createBuffer();gl.bindBuffer(type,handle);
    gl.bufferData(type,data,gl.STATIC_DRAW);return handle;
  }
  function uploadMesh(mesh){
    if(mesh.parts.length!==mesh.vertices.length/9||mesh.parts.length>65536||
       mesh.indices.some(index=>index<0||index>=mesh.parts.length))throw RangeError('Malha inválida');
    return {positions:buffer(gl.ARRAY_BUFFER,new Float32Array(mesh.vertices)),
      elements:buffer(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(mesh.indices)),
      ids:buffer(gl.ARRAY_BUFFER,new Uint8Array(mesh.parts))};
  }
  const mascotBuffers=uploadMesh(mascotMesh),faunaBuffers=stage?uploadMesh({vertices,indices,parts}):null;
  const meshAttributes=['point','normal','color'].map(name=>gl.getAttribLocation(program,name));
  const part=gl.getAttribLocation(program,'part');
  for(const location of meshAttributes)gl.enableVertexAttribArray(location);
  gl.enableVertexAttribArray(part);
  let boundMesh;
  function bindMesh(mesh){
    if(boundMesh===mesh)return;
    gl.bindBuffer(gl.ARRAY_BUFFER,mesh.positions);
    meshAttributes.forEach((location,i)=>gl.vertexAttribPointer(location,3,gl.FLOAT,false,36,i*12));
    gl.bindBuffer(gl.ARRAY_BUFFER,mesh.ids);
    gl.vertexAttribPointer(part,1,gl.UNSIGNED_BYTE,false,0,0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,mesh.elements);boundMesh=mesh;
  }
  bindMesh(mascotBuffers);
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
  const padSticks=gl.getUniformLocation(program,'padSticks'),padButtons=gl.getUniformLocation(program,'padButtons');
  const padExtras=gl.getUniformLocation(program,'padExtras');
  const scratchPose=gl.getUniformLocation(program,'scratchPose'),gagWings=gl.getUniformLocation(program,'gagWings');
  const propPose=gl.getUniformLocation(program,'propPose'),propTile=gl.getUniformLocation(program,'propTile');
  const propStyle=gl.getUniformLocation(program,'propStyle'),propAtlas=gl.getUniformLocation(program,'propAtlas');
  let propTexture,atlasReady=false;
  gl.uniform1i(propAtlas,0);
  const ready=atlasURL?loadTicoPropAtlas(atlasURL).then(image=>{
    if(gl.isContextLost())return false;
    propTexture=gl.createTexture();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D,propTexture);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);
    atlasReady=true;
    return true;
  }).catch(()=>false):Promise.resolve(false);
  // Uma textura completa é necessária mesmo nos desenhos que não usam o atlas.
  const emptyTexture=gl.createTexture();
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D,emptyTexture);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4));
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
  const jersey=gl.getUniformLocation(program,'jersey');
  const [lens,joint,pigment,climate,animalRigA,animalRigB,trainerWorld,trainerHand]=['lens','joint','pigment','climate','animalRigA','animalRigB','trainerWorld','trainerHand'].map(name=>gl.getUniformLocation(program,name));
  let faunaRigActive=false;
  function part3D(key,m,color,style,rig){
    const [offset,count]=shapes[key];
    gl.uniformMatrix4fv(joint,false,m);
    gl.uniform4f(pigment,(color>>16)/255,((color>>8)&255)/255,(color&255)/255,style);
    if(rig||faunaRigActive){
      gl.uniform4f(animalRigA,rig?.[0]||0,rig?.[1]||0,rig?.[2]||0,rig?.[3]||0);
      gl.uniform4f(animalRigB,rig?.[4]||0,rig?.[5]||0,rig?.[6]||0,rig?.[7]||0);
      faunaRigActive=!!rig;
    }
    gl.drawElements(gl.TRIANGLES,count,gl.UNSIGNED_SHORT,offset);
  }
  const draw=(yaw,pitch,lift,rig)=>{
    gl.viewport(0,0,canvas.width,canvas.height);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    let duet=null;
    if(stage){
      gl.uniform4f(lens,0,0,0,0);
      if(stage.parentElement.classList.contains('land')&&stage.scene){
        const scene=stage.scene,aspect=canvas.width/canvas.height;
        const focus=Math.min(3.52,2.46*aspect)*scene.zoom;
        gl.uniform4f(lens,cos(scene.angle),sin(scene.angle),focus/aspect,focus);
        const sky=scene.sky;
        gl.uniform4f(climate,(sky>>16)/255,((sky>>8)&255)/255,(sky&255)/255,scene.time);
        bindMesh(faunaBuffers);
        scene.draw(part3D);
        bindMesh(mascotBuffers);
        yaw=-.34;pitch=-.045;
        duet=scene.trainerPose?.()||null;
      }
    }
    const world=duet?.world||[0,0,0];
    if(duet){rig={...rig,...duet.rig};yaw=duet.yaw??yaw;pitch=duet.pitch??pitch;lift=duet.lift??lift;}
    gl.uniform4f(trainerWorld,world[0],world[1],world[2],0);
    if(duet?.hand){
      // Inverte a mesma pose mundial aplicada no shader antes de ancorar a asa.
      let [x,y,z]=duet.hand.position.map((v,i)=>(v-([-1.17,1.0,.05][i]+world[i]))/.84);
      y-=lift;
      [y,z]=[y*Math.cos(pitch)+z*Math.sin(pitch),-y*Math.sin(pitch)+z*Math.cos(pitch)];
      [x,z]=[x*Math.cos(yaw)+z*Math.sin(yaw),-x*Math.sin(yaw)+z*Math.cos(yaw)];
      const len=Math.hypot(x-.49,y+.1,z-.025),reach=Math.min(1,1.12/Math.max(.001,len));
      gl.uniform4f(trainerHand,.49+(x-.49)*reach,-.1+(y+.1)*reach,.025+(z-.025)*reach,duet.hand.strength);
    }else gl.uniform4f(trainerHand,0,0,0,0);
    gl.uniform1f(jersey,rig.jersey||0);
    gl.uniform4f(cap,rig.capRoll??0,rig.capPitch??0,rig.capLift??0,rig.capSlide??0);
    gl.uniform3f(flight,rig.air??0,rig.spin??0,rig.twist??0);
    gl.uniform4f(motion,rig.stepL||0,rig.stepR||0,rig.squash||0,rig.flex||0);
    gl.uniform4f(detail,rig.tongue||0,rig.focus||0,rig.grip||0,0);
    gl.uniform4f(eyes,rig.eyeX||0,rig.eyeY||0,rig.wink||0,rig.brow||0);
    gl.uniform4f(expression,rig.raise||0,rig.smile||0,rig.mouth||0,rig.nod||0);
    gl.uniform4f(gesture,rig.hat||0,rig.sway||0,rig.zoom||0,rig.heart||0);
    gl.uniform4f(padSticks,rig.padLX||0,rig.padLY||0,rig.padRX||0,rig.padRY||0);
    gl.uniform4f(padButtons,rig.padA||0,rig.padB||0,rig.padX||0,rig.padY||0);
    gl.uniform4f(padExtras,rig.padL||0,rig.padR||0,rig.padLight??.7,rig.padMood||0);
    gl.uniform2f(scratchPose,rig.scratch||0,rig.scratchRub||0);
    gl.uniform2f(gagWings,rig.crossWings||0,rig.bellyHold||0);
    gl.uniform3f(pose,yaw,pitch,lift);
    gl.uniform4f(face,rig.roll,rig.look,rig.blink,rig.breath);
    gl.uniform4f(wings,rig.left,rig.right,rig.forward,rig.breath);
    gl.uniform2f(pad,rig.game,rig.steer);
    const showPad=rig.game>.83;
    if(showPad){
      gl.enable(gl.BLEND);
      gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
    }
    gl.drawElements(gl.TRIANGLES,bodyCount,gl.UNSIGNED_SHORT,0);
    if(showPad&&padCount)gl.drawElements(gl.TRIANGLES,padCount,gl.UNSIGNED_SHORT,bodyCount*2);
    if(showPad)gl.disable(gl.BLEND);
    if(!showPad&&(rig.heart||0)>.025)gl.drawElements(gl.TRIANGLES,heartCount,gl.UNSIGNED_SHORT,heartOffset*2);
    if(atlasReady&&rig.props?.length){
      gl.bindTexture(gl.TEXTURE_2D,propTexture);
      gl.enable(gl.BLEND);
      gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
      for(const prop of rig.props){
        const i=propTiles.indexOf(prop.tile);
        if(i<0||prop.opacity<.035)continue;
        gl.uniform4f(propPose,prop.x,prop.y,prop.z,prop.size);
        // 5 colunas, 4 linhas, com margem interna contra a filtragem do atlas.
        gl.uniform4f(propTile,(i%5+.012)/5,(Math.floor(i/5)+.012)/4,.976/5,.976/4);
        gl.uniform3f(propStyle,prop.roll||0,prop.opacity,prop.hands?1:0);
        gl.drawElements(gl.TRIANGLES,6,gl.UNSIGNED_SHORT,propOffset*2);
      }
      gl.disable(gl.BLEND);
    }
  };
  draw.ready=ready;
  return draw;
};

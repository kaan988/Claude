import * as THREE from 'three';
import {Post,V,E,clamp,lerp,seg,hash,noise1} from './engine.js';
const FPS=30,W=1080,H=1920,Q=new URLSearchParams(location.search),SC=+(Q.get('sc')||1),RW=Math.round(W*SC/2)*2,RH=Math.round(H*SC/2)*2;
window.filmReady=(async()=>{
  for(const f of['Titan One','Lilita One','Rubik Mono One','Bangers'])await document.fonts.load(`40px "${f}"`,'ÄÖÜabc');
  const {cast,rim,rimPow,box,mesh,toy,hammer,POSES}=await import('./rig.js');const {createTown,rollator,pigeon,duck,bush,parkbench,cup,bread,dizzyStar}=await import('./town.js');const {build}=await import('./story.js');
  const {createVFX}=await import('./vfx.js');const worlds=await import('./worlds.js');
  const lr=await fetch('audio/lines.json');let LN=await (lr.ok?lr:await fetch('audio/lines_dummy.json')).json();const SCR=await (await fetch('audio/script.json')).json();
  {const dm=await (await fetch('audio/lines_dummy.json')).json();for(const l of SCR.lines)LN[l.id]??=dm[l.id]}const gl=document.createElement('canvas');const R=new THREE.WebGLRenderer({canvas:gl,preserveDrawingBuffer:true,powerPreference:'high-performance'});R.setSize(RW,RH,false);R.shadowMap.enabled=true;R.shadowMap.type=THREE.PCFSoftShadowMap;R.toneMapping=THREE.NoToneMapping;R.outputColorSpace=THREE.LinearSRGBColorSpace;R.autoClear=false;
  const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(45,W/H,.08,420);scene.fog=new THREE.FogExp2(0xc9efff,.004);
  const hemi=new THREE.HemisphereLight(0xcfe9ff,0xd9a878,1.5);scene.add(hemi);const key=new THREE.DirectionalLight(0xfff0d0,3.2);key.castShadow=true;key.shadow.mapSize.set(1536,1536);Object.assign(key.shadow.camera,{left:-11,right:11,top:11,bottom:-11,near:1,far:60});key.shadow.bias=-.0006;key.shadow.normalBias=.035;scene.add(key,key.target);
  const fill=new THREE.DirectionalLight(0xffffff,0);scene.add(fill,fill.target);const C=cast(scene),town=createTown(scene),post=new Post(R,RW,RH),fx=createVFX(scene),storm=worlds.createStormWorld(scene),forge=worlds.createForgeWorld(scene);
  worlds.installTownWipe?.(town.group);const S=build({C,LN,POSES});S.f=fx;
  const ro=rollator(),pi=pigeon(),du=duck(),bu=bush();scene.add(ro,pi,du,bu);ro.scale.setScalar(.95);pi.scale.setScalar(1.5);
  const pbench=parkbench(),cups=[cup(0x19a8d8),cup(0x19a8d8)],brd=bread(),freeHam=hammer(),dz=[0,1,2,3].map(dizzyStar);scene.add(pbench,...cups,brd,freeHam,...dz);freeHam.scale.setScalar(1.18);cups[1].scale.setScalar(1.35);cups[0].scale.setScalar(1.15);
  // --- lava bath set
  const BY=300,bath=new THREE.Group();bath.position.y=BY;scene.add(bath);const tiles=[];for(let i=0;i<7;i++)for(let j=0;j<8;j++)tiles.push(box(.96,.96,.1,(i+j)%2?0x7fd0d6:0xe9f7f5,(i-3),j+.5,-2.2,.04));
  bath.add(mesh([...tiles,box(8,.1,6,0xf2e3c8,0,-.05,0,0),box(3.4,.16,1.9,0xc9c4bb,0,1.0,0,.07),box(3.2,1,1.7,0xb9b4ac,0,.5,0,.2),...[[-1.3,.6],[1.3,.6],[-1.3,-.6],[1.3,-.6]].map(([x,z])=>box(.22,.3,.22,0xffc61a,x,.05,z,.05)),box(.08,1.2,.08,0xffc61a,-1.2,1.6,-.85,.02),box(.3,.1,.5,0xffc61a,-1.2,2.2,-.7,.03),box(.9,.06,.5,0x8a5a3a,2.4,.9,.2,.02),box(.5,.5,.12,0xff8fa3,2.4,1.18,.2,.04)],undefined,false));
  const lavaM=new THREE.ShaderMaterial({toneMapped:false,uniforms:{t:{value:0}},vertexShader:'varying vec2 v;void main(){v=uv*vec2(4.,2.);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'varying vec2 v;uniform float t;void main(){float n=0.;vec2 p=v*3.;for(int i=0;i<4;i++){p+=vec2(sin(p.y*1.3+t),cos(p.x*1.1-t*.8))*.6;n+=sin(p.x)*cos(p.y);}n=n*.12+.5;gl_FragColor=vec4(mix(vec3(.9,.09,.01),vec3(2.4,1.1,.18),smoothstep(.35,.75,n)),1.);}'});
  const lava=new THREE.Mesh(new THREE.PlaneGeometry(3.1,1.6),lavaM);lava.rotation.x=-Math.PI/2;lava.position.y=1.09;bath.add(lava);const bl=new THREE.PointLight(0xff7a2a,7,7);bl.position.set(0,1.7,.9);bath.add(bl);
  // --- props
  const rock=mesh([box(1.7,1.3,1.4,0x8a8378,0,0,0,.18),box(1.0,.9,1.0,0x9a9388,.5,.5,.2,.15)]);scene.add(rock);
  const shirt=[[0xffffff,.0],[0xe2a91f,.33],[0xff8fa3,.7]].map(([c,o])=>{const m=mesh([box(.7,.7,.06,c,0,0,0,.03),box(.95,.24,.06,c,0,.23,0,.03)]);m.userData.o=o;scene.add(m);return m});
  const steamCol=0xffffff, cloud=mesh([box(1.0,.5,.7,0xaeb9cc,0,0,0,.2),box(.6,.5,.55,0xc3ccdb,-.25,.28,0,.2),box(.5,.42,.5,0xb7c1d2,.32,.22,.05,.18)]);scene.add(cloud);
  const wreck=new THREE.Group();scene.add(wreck);{const g=[];for(let i=0;i<90;i++){const a=hash(i)*6.283,r=3+hash(i+9)*10,s=.2+hash(i+4)*.7;if(Math.cos(a)*r>-1.6)continue;g.push(box(s*1.4,s,s*1.1,[0xd9b98c,0xb5483a,0xc9a97a,0x8a7a6a][i%4],Math.sin(a)*r,s*.25,Math.cos(a)*r*(Math.cos(a)>0?.6:.9),.06,[hash(i)*2,a,hash(i+2)]))}wreck.add(mesh(g,undefined,false))}
  const signC=document.createElement('canvas');signC.width=1024;signC.height=256;{const c=signC.getContext('2d');c.fillStyle='#fffaf0';c.beginPath();c.roundRect(6,6,1012,244,30);c.fill();c.lineWidth=14;c.strokeStyle='#e9573f';c.stroke();c.textAlign='center';c.fillStyle='#2b1622';c.font='74px "Lilita One"';c.fillText('MORGEN: 1x',512,96);c.fillStyle='#e0392f';c.font='118px "Titan One"';c.fillText('LAHMACUN',512,212)}
  const sT=new THREE.CanvasTexture(signC);sT.colorSpace=THREE.SRGBColorSpace;const sign=new THREE.Mesh(new THREE.PlaneGeometry(4.4,1.1),new THREE.MeshBasicMaterial({map:sT,transparent:true}));scene.add(sign);
  const stars=[0,1].map(i=>{const m=new THREE.Mesh(new THREE.PlaneGeometry(1,1),new THREE.ShaderMaterial({transparent:true,depthWrite:false,fog:false,blending:THREE.AdditiveBlending,uniforms:{k:{value:0},c:{value:new THREE.Color(i?0xffb13c:0x7ffcf0)}},vertexShader:'varying vec2 v;void main(){v=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'varying vec2 v;uniform float k;uniform vec3 c;void main(){vec2 a=abs(v);float s=exp(-a.x*34.)*exp(-a.y*3.6)+exp(-a.y*34.)*exp(-a.x*3.6);s*=smoothstep(1.,.7,max(a.x,a.y));float g=exp(-dot(v,v)*160.);gl_FragColor=vec4((c*s*1.8+vec3(g)*2.)*k,1.);}'}));scene.add(m);return m});

  const lightsT={sky:new THREE.Color(0xd3ecff),ground:new THREE.Color(0xe0b083),hemi:1.55,key:new THREE.Color(0xfff0d0),ki:3.3,kd:V(9,16,12),fog:new THREE.Color(0xc9efff),fd:.0035};
  const dark={sky:new THREE.Color(0x7fa3c4),ground:new THREE.Color(0x4a4660),hemi:1.0,key:new THREE.Color(0xbfe0f5),ki:1.5,fog:new THREE.Color(0x56708a),fd:.012};
  const skyA=new THREE.Color(0x2f8fe6),skyB=new THREE.Color(0xc9efff),dkA=new THREE.Color(0x26384f),dkB=new THREE.Color(0x7d95a8),duA=new THREE.Color(0x2a1c4a),duB=new THREE.Color(0xe06a4a);
  const conv=l=>({sky:new THREE.Color(l.sky),ground:new THREE.Color(l.ground),hemi:l.hemiIntensity,key:new THREE.Color(l.key),ki:l.keyIntensity,kd:l.keyDir?(l.keyDir.isVector3?l.keyDir.clone():V(...l.keyDir)):V(4,12,6),fog:new THREE.Color(l.fog),fd:l.fogDensity||0});
  const LS=conv(storm.lights),LF=conv(forge.lights);const cur={sky:new THREE.Color(),ground:new THREE.Color(),key:new THREE.Color(),fog:new THREE.Color(),kd:V()};
  const mixL=(a,b,u)=>{for(const k of['sky','ground','key','fog'])cur[k].copy(a[k]).lerp(b[k],u);cur.hemi=lerp(a.hemi,b.hemi,u);cur.ki=lerp(a.ki,b.ki,u);cur.fd=lerp(a.fd,b.fd,u);cur.kd.copy(a.kd||lightsT.kd).lerp(b.kd||a.kd||lightsT.kd,u);return{...cur,sky:cur.sky.clone(),ground:cur.ground.clone(),key:cur.key.clone(),fog:cur.fog.clone(),kd:cur.kd.clone()}};
  // rain phase integrates freeze windows analytically
  const rainPh=t=>{const [a,b]=S.freeze;const s=16;const run=x=>x;if(t<a-.3)return t*s;const slow=(Math.min(t,a)-(a-.3));let p=(a-.3)*s+s*(slow-slow*slow/.6);if(t>b)p+=(t-b)*s*1.6;return p};
  const inn=(t,w)=>w&&t>=w[0]&&t<w[1];

  const shotYaw=(sh,cv)=>{ if(sh.yaw!==undefined)return sh.yaw; const i=S.shots.indexOf(sh),e=S.shots[i+1]?.t??S.duration;const m=sh.f(Math.min(e,sh.t+3)-.01);const d=m.l.clone().sub(m.p);return sh.yaw=Math.atan2(-d.x,-d.z)};
  function world3D(t){
    const st=S.storm.at(t)[0],fo=S.forge.at(t)[0],sk=S.sky.at(t)[0],heat=S.heat.at(t)[0],wind=S.wind.at(t)[0],inBath=inn(t,S.lava);
    // shot
    let sh=S.shots[0];for(const s of S.shots)if(s.t<=t+1e-4)sh=s;const cv=sh.f(t);camera.fov=cv.f;camera.position.copy(cv.p);
    let sx=0,sy=0,sr=0;for(const k of S.shakes){const u=(t-k.t)/k.d;if(u>=0&&u<1){const a=k.a*(1-u)**2;sx+=noise1(t*24,k.t)*a;sy+=noise1(t*24,k.t+9)*a;sr+=noise1(t*20,k.t+5)*a*.09}}
    const d=clamp(cv.p.distanceTo(cv.l)/7,.25,1.6);camera.position.x+=noise1(t*.7,3)*.02*d;camera.position.y+=noise1(t*.6,4)*.02*d;
    camera.up.set(0,1,0);camera.lookAt(cv.l);camera.rotateZ(cv.roll+sr);camera.translateX(sx*.5*d);camera.translateY(sy*.5*d);if(!inBath&&camera.position.y<.12)camera.position.y=.12;camera.updateProjectionMatrix();camera.updateMatrixWorld(true);
    // cast
    for(const k of['ben','mira','glut','oma','kemal'])C[k].update(t);for(const n of C.npc)n.update(t);
    C.mira.umb.userData.set(C.mira.U.at(t)[0]);const h=.75+heat*1.1;C.glut.slit.color.setRGB(1.0*h*1.5,.30*h*1.35,.05*h);C.glut.ham.userData.m.color.setRGB(1.2*h*1.3,.33*h*1.2,.05*h);
    if((S.H1&&inn(t,S.H1))||(S.lines.some(l=>l.id[0]==='g'&&t>=l.t&&t<l.t+LN[l.id].dur))){C.glut.slitMesh.scale.y=1+.6*Math.abs(Math.sin(t*21))}else C.glut.slitMesh.scale.y=1;const fly=inn(t,S.hamFly),nw=inn(t,S.noWeap);C.glut.ham.visible=!inBath&&!fly&&!nw;C.mira.umb.visible=!nw;C.mira.umb.userData.set(C.mira.U.at(t)[0]);
    freeHam.visible=fly;if(fly){const p=S.hamPos(t),q=t-S.hamFly[1]+.55;if(q>0){p.x-=q*2.2;p.y=Math.max(.3,p.y+q*3-q*q*14)}freeHam.position.copy(p);freeHam.rotation.set(Math.PI/2,0,-t*(q>0?6:19));freeHam.translateY(-1.55*1.18*.0);freeHam.userData.m.color.copy(C.glut.ham.userData.m.color)}
    pbench.visible=inn(t,S.bench);pbench.position.set(0,0,1.95);cups.forEach((c,i)=>{const h=i?C.glut:C.mira;c.visible=inn(t,S.bench);if(c.visible){c.position.copy(h.wp('haR',V(0,-.02,.16)));c.rotation.set(i?-.3:-.25,0,0)}});
    brd.visible=S.bread&&t>=S.bread[0]&&t<S.bread[1];if(brd.visible){const n=C.npc[1];brd.position.copy(n.wp('haR',V(0,-.08,.12)));brd.rotation.set(t>S.bread[2]?Math.PI/2:.4,0,t>S.bread[2]?t*2:0)}
    dz.forEach((d,i)=>{d.visible=inn(t,S.dizzy);if(d.visible){const p=C.glut.wp('neck',V(0,.85,0)),a=t*6+i*Math.PI/2;d.position.set(p.x+Math.cos(a)*.75,p.y+Math.sin(a*2)*.06,p.z+Math.sin(a)*.75);d.rotation.set(0,t*5+i,0)}});
    if(S.lens&&t>=S.lens.t0&&t<S.lens.t1){const f=S.lens.f,u=seg(t,S.lens.t0,S.lens.t0+.3),v=seg(t,S.lens.t0+.55,S.lens.t1);const p=camera.localToWorld(V(lerp(.6,.02,u),lerp(-1.0,-1.62,u)-v*v*.5,lerp(-6,-1.18,E.in2(u))));f.g.visible=true;f.g.position.copy(p);f.g.quaternion.copy(camera.quaternion);f.spin.rotation.set(0,0,Math.sin(t*3)*.05);const q=u>=1?1+.12*Math.exp(-(t-S.lens.t0-.3)*9)*Math.cos((t-S.lens.t0-.3)*40):1;f.g.scale.set(q*1.05,1/q,u>=1?.35:1);f.g.updateMatrixWorld(true)}
    else for(const n of C.npc)n.g.rotation.set(0,n.g.rotation.y,0);
    // props
    const rp=S.roll.at(t);ro.visible=rp[1]>-20;ro.position.set(...rp);ro.rotation.set(0,0,0);if(S.rollWith&&inn(t,S.rollWith)){const o=C.oma;ro.position.copy(o.at(t)).add(V(.62,0,0));ro.rotation.y=Math.PI/2}else if(t>S.marks.end)ro.rotation.y=.4;
    const pg=S.pig.at(t);pi.visible=inn(t,S.pigT);pi.position.set(...pg);pi.rotation.y=Math.PI/2;pi.userData.h.position.z=.16+.06*Math.sign(Math.sin(t*13))*Math.abs(Math.sin(t*13))**.4;pi.position.y+=Math.abs(Math.sin(t*13))*.03;const pc=t-S.pigT[0];if(pc>.95&&pc<1.45)pi.userData.h.rotation.y=-1.35;else pi.userData.h.rotation.y=0;
    const bp=S.bush.at(t);bu.visible=bp[1]>-20;bu.position.set(...bp);const wob=inn(t,S.plant)?1:.15;bu.rotation.z=Math.sin(t*9)*.09*wob;bu.position.y+=Math.abs(Math.sin(t*9))*.1*wob+(inn(t,S.plant)?.12:0);
    bath.visible=inBath;du.visible=inBath;if(inBath){const u=seg(t,S.duckT-.05,S.duckT+.3);du.position.set(.75,BY+1.1+Math.sin(t*4)*.03+E.back(u)*.02,.5);du.rotation.set(Math.sin(t*3)*.08,-.5,Math.sin(t*4)*.1);du.scale.setScalar(.75*(1+.25*Math.sin(u*Math.PI)))}
    const rk=S.rock;rock.visible=t>=rk[0]&&t<S.marks.surf;rock.position.set(-1.9,.45+(1-seg(t,rk[0],rk[1]))**1*16,4.4);rock.rotation.set((1-seg(t,...rk))*5,1,.3);
    shirt.forEach((m,i)=>{const a=S.laundry,b=S.laundry2;m.visible=false;if(inn(t,a)){const q=t-a[0]-.35-m.userData.o;m.visible=q>-.1;m.position.set(lerp(2.2,9,clamp(q*1.15)),1.9+i*.25+Math.sin(q*7+i)*.35,5.9+i*.15);m.rotation.set(q*5,q*7,q*4);if(i===1){const u=seg(q,.0,.42);m.position.set(lerp(2.0,5.42,u),lerp(2.3,1.78,u)-.02*seg(q,.45,2),lerp(6.5,5.84,u));m.rotation.set(lerp(5,-.12,u),lerp(6,-.35,u),lerp(3,.12,u))}}
      if(inn(t,b)){m.visible=true;m.position.set(4.72+i*.68,2.72+Math.sin(t*2+i)*.02,5.5);m.scale.setScalar(.62);m.rotation.set(0,-.15,Math.sin(t*2.5+i)*.05)}else m.scale.setScalar(1)});
    cloud.visible=inn(t,S.cloud);if(cloud.visible){const p=C.ben.at(t),u=E.back(seg(t,S.cloud[0]+.1,S.cloud[0]+.4));cloud.position.set(p.x,2.95+Math.sin(t*3)*.04,p.z);cloud.scale.setScalar(Math.max(.01,u))}
    wreck.visible=t>=S.wreck&&t<S.marks.end;
    sign.visible=t>=S.newSign;if(sign.visible){const u=E.elastic(seg(t,S.newSign+.1,S.newSign+.9));sign.position.set(.05,3.38+(1-u)*2.2,-10.35);sign.scale.setScalar(.72)}
    const dn=S.don.at(t);town.doener.visible=dn[1]>-20;town.doener.position.set(...dn);town.doener.rotation.y=Math.sin(t*1.1)*.55;town.doener.scale.setScalar(1.25);if(inn(t,S.near)){town.doener.scale.setScalar(.6);town.doener.rotation.y=Math.PI+.3+Math.sin(t*1.1)*.3}const oc=S.omaCarry;if(oc&&t>=oc[2]&&t<oc[1]){town.doener.position.copy(C.oma.at(t)).add(V(.7,.82,0));town.doener.scale.setScalar(.95)}
    stars.forEach((m,i)=>{const a=S.stars[i][0],q=t-a;m.visible=q>0&&q<.75;if(m.visible){const k=Math.sin(clamp(q/.75)*Math.PI);m.position.set(i?6.2:-6.4,i?17:21,-22);m.scale.setScalar(13*k+.01);m.material.uniforms.k.value=k*1.2;m.quaternion.copy(camera.quaternion);m.rotateZ(q*1.4)}});
    // worlds + light
    town.group.visible=!(inBath||st>=1||fo>=1);const wy=shotYaw(sh,cv);storm.update({t,reveal:st,power:1,focus:V(0,1.5,0),camera,yaw:wy});forge.update({t,reveal:fo,power:1,focus:V(0,1.5,0),camera,yaw:wy});if(st>0&&fo<1)storm.group.visible=true;
    town.update(t,wind*.5);
    const dusk=inn(t,S.dusk)?clamp(S.sky.at(t)[0]):0;const k=clamp(sk);let L=mixL(lightsT,dark,k*.92);
    town.sky.uniforms.a.value.copy(skyA).lerp(dkA,k).lerp(duA,dusk*.8);town.sky.uniforms.b.value.copy(skyB).lerp(dkB,k).lerp(duB,dusk*.75);town.clouds.color.setRGB(1,1,1).lerp(new THREE.Color(0x5a6a80),k).lerp(new THREE.Color(0x6a3f5a),dusk*.7);
    L.kd.copy(lightsT.kd);if(st>0)L=mixL(L,LS,E.io(seg(st,.05,.5)));if(fo>0)L=mixL(L,LF,E.io(seg(fo,.05,.5)));if(inBath){L=mixL(lightsT,lightsT,0);L.fd=0}
    let fl=0;for(const f of S.flashes){const u=(t-f.t)/f.d;if(u>=0&&u<1)fl+=f.a*(1-u)}hemi.color.copy(L.sky);hemi.groundColor.copy(L.ground);hemi.intensity=L.hemi+fl*1.2;key.color.copy(L.key);key.intensity=L.ki+fl*1.2;scene.fog.color.copy(L.fog);scene.fog.density=L.fd;
    const foc=cv.l.clone();const fwd=cv.l.clone().sub(cv.p);foc.copy(cv.p).add(fwd.normalize().multiplyScalar(Math.min(cv.p.distanceTo(cv.l),9)));foc.y=inBath?BY:0;foc.x=Math.round(foc.x*4)/4;foc.z=Math.round(foc.z*4)/4;key.target.position.copy(foc);key.position.copy(foc).add(L.kd.clone().normalize().multiplyScalar(26));key.target.updateMatrixWorld();fill.intensity=.25+st*.75+fo*1.15+k*.35;fill.color.set(0xffffff).lerp(new THREE.Color(0xbff4ff),clamp(st)).lerp(new THREE.Color(0xffdcb8),clamp(fo));fill.position.copy(cv.p).add(V(0,2,0));fill.target.position.copy(cv.l);fill.target.updateMatrixWorld();
    rim.value.set(.55,.65,.85).lerp(new THREE.Color(.25,1.1,1.1),clamp(k*.6+st)).lerp(new THREE.Color(1.7,.6,.15),clamp(fo+dusk*.5));rimPow.value=.5+st*.6+fo*.7+k*.25;lavaM.uniforms.t.value=t;
    // effects
    fx.begin(camera,t);
    for(const e of S.fx)if(t>=e.t0&&t<e.t1)e.f((t-e.t0)/(e.t1-e.t0),t);
    const rn=S.rain.at(t)[0];if(rn>.01&&!inBath)fx.rain({center:cv.p.clone().add(fwd.multiplyScalar(5)).setY(Math.max(0,cv.p.y-3)),t,phase:rainPh(t),density:rn,speedScale:inn(t,[S.freeze[0]-.15,S.freeze[1]])?0:1,color:0xcff6ff,opacity:.55*rn});
    if(cloud.visible)fx.rain?.({center:V(C.ben.at(t).x,0,C.ben.at(t).z),t,phase:t*9,density:.25,speedScale:1,color:0xbfeaff,opacity:.0});
    if(cloud.visible)for(let i=0;i<9;i++){const u=(t*2.4+hash(i))%1,p=C.ben.at(t).add(V((hash(i+3)-.5)*.9,2.7-u*2.6,(hash(i+7)-.2)*.6));fx.trail({points:[p.clone().add(V(0,.26,0)),p.clone().add(V(0,.13,0)),p],color:0x9fe4ff,width:.035,opacity:.9})}
    if(S.anv)for(const a of S.anv){const q=t-a.q;if(q>-.6&&q<2.6){const y=q<0?(-q/.6)**1.0*17:Math.max(0,Math.sin(q*14)*.12*Math.exp(-q*7));fx.anvil({p:V(a.x,y,a.z),rot:hash(a.s)*2-.5,scale:a.sc,heat:q<0?1:Math.max(.25,1-q*.5),opacity:1});if(q<0)fx.trail({points:[0,1,2,3,4].map(i=>V(a.x,y+7-i*1.75+.8,a.z)),color:0xff6a1f,width:1.1*a.sc,opacity:.5})}}
    fx.end();
    return {cv,st,fo,k,dusk,inBath};
  }
  // ---------- overlay
  const out=document.getElementById('out').getContext('2d');
  const txt=(s,x,y,size,fill,o={})=>{const c=out;c.save();c.translate(x,y);c.rotate(o.r||0);c.scale(o.sx||o.s||1,o.s||1);c.font=`${size}px "${o.f||'Lilita One'}"`;c.textAlign=o.al||'center';c.textBaseline='middle';c.lineJoin='round';c.globalAlpha=o.a??1;if(o.sh!==0){c.fillStyle=c.strokeStyle=o.ink||'#140f1c';c.lineWidth=size*.26;c.strokeText(s,0,size*.075)}c.strokeStyle=o.ink||'#140f1c';c.lineWidth=size*(o.lw||.2);c.strokeText(s,0,0);c.fillStyle=fill;c.fillText(s,0,0);c.restore()};
  const SC_={};SCR.lines.forEach(l=>SC_[l.id]=l);const CC={n:['#ffffff','#ffd23c'],m:['#c9fff7','#19d3c5'],g:['#ffe0c0','#ff8a3c'],o:['#f1e4ff','#c79bff'],k:['#ffffff','#ff7a5a']};
  // caption chunks: max ~16 chars, break on punctuation
  const caps=[];for(const l of S.lines){if(l.big)continue;const ws=LN[l.id].words;let ch=[],len=0;const fl=()=>{if(ch.length)caps.push({id:l.id,ws:ch,t0:l.t+ch[0].t0-.04});ch=[];len=0};for(const w of ws){if(len+w.w.length>15&&ch.length)fl();ch.push(w);len+=w.w.length+1;if(/[.,!?:]$/.test(w.w))fl()}fl();const last=caps[caps.length-1];last.end=l.t+LN[l.id].dur+.22}
  for(let i=0;i<caps.length;i++){const n=caps[i+1];caps[i].t1=caps[i].end??(n?n.t0:1e9);if(n)caps[i].t1=Math.min(caps[i].t1,n.t0)}
  const lt=id=>S.lines.find(l=>l.id===id).t;
  function overlay(t,I){
    const c=out;
    // split screen divider
    if(inn(t,S.split)){c.fillStyle='#fff';c.beginPath();c.moveTo(0,H/2+92);c.lineTo(W,H/2-108);c.lineTo(W,H/2-92);c.lineTo(0,H/2+108);c.fill()}
    // name splash
    for(const s of S.splash)if(t>=s.t0&&t<s.t1){const u=E.expo(seg(t,s.t0,s.t0+.28)),v=E.in3(seg(t,s.t1-.16,s.t1));const dx=(1-u)*-1300+v*1300;c.save();c.translate(dx,0);c.fillStyle='rgba(16,10,24,.82)';c.beginPath();c.moveTo(-60,1210);c.lineTo(1140,1080);c.lineTo(1140,1470);c.lineTo(-60,1600);c.fill();c.fillStyle=s.c;c.beginPath();c.moveTo(-60,1190);c.lineTo(1140,1060);c.lineTo(1140,1084);c.lineTo(-60,1214);c.fill();c.beginPath();c.moveTo(-60,1596);c.lineTo(1140,1466);c.lineTo(1140,1478);c.lineTo(-60,1608);c.fill();c.restore();
      const w=E.expo(seg(t,s.t0+.08,s.t0+.34)),dr=(t-s.t0)*14;txt(s.name[0],330-(1-w)*700+dr+v*1300,1275,118,'#ffffff',{f:'Rubik Mono One',r:-.108,lw:.12,al:'center'});txt(s.name[1],560+(1-w)*900-dr+v*1300,1390,s.name[1].length>5?142:178,s.c,{f:'Rubik Mono One',r:-.108,lw:.12});txt(s.sub,560+v*1300,1507,45,'#ffe9b8',{r:-.108,a:seg(t,s.t0+.3,s.t0+.45),lw:.16,sh:0})}
    // attack cards
    for(const s of S.cards)if(t>=s.t0&&t<s.t1){const out_=E.in3(seg(t,s.t1-.18,s.t1));s.txt.forEach((q,i)=>{const a=s.t0+(i?.32:.02)*(s.small?.8:1);const u=seg(t,a,a+.16);if(u<=0)return;let sz=s.small?150:178;c.font=`${sz}px "Rubik Mono One"`;const mw=c.measureText(q).width;if(mw>960)sz*=960/mw;const k=lerp(2.6,1,E.expo(u))+(t-a)*.03;const jx=noise1(t*18,i)*6*(1-seg(t,a,a+.6))+0,y=(s.small?330:330)+i*(sz*1.12);c.save();c.globalAlpha=u*(1-out_);c.globalCompositeOperation='lighter';c.shadowColor=s.c;c.shadowBlur=70;c.restore();txt(q,540+jx+8,y+8,sz,s.c,{f:'Rubik Mono One',s:k,r:-.05,a:u*(1-out_),ink:s.ink,lw:.2});const g=c.createLinearGradient(0,-sz*.5,0,sz*.5);g.addColorStop(0,'#ffffff');g.addColorStop(.45,s.c2);g.addColorStop(1,s.c);txt(q,540+jx,y,sz,g,{f:'Rubik Mono One',s:k,r:-.05,a:u*(1-out_),ink:s.ink,lw:.1,sh:0})})}
    // comic words
    for(const w of S.words)if(t>=w.t&&t<w.t+w.d){const u=seg(t,w.t,w.t+.12),v=seg(t,w.t+w.d-.15,w.t+w.d);txt(w.txt,w.x+noise1(t*20,w.t)*5*(1-u),w.y-(t-w.t)*26,w.s,w.c,{f:w.s<100?'Lilita One':'Bangers',s:(w.s<100?1:1.18)*lerp(.2,1,E.back(u))*(1-v*.6),r:w.r+noise1(t*9,w.t)*.02,a:1-v,lw:.2})}
    // Ben's stat card
    if(S.stat&&inn(t,[S.stat.t0,S.stat.t1])){const u=E.back(seg(t,S.stat.t0,S.stat.t0+.25)),v=E.in3(seg(t,S.stat.t1-.15,S.stat.t1));c.save();c.translate(456,360-(1-u)*700-v*900);c.rotate(-.04);c.scale(1.12,1.12);c.fillStyle='#140f1c';c.beginPath();c.roundRect(-194,-194,560,452,34);c.fill();c.fillStyle='#fff7e2';c.beginPath();c.roundRect(-206,-206,560,452,34);c.fill();c.lineWidth=9;c.strokeStyle='#140f1c';c.stroke();c.fillStyle='#e2a91f';c.beginPath();c.roundRect(-206,-206,560,104,[34,34,0,0]);c.fill();c.stroke();c.fillStyle='#140f1c';c.textAlign='left';c.textBaseline='middle';c.font='66px "Titan One"';c.fillText('BEN',-172,-150);c.textAlign='right';c.font='42px "Lilita One"';c.fillText('Level 1',322,-150);
      [['Kraft',.06,'#e0392f'],['Mut',.03,'#5b8def'],['Hunger',1.16,'#4fa84a']].forEach(([n,q,col],i)=>{const y=-48+i*98,g=E.out3(seg(t,S.stat.t0+.2+i*.18,S.stat.t0+.5+i*.18));c.textAlign='left';c.fillStyle='#140f1c';c.font='50px "Lilita One"';c.fillText(n,-172,y);c.fillStyle='#e6d9ba';c.beginPath();c.roundRect(4,y-24,310,48,12);c.fill();c.fillStyle=col;c.beginPath();c.roundRect(4,y-24,Math.max(14,310*q*g),48,12);c.fill();c.lineWidth=6;c.beginPath();c.roundRect(4,y-24,310,48,12);c.stroke()});c.restore()}
    // laundry joke arrow etc. none; captions
    for(const k of caps)if(t>=k.t0&&t<k.t1){const [base,act]=CC[k.id[0]],l0=lt(k.id),pop=E.back(seg(t,k.t0,k.t0+.12));let sz=96;c.font=`${sz}px "Lilita One"`;const words=k.ws.map(w=>w.w.toUpperCase());const sp=26;let ws=words.map(w=>c.measureText(w).width),tot=ws.reduce((a,b)=>a+b,0)+sp*(ws.length-1);let rows=[[...words.keys()]];if(tot>980){let h=0,cut=1;for(let i=0;i<words.length;i++){h+=ws[i]+sp;if(h>tot/2){cut=Math.max(1,i+(words.length>2&&h-ws[i]/2<tot/2?1:0));break}}if(words.length>1)rows=[[...words.keys()].slice(0,cut),[...words.keys()].slice(cut)].filter(r=>r.length);const mx=Math.max(...rows.map(r=>r.reduce((a,i)=>a+ws[i]+sp,-sp)));if(mx>980){const f=980/mx;sz*=f;ws=ws.map(q=>q*f)}}
      rows.forEach((r,ri)=>{const w=r.reduce((a,i)=>a+ws[i]+sp,-sp);const ps=.72+.28*pop;let x=540-w/2;for(const i of r){const on=t>=l0+k.ws[i].t0-.03,cu=on&&(i===k.ws.length-1||t<l0+k.ws[i+1].t0-.03);const p=cu?1+.12*(1-seg(t,l0+k.ws[i].t0,l0+k.ws[i].t0+.16)):1;txt(words[i],540+(x+ws[i]/2-540)*ps,CAPY(t)+ri*sz*1.12-(rows.length-1)*sz*.56,sz,cu?act:base,{s:ps*p,lw:.2});x+=ws[i]+sp}})}
    if(inn(t,S.white)){const u=seg(t,S.white[0],S.white[0]+.05);c.fillStyle=`rgba(255,255,255,${u})`;c.fillRect(0,0,W,H)}
    const fd=seg(t,S.duration-.12,S.duration);if(fd>0){c.fillStyle=`rgba(255,255,255,${fd*.85})`;c.fillRect(0,0,W,H)}
  }
  const CAPY=t=>{for(const s of S.splash)if(t>=s.t0-.1&&t<s.t1+.05)return 1700;return 1420};
  function postU(t,I){const u=post.u;u.t.value=t;let r=0,f=new THREE.Vector4(1,1,1,0),im=0;for(const k of S.radials){const q=(t-k.t)/k.d;if(q>=0&&q<1)r=Math.max(r,k.a*(1-q)**1.5)}u.radial.value=r;u.chroma.value=r*.05+.0012;u.impact.value=0;for(const k of S.impacts)if(t>=k.t&&t<k.t+k.d){u.impact.value=1;const alt=Math.floor((t-k.t)*30+.01)%2;u.ic0.value.copy(alt?k.c1:k.c0).convertLinearToSRGB();u.ic1.value.copy(alt?k.c0:k.c1).convertLinearToSRGB()}
    let fa=0;for(const k of S.flashes){const q=(t-k.t)/k.d;if(q>=0&&q<1){const a=k.a*(1-q)**1.6;if(a>fa){fa=a;const s=k.c.clone().convertLinearToSRGB();f.set(s.r,s.g,s.b,a*.85)}}}u.flash.value.copy(f);u.lines.value=0;for(const k of S.speed)if(t>=k.t0&&t<k.t1){u.lines.value=k.a;u.lineCol.value.copy(k.c).convertLinearToSRGB()}
    u.ithr.value=I.fo>.3?.42:I.st>.3?.26:lerp(.56,.36,I.k);u.sat.value=1.12-I.k*.1;u.expo.value=1.04;u.bloom.value=.42+.12*(I.st+I.fo);u.vig.value=.2+.18*Math.max(I.st,I.fo,I.k*.6);u.tint.value.setRGB(1,1,1);const w=I.cv.l.clone().project(camera);u.cen.value.set(clamp(w.x*.5+.5,.2,.8),clamp(w.y*.5+.5,.25,.75))}
  const TIM=window.TIM={};
  window.CAM=camera;window.filmDrawFrame=(n)=>{const t=n/FPS;const I=world3D(t);
    post.rt.viewport.set(0,0,RW,RH);post.rt.scissorTest=false;R.setRenderTarget(post.rt);
    if(inn(t,S.split)){R.shadowMap.autoUpdate=true;const q=t-S.split[0];for(const i of[0,1]){post.rt.scissorTest=true;const hh=RH/2;post.rt.viewport.set(0,i?0:hh,RW,hh);post.rt.scissor.set(0,i?0:hh,RW,hh);R.setRenderTarget(post.rt);const f=i?C.glut:C.mira,p=f.wp('neck',V(0,.32,0));camera.aspect=RW/hh;camera.fov=26-q*3;const s=i?-1:1;camera.position.set(p.x+s*2.5,p.y+.02,p.z+1.5-q*.3);camera.up.set(0,1,0);camera.lookAt(p.x+s*(.35-q*.2),p.y,p.z+.1);camera.updateProjectionMatrix();camera.updateMatrixWorld(true);R.clear();R.render(scene,camera)}camera.aspect=W/H;post.rt.viewport.set(0,0,RW,RH);post.rt.scissorTest=false}
    else{R.clear();R.render(scene,camera)}
    postU(t,I);post.finish();out.imageSmoothingQuality='high';out.setTransform(1,0,0,1,0,0);out.drawImage(gl,0,0,W,H);overlay(t,I)};
  const cues={duration:S.duration,lines:S.lines.map(({id,t})=>({id,t})),sfx:S.sfx,music:S.music};
  return {duration:S.duration,fps:FPS,frames:Math.ceil(S.duration*FPS),marks:S.marks,shots:S.shots.map(s=>+s.t.toFixed(2)),cues};
})();

// the little town: merged static geometry + shop + props
import * as THREE from 'three';
import {box,cyl,sph,mesh,toy,doener,col} from './rig.js';
import {hash,V,lerp} from './engine.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
const texCanvas=(w,h,f)=>{const c=document.createElement('canvas');c.width=w;c.height=h;f(c.getContext('2d'),w,h);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;return t};
export function createTown(scene){
  const g=new THREE.Group();scene.add(g);const S=[],flatM=toy({roughness:.9});
  // ground: plaza tiles + street
  const gt=texCanvas(1024,1024,(c,w,h)=>{c.fillStyle='#d9b98c';c.fillRect(0,0,w,h);const n=16,s=w/n;for(let i=0;i<n;i++)for(let j=0;j<n;j++){const k=hash(i*31+j*7);c.fillStyle=`hsl(${30+k*10},${42+k*10}%,${66+k*9}%)`;c.beginPath();c.roundRect(i*s+2,j*s+2,s-4,s-4,8);c.fill()}});
  gt.wrapS=gt.wrapT=THREE.RepeatWrapping;gt.repeat.set(2.2,2.2);
  const pl=new THREE.Mesh(new THREE.CircleGeometry(15.5,48),new THREE.MeshStandardMaterial({map:gt,roughness:.95}));pl.rotation.x=-Math.PI/2;pl.receiveShadow=true;g.add(pl);
  const grass=new THREE.Mesh(new THREE.CircleGeometry(150,40),new THREE.MeshStandardMaterial({color:0x86c25a,roughness:1}));grass.rotation.x=-Math.PI/2;grass.position.y=-.03;grass.receiveShadow=true;g.add(grass);
  S.push(cyl(15.9,15.9,.12,0xf3e4c6,0,-.075,0,48));
  const road=new THREE.Mesh(new THREE.PlaneGeometry(7,90),new THREE.MeshStandardMaterial({color:0x6c6877,roughness:1}));road.rotation.x=-Math.PI/2;road.position.set(0,-.012,55);road.receiveShadow=true;g.add(road);
  for(let i=0;i<14;i++)S.push(box(.3,.02,1.8,0xf5efe0,0,0,18+i*5,0));
  // houses in a ring (gap for shop at -z and road at +z)
  const wall=[0xf7a072,0xf2d06b,0x7cc6c3,0xe88a9a,0x9db4e8,0xf4e3c1,0xb8d98a,0xd7a6e0],roof=[0xb5483a,0x4c5d8a,0x8a4b2f,0x3f7f78];
  const house=(x,z,ry,i,H,Wd=6)=>{const q=[],d=5,c=wall[i%8],r=roof[i%4];q.push(box(Wd,H,d,c,0,H/2,0,.12),box(Wd+.3,.35,d+.3,0xfaf3e3,0,.17,0,.05));
    if(i%2)q.push(box(Wd+.5,.5,d+.5,r,0,H+.2,0,.12),box(Wd*.8,.5,d*.8,r,0,H+.65,0,.12),box(.7,1.2,.7,0x9a5a45,Wd*.28,H+1.2,0,.06));
    else{q.push(box(Wd*.64,.4,d+.6,r,-Wd*.27,H+.75,0,.08,[0,0,.62]),box(Wd*.64,.4,d+.6,r,Wd*.27,H+.75,0,.08,[0,0,-.62]),box(Wd*.62,1.1,d-.1,c,0,H+.35,0,.02))}
    const fl=Math.max(1,Math.floor(H/2.9));for(let f=0;f<fl;f++)for(const wx of f?[-.3,0,.3]:[-.3,.3]){const X=wx*Wd,Y=1.7+f*2.6;q.push(box(1.15,1.35,.12,0xfffaf0,X,Y,d/2+.03,.04),box(.92,1.12,.12,f%2?0x7fc4e8:0x9ad6f2,X,Y,d/2+.07,.02),box(.06,1.12,.05,0xfffaf0,X,Y,d/2+.14,0),box(1.3,.14,.36,r,X,Y-.75,d/2+.14,.03));if(hash(i*7+f+wx*9)>.45)for(let k=0;k<4;k++)q.push(sph(.13,[0xff6f7d,0xffd23c,0xffffff][k%3],X-.42+k*.28,Y-.58,d/2+.22))}
    q.push(box(1.1,2.1,.14,r,0,1.05,d/2+.05,.05),sph(.06,0xffd23c,.38,1.05,d/2+.16));
    const G=mergeGeometries(q);G.rotateY(ry);G.translate(x,0,z);S.push(G)};
  const ring=[[-9.3,-15.5,.28,0,6.2],[9.3,-15.5,-.28,1,7.4],[-16.8,-9.5,.95,2,8.6],[16.8,-9.5,-.95,3,6.2],[-20,-1,1.5,4,5.8],[20,-1,-1.5,5,8.8],[-18.6,8,1.95,6,8.2],[18.6,8,-1.95,7,5.8],[-12,17,2.6,1,6],[12,17,-2.6,2,7.6]];
  ring.forEach(([x,z,r,i,H])=>house(x,z,r,i,H));
  for(let i=0;i<16;i++){const a=i/16*6.283+.2,R=33+hash(i)*9;if(Math.abs(Math.sin(a/2-.0))<-1)continue;const x=Math.sin(a)*R,z=Math.cos(a)*R;if(z>20&&Math.abs(x)<9)continue;house(x,z,a+Math.PI,i+3,6+hash(i+5)*9,7)}
  // trees, lamps, bench, bin
  const tree=(x,z,s,k)=>{const q=[cyl(.16*s,.24*s,1.8*s,0x8a5a3a,0,.9*s,0,8)];const gr=[0x4fa84a,0x66bb4e,0x3f9a55];for(let i=0;i<4;i++)q.push(box(1.7*s-i*.25*s,.9*s,1.7*s-i*.25*s,gr[(i+k)%3],(hash(k+i)-.5)*.3,2*s+i*.62*s,(hash(k+i+3)-.5)*.3,.22*s,[0,hash(i+k)*1.5,0]));const G=mergeGeometries(q);G.translate(x,0,z);S.push(G)};
  [[-11.8,-10.6,1.15],[11.8,-10.6,1.05],[-14.2,3.6,1.1],[14.2,3.8,1.25],[-6.8,14.4,1],[6.8,14.4,1.15],[-26,14,1.8],[26,15,1.7],[-27,-12,1.9],[27,-14,1.8]].forEach((a,i)=>tree(...a,i));
  const lampG=[];const lamp=(x,z)=>{S.push(cyl(.07,.1,3.4,0x2f3a4d,x,1.7,z,8),box(.5,.12,.5,0x2f3a4d,x,3.9,z,.04),cyl(.2,.26,.1,0x2f3a4d,x,3.42,z,8));lampG.push([x,3.65,z])};
  [[-9.6,-7.4],[9.6,-7.4],[-10.8,6.6],[10.8,6.6]].forEach(a=>lamp(...a));
  const lb=new THREE.InstancedMesh(new THREE.BoxGeometry(.34,.42,.34),new THREE.MeshBasicMaterial({color:0xffe9a8}),4);lampG.forEach((p,i)=>lb.setMatrixAt(i,new THREE.Matrix4().makeTranslation(...p)));g.add(lb);
  for(const x of[-11.2,11.2])S.push(box(.6,.1,2.2,0xb5743f,x,.5,0,.03),box(.1,.6,2.2,0xb5743f,x+Math.sign(x)*.3,.85,0,.03),box(.5,.5,.12,0x2f3a4d,x,.25,.8,.02),box(.5,.5,.12,0x2f3a4d,x,.25,-.8,.02));
  S.push(cyl(.34,.28,.9,0x3b8f7a,5.2,.45,-8.8,12),cyl(.38,.38,.1,0x2f7363,5.2,.93,-8.8,12));
  // ---- the shop
  const q=[box(8.4,.3,5.4,0xf6ead2,0,.05,-14.6,.05),box(8,4.6,.4,0xe9573f,0,2.3,-16.6,.05),box(.5,3.6,4,0xe9573f,-3.75,1.8,-14.6,.05),box(.5,3.6,4,0xe9573f,3.75,1.8,-14.6,.05),box(8.4,.5,4.6,0xc23f2c,0,3.75,-14.6,.08),box(7,1.05,.9,0xfaf3e3,0,.55,-12.6,.06),box(7.3,.14,1.15,0x8a4b2f,0,1.13,-12.6,.04),box(7.02,.2,.92,0xe9573f,0,.75,-12.6,.02),
    box(7,.12,.5,0x8a4b2f,0,2.2,-16.2,.03)];
  for(let i=0;i<12;i++)q.push(cyl(.1,.12,.36,[0xe0392f,0x5fae3a,0xf7efe0,0xffc61a][i%4],-3.1+i*.56,2.45,-16.2,8));
  for(let i=0;i<10;i++)q.push(box(.8,.08,1.7,i%2?0xfaf3e3:0xe9573f,-3.6+i*.8,3.28,-11.75,.02,[.36,0,0]),cyl(.4,.4,.08,i%2?0xfaf3e3:0xe9573f,-3.6+i*.8,2.86,-10.98,12,[Math.PI/2,0,0]));
  S.push(...q);
  const sign=texCanvas(1024,256,(c,w,h)=>{c.fillStyle='#2b1622';c.beginPath();c.roundRect(4,4,w-8,h-8,46);c.fill();c.lineWidth=14;c.strokeStyle='#ffd23c';c.stroke();c.font='190px Titan One';c.textAlign='center';c.textBaseline='middle';c.fillStyle='#fff3cf';c.fillText('DÖNER',w/2,h/2+14)});
  const sg=new THREE.Mesh(new THREE.PlaneGeometry(6.4,1.6),new THREE.MeshBasicMaterial({map:sign,transparent:true}));sg.position.set(0,4.95,-12.2);g.add(sg);S.push(box(6.5,1.7,.25,0x2b1622,0,4.95,-12.36,.1));
  const sg2=texCanvas(512,200,(c,w,h)=>{c.fillStyle='#fffaf0';c.beginPath();c.roundRect(4,4,w-8,h-8,24);c.fill();c.lineWidth=10;c.strokeStyle='#e9573f';c.stroke();c.fillStyle='#2b1622';c.textAlign='center';c.font='58px Lilita One';c.fillText('HEUTE NOCH:',w/2,82);c.fillStyle='#e0392f';c.font='76px Lilita One';c.fillText('1 STÜCK',w/2,160)});
  const s2=new THREE.Mesh(new THREE.PlaneGeometry(1.7,.66),new THREE.MeshBasicMaterial({map:sg2,transparent:true}));s2.position.set(2.2,.62,-12.12);g.add(s2);
  // spit
  const spit=mesh([cyl(.02,.02,2.3,0xb9bcc6,0,0,0,8),...[...Array(9)].map((_,i)=>cyl(.2+i*.035,.17+i*.035,.17,i%2?0x9a4f28:0xb0622f,Math.sin(i*2)*.03,-.72+i*.165,Math.cos(i*2)*.03,12))],flatM,false);spit.position.set(-2.4,2.1,-14.6);g.add(spit);
  const heat=new THREE.Mesh(new THREE.PlaneGeometry(.7,1.5),new THREE.MeshBasicMaterial({color:0xff5a1f}));heat.material.color.multiplyScalar(1.6);heat.position.set(-2.4,2.1,-15.4);g.add(heat);
  // counter pedestal + döner
  S.push(cyl(.42,.5,.16,0xffd23c,0,1.27,-12.5,20),cyl(.36,.36,.05,0xffffff,0,1.37,-12.5,20));
  const d=doener();d.scale.setScalar(1.25);scene.add(d);
  const st=mesh(S,flatM,false);g.add(st);
  // laundry
  const L=new THREE.Group();g.add(L);const cl=[];const lx=-10.2,lz=-3.2;S.length=0;S.push(cyl(.05,.05,2.6,0xb5743f,lx,1.3,lz-1.6,8),cyl(.05,.05,2.6,0xb5743f,lx,1.3,lz+1.6,8),box(.02,.02,3.2,0xffffff,lx,2.5,lz,0));L.add(mesh(S,flatM,false));
  [[0xffffff,.55,.42],[0xe2a91f,.7,.62],[0xff8fa3,.5,.4]].forEach(([c,h,w],i)=>{const m=new THREE.Mesh(new THREE.BoxGeometry(.04,h,w),new THREE.MeshStandardMaterial({color:c}));m.geometry.translate(0,-h/2,0);m.position.set(lx,2.48,lz-1+i);L.add(m);cl.push(m)});
  // clouds + sky
  const cm=new THREE.MeshBasicMaterial({color:0xffffff,fog:false});const cg=[];for(let i=0;i<15;i++){const a=hash(i+3)*6.283,R=80+hash(i)*25,y=26+hash(i+8)*34;for(let k=0;k<4;k++){const b=new THREE.BoxGeometry(9+hash(i+k)*9,3.4+hash(i*k+1)*3,7);b.translate((k-1.5)*6,hash(k+i*3)*2.4,0);b.rotateY(a+Math.PI/2+1.57);b.translate(Math.sin(a)*R,y,Math.cos(a)*R);cg.push(b)}}
  const clouds=new THREE.Mesh(mergeGeometries(cg),cm);g.add(clouds);
  const skyM=new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,fog:false,uniforms:{a:{value:new THREE.Color(0x2f8fe6)},b:{value:new THREE.Color(0xc9efff)}},vertexShader:'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'varying vec3 p;uniform vec3 a,b;void main(){float h=normalize(p).y;gl_FragColor=vec4(mix(b,a,smoothstep(-.02,.65,h)),1.);}'});
  const sky=new THREE.Mesh(new THREE.SphereGeometry(140,24,16),skyM);g.add(sky);
  return {group:g,doener:d,spit,sky:skyM,clouds:cm,cloth:cl,shopHome:V(0,1.4,-12.5),update(t,wind=.15){spit.rotation.y=t*1.4;clouds.rotation.y=t*.004;cl.forEach((m,i)=>m.rotation.z=Math.sin(t*(2+wind*9)+i)*(.08+wind)+wind*1.2)}} }
export function rollator(){return mesh([cyl(.025,.025,.95,0xc3c8d4,.26,.5,-.1,8,[.12,0,0]),cyl(.025,.025,.95,0xc3c8d4,-.26,.5,-.1,8,[.12,0,0]),cyl(.025,.025,.8,0xc3c8d4,.26,.42,.22,8,[-.3,0,0]),cyl(.025,.025,.8,0xc3c8d4,-.26,.42,.22,8,[-.3,0,0]),box(.52,.05,.3,0x7a4fb5,0,.6,.06,.02),box(.46,.3,.26,0xe08bb0,0,.42,.1,.05),...[[.26,-.18],[-.26,-.18],[.26,.34],[-.26,.34]].map(([x,z])=>cyl(.08,.08,.05,0x2b2b33,x,.08,z,12,[0,0,Math.PI/2])),cyl(.035,.035,.14,0x2b2b33,.26,.99,-.2,8,[1.57,0,0]),cyl(.035,.035,.14,0x2b2b33,-.26,.99,-.2,8,[1.57,0,0])])}
export function pigeon(){const g=new THREE.Group();const b=mesh([box(.2,.18,.34,0x8c93a8,0,.22,0,.07),box(.13,.05,.2,0x6d7489,0,.24,-.22,.02),cyl(.012,.012,.14,0xf08a4b,.05,.07,0,6),cyl(.012,.012,.14,0xf08a4b,-.05,.07,0,6)]);const h=mesh([box(.14,.15,.15,0x5f8f86,0,0,0,.05),box(.04,.03,.09,0xffb13c,0,-.01,.1,.01),sph(.022,0xff7a3c,.072,.025,.03),sph(.022,0xff7a3c,-.072,.025,.03)]);h.position.set(0,.4,.16);g.add(b,h);g.userData.h=h;return g}
export function duck(){return mesh([sph(.3,0xffd23c,0,.2,0,1,.8,1.25),sph(.2,0xffd23c,0,.52,.2),box(.2,.06,.18,0xff7a1f,0,.5,.42,.03),sph(.035,0x1b1420,.1,.58,.36),sph(.035,0x1b1420,-.1,.58,.36)])}
export function bush(){return mesh([cyl(.42,.32,.5,0xc4673b,0,.25,0,12),cyl(.46,.46,.12,0xa8522c,0,.5,0,12),...[...Array(7)].map((_,i)=>box(.62,.55,.62,[0x4fa84a,0x66bb4e,0x3f9a55][i%3],Math.sin(i*2.4)*.32,.95+hash(i)*.75,Math.cos(i*2.4)*.32,.16,[hash(i)*2,i,0]))])}
export function parkbench(){return mesh([box(3.9,.12,.7,0xb5743f,0,.5,0,.03),box(3.9,.5,.1,0xb5743f,0,1.0,-.36,.03),...[-1.7,1.7].map(x=>box(.14,.5,.6,0x2f3a4d,x,.25,0,.02))])}
export function cup(c){return mesh([cyl(.085,.065,.2,0xffffff,0,0,0,12),cyl(.087,.078,.09,c,0,.01,0,12),cyl(.092,.092,.025,0xe8eef2,0,.11,0,12),cyl(.012,.012,.26,0xe0392f,.02,.22,0,6,[0,0,-.18])])}
export function bread(){return mesh([cyl(.34,.36,.1,0xe2a55a,0,0,0,18),...[...Array(9)].map((_,i)=>box(.05,.02,.02,0xfff2cf,Math.sin(i*2.4)*.2,.055,Math.cos(i*2.4)*.2,0,[0,i,0]))])}
export function dizzyStar(){const s=new THREE.Shape();for(let i=0;i<10;i++){const r=i%2?.09:.2,a=i*Math.PI/5+Math.PI/2;s[i?'lineTo':'moveTo'](r*Math.cos(a),r*Math.sin(a))}const g=new THREE.ExtrudeGeometry(s,{depth:.06,bevelEnabled:false});return mesh([(()=>{let q=col(g,0xffd23c);for(const k of Object.keys(q.attributes))if(!['position','normal','color'].includes(k))q.deleteAttribute(k);return q})()])}

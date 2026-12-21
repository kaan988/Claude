// blocky toy figures: geometry, faces, poses
import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {Track,E,V,clamp,lerp,hash,noise1} from './engine.js';
const D=Math.PI/180;
export const rim={value:new THREE.Color(.5,.6,.8)}, rimPow={value:.55};
export function toy(o={}){ // plastic + rim light
  const m=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.62,metalness:0,...o});
  m.onBeforeCompile=s=>{s.uniforms.rimC=rim;s.uniforms.rimP=rimPow;
    s.fragmentShader='uniform vec3 rimC;uniform float rimP;\n'+s.fragmentShader.replace('#include <opaque_fragment>',
    'float rf=pow(1.-clamp(dot(normalize(normal),normalize(vViewPosition)),0.,1.),3.); outgoingLight+=rimC*rf*rimP*(.45+.55*clamp(normal.y+.4,0.,1.));\n#include <opaque_fragment>')};
  return m }
const MAT=toy(), OUT=new THREE.MeshBasicMaterial({color:0x140f1c,side:THREE.BackSide});
OUT.onBeforeCompile=s=>{s.vertexShader=s.vertexShader.replace('#include <begin_vertex>','vec3 transformed=position+normalize(normal)*.017;')};
export const col=(g,c)=>{const C=new THREE.Color(c),n=g.attributes.position.count,a=new Float32Array(n*3);for(let i=0;i<n;i++)a.set([C.r,C.g,C.b],i*3);g.setAttribute('color',new THREE.BufferAttribute(a,3));return g};
const clean=g=>{let h=g.index?g.toNonIndexed():g; for(const k of Object.keys(h.attributes)) if(!['position','normal','color'].includes(k)) h.deleteAttribute(k); return h};
// box(w,h,d,color,x,y,z,r,rot)
export const box=(w,h,d,c,x=0,y=0,z=0,r=.05,rot)=>{const g=r>0?new RoundedBoxGeometry(w,h,d,2,Math.min(r,w/2.01,h/2.01,d/2.01)):new THREE.BoxGeometry(w,h,d); if(rot)g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...rot))); g.translate(x,y,z); return clean(col(g,c))};
export const cyl=(a,b,h,c,x=0,y=0,z=0,n=14,rot)=>{const g=new THREE.CylinderGeometry(a,b,h,n);if(rot)g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...rot)));g.translate(x,y,z);return clean(col(g,c))};
export const sph=(r,c,x=0,y=0,z=0,sx=1,sy=1,sz=1)=>{const g=new THREE.SphereGeometry(r,16,12);g.scale(sx,sy,sz);g.translate(x,y,z);return clean(col(g,c))};
export const mesh=(gs,m=MAT,outline=true)=>{const g=mergeGeometries(gs),o=new THREE.Mesh(g,m);o.castShadow=o.receiveShadow=true;if(outline){const l=new THREE.Mesh(g,OUT);o.add(l)}return o};

// ---------- faces
const FC={};
export function faceTex(st,eye='open',mouth='flat',brow='n'){
  const key=[st.id,eye,mouth,brow].join('|'); if(FC[key])return FC[key];
  const c=document.createElement('canvas');c.width=c.height=256;const g=c.getContext('2d');g.lineCap=g.lineJoin='round';
  const ink='#1b1420', ex=62, ey=108;
  for(const s of[-1,1]){const x=128+s*ex; g.fillStyle=ink;g.strokeStyle=ink;
    if(eye==='open'||eye==='angry'||eye==='wide'||eye==='glow'||eye==='worry'){
      const R=eye==='wide'?34:27,ry=eye==='wide'?38:33;
      g.fillStyle='#fff';g.beginPath();g.ellipse(x,ey,R,ry,0,0,7);g.fill();g.lineWidth=5;g.stroke();
      const pr=eye==='wide'?9:18; g.fillStyle=st.iris||'#4a2f22';g.beginPath();g.ellipse(x-s*4,ey+2,pr,pr*1.25,0,0,7);g.fill();
      g.fillStyle=ink;g.beginPath();g.ellipse(x-s*4,ey+3,pr*.55,pr*.75,0,0,7);g.fill();
      g.fillStyle='#fff';g.beginPath();g.arc(x-s*4-6,ey-8,pr*.36,0,7);g.fill();
      if(eye==='glow'){g.fillStyle='#eaffff';g.beginPath();g.ellipse(x,ey,R-3,ry-3,0,0,7);g.fill()}
      if(eye==='angry'){g.fillStyle=st.skin;g.beginPath();g.moveTo(x-s*44,ey-12);g.lineTo(x+s*40,ey-44);g.lineTo(x-s*44,ey-60);g.fill();g.lineWidth=9;g.beginPath();g.moveTo(x-s*30,ey-6);g.lineTo(x+s*32,ey-28);g.stroke()}
      if(st.lash){g.lineWidth=8;g.beginPath();g.moveTo(x+s*22,ey-22);g.lineTo(x+s*40,ey-34);g.stroke()}
    } else if(eye==='closed'){g.lineWidth=9;g.beginPath();g.arc(x,ey-8,24,.25*Math.PI,.75*Math.PI);g.stroke()}
    else if(eye==='happy'){g.lineWidth=10;g.beginPath();g.arc(x,ey+14,25,1.15*Math.PI,1.85*Math.PI);g.stroke()}
    else if(eye==='bored'){g.fillStyle='#fff';g.beginPath();g.ellipse(x,ey+4,27,26,0,0,7);g.fill();g.lineWidth=5;g.stroke();g.fillStyle=ink;g.beginPath();g.arc(x,ey+10,12,0,7);g.fill();g.fillStyle=st.skin;g.fillRect(x-34,ey-34,68,34);g.lineWidth=9;g.beginPath();g.moveTo(x-29,ey);g.lineTo(x+29,ey);g.stroke()}
    else if(eye==='squeeze'){g.lineWidth=10;g.beginPath();g.moveTo(x+s*22,ey-20);g.lineTo(x-s*14,ey);g.lineTo(x+s*22,ey+20);g.stroke()}
    else if(eye==='star'){g.fillStyle='#ffd23c';g.strokeStyle=ink;g.lineWidth=5;g.beginPath();for(let i=0;i<10;i++){const r=i%2?14:33,a=-Math.PI/2+i*Math.PI/5;g.lineTo(x+r*Math.cos(a),ey+r*Math.sin(a))}g.closePath();g.fill();g.stroke()}
    g.strokeStyle=st.brow||ink;g.lineWidth=12;const by=ey-(eye==='wide'?58:50);
    if(brow!=='none'&&eye!=='angry'){const k={n:0,up:-9,sad:0,mad:0,one:s>0?-16:4}[brow]||0,sl={sad:-13,mad:14}[brow]||0;g.beginPath();g.moveTo(x-22,by+k+(-s)*-sl);g.lineTo(x+22,by+k+(s)*-sl);g.stroke()}
  }
  const mx=128,my=186;g.strokeStyle=ink;g.fillStyle=ink;g.lineWidth=9;
  const open=(w,h,tg=1)=>{g.fillStyle='#5b1626';g.beginPath();g.ellipse(mx,my,w,h,0,0,7);g.fill();g.save();g.clip();if(tg){g.fillStyle='#ff7a86';g.beginPath();g.ellipse(mx,my+h*.8,w*.8,h*.6,0,0,7);g.fill()}g.fillStyle='#fff';g.fillRect(mx-w,my-h-2,w*2,h*.42);g.restore();g.lineWidth=6;g.beginPath();g.ellipse(mx,my,w,h,0,0,7);g.stroke()};
  if(mouth==='flat'){g.beginPath();g.moveTo(mx-20,my);g.lineTo(mx+20,my);g.stroke()}
  if(mouth==='smile'){g.beginPath();g.arc(mx,my-18,28,.2*Math.PI,.8*Math.PI);g.stroke()}
  if(mouth==='smirk'){g.beginPath();g.moveTo(mx-18,my+4);g.quadraticCurveTo(mx+14,my+8,mx+30,my-12);g.stroke()}
  if(mouth==='sad'){g.beginPath();g.arc(mx,my+20,24,1.2*Math.PI,1.8*Math.PI);g.stroke()}
  if(mouth==='wavy'){g.beginPath();for(let i=0;i<=24;i++)g.lineTo(mx-34+i*2.9,my+Math.sin(i*.95)*6);g.stroke()}
  if(mouth==='a')open(25,21); if(mouth==='b')open(19,9,0); if(mouth==='o')open(14,17,0); if(mouth==='shout')open(38,34);
  if(mouth==='grin'){g.fillStyle='#fff';g.beginPath();g.moveTo(mx-40,my-14);g.quadraticCurveTo(mx,my+2,mx+40,my-14);g.quadraticCurveTo(mx+28,my+26,mx,my+26);g.quadraticCurveTo(mx-28,my+26,mx-40,my-14);g.fill();g.lineWidth=6;g.stroke();g.lineWidth=3;for(const q of[-18,0,18]){g.beginPath();g.moveTo(mx+q,my-8);g.lineTo(mx+q,my+24);g.stroke()}}
  if(st.deco)st.deco(g);
  const tx=new THREE.CanvasTexture(c);tx.colorSpace=THREE.SRGBColorSpace;tx.anisotropy=4;return FC[key]=tx }

// ---------- poses (degrees). arm:[fwd,out,twist] elbow, leg:[fwd,out] knee, torso [x bend fwd, y twist, z side], head
const base={hy:0,to:[0,0,0],he:[0,0,0],aL:[0,6,0],eL:8,aR:[0,6,0],eR:8,lL:[0,3],kL:0,lR:[0,3],kR:0,w:[0,0,0]};
export const POSES={
 idle:{}, cool:{to:[-4,8,0],he:[4,-8,0],aL:[-8,32,0],eL:85,aR:[12,10,0],eR:20,lL:[2,8],lR:[-4,6],kR:6},
 stance:{hy:-.12,to:[14,-26,0],he:[-8,22,0],aL:[62,14,0],eL:70,aR:[28,22,0],eR:95,lL:[34,10],kL:40,lR:[-24,12],kR:34},
 windR:{hy:-.16,to:[10,-58,0],he:[-4,48,0],aL:[72,6,0],eL:30,aR:[-55,28,0],eR:105,lL:[36,8],kL:46,lR:[-28,12],kR:34},
 punchR:{hy:-.1,to:[20,52,0],he:[-10,-42,0],aL:[-40,24,0],eL:100,aR:[92,-6,0],eR:0,lL:[42,8],kL:44,lR:[-42,8],kR:14},
 punchL:{hy:-.1,to:[18,-52,0],he:[-8,42,0],aR:[-40,24,0],eR:100,aL:[92,-6,0],eL:0,lR:[42,8],kR:44,lL:[-42,8],kL:14},
 kickR:{hy:.02,to:[-24,30,-14],he:[14,-26,8],aL:[30,60,0],eL:40,aR:[-30,50,0],eR:40,lL:[-10,2],kL:14,lR:[98,6],kR:2},
 upper:{hy:.05,to:[-16,34,0],he:[-26,-10,0],aL:[-30,30,0],eL:60,aR:[165,4,0],eR:12,lL:[48,6],kL:80,lR:[-18,4],kR:10},
 block:{hy:-.2,to:[16,-10,0],he:[-4,6,0],aL:[82,-16,0],eL:80,aR:[88,-10,0],eR:62,lL:[36,14],kL:50,lR:[-22,14],kR:40},
 hit:{hy:-.02,to:[-32,18,8],he:[-28,10,12],aL:[48,52,0],eL:36,aR:[38,58,0],eR:30,lL:[30,8],kL:18,lR:[8,12],kR:40},
 gut:{hy:-.06,to:[52,0,0],he:[18,0,0],aL:[70,24,0],eL:20,aR:[70,24,0],eR:20,lL:[46,8],kL:22,lR:[40,8],kR:26},
 flail:{to:[-22,0,0],he:[-20,0,0],aL:[130,48,0],eL:30,aR:[120,56,0],eR:20,lL:[56,16],kL:50,lR:[24,20],kR:70},
 land:{hy:-.42,to:[34,-12,0],he:[-24,8,0],aL:[52,20,0],eL:10,aR:[-50,46,0],eR:20,lL:[84,16],kL:112,lR:[-6,12],kR:92},
 dash:{hy:-.14,to:[44,0,0],he:[-34,0,0],aL:[-62,20,0],eL:14,aR:[-66,20,0],eR:14,lL:[62,4],kL:64,lR:[-46,4],kR:28},
 thrust:{hy:-.1,to:[20,52,0],he:[-10,-42,0],aL:[-40,24,0],eL:100,aR:[92,-6,0],eR:0,lL:[46,8],kL:48,lR:[-46,8],kR:14,w:[84,0,0]},
 shield:{hy:-.22,to:[18,16,0],he:[-6,-10,0],aL:[74,-14,0],eL:60,aR:[84,-8,0],eR:14,lL:[40,14],kL:54,lR:[-36,14],kR:30,w:[80,0,0]},
 floatU:{to:[-4,0,0],he:[8,0,0],aL:[-10,26,0],eL:26,aR:[150,6,0],eR:30,lL:[24,4],kL:46,lR:[-4,4],kR:20,w:[90,0,0]},
 shoulderU:{to:[-4,12,0],he:[4,-12,0],aL:[-8,32,0],eL:88,aR:[52,12,0],eR:124,lL:[2,8],lR:[-4,6],kR:6,w:[46,0,0]},
 grind:{hy:-.16,to:[30,20,0],he:[-14,-14,0],aL:[88,-22,0],eL:30,aR:[84,-14,0],eR:34,lL:[50,12],kL:50,lR:[-44,12],kR:14,w:[20,0,0]},
 castUp:{hy:.02,to:[-8,-8,0],he:[-14,8,0],aL:[-12,30,0],eL:30,aR:[176,4,0],eR:0,lL:[10,10],kL:6,lR:[-12,10],kR:4,w:[90,0,0]},
 castWide:{hy:-.06,to:[-16,0,0],he:[-10,0,0],aL:[30,96,0],eL:14,aR:[30,96,0],eR:14,lL:[14,18],kL:20,lR:[-8,18],kR:16},
 castFwd:{hy:-.14,to:[8,30,0],he:[-4,-24,0],aL:[-26,34,0],eL:60,aR:[94,0,0],eR:0,lL:[34,10],kL:40,lR:[-32,12],kR:16},
 hamUp:{hy:.0,to:[-26,-10,0],he:[2,8,0],aL:[172,-12,0],eL:36,aR:[178,-6,0],eR:28,lL:[16,14],kL:12,lR:[-18,14],kR:14,w:[30,0,0]},
 hamDown:{hy:-.3,to:[56,6,0],he:[-30,0,0],aL:[74,-14,0],eL:6,aR:[70,-8,0],eR:4,lL:[60,16],kL:78,lR:[-30,16],kR:36,w:[-10,0,0]},
 hamSide:{hy:-.16,to:[16,-66,0],he:[-4,56,0],aL:[88,-40,0],eL:26,aR:[40,66,0],eR:30,lL:[34,14],kL:42,lR:[-24,16],kR:34,w:[0,0,0]},
 hamSwing:{hy:-.14,to:[18,64,0],he:[-6,-50,0],aL:[70,50,0],eL:30,aR:[90,-30,0],eR:8,lL:[40,12],kL:40,lR:[-36,14],kR:18},
 hamRest:{to:[-6,10,0],he:[2,-10,0],aL:[-4,26,0],eL:70,aR:[58,20,0],eR:128,lL:[4,12],lR:[-4,12],w:[42,0,0]},
 laugh:{to:[-18,0,0],he:[-24,0,0],aL:[-10,40,0],eL:96,aR:[-10,40,0],eR:96,lL:[4,14],lR:[-4,14],w:[-150,0,0]},
 stand:{w:[42,0,0]}, surf:{hy:-.28,to:[10,-34,-8],he:[-4,34,6],aL:[20,84,0],eL:16,aR:[20,92,0],eR:14,lL:[36,26],kL:50,lR:[-20,26],kR:50,w:[60,0,0]},
 puff:{hy:-.14,to:[40,0,0],he:[-22,0,0],aL:[44,10,0],eL:24,aR:[44,10,0],eR:24,lL:[24,12],kL:34,lR:[20,12],kR:32,w:[40,0,0]},
 bench:{hy:-.32,to:[-4,0,0],he:[8,0,0],aL:[34,6,0],eL:52,aR:[52,-26,0],eR:112,lL:[86,5],kL:84,lR:[86,5],kR:84},
 benchG:{hy:-.2,to:[-2,0,0],he:[8,0,0],aL:[40,4,0],eL:40,aR:[66,-34,0],eR:104,lL:[86,6],kL:84,lR:[86,6],kR:84},
 sneak:{hy:-.3,to:[30,0,0],he:[-22,0,0],aL:[70,8,0],eL:80,aR:[70,8,0],eR:80,lL:[54,8],kL:80,lR:[10,8],kR:70},
 shock:{hy:.02,to:[-14,0,0],he:[-6,0,0],aL:[150,34,0],eL:70,aR:[150,34,0],eR:70,lL:[6,14],kL:10,lR:[6,14],kR:10},
 reach:{hy:-.04,to:[26,14,0],he:[-14,-10,0],aL:[-20,14,0],eL:20,aR:[96,-4,0],eR:4,lL:[24,6],kL:24,lR:[-20,6],kR:8},
 wave:{to:[0,0,-4],he:[0,0,8],aL:[0,8,0],aR:[150,30,0],eR:30}, thumbs:{aR:[70,-4,0],eR:60,he:[0,0,6]},
 crossed:{to:[-6,0,0],he:[4,0,0],aL:[52,-26,0],eL:100,aR:[46,-26,0],eR:104,lL:[2,8],lR:[-2,8]},
 point:{to:[6,20,0],he:[0,-16,0],aL:[-10,24,0],eL:70,aR:[92,2,0],eR:0,lL:[14,8],kL:10,lR:[-14,8]},
 push:{to:[24,0,0],he:[-12,0,0],aL:[52,4,0],eL:26,aR:[52,4,0],eR:26,lL:[4,3],kL:6,lR:[-4,3],kR:6},
 halt:{to:[12,0,0],he:[-6,0,0],aL:[30,86,0],eL:10,aR:[30,86,0],eR:10,lL:[4,6],kL:6,lR:[-4,6],kR:6},
 flickL:{to:[10,20,0],he:[-4,30,0],aL:[60,60,0],eL:20,aR:[52,4,0],eR:26,lL:[4,3],lR:[-4,3]},
 flickR:{to:[10,-20,0],he:[-4,-30,0],aR:[60,60,0],eR:20,aL:[52,4,0],eL:26,lL:[4,3],lR:[-4,3]},
 eat:{to:[4,0,0],he:[6,0,0],aL:[84,-16,0],eL:86,aR:[84,-16,0],eR:86}, hold:{aL:[64,-10,0],eL:66,aR:[64,-10,0],eR:66},
 sit:{hy:-.5,to:[-8,0,0],aL:[10,40,0],eL:20,aR:[10,40,0],eR:20,lL:[88,10],kL:20,lR:[88,10],kR:20},
 lie:{to:[-4,0,0],he:[-10,0,0],aL:[10,70,0],eL:10,aR:[170,40,0],eR:20,lL:[10,16],kL:20,lR:[-4,14]}
};
const KEYS=['hy','to','he','aL','eL','aR','eR','lL','kL','lR','kR','w'];
const flat=p=>{const q={...base,...(typeof p==='string'?POSES[p]:p)};return KEYS.flatMap(k=>q[k])};

export class Fig{
  constructor(scene,o){
    this.o=o;this.id=o.id;const s=o.s||1;this.g=new THREE.Group();scene.add(this.g);this.spin=new THREE.Group();this.g.add(this.spin);this.body=new THREE.Group();this.spin.add(this.body);this.body.scale.setScalar(s);this.s=s;
    const L=o.leg||.74,T=o.torso||.76,bw=o.bw||.86,bd=o.bd||.46,aw=o.aw||.29,lw=o.lw||.36; Object.assign(this,{L,T});
    const G=(par,x,y,z)=>{const g=new THREE.Group();g.position.set(x,y,z);par.add(g);return g};
    this.hip=G(this.body,0,L,0);this.tor=G(this.hip,0,0,0);this.neck=G(this.tor,0,T,0);
    const c=o.c; this.m={};
    this.m.tor=mesh([box(bw,T,bd,c.top,0,T/2,0,.09),box(bw*.98,.14,bd*1.02,c.belt||c.leg,0,.06,0,.05),...(o.torDeco?o.torDeco(T,bw,bd):[])]);this.tor.add(this.m.tor);
    const hs=o.head||.62;this.hs=hs;this.m.head=mesh([box(hs*1.06,hs,hs*.98,c.skin,0,hs/2+.03,0,.16),...(o.headDeco?o.headDeco(hs):[])]);this.neck.add(this.m.head);
    if(!o.noFace){const fg=new THREE.PlaneGeometry(hs*.94,hs*.94,6,1);const p=fg.attributes.position;for(let i=0;i<p.count;i++){const x=p.getX(i)/(hs*.47);p.setZ(i,-.035*x*x*x*x)}
      this.faceM=new THREE.MeshStandardMaterial({transparent:true,roughness:.7,polygonOffset:true,polygonOffsetFactor:-2});this.face=new THREE.Mesh(fg,this.faceM);this.face.position.set(0,hs/2+.03,hs*.49+.012);this.neck.add(this.face)}
    const ua=T*.5,fa=T*.52;this.fa=fa;
    for(const [k,sx] of [['L',1],['R',-1]]){
      const sh=G(this.tor,sx*(bw/2+aw/2+.015),T-.13,0);const el=G(sh,0,-ua+.02,0);const ha=G(el,0,-fa+.02,0);
      sh.add(mesh([box(aw,ua+.2,aw*1.08,c.sleeve||c.top,0,-ua/2+.05,0,.1),...(o.shDeco?o.shDeco(sx):[])]));
      el.add(mesh([box(aw*.97,fa+.08,aw*1.04,c.fore||c.sleeve||c.top,0,-fa/2+.06,0,.09),box(aw*1.02,.2,aw*1.1,c.hand||c.skin,0,-fa+.02,0,.09)]));
      const hp=G(this.hip,sx*(bw/4+.005),.02,0);const kn=G(hp,0,-L*.48,0);
      hp.add(mesh([box(lw,L*.6,lw*1.05,c.leg,0,-L*.24,0,.08)]));kn.add(mesh([box(lw*.96,L*.5,lw,c.shin||c.leg,0,-L*.2,0,.07),box(lw*1.08,.2,lw*1.42,c.shoe,0,-L*.52+.1,.06,.08)]));
      this['sh'+k]=sh;this['el'+k]=el;this['ha'+k]=ha;this['hp'+k]=hp;this['kn'+k]=kn }
    this.P=new Track(flat('idle'));this.X=new Track([0,-50,0]);this.Y=new Track([0]);this.R=new Track([0,0,0]);this.S=new Track([1,1]);this.W=new Track([0]);this.F=[{t:-1e9,eye:'open',mouth:'flat',brow:'n'}];
    this.talk=[];this.idle=o.idle??1 }
  pose(t,p,d=.18,e=E.expo){this.P.key(t,flat(p),d,e);return this}
  pos(t,x,y,z,d=0,e=E.io,arc=0){this.X.key(t,[x,y,z],d,e,arc);return this}
  yaw(t,deg,d=0,e=E.out3){this.Y.key(t,[deg],d,e);return this}
  rot(t,x,y,z,d=0,e=E.lin){this.R.key(t,[x,y,z],d,e);return this}   // whole-body tumble about its centre
  sq(t,xz,y,d=.1,e=E.out3){this.S.key(t,[xz,y],d,e);return this}
  walk(t,a,d=.2){this.W.key(t,[a],d,E.lin);return this}
  faceAt(t,eye,mouth,brow='n'){this.F.push({t,eye,mouth,brow});this.F.sort((a,b)=>a.t-b.t);return this}
  hide(t){return this.pos(t,0,-50,0)}
  at(t){const a=this.X.at(t);return V(a[0],a[1],a[2])}
  chest(t){return this.at(t).add(V(0,(this.L+this.T*.6)*this.s,0))}
  update(t){
    const x=this.X.at(t);this.g.visible=x[1]>-20;if(!this.g.visible)return;
    const y=this.Y.at(t)[0],r=this.R.at(t),s=this.S.at(t),w=this.W.at(t)[0],a=this.P.at(t),hs=hash(this.id.length*7.7+this.id.charCodeAt(0));
    this.g.position.set(...x);this.g.rotation.y=y*D;const cy=(this.L+.35)*this.s;this.spin.position.y=cy;this.spin.rotation.set(r[0]*D,r[1]*D,r[2]*D);this.body.position.y=-cy;this.g.scale.set(s[0],s[1],s[0]);
    const br=Math.sin(t*2.6+hs*6)*this.idle, dr=noise1(t*1.3,hs*9)*this.idle;
    let i=0;const hy=a[i++],to=a.slice(i,i+=3),he=a.slice(i,i+=3),aL=a.slice(i,i+=3),eL=a[i++],aR=a.slice(i,i+=3),eR=a[i++],lL=a.slice(i,i+=2),kL=a[i++],lR=a.slice(i,i+=2),kR=a[i++],wp=a.slice(i,i+=3);
    const ph=t*(this.o.gait||10)+hs*6,sw=Math.sin(ph)*w,cw=Math.cos(ph)*w;
    this.hip.position.y=this.L+hy+Math.abs(cw)*.05;this.hip.rotation.y=sw*.12;
    this.tor.rotation.set((to[0]+br*1.1)*D,(to[1]+dr*1.5)*D-sw*.18,to[2]*D);this.neck.rotation.set((he[0]-br*1.2)*D,(he[1]+dr*3)*D,(he[2]+dr*1.5)*D);
    this.shL.rotation.set(-(aL[0]+br)*D+sw*.6,aL[2]*D,(aL[1]+br*1.5)*D);this.shR.rotation.set(-(aR[0]+br)*D-sw*.6,-aR[2]*D,-(aR[1]+br*1.5)*D);
    this.elL.rotation.x=-eL*D-w*.3;this.elR.rotation.x=-eR*D-w*.3;
    this.hpL.rotation.set(-lL[0]*D-sw*.75,0,lL[1]*D);this.hpR.rotation.set(-lR[0]*D+sw*.75,0,-lR[1]*D);
    this.knL.rotation.x=kL*D+Math.max(0,-cw)*.9;this.knR.rotation.x=kR*D+Math.max(0,cw)*.9;
    if(this.weapon)this.weapon.rotation.set((wp[0]+(this.wbase||0))*D,wp[1]*D,wp[2]*D);
    if(this.faceM){let f=this.F[0];for(const k of this.F)if(k.t<=t)f=k;let eye=f.eye,m=f.mouth;
      if(['open','bored','worry'].includes(eye)){const q=(t+hs*5)%3.4;if(q<.11)eye='closed'}
      for(const [a0,b0] of this.talk)if(t>=a0&&t<b0){const n=Math.floor(t*11);m=f.loud?'shout':['a','b','a','o','b'][Math.floor(hash(n+hs*50)*5)]}
      const st={id:this.id,skin:'#'+new THREE.Color(this.o.c.skin).getHexString(),...this.o.face};const tx=faceTex(st,eye,m,f.brow);if(this.faceM.map!==tx){this.faceM.map=tx;this.faceM.needsUpdate=true}}
    if(this.o.tick)this.o.tick(this,t);
    this.g.updateMatrixWorld(true);
  }
  wp(name,off){const v=off?off.clone():V();return this[name].localToWorld(v)}
}

// ---------- cast
export function umbrella(){
  const g=new THREE.Group();g.add(mesh([cyl(.028,.028,1.5,0xf4f1e6,0,.35,0,8),cyl(.05,.05,.24,0x3a2b52,0,-.38,0,8),cyl(.012,.03,.16,0xfff3c0,0,1.17,0,8)]));
  const N=8,R=1.05,pts=[],cl=[],A=new THREE.Color(0xffc61a),B=new THREE.Color(0xfff2c4);
  // canopy: open / closed shapes morph by rebuilding vertices
  const rings=5,geo=new THREE.BufferGeometry(),n=N*2*rings*6,P=new Float32Array(n*3),C=new Float32Array(n*3);geo.setAttribute('position',new THREE.BufferAttribute(P,3));geo.setAttribute('color',new THREE.BufferAttribute(C,3));
  const can=new THREE.Mesh(geo,toy({side:THREE.DoubleSide,roughness:.45}));can.castShadow=true;can.frustumCulled=false;g.add(can);
  let last=-1;g.userData.set=o=>{o=clamp(o,0,1.15);if(Math.abs(o-last)<.004)return;last=o;let k=0;
    const pt=(a,q)=>{const seam=Math.abs(((a*N/(2*Math.PI))%1+1)%1-.5)*2;const th=lerp(.02,1.28,Math.min(o,1))*q;const ro=R*Math.sin(th)*(1-(1-seam)*.07*q)*Math.max(.35,Math.min(1.05,o+.3)),rc=(.035+.075*Math.sin(q*2.6))*(1+(seam-.5)*.5);const yo=1.08-R*.62*(1-Math.cos(th))*1.15+(o>1?(o-1)*2.2*q:0),yc=1.08-q*.98;const f=clamp(o);return[lerp(rc,ro,f)*Math.cos(a),lerp(yc,yo,f),lerp(rc,ro,f)*Math.sin(a)]};
    for(let i=0;i<N*2;i++)for(let j=0;j<rings;j++){const a0=i*Math.PI/N,a1=(i+1)*Math.PI/N,q0=j/rings,q1=(j+1)/rings,c=(i>>1)%2?A:B;for(const [a,q] of [[a0,q0],[a1,q1],[a0,q1],[a0,q0],[a1,q0],[a1,q1]]){P.set(pt(a,q),k*3);C.set([c.r,c.g,c.b],k*3);k++}}
    geo.attributes.position.needsUpdate=geo.attributes.color.needsUpdate=true;geo.computeVertexNormals()};
  g.userData.set(0);return g }
export const hot={value:1};
export function hammer(){
  const g=new THREE.Group();g.add(mesh([cyl(.06,.06,2.1,0x4a2f22,0,.55,0,10),cyl(.075,.075,.18,0xc98a2b,0,-.45,0,10),cyl(.08,.08,.2,0xc98a2b,0,1.12,0,10),box(1.12,.6,.62,0x2c2830,0,1.55,0,.08),box(.16,.7,.72,0xc98a2b,.34,1.55,0,.05),box(.16,.7,.72,0xc98a2b,-.34,1.55,0,.05)]));
  const m=new THREE.MeshBasicMaterial({color:0xff6a1a,toneMapped:false});const a=new THREE.Mesh(new RoundedBoxGeometry(.1,.52,.54,2,.04),m),b=a.clone();a.position.set(.59,1.55,0);b.position.set(-.59,1.55,0);
  const s=new THREE.Mesh(new THREE.BoxGeometry(.36,.09,.64),m);s.position.set(0,1.55,0);g.add(a,b,s);g.userData.m=m;return g }
export function doener(){ // the holy one: flatbread pocket, stuffed, wrapped in paper
  const ex=(pts,d,c,z,rx=0)=>{const s=new THREE.Shape();pts.forEach((p,i)=>s[i?'lineTo':'moveTo'](p[0],p[1]));s.closePath();const g=new THREE.ExtrudeGeometry(s,{depth:d,bevelEnabled:true,bevelSize:.016,bevelThickness:.018,bevelSegments:3});g.translate(0,0,-d/2);g.rotateX(rx);g.translate(0,0,z);return clean(col(g,c))};
  const side=(y)=>.115+.17*Math.pow(clamp(y/.3),.7), pocket=(top,bulge)=>{const p=[];for(let k=0;k<=8;k++)p.push([-side(top*(1-k/8)),top*(1-k/8)]);for(let k=0;k<=8;k++)p.push([side(top*k/8),top*k/8]);for(let k=1;k<12;k++){const x=1-2*k/12;p.push([side(top)*x,top+bulge*Math.sqrt(1-x*x)])}return p};
  const bread=[ex(pocket(.3,.17),.05,0xe2a254,-.085,-.1),ex(pocket(.235,.03),.05,0xeab066,.09,.1)];
  const zig=[];const pt=.15;zig.push([-side(0)-.02,-.012],[side(0)+.02,-.012]);for(let k=0;k<=10;k++){const x=1-2*k/10;zig.push([(side(pt)+.022)*x,pt+(k%2?.032:0)])}
  bread.push(ex(zig,.25,0xfbf7ee,.004),...[.035,.085].map(y=>box(2*side(y)+.055,.022,.292,0xe0392f,0,y,.004,.004)));
  for(let i=0;i<20;i++){const x=(hash(i)-.5)*.42,y=.33+hash(i+40)*.1;if(y-.3>.15*Math.sqrt(Math.max(0,1-(x/.27)**2)))continue;bread.push(box(.02,.011,.008,0xfff2cf,x,y,-.052+(y-.3)*-.1,0,[0,0,hash(i)*3]))}
  const F=[],C_=[0x7a3b1e,0x5fae3a,0x9a5228,0xe0392f,0x6d3218,0x8a4a26,0x73c24a,0x9a5228,0x9a3f8f];
  for(let i=0;i<52;i++){const x=(hash(i)-.5)*.5,h=.13*(1-(x/.29)**2);F.push(box(.1+hash(i+3)*.05,.028,.05+hash(i+5)*.03,C_[i%9],x,.22+hash(i+11)*(.03+h),(hash(i+7)-.42)*.13,.01,[hash(i)*1.6,hash(i+2)*3,hash(i+9)*1.2-.6]))}
  for(let i=0;i<4;i++)F.push(cyl(.058,.058,.018,0xe0392f,(i-1.5)*.125,.268+.02*(i%2),.075,14,[1.1,0,(i-1.5)*.3]));
  for(let i=0;i<7;i++)F.push(sph(.026,0xfffaf0,(i-3)*.062,.292+.045*Math.sin(i*2.1)+.02,.055+hash(i)*.03,1.5,.55,1));
  const g=new THREE.Group();g.add(mesh(bread),mesh(F,MAT,false));g.rotation.z=.12;const o=new THREE.Group();o.add(g);return o }

export function cast(scene){
  const C={};
  C.ben=new Fig(scene,{id:'ben',c:{skin:0xf2c39a,top:0xe2a91f,leg:0x3d5a86,shoe:0xf3efe6,belt:0xc08c12},face:{iris:'#5b3a22',brow:'#4a2c1a'},
    torDeco:(T,w,d)=>[box(.34,.2,.05,0xc08c12,0,.26,d/2,.03),box(.5,.14,.3,0xc89416,0,T-.02,-.06,.06),box(.62,.6,.26,0x3f8f55,0,T*.52,-d/2-.12,.09),box(.4,.24,.1,0x2f7343,0,T*.36,-d/2-.27,.04),cyl(.015,.015,.22,0xffffff,.1,T-.16,d/2+.01,6),cyl(.015,.015,.22,0xffffff,-.1,T-.16,d/2+.01,6)],
    headDeco:h=>[box(h*1.14,.2,h*1.06,0x5a3620,0,h+.02,-.03,.08),box(h*1.14,h*.62,.16,0x5a3620,0,h*.66,-h*.47,.07),box(.3,.16,.18,0x6b4328,-.12,h+.03,h*.45,.06,[.3,0,.3]),box(.26,.15,.18,0x5a3620,.16,h+.05,h*.44,.06,[.3,0,-.35]),box(.1,.26,.1,0x6b4328,.05,h+.19,-.05,.04,[0,0,.4])]});
  C.mira=new Fig(scene,{id:'mira',s:1.0,aw:.25,bw:.74,bd:.42,lw:.31,leg:.82,c:{skin:0xd9a074,top:0x14b8ab,sleeve:0x12a89c,fore:0x14b8ab,leg:0x23304d,shin:0xffc61a,shoe:0xf0b20a,belt:0x0d857c},face:{iris:'#0fa99b',lash:1,brow:'#15121c'},
    torDeco:(T,w,d)=>[box(w*1.06,.32,d*1.12,0x14b8ab,0,-.03,0,.07),box(.07,T*.9,.03,0xf6fbf9,0,T*.5,d/2+.01,.01),...[.18,.38,.58].map(y=>cyl(.035,.035,.03,0xffc61a,.1,y,d/2+.02,10,[Math.PI/2,0,0])),box(.62,.22,.34,0x0f9489,0,T+.0,-.16,.1),box(w*1.03,.05,d*1.04,0xeafffb,0,.2,0,.02)],
    headDeco:h=>[box(h*1.18,.24,h*1.12,0x17131f,0,h+.0,-.02,.1),box(h*1.16,h*.86,.24,0x17131f,0,h*.58,-h*.42,.1),box(.13,h*.74,h*.66,0x17131f,h*.55,h*.56,-.04,.06),box(.13,h*.74,h*.66,0x17131f,-h*.55,h*.56,-.04,.06),box(h*.6,.17,.12,0x17131f,-.14,h*.94,h*.5,.05,[0,0,.12]),box(.13,.3,.1,0x19d3c5,.22,h*.86,h*.52,.04,[0,0,-.2])]});
  const u=umbrella();C.mira.haR.add(u);C.mira.weapon=u;C.mira.wbase=90;u.position.set(0,-.02,.0);C.mira.umb=u;C.mira.U=new Track([0]);
  C.glut=new Fig(scene,{id:'glut',s:1.18,noFace:true,bw:1.22,bd:.7,aw:.42,lw:.44,leg:.66,torso:.98,head:.6,c:{skin:0x3a3540,top:0x34303a,sleeve:0x3e3944,fore:0x7a4a26,hand:0x5e371b,leg:0x2a2630,shoe:0x19161c,belt:0xc98a2b},
    torDeco:(T,w,d)=>[box(w*.72,T*.82,.08,0x8a5429,0,T*.42,d/2+.02,.04),box(w*.66,.5,.07,0x7a4a26,0,-.18,d/2+.02,.04),box(.1,T*.5,.07,0x5e371b,.3,T*.86,d/2+.0,.03),box(.1,T*.5,.07,0x5e371b,-.3,T*.86,d/2,.03),box(.2,.2,.06,0xc98a2b,0,.1,d/2+.07,.03),cyl(.12,.15,.62,0x4a444f,.36,T+.12,-.3,10),cyl(.12,.15,.62,0x4a444f,-.36,T+.12,-.3,10),cyl(.145,.145,.09,0xc98a2b,.36,T+.4,-.3,10),cyl(.145,.145,.09,0xc98a2b,-.36,T+.4,-.3,10)],
    shDeco:sx=>[box(.56,.3,.56,0x57505e,sx*.05,.1,0,.1),box(.5,.07,.6,0xc98a2b,sx*.05,-.04,0,.03)],
    headDeco:h=>[box(h*1.2,h*1.1,.22,0x5a5561,0,h*.5,h*.46,.08),box(h*1.16,.3,h*.9,0x4b4652,0,h*.98,.0,.1),box(h*.98,.05,.05,0xc98a2b,0,h*.92,h*.68,.02),cyl(.07,.07,h*1.4,0xc98a2b,0,h*.62,.1,10,[0,0,Math.PI/2]),box(.34,.3,.16,0x46414c,0,h*.12,h*.56,.05),...[-.09,0,.09].map(x=>box(.03,.16,.03,0x1b181f,x,h*.12,h*.7,.01))]});
  {const m=new THREE.MeshBasicMaterial({color:0xff6a1a,toneMapped:false});const sl=new THREE.Mesh(new RoundedBoxGeometry(.52,.12,.05,2,.02),m);sl.position.set(0,.4,.41);C.glut.neck.add(sl);C.glut.slit=m;C.glut.slitMesh=sl;
   const core=new THREE.Mesh(new THREE.CircleGeometry(.09,12),m);core.rotation.x=-Math.PI/2;for(const sx of[-1,1]){const q=core.clone();q.position.set(sx*.36,1.44,-.3);C.glut.tor.add(q)}
   const h=hammer();C.glut.haR.add(h);C.glut.weapon=h;C.glut.wbase=90;C.glut.ham=h;C.glut.H=new Track([1.2])}
  C.oma=new Fig(scene,{id:'oma',s:.72,c:{skin:0xf0c8a8,top:0xb79ae0,leg:0x7a6a9a,shin:0xf0c8a8,shoe:0xa0522d,belt:0xa488d0},face:{iris:'#4b6a8a',brow:'#b9b4c4',deco:g=>{g.strokeStyle='#c9872b';g.lineWidth=7;for(const s of[-1,1]){g.beginPath();g.arc(128+s*62,110,44,0,7);g.stroke()}g.beginPath();g.moveTo(110,106);g.quadraticCurveTo(128,96,146,106);g.stroke();g.strokeStyle='rgba(120,70,60,.45)';g.lineWidth=4;for(const s of[-1,1]){g.beginPath();g.moveTo(128+s*52,176);g.quadraticCurveTo(128+s*64,188,128+s*56,204);g.stroke()}}},gait:8,
    torDeco:(T,w,d)=>[box(w*1.08,.42,d*1.14,0x8d78b8,0,-.1,0,.08),box(.3,T*.72,.05,0xf6efe2,0,T*.56,d/2,.03),...[.3,.46].map(y=>cyl(.03,.03,.03,0xffffff,.2,y,d/2+.02,8,[Math.PI/2,0,0]))],
    headDeco:h=>[box(h*1.14,.24,h*1.08,0xc9c6d2,0,h-.0,-.03,.11),box(h*1.14,h*.6,.2,0xc9c6d2,0,h*.66,-h*.44,.09),sph(.2,0xd6d3de,0,h+.2,-.14),box(.12,.3,.3,0xc9c6d2,h*.54,h*.7,.02,.05),box(.12,.3,.3,0xc9c6d2,-h*.54,h*.7,.02,.05)]});
  C.kemal=new Fig(scene,{id:'kemal',c:{skin:0xd9a477,top:0xf5f2ea,leg:0x2f2f3a,shoe:0x222226,belt:0xd23b33},face:{iris:'#3a2415',brow:'#241710',deco:g=>{g.fillStyle='#241710';g.beginPath();g.moveTo(128,152);g.quadraticCurveTo(100,146,78,170);g.quadraticCurveTo(104,176,128,164);g.quadraticCurveTo(152,176,178,170);g.quadraticCurveTo(156,146,128,152);g.fill()}},
    torDeco:(T,w,d)=>[box(w*.8,T*.95,.05,0xd23b33,0,T*.36,d/2+.01,.03)],headDeco:h=>[box(h*1.12,.16,h*1.05,0x241710,0,h-.02,-.04,.07),box(h*1.1,h*.5,.14,0x241710,0,h*.68,-h*.46,.05),box(h*1.05,.2,h*1.0,0xf5f2ea,0,h+.13,-.02,.09)]});
  C.npc=[];const pal=[[0xe0564b,0x35506b,0xffd9b8,0x2b1b12],[0x5b8def,0x6b4b3a,0xc98d62,0x1a1410],[0x9ccf5a,0x444a66,0xf4c9a4,0xd8a13a],[0xf08bb4,0x3c3f58,0x8d5a3b,0x18110d],[0x8f78e0,0x2f4a3f,0xf0c39c,0x8a3f22],[0xf2f0ea,0x9a3b3b,0xe3b088,0x3c2a20]];
  pal.forEach((p,i)=>{C.npc.push(new Fig(scene,{id:'npc'+i,s:.92+hash(i)*.12,c:{skin:p[2],top:p[0],leg:p[1],shoe:0x33303a},face:{brow:'#'+new THREE.Color(p[3]).getHexString()},gait:11,
    headDeco:h=>i%3===0?[box(h*1.12,.2,h*1.05,p[3],0,h,-.03,.08),box(h*1.1,h*.9,.18,p[3],0,h*.5,-h*.45,.08)]:i%3===1?[box(h*1.12,.18,h*1.06,0xd8433a,0,h+.02,-.02,.08),box(h*.8,.06,.3,0xb93028,0,h*.93,h*.6,.02)]:[box(h*1.12,.18,h*1.05,p[3],0,h,-.03,.08),box(.14,.26,.6,p[3],0,h+.16,-.04,.05)]}))});
  return C }

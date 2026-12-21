// timeline + choreography. Everything is registered once, then evaluated as a pure function of time.
import * as THREE from 'three';
import {V,E,lerp,seg,clamp,hash,noise1,Track} from './engine.js';
export function build({C,LN,POSES}){
  const {ben,mira,glut,oma,kemal,npc}=C;
  const S={lines:[],sfx:[],shots:[],fx:[],shakes:[],flashes:[],impacts:[],radials:[],speed:[],cards:[],words:[],splash:[],music:[],sky:new Track([0]),rain:new Track([0]),wind:new Track([.1]),storm:new Track([0]),forge:new Track([0]),don:new Track([0,1.42,-12.5]),
    roll:new Track([0,-50,0]),pig:new Track([0,-50,0]),bush:new Track([0,-50,0]),lava:[1e9,1e9],heat:new Track([0]),bbloom:new Track([.5]),sat:new Track([1.1]),stat:null,oma:null,marks:{}};
  S.POSES=POSES;const L=id=>LN[id].dur;
  const say=(id,t,o={})=>{const l=LN[id];S.lines.push({id,t,...o});const f={n:ben,m:mira,g:glut,o:oma,k:kemal}[id[0]];if(id[0]!=='n'||o.onscreen){const w=l.words;for(const q of w)f.talk.push([t+q.t0,t+q.t1+.03])}return t+l.dur};
  const sfx=(name,t,o={})=>S.sfx.push({name,t:+t.toFixed(3),...o});
  const shot=(t,f)=>S.shots.push({t,f});
  const shotW=(t,k,f)=>S.shots.push({t,f:wide(k,f)});
  const cam=(p,l,f=45,roll=0)=>({p:V(...p),l:V(...l),f,roll});
  const mix=(a,b,u)=>({p:a.p.clone().lerp(b.p,u),l:a.l.clone().lerp(b.l,u),f:lerp(a.f,b.f,u),roll:lerp(a.roll,b.roll,u)});
  const move=(t0,d,a,b,e=E.io)=>shot(t0,t=>mix(a,b,e(clamp((t-t0)/d))));
  const fx=(t0,d,f)=>S.fx.push({t0,t1:t0+d,f});
  const shake=(t,a=.25,d=.5)=>S.shakes.push({t,a,d});
  const flash=(t,c='#ffffff',a=.8,d=.25)=>S.flashes.push({t,c:new THREE.Color(c),a,d});
  const impact=(t,n=2,c0='#0b0612',c1='#ffffff')=>S.impacts.push({t,d:n/30-.004,c0:new THREE.Color(c0),c1:new THREE.Color(c1)});
  const radial=(t,a=.25,d=.4)=>S.radials.push({t,a,d});
  const lines=(t0,t1,a=.7,c='#ffffff')=>S.speed.push({t0,t1,a,c:new THREE.Color(c)});
  const word=(t,txt,x,y,o={})=>S.words.push({t,txt,x,y,d:.75,s:130,c:'#ffd23c',r:-.12,...o});
  const wide=(k,f)=>q=>{const c=f(q);c.p.sub(c.l).multiplyScalar(k).add(c.l);if(c.p.y<.35)c.p.y=.35;return c};
  const TE=0x19d3c5,YE=0xffd23c,EM=0xff5a1f,GO=0xffb13c;
  let sd=1;const seed=()=>sd++*13.7;
  // generic hit package
  const hit=(t,p,o={})=>{const b=o.big||0,c=o.c||0xffffff,c2=o.c2||GO,s1=seed(),s2=seed();
    sfx(o.s||['punch_s','punch_m','punch_l'][b],t,{seed:Math.round(s1),pan:o.pan||0});shake(t,[.1,.22,.5][b],[.25,.4,.8][b]);if(b)impact(t,b>1?3:2,o.i0,o.i1);if(b)radial(t,[.0,.12,.3][b],.35);
    fx(t,.16,u=>S.f.impact({p,u,color:c2,size:[1.1,1.9,3.2][b],seed:s1}));fx(t,.45,u=>S.f.burst({p,u,seed:s2,color:c,color2:c2,n:[12,22,40][b],speed:[7,11,16][b],size:[.05,.07,.1][b],gravity:12}));
    if(b)fx(t,.4,u=>S.f.shockwave({p,normal:o.n||V(0,1,0),u,radius:[0,3.5,7][b],color:c,thickness:.3}))};
  const boom=(t,p,r=6,c=GO,o={})=>{const a=seed(),b=seed(),d=seed();fx(t,.7,u=>S.f.shockwave({p:p.clone().setY(.08),normal:V(0,1,0),u,radius:r*1.6,color:c,thickness:.5}));fx(t,1.5,u=>S.f.debris({p,u,seed:a,n:22,speed:9,size:.32,color:o.dc||0xd9b98c,floorY:0}));fx(t,1.4,u=>S.f.dust({p,u,seed:b,n:12,radius:r*.62,color:o.du||0xf1dfc2,size:.42,opacity:.62}));fx(t,.6,u=>S.f.burst({p,u,seed:d,color:0xffffff,color2:c,n:36,speed:15,size:.1,gravity:14}));shake(t,o.sh||.6,.9)};
  const dashFx=(f,t0,d,c)=>{sfx('dash',t0,{seed:Math.round(seed())});fx(t0,d+.22,(u,t)=>{const pts=[];for(let i=0;i<9;i++)pts.push(f.chest(clamp(t-.18+i*.0225,t0,t0+d)));S.f.trail({points:pts,color:c,width:.55,opacity:clamp((t0+d+.22-t)/.22)})});const s=seed(),p=f.at(t0);fx(t0,.6,u=>S.f.dust({p,u,seed:s,n:5,radius:1.1,color:0xf1dfc2,size:.26,opacity:.6}))};
  const weaponTrail=(f,t0,d,c,off)=>fx(t0,d,(u,t)=>{const pts=[];for(let i=0;i<8;i++){const q=t-.13*(1-i/7);f.update(q);pts.push(f.weapon.localToWorld(off.clone()))}f.update(t);S.f.trail({points:pts,color:c,width:.6,opacity:.9*(1-u*u)})});
  const umb=(t,v,d=.14,e=E.back)=>mira.U.key(t,[v],d,e);
  const SH=V(0,1.42,-12.5);

  // ============ 1 HOOK: the döner
  
  S.marks.town=0;npc.forEach((n,i)=>{n.pos(0,[-3,-1.7,2,3.3,-4.4,4.6][i],0,-9.6+[0,.9,.6,-.2,.8,.7][i]).yaw(0,180+[-14,-4,8,14,-20,22][i]).pose(0,['shock','reach','shock','reach','crossed','shock'][i]).faceAt(0,'star','a')});
  kemal.pos(0,1.75,.25,-14.4).yaw(0,-8).pose(0,'crossed').faceAt(0,'open','smile','up');
  const t_1=say('n1',.35);const s2=t_1+.12;
  shot(0,q=>{const u=E.io(seg(q,-.1,1.35)),v=seg(q,1.2,s2);const A=cam([9,17,24],[0,2,-6],62,.12),B=cam([.0,2.35,-8.3],[0,1.75,-12.5],42);const c=mix(A,B,u);c.p.z-=v*1.9;c.p.y-=v*.35;c.f-=v*4;return c});
  sfx('whoosh_l',0);sfx('angel',.95);sfx('ding',1.3,{gain:-4});fx(0,s2,(u,q)=>S.f.godrays({p:V(0,1.3,-12.5),t:q,color:0xffe08a,height:5,radius:1.25,opacity:seg(q,.7,1.5)*.8}));
  // ============ 2 everybody fights
  const a_1=s2;const t_2=say('n2',a_1+.05);const s3=Math.max(t_2+.35,a_1+3.1);
  npc.forEach((n,i)=>{n.pos(a_1,Math.sin(i*1.05)*1.3,.1,Math.cos(i*1.05)*1.1).yaw(a_1,i*60).faceAt(a_1,'angry','shout');for(let k=0;k<14;k++)n.pose(a_1+k*.21+i*.03,['punchR','windR','punchL','flail','kickR','hit'][(i+k)%6],.16);for(let k=0;k<7;k++)n.pos(a_1+.1+k*.42,Math.sin(i*1.05+k*2.1)*(.7+hash(i+k)*.8),hash(i*3+k)*.5,Math.cos(i*1.05+k*2.1)*(.7+hash(k*i)*.7),.3,E.io,.5)});
  shot(a_1,q=>{const u=q-a_1;return cam([Math.sin(.4+u*.25)*7.4,1.5+u*.15,Math.cos(.4+u*.25)*7.4],[0,1.25,0],50,.04*Math.sin(u*7))});
  for(let k=0;k<9;k++){const p=V((hash(k)-.5)*2,.6+hash(k+4)*.8,(hash(k+8)-.5)*2),s=seed();fx(a_1+k*.3-.2,.95,u=>S.f.dust({p,u:.12+u*.88,seed:s,n:6,radius:1.5,color:0xf6ead6,size:.42,opacity:.75}))}
  for(let k=0;k<8;k++){const p=V((hash(k+20)-.5)*2.6,.8+hash(k+24)*1.3,1+hash(k)*.8),s=seed();fx(a_1+.12+k*.33,.16,u=>S.f.impact({p,u,color:[YE,EM,TE][k%3],size:1.3,seed:s}));sfx(k%3?'punch_s':'punch_m',a_1+.12+k*.33,{seed:k,gain:-3,pan:(k%3-1)*.4});shake(a_1+.12+k*.33,.07,.2)}
  word(a_1+.35,'ZACK!',260,560,{r:-.2,c:'#ffd23c'});word(a_1+1.05,'KLONG!',800,470,{r:.16,c:'#19d3c5',s:115});word(a_1+1.7,'AUA!',300,430,{r:-.1,c:'#ff7a4a',s:120});
  // one gets launched, one flies into the lens
  npc[1].rot(a_1+1.1,0,0,0).pose(a_1+1.1,'flail').pos(a_1+1.1,.6,.6,.6).pos(a_1+1.12,-3.4,9,-9,1.1,E.out2).rot(a_1+1.12,900,200,0,1.2);sfx('flyaway',a_1+1.15,{gain:-3});sfx('boing',a_1+1.1);
  const lens=s3-.62;npc[2].pose(lens-.3,'lie',.1).faceAt(lens-.3,'wide','shout').rot(lens-.32,0,0,0);
  S.lens={f:npc[2],t0:lens-.3,t1:s3};sfx('whoosh_s',lens-.3);sfx('punch_l',lens);sfx('boing',lens+.05,{rate:.8});shake(lens,.3,.4);word(lens,'PLATSCH!',540,1500,{s:150,c:'#fff',r:.06,d:.6});
  // ============ 2b the postman, reigning champion
  const pm=s3,tpm=say('n2b',pm+.12);const s3b=tpm+.35;
  npc.forEach((n,i)=>{n.rot(pm,0,0,0).yaw(pm,[70,0,-60,150,-120,20][i])});
  [[0,-1.0,.0,.35],[2,.9,.05,.2],[3,-.25,.42,-.25],[4,.35,.1,1.05],[5,-.8,.1,1.0]].forEach(([i,x,y,z],k)=>npc[i].pos(pm,x,y-.55,z).rot(pm,-84,0,k%2?8:-8).pose(pm,'lie').faceAt(pm,k%2?'squeeze':'closed','wavy','sad'));
  npc[1].pos(pm,0,1.05,.15).yaw(pm,0).pose(pm,'crossed').faceAt(pm,'happy','smile').pose(tpm-1.15,'windR',.12).pose(tpm-.95,'castUp',.2,E.back).faceAt(tpm-1.0,'star','shout').sq(tpm-.95,.94,1.08,.1).sq(tpm-.8,1,1,.2,E.back);S.bread=[pm,s3b,tpm-.95];
  shot(pm,q=>{const u=E.io(seg(q,pm,pm+1.6)),v=E.back(seg(q,tpm-1.05,tpm-.75));const c=mix(cam([.6,.5,4.4],[0,.7,.2],46,.05),cam([-.7,.8,6.2],[0,1.75,.1],48,-.03),u);c.p.z-=v*1.0;c.l.y+=v*.35;return c});
  fx(tpm-.95,1.4,(u,q)=>S.f.godrays({p:V(0,1.0,.15),t:q,color:0xffe08a,height:4.5,radius:1.1,opacity:.45}));sfx('angel',tpm-.95,{gain:-4});sfx('pop',tpm-.95);sfx('whoosh_s',pm);for(let k=0;k<3;k++)sfx('boing',pm+.15+k*.3,{gain:-10,rate:.8+k*.15});
  // ============ 3 Ben
  const a_2=s3b;npc.forEach((n,i)=>n.hide(a_2));const t_3=say('n3',a_2+.1,{onscreen:1});const w3=LN.n3.words;const kr=a_2+.1+w3[5].t0;const s4=t_3+1.15;
  ben.pos(a_2,0,0,4).yaw(a_2,0).pose(a_2,'idle').faceAt(a_2,'open','flat').pose(a_2+.2,'wave',.25,E.back).pose(kr-.15,'crossed',.25,E.back).faceAt(kr-.1,'bored','smirk','one').faceAt(t_3+.05,'wide','wavy','sad').pose(t_3+.08,'gut',.25).sq(t_3+.1,1.08,.9,.1).sq(t_3+.25,.95,1.05,.12).sq(t_3+.4,1.05,.95,.12).sq(t_3+.6,1,1,.2);
  shot(a_2,q=>{const c=mix(cam([.9,1.35,9.4],[0,1.25,4],40),cam([.35,1.45,8.9],[0,1.36,4],38),E.expo(seg(q,a_2,a_2+.6)));const z=E.back(seg(q,kr-.1,kr+.15));c.l.y+=z*.42;c.p.y+=z*.1;c.p.z+=z*1.5;c.p.z-=seg(q,kr,s4)*.4;return c});
  sfx('whoosh_s',a_2);sfx('shutter',kr-.08);flash(kr-.08,'#ffffff',.7,.2);S.stat={t0:kr-.05,t1:s4-.12};for(let i=0;i<3;i++)sfx('tick',kr+.15+i*.18);sfx('stomach',t_3+.1);word(t_3+.22,'GRUMMEL',540,1600,{s:105,c:'#ffb13c',r:.05,d:.9});
  // ============ 4 so close
  const a_3=s4;const n4=a_3+.15;const t_4=say('n4',n4);const aber=n4+LN.n4.words[6].t0,sie=n4+LN.n4.words[LN.n4.words.length-1].t0;
  ben.pos(a_3,.15,0,-11.55).yaw(a_3,180).faceAt(a_3,'star','a').pose(a_3,'idle').pose(a_3+.1,'reach',aber-a_3,E.io).sq(a_3,1,1,0).faceAt(aber,'wide','o','up').yaw(aber+.2,20,.18).pose(aber+.15,'shock',.2);
  move(a_3,aber-a_3+.2,cam([1.15,2.15,-14.9],[.12,1.72,-11.5],46),cam([1.0,2.2,-14.75],[.1,1.74,-11.5],45),E.lin);
  fx(a_3,aber-a_3,(u,q)=>S.f.godrays({p:V(0,1.3,-12.5),t:q,color:0xffe08a,height:4,radius:.9,opacity:.14}));sfx('angel',a_3+.1,{gain:-5});
  S.sky.key(aber-.05,[1],1.1,E.io);S.wind.key(aber,[.9],.8);S.rain.key(aber+.1,[1],.6);sfx('wind_loop',aber,{dur:7});sfx('rain_loop',aber+.2,{dur:6.4,gain:-3});sfx('thunder',aber+.05);flash(aber+.05,'#dffcff',.6,.3);
  S.near=[a_3,sie-.12];
  // Mira descends
  const md=sie-.12,ml=md+1.25;mira.pos(md-.5,-1.2,13,-1).pos(md-.45,-1.2,0,-1,ml-md+.45,E.out2).yaw(0,18).pose(0,'floatU').faceAt(0,'closed','smirk').U.key(0,[1],0);
  shot(md,q=>{const y=mira.at(q).y;return mix(cam([.6,.5,5.8],[-1,y+1.6,-1],58),cam([.3,.55,4.4],[-1,1.35,-1],52),E.io(seg(q,md,ml+.3)))});
  ben.pos(md,2.2,0,-5.5).yaw(md,-30).pose(md,'shock').faceAt(md,'wide','shout','up');
  {const p=V(-1.2,0,-1),k=ml;fx(k,.8,u=>S.f.shockwave({p:p.clone().setY(.06),u,radius:9,color:TE,thickness:.35,normal:V(0,1,0)}));const s=seed();fx(k,.8,u=>S.f.burst({p,u,seed:s,color:0xdffcff,color2:TE,n:40,speed:9,size:.06,gravity:13}));for(let i=0;i<3;i++){const s2=seed(),f=V(-4+i*4,14,-9-i),g=V(-5+i*5,0,-7);fx(md+.25+i*.42,.32,u=>S.f.lightning({from:f,to:g,u,seed:s2,color:TE,width:.16,branches:4}));flash(md+.25+i*.42,'#c8fff9',.22,.16);sfx('zap',md+.25+i*.42,{seed:i,gain:-5})}
   mira.pose(k-.1,'land',.12).faceAt(k,'open','smirk','mad').sq(k,1.12,.86,.06).sq(k+.1,1,1,.25,E.back);sfx('boom_s',k);sfx('step',k);shake(k,.3,.5);
   ben.pose(k+.05,'flail',.12).pos(k+.05,6.8,0,-7.5,.75,E.out2,2.2).rot(k+.05,-360,0,120,.75).pose(k+.8,'lie',.1).rot(k+.8,-80,0,0,.1);sfx('boing',k+.1)}
  // ============ 5 name splash Mira
  const a_4=Math.max(ml+.75,t_4+.2);const n5=a_4+.1;const t_5=say('n5',n5);const s6=t_5+.55;
  mira.pos(a_4,-1.2,0,-1).yaw(a_4,8).pose(a_4,'castUp',.16).pose(a_4+.35,'shoulderU',.22,E.back).faceAt(a_4+.3,'open','smirk','one');umb(a_4+.02,0,.12,E.out3);sfx('umbrella_open',a_4+.02,{rate:1.2});sfx('whoosh_l',a_4+.05);
  shot(a_4,q=>mix(cam([-.2,.45,3.6],[-1.2,1.35,-1],50,-.1),cam([-.6,.75,2.7],[-1.05,1.3,-1],46,-.06),E.expo(seg(q,a_4,a_4+.5))*.8+.2*seg(q,a_4,s6)));lines(a_4,a_4+.45,.8,'#eafffb');flash(a_4,'#19d3c5',.5,.25);S.splash.push({t0:a_4+.08,t1:Math.min(a_4+1.75,s6-.1),name:['MIRA','MONSUN'],sub:'Sturm · Regenschirm · null Geduld',c:'#19d3c5',c2:'#ffd23c'});sfx('boom_s',a_4+.1);
  // gag: private cloud over Ben
  const wt=n5+LN.n5.words[2].t0+.25;ben.pos(wt-.2,1.9,0,.2).yaw(wt-.2,-25).rot(wt-.2,0,0,0).pose(wt-.2,'crossed').faceAt(wt-.2,'bored','wavy','sad');
  mira.pose(wt-.05,'point',.15).pose(wt+.35,'shoulderU',.3);S.cloud=[wt-.2,s6];
  shot(wt-.2,q=>mix(cam([1.2,1.5,5.4],[.55,1.75,-.2],54),cam([1.3,1.5,4.9],[.7,1.75,-.2],52),seg(q,wt,s6)));sfx('pop',wt-.1);
  // ============ 6 Glut erupts
  const a_5=s6;const t_6=say('n6',a_5+.25);const er=t_6+.55;S.rain.key(a_5,[0],.4);S.wind.key(a_5,[.25],.5);
  const GP=V(2.6,0,-2);mira.pos(a_5,-3.4,0,-1.5).yaw(a_5,75).pose(a_5,'stance').faceAt(a_5,'open','flat','mad');ben.pos(a_5,-.35,0,.1).yaw(a_5,130).pose(a_5,'shock').faceAt(a_5,'wide','wavy','sad');ben.pose(a_5+.4,'sneak',.2);
  move(a_5,er-a_5,cam([.1,1.1,6.2],[1.6,.6,-2],50),cam([1.2,.7,4.4],[2.4,.7,-2],50),E.in2);sfx('ground_crack',a_5+.1);{const s=seed();fx(a_5+.05,er-a_5+1.5,(u,q)=>S.f.cracks({p:GP.clone().setY(.03),radius:4.6,u:E.out2(seg(q,a_5+.05,er))*.96+.02,seed:s,color:EM,glow:1.6}))}
  for(let i=0;i<5;i++)shake(a_5+.1+i*.22,.06+i*.03,.25);S.sky.key(er-.1,[.55],.4);S.heat.key(er-.2,[1],.4);
  glut.pos(er-.02,GP.x,-3.4,GP.z).pos(er,GP.x,0,GP.z,.72,E.lin,4.6).yaw(0,-25).pose(er-.1,'hamUp').pose(er+.55,'hamDown',.16).H.key(0,[1.3],0);
  boom(er,GP,6,EM,{dc:0x5a4a44,du:0x8a7a74});for(let i=0;i<3;i++){const s=seed();fx(er+i*.07,.95,u=>S.f.burst({p:GP,u,seed:s,color:0xffe0a0,color2:EM,n:44,speed:15-i*2,size:.13,gravity:15}))}fx(er,.9,(u,q)=>S.f.beam({from:GP.clone().setY(-.5),to:GP.clone().setY(16),t:q,power:(1-u),color:EM,core:0xfff0c0,width:1.5}));sfx('lava_burst',er);flash(er,'#ffb13c',.8,.3);impact(er+.02,2,'#1a0500','#ffb13c');radial(er,.25,.5);
  ben.pose(er,'flail',.1).pos(er,-2.4,0,1.2,.6,E.out2,1.6).rot(er,-360,0,0,.6).pose(er+.6,'sit',.1);
  shot(er,q=>mix(cam([.8,.5,5.6],[2.4,3,-2],62,.06),cam([1.2,.6,4.8],[2.4,1.35,-2],56),E.io(seg(q,er+.3,er+.85))));const gl=er+.72;boom(gl,GP,5,GO);sfx('boom_l',gl);sfx('crash_land',gl);impact(gl,2,'#1a0500','#ffd9a0');
  // ============ 7 name splash Glut + bath
  const a_6=gl+.55;const n7=a_6+.1;const t_7=say('n7',n7);const w7=LN.n7.words,bd=n7+w7[2].t0-.12,dk=n7+w7[6].t0;const s8=t_7+.75;
  glut.pos(a_6,GP.x,0,GP.z).yaw(a_6,-6).pose(a_6,'hamSide',.12).pose(a_6+.3,'hamRest',.25,E.back);sfx('whoosh_l',a_6+.1);shot(a_6,q=>mix(cam([1.2,.35,3.2],[2.6,1.75,-2],54,.1),cam([1.6,.6,2.6],[2.55,1.7,-2],50,.06),E.expo(seg(q,a_6,a_6+.5))));lines(a_6,a_6+.45,.85,'#ffe0a0');flash(a_6,'#ff5a1f',.55,.25);sfx('fire_loop',a_6,{dur:s8-a_6,gain:-6});fx(a_6,bd-a_6,(u,q)=>S.f.aura({p:GP,t:q,power:.8,color:EM,color2:GO,height:3.4,radius:1.3,seed:3}));
  S.splash.push({t0:a_6+.08,t1:bd,name:['BARON','GLUT'],sub:'Magma · Riesenhammer · sehr empfindlich',c:'#ff5a1f',c2:'#ffd23c'});sfx('boom_s',a_6+.1,{rate:.8});
  S.lava=[bd,s8];S.duckT=dk;const BY=300;glut.pos(bd,0,BY-.15,-.35).yaw(bd,0).pose(bd,'laugh').rot(bd,0,0,0);glut.sitHide=[bd,s8];
  shot(bd,q=>{const u=E.back(seg(q,dk-.05,dk+.25));return mix(cam([.9,BY+2.2,6.2],[0,BY+1.35,0],46),cam([.75,BY+1.6,3.6],[.35,BY+1.15,.5],40),u)});sfx('duck',dk+.05);sfx('duck',dk+.5,{rate:1.15});sfx('pop',bd);
  // ============ 8 stare-down
  const a_7=s8;S.sky.key(a_7-.02,[.35],0);S.heat.key(a_7,[.5],0);S.wind.key(a_7,[.35],.1);mira.pos(a_7,-2.6,0,0).yaw(a_7,90).pose(a_7,'shoulderU').faceAt(a_7,'angry','flat');glut.pos(a_7,2.9,0,0).yaw(a_7,-90).pose(a_7,'hamRest').rot(a_7,0,0,0);ben.hide(a_7);
  npc.forEach((n,i)=>{const an=-2.5+i*.42;n.pos(a_7,[-6,-4.6,-3.2,3.2,4.7,6.1][i],0,-9.4+(i%2)*.7).yaw(a_7,[25,15,8,-8,-15,-25][i]).rot(a_7,0,0,0).pose(a_7,i%2?'shock':'crossed').faceAt(a_7,'wide','o','up')});
  const pg=a_7+.3;S.pig.key(pg-.3,[-1.5,0,3.2],0).key(pg,[1.6,0,3.2],2.1,E.lin);S.pigT=[pg-.3,pg+2.1];sfx('coo',pg+.25);sfx('coo',pg+1.4,{rate:1.1});sfx('wind_loop',a_7,{dur:5,gain:-4});
  move(a_7,2.2,cam([0,1.0,18.5],[0,2.3,0],44),cam([0,.9,16.6],[0,2.1,0],43),E.io);
  const m1=a_7+2.0;shot(m1-.05,q=>mix(cam([.2,1.75,.95],[-2.9,1.72,0],34),cam([-.1,1.7,.85],[-2.9,1.72,0],32),seg(q,m1,m1+1.5)));mira.faceAt(m1-.05,'angry','smirk');const t_8=say('m1',m1+.1);
  const g1=t_8+.3;shot(g1-.12,q=>mix(cam([-.7,1.5,1.2],[2.9,2.15,0],38),cam([-.3,1.5,1.05],[2.9,2.2,0],36),seg(q,g1,g1+1.6)));const t_9=say('g1',g1);S.H1=[g1,t_9];S.heat.key(g1,[1],.3);fx(g1,t_9-g1+.2,(u,q)=>S.f.aura({p:glut.at(q),t:q,power:.6,color:EM,color2:GO,height:3.2,radius:1.3,seed:5}));sfx('whoosh_s',m1-.05);sfx('whoosh_s',g1-.12);
  const sp=t_9+.12;S.split=[sp,sp+.75];sfx('charge_storm',sp,{dur:.75,gain:-4});sfx('riser',sp,{dur:.75});shot(sp,()=>cam([0,.9,13],[0,2,0],40));mira.pose(sp,'stance',.3);glut.pose(sp,'hamSide',.3);
  // ============ 9 FIGHT
  const F=sp+.75;S.marks.fight=F;const M=(q,x,y,z,d,e,arc)=>mira.pos(F+q,x,y,z,d,e,arc),G=(q,x,y,z,d,e,arc)=>glut.pos(F+q,x,y,z,d,e,arc);
  S.heat.key(F,[.6],.2);mira.faceAt(F,'angry','grin');
  M(.0,-.75,0,0,.36,E.in2);G(.0,1.1,0,0,.36,E.in2);mira.pose(F,'dash',.08).pose(F+.24,'thrust',.1);glut.pose(F,'dash',.08).pose(F+.22,'hamSwing',.14);dashFx(mira,F,.36,TE);dashFx(glut,F,.36,EM);
  shotW(F,1.45,q=>mix(cam([-1.5,1.2,9.5],[0,1.4,0],58,-.08),cam([.4,1.0,5.6],[0,1.5,0],56,.05),E.in2(seg(q,F,F+.38))));lines(F,F+.36,.75);
  const cp=V(.15,1.75,.1);hit(F+.38,cp,{big:2,s:'clang',c:0xffffff,c2:GO,n:V(1,0,.2)});boom(F+.38,V(0,0,0),6,YE,{sh:.4});flash(F+.38,'#ffffff',.6,.2);word(F+.42,'KRACH!',540,430,{s:190,c:'#ffffff',r:-.08});sfx('boom_s',F+.38);
  mira.pose(F+.48,'grind',.2);glut.pose(F+.48,'grind',.2);fx(F+.45,.85,(u,q)=>{S.f.burst({p:cp,u:(q*3.1)%1,seed:Math.floor(q*3.1)*7+1,color:0xffffff,color2:GO,n:20,speed:8,size:.05,gravity:14});S.f.burst({p:cp,u:(q*3.1+.5)%1,seed:Math.floor(q*3.1+.5)*11+3,color:0xffffff,color2:TE,n:16,speed:7,size:.05,gravity:14})});for(let i=0;i<4;i++){shake(F+.5+i*.2,.07,.22)}sfx('clash',F+.45,{dur:.85,gain:-3});
  shotW(F+.46,1.45,q=>{const u=(q-F-.46);const an=-.95+u*.95;return cam([Math.sin(an)*4.6,1.5,Math.cos(an)*4.6],[0,1.65,0],52,.08*Math.sin(u*3))});
  // break, hammer sweep, duck, combo
  mira.pose(F+1.3,'sneak',.1).pos(F+1.3,-.6,0,0,.1);glut.pose(F+1.25,'hamSide',.12).pose(F+1.42,'hamSwing',.12);weaponTrail(glut,F+1.4,.25,EM,V(0,1.55,0));sfx('whoosh_l',F+1.4);
  shotW(F+1.25,1.45,q=>mix(cam([-3.0,1.3,3.9],[.2,1.45,0],56),cam([-2.6,1.2,3.4],[.5,1.45,0],54),seg(q,F+1.25,F+1.75)));
  const H=[[1.72,'punchR',.6],[1.92,'punchL',.75],[2.12,'punchR',.9],[2.34,'kickR',1.05]];H.forEach(([q,p,x],i)=>{mira.pose(F+q-.09,p==='kickR'?'windR':(i%2?'windR':'stance'),.05).pose(F+q-.03,p,.05).pos(F+q-.08,-.35+i*.25,0,0,.07);glut.pose(F+q,i===3?'hit':i%2?'hit':'gut',.07).pos(F+q,1.25+i*.28,0,0,.1);hit(F+q,V(.45+i*.27,1.5+(i%2)*.3,.25),{big:i===3?1:0,c:0xffffff,c2:TE,pan:i%2?.2:-.2})});
  shotW(F+1.75,1.45,q=>{const u=q-F-1.75;return cam([-1.4+u*2.0,1.35,4.4-u*.5],[.6+u*.6,1.5,0],50,-.05+u*.08)});word(F+1.95,'ZACK!',300,520,{s:120,r:-.18});word(F+2.15,'ZACK!',790,620,{s:130,r:.12,c:'#19d3c5'});
  mira.rot(F+2.55,0,0,0).rot(F+2.56,0,360,0,.28,E.out2).rot(F+2.9,0,0,0,0).pose(F+2.55,'windR',.12).pose(F+2.76,'thrust',.07);const th=F+2.8;hit(th,V(1.75,1.55,.1),{big:2,c:0xffffff,c2:TE,n:V(1,0,0),i0:'#003a38',i1:'#eafffb'});sfx('zap',th);
  glut.pose(th,'hit',.08).pos(th,6.2,0,0,.55,E.out3);fx(th,.7,(u,q)=>S.f.dust({p:V(glut.at(q).x,.1,0),u,seed:77,n:7,radius:1.1,color:0xf1dfc2,size:.28,opacity:.65}));sfx('slide',th+.05);
  shotW(th-.12,1.45,q=>mix(cam([3.4,.9,4.6],[1.2,1.5,0],55,.1),cam([5.6,1.0,5.4],[5.3,1.6,0],55,0),E.out3(seg(q,th,th+.6))));
  // Glut slams, crack line, Mira flips over
  const sl=F+3.85;glut.pose(F+3.4,'hamUp',.2).pose(sl-.08,'hamDown',.08).pos(sl-.4,3.6,0,0,.36,E.in2,1.6);weaponTrail(glut,sl-.14,.24,EM,V(0,1.55,0));boom(sl,V(2,0,0),7,EM,{dc:0xb99a72});impact(sl,3,'#1a0500','#ffb13c');sfx('boom_l',sl);sfx('ground_crack',sl);flash(sl,'#ffb13c',.4,.2);word(sl+.03,'WUMMS!',540,480,{s:190,c:'#ff7a2a',r:.07});
  {const s=seed();fx(sl,2.4,(u,q)=>S.f.cracks({p:V(1.6,.03,0),radius:5,u:Math.min(.97,seg(q,sl,sl+.25)*.97)*(1-seg(q,sl+2,sl+2.4)*.0),seed:s,color:EM,glow:1.4*(1-seg(q,sl+1.6,sl+2.4))}))}
  mira.pose(sl-.2,'sneak',.1).pose(sl-.05,'flail',.12).pos(sl-.05,5.6,0,.2,.75,E.lin,4.4).rot(sl-.05,360,0,0,.72).rot(sl+.72,0,0,0,0).pose(sl+.6,'land',.12).yaw(sl+.35,-90,.2);sfx('whoosh_s',sl-.02);sfx('step',sl+.7);
  shotW(sl-.42,1.05,q=>mix(cam([-2.4,1.0,5.6],[2,1.6,0],60,-.06),cam([-1.2,1.6,6.4],[2.8,2.4,0],60,.06),E.io(seg(q,sl-.3,sl+.6))));
  // Glut spins, smashes the open umbrella: thrown far
  const kb=sl+1.25;glut.yaw(kb-.35,90,.22).pose(kb-.4,'hamSide',.16).pose(kb-.06,'hamSwing',.08).pos(kb-.3,4.0,0,.0,.25);mira.pose(kb-.3,'shield',.12);umb(kb-.24,1,.13);sfx('umbrella_open',kb-.24);weaponTrail(glut,kb-.12,.24,EM,V(0,1.55,0));hit(kb,V(4.9,1.6,.1),{big:2,s:'umbrella_block',c:0xffffff,c2:YE,n:V(1,0,0)});word(kb+.02,'KLONG!',560,450,{s:180,c:'#ffd23c',r:-.09});
  mira.pos(kb,11,0,1.4,.6,E.out3);sfx('slide',kb+.05);fx(kb,.8,(u,q)=>S.f.dust({p:mira.at(q),u,seed:91,n:7,radius:1.1,color:0xf1dfc2,size:.28,opacity:.65}));
  shotW(kb-.4,1.45,q=>mix(cam([7.6,1.5,4.8],[4.7,1.5,0],52,.05),cam([10.2,1.3,5.4],[8.6,1.6,.6],56,-.05),E.out3(seg(q,kb,kb+.6))));
  // ---- cutaway: Ben, the inconspicuous plant
  const a_8=kb+.85;S.marks.plant=a_8;const t_10=say('n8',a_8+.15);const pe=Math.max(t_10+.95,a_8+3);
  ben.pos(a_8,-4.2,0,6.3).yaw(a_8,150).rot(a_8,0,0,0).pose(a_8,'sneak').faceAt(a_8,'worry','wavy','sad').pos(a_8+.2,-3.2,0,4.6,pe-a_8-.9,E.lin);S.bush.key(a_8,[-4.0,0,6.75],0).key(a_8+.2,[-3.0,0,5.05],pe-a_8-.9,E.lin);S.plant=[a_8,pe];
  shot(a_8,q=>{const u=seg(q,a_8,pe);return cam([-5.0+u*.9,1.25,10.0-u*1.6],[-2.2+u*.6,1.45,2.5-u*1.2],50)});
  mira.pos(a_8,-2,0,-3.6).yaw(a_8,90).rot(a_8,0,0,0);glut.pos(a_8,2.4,0,-3.6).yaw(a_8,-90);umb(a_8,0,0);for(let k=0;k<7;k++){const q=a_8+.05+k*.42,x=Math.sin(k*2.2)*2.6,y=k%2?2.4:0;mira.pos(q,x-.9,y,-3.8,.2,E.io,1).pose(q+.14,['punchR','kickR','thrust','punchL'][k%4],.06).pose(q+.3,'stance',.08);glut.pos(q,x+.9,y,-3.8,.2,E.io,1).pose(q+.14,k%2?'hamSwing':'hit',.06).pose(q+.3,'hamSide',.08);hit(q+.17,V(x,1.6+y,-3.6),{c2:k%2?EM:TE});}
  {const q=pe-.75;S.rock=[q-.5,q];fx(q,.7,u=>S.f.debris({p:V(-1.9,.2,4.4),u,seed:5,n:10,speed:4,size:.18,color:0x8a8378,floorY:0}));sfx('crash_land',q);shake(q,.3,.4);ben.faceAt(q,'wide','o','up').pose(q,'shock',.1).pose(q+.35,'sneak',.15);sfx('squeak',q+.35,{rate:.7,gain:-4})}
  // ---- hammer throw: she surfs on it
  const B=pe,hx=3.4;S.marks.surf=B;ben.hide(B);S.bush.key(B,[0,-50,0],0);
  mira.pos(B,-2.9,0,0).yaw(B,90).pose(B,'stance').rot(B,0,0,0).faceAt(B,'angry','grin');glut.pos(B,hx,0,0).yaw(B,-90).pose(B,'hamSide');glut.pose(B+.25,'hamUp',.15).pose(B+.5,'hamSwing',.08);
  const h0=B+.54,h1=B+3.15;S.hamFly=[h0,h1+.55];S.hamPos=q=>{const u=clamp((q-h0)/(h1-h0));const an=-u*Math.PI*2,R=hx+1.0*Math.sin(u*Math.PI);return V(Math.cos(an)*R,1.35+Math.sin(u*Math.PI)*1.9+Math.sin(u*19)*.12,Math.sin(an)*R*.95+0)};
  sfx('whoosh_l',h0-.05);sfx('hammer_spin',h0,{dur:h1-h0});shotW(B,1.15,q=>mix(cam([-.9,1.3,6.6],[.4,1.5,0],54,.05),cam([-1.6,1.2,6.2],[-.4,1.6,0],56,-.03),E.io(seg(q,B,h0+.35))));
  const on=lerp(h0,h1,.40);mira.pose(on-.42,'sneak',.12).pose(on-.24,'flail',.1).pos(on-.26,...(p=>[p.x,p.y+.33,p.z])(S.hamPos(on)),.26,E.out2,1.1).rot(on-.26,0,360,0,.26).rot(on+.01,0,0,0,0);sfx('dash',on-.26);
  for(let q=on;q<h1-.12;q+=1/15){const p=S.hamPos(q+1/15),p0=S.hamPos(q);mira.pos(q,p.x,p.y+.33,p.z,1/15,E.lin);mira.yaw(q,(-(q-h0)/(h1-h0)*-360+90)-38,1/15,E.lin)}
  mira.pose(on,'surf',.14,E.back).faceAt(on,'happy','shout','up');sfx('step',on);word(on+.12,'HUIII!',540,1440,{s:190,c:'#19d3c5',r:-.1,d:1.0});
  fx(h0,h1-h0,(u,q)=>{const P=[];for(let i=0;i<12;i++)P.push(S.hamPos(Math.max(h0,q-.42+i*.038)));S.f.trail({points:P,color:EM,width:.9,opacity:.85});S.f.trail({points:P.map(p=>p.clone().add(V(0,.25,0))),color:GO,width:.3,opacity:.9})});
  glut.pose(h0+.4,'crossed',.3).yaw(h0+.5,-150,.6).yaw(h1-1.0,90,.5).pose(h1-.75,'shock',.2);
  shot(h0+.42,q=>{const u=clamp((q-h0)/(h1-h0)),p=S.hamPos(q),an=-u*Math.PI*2;return cam([Math.cos(an-.28)*(9.2),p.y+.55,Math.sin(an-.28)*(9.2)],[p.x*.96,p.y+.75,p.z*.96],56,.12*Math.sin(u*9))});lines(on,h1-.1,.3);
  mira.pose(h1-.12,'kickR',.08).rot(h1-.1,0,0,0).pos(h1-.12,hx-.3,3.6,1.1,.12,E.lin).pos(h1+.02,-.4,0,1.2,.75,E.out2,1.4).rot(h1+.02,-360,0,0,.6).rot(h1+.7,0,0,0,0).pose(h1+.62,'land',.12).yaw(h1+.1,75,.2);
  const hp=V(hx-.1,2.5,.4);hit(h1,hp,{big:2,s:'bonk',c:0xffffff,c2:YE});sfx('clang',h1,{gain:-4});word(h1+.03,'BONK!',560,450,{s:210,c:'#ffd23c',r:.08,d:.95});glut.pose(h1,'hit',.06).rot(h1,0,0,0).rot(h1+.05,-12,0,0,.12).rot(h1+.35,8,0,0,.2).rot(h1+.6,0,0,0,.2).sq(h1,1.12,.84,.05).sq(h1+.1,1,1,.4,E.elastic).pose(h1+.45,'idle',.3).yaw(h1+.02,-20,.2);
  S.dizzy=[h1+.2,h1+1.5];sfx('twinkle',h1+.25,{rate:.7,gain:-4});shot(h1-.1,q=>mix(cam([1.4,1.5,6.4],[2.7,2.2,0],54,.08),cam([2.2,1.5,5.6],[3.1,2.1,0],48,0),E.out3(seg(q,h1-.1,h1+.8))));
  const pA=h1+1.55;S.H2=[h1+1.1,pA];S.heat.key(h1+1.05,[1.4],.25);sfx('riser',h1+1.0,{dur:.5,gain:-5});fx(h1+1.05,.55,(u,q)=>S.f.aura({p:glut.at(q),t:q,power:.8,color:EM,color2:GO,height:3.2,radius:1.3,seed:61}));glut.pose(h1+1.05,'castWide',.15);
  // ---- air fight
  const A=pA;S.marks.air=A;S.heat.key(A,[.7],.3);ben.hide(A);S.bush.key(A,[0,-50,0],0);mira.pos(A,-1.2,0,0).yaw(A,90).pose(A,'windR').rot(A,0,0,0);glut.pos(A,1.4,0,0).yaw(A,-90).pose(A,'hamSide');const up=A+.42;glut.pose(A+.2,'hamDown',.06).pose(up-.06,'upper',.08).pos(A+.1,.5,0,0,.3);weaponTrail(glut,up-.1,.22,EM,V(0,1.55,0));hit(up,V(-.6,1.5,.2),{big:2,c:0xffffff,c2:EM,n:V(0,1,0),i0:'#1a0500',i1:'#ffd9a0'});boom(up,V(0,0,0),5,EM,{sh:.3});word(up+.02,'BÄÄM!',540,520,{s:200,c:'#ff5a1f',r:-.06});
  mira.pose(up,'flail',.08).pos(up,-.6,9.5,0,.75,E.out3).rot(up,-720,0,0,.8,E.out2).rot(up+.95,0,0,0,0);sfx('flyaway',up+.05,{gain:-6});
  shotW(A,1.3,q=>mix(cam([-3.4,.6,4.4],[-.2,1.5,0],56,.06),cam([-3.2,.5,5.2],[-.4,5.5,0],66,-.04),E.io(seg(q,up,up+.45))));
  const J=up+.55;glut.pose(J-.25,'land',.12).pose(J,'dash',.1).pos(J,1.2,9.2,0,.42,E.out3);dashFx(glut,J,.42,EM);sfx('boom_s',J);boom(J,V(1,0,0),4,EM,{sh:.2});mira.pose(J+.3,'stance',.1).faceAt(J+.3,'angry','shout');
  shotW(J+.12,1.3,q=>{const u=q-J-.12;const an=-1.15+u*.75;return cam([Math.sin(an)*6.2,8.4+Math.sin(u*2)*1.2,Math.cos(an)*6.2],[lerp(0,0,u),10.4,0],58,Math.sin(u*2.2)*.16)});lines(J+.1,J+2.05,.28);
  for(let k=0;k<8;k++){const q=J+.46+k*.185,an=k*2.4,r=1.5+(k%3)*.5,y=9.2+Math.sin(k*1.9)*1.5,x=Math.sin(an)*r,z=Math.cos(an)*r*.6;const e=k<7;mira.pos(q-.09,x-.75,y,z,.08,E.io).yaw(q-.09,90).pose(q-.05,['punchR','kickR','punchL','thrust'][k%4],.05).pose(q+.07,'windR',.06);glut.pos(q-.09,x+.95,y-.4,z,.08,E.io).yaw(q-.09,-90).pose(q-.05,k%2?'hamSwing':'hit',.05).pose(q+.07,'hamSide',.06);dashFx(mira,q-.09,.08,TE);dashFx(glut,q-.09,.08,EM);hit(q,V(x+.05,y+1.2,z+.2),{big:k===7?1:0,c:0xffffff,c2:k%2?EM:TE,n:V(0,0,1),pan:(k%2-.5)*.6})}
  const dv=J+2.1;mira.pos(dv-.1,1.6,11.6,0,.12,E.out3).pose(dv-.1,'kickR',.1).rot(dv-.1,0,0,0).rot(dv,380,0,0,.2).rot(dv+.24,0,0,0,0);glut.pose(dv+.1,'hit',.1);hit(dv+.18,V(1.5,10.6,.2),{big:2,c:0xffffff,c2:TE,n:V(0,1,0),i0:'#003a38',i1:'#eafffb'});sfx('kick',dv+.18);
  const dn=dv+.62;glut.pose(dv+.2,'flail',.1).pos(dv+.2,1.6,0,0,.42,E.in2).rot(dv+.2,-80,0,0,.4);shotW(dv-.1,1.3,q=>mix(cam([4.2,9.5,4.6],[1.4,11,0],60,.1),cam([4.8,4.2,6],[1.6,.8,0],62,-.05),E.in2(seg(q,dv+.2,dn))));lines(dv+.2,dn,.8);
  boom(dn,V(1.6,0,0),8,YE,{sh:.9});sfx('boom_l',dn);sfx('crash_land',dn+.05);impact(dn,3);flash(dn,'#fff',.7,.3);radial(dn,.3,.5);word(dn+.05,'RUMMS!',540,470,{s:210,c:'#fff',r:.05,d:.9});{const s=seed();fx(dn,2.6,(u,q)=>S.f.cracks({p:V(1.6,.03,0),radius:5.5,u:seg(q,dn,dn+.2)*.97,seed:s,color:0x6a4a3a,glow:.25}))}
  shotW(dn+.05,1.3,q=>mix(cam([-1.0,.8,7.2],[.9,1.5,0],58),cam([-.6,1.0,6.6],[-.1,1.7,0],56),E.io(seg(q,dn+.4,dn+1.9))));glut.pose(dn,'lie',.05);
  umb(dv+.45,1,.2);mira.pose(dv+.4,'floatU',.2).pos(dv+.3,-1.6,5,1.2,.3).pos(dn+.1,-1.6,0,1.2,1.35,E.out2).yaw(dv+.3,40).faceAt(dn,'closed','smile').faceAt(dn+1.4,'bored','smirk','one');sfx('umbrella_open',dv+.45,{gain:-3});
  // ============ 10 STORM SPECIAL
  const kc=dn+1.35,tk=say('k2',kc+.28);const X=tk+.35;
  kemal.pose(kc-.05,'idle').pose(kc+.2,'halt',.16,E.back).faceAt(kc,'wide','shout','up').faceAt(kc+.2,'angry','shout');shot(kc,q=>mix(cam([-.3,1.7,-8.2],[.7,2.2,-14],50,.04),cam([.2,1.8,-9.0],[.95,2.1,-14],48,0),E.expo(seg(q,kc,kc+.5))));fx(kc-.1,1.5,u=>S.f.debris({p:V(.6,3.6,-11.2),u,seed:88,n:12,speed:3,size:.2,color:0xd9b98c,floorY:1.2}));sfx('crash_land',kc,{gain:-6});shake(kc,.18,.4);kemal.pose(X,'shock',.2).faceAt(X,'wide','o','up');
  S.marks.storm=X;const t_11=say('m2',X);shot(X-.05,q=>mix(cam([-.6,1.5,4.9],[-1.6,1.6,1.2],40),cam([-.75,1.5,4.3],[-1.6,1.66,1.2],38),seg(q,X,t_11+.2)));
  const ch=t_11+.2;S.sky.key(X,[1],1);S.wind.key(X,[1],1);S.rain.key(ch-.4,[1],.6);umb(ch,0,.12,E.out3);mira.pos(ch,-1.6,0,1.2).yaw(ch,20,.1).pose(ch,'castUp',.2,E.back).faceAt(ch,'glow','flat','mad');sfx('charge_storm',ch,{dur:1.5});sfx('wind_loop',ch,{dur:4});
  shot(ch,q=>{const u=q-ch;return mix(cam([-.6,.35,4.6],[-1.6,1.8,1.2],56,.05),cam([-1.9,.3,3.7],[-1.6,2.1,1.2],60,-.05),E.lin(seg(q,ch,ch+2)))});
  fx(ch,3.4,(u,q)=>S.f.aura({p:mira.at(q),t:q,power:seg(q,ch,ch+.8)*.6,color:TE,color2:0xffffff,height:3.4,radius:1.05,seed:9}));for(let k=0;k<9;k++){const s=seed(),q=ch+.25+k*.14,an=k*2.1;fx(q,.24,u=>S.f.lightning({from:V(-1.6+Math.sin(an)*2.4,.1,1.2+Math.cos(an)*2.4),to:V(-1.75,3.4,1.25),u,seed:s,color:TE,width:.09,branches:2}));sfx('zap',q,{seed:k,gain:-9})}
  const m3=ch+.75;const t_12=say('m3',m3,{big:1});mira.F.loud=1;S.cards.push({t0:m3+.0,t1:m3+LN.m3.dur+.55,txt:['AUGE DES','STURMS'],c:'#19d3c5',c2:'#eafffb',ink:'#06202b'});
  const rv=m3+LN.m3.dur*.62;S.marks.rv=rv;S.storm.key(rv,[1],1.15,E.in2);sfx('reveal_storm',rv-.1);impact(rv,4,'#02141c','#9ffcf2');flash(rv+.12,'#d8fffb',.9,.4);radial(rv,.4,.9);shake(rv,.5,1.3);{const s=seed();fx(rv,.7,u=>S.f.lightning({from:V(-1.6,26,1.2),to:V(-1.75,3.4,1.25),u,seed:s,color:TE,width:.5,branches:7}))}
  shot(rv+.1,q=>{const u=E.io(seg(q,rv+.1,rv+2.9));return mix(cam([-1.0,.7,5.6],[-1.6,2.6,1.2],62),cam([-1.2,1.1,11.5],[-1.4,6.6,-2],70,-.05),u)});
  glut.pos(rv+1.2,3.2,0,-2).yaw(rv+1.2,-60).rot(rv+1.2,0,0,0).pose(rv+1.2,'stance',0);ben.hide(rv+1.0);npc.forEach(n=>n.hide(rv+1.1));kemal.hide(rv+1.1);S.bush.key(rv+1.2,[0,-50,0],0);
  // gag: laundry
  const l1=rv+3.0;const t_13=say('n9',l1+.1);const l1e=t_13+.4;S.laundry=[l1,l1e];ben.pos(l1,5.4,0,5.4).yaw(l1,-20).rot(l1,0,0,0).pose(l1,'thumbs').pose(l1,'halt').faceAt(l1,'bored','flat','sad');shot(l1,q=>mix(cam([5.9,1.35,9.0],[5.4,1.45,5.4],44),cam([5.8,1.4,8.5],[5.4,1.5,5.4],42),seg(q,l1,l1e)));sfx('whoosh_s',l1+.6);sfx('slide',l1+.95,{gain:-4});
  // rain freezes
  const fz=l1e;S.freeze=[fz+.35,fz+2.05];S.marks.fz=fz;ben.hide(fz);sfx('silence_ring',fz+.35);glut.pose(fz,'stance').pose(fz+.7,'cool',.5,E.io);mira.pos(fz,-3,3.4,-1.5).pose(fz,'floatU').yaw(fz,70);umb(fz,1,0);mira.faceAt(fz,'glow','smirk','mad');
  shot(fz,q=>{const u=E.io(seg(q,fz+.2,fz+2.1));return mix(cam([5.2,1.2,3.4],[3.2,1.9,-2],50),cam([5.0,1.6,2.6],[2.95,2.0,-2],44,.05),u)});
  const sn=fz+2.05;S.marks.snap=sn;sfx('tick',sn-.08,{gain:6});umb(sn-.05,0,.08,E.out3);mira.pose(sn-.1,'castUp',.1).pose(sn+1.7,'castFwd',.12);shot(sn-.15,q=>cam([-1.6,2.6,1.9],[-3,4.7,-1.5],52,.07*Math.sin(q*9)));sfx('lightning_barrage',sn+.12,{dur:2.2});
  shot(sn+.22,q=>{const u=q-sn;const an=.25+u*.42;return cam([3.2+Math.sin(an)*8.6,1.3,-2+Math.cos(an)*8.6],[3,3.2,-2],62,.06*Math.sin(u*5))});
  for(let k=0;k<11;k++){const q=sn+.25+k*.135,s=seed(),an=k*2.4,r=k%3===2?.3:1.2+hash(k)*2,p=V(3.2+Math.sin(an)*r,.05,-2+Math.cos(an)*r);fx(q,.26,u=>S.f.lightning({from:V(p.x*1.4-2,24,p.z-5),to:p,u,seed:s,color:TE,width:.22,branches:4}));fx(q,.4,u=>S.f.shockwave({p:p.clone().setY(.08),normal:V(0,1,0),u,radius:3,color:TE,thickness:.3}));fx(q,.45,u=>S.f.burst({p,u,seed:s+1,color:0xffffff,color2:TE,n:14,speed:9,size:.07,gravity:12}));flash(q,'#c8fff9',.26,.1);shake(q,.2,.25);glut.pose(q,k%2?'hit':'gut',.06).pos(q,3.2+(hash(k)-.5)*.4,0,-2,.05)}
  const TW=sn+1.95,tt=say('n13',TW+1.5);const bg=tt+.55;S.marks.tornado=TW;const TP=V(3.2,0,-2);
  sfx('tornado_loop',TW,{dur:bg-TW+.3});mira.pose(TW,'castWide',.2,E.back).pos(TW,-1.6,4.2,-.6,.6).yaw(TW,75);umb(TW,1,.2);
  fx(TW,bg-TW+.25,(u,q)=>S.f.tornado({p:TP,t:q,height:11,radius:3.6*E.out2(seg(q,TW,TW+.7))+.2,color:TE,opacity:.8*seg(q,TW,TW+.4)*(1-seg(q,bg,bg+.25)),seed:4}));
  const orb=q=>{const u=seg(q,TW+.3,bg),an=(q-TW)*6.2,rr=lerp(.2,2.0,E.out2(u));return[TP.x+Math.sin(an)*rr,lerp(0,5.4,E.io(u)),TP.z+Math.cos(an)*rr]};
  glut.pose(TW+.15,'flail',.2);for(let q=TW+.2;q<bg-.03;q+=.0667)glut.pos(q,...orb(q+.0667),.0667,E.lin).rot(q,Math.sin(q*3)*35,(q-TW)*380,Math.cos(q*2.3)*40,.0667);
  shot(TW+.05,q=>{const u=seg(q,TW,bg),an=.15+u*.5;return cam([TP.x-1+Math.sin(an)*10.5,1.0+u*1.2,TP.z+Math.cos(an)*10.5],[TP.x-.2,lerp(2.6,4.3,E.io(u)),TP.z],62,.07*Math.sin(u*6))});for(let k=0;k<8;k++)shake(TW+k*.4,.08,.45);
  glut.pos(bg,3.2,5,-2,.05).rot(bg-.01,0,0,0,.05).pos(bg+.1,3.2,0,-2,.2,E.in2);
  S.marks.bigbolt=bg;for(let i=0;i<3;i++){const s=seed();fx(bg+i*.05,.6,u=>S.f.lightning({from:V(1+i*1.5,28,-7),to:V(3.2,.05,-2),u,seed:s,color:i?TE:0xffffff,width:.8-i*.2,branches:8}))}fx(bg,.8,(u,q)=>S.f.beam({from:V(3.2,30,-2),to:V(3.2,0,-2),t:q,power:1-u,color:TE,core:0xffffff,width:1.6}));boom(bg,V(3.2,0,-2),9,TE,{dc:0x27455a,du:0xa9d8dc,sh:1});impact(bg,5,'#02141c','#eafffb');flash(bg+.15,'#ffffff',1,.45);sfx('thunder',bg);sfx('boom_l',bg);radial(bg,.45,.7);word(bg+.25,'KA-WUMM!',540,430,{s:180,c:'#eafffb',r:-.05,d:1});glut.pose(bg,'flail',.05).pose(bg+.45,'land',.2);
  // ============ 11 FORGE SPECIAL
  const Y=bg+1.45;S.marks.forge=Y;const GG=V(3.2,0,-2);S.heat.key(bg,[.05],.2).key(Y+.15,[1.3],.25);sfx('charge_forge',Y,{dur:1.2});glut.yaw(Y,-20);shot(Y-.35,q=>mix(cam([2.0,.7,3.4],[3.2,1.6,-2],44),cam([2.3,1.1,2.6],[3.2,2.15,-2],38),E.io(seg(q,Y-.35,Y+1))));
  fx(Y-.35,2.2,(u,q)=>S.f.dust({p:V(3.2,1.4,-3.2),u:(q*.6)%1,seed:Math.floor(q*.6)+40,n:5,radius:1.1,color:0x6a7a86,size:.25,opacity:.3}));
  const g2=Y+.3;const t_14=say('g2',g2);glut.pose(g2+.05,'laugh',.3,E.back);const g3=t_14+.45;glut.pose(t_14+.1,'hamUp',.25,E.back);fx(t_14+.1,2.4,(u,q)=>S.f.aura({p:GG,t:q,power:.75*seg(q,t_14+.1,t_14+.6),color:EM,color2:GO,height:4.4,radius:1.6,seed:21}));
  shot(t_14+.05,q=>mix(cam([2.0,.3,3.2],[3.2,2.2,-2],58,-.05),cam([2.7,.25,2.4],[3.2,2.5,-2],62,.05),seg(q,t_14,t_14+2)));const t_15=say('g3',g3,{big:1});S.cards.push({t0:g3,t1:g3+LN.g3.dur+.5,txt:['SONNEN-','SCHMIEDE'],c:'#ff5a1f',c2:'#ffe9b0',ink:'#2a0800'});
  const rf=g3+LN.g3.dur*.66;S.marks.rf=rf;glut.pose(rf-.08,'hamDown',.08);S.forge.key(rf,[1],1.15,E.in2);S.rain.key(rf,[0],.3);boom(rf,V(3.2,0,-.4),8,EM,{dc:0x3a2a26,du:0xc8804a,sh:.9});sfx('reveal_forge',rf-.05);sfx('boom_l',rf);impact(rf,4,'#1a0400','#ffc25a');flash(rf+.12,'#ffd9a0',.9,.4);radial(rf,.4,.9);sfx('fire_loop',rf,{dur:12,gain:-6});
  S.storm.key(rf+1.16,[0],0);shot(rf+.1,q=>{const u=E.io(seg(q,rf+.1,rf+2.8));return mix(cam([2.9,.9,3.8],[3.2,2.6,-2],62),cam([2.2,1.2,9.5],[2.6,6.4,-6],70,.05),u)});glut.pose(rf+1.2,'castWide',.5,E.back);
  mira.pos(rf+1.3,-3.2,0,2).yaw(rf+1.3,120).pose(rf+1.3,'stance').faceAt(rf+1.3,'wide','o','up');umb(rf+1.2,0,0);
  const l2=rf+2.9;const t_16=say('n10',l2+.1);const l2e=t_16+.35;S.laundry2=[l2,l2e];ben.pos(l2,5.4,0,6.4).yaw(l2,-15).pose(l2,'halt').faceAt(l2,'bored','flat','one');shot(l2,q=>mix(cam([5.0,1.35,10],[5.4,1.45,6.4],44),cam([5.1,1.4,9.5],[5.4,1.5,6.4],42),seg(q,l2,l2e)));sfx('fire_loop',l2,{dur:1,gain:0});
  // anvils: Mira runs the gauntlet towards camera
  const N0=l2e;S.marks.anvil=N0;ben.hide(N0);const nA=8,dt=.36;mira.yaw(N0,0).walk(N0,1).walk(N0+nA*dt+.35,0,.1).pose(N0,'dash',0).faceAt(N0,'angry','shout').pos(N0,0,0,-8);
  glut.pos(N0,0,4.4,-15).yaw(N0,0).pose(N0,'hamUp');S.anv=[];const drop=(q,x,z,sc,s)=>{const nr=z>-.5;S.anv.push({q,x,z,sc,s});const p=V(x,0,z);sfx('anvil_hit',q,{seed:s,pan:clamp(x/6,-.7,.7)});boom(q,p,nr?1.6:3.0*sc,EM,{dc:0x3a2a26,du:0xb0705a,sh:.34});fx(q,1.3,u=>S.f.cracks({p:p.clone().setY(.05),radius:2.6*sc,u:Math.min(.97,u*6),seed:s,color:EM,glow:2*(1-u)}))};
  for(let k=0;k<nA;k++){const q=N0+.3+k*dt,x=(k%2?1:-1)*(1.1+hash(k)*.3),z=-8+(q-N0)*4.4;mira.pos(N0+k*dt,-x*.95,0,-8+(k+1)*dt*4.4,dt,E.io,.0);drop(q,x*1.5,z+.5,1.15,k+1);if(k%2===0)drop(q+.14,x*-3.4,z+2.2,1.3,k+31);glut.pose(q-.14,k%2?'castFwd':'castUp',.1)}
  sfx('anvil_drop',N0+.02);sfx('anvil_drop',N0+1.2,{rate:.9});lines(N0,N0+nA*dt,.22,'#ffcf8a');shot(N0,q=>{const z=mira.at(q).z,x=mira.at(q).x;return cam([x*.25+Math.sin(q*3)*.25,1.0,z+5.0],[x*.45,2.0,z-3],64,Math.sin(q*4.3)*.06)});
  // one catches her: umbrella up, shield, buried... then the leap
  const uv=N0+nA*dt+.1;mira.pos(uv,0,0,4,.15).pose(uv,'shield',.1).faceAt(uv,'wide','shout','up');mira.P.key(uv+.12,mira.P.k.at(-1).to,.01);umb(uv+.05,1,.12);sfx('umbrella_open',uv+.05);
  const lp=uv+.35;glut.pos(lp-.1,0,2,-9).pos(lp,.0,1.0,2.4,1.25,E.in2,8.5).pose(lp,'hamUp',.15).yaw(lp,0);sfx('riser',lp,{dur:1.2});sfx('whoosh_l',lp);S.marks.leap=lp;fx(lp,1.25,(u,q)=>S.f.aura({p:glut.at(q),t:q,power:1.2,color:EM,color2:GO,height:3.6,radius:1.6,seed:33}));
  shot(uv,q=>mix(cam([1.6,.6,8.2],[0,2.2,2],60,.06),cam([.6,.45,8.6],[0,5.4,-2],64,-.03),E.io(seg(q,uv+.2,lp+.5))));
  const sm=lp+1.22;S.marks.smash=sm;glut.pose(sm-.12,'hamDown',.1);weaponTrail(glut,sm-.16,.26,GO,V(0,1.55,0));hit(sm,V(0,1.6,3.6),{big:2,s:'umbrella_block',c:0xffffff,c2:EM});boom(sm,V(0,0,3.4),11,EM,{dc:0x3a2a26,du:0xd0905a,sh:1.1});sfx('boom_l',sm);sfx('anvil_hit',sm,{rate:.7});impact(sm,5,'#1a0400','#fff0c0');flash(sm+.15,'#ffe9b0',1,.5);radial(sm,.5,.8);word(sm+.25,'DOOONG!',540,430,{s:195,c:'#ffd23c',r:.05,d:.8});
  umb(sm+.02,1.15,.1);mira.pose(sm,'flail',.08).pos(sm,-5.5,0,1.5,.8,E.out3,1.5).rot(sm,-360,0,0,.85).rot(sm+.9,0,0,0,0).pose(sm+.85,'land',.12);
  // ============ 12 CLASH (back in the battered town, sky split)
  const PA=sm+1.35;S.marks.pause=PA;S.forge.key(PA,[0],0);flash(PA,'#ffffff',1,.4);S.sky.key(PA-.02,[.9],0);S.heat.key(PA,[.25],0);S.wind.key(PA,[.15],0);S.wreck=PA;umb(PA,0,0);
  sfx('pop',PA);mira.pos(PA,-.85,0,2).yaw(PA,6).rot(PA,0,0,0).pose(PA,'puff').faceAt(PA,'squeeze','a','sad').sq(PA,1,1,0);glut.pos(PA,1.0,0,1.9).yaw(PA,-6).rot(PA,0,0,0).pose(PA,'puff');for(let k=0;k<4;k++)for(const h of[mira,glut])h.sq(PA+.1+k*.36,1.03,.95,.16).sq(PA+.28+k*.36,1,1,.16);
  kemal.pos(PA,-60,0,0);shot(PA,q=>mix(cam([0,1.4,8.8],[.05,1.45,2],48),cam([0,1.4,8.2],[.05,1.45,2],48),seg(q,PA,PA+2.4)));
  const tm5=say('m5',PA+.55);mira.faceAt(PA+.5,'worry','flat','one').yaw(PA+.5,40,.2);const tg5=say('g5',tm5+.3);glut.yaw(tm5+.2,-40,.2);
  const by0=tg5+.25;S.marks.bench=by0;S.bench=[by0,by0+99];sfx('pop',by0);sfx('awkward_silence',by0,{dur:2});mira.pos(by0,-.88,0,2.02).yaw(by0,0).pose(by0,'bench').faceAt(by0,'closed','o','n');glut.pos(by0,.98,0,1.95).yaw(by0,0).pose(by0,'benchG');S.sky.key(by0-.02,[.55],0);S.noWeap=[by0,by0+99];
  const tn=say('n14',by0+.45);const sl1=tn+.15;sfx('slurp',by0+.15,{gain:-7});sfx('slurp',sl1);sfx('slurp',sl1+.55,{rate:.75});mira.sq(sl1,1.03,.97,.1).sq(sl1+.4,1,1,.15);glut.sq(sl1+.55,1.03,.97,.1).sq(sl1+.95,1,1,.15);mira.faceAt(sl1+.95,'bored','smirk','one');mira.pose(sl1+1.0,{...S.POSES.bench,he:[0,46,0],aR:[24,4,0],eR:62},.18);glut.pose(sl1+1.12,{...S.POSES.benchG,he:[0,-46,0],aR:[24,6,0],eR:60},.18);mira.faceAt(sl1+1.3,'angry','grin');
  shot(by0,q=>{const c=mix(cam([.1,1.25,9.2],[.1,1.3,2],44),cam([.1,1.2,7.9],[.1,1.35,2],44),E.lin(seg(q,by0,sl1+1.0)));const z=E.expo(seg(q,sl1+1.25,sl1+1.5));c.p.z-=z*1.1;c.l.y+=z*.3;return c});sfx('coo',sl1+.7,{gain:-4});
  const K=sl1+2.0;S.bench[1]=K-.25;S.noWeap[1]=K-.25;S.H3=[sl1+1.3,K-.25];S.heat.key(sl1+1.3,[1.3],.2);sfx('riser',sl1+1.2,{dur:.55});S.marks.clash=K;flash(K-.25,'#ffffff',1,.45);sfx('boom_s',K-.25);S.sky.key(K-.3,[1.25],0);S.heat.key(K-.25,[1.1],0);S.wind.key(K-.25,[1],0);S.dusk=[PA,1e9];
  const X0=3.7;umb(K-.25,0,0);mira.pos(K-.25,-X0,0,0).yaw(K-.25,90).rot(K-.25,0,0,0).pose(K-.25,'stance').faceAt(K-.25,'angry','grin');glut.pos(K-.25,X0,0,0).yaw(K-.25,-90).rot(K-.25,0,0,0).pose(K-.25,'hamSide');kemal.pos(K-.25,1.75,.25,-14.4).pose(K-.25,'shock').faceAt(K-.25,'wide','o','up');npc.forEach((n,i)=>n.pos(K-.25,[-5.4,-4.2,-3,3,4.2,5.4][i],0,-10.5).pose(K-.25,'shock').faceAt(K-.25,'wide','shout','sad'));
  fx(K-.25,6.5,(u,q)=>{const p=.5*seg(q,K-.2,K+.8);S.f.aura({p:mira.at(q),t:q,power:1.2*p,color:TE,color2:0xffffff,height:3.8,radius:1.2,seed:51});S.f.aura({p:glut.at(q),t:q,power:1.2*p,color:EM,color2:GO,height:4.6,radius:1.6,seed:52})});
  move(K-.25,1.3,cam([0,1.2,19],[0,3.4,0],48),cam([0,1.0,17],[0,3.0,0],48));sfx('charge_storm',K-.2,{dur:2.4,pan:-.4});sfx('charge_forge',K-.2,{dur:2.4,pan:.4});
  const m4=K+.95;mira.pose(m4-.05,'castUp',.15,E.back);shot(m4-.08,q=>mix(cam([-X0+2.6,.6,3.2],[-X0,2.3,0],56,-.08),cam([-X0+2.3,.6,2.8],[-X0,2.4,0],54,-.04),seg(q,m4,m4+1.3)));const t_17=say('m4',m4,{big:1});fx(m4,LN.m4.dur+.4,(u,q)=>S.f.orb({p:V(-X0+.1,3.6,0),t:q,r:.35+.4*u,color:TE,core:0xffffff,seed:5}));
  const g4=t_17+.12;glut.F.loud=1;glut.pose(g4-.05,'hamUp',.2,E.back);shot(g4-.08,q=>mix(cam([X0-3.0,.6,3.8],[X0,2.8,0],58,.08),cam([X0-2.7,.6,3.4],[X0,2.9,0],56,.04),seg(q,g4,g4+1.3)));const t_18=say('g4',g4,{big:1});fx(g4,LN.g4.dur+.4,(u,q)=>S.f.orb({p:V(X0+.3,4.6,0),t:q,r:.4+.45*u,color:EM,core:0xfff0c0,seed:6}));
  S.cards.push({t0:m4,t1:g4-.1,txt:['LETZTER','BLITZ!'],c:'#19d3c5',c2:'#eafffb',ink:'#06202b',small:1},{t0:g4,t1:t_18+.12,txt:['LETZTER','SCHLAG!'],c:'#ff5a1f',c2:'#ffe9b0',ink:'#2a0800',small:1});
  const bm=t_18+.15;S.marks.beam=bm;mira.pose(bm-.02,'thrust',.08);glut.pose(bm-.02,'hamSwing',.08);sfx('boom_l',bm);sfx('beam_loop',bm,{dur:4.6});flash(bm,'#ffffff',.8,.3);impact(bm,3);radial(bm,.3,.5);
  // beams creep towards the middle
  const n11=bm+1.15;const t_19=say('n11',n11);const om=t_19+.55;S.marks.oma=om;const stop=om;const reach=q=>q<n11?lerp(.0,.46,E.out3(seg(q,bm,bm+.55))):lerp(.46,.64,seg(q,n11,om-.1));
  const by=1.55;fx(bm,om-bm,(u,q)=>{const r=reach(q)*(X0-1.5)*.92,j=.06*Math.sin(q*40);const ml=V(-X0+1.5,by,0),gr=V(X0-1.5,by,0),mt=V(-X0+1.5+r,by+j,0),gt=V(X0-1.5-r,by-j,0);S.f.beam({from:ml,to:mt,t:q,power:1,color:TE,core:0xffffff,width:.85});S.f.beam({from:gr,to:gt,t:q,power:1,color:EM,core:0xfff0c0,width:.85});S.f.orb({p:mt,t:q,r:.42,color:TE,core:0xffffff,seed:7});S.f.orb({p:gt,t:q,r:.42,color:EM,core:0xfff0c0,seed:8});});
  shot(bm,q=>mix(cam([-2.5,1.6,19],[0,2.3,0],50,-.04),cam([1.5,1.3,17.2],[0,2.1,0],48,.04),E.io(seg(q,bm,n11))));for(let i=0;i<14;i++)shake(bm+i*.25,.09,.3);sfx('riser',n11-.2,{dur:om-n11+.2});
  ben.pos(bm,0,0,.0).yaw(bm,0).rot(bm,0,0,0).pose(bm,'sneak').faceAt(bm,'worry','wavy','sad');S.bush.key(bm,[.95,0,-.35],0);S.plant2=[bm,om+9];
  ben.pose(n11+.1,'idle',.2).pose(n11+.45,'shock',.2,E.back).faceAt(n11+.1,'wide','wavy','sad').faceAt(n11+LN.n11.dur*.6,'squeeze','grin','sad');shot(n11-.05,q=>mix(cam([0,1.5,6.0],[0,1.45,0],46),cam([0,1.5,3.7],[0,1.5,0],42),E.in2(seg(q,n11,om))));radial(om-.7,.0,.1);
  // ============ 13 OMA
  sfx('vinyl_stop',om);S.white=[om-.06,om+.32];const oR=om+.32;S.marks.omaR=oR;S.bush.key(oR,[1.0,0,-1.5],0);ben.pos(oR,.35,0,-1.5).yaw(oR,0).pose(oR,'sneak').faceAt(oR,'squeeze','grin','sad');oma.pos(oR,0,0,0).yaw(oR,0).pose(oR,'halt').faceAt(oR,'closed','flat').faceAt(oR+.9,'bored','flat','mad');S.roll.key(oR,[0,0,.62],0);
  const pf=oR+1.35;fx(oR,pf-oR+.25,(u,q)=>{const k=1-seg(q,pf,pf+.22),h=.98,d=.98;S.f.beam({from:V(-X0+1.5,by,0),to:V(-d,h,0),t:q*.25,power:.8*k,color:TE,core:0xffffff,width:.7});S.f.beam({from:V(X0-1.5,by,0),to:V(d,h,0),t:q*.25,power:.8*k,color:EM,core:0xfff0c0,width:.7});S.f.shockwave({p:V(-d,h,0),normal:V(1,0,0),u:.3+(q*1.3%1)*.5,radius:1.4,color:TE});S.f.shockwave({p:V(d,h,0),normal:V(1,0,0),u:.3+((q*1.3+.5)%1)*.5,radius:1.4,color:EM})});
  shot(oR,q=>mix(cam([0,1.0,7.4],[0,1.15,0],48),cam([0,1.05,4.6],[0,1.05,0],46),E.io(seg(q,oR+.1,pf))));sfx('squeak',oR+.35);sfx('squeak',oR+.75,{rate:1.12});S.sky.key(pf,[.25],1);S.heat.key(pf,[.1],.4);S.wind.key(pf,[.1],.5);
  {const s=seed(),s2=seed();fx(pf,.8,u=>{S.f.dust({p:V(-1.1,1,0),u,seed:s,n:6,radius:.9,color:0xd8f6f2,size:.35,opacity:.7});S.f.dust({p:V(1.1,1,0),u,seed:s2,n:6,radius:.9,color:0xffd9b8,size:.35,opacity:.7})})}sfx('pop',pf,{rate:.6});sfx('pop',pf+.09,{rate:.5});word(pf,'pff.',540,560,{s:90,c:'#ffffff',r:.04,d:.9});
  mira.pos(pf-.1,-3.0,0,-.4).pose(pf-.1,'thrust').faceAt(pf-.1,'wide','o','up');glut.pos(pf-.1,3.3,0,-.4).pose(pf-.1,'hamSwing');mira.pose(pf+.5,'stand',.4);glut.pose(pf+.5,'stand',.4);
  const o1=pf+.45;oma.pose(o1-.1,'push',.3).pose(o1+.1,'cool',.25,E.back).faceAt(o1,'angry','flat');const t_20=say('o1',o1);shot(o1-.12,q=>mix(cam([.9,1.15,3.6],[0,1.08,0],44),cam([.65,1.1,3.0],[0,1.1,0],42),seg(q,o1,t_20)));for(let i=0;i<3;i++){oma.rot(o1+i*.24,0,i%2?6:-6,0,.12)}oma.rot(o1+.8,0,0,0,.15);
  const f1=t_20+.45,f2=f1+.95;oma.yaw(f1-.3,-55,.15).pose(f1-.25,'flickR',.15).yaw(f2-.4,55,.2).pose(f2-.35,'flickL',.15);oma.rot(f1-.02,14,0,0,.05).rot(f1+.1,0,0,0,.2).rot(f2-.02,14,0,0,.05).rot(f2+.1,0,0,0,.2);
  mira.pos(f1-.45,-1.6,0,-.3).yaw(f1-.45,95).pose(f1-.45,'stand').faceAt(f1-.45,'worry','wavy','sad');glut.pos(f1-.45,1.95,0,-.2).yaw(f1-.45,-95).pose(f1-.45,'stand');
  shot(f1-.42,q=>mix(cam([0,1.15,9.0],[.2,1.75,0],50),cam([0,1.3,8.5],[.2,1.85,0],50),seg(q,f1-.4,f2)));
  const launch=(f,q,dx,c)=>{const p=f.at(q-.01).add(V(-Math.sign(dx)*.3,1.2,0));sfx('flick',q-.03);sfx('boom_l',q+.03);sfx('flyaway',q+.08,{pan:dx*.02});hit(q,p,{big:2,c:0xffffff,c2:c,n:V(dx,8,-6).normalize()});boom(q,f.at(q-.01).setY(0),6,c,{sh:.7});f.pose(q,'flail',.05).pos(q,dx,46,-70,1.0,E.out2).rot(q,-1080,0,200*Math.sign(dx),1.1);const s=seed();fx(q,.7,(u,z)=>{const pts=[];for(let i=0;i<9;i++)pts.push(f.chest(clamp(z-.25+i*.031,q,q+1)));S.f.trail({points:pts,color:c,width:1.1,opacity:1-u})});f.hide(q+1.05);sfx('twinkle',q+1.25,{rate:dx<0?1:.85})};
  ben.pos(f1-.45,.2,0,-3.2).yaw(f1-.45,0).pose(f1-.45,'idle').faceAt(f1-.45,'wide','o','up');S.bush.key(f1-.45,[1.0,0,-3],0);
  launch(mira,f1,-16,TE);launch(glut,f2,15,EM);word(f1,'*schnipp*',330,1010,{s:92,c:'#fff',r:-.1});word(f2,'*schnipp*',750,1010,{s:92,c:'#fff',r:.1});
  const sk=f2+.42;S.stars=[[f1+1.25+.0,-16],[f2+1.25,15]];S.stars[0][0]=Math.max(f1+1.25,sk+.35);shot(sk,q=>cam([0,2.2,8],[0,24,-32],52,.02*Math.sin(q*2)));ben.pose(sk,'shock',.2);
  // ============ 14 END
  const Z=sk+1.75;S.marks.end=Z;S.sky.key(Z-.02,[0],0);S.dusk[1]=Z;S.heat.key(Z,[0],0);S.bush.key(Z,[0,-50,0],0);npc.forEach((n,i)=>n.pos(Z,[-4.6,-3.4,-6,3.6,4.8,6][i],0,-9.8+(i%2)*.8).yaw(Z,[60,40,60,-40,-60,-60][i]).pose(Z,'shock').faceAt(Z,'star','o','up'));kemal.pos(Z,.0,.25,-14.1).yaw(Z,0).pose(Z,'reach').faceAt(Z,'happy','smile');
  oma.pos(Z,0,0,-11.2).yaw(Z,180).pose(Z,'reach').rot(Z,0,0,0).faceAt(Z,'happy','smile');S.roll.key(Z,[.95,0,-10.9],0);S.don.key(Z,[0,1.42,-12.4],0).key(Z+.35,[0,1.25,-11.75],.5,E.io);ben.hide(Z);const t_21=say('o2',Z+.25);sfx('ding',Z+.05);S.omaCarry=[Z+.85,1e9];
  move(Z,t_21-Z+.6,cam([2.6,1.7,-8.2],[.1,1.45,-12.2],48),cam([1.9,1.6,-8.9],[.05,1.45,-12.2],46),E.lin);
  const Q=t_21+.5;S.marks.ben=Q;ben.pos(Q,.45,0,4.2).yaw(Q,-6).pose(Q,'idle').rot(Q,0,0,0).faceAt(Q,'bored','flat','sad');const n12=Q+.15;const t_22=say('n12',n12,{onscreen:1});ben.pose(n12+.2,'point',.25,E.back).pose(n12+1.6,'idle',.3).faceAt(n12+.1,'open','flat','one').faceAt(t_22+.05,'bored','wavy','sad');
  oma.pos(Q,-3.4,0,.6).pos(Q+.05,3.8,0,.6,t_22-Q+.9,E.lin).yaw(Q,90).pose(Q,'push').walk(Q,.55).faceAt(Q,'happy','smile');S.rollWith=[Q,1e9];S.omaCarry=[Z+.85,1e9,Q];for(let q=Q+.2;q<t_22+.6;q+=.55)sfx('squeak',q,{gain:-9,rate:1+.1*hash(q)});
  shot(Q,q=>mix(cam([.5,1.5,8.6],[.3,1.4,4.2],42),cam([.4,1.5,8.0],[.3,1.42,4.2],40),seg(q,Q,t_22)));
  const k1=t_22+.35;kemal.pos(k1-.1,-1.0,.25,-14.0).pose(k1-.1,'wave',.2).faceAt(k1-.1,'happy','smile');kemal.F.loud=1;const t_23=say('k1',k1);S.don.key(k1-.1,[0,-60,0],0);oma.hide(k1-.08);S.roll.key(k1-.1,[0,-50,0],0);S.rollWith[1]=k1-.1;S.omaCarry[1]=k1-.1;S.newSign=k1-.1;npc.forEach((n,i)=>n.hide(k1-.1));
  ben.pos(k1-.1,.12,0,-9.2).yaw(k1-.1,180).pose(k1-.1,'idle').faceAt(k1-.1,'open','flat');move(k1-.1,1.2,cam([.7,2.0,-2.6],[.05,2.25,-13],48),cam([.4,1.8,-3.2],[.05,2.1,-13],47),E.lin);
  // both fighters crash into the queue
  const c1=t_23+.1,c2=c1+.42;for(const [f,q,x] of[[mira,c1,-1.28],[glut,c2,1.55]]){f.pos(q-.35,x*1.5,16,-9.4).rot(q-.35,0,0,0).pose(q-.35,'flail').yaw(q-.35,180-0).pos(q-.33,x,0,-9.2,.33,E.in2).pose(q,'land',.05).pose(q+.35,'stand',.25,E.back);boom(q,V(x,0,-9.2),3.4,x<0?TE:EM,{sh:.5});sfx('crash_land',q,{pan:x*.3});sfx('boom_s',q)}umb(c1-.4,0,0);
  mira.faceAt(c1,'angry','grin');const fin=c2+.6;kemal.pose(fin-.2,'crossed',.2);mira.yaw(fin,90,.12);glut.yaw(fin,-90,.12);ben.yaw(fin+.05,0,.2).faceAt(fin+.05,'bored','flat','sad');shot(fin-.12,q=>mix(cam([.1,1.5,.2],[.15,1.95,-9.4],46),cam([.1,1.5,-1.0],[.15,1.85,-9.4],44),E.io(seg(q,fin,fin+1.3))));sfx('whoosh_s',fin-.1);sfx('stomach',fin+.45);sfx('ding',fin+1.25);word(fin+.5,'GRUMMEL',540,1130,{s:95,c:'#ffb13c',r:-.04,d:.9});
  fx(fin,2,(u,q)=>{S.f.aura({p:mira.at(q),t:q,power:.5*seg(q,fin,fin+.4),color:TE,color2:0xffffff,height:3,radius:.8,seed:71});S.f.aura({p:glut.at(q),t:q,power:.5*seg(q,fin,fin+.4),color:EM,color2:GO,height:3.4,radius:1.1,seed:72})});
  S.duration=fin+2.0;S.marks.fin=fin;
  S.music=[['town',0,aber],['tension',aber,F],['fight',F,ch],['storm',ch,Y],['forge',Y,PA],['pause',PA,K-.25],['clash',K-.25,om],['oma',pf+.2,Q],['outro',Q,S.duration]].map(([name,t0,t1])=>({name,t0:+t0.toFixed(3),t1:+t1.toFixed(3)}));
  S.shots.sort((a_8,b)=>a_8.t-b.t);S.sfx.sort((a_8,b)=>a_8.t-b.t);
  return S }

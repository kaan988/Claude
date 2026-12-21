// DÖNER-DUELL – the two "special" worlds. Pure functions of update() arguments.
//   const storm = createStormWorld(scene); storm.update({t, reveal, power, focus, camera, yaw});  storm.lights -> what to apply
//   installTownWipe(townGroup) once: town materials then dissolve in glowing blocks as the front (radius R) passes over them.
// Hero azimuth (hurricane eye / forge sun) is -z; `yaw` (radians, about +y) turns the whole sky so a shot can always face it: yawFor(camera).
import * as THREE from 'three';
import { noiseTexture, hash } from './vfx.js';

const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
const sstep = (a, b, x) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); };
const val = v => ({ value: v });
const OUT = `\n#include <colorspace_fragment>\n`;
export const WORLD_R = 90;
/** front radius in metres for a reveal value: slow through the fight area, then races to the horizon */
export const revealRadius = r => r <= 0 ? 0 : r >= 1 ? WORLD_R : WORLD_R * (.10 * r + .90 * Math.pow(r, 2.6));
/** yaw that puts the hero of the sky straight ahead of this camera */
export function yawFor(camera) { const e = camera.matrixWorld.elements; return Math.atan2(e[8], e[10]); }

// ---------------------------------------------------------------- town dissolve
const WIPE = { value: new THREE.Vector4(0, 1, 1, 1) }, wipeSrc = {};
export function installTownWipe(rootObj) {
  const seen = new Set();
  rootObj.traverse(o => { if (!o.material) return; for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
    if (seen.has(m) || m.userData.wipe || m.isShaderMaterial) continue; seen.add(m); m.userData.wipe = true;
    const prev = m.onBeforeCompile, key = m.customProgramCacheKey ? m.customProgramCacheKey.bind(m) : null, k0 = key ? key() : '';
    m.onBeforeCompile = function (s, r) { if (prev) prev.call(this, s, r); s.uniforms.uWipe = WIPE;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWipeP;').replace('#include <project_vertex>', `#include <project_vertex>
        { vec4 q_=vec4(transformed,1.);
        #ifdef USE_INSTANCING
          q_=instanceMatrix*q_;
        #endif
        vWipeP=(modelMatrix*q_).xyz; }`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWipeP; uniform vec4 uWipe;
        float wipeD(){ vec3 b=floor(vWipeP/.42+.001); float h=fract(sin(dot(b,vec3(12.99,78.23,37.72)))*43758.55); return length((b+.5)*.42)+h*2.2-uWipe.x; }`)
        .replace('void main() {', 'void main() {\n float wd_=uWipe.x>0.?wipeD():9.; if(wd_<0.) discard;')
        .replace('#include <tonemapping_fragment>', 'gl_FragColor.rgb+=uWipe.yzw*2.6*pow(max(0.,1.-wd_/1.3),2.)*step(.001,uWipe.x);\n#include <tonemapping_fragment>'); };
    m.customProgramCacheKey = () => k0 + '|wipe'; m.needsUpdate = true; } });
}
function setWipe(name, R, col) { wipeSrc[name] = [R, ...col]; let b = [0, 1, 1, 1]; for (const k in wipeSrc) if (wipeSrc[k][0] > b[0]) b = wipeSrc[k]; WIPE.value.set(...b); } // largest front wins, independent of call order

// ---------------------------------------------------------------- shared pieces
function mat(uniforms, vs, fs, o = {}) { return new THREE.ShaderMaterial({ uniforms: { uN: val(noiseTexture()), ...uniforms }, vertexShader: vs, fragmentShader: fs, toneMapped: false, fog: false, ...o }); }
const add = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide };
const VS_W = `varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`;
const ROT = `uniform float uYaw; vec3 ry(vec3 d){ float c=cos(uYaw),s=sin(uYaw); return vec3(c*d.x-s*d.z,d.y,s*d.x+c*d.z); }`;
/** the old sky burns away from the horizon upwards */
const CLIMB = `uniform float uClimb; uniform vec3 uEdge; vec3 climbEdge=vec3(0.); void climb(vec3 d){ if(uClimb<1.25){ float n=texture2D(uN,d.xz*.7+d.y*.4).r; float e=d.y+(n-.5)*.34-uClimb; if(e>0.) discard; climbEdge=uEdge*3.*exp(e*16.); } }`;

function curtain(col, col2) {   // glowing wall of energy riding on the front
  const g = new THREE.CylinderGeometry(1, 1, 1, 96, 1, true); g.translate(0, .5, 0);
  const m = new THREE.Mesh(g, mat({ T: val(0), R: val(1), c1: val(new THREE.Color(col)), c2: val(new THREE.Color(col2)), A: val(1) },
    `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    `uniform sampler2D uN; uniform float T,R,A; uniform vec3 c1,c2; varying vec2 vUv; void main(){ float k=max(1.,floor(R*.45)); float x=vUv.x*k; float y=vUv.y;
       float n=textureLod(uN,vec2(x,y*.40-T*.9),3.).r,n2=textureLod(uN,vec2(x*3.,y*.8-T*1.7),2.).g; float f=1.-y*1.35+(n-.5)*1.9+(n2-.5)*.9;
       float o=smoothstep(.30,.36,f)*(1.-y),h=smoothstep(.85,.95,f),rim=smoothstep(.30,.34,f)*smoothstep(.44,.36,f); vec3 c=c1*o*.40+c1*h*.45+mix(c1,vec3(1.),.15)*rim*1.1*(1.-y)+mix(c1,c2,.5)*exp(-y*13.)*1.3;
       gl_FragColor=vec4(c,A);${OUT}}`, add)); m.renderOrder = 12; m.frustumCulled = false; return m;
}
function world(scene, name, { sky, floor, wall, extras, lights, edge, wipeCol, each }) {
  const group = new THREE.Group(); group.name = name + 'World'; group.visible = false; scene.add(group); group.add(sky, floor, wall, ...extras);
  sky.renderOrder = 2; sky.frustumCulled = floor.frustumCulled = false; floor.renderOrder = 1;
  const mats = [sky, floor, ...extras].map(m => m.material), focus0 = new THREE.Vector3();
  return { group, lights, radius: revealRadius,
    update({ t, reveal, power = 0, focus = focus0, camera = null, yaw = 0 }) {
      const rv = clamp(reveal); group.visible = rv > 0; const R = revealRadius(rv); setWipe(name, R, wipeCol); if (rv <= 0) return;
      const cl = sstep(.36, .99, rv) * 1.15 - .19;
      for (const m of mats) { const u = m.uniforms; if (u.T) u.T.value = t; if (u.uYaw) u.uYaw.value = yaw; if (u.uR) u.uR.value = rv >= 1 ? 1e4 : R; if (u.uP) u.uP.value = power; if (u.uF) u.uF.value.copy(focus); if (u.uClimb) u.uClimb.value = rv >= 1 ? 9 : cl; }
      sky.visible = cl > -.185 || rv >= 1; if (camera) sky.position.set(camera.position.x, 0, camera.position.z).multiplyScalar(.6);
      floor.scale.set(R, 1, R); wall.visible = rv < 1; wall.scale.set(R, 1.6 + 5.5 * sstep(0, 25, R) + R * .10, R); wall.material.uniforms.T.value = t; wall.material.uniforms.R.value = R; wall.material.uniforms.A.value = Math.min(1, rv * 14) * (1 - sstep(.62, .95, rv));
      each({ t, rv, R, power, focus, camera, yaw });
    } };
}
const discGeo = () => { const g = new THREE.CircleGeometry(1, 96); g.rotateX(-Math.PI / 2); g.translate(0, .02, 0); return g; };
const domeGeo = () => new THREE.SphereGeometry(WORLD_R, 48, 32);

// ================================================================ AUGE DES STURMS
const STORM_SKY = `uniform float T,uP; uniform vec4 uB0,uB1; ${ROT}
  const vec3 E=vec3(0.,.4695,-.8829); const vec2 EC=vec2(0.,-1.88);
  const vec3 HAZ=vec3(.012,.052,.078);
  vec4 cloud(vec2 q,float rad,float sp,float o){ vec2 p=q-EC; float r=length(p); float a=atan(p.y,p.x)/6.28318, l=log(r+.02);
    float n=textureLod(uN,vec2(a*2.+l*.42+T*sp,l*.52+o-T*sp*.25),0.).r, n2=textureLod(uN,vec2(a*5.+l*1.15+T*sp*2.3,l*1.5+o),0.).g; float v=n*.68+n2*.32;
    float d=r-rad+(v-.5)*.36; float al=smoothstep(0.,.09,d); float lit=exp(-max(0.,r-rad)*2.3);
    float sh=smoothstep(.34,.72,v); vec3 c=mix(vec3(.004,.007,.026),vec3(.024,.085,.135),sh*(.35+.8*lit)); c+=vec3(.16,.50,.56)*lit*smoothstep(.40,.78,v)*.60; c+=vec3(.42,.74,.76)*smoothstep(.15,.0,d)*lit*.80; return vec4(c,al); }
  float bolt(vec3 d,vec4 b){ if(b.y<=0.)return 0.; float az=atan(d.x,-d.z)-b.x; if(abs(az)>.5||d.y>.36||d.y<-.01)return 0.; float y=d.y; float o=(textureLod(uN,vec2(y*.7,b.z),0.).r-.5)*.34+(textureLod(uN,vec2(y*4.,b.z+.3),0.).g-.5)*.055;
    float x=abs(az-o); float br=abs(az-o-(.36-y)*.35*(textureLod(uN,vec2(y*2.6,b.z+.6),0.).r-.1)); return b.y*(.0016/(x+.0006)+.0007/(br+.0009))*smoothstep(.36,.28,y); }
  vec3 inEye(vec3 d,float disc){ float m=dot(d,normalize(vec3(.03,.50,-.88))); float g=max(0.,m); vec3 c=vec3(.012,.055,.115)+vec3(.08,.27,.33)*pow(g,30.)+vec3(.34,.52,.52)*pow(g,300.); float k=smoothstep(.99880,.99898,m); float cr=texture2D(uN,d.xy*1.9).g; c=mix(c,vec3(1.75,1.95,1.85)*(.62+.55*smoothstep(.35,.62,cr)),k*disc); return c; }
  float shaft(vec3 d){ float az=atan(d.x,-d.z); float w=.10+.20*(1.-smoothstep(-.05,.47,d.y)); float x=az/w; float s=texture2D(uN,vec2(az/w*.22,.13+T*.006)).r; return exp(-x*x*1.3)*(.35+.95*smoothstep(.38,.70,s))*smoothstep(.56,.30,d.y); }
`;
export function createStormWorld(scene) {
  const B0 = val(new THREE.Vector4()), B1 = val(new THREE.Vector4());
  const sky = new THREE.Mesh(domeGeo(), mat({ T: val(0), uP: val(0), uYaw: val(0), uB0: B0, uB1: B1, uClimb: val(9), uEdge: val(new THREE.Color(0x19d3c5)) }, VS_W,
    `uniform sampler2D uN; varying vec3 vW; ${STORM_SKY} ${CLIMB}
     void main(){ vec3 d=normalize(vW-cameraPosition); climb(d); d=ry(d); float y=max(d.y,.012); vec2 q=d.xz/y; vec3 c;
       if(d.y<.05){ c=vec3(.012,.04,.075); } else {
         vec4 k=cloud(q*.80,.46,.030,.13); c=k.rgb*.70; float a=k.a;
         if(a<.99){ k=cloud(q*.91,.56,.022,.47); c=c*a+k.rgb*k.a*(1.-a)*.95; float a2=1.-(1.-a)*(1.-k.a); if(a2<.99){ vec4 k2=cloud(q*1.02,.66,.015,.81); c+=(1.-a2)*mix(inEye(d,1.),k2.rgb*1.4,k2.a); } } else c*=a; }
       float hz=exp(-max(0.,d.y)*8.5); float az=atan(d.x,-d.z); float cur=texture2D(uN,vec2(az*1.6+d.y*.35,d.y*.35+.2)).g; c=mix(c,HAZ*(.55+1.1*cur),hz*.92);
       c+=vec3(.10,.36,.40)*exp(-abs(d.y-.012)*30.)*(.25+.75*exp(-az*az*3.));
       c+=vec3(.42,.92,.95)*shaft(d)*(.17+.10*uP);
       float f0=uB0.y*exp(-pow((az-uB0.x)*2.6,2.)), f1=uB1.y*exp(-pow((az-uB1.x)*2.6,2.)); float cl=.35+1.3*smoothstep(.35,.75,cur); c+=vec3(.30,.42,.80)*(f0+f1)*cl*exp(-abs(d.y-.22)*4.)*.75;
       c+=vec3(.75,.95,1.25)*min(6.,bolt(d,uB0)+bolt(d,uB1)); 
       gl_FragColor=vec4(c+climbEdge,1.);${OUT}}`, { side: THREE.BackSide }));
  const floor = new THREE.Mesh(discGeo(), mat({ T: val(0), uP: val(0), uYaw: val(0), uB0: B0, uB1: B1, uR: val(1), uF: val(new THREE.Vector3()) }, VS_W,
    `uniform sampler2D uN; varying vec3 vW; uniform float uR; uniform vec3 uF; ${STORM_SKY}
     vec3 lite(vec3 d){ d=ry(d); float y=max(d.y,.03); vec2 p=d.xz/y*.95-EC; float r=length(p); vec3 c=mix(inEye(d,.12)*1.25,vec3(.008,.028,.058)+vec3(.11,.34,.38)*exp(-max(0.,r-.55)*2.4),smoothstep(.42,.62,r)); c=mix(c,HAZ*.9,exp(-y*7.)); c+=vec3(.42,.92,.95)*shaft(d)*.17; float az=atan(d.x,-d.z);
       c+=vec3(.5,.7,1.1)*(uB0.y*exp(-pow((az-uB0.x)*7.,2.))+uB1.y*exp(-pow((az-uB1.x)*7.,2.)))*exp(-y*5.)*.7; return c; }
     vec3 rip(vec2 p,float s,float o){ vec2 g=p/s; vec2 id=floor(g); vec2 f=fract(g)-.5; float h=fract(sin(dot(id,vec2(127.1,311.7))+o)*43758.5); float h2=fract(h*57.3); float ph=T*(.7+.5*h2)+h; float k=fract(ph); float cyc=floor(ph); vec2 c=vec2(fract(h*31.+cyc*.37)-.5,fract(h*71.+cyc*.61)-.5)*.42; vec2 v=f-c; float r=length(v); float R=k*.42; float e=(r-R)/.045; float w=exp(-e*e)*(1.-k)*(1.-k); return vec3(v/(r+.001)*w*-e,w); }
     void main(){ vec2 p=vW.xz; vec3 V=vW-cameraPosition; float D=length(V); V/=D; float r0=length(p); if(r0>uR)discard;
       vec4 n=texture2D(uN,p*.055+vec2(T*.012,-T*.02)), m=texture2D(uN,p*.21+vec2(-T*.03,T*.022)); vec2 nn=(n.rg-.5)*.16+(m.gr-.5)*.10; float hl=0.;
       if(D<30.){ float fa=smoothstep(30.,12.,D); vec3 a=rip(p,1.5,0.)+rip(p+7.7,.95,3.)*.7; nn+=a.xy*.34*fa; hl=a.z*fa; }
       vec2 q=p-uF.xz; float qr=length(q); float wv=sin(qr*2.6-T*7.)*exp(-qr*.16)*(.25+.75*uP); nn+=q/(qr+.01)*wv*.075; 
       float an=atan(p.y,p.x)/6.28318,l=log(r0+1.); float sp=textureLod(uN,vec2(an*3.+l*.8-T*.05,l*.9+T*.04),0.).r; float foam=smoothstep(.60,.66,sp)*smoothstep(.76,.68,sp);
       vec3 N=normalize(vec3(nn.x,1.,nn.y)); vec3 Rf=reflect(V,N); Rf.y=abs(Rf.y)+.01; float F=.10+.90*pow(1.-max(0.,-V.y),3.2);
       vec3 c=vec3(.004,.016,.030)+vec3(.0,.05,.06)*smoothstep(.4,.8,n.r); c+=lite(normalize(Rf))*F*1.15; c+=vec3(.25,.70,.72)*hl*.26; c+=vec3(.12,.42,.45)*foam*(.14+.5*uP)*smoothstep(40.,8.,r0)*(.5+wv*.5);
       c+=vec3(.35,.8,.8)*smoothstep(.86,1.,wv)*exp(-qr*.2)*uP*.6; c+=vec3(.14,.36,.38)*exp(-r0*r0*.06)*.18;
       c=mix(c,HAZ*1.1+vec3(.02,.075,.085),smoothstep(28.,85.,D)); 
       float e=uR-r0; c+=vec3(.10,.83,.77)*1.5*exp(-e*1.5)+vec3(1.3)*exp(-e*7.);
       gl_FragColor=vec4(c,1.);${OUT}}`));
  // floating splinters of water
  const NS = 54, og = new THREE.OctahedronGeometry(1, 0), g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', og.attributes.position); g.setAttribute('normal', (og.computeVertexNormals(), og.attributes.normal));
  const iA = new Float32Array(NS * 4), iB = new Float32Array(NS * 4); for (let i = 0; i < NS; i++) { const an = hash(i, 1, 40) * 6.283, r = 5.5 + 24 * Math.pow(hash(i, 2, 40), 1.4), y = 1 + 13 * hash(i, 3, 40); iA.set([Math.cos(an) * r, y, Math.sin(an) * r, .10 + .035 * r * (.4 + hash(i, 4, 40))], i * 4); iB.set([hash(i, 5, 40), hash(i, 6, 40), hash(i, 7, 40), 1.6 + 2.6 * hash(i, 8, 40)], i * 4); }
  g.setAttribute('iA', new THREE.InstancedBufferAttribute(iA, 4)); g.setAttribute('iB', new THREE.InstancedBufferAttribute(iB, 4));
  const shards = new THREE.Mesh(g, mat({ T: val(0), uR: val(1), uP: val(0), uYaw: val(0) },
    `attribute vec4 iA,iB; uniform float T,uR,uP; varying vec3 vN,vV; varying float vY; void main(){ float r0=length(iA.xz); float s=iA.w*smoothstep(r0,r0+5.,uR); float a=iB.x*6.28+T*(.25+.5*iB.y)*(1.+uP); float b=(iB.z-.5)*1.3; float ca=cos(a),sa=sin(a),cb=cos(b),sb=sin(b);
       vec3 p=position*vec3(1.,iB.w,.62), n=normalize(normal/vec3(1.,iB.w,.62)); p.xy=mat2(cb,sb,-sb,cb)*p.xy; n.xy=mat2(cb,sb,-sb,cb)*n.xy; p.xz=mat2(ca,sa,-sa,ca)*p.xz; n.xz=mat2(ca,sa,-sa,ca)*n.xz;
       float o=T*.10*(1.-.4*iB.y); vec3 c=iA.xyz; c.xz=mat2(cos(o),sin(o),-sin(o),cos(o))*c.xz; c.y+=sin(T*.8+iB.x*20.)*.25; vec3 w=c+p*s; w=mix(c,w,smoothstep(1.8,4.5,length(cameraPosition-c))); vN=n; vV=cameraPosition-w; vY=position.y; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`,
    `${ROT} varying vec3 vN,vV; varying float vY; void main(){ vec3 N=normalize(vN),V=normalize(vV); if(dot(N,V)<0.)N=-N; float f=pow(1.-abs(dot(N,V)),2.); vec3 M=normalize(vec3(sin(-uYaw)*0.,.47,-.88)); vec3 R=reflect(-V,N); float s=pow(max(0.,dot(ry(R),M)),10.);
       vec3 c=mix(vec3(.010,.055,.09),vec3(.07,.30,.35),smoothstep(-.6,.9,N.y+vY*.3)); c+=vec3(.25,.60,.62)*f*.8+vec3(1.5,1.7,1.6)*s; float tr=pow(max(0.,dot(ry(-V),M)),6.); c+=vec3(.35,.85,.85)*tr*.35; gl_FragColor=vec4(c,.80+.2*f);${OUT}}`, { transparent: true, side: THREE.FrontSide, depthWrite: true }));
  shards.frustumCulled = false; shards.renderOrder = 6;
  const strike = (t, k, power) => { const P = .85 + .35 * k, w = Math.floor(t / P + k * .37), f = (t / P + k * .37) - w; const on = hash(w, k, 61) < .55 + .4 * power; const e = on ? Math.exp(-f * 6) * (f < .18 && Math.floor(t * 30) % 3 === 1 ? .35 : 1) : 0; return [(hash(w, k, 62) - .5) * 1.25, e * (.8 + .5 * power), hash(w, k, 63), 0]; };
  return world(scene, 'storm', { sky, floor, wall: curtain(0x19d3c5, 0xd8fffb), extras: [shards], wipeCol: [.10, .83, .77],
    lights: { sky: 0xbfe4ee, ground: 0x16324c, hemiIntensity: 1.0, key: 0xd6fbff, keyIntensity: 2.6, keyDir: new THREE.Vector3(.15, .75, -.62).normalize(), fog: 0x0c2b3a, fogDensity: .012, fill: 0xe2f4ff, fillIntensity: 1.1, fillDir: new THREE.Vector3(-.5, .5, .7).normalize() },
    each({ t, power }) { B0.value.fromArray(strike(t, 0, power)); B1.value.fromArray(strike(t, 1, power)); } });
}

// ================================================================ SONNENSCHMIEDE
const FORGE = `uniform float T,uP; ${ROT} const vec3 S=vec3(0.,.3256,-.9455); const float SR=.168;
  vec3 hot(float h){ return vec3(.95,.095,.008)*smoothstep(.0,.45,h)+vec3(.95,.48,.03)*smoothstep(.38,.85,h)+vec3(.7,.75,.35)*smoothstep(.82,1.2,h); }`;
export function createForgeWorld(scene) {
  const sky = new THREE.Mesh(domeGeo(), mat({ T: val(0), uP: val(0), uYaw: val(0), uClimb: val(9), uEdge: val(new THREE.Color(0xff5a1f)) }, VS_W,
    `uniform sampler2D uN; varying vec3 vW; ${FORGE} ${CLIMB}
     // gear ring lying in a plane through the sun: rgb + alpha, t in w-out
     vec4 gear(vec3 d,vec3 A,vec3 B,float r0,float r1,float nT,float sp,float off,out float tt){ vec3 N=cross(A,B); vec3 C=S+N*off; tt=dot(C,N)/dot(d,N); if(tt<0.)return vec4(0.); vec3 P=d*tt-C; vec2 q=vec2(dot(P,A),dot(P,B)); float r=length(q); if(r<r0-.01||r>r1*1.16)return vec4(0.);
       float a=atan(q.y,q.x)/6.28318+T*sp; float th=abs(fract(a*nT)-.5)*2.; float ro=r1*(1.+.085*smoothstep(.42,.56,th)); float k=(r-r0)/(r1-r0); float al=smoothstep(r0,r0+.0022,r)*smoothstep(ro,ro-.0022,r);
       vec2 h=vec2((fract(a*nT*.5)-.5)*6.28318*r/(nT*.5),r-mix(r0,r1,.52)); float hw=(r1-r0)*.25; al*=smoothstep(hw,hw+.002,max(abs(h.x)-hw*.9,abs(h.y))); 
       float n=textureLod(uN,q*2.2,0.).a; vec3 c=vec3(.020,.011,.010)*(1.+1.6*n)+vec3(1.1,.26,.03)*exp(-k*5.)*.8+vec3(1.1,.34,.05)*smoothstep(.006,.0,ro-r)*.35; return vec4(c,al); }
     void main(){ vec3 d=normalize(vW-cameraPosition); climb(d); d=ry(d); float b=dot(d,S); vec2 sp=vec2(d.x,dot(d,vec3(0.,.9455,.3256))); float sr=length(sp); if(b<0.)sr=2.; float az=atan(d.x,-d.z);
       // smoke ceiling, underlit
       vec2 q=vec2(az*.55,d.y*1.15); float w=texture2D(uN,q*.8+vec2(T*.004,-T*.006)).g; float s=texture2D(uN,q*vec2(1.1,1.9)+w*.30+vec2(-T*.007,.3)).r; float near=exp(-max(0.,sr-SR)*4.6);
       vec3 c=mix(vec3(.005,.003,.006),vec3(.050,.013,.008),smoothstep(.35,.75,s)); c+=vec3(.24,.038,.004)*near*(.05+.80*smoothstep(.40,.74,s)); c+=vec3(1.1,.42,.07)*smoothstep(.55,.61,s)*smoothstep(.70,.62,s)*(near*.17+.02);
       // corona + rays
       float an=atan(sp.y,sp.x)/6.28318; float ry_=textureLod(uN,vec2(an*4.+T*.006,.2+sr*.12-T*.02),0.).r; float o=max(0.,sr-SR); c+=vec3(1.2,.34,.04)*exp(-o*26.)*(.7+.4*uP)+vec3(.85,.24,.03)*exp(-o*6.)*smoothstep(.46,.72,ry_)*.20;
       float fl=textureLod(uN,vec2(an*3.-T*.01,o*2.4-T*.10),0.).g; c+=vec3(1.5,.52,.06)*smoothstep(.0,.03,(fl-.44)*.12-o)*step(SR,sr)*.65;
       float ts=9.; 
       if(sr<SR&&b>0.){ vec2 e=sp/SR; float z=sqrt(1.-dot(e,e)); ts=1.-SR*z; vec2 u=e/(1.+z)*.62+vec2(T*.006,0.); vec4 n=texture2D(uN,u); float big=texture2D(uN,u*.55+vec2(.31+T*.002,.6)).g; float spot=smoothstep(.36,.28,big);
         float tilt=fract(n.a*7.)-.5; float dent=.62+.38*z+tilt*.42; vec3 pl=mix(vec3(.50,.060,.006),vec3(.92,.25,.02),clamp(dent*1.1-.40+.35*z*z,0.,1.)); float seam=smoothstep(.17,.03,n.b);
         vec3 k=pl*(.78+.35*smoothstep(.2,.6,n.b)); k=mix(k,vec3(2.3,1.45,.42),seam*.9); k=mix(k,vec3(.035,.008,.005)+vec3(1.2,.24,.02)*seam,spot*.93); k+=vec3(1.5,.55,.07)*smoothstep(.055,.0,abs(big-.365))*.55; k+=vec3(1.4,.50,.07)*pow(1.-z,2.5)*1.0; c=k*(1.+.25*uP); }
       // gear works
       float t1,t2; 
       const vec3 UP=vec3(0.,.9455,.3256); vec3 N1=normalize(S*.30+UP*.88-vec3(.30,0.,0.)), A1=normalize(cross(N1,UP.yzx)),B1=cross(N1,A1); vec4 g;
       g=gear(d,A1,B1,.232,.282,28.,.020,-.012,t1); if(t1<ts)c=mix(c,g.rgb*.6,g.a); g=gear(d,A1,B1,.232,.282,28.,.020,.0,t1); if(t1<ts)c=mix(c,g.rgb*1.3,g.a);
       vec3 N2=normalize(S*.88+UP*.26+vec3(.34,0.,0.)), A2=normalize(cross(N2,UP)),B2=cross(N2,A2); if(sr>.20&&sr<.46){ g=gear(d,A2,B2,.285,.340,36.,-.012,.014,t2); c=mix(c,g.rgb*.55,g.a); g=gear(d,A2,B2,.285,.340,36.,-.012,.0,t2); c=mix(c,g.rgb,g.a); }
       // basalt organ-pipe cliffs with lava falls
       if(d.y<.30){ for(int L=0;L<2;L++){ float fL=float(L); float K=mix(17.,11.,fL); float x=az*K+fL*3.7; float id=floor(x), f=fract(x); float h1=fract(sin(id*12.99+fL*7.)*43758.55), h2=fract(h1*91.7); float hgt=(mix(.030,.085,fL)+mix(.075,.135,fL)*h1*(.35+1.3*texture2D(uN,vec2(id/K*.21,.4+fL*.3)).r))*smoothstep(.02,.34,abs((id+.5-fL*3.7)/K)+.10); float y=d.y;
           if(y<hgt){ float edge=smoothstep(.0,.10,f)*smoothstep(1.,.90,f); vec3 k=mix(vec3(.050,.016,.010),vec3(.014,.007,.008),fL)*(.5+edge*.8); k+=vec3(.75,.20,.03)*smoothstep(.010,.0,hgt-y)*(.5+.6*near); k+=vec3(.55,.12,.015)*exp(-max(0.,y)*mix(30.,42.,fL))*mix(1.,.6,fL);
             if(h2>.74){ float n=textureLod(uN,vec2(f*.10+h1,y*1.6+T*.22),0.).r; float wd=.20+.14*n; float m=smoothstep(wd,wd-.12,abs(f-.5)); k=mix(k,hot(.10+1.0*n+.20*exp(-y*30.))*.85,m); } c=k; } } }
       c+=vec3(1.1,.22,.02)*exp(-abs(d.y)*42.)*.55;
       gl_FragColor=vec4(c+climbEdge,1.);${OUT}}`, { side: THREE.BackSide }));
  const floor = new THREE.Mesh(discGeo(), mat({ T: val(0), uP: val(0), uYaw: val(0), uR: val(1), uF: val(new THREE.Vector3()) }, VS_W,
    `uniform sampler2D uN; varying vec3 vW; uniform float uR; uniform vec3 uF; ${FORGE}
     void main(){ vec2 p=vW.xz; float r0=length(p); if(r0>uR)discard; vec3 V=vW-cameraPosition; float D=length(V); V/=D; vec4 n=texture2D(uN,p*.043+.17); float big=texture2D(uN,p*.017+vec2(T*.004,.3)).r; vec4 fi=texture2D(uN,p*.19);
       float flow=texture2D(uN,p*.10+vec2(T*.035,-T*.05)+n.b*.1).g; float qr=length(p-uF.xz); float pulse=pow(.5+.5*sin(qr*.9-T*4.2),6.)*exp(-qr*.05)*uP;
       float wd=.055+.15*smoothstep(.40,.72,big)+.06*pulse; float v=smoothstep(wd,wd*.30,n.b); float h=v*(.28+.85*flow+.35*pulse);
       float id=n.a; vec3 N=normalize(vec3((fract(id*13.)-.5)*.16+(fi.r-.5)*.30,1.,(fract(id*29.)-.5)*.16+(fi.g-.5)*.30)); vec3 Sd=S; vec3 Rf=ry(reflect(V,N)); float g=max(0.,dot(Rf,S));
       vec3 c=mix(vec3(.010,.008,.010),vec3(.040,.028,.026),id*.6+fi.r*.5); c+=vec3(1.25,.42,.07)*(pow(g,9.)*.022+pow(g,60.)*.13)*(.2+1.2*fi.r); c*=smoothstep(wd*.8,wd+.10,n.b)*.8+.2; float lip=smoothstep(wd+.13,wd+.03,n.b)*(1.-v); c+=vec3(.80,.12,.012)*lip*.45; c=mix(c,hot(h)*1.12,v);
       c+=vec3(.55,.15,.02)*exp(-r0*r0*.03)*.10; c=mix(c,vec3(.34,.065,.009)+hot(h)*v*.35,smoothstep(22.,86.,D)*.85);
       float e=uR-r0; c+=vec3(1.6,.30,.03)*1.3*exp(-e*1.4)+vec3(1.8,1.6,1.)*exp(-e*7.); gl_FragColor=vec4(c,1.);${OUT}}`));
  // floating basalt blocks
  const NC = 120, bg = new THREE.BoxGeometry(1, 1, 1).toNonIndexed(), g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', bg.attributes.position); g.setAttribute('normal', bg.attributes.normal);
  const iA = new Float32Array(NC * 4), iB = new Float32Array(NC * 4); for (let i = 0; i < NC; i++) { const an = hash(i, 1, 50) * 6.283, k = hash(i, 2, 50), r = 10 + 46 * k * k, y = 2.6 + (6 + r * .42) * hash(i, 3, 50); iA.set([Math.cos(an) * r, y, Math.sin(an) * r, (.22 + .055 * r * Math.pow(hash(i, 4, 50), 1.7))], i * 4); iB.set([hash(i, 5, 50), hash(i, 6, 50), hash(i, 7, 50), .5 + .7 * hash(i, 8, 50)], i * 4); }
  g.setAttribute('iA', new THREE.InstancedBufferAttribute(iA, 4)); g.setAttribute('iB', new THREE.InstancedBufferAttribute(iB, 4));
  const blocks = new THREE.Mesh(g, mat({ T: val(0), uR: val(1), uP: val(0), uYaw: val(0) },
    `attribute vec4 iA,iB; uniform float T,uR; varying vec3 vN,vP,vV,vO; varying float vS; void main(){ float r0=length(iA.xz); float k=smoothstep(r0,r0+7.,uR); float a=iB.x*6.28+T*.12*(iB.y-.5), b=(iB.z-.5)*.9+sin(T*.4+iB.x*9.)*.08; float ca=cos(a),sa=sin(a),cb=cos(b),sb=sin(b); vec3 dm=vec3(1.,iB.w,.75+.4*iB.y);
       vec3 p=position*dm*iA.w, n=normal; vO=normal; vP=position*dm; p.xy=mat2(cb,sb,-sb,cb)*p.xy; n.xy=mat2(cb,sb,-sb,cb)*n.xy; p.xz=mat2(ca,sa,-sa,ca)*p.xz; n.xz=mat2(ca,sa,-sa,ca)*n.xz; vec3 w=iA.xyz; w.y=mix(-2.,w.y+sin(T*(.5+.5*iB.y)+iB.x*30.)*.35,k); w+=p*k*smoothstep(2.,5.,length(cameraPosition-w)); vN=n; vV=cameraPosition-w; vS=iB.x*7.; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`,
    `uniform sampler2D uN; ${FORGE} varying vec3 vN,vP,vV,vO; varying float vS; void main(){ vec3 N=normalize(vN),V=normalize(vV); vec2 q=abs(vO.y)>.5?vP.xz:abs(vO.x)>.5?vP.zy:vP.xy; vec4 n=texture2D(uN,q*.16+vS); vec3 Nr=ry(N); float l=max(0.,dot(Nr,S)); float f=pow(1.-max(0.,dot(N,V)),3.);
       vec3 c=mix(vec3(.018,.013,.015),vec3(.05,.036,.034),n.r)*(.7+max(0.,N.y)); c+=vec3(1.1,.34,.05)*(l*.35+f*.5*max(0.,dot(ry(-V),S))); c+=vec3(.9,.20,.02)*max(0.,-N.y)*.45; float s=smoothstep(.12,.02,n.b); c=mix(c,hot(.45+.5*n.g+.2*uP),s*(.55+.45*max(0.,-N.y+.4))); 
       c=mix(c,vec3(.20,.045,.008),smoothstep(20.,80.,length(vV))*.5); gl_FragColor=vec4(c,1.);${OUT}}`));
  blocks.frustumCulled = false; blocks.renderOrder = 1;
  const NE = 280, pl = new THREE.PlaneGeometry(2, 2), eg = new THREE.InstancedBufferGeometry(); eg.index = pl.index; eg.setAttribute('position', pl.attributes.position); const h = new Float32Array(NE * 4); for (let i = 0; i < NE * 4; i++) h[i] = hash(i, 9, 51); eg.setAttribute('iH', new THREE.InstancedBufferAttribute(h, 4));
  const embers = new THREE.Mesh(eg, mat({ T: val(0), uR: val(1), uF: val(new THREE.Vector3()), uP: val(0) },
    `attribute vec4 iH; uniform float T,uR; uniform vec3 uF; varying vec2 vU; varying float vA,vH; void main(){ vec3 B=vec3(30.,15.,30.); vec3 q=iH.xyz*B; q.y+=T*(1.+2.2*iH.w); q.x+=sin(T*1.1+iH.w*40.)*.7; q.z+=cos(T*.9+iH.x*40.)*.7; vec3 o=vec3(uF.x,7.4,uF.z); vec3 w=mod(q-o+B*.5,B)-B*.5+o; vec4 v=viewMatrix*vec4(w,1.); float s=(.018+.05*iH.w*iH.w*iH.w)*(1.+.0*T); v.xy+=vec2(position.x*s,position.y*s*1.7); vU=position.xy; float D=-v.z; vA=smoothstep(.6,2.,D)*step(length(w.xz),uR)*smoothstep(15.,9.,w.y)*(.55+.45*sin(T*7.+iH.x*90.)); vH=iH.y; gl_Position=projectionMatrix*v; }`,
    `varying vec2 vU; varying float vA,vH; void main(){ float d=abs(vU.x)+abs(vU.y); if(d>1.)discard; gl_FragColor=vec4(mix(vec3(2.4,.55,.06),vec3(2.8,1.7,.5),vH),vA*smoothstep(1.,.3,d));${OUT}}`, add)); embers.frustumCulled = false; embers.renderOrder = 23;
  return world(scene, 'forge', { sky, floor, wall: curtain(0xff5a1f, 0xffd98a), extras: [blocks, embers], wipeCol: [1.5, .42, .07],
    lights: { sky: 0xffcfa0, ground: 0x8a2a10, hemiIntensity: .9, key: 0xffb45a, keyIntensity: 3.2, keyDir: new THREE.Vector3(.12, .55, -.82).normalize(), fog: 0x3a1208, fogDensity: .012, fill: 0xffdcc0, fillIntensity: 1.1, fillDir: new THREE.Vector3(-.5, .5, .7).normalize() },
    each() {} });
}

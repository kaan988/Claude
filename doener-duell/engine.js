// helpers, keyframe tracks, post chain
import * as THREE from 'three';
export const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
export const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x));
export const lerp=(a,b,u)=>a+(b-a)*u;
export const seg=(t,a,b)=>clamp((t-a)/(b-a));
export const hash=(n)=>{const s=Math.sin(n*127.1+311.7)*43758.5453;return s-Math.floor(s)};
export const E={
  lin:x=>x, in2:x=>x*x, out2:x=>1-(1-x)**2, io:x=>x<.5?4*x*x*x:1-((-2*x+2)**3)/2, in3:x=>x*x*x, out3:x=>1-(1-x)**3,
  in4:x=>x**4, expo:x=>x>=1?1:1-2**(-10*x), inexpo:x=>x<=0?0:2**(10*x-10),
  back:x=>{const c=1.9;return 1+(c+1)*(x-1)**3+c*(x-1)**2}, elastic:x=>x<=0?0:x>=1?1:2**(-9*x)*Math.sin((x*8-.75)*2.094)+1,
  hold:x=>x>0?1:0 };
export const noise1=(t,s=0)=>{const i=Math.floor(t),f=t-i,u=f*f*(3-2*f);return lerp(hash(i+s*57.3),hash(i+1+s*57.3),u)*2-1};

// ---- track: list of keys per channel; each key eases from the value at its start to its target, then holds
export class Track{
  constructor(v0){this.k=[{t:-1e9,d:0,e:E.lin,from:v0,to:v0}]}
  key(t,to,d=.2,e=E.out3,arc=0){ this.k.push({t,d,e,to,arc}); this.k.sort((a,b)=>a.t-b.t); this.dirty=true; return this }
  build(){ for(let i=1;i<this.k.length;i++){this.k[i].from=this.ev(this.k[i-1],this.k[i].t)} this.dirty=false }
  ev(k,t){ const u=k.d<=0?1:k.e(clamp((t-k.t)/k.d)), r=k.to.map((b,i)=>lerp(k.from[i],b,u));
    if(k.arc){const v=k.d<=0?1:clamp((t-k.t)/k.d); r[1]+=k.arc*4*v*(1-v)} return r }
  at(t){ if(this.dirty)this.build(); let lo=0; for(let i=this.k.length-1;i>=0;i--) if(this.k[i].t<=t){lo=i;break} return this.ev(this.k[lo],t) }
}

// ---- post: HDR target -> bright/blur chain -> grade
const quadVS='varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}';
export class Post{
  constructor(r,w,h){
    this.r=r; this.w=w; this.h=h;
    const o={type:THREE.HalfFloatType,minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter};
    this.rt=new THREE.WebGLRenderTarget(w,h,{...o,samples:4,depthBuffer:true});
    this.b=[]; for(let i=0;i<4;i++){const s=2**(i+2); this.b.push([0,1].map(()=>new THREE.WebGLRenderTarget(Math.round(w/s),Math.round(h/s),{...o,depthBuffer:false})))}
    this.cam=new THREE.OrthographicCamera(-1,1,1,-1,0,1); this.sc=new THREE.Scene();
    this.q=new THREE.Mesh(new THREE.PlaneGeometry(2,2)); this.q.frustumCulled=false; this.sc.add(this.q);
    const mk=(fs,u)=>new THREE.ShaderMaterial({vertexShader:quadVS,fragmentShader:fs,uniforms:u,depthTest:false,depthWrite:false,toneMapped:false});
    this.mBright=mk(`varying vec2 v;uniform sampler2D a;uniform vec2 px;uniform float th;void main(){vec3 c=vec3(0.);
      c+=min(texture2D(a,v+px*vec2(1.,1.)).rgb,vec3(6.));c+=min(texture2D(a,v+px*vec2(-1.,1.)).rgb,vec3(6.));c+=min(texture2D(a,v+px*vec2(1.,-1.)).rgb,vec3(6.));c+=min(texture2D(a,v+px*vec2(-1.,-1.)).rgb,vec3(6.));c*=.25;
      float l=max(c.r,max(c.g,c.b)); c*=smoothstep(th,th+.7,l); gl_FragColor=vec4(c,1.);}`,{a:{value:null},px:{value:new THREE.Vector2(1/w,1/h)},th:{value:1.2}});
    this.mBlur=mk(`varying vec2 v;uniform sampler2D a;uniform vec2 d;void main(){vec3 c=texture2D(a,v).rgb*.227;
      c+=(texture2D(a,v+d*1.385).rgb+texture2D(a,v-d*1.385).rgb)*.316;c+=(texture2D(a,v+d*3.231).rgb+texture2D(a,v-d*3.231).rgb)*.0703;gl_FragColor=vec4(c,1.);}`,{a:{value:null},d:{value:new THREE.Vector2()}});
    this.mCopy=mk(`varying vec2 v;uniform sampler2D a;void main(){gl_FragColor=texture2D(a,v);}`,{a:{value:null}});
    this.u={a:{value:this.rt.texture},b0:{value:this.b[0][0].texture},b1:{value:this.b[1][0].texture},b2:{value:this.b[2][0].texture},b3:{value:this.b[3][0].texture},
      asp:{value:w/h},t:{value:0},bloom:{value:.55},expo:{value:1},radial:{value:0},cen:{value:new THREE.Vector2(.5,.5)},chroma:{value:0},vig:{value:.22},sat:{value:1.08},
      lines:{value:0},lineCol:{value:new THREE.Color(1,1,1)},flash:{value:new THREE.Vector4(1,1,1,0)},impact:{value:0},ithr:{value:.5},ic0:{value:new THREE.Color(0,0,0)},ic1:{value:new THREE.Color(1,1,1)},tint:{value:new THREE.Color(1,1,1)},fade:{value:1}};
    this.mOut=mk(`varying vec2 v;uniform sampler2D a,b0,b1,b2,b3;uniform float asp,t,bloom,expo,radial,chroma,vig,sat,lines,impact,fade,ithr;uniform vec2 cen;uniform vec3 lineCol,ic0,ic1,tint;uniform vec4 flash;
      float h1(float n){return fract(sin(n*91.7)*4371.3);} float h2(vec2 p){return fract(sin(dot(p,vec2(12.98,78.23)))*43758.5);}
      vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
      vec3 sm(vec2 p){ if(chroma<.0005) return texture2D(a,p).rgb; vec2 d=(p-cen)*chroma; return vec3(texture2D(a,p+d).r,texture2D(a,p).g,texture2D(a,p-d).b);}
      void main(){ vec3 c; if(radial>.002){ c=vec3(0.); float j=h2(v*913.+t)*.9; for(int i=0;i<9;i++){ float k=(float(i)+j)/9.; c+=min(sm(mix(v,cen,k*radial)),vec3(8.)); } c/=9.; } else c=sm(v); if(impact>.5)c=texture2D(a,v).rgb;
        c+=(texture2D(b0,v).rgb*.55+texture2D(b1,v).rgb*.6+texture2D(b2,v).rgb*.7+texture2D(b3,v).rgb*.8)*bloom*(1.-impact);
        c=aces(c*expo*.98*tint); c=pow(c,vec3(1./2.2));
        float l=dot(c,vec3(.299,.587,.114)); c=mix(vec3(l),c,sat); c=mix(c,c*c*(3.-2.*c),.28);
        vec2 q=(v-cen)*vec2(asp,1.); float r=length(q);
        if(lines>.001){ float an=atan(q.y,q.x)/6.2832+.5; float f=floor(t*15.); float L=0.; for(int i=0;i<2;i++){ float n=i==0?90.:210.; float id=floor(an*n); float w=fract(an*n)-.5; float rn=h1(id+f*17.+float(i)*53.); float st=.30+.45*h1(id*3.1+f*7.); float wd=(r-st)*.9*rn; if(rn>.45) L=max(L,smoothstep(wd,wd*.55,abs(w))*step(st,r)); } c=mix(c,lineCol,L*lines); }
        if(impact>.001){ float k=smoothstep(ithr-.03,ithr+.03,l+ (h2(floor(v*vec2(asp,1.)*300.))-.5)*.05); c=mix(c,mix(ic0,ic1,k),impact); }
        c=mix(c,flash.rgb,flash.a);
        vec2 e=v-.5; c*=1.-vig*smoothstep(.25,.85,length(e*vec2(.95,1.05))*1.25);
        c+=(h2(v*vec2(711.,1277.)+fract(t)*9.)-.5)*.025; gl_FragColor=vec4(c*fade,1.);}`,this.u);
  }
  pass(m,to){this.q.material=m;this.r.setRenderTarget(to);this.r.render(this.sc,this.cam)}
  finish(){
    this.mBright.uniforms.a.value=this.rt.texture; this.pass(this.mBright,this.b[0][0]);
    for(let i=0;i<4;i++){ const [A,B]=this.b[i]; if(i){this.mCopy.uniforms.a.value=this.b[i-1][0].texture;this.pass(this.mCopy,A)}
      this.mBlur.uniforms.a.value=A.texture;this.mBlur.uniforms.d.value.set(1/A.width,0);this.pass(this.mBlur,B);
      this.mBlur.uniforms.a.value=B.texture;this.mBlur.uniforms.d.value.set(0,1/A.height);this.pass(this.mBlur,A)}
    this.pass(this.mOut,null);
  }
}

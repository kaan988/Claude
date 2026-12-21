// DÖNER-DUELL – immediate-mode VFX. Every effect is a pure function of its arguments + the `t` given to begin().
//   const fx = createVFX(scene);  fx.begin(camera, t); fx.lightning({...}); ...; fx.end();
// Two dynamic batches (additive "glow" and alpha-blended "ink") carry all ribbons/sprites in 2 draw calls.
import * as THREE from 'three';

const TAU = Math.PI * 2;
const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
const lerp = (a, b, k) => a + (b - a) * k;
const sstep = (a, b, x) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); };
const outCubic = x => 1 - Math.pow(1 - clamp(x), 3);
const outExpo = x => x >= 1 ? 1 : 1 - Math.pow(2, -10 * x);

/** integer hash -> [0,1) */
export function hash(a, b = 0, c = 0) {
  let h = Math.imul((a | 0) + 1013, 374761393) ^ Math.imul((b | 0) + 7919, 668265263) ^ Math.imul((c | 0) + 104729, 1274126177);
  h = Math.imul(h ^ (h >>> 15), 2246822519); h = Math.imul(h ^ (h >>> 13), 3266489917);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
const sh = (a, b, c) => hash(a, b, c) * 2 - 1;

// ---------------------------------------------------------------- baked noise
let _noise = null;
/** Tileable 512² RGBA noise. R,G = independent fbm (contrast-stretched), B = cell edges (0 on the edge), A = per-cell id/fine grain */
export function noiseTexture() {
  if (_noise) return _noise;
  const N = 512, data = new Uint8Array(N * N * 4);
  const lat = (x, y, P, s) => hash(((x % P) + P) % P, ((y % P) + P) % P, s);
  const vn = (x, y, P, s) => {
    const xi = Math.floor(x), yi = Math.floor(y); let fx = x - xi, fy = y - yi;
    fx = fx * fx * fx * (fx * (fx * 6 - 15) + 10); fy = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
    return lerp(lerp(lat(xi, yi, P, s), lat(xi + 1, yi, P, s), fx), lerp(lat(xi, yi + 1, P, s), lat(xi + 1, yi + 1, P, s), fx), fy);
  };
  const fbm = (u, v, P, s) => { let a = .5, r = 0, n = 0; for (let o = 0; o < 6; o++) { r += a * vn(u * P, v * P, P, s + o * 17); n += a; a *= .53; P *= 2; } return r / n; };
  const C = 14, cx = [], cy = [];
  for (let j = 0; j < C; j++) for (let i = 0; i < C; i++) { cx.push(i + .12 + .76 * hash(i, j, 91)); cy.push(j + .12 + .76 * hash(i, j, 92)); }
  let k = 0;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N, v = y / N;
    data[k] = 255 * clamp((fbm(u, v, 5, 1) - .5) * 1.75 + .5);
    data[k + 1] = 255 * clamp((fbm(u, v, 7, 301) - .5) * 1.75 + .5);
    // warped worley F2-F1
    const wx = u * C + (vn(u * 28, v * 28, 28, 5) - .5) * .55, wy = v * C + (vn(u * 28, v * 28, 28, 6) - .5) * .55;
    const ci = Math.floor(wx), cj = Math.floor(wy); let d1 = 9, d2 = 9, id = 0;
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
      const ii = ((ci + a) % C + C) % C, jj = ((cj + b) % C + C) % C, q = jj * C + ii;
      const dx = cx[q] - ii + ci + a - wx, dy = cy[q] - jj + cj + b - wy, d = Math.hypot(dx, dy);
      if (d < d1) { d2 = d1; d1 = d; id = q; } else if (d < d2) d2 = d;
    }
    data[k + 2] = 255 * clamp((d2 - d1) * 1.4);
    data[k + 3] = 255 * hash(id, 77);
    k += 4;
  }
  const tx = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
  tx.wrapS = tx.wrapT = THREE.RepeatWrapping; tx.magFilter = THREE.LinearFilter; tx.minFilter = THREE.LinearMipmapNearestFilter;
  tx.generateMipmaps = true; tx.colorSpace = THREE.NoColorSpace; tx.needsUpdate = true;
  return _noise = tx;
}

const _colCache = new Map(), _c = new THREE.Color();
function rgb(hex) {
  if (hex && hex.isColor) return [hex.r, hex.g, hex.b];
  let c = _colCache.get(hex); if (!c) { _c.set(hex); c = [_c.r, _c.g, _c.b]; _colCache.set(hex, c); } return c;
}
const mixc = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
const WHITE = [1, 1, 1];

// ---------------------------------------------------------------- dynamic quad batch
const S = { RIBBON: 0, SPRITE: 1, SOLID: 2, RING: 3, SMEAR: 4, GLINT: 5, CRACK: 6, MOTE: 7 };
class Batch {
  constructor(scene, max, additive, order, depthTest = true) {
    this.max = max; this.n = 0;
    const g = this.g = new THREE.BufferGeometry();
    const at = (name, k) => { const a = new THREE.BufferAttribute(new Float32Array(max * 4 * k), k); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a); return a; };
    this.pos = at('position', 3); this.uv = at('uv', 2); this.col = at('aCol', 4); this.kind = at('aKind', 2);
    const idx = new Uint32Array(max * 6);
    for (let i = 0; i < max; i++) idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3], i * 6);
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    this.u = { uN: { value: noiseTexture() }, uT: { value: 0 } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false, depthTest, side: THREE.DoubleSide, toneMapped: false, fog: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      vertexShader: `attribute vec4 aCol; attribute vec2 aKind; varying vec2 vUv; varying vec4 vC; varying vec2 vK;
        void main(){ vUv=uv; vC=aCol; vK=aKind; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`,
      fragmentShader: `uniform sampler2D uN; uniform float uT; varying vec2 vUv; varying vec4 vC; varying vec2 vK;
        void main(){ int s=int(vK.x+.5); vec3 c=vC.rgb; float a=vC.a; float e=vK.y; float v=abs(vUv.y);
          if(s==0){ float g=exp(-v*v*4.5)*(1.-v); float k=smoothstep(.34,.16,v)*e; c=c*g+mix(c,vec3(1.),.72)*k*1.9; }
          else if(s==1){ float r=length(vUv); if(r>1.)discard; float g=(1.-r); g*=g; c=c*g+vec3(1.)*e*smoothstep(.32,.05,r)*2.; }
          else if(s==3){ float n=texture2D(uN,vec2(vUv.x*3.+e,vUv.y*.10+e*.37)).r; float q=vUv.y*.5+.5;
            float in_=pow(q,2.2)*(.35+1.1*smoothstep(.35,.75,n)); float ed=smoothstep(.80,.90,q)*smoothstep(1.,.95,q);
            c=c*in_*1.5*smoothstep(1.,.93,q)+mix(c,vec3(1.),.5)*ed*1.7; }
          else if(s==4){ float n=texture2D(uN,vec2(vUv.x*.35+e*.13,vUv.y*.42+e*.31)).g; float q=vUv.y*.5+.5;
            float str=smoothstep(.62-.5*vUv.x,.78-.4*vUv.x,n+q*.28); float edge=smoothstep(.80,.93,q)*smoothstep(1.,.96,q);
            float fade=vUv.x*vUv.x; c=c*(str*.9+.35*q)*fade+mix(c,vec3(1.),.7)*edge*1.8*vUv.x; c*=smoothstep(0.,.1,q)*smoothstep(1.,.93+.05*q,vUv.x); }
          else if(s==5){ vec2 q=abs(vUv); float g=max(0.,1.-length(q)); float x=.011/(q.x*q.y*11.+.011+dot(q,q)*.12); c=(c+vec3(.6)*x)*x*g*2.; }
          else if(s==6){ float n=texture2D(uN,vec2(vUv.x*.21-uT*.10,e)).r; float g=exp(-v*3.2)*(1.-v); float k=smoothstep(.30,.10,v);
            c=c*g*(.5+n)+mix(c,vec3(1.3,.95,.45),.4)*k*1.5*(.35+1.1*n); }
          else if(s==7){ float d=abs(vUv.x)+abs(vUv.y); if(d>1.)discard; c=mix(c,vec3(1.),.7*smoothstep(.6,.1,d)); a*=smoothstep(1.,.5,d); }
          gl_FragColor=vec4(c,a);
          #include <colorspace_fragment>
        }` }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = order; this.mesh.visible = false; scene.add(this.mesh);
  }
  begin(t) { this.n = 0; this.u.uT.value = t; }
  end() {
    const n = this.n; this.mesh.visible = n > 0; if (!n) return;
    this.g.setDrawRange(0, n * 6);
    for (const a of [this.pos, this.uv, this.col, this.kind]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * 4 * a.itemSize); a.needsUpdate = true; }
  }
  /** a,b,c,d = [x,y,z]; triangles abc, cbd. ca = [r,g,b,alpha] for a,b ; cb for c,d */
  quad(ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz, u0, u1, c0, a0, c1, a1, shape, extra) {
    if (this.n >= this.max) return; const i = this.n++ * 4, P = this.pos.array, U = this.uv.array, C = this.col.array, K = this.kind.array;
    let k = i * 3; P[k] = ax; P[k + 1] = ay; P[k + 2] = az; P[k + 3] = bx; P[k + 4] = by; P[k + 5] = bz; P[k + 6] = cx; P[k + 7] = cy; P[k + 8] = cz; P[k + 9] = dx; P[k + 10] = dy; P[k + 11] = dz;
    k = i * 2; U[k] = u0; U[k + 1] = -1; U[k + 2] = u0; U[k + 3] = 1; U[k + 4] = u1; U[k + 5] = -1; U[k + 6] = u1; U[k + 7] = 1;
    for (let j = 0; j < 4; j++) { K[k + j * 2] = shape; K[k + j * 2 + 1] = extra; const c = j < 2 ? c0 : c1, q = (i + j) * 4; C[q] = c[0]; C[q + 1] = c[1]; C[q + 2] = c[2]; C[q + 3] = j < 2 ? a0 : a1; }
  }
}

// ---------------------------------------------------------------- pooled shader meshes
class Pool {
  constructor(scene, make) { this.scene = scene; this.make = make; this.items = []; this.n = 0; }
  begin() { this.n = 0; }
  get() { if (this.n === this.items.length) { const m = this.make(); m.frustumCulled = false; this.scene.add(m); this.items.push(m); } const m = this.items[this.n++]; m.visible = true; return m; }
  end() { for (let i = this.n; i < this.items.length; i++) this.items[i].visible = false; }
}
const unit = () => new THREE.PlaneGeometry(2, 2);
const OUT = `\n#include <colorspace_fragment>\n`;
function shaderMesh(geo, uniforms, vs, fs, { additive = true, order = 25, side = THREE.DoubleSide } = {}) {
  const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    uniforms: { uN: { value: noiseTexture() }, ...uniforms }, vertexShader: vs, fragmentShader: fs, transparent: true, depthWrite: false,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, side, toneMapped: false, fog: false }));
  m.renderOrder = order; return m;
}
// Billboard VS: uC centre, uX / uY half axes in world space
const VS_BILL = `uniform vec3 uC,uX,uY; varying vec2 vUv; void main(){ vUv=position.xy; gl_Position=projectionMatrix*viewMatrix*vec4(uC+uX*position.x+uY*position.y,1.); }`;
const V3 = () => new THREE.Vector3();
const val = v => ({ value: v });

function anvilGeometry() {
  const parts = [], tmp = [];
  const box = (w, h, d, x, y, z, tx = 1, tz = 1, sx = 0) => { // tx,tz taper the top face; sx shifts it
    const g = new THREE.BoxGeometry(w, h, d).toNonIndexed(), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { let X = p.getX(i), Y = p.getY(i), Z = p.getZ(i); if (Y > 0) { X = X * tx + sx; Z *= tz; } p.setXYZ(i, X + x, Y + y, Z + z); }
    parts.push(g);
  };
  box(1.5, .2, .98, 0, .1, 0, .96, .95); box(1.3, .16, .84, 0, .28, 0, .62, .66);
  box(.8, .26, .55, 0, .49, 0, .94, .94); box(.76, .18, .52, 0, .71, 0, 1.5, 1.35);
  box(1.5, .34, .74, -.12, .97, 0, 1.0, 1.0); box(1.34, .1, .66, -.14, 1.19, 0, .97, .96);
  // stepped horn (chunky toy look) pointing +x
  const horn = (x0, x1, r0, r1, y0, y1) => { const g = new THREE.BoxGeometry(1, 1, 1).toNonIndexed(), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const e = p.getX(i) > 0; const r = e ? r1 : r0; p.setXYZ(i, e ? x1 : x0, (e ? y1 : y0) + p.getY(i) * r * .95, p.getZ(i) * r * 1.9); } parts.push(g); };
  horn(.62, .98, .32, .25, .97, 1.02); horn(.98, 1.34, .23, .12, 1.02, 1.09);
  box(.3, .24, .6, -1.0, 1.02, 0, 1, 1);
  for (const g of parts) { g.computeVertexNormals(); }
  let n = 0; for (const g of parts) n += g.attributes.position.count;
  const P = new Float32Array(n * 3), Nn = new Float32Array(n * 3); let o = 0;
  for (const g of parts) { P.set(g.attributes.position.array, o * 3); Nn.set(g.attributes.normal.array, o * 3); o += g.attributes.position.count; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(Nn, 3)); return g;
}

export function createVFX(scene) {
  noiseTexture();
  const root = new THREE.Group(); root.name = 'vfx'; scene.add(root);
  const ink = new Batch(root, 2500, false, 28), glow = new Batch(root, 14000, true, 30), glare = new Batch(root, 1200, true, 31, false); // glare = big soft halos drawn over everything (no hard cuts where they meet the ground)
  let cam = null, T = 0, frame = 0; const C = V3(), R = V3(), Up = V3(), F = V3();
  const a = V3(), b = V3(), c = V3(), d = V3(), e = V3(), f = V3(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), E = new THREE.Euler();
  const pools = [];
  const pool = make => { const p = new Pool(root, make); pools.push(p); return p; };

  // ---- primitives
  /** camera facing sprite */
  function sprite(x, y, z, s, col, al, shape = S.SPRITE, extra = 0, rot = 0, sy = s) {
    const cr = Math.cos(rot), sr = Math.sin(rot);
    const rx = (R.x * cr + Up.x * sr) * s, ry = (R.y * cr + Up.y * sr) * s, rz = (R.z * cr + Up.z * sr) * s;
    const ux = (Up.x * cr - R.x * sr) * sy, uy = (Up.y * cr - R.y * sr) * sy, uz = (Up.z * cr - R.z * sr) * sy;
    (sy > .42 && shape !== S.MOTE ? glare : glow).quad(x - rx - ux, y - ry - uy, z - rz - uz, x - rx + ux, y - ry + uy, z - rz + uz, x + rx - ux, y + ry - uy, z + rz - uz, x + rx + ux, y + ry + uy, z + rz + uz, -1, 1, col, al, col, al, shape, extra);
  }
  /** ribbon through flat xyz array; w(k), al(k), k=0..1. `nrm` (Vector3) => ribbon lies in the plane with that normal instead of facing the camera */
  function ribbon(P, w, col, al, shape, extra = 0, nrm = null, bt = glow, uScale = 1) {
    const n = P.length / 3; if (n < 2) return; const closed = n > 8 && Math.abs(P[0] - P[n * 3 - 3]) + Math.abs(P[2] - P[n * 3 - 1]) < 1e-4; let lx, ly, lz, px, py, pz, pa, pu, pc;
    for (let i = 0; i < n; i++) {
      const i0 = (i ? i - 1 : closed ? n - 2 : 0) * 3, i1 = (i < n - 1 ? i + 1 : closed ? 1 : n - 1) * 3, x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], k = i / (n - 1);
      const tx = P[i1] - P[i0], ty = P[i1 + 1] - P[i0 + 1], tz = P[i1 + 2] - P[i0 + 2];
      const vx = nrm ? nrm.x : C.x - x, vy = nrm ? nrm.y : C.y - y, vz = nrm ? nrm.z : C.z - z;
      let sx = ty * vz - tz * vy, sy = tz * vx - tx * vz, sz = tx * vy - ty * vx; const L = Math.hypot(sx, sy, sz) || 1, W = w(k) / L; sx *= W; sy *= W; sz *= W;
      const A = typeof al === 'function' ? al(k) : al, cc = typeof col === 'function' ? col(k) : col, U = k * uScale;
      if (i) bt.quad(lx, ly, lz, px, py, pz, x - sx, y - sy, z - sz, x + sx, y + sy, z + sz, pu, U, pc, pa, cc, A, shape, extra);
      lx = x - sx; ly = y - sy; lz = z - sz; px = x + sx; py = y + sy; pz = z + sz; pa = A; pu = U; pc = cc;
    }
  }
  function tri(bt, ax, ay, az, bx, by, bz, cx, cy, cz, col, al, al2 = al) { bt.quad(ax, ay, az, bx, by, bz, cx, cy, cz, cx, cy, cz, 0, 1, col, al, col, al2, S.SOLID, 0); }
  function basis(n, u, v) { u.set(Math.abs(n.y) > .9 ? 1 : 0, Math.abs(n.y) > .9 ? 0 : 1, 0).cross(n).normalize(); v.copy(n).cross(u).normalize(); }

  /** jagged polyline between two points (2^lv+1 pts) */
  function jag(x0, y0, z0, x1, y1, z1, lv, amp, s0, s1) {
    const n = 1 << lv, P = new Float32Array((n + 1) * 3); P[0] = x0; P[1] = y0; P[2] = z0; P[n * 3] = x1; P[n * 3 + 1] = y1; P[n * 3 + 2] = z1;
    let A = amp * Math.hypot(x1 - x0, y1 - y0, z1 - z0);
    for (let st = n, l = 0; st > 1; st >>= 1, l++, A *= .56) for (let i = st >> 1; i < n; i += st) {
      const l0 = (i - (st >> 1)) * 3, l1 = (i + (st >> 1)) * 3, s = l < 2 ? s0 : s1, q = i * 3;
      P[q] = (P[l0] + P[l1]) / 2 + sh(i, s, 1) * A; P[q + 1] = (P[l0 + 1] + P[l1 + 1]) / 2 + sh(i, s, 2) * A * .55; P[q + 2] = (P[l0 + 2] + P[l1 + 2]) / 2 + sh(i, s, 3) * A;
    }
    return P;
  }

  // ---- instanced debris cubes (lit by the scene lights)
  const DMAX = 420, cubeGeo = new THREE.BoxGeometry(1, 1, 1);
  const cubes = new THREE.InstancedMesh(cubeGeo, new THREE.MeshStandardMaterial({ roughness: .78, metalness: 0 }), DMAX);
  cubes.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(DMAX * 3), 3); cubes.frustumCulled = false; cubes.castShadow = true; cubes.count = 0; cubes.visible = false; root.add(cubes);
  let nCubes = 0;
  function cube(x, y, z, sx, sy, sz, q, col, k = 1) { if (nCubes >= DMAX) return; M.compose(d.set(x, y, z), q, e.set(sx, sy, sz)); cubes.setMatrixAt(nCubes, M); const A = cubes.instanceColor.array, i = nCubes++ * 3; A[i] = col[0] * k; A[i + 1] = col[1] * k; A[i + 2] = col[2] * k; }

  // ---- instanced toon puffs: opaque lumpy spheres that dissolve, so no sorting and little overdraw
  const PMAX = 420, ico = new THREE.IcosahedronGeometry(1, 3), pg = new THREE.InstancedBufferGeometry();
  pg.setAttribute('position', ico.attributes.position); pg.setAttribute('normal', ico.attributes.normal);
  const pA = new THREE.InstancedBufferAttribute(new Float32Array(PMAX * 4), 4), pB = new THREE.InstancedBufferAttribute(new Float32Array(PMAX * 4), 4), pC = new THREE.InstancedBufferAttribute(new Float32Array(PMAX * 4), 4);
  pg.setAttribute('iA', pA); pg.setAttribute('iB', pB); pg.setAttribute('iC', pC);
  const puffU = { uN: val(noiseTexture()), uL: val(V3().set(.45, .8, .4).normalize()) };
  const puffs = new THREE.Mesh(pg, new THREE.ShaderMaterial({ uniforms: puffU, toneMapped: false,
    vertexShader: `attribute vec4 iA,iB,iC; varying vec3 vN,vV,vO; varying vec4 vC; varying float vS;
      void main(){ vec3 p=position; float s=iC.x; vS=s; p*=1.+.05*sin(p.x*4.+s*9.)*sin(p.y*3.5+s*5.)+.04*sin(p.z*5.+s*3.);
        float ca=cos(s*6.28),sa=sin(s*6.28); p.xz=mat2(ca,sa,-sa,ca)*p.xz; vec3 n=normal; n.xz=mat2(ca,sa,-sa,ca)*n.xz;
        p.y*=iC.y; vO=position; vN=n; vec3 w=iA.xyz+p*iA.w; vV=cameraPosition-w; vC=iB; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`,
    fragmentShader: `uniform sampler2D uN; uniform vec3 uL; varying vec3 vN,vV,vO; varying vec4 vC; varying float vS;
      void main(){ float n=texture2D(uN,vO.xy*.23+vec2(vS,vO.z*.23+vS*.7)).r; if(n+.02<vC.a)discard;
        vec3 N=normalize(vN+vec3(n-.5,(n-.5)*.6,.5-n)*.55); float l=dot(N,uL)*.5+.5; float r=1.-max(0.,dot(normalize(vV),N));
        vec3 sh=vC.rgb*vec3(.40,.42,.55); vec3 col=mix(sh,vC.rgb*.66,smoothstep(.42,.47,l)); col=mix(col,vC.rgb*.95,smoothstep(.66,.71,l));
        col*=.90+.16*fract(vS*7.3); col+=vC.rgb*.16*smoothstep(.70,.80,r)*step(.5,l); col=mix(col,vC.rgb*1.35,smoothstep(.10,.0,n+.02-vC.a)*step(.01,vC.a));
        gl_FragColor=vec4(col,1.);${OUT}}` }));
  puffs.frustumCulled = false; puffs.visible = false; root.add(puffs); let nPuffs = 0;
  function puff(x, y, z, r, col, dis, s, sq = 1) { if (nPuffs >= PMAX || dis > .97 || r < .01) return; const i = nPuffs++ * 4; pA.array.set([x, y, z, r], i); pB.array.set([col[0], col[1], col[2], dis], i); pC.array.set([s, sq, 0, 0], i); }

  // ---- shader pools
  const auraPool = pool(() => shaderMesh(unit(), { uC: val(V3()), uX: val(V3()), uY: val(V3()), c1: val(V3()), c2: val(V3()), P: val([0, 0, 0, 0]) }, VS_BILL,
    `uniform sampler2D uN; uniform vec3 c1,c2; uniform vec4 P; varying vec2 vUv;   // P: time,seed,power,front
     void main(){ float x=vUv.x,y=vUv.y*.5+.5,t=P.x; float tw=textureLod(uN,vec2(P.y,y*.30-t*.55),3.).g-.5; x+=tw*.75*y;
       float n=textureLod(uN,vec2(x*.30+P.y,y*.20-t*.62),3.).r, n2=textureLod(uN,vec2(x*.62-P.y,y*.40-t*1.15),2.).g;
       float w=.70*pow(1.-y,.62)+.05; w*=.72+.28*smoothstep(0.,.10,y); float fr=(w-abs(x))/.55-1.5*smoothstep(.55,1.,y);
       float f=fr+(n-.5)*(.38+2.4*y)+(n2-.5)*(.45+.9*y)-.10*y;
       float o=smoothstep(.0,.05,f), m=smoothstep(.20,.26,f), i=smoothstep(.46,.54,f), rim=o*smoothstep(.10,.03,f);
       vec3 c=c2*o*.40+c1*m*.26+c1*i*.06+mix(c1,vec3(1.),.35)*rim*1.35;
       float a=mix(1.,o*(.10+.75*rim)*smoothstep(.55,.2,f)*smoothstep(.62,.25,y),P.w); a*=smoothstep(0.,.05,y)*smoothstep(1.,.86,y); a*=smoothstep(1.,.85,abs(vUv.x));
       gl_FragColor=vec4(c,a*P.z);${OUT}}`, { order: 15 }));

  const beamPool = pool(() => shaderMesh(unit(), { uC: val(V3()), uX: val(V3()), uY: val(V3()), c1: val(V3()), c2: val(V3()), P: val(new THREE.Vector4()), L: val(1) }, VS_BILL,
    `uniform sampler2D uN; uniform vec3 c1,c2; uniform vec4 P; uniform float L; varying vec2 vUv;  // P: time,seed,power,halfwidth
     void main(){ float m=(vUv.x*.5+.5)*L, t=P.x, v=vUv.y*1.7; float k=m/P.w;
       float wob=texture2D(uN,vec2(m*.05-t*1.7,P.y)).r-.5; v+=wob*.42*smoothstep(0.,3.,k); float d=abs(v);
       float n=texture2D(uN,vec2(m*.055-t*2.6,v*.16+P.y)).r, n2=texture2D(uN,vec2(m*.10-t*3.6,v*.30-m*.03+P.y*2.)).g;
       float cap=min(1.,sqrt(max(0.,k*.8))); float lead=(L-m)/P.w; cap*=min(1.,sqrt(max(0.,lead*1.6)));
       d/=max(cap,.02); float core=smoothstep(.34+.30*(n-.5),.16,d), sheath=smoothstep(.95,.55,d+(n2-.5)*1.1), halo=exp(-d*d*1.9)*smoothstep(1.7,1.,d);
       float band=smoothstep(.52,.60,n2);
       vec3 c=c1*halo*.30+c1*sheath*(.32+band*.75)*(1.-core)+mix(c1,c2,.75)*core*(1.15+.5*band)+mix(c1,vec3(1.),.3)*sheath*smoothstep(.60,.66,n)*.55;
       gl_FragColor=vec4(c,P.z);${OUT}}`, { order: 26 }));

  const orbPool = pool(() => shaderMesh(unit(), { uC: val(V3()), uX: val(V3()), uY: val(V3()), c1: val(V3()), c2: val(V3()), P: val(new THREE.Vector4()) }, VS_BILL,
    `uniform sampler2D uN; uniform vec3 c1,c2; uniform vec4 P; varying vec2 vUv;
     void main(){ vec2 q=vUv*2.; float r=length(q),t=P.x; if(r>2.)discard; float an=atan(q.y,q.x)/6.28318;
       float arm=textureLod(uN,vec2(an*2.+r*.55-t*.8,r*.32+t*.55+P.y),0.).r, arm2=textureLod(uN,vec2(an*3.-r*.9+t*1.1,r*.5+t*.9+P.y),0.).g;
       float z=sqrt(max(0.,1.-r*r)), in_=smoothstep(1.02,.97,r); float fres=pow(1.-z,2.5)*in_;
       float s=smoothstep(.48,.56,arm)*.8+smoothstep(.55,.62,arm2)*.9;
       vec3 c=c1*in_*(.12+s*.95)+mix(c1,vec3(1.),.35)*fres*1.3+c2*(smoothstep(.55,.0,r)*.6+smoothstep(.34,.26,r+(arm-.5)*.45)*1.9);
       float o=max(0.,r-.97); c+=c1*exp(-o*3.6)*(1.-in_)*(.55+.6*smoothstep(.45,.7,arm))*smoothstep(2.,1.2,r);
       gl_FragColor=vec4(c,P.z);${OUT}}`, { order: 27 }));

  const lathe = new THREE.CylinderGeometry(1, 1, 1, 44, 26, true);
  const tornMat = side => () => shaderMesh(lathe, { uC: val(V3()), c1: val(V3()), P: val(new THREE.Vector4()), G: val(new THREE.Vector4()) },
    `uniform vec3 uC; uniform vec4 P,G; varying vec2 vUv; varying vec3 vN,vV; // P: t,seed,opacity,layer  G: height,radius
     void main(){ float y=uv.y; float an=uv.x*6.28318; float r=G.y*(.13+.87*pow(y,1.75)+.10*exp(-y*14.))*(1.+P.w*.28);
       r*=1.+.07*sin(an*3.+y*9.-P.x*7.); vec3 p=vec3(cos(an)*r,y*G.x,sin(an)*r);
       float sw=y*(1.-.35*y); p.x+=G.y*.55*sin(y*4.2-P.x*2.1+P.y)*sw; p.z+=G.y*.45*cos(y*3.6-P.x*1.7+P.y)*sw;
       vUv=vec2(uv.x,y); vec3 w=uC+p; vN=normalize(vec3(cos(an),-.35,sin(an))); vV=normalize(cameraPosition-w); gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`,
    `uniform sampler2D uN; uniform vec3 c1; uniform vec4 P; varying vec2 vUv; varying vec3 vN,vV;
     void main(){ float t=P.x,y=vUv.y; float n=textureLod(uN,vec2(vUv.x*2.+y*1.6+t*(1.5+P.w),y*1.5+vUv.x*1.-t*.35+P.y),0.).r;
       float n2=textureLod(uN,vec2(vUv.x*3.+y*3.2+t*2.3,y*.7+vUv.x*2.+P.y*2.),0.).g; float f=abs(dot(normalize(vV),normalize(vN)));
       float v=n*.65+n2*.35; vec3 sh=c1*vec3(.10,.16,.22); vec3 c=mix(sh,c1*.55,smoothstep(.40,.46,v)); c=mix(c,mix(c1,vec3(1.),.35)*.78,smoothstep(.55,.60,v)); c+=vec3(1.)*smoothstep(.68,.73,v)*.45;
       float a=P.w>.5?smoothstep(.56,.62,v)*.85:.62+.38*smoothstep(.40,.50,v); a*=smoothstep(0.02,.38,f+.15*v)*smoothstep(1.,.80,y+(n-.5)*.35)*smoothstep(0.,.05,y);
       gl_FragColor=vec4(c,a*P.z);${OUT}}`, { additive: false, order: side === THREE.BackSide ? 16 : 18, side });
  const tornBack = pool(tornMat(THREE.BackSide)), tornFront = pool(tornMat(THREE.FrontSide));

  const RN = 2600, rg = new THREE.InstancedBufferGeometry(); { const pl = unit(); rg.index = pl.index; rg.setAttribute('position', pl.attributes.position);
    const h = new Float32Array(RN * 4); for (let i = 0; i < RN; i++) h.set([hash(i, 1, 5), hash(i, 2, 5), hash(i, 3, 5), hash(i, 4, 5)], i * 4); rg.setAttribute('iH', new THREE.InstancedBufferAttribute(h, 4)); }
  const rainPool = pool(() => { const m = shaderMesh(rg.clone(), { uC: val(V3()), c1: val(V3()), P: val(new THREE.Vector4()) },
    `attribute vec4 iH; uniform vec3 uC; uniform vec4 P; varying vec2 vUv; varying vec2 vA; // P: metres fallen, speedScale, opacity, size
     void main(){ vec3 B=vec3(24.,15.,24.); vec3 q=iH.xyz*B; q.y-=P.x*(.85+.3*iH.w); vec3 h=B*.5; vec3 o=vec3(uC.x,max(uC.y,h.y-.2),uC.z); vec3 w=mod(q-o+h,B)-h+o;
       float s=clamp(P.y,0.,1.4); vec3 vd=cameraPosition-w; float D=length(vd); vec3 ax=normalize(vec3(.10*s,1.,.04*s)); vec3 sd=normalize(cross(ax,vd)); vec3 up=mix(normalize(cross(vd,sd)),ax,smoothstep(0.,.12,s));
       float big=.5+iH.w*iH.w*1.3; float hw=mix(.034*big,.011+.0016*D,smoothstep(0.,.35,s))*P.w, hh=mix(.040*big,.55+.25*iH.w,smoothstep(0.,1.,s))*mix(P.w,1.,s);
       w+=sd*position.x*hw+up*position.y*hh; vUv=position.xy; vA=vec2(smoothstep(.5,1.6,D)*smoothstep(17.,8.,D),iH.w); gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`,
    `uniform vec3 c1; uniform vec4 P; varying vec2 vUv; varying vec2 vA; void main(){ float still=1.-smoothstep(0.,.3,P.y);
       float st=(1.-abs(vUv.x))*smoothstep(-1.,.2,-vUv.y)*smoothstep(1.,.6,abs(vUv.y))*.55; vec2 q=vUv; float r=length(q);
       float dr=smoothstep(1.,.86,r)*(.16+.95*smoothstep(.50,.95,r)*(.45+.55*step(0.,-q.y+q.x*.4)))+2.6*smoothstep(.30,.14,length(q-vec2(-.34,.38)))+.8*smoothstep(.22,.1,length(q-vec2(.34,-.40)));
       float v=mix(st,dr,still); vec3 c=mix(c1,vec3(1.),.35*still+.2)*v*(1.+still*.5); gl_FragColor=vec4(c,vA.x*P.z);${OUT}}`, { order: 24 }); return m; });

  const godPool = pool(() => shaderMesh(unit(), { uC: val(V3()), uX: val(V3()), uY: val(V3()), c1: val(V3()), P: val(new THREE.Vector4()) }, VS_BILL,
    `uniform sampler2D uN; uniform vec3 c1; uniform vec4 P; varying vec2 vUv; void main(){ float y=vUv.y*.5+.5,t=P.x; float w=mix(.98,.16,y); float x=vUv.x/w; if(abs(x)>1.)discard;
       float a=texture2D(uN,vec2(x*.16+t*.012,.31+t*.01)).r, b=texture2D(uN,vec2(x*.42-t*.02,.77)).g; float sh=smoothstep(.42,.62,a*.55+b*.45);
       float ed=1.-abs(x); ed=smoothstep(0.,.55,ed); float v=ed*(.28+1.05*sh)*smoothstep(0.,.10,y)*smoothstep(1.,.55,y)*mix(.75,1.5,y);
       float cr=exp(-x*x*9.)*.55*smoothstep(1.,.4,y)*smoothstep(0.,.1,y); gl_FragColor=vec4(mix(c1,vec3(1.),.12)*(v*.42+cr*.30),P.z);${OUT}}`, { order: 22 }));

  const anvGeo = anvilGeometry();
  const anvilPool = pool(() => { const m = shaderMesh(anvGeo, { H: val(0), A: val(1), sd: val(0) },
    `varying vec3 vN,vP,vV; varying vec3 vO; void main(){ vO=normal; vP=position; vec4 w=modelMatrix*vec4(position,1.); vN=normalize(mat3(modelMatrix)*normal); vV=cameraPosition-w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
    `uniform sampler2D uN; uniform float H,A,sd; varying vec3 vN,vP,vV,vO; void main(){ vec3 N=normalize(vN),V=normalize(vV);
       vec2 q=abs(vO.y)>.6?vP.xz:abs(vO.x)>.6?vP.zy:vP.xy; vec4 n=texture2D(uN,q*.30+sd);
       float dent=n.a; vec3 base=mix(vec3(.030,.027,.034),vec3(.072,.062,.066),dent*.7+n.r*.3); float l=max(0.,dot(N,normalize(vec3(.35,.8,.5))));
       vec3 c=base*(.45+2.2*l); vec3 h=normalize(V+normalize(vec3(.35,.8,.5))); c+=vec3(1.,.62,.32)*pow(max(0.,dot(N,h)),22.)*.45; float f=pow(1.-max(0.,dot(N,V)),3.); c+=vec3(1.,.33,.08)*f*(.35+H*.8);
       float under=max(0.,-N.y); float g=clamp(1.25-vP.y*1.35,0.,1.); float ht=H*clamp(g*g*.95*(1.-.5*under)+under*(.05+.62*n.r)+(n.r-.5)*.5*g+(dent-.5)*.16,0.,1.3);
       float seam=smoothstep(.16,.02,n.b)*H*smoothstep(1.35,.35,vP.y); ht=max(ht,seam*.72);
       vec3 em=vec3(.80,.060,.005)*smoothstep(.08,.5,ht)+vec3(.65,.27,.018)*smoothstep(.45,.9,ht)+vec3(.7,.65,.25)*smoothstep(.92,1.3,ht);
       c=c*(1.-.6*clamp(ht,0.,1.))+em; gl_FragColor=vec4(c,A);${OUT}}`, { additive: false, order: 5, side: THREE.FrontSide }); m.material.depthWrite = true; return m; });

  const V = (o, k) => { const q = o[k]; return q; };
  const ok = u => u >= 0 && u <= 1;

  const fx = {
    root,
    begin(camera, t) {
      cam = camera; T = t; frame = Math.floor(t * 15 + 1e-3); cam.updateMatrixWorld(); C.setFromMatrixPosition(cam.matrixWorld);
      R.setFromMatrixColumn(cam.matrixWorld, 0).normalize(); Up.setFromMatrixColumn(cam.matrixWorld, 1).normalize(); F.setFromMatrixColumn(cam.matrixWorld, 2).normalize().negate();
      glow.begin(t); ink.begin(t); glare.begin(t); nCubes = 0; nPuffs = 0; for (const p of pools) p.begin();
    },
    end() {
      glow.end(); ink.end(); glare.end(); for (const p of pools) p.end();
      cubes.visible = nCubes > 0; cubes.count = nCubes; if (nCubes) { cubes.instanceMatrix.needsUpdate = true; cubes.instanceColor.needsUpdate = true; }
      puffs.visible = nPuffs > 0; pg.instanceCount = nPuffs; if (nPuffs) pA.needsUpdate = pB.needsUpdate = pC.needsUpdate = true;
    },

    lightning({ from, to, u = .3, seed = 0, color = 0x5fe9ff, width = .10, branches = 4, amp = .15 }) {
      if (!ok(u)) return; const col = rgb(color), grow = clamp(u / .10), fade = u < .5 ? 1 : Math.pow(1 - (u - .5) / .5, 1.6);
      const fl = (.72 + .5 * hash(seed, frame, 9)) * fade * (u < .14 ? 1.5 : 1), s1 = seed * 31 + frame, s0 = seed * 31 + (frame >> 2);
      const x1 = lerp(from.x, to.x, grow), y1 = lerp(from.y, to.y, grow), z1 = lerp(from.z, to.z, grow), len = Math.hypot(x1 - from.x, y1 - from.y, z1 - from.z);
      const P = jag(from.x, from.y, from.z, x1, y1, z1, 5, amp, s0, s1), hot = mixc(col, WHITE, .3), w = width * (.55 + .45 * fade);
      const g = col.map(v => v * 1.3 * fl);
      ribbon(P, () => w * 7.5, g, .38, S.RIBBON); ribbon(P, k => w * 2.3 * (1 - .35 * k), hot.map(v => v * 2 * fl), 1, S.RIBBON, fl);
      for (let i = 0; i < branches; i++) {
        const j = 3 + Math.floor(hash(seed, i, 21 + (frame >> 1)) * 24), q = j * 3, L = len * (.16 + .26 * hash(seed, i, 22 + (frame >> 1)));
        a.set(x1 - from.x, y1 - from.y, z1 - from.z).normalize(); b.set(sh(seed, i, 23 + frame), sh(seed, i, 24 + frame), sh(seed, i, 25 + frame)).normalize(); a.multiplyScalar(.75).addScaledVector(b, .85).normalize();
        const B = jag(P[q], P[q + 1], P[q + 2], P[q] + a.x * L, P[q + 1] + a.y * L, P[q + 2] + a.z * L, 3, .2, s1 + i * 7, s1 + i * 7 + 1);
        ribbon(B, k => w * 3.4 * (1 - k * .8), g, .32, S.RIBBON); ribbon(B, k => w * 1.25 * (1 - k * .9), hot.map(v => v * 1.6 * fl), 1, S.RIBBON, fl * .8);
      }
      if (grow >= 1) { sprite(to.x, to.y, to.z, width * 16 * fl, col, .9, S.SPRITE, .7); sprite(to.x, to.y, to.z, width * 24 * fl, hot, .8, S.GLINT, 0, hash(seed, frame, 3) * .5); }
      sprite(from.x, from.y, from.z, width * 9 * fl, col, .8, S.SPRITE, .5);
    },

    shockwave({ p, normal = null, u, radius = 5, color = 0xffffff, thickness = null, seed = 1 }) {
      if (!ok(u)) return; const k = outExpo(u * 1.05), r = radius * (.08 + .92 * k), th = (thickness ?? radius * .3) * (.35 + .65 * (1 - u)) , al = Math.pow(1 - u, 1.25), col = rgb(color);
      a.copy(normal || f.set(0, 1, 0)).normalize(); basis(a, b, c); const lift = normal ? 0 : .06, nseg = 72;
      const ring = (r1, th, al, e2) => { const r0 = Math.max(0, r1 - th); let p0; for (let i = 0; i <= nseg; i++) { const an = i / nseg * TAU, co = Math.cos(an), si = Math.sin(an);
        const ux = b.x * co + c.x * si, uy = b.y * co + c.y * si, uz = b.z * co + c.z * si, x = p.x + a.x * lift, y = p.y + a.y * lift, z = p.z + a.z * lift, q = [x + ux * r0, y + uy * r0, z + uz * r0, x + ux * r1, y + uy * r1, z + uz * r1];
        if (i) glow.quad(...p0, ...q, (i - 1) / nseg, i / nseg, col, al, col, al, S.RING, e2); p0 = q; } };
      ring(r, th, al, seed * .173); if (u > .1) ring(r * .62 * k, th * .45, al * .55, seed * .173 + .4);
    },

    burst({ p, u, seed = 0, color = 0xffd23c, color2 = null, n = 40, speed = 9, size = .06, gravity = 9, dur = .8, dir = null, spread = 1 }) {
      if (!ok(u)) return; const c1 = rgb(color), c2 = rgb(color2 ?? color), s = u * dur, K = 3.2;
      const pos = (v, tt, i) => { const q = (1 - Math.exp(-K * tt)) / K; return [p.x + v[0] * q, Math.max(p.y > .05 ? .02 : -9, p.y + v[1] * q - .5 * gravity * tt * tt), p.z + v[2] * q]; };
      for (let i = 0; i < n; i++) {
        const life = .55 + .45 * hash(seed, i, 1), k = u / life; if (k > 1) continue; const z = sh(seed, i, 2), an = hash(seed, i, 3) * TAU, rr = Math.sqrt(1 - z * z), sp = speed * (.35 + .95 * hash(seed, i, 4)) * 1.6;
        let v = [Math.cos(an) * rr, z, Math.sin(an) * rr]; if (dir) { v = [v[0] * spread * .6 + dir.x, v[1] * spread * .6 + dir.y, v[2] * spread * .6 + dir.z]; } v = v.map(q => q * sp);
        const h = pos(v, s), tl = pos(v, Math.max(0, s - .06 - .05 * hash(seed, i, 5))), cc = mixc(c1, c2, hash(seed, i, 6)), al = Math.pow(1 - k, .6), w = size * (.5 + hash(seed, i, 7)) * (1 - .6 * k);
        ribbon([...tl, ...h], q => w * (.12 + .75 * Math.sin(Math.min(1, q * 1.15) * 2.6)), cc.map(q => q * 2.6), q => al * (.15 + .85 * q), S.RIBBON, .7);
        if (i % 5 === 0) sprite(...h, w * 5, cc, al * .8, S.GLINT, 0, i);
      }
      if (u < .3) { const k = 1 - u / .3; sprite(p.x, p.y, p.z, speed * .16 * (.6 + u * 3), c1, k, S.SPRITE, k); }
    },

    debris({ p, u, seed = 0, n = 18, speed = 6, size = .22, color = 0xb9a48c, color2 = null, floorY = 0, dur = 1.6, dir = null, hot = 0 }) {
      if (!ok(u)) return; const c1 = rgb(color), c2 = rgb(color2 ?? color), g = 14, s = u * dur;
      for (let i = 0; i < n; i++) {
        const an = hash(seed, i, 1) * TAU, up = .35 + .75 * hash(seed, i, 2), sp = speed * (.45 + .75 * hash(seed, i, 3)), h = Math.sqrt(1 - Math.min(.9, up * up * .8));
        let vx = Math.cos(an) * sp * h, vy = up * sp, vz = Math.sin(an) * sp * h; if (dir) { vx = vx * .5 + dir.x * sp; vy = vy * .6 + dir.y * sp; vz = vz * .5 + dir.z * sp; }
        const sz = size * (.45 + 1.0 * Math.pow(hash(seed, i, 4), 1.6)), fl = floorY + sz * .5, y0 = Math.max(p.y, fl), t1 = (vy + Math.sqrt(vy * vy + 2 * g * (y0 - fl))) / g;
        let x, y, z, spin = s, settle = 0;
        if (s < t1) { x = p.x + vx * s; z = p.z + vz * s; y = y0 + vy * s - .5 * g * s * s; }
        else { const v2 = .32 * Math.abs(vy - g * t1), t2 = 2 * v2 / g, q = s - t1; spin = t1; const qq = Math.min(q, t2); x = p.x + vx * (t1 + qq * .45); z = p.z + vz * (t1 + qq * .45); y = fl + v2 * qq - .5 * g * qq * qq; settle = sstep(0, 1, q / (t2 + .001)); }
        Q.setFromEuler(E.set(sh(seed, i, 5) * 14 * spin + i, sh(seed, i, 6) * 10 * spin, sh(seed, i, 7) * 14 * spin)); if (settle > 0) { Q2.setFromEuler(E.set(0, i * 1.7, 0)); Q.slerp(Q2, settle); }
        const ap = Math.min(1, u * 14) * (1 - sstep(.84, 1, u)), z1 = sz * ap; if (z1 < .003) continue;
        cube(x, y, z, z1, z1 * (.55 + .45 * hash(seed, i, 8)), z1 * (.7 + .3 * hash(seed, i, 9)), Q, mixc(c1, c2, hash(seed, i, 10)), .72 + .5 * hash(seed, i, 11));
        if (hot) { sprite(x, y, z, z1 * 2.1, [1.6, .42, .06], hot * (1 - u), S.SPRITE, .3 * (1 - u)); }
      }
    },

    dust({ p, u, seed = 0, n = 22, radius = 2, color = 0xe9dcc6, size = .42, opacity = 1, height = .5 }) {
      if (!ok(u)) return; const col = rgb(color), k = outCubic(u * 1.15);
      for (let i = 0; i < n; i++) { const an = (i + hash(seed, i, 1) * .9) / n * TAU, r = radius * (.30 + .75 * hash(seed, i, 2)) * k, s = size * (.55 + .75 * hash(seed, i, 3)) * (.35 + 1.0 * Math.min(1, u * 3.5)) * (1 - .25 * u);
        const y = p.y + s * .42 + height * k * hash(seed, i, 4) * (.4 + .9 * u); const dis = Math.max(1 - opacity, sstep(.25 + .3 * hash(seed, i, 5), 1, u) * 1.0);
        puff(p.x + Math.cos(an) * r, y, p.z + Math.sin(an) * r, s, col, dis, hash(seed, i, 6), .82); }
    },

    steam({ p, u, seed = 0, radius = 7, color = 0xf4f8ff, n = 130, opacity = 1, height = 1 }) {
      if (!ok(u)) return; const col = rgb(color), k = outCubic(u * 1.1);
      for (let i = 0; i < n; i++) { const an = hash(seed, i, 1) * TAU, lay = Math.pow(hash(seed, i, 2), .55), r = radius * lay * k, dome = Math.sqrt(1 - lay * lay * .92), s = radius * (.075 + .13 * hash(seed, i, 3)) * (.35 + .65 * Math.min(1, u * 4)) * (1 + .35 * u);
        const y = p.y + s * .35 + radius * .52 * height * dome * hash(seed, i, 4) * k * (1 + .4 * u), roll = .25 * Math.sin(T * 1.4 + i);
        puff(p.x + Math.cos(an) * r + roll, y, p.z + Math.sin(an) * r, s, col, Math.max(1 - opacity, sstep(.45 + .3 * hash(seed, i, 5), 1, u)), hash(seed, i, 6), .9); }
    },

    impact({ p, u, color = 0xffd23c, size = 1.4, seed = 0, ink: inkCol = 0x14101f }) {
      if (!ok(u)) return; const st = Math.min(4, Math.floor(u * 5)), col = rgb(color).map(v => v * 1.7), dk = rgb(inkCol), sc = size * [.62, 1.12, 1, 1.12, 1.25][st], n = 11;
      a.copy(p).sub(C); const D = a.length(); a.multiplyScalar(-Math.min(.9, D * .2) / D).add(p); const rot = seed * 1.3 + st * .55;
      const star = (bt, ro, ri, cc, al, off) => { for (let i = 0; i < n; i++) { const an = rot + (i + .35 * sh(seed, i, 1)) / n * TAU, l = ro * (.55 + .75 * hash(seed, i, 2 + (st >> 1))), hw = Math.PI / n * 1.25, P2 = [];
        for (const [q, rr] of [[an - hw, ri], [an + hw, ri], [an, Math.max(l, ri * 1.1)]]) { const co = Math.cos(q) * rr, si = Math.sin(q) * rr; P2.push(a.x + R.x * co + Up.x * si + F.x * off, a.y + R.y * co + Up.y * si + F.y * off, a.z + R.z * co + Up.z * si + F.z * off); }
        tri(bt, ...P2, cc, al); tri(bt, P2[0], P2[1], P2[2], P2[3], P2[4], P2[5], a.x + F.x * off, a.y + F.y * off, a.z + F.z * off, cc, al); } };
      if (st < 3) { star(ink, sc * 1.13, sc * .50, dk, .92, 0); star(ink, sc, sc * .41, col, 1, 0); star(ink, sc * .58, sc * .25, [1.7, 1.7, 1.6], 1, 0); }
      // flying needles
      const m = 16, r0 = sc * (.35 + st * .28), r1 = sc * (1.15 + st * .30); for (let i = 0; i < m; i++) { const an = rot * .7 + (i + .5 * sh(seed, i, 5)) / m * TAU, l = .6 + .6 * hash(seed, i, 6), hw = .030 * (1.15 - st * .2) / (.4 + st * .25), pt = (q, r) => [a.x + (R.x * Math.cos(q) + Up.x * Math.sin(q)) * r, a.y + (R.y * Math.cos(q) + Up.y * Math.sin(q)) * r, a.z + (R.z * Math.cos(q) + Up.z * Math.sin(q)) * r];
        if (st > 0) tri(ink, ...pt(an - hw, r0 * l * 1.1), ...pt(an + hw, r0 * l * 1.1), ...pt(an, r1 * l * 1.1), i % 3 ? [2.2, 2.2, 2.1] : col, 1); }
      sprite(a.x, a.y, a.z, sc * 1.6, rgb(color), .28 * (1 - u), S.SPRITE, 0); sprite(a.x, a.y, a.z, sc * 2.4, rgb(color), .9 * (1 - u), S.GLINT, 0, .2 + seed);
    },

    trail({ points, color = 0x19d3c5, width = .5, opacity = 1, seed = 1 }) {
      const n = points.length; if (n < 2 || opacity <= 0) return; const P = [], sub = 5, cr = (p0, p1, p2, p3, k) => .5 * (2 * p1 + (p2 - p0) * k + (2 * p0 - 5 * p1 + 4 * p2 - p3) * k * k + (3 * p1 - p0 - 3 * p2 + p3) * k * k * k);
      for (let i = 0; i < n - 1; i++) { const A = points[Math.max(0, i - 1)], B = points[i], G = points[i + 1], H = points[Math.min(n - 1, i + 2)]; for (let j = 0; j < sub; j++) { const k = j / sub; P.push(cr(A.x, B.x, G.x, H.x, k), cr(A.y, B.y, G.y, H.y, k), cr(A.z, B.z, G.z, H.z, k)); } }
      const l = points[n - 1]; P.push(l.x, l.y, l.z); const col = rgb(color);
      ribbon(P, k => width * (.12 + .88 * Math.pow(k, .7)), col.map(v => v * 1.15), opacity, S.SMEAR, seed); ribbon(P, k => width * 1.5 * k, col, k => opacity * .22 * k * (1 - Math.pow(k, 12)), S.RIBBON, 0);
    },

    aura({ p, t = T, power = 1, color = 0x19d3c5, color2 = null, height = 2.6, radius = 1, seed = 0 }) {
      if (power <= .01) return; const c1 = rgb(color), c2 = rgb(color2 ?? color), pw = Math.min(power, 1.6), H = height * (.72 + .56 * pw), W = radius * (1.25 + .35 * pw);
      a.copy(C).sub(p).setY(0).normalize(); b.set(a.z, 0, -a.x);
      for (const front of [0, 1]) { const m = auraPool.get(), q = m.material.uniforms; q.uC.value.copy(p).addScaledVector(a, front ? radius * .55 : -radius * .45); q.uC.value.y += H * .5 - .12; q.uX.value.copy(b).multiplyScalar(W * (front ? .95 : 1.1)); q.uY.value.set(0, H * .5 * (front ? .9 : 1), 0);
        q.c1.value.fromArray(c1); q.c2.value.fromArray(c2); q.P.value = new THREE.Vector4(t + front * 3.3, seed * .371 + front * .5, Math.min(1.25, pw) * (front ? .75 : 1), front); m.renderOrder = front ? 25 : 15; }
      const N = Math.round(26 * pw); for (let i = 0; i < N; i++) { const rate = .55 + .6 * hash(seed, i, 1), ph = t * rate + hash(seed, i, 2), k = ph - Math.floor(ph), id = Math.floor(ph), an = hash(seed + id, i, 3) * TAU + k * 1.6, r = radius * (.45 + .75 * hash(seed + id, i, 4)) * (1 - .4 * k);
        sprite(p.x + Math.cos(an) * r, p.y + k * H * .95, p.z + Math.sin(an) * r, .036 * (1 - k) + .010, mixc(c1, WHITE, .3).map(v => v * 2.2), Math.min(1, k * 8) * pw, S.MOTE, 0, 0, (.036 * (1 - k) + .010) * 2.6); }
      a.set(0, 1, 0); const ring = []; for (let i = 0; i <= 36; i++) { const an = i / 36 * TAU, r = radius * (1.02 + .06 * Math.sin(an * 5 + t * 9)); ring.push(p.x + Math.cos(an) * r, p.y + .05, p.z + Math.sin(an) * r); } ribbon(ring, () => radius * .42, c1.map(v => v * 1.2), .7 * pw, S.RIBBON, .25, a);
    },

    cracks({ p, radius = 4, u, seed = 0, color = 0xff5a1f, glow: gl = 1, normal = null }) {
      if (!ok(u)) return; const col = rgb(color), front = radius * outExpo(Math.min(1, u / .5)), fade = 1 - sstep(.8, 1, u), n = 7; const N = f.copy(normal || a.set(0, 1, 0)).normalize().clone(); const bu = V3(), bv = V3(); basis(N, bu, bv);
      const line = (x, z, an, L, w, dep, id, start) => { const st = Math.max(4, Math.round(L / .35)), P = [], dl = L / st; let dist = start, nn = 0, ca = an;
        for (let i = 0; i <= st; i++) { P.push(p.x + bu.x * x + bv.x * z + N.x * .045, p.y + bu.y * x + bv.y * z + N.y * .045, p.z + bu.z * x + bv.z * z + N.z * .045); nn++;
          if (dist > front) break; ca = an + sh(seed + id, i, 1) * .75; let step = dl; if (dist + dl > front) step = Math.max(.01, front - dist);
          if (dep < 2 && i > 0 && i < st - 1 && hash(seed + id, i, 2) < (dep ? .28 : .5)) line(x, z, ca + (hash(seed + id, i, 3) < .5 ? -1 : 1) * (.6 + .5 * hash(seed + id, i, 4)), L * (.25 + .3 * hash(seed + id, i, 5)), w * .62, dep + 1, id * 13 + i + 1, dist);
          x += Math.cos(ca) * step; z += Math.sin(ca) * step; dist += dl; }
        if (P.length < 6) return; const ww = k => w * (1 - .88 * k); ribbon(P, k => ww(k) * 1.0, [.012, .008, .01], .92 * fade, S.SOLID, 0, N, ink); ribbon(P, k => ww(k) * 3.4, col.map(v => v * 1.15), gl * fade, S.CRACK, id * .137, N, glow, L * 2); };
      for (let i = 0; i < n; i++) line(0, 0, (i + .6 * hash(seed, i, 11)) / n * TAU, radius * (.75 + .35 * hash(seed, i, 12)), radius * .026 + .02, 0, i + 1, 0);
      if (gl > 0) sprite(p.x + N.x * .1, p.y + N.y * .1, p.z + N.z * .1, radius * .30, col, gl * .28 * (1 - u), S.SPRITE, 0);
    },

    beam({ from, to, t = T, power = 1, color = 0x19d3c5, core = 0xffffff, width = .7, seed = 1 }) {
      if (power <= .01) return; const c1 = rgb(color), c2 = rgb(core), pw = Math.min(power, 1.5), w = width * .5 * (.3 + .7 * pw) * (1 + .07 * Math.sin(t * 61) + .05 * Math.sin(t * 37)); a.copy(to).sub(from); const L = a.length(); if (L < .05) return; a.divideScalar(L);
      c.copy(from).add(to).multiplyScalar(.5); b.copy(C).sub(c).cross(a).normalize(); const m = beamPool.get(), q = m.material.uniforms; q.uC.value.copy(c); q.uX.value.copy(a).multiplyScalar(-L / 2).negate(); q.uY.value.copy(b).multiplyScalar(w * 1.7); q.c1.value.fromArray(c1); q.c2.value.fromArray(c2); q.P.value.set(t, seed * .317, Math.min(1, pw * 1.2), w); q.L.value = L;
      basis(a, d, e); const hx = d.clone(), hy = e.clone(); // spiral arcs
      for (let s = 0; s < 3; s++) { const P = [], N = Math.min(70, Math.round(L * 5) + 8); for (let i = 0; i <= N; i++) { const k = i / N, m2 = k * L, an = m2 * 2.1 / Math.max(.4, width) - t * 24 + s * TAU / 3, r = w * (1.12 + .28 * Math.sin(m2 * 3 - t * 19 + s)) * Math.min(1, m2 / w * .8 + .1) + sh(i, frame, s) * w * .14; P.push(from.x + a.x * m2 + (hx.x * Math.cos(an) + hy.x * Math.sin(an)) * r, from.y + a.y * m2 + (hx.y * Math.cos(an) + hy.y * Math.sin(an)) * r, from.z + a.z * m2 + (hx.z * Math.cos(an) + hy.z * Math.sin(an)) * r); }
        ribbon(P, () => w * .10, c1.map(v => v * 1.3), .8 * pw, S.RIBBON, .35); }
      const fl = 1 + .18 * sh(frame, 3, seed); sprite(from.x, from.y, from.z, w * 3 * fl, c1, .55 * pw, S.SPRITE, .7); sprite(to.x, to.y, to.z, w * 4.4 * fl, c1, .7 * pw, S.SPRITE, .8); sprite(to.x, to.y, to.z, w * 6 * fl, c1, .7 * pw, S.GLINT, 0, frame);
      for (let i = 0; i < 26; i++) { const ph = t * (2.6 + 1.5 * hash(seed, i, 1)) + hash(seed, i, 2), k = ph - Math.floor(ph), id = Math.floor(ph) + i * 57, dx = sh(id, 1, seed) * 1.0 - a.x * .8, dy = sh(id, 2, seed) - a.y * .8 + .3, dz = sh(id, 3, seed) - a.z * .8, l0 = w * (1 + 6 * k), l1 = l0 + w * 1.5 * (1 - k);
        ribbon([to.x + dx * l0, to.y + dy * l0, to.z + dz * l0, to.x + dx * l1, to.y + dy * l1, to.z + dz * l1], () => w * .13 * (1 - k * .6), mixc(c1, WHITE, .4).map(v => v * 2), (1 - k) * pw, S.RIBBON, .8); }
    },

    orb({ p, t = T, r = .5, color = 0x19d3c5, core = 0xffffff, seed = 0, power = 1 }) {
      if (r <= .005 || power <= 0) return; const c1 = rgb(color), m = orbPool.get(), q = m.material.uniforms, s = r * (1 + .035 * Math.sin(t * 43)); q.uC.value.copy(p); q.uX.value.copy(R).multiplyScalar(s * 2); q.uY.value.copy(Up).multiplyScalar(s * 2); q.c1.value.fromArray(c1); q.c2.value.fromArray(rgb(core)); q.P.value.set(t, seed * .291, power, 0);
      for (let i = 0; i < 4; i++) { const fr = frame + i, a0 = hash(seed, i, fr) * TAU, tilt = sh(seed + 5, i, fr), P = [], arc = .7 + 1.2 * hash(seed, i, fr + 9); for (let j = 0; j <= 9; j++) { const an = a0 + j / 9 * arc, rr = r * (1.06 + .20 * Math.sin(j / 9 * Math.PI) + .10 * sh(j, fr, i)), cx = Math.cos(an) * rr, cy = Math.sin(an) * rr; P.push(p.x + R.x * cx + Up.x * cy - F.x * r * tilt * .4, p.y + R.y * cx + Up.y * cy - F.y * r * tilt * .4, p.z + R.z * cx + Up.z * cy - F.z * r * tilt * .4); }
        ribbon(P, k => r * .10 * Math.sin(k * Math.PI) + .004, mixc(c1, WHITE, .4).map(v => v * 2), power, S.RIBBON, .8); }
      sprite(p.x, p.y, p.z, r * 3.6, c1, .20 * power, S.SPRITE, 0); sprite(p.x, p.y, p.z, r * 3.6, c1, .55 * power, S.GLINT, 0, .12);
    },

    tornado({ p, t = T, height = 8, radius = 2.4, color = 0x7fd8e0, opacity = 1, seed = 0, debris = 26 }) {
      if (opacity <= .01) return; const c1 = rgb(color);
      const set = (m, layer) => { const q = m.material.uniforms; q.uC.value.copy(p); q.c1.value.fromArray(c1); q.P.value.set(t, seed * 1.7, opacity, layer); q.G.value.set(height, radius, 0, 0); };
      set(tornBack.get(), 0); set(tornFront.get(), 0); set(tornFront.get(), 1);
      const prof = y => radius * (.13 + .87 * Math.pow(y, 1.75) + .10 * Math.exp(-y * 14)), cx = y => p.x + radius * .55 * Math.sin(y * 4.2 - t * 2.1 + seed * 1.7) * y * (1 - .35 * y), cz = y => p.z + radius * .45 * Math.cos(y * 3.6 - t * 1.7 + seed * 1.7) * y * (1 - .35 * y);
      for (let s = 0; s < 6; s++) { const P = [], y0 = ((t * .32 + s / 6 + hash(seed, s, 1) * .1) % 1), N = 26; for (let i = 0; i <= N; i++) { const k = i / N, y = clamp(y0 * 1.1 - .12 + k * .13, .01, 1), an = -t * 8.5 + s * 2.2 + k * 2.7, r = prof(y) * 1.22 + .08; P.push(cx(y) + Math.cos(an) * r, p.y + y * height, cz(y) + Math.sin(an) * r); }
        const al = opacity * Math.sin(Math.PI * clamp(y0)); ribbon(P, k => (.04 + radius * .035) * Math.sin(k * Math.PI) + .005, mixc(c1, WHITE, .4), al * .8, S.RIBBON, .35); }
      for (let i = 0; i < debris; i++) { const y = (hash(seed, i, 2) + t * (.10 + .12 * hash(seed, i, 3))) % 1, an = -t * (5 + 3 * hash(seed, i, 4)) + i * 2.4, r = prof(y) * (1.15 + .5 * hash(seed, i, 5)) + .25, s = (.07 + .16 * hash(seed, i, 6)) * Math.min(1, opacity * 1.5) * sstep(0, .08, y) * sstep(1, .85, y); if (s < .01) continue;
        Q.setFromEuler(E.set(t * 6 + i, t * 4 + i * 2, i)); cube(cx(y) + Math.cos(an) * r, p.y + y * height, cz(y) + Math.sin(an) * r, s, s * .7, s * .85, Q, i % 3 ? [.32, .30, .30] : [.55, .42, .28]); }
      for (let i = 0; i < 9; i++) { const ph = t * 1.1 + i / 9, k = ph - Math.floor(ph), an = -t * 5 + i * 2.1, r = radius * (.35 + .75 * k); puff(p.x + Math.cos(an) * r, p.y + .12 + .35 * k, p.z + Math.sin(an) * r, radius * (.14 + .12 * k) * Math.min(1, k * 5), mixc(c1, WHITE, .35).map(v => v * .7), Math.max(1 - opacity, sstep(.35, 1, k)), hash(i, 3), .8); }
    },

    /** phase = metres fallen so far (director integrates); without it t*16 is used */
    rain({ center = null, t = T, density = 1, speedScale = 1, color = 0xa8e6f0, opacity = 1, phase = null, size = 1 }) {
      if (opacity <= .01 || density <= 0) return; const m = rainPool.get(), q = m.material.uniforms; if (center) q.uC.value.copy(center); else q.uC.value.set(0, 0, 0);
      q.c1.value.fromArray(rgb(color)); q.P.value.set((phase ?? t * 16) % 3e4, speedScale, opacity, size); m.geometry.instanceCount = Math.min(RN, Math.round(1900 * density));
    },

    godrays({ p, t = T, color = 0xffd98a, height = 7, radius = 1.8, opacity = 1, seed = 0 }) {
      if (opacity <= .01) return; const col = rgb(color); a.copy(C).sub(p).setY(0).normalize(); b.set(a.z, 0, -a.x);
      const m = godPool.get(), q = m.material.uniforms; q.uC.value.copy(p); q.uC.value.y += height / 2; q.uX.value.copy(b).multiplyScalar(radius * 1.1); q.uY.value.set(0, height / 2, 0); q.c1.value.fromArray(col); q.P.value.set(t + seed * 7, 0, opacity, 0);
      a.set(0, 1, 0); const ring = []; for (let i = 0; i <= 40; i++) { const an = i / 40 * TAU; ring.push(p.x + Math.cos(an) * radius * .55, p.y + .04, p.z + Math.sin(an) * radius * .55); } ribbon(ring, () => radius * .5, col, .32 * opacity, S.RIBBON, 0, a);
      for (let i = 0; i < 34; i++) { const ph = t * (.05 + .07 * hash(seed, i, 1)) + hash(seed, i, 2), k = 1 - (ph - Math.floor(ph)), an = hash(seed, i, 3) * TAU + t * .25 * sh(seed, i, 4), r = radius * Math.sqrt(hash(seed, i, 5)) * lerp(.95, .25, k), tw = .5 + .5 * Math.sin(t * 5 + i * 2.7), s = .022 + .03 * hash(seed, i, 6);
        sprite(p.x + Math.cos(an) * r, p.y + k * height * .8, p.z + Math.sin(an) * r, s, mixc(col, WHITE, .4).map(v => v * 1.8), opacity * (.3 + .7 * tw) * sstep(0, .1, k) * sstep(1, .85, k), S.MOTE); if (i % 6 === 0) sprite(p.x + Math.cos(an) * r, p.y + k * height * .8, p.z + Math.sin(an) * r, s * 6, col, opacity * tw * sstep(0, .1, k) * sstep(1, .85, k), S.GLINT); }
    },

    /** p = centre of the anvil's base plate, scale 1 = 2.3 m long, 1.24 m tall. rot: Euler | Quaternion | yaw number. fall (m/s) adds heat streaks above */
    anvil({ p, rot = 0, scale = 1, heat = 1, opacity = 1, fall = 0, seed = 0 }) {
      if (opacity <= .01 || scale <= 0) return; const m = anvilPool.get(); m.position.copy(p); m.scale.setScalar(scale); if (rot && rot.isEuler) m.quaternion.setFromEuler(rot); else if (rot && rot.isQuaternion) m.quaternion.copy(rot); else m.rotation.set(0, +rot || 0, 0);
      const q = m.material.uniforms; q.H.value = heat; q.A.value = opacity; q.sd.value = seed * .23; m.material.blending = THREE.NormalBlending;
      if (heat > .02) sprite(p.x, p.y + .15 * scale, p.z, scale * 1.9, [1.3, .28, .03], heat * .22 * opacity, S.SPRITE, 0);
      if (fall > 0) for (let i = 0; i < 9; i++) { const x = p.x + sh(seed, i, 1) * scale * .9, z = p.z + sh(seed, i, 2) * scale * .4, y0 = p.y + scale * (.3 + hash(seed, i, 3)), l = fall * (.09 + .14 * hash(seed + frame, i, 4)); ribbon([x, y0 + l, z, x, y0, z], k => scale * .045 * (.1 + .9 * Math.sin(k * 2.7)), [2.0, .5, .06], k => opacity * k * .9, S.RIBBON, .35); }
    },

    // ---- extras (not in the brief, handy)
    /** simple glow; glint=1 adds a 4-point star */
    flare({ p, size = 1, color = 0xffffff, power = 1, glint = 1, rot = 0 }) { if (power <= 0) return; const col = rgb(color); sprite(p.x, p.y, p.z, size, col, power, S.SPRITE, .8 * power); if (glint) sprite(p.x, p.y, p.z, size * 2.2, col, power * glint, S.GLINT, 0, rot); },
    /** manga speed lines glued to the screen edge. cx,cy = NDC focus point; inner = free radius (0..1) */
    speedlines({ power = 1, color = 0xffffff, seed = 0, cx = 0, cy = 0, inner = .55, n = 70 }) {
      if (power <= .01) return; const D = Math.max(cam.near * 2, .5), hy = Math.tan(cam.fov * Math.PI / 360) * D / (cam.zoom || 1), hx = hy * cam.aspect, col = rgb(color), pt = (an, r) => { const x = (cx + Math.cos(an) * r) * hx, y = (cy + Math.sin(an) * r) * hy; return [C.x + F.x * D + R.x * x + Up.x * y, C.y + F.y * D + R.y * x + Up.y * y, C.z + F.z * D + R.z * x + Up.z * y]; };
      for (let i = 0; i < n; i++) { const an = (i + hash(seed + frame, i, 1)) / n * TAU, l = inner + .5 * hash(seed + frame, i, 2) + (1 - Math.min(1, power)) * .5, hw = .006 + .016 * hash(seed + frame, i, 3); tri(ink, ...pt(an - hw, 1.75), ...pt(an + hw, 1.75), ...pt(an, l), col, .8 * Math.min(1, power)); }
    },
  };
  // debug wrappers: a NaN vector would silently kill a whole batch, so skip such calls
  for (const k of Object.keys(fx)) if (typeof fx[k] === 'function' && k !== 'begin' && k !== 'end') { const g = fx[k]; fx[k] = o => { for (const n of ['p', 'from', 'to']) if (o[n] && !(o[n].x + o[n].y + o[n].z < Infinity)) { console.warn('vfx.' + k + ': bad ' + n); return; } g(o); }; }
  return fx;
}

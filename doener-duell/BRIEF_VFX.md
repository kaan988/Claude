# Brief VFX agent  -> you own vfx.js, worlds.js, vfx_test.html (nothing else)
Read CONTRACT.md. ES modules, `import * as THREE from 'three'`.

## vfx.js : `export function createVFX(scene)` returns immediate-mode `fx`
Per frame I call `fx.begin(camera, t)`, then any number of effect calls, then `fx.end()`. Objects come from pools; unused ones get visible=false.
`p`,`from`,`to`,`dir` are THREE.Vector3; `u` = effect progress 0..1 (draw nothing outside); `seed` int; colours are hex numbers; all params except position/u optional.
- lightning({from,to,u,seed,color,width,branches})        jagged camera-facing ribbon w/ white core + coloured glow, re-jags ~every 2 frames, branches
- shockwave({p,normal,u,radius,color,thickness})          expanding ring (flat on ground or along normal), soft inner fade
- burst({p,u,seed,color,color2,n,speed,size,gravity})     sparks as stretched streaks, ballistic, closed form
- debris({p,u,seed,n,speed,size,color,floorY})            chunky lit cubes flying, tumbling, landing (blocky toy-world bricks)
- dust({p,u,seed,n,radius,color,size,opacity})            stylised puffy cloud blobs expanding/fading (blocky or round, anime look)
- impact({p,u,color,size,seed})                           anime hit-star: spiky camera-facing star, 4-5 frame feel, white core
- trail({points:[Vector3...],color,width,opacity})        tapering ribbon through points (oldest first), camera-facing: dash/hammer/umbrella smears
- aura({p,t,power,color,color2,height,radius,seed})       flaming energy aura around a figure standing at p, plus rising motes
- cracks({p,radius,u,seed,color,glow})                    glowing ground cracks growing outward
- beam({from,to,t,power,color,core,width})                thick roaring energy beam: core + swirling layers + spiralling arcs, wobbling width
- orb({p,t,r,color,core,seed})                            swirling energy ball with fresnel rim + arcs
- tornado({p,t,height,radius,color,opacity,seed})         twisting funnel made of ribbons/shader, debris circling
- rain({center,t,density,speedScale,color,opacity})       streaks box around center; speedScale 0 => drops hang still as droplets. I pass `phase` (metres fallen) rather than integrating: use it if given
- steam({p,u,seed,radius})                                huge white cloud rolling outward
- godrays({p,t,color,height,radius,opacity})              holy light cone + drifting motes (for the döner)
- anvil({p,rot,scale,heat,opacity})                       chunky giant anvil mesh with glowing hot underside (heat 0..1); up to 14 at once
Additive glow materials: depthWrite false, toneMapped false, colours may exceed 1 (HDR half-float target + bloom exists in my post chain, so give cores values ~2-4). fog:false on additive ones.

## worlds.js : `export function createStormWorld(scene)` and `createForgeWorld(scene)`
Each returns {group, update({t, reveal, power, focus:Vector3, camera})}. group.visible=false when reveal<=0. `reveal` 0..1: the world washes outward from origin as a growing sphere/disc (radius 0 -> 90 m) covering the town with a glowing boundary edge. When reveal=1 it is a full environment (sky dome ~r 90 + ground at y=0.02 covering the plaza). I hide the town at reveal=1. Also export per-world `lights` I should apply: {sky,ground,hemiIntensity,key,keyIntensity,keyDir,fog,fogDensity}.
- Storm: night-indigo/teal hurricane: a gigantic spiralling cloud eye overhead with pale moonlight pouring through the centre, cloud walls rotating, wet mirror-like dark ground with ripple rings & fake reflection glints, distant sheet lightning flickers, floating shards of water. Majestic, cold.
- Forge: black-gold-ember: a gigantic hammered forge-sun high behind (visible sunspots, rotating glowing rune-less gear/ring structures), cracked basalt floor with animated lava veins, floating basalt cubes (instanced, bobbing), embers rising, lava falls in the distance. Oppressive, hot.
These two reveals are the money shots: spend your effort here. They must read at a glance on a phone in PORTRAIT framing (camera looks slightly up at a figure at the origin from 6 m, fov 60).
Strictly your own design: do not recreate any domain/scene from an existing anime.

## Cost limits
SwiftShader. Budget: any single effect < 60 ms at 720x1280, a world < 350 ms. Procedural noise in fragment shaders over the full screen: max ~3 octaves; prefer a baked noise DataTexture/CanvasTexture (seeded).

## Test
vfx_test.html + a small Playwright script (put it in dl/ ) rendering a grid of stills in portrait with a rough bloom so you can LOOK at them (Read the images) and iterate until they look like a high-end anime/game trailer rather than programmer art. `python /home/user/Claude/.claude/skills/doc-explainer-video/scripts/render.py` can serve as a base; node `require('playwright')` works with chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']}).
CPU is shared with two others: do not run long renders, one browser at a time, close it.
Post an early usable version of both files (all functions existing, correct signatures) FAST (within your first ~15 minutes), then polish in place without breaking signatures. Finish with a short report: any signature notes, timings. Don't git commit.

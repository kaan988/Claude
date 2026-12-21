"""One command: cues.json + work/<line>.wav + sfx + music -> mix.wav / mix.m4a, then prints a self-check.   mix.py [cues.json] [out_basename]"""
import sys, os, json, subprocess; H = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, H)
import numpy as np, soundfile as sf, pyloudnorm as pl
from scipy.signal import resample_poly
from scipy.ndimage import minimum_filter1d, uniform_filter1d
from dsp import *; import sfx, music
CU = json.load(open(sys.argv[1] if len(sys.argv) > 1 else H+'/cues.json')); OUT = sys.argv[2] if len(sys.argv) > 2 else H+'/mix'
LN = json.load(open(H+'/lines.json')); WHO = {l['id']: l['who'] for l in json.load(open(H+'/script.json'))['lines']}; DUR = CU['duration']; N = n_(DUR)
LV = dict(whoosh_s=-13, whoosh_l=-10, dash=-13, punch_s=-6, punch_m=-4, punch_l=-1, kick=-4, clang=-4, umbrella_open=-6, umbrella_block=-4, boom_s=-4, boom_l=-1, ground_crack=-5, thunder=-3, zap=-6,
    lightning_barrage=-4, rain_loop=-21, wind_loop=-21, fire_loop=-18, lava_burst=-5, anvil_drop=-10, anvil_hit=-3, charge_storm=-9, charge_forge=-10, reveal_storm=0, reveal_forge=0, beam_loop=-9, clash=-2,
    vinyl_stop=-3, silence_ring=-17, squeak=-9, flick=-3, flyaway=-9, twinkle=-12, pop=-9, ding=-10, stomach=-7, duck=-7, coo=-12, boing=-9, crowd_gasp=-8, angel=-10, bite=-6, crash_land=-3, slide=-14, step=-9,
    shutter=-8, tick=-7, riser=-13, slurp=-8, tornado_loop=-13, hammer_spin=-8, bonk=-3, awkward_silence=-5)
LEAD = dict(reveal_storm=.37, reveal_forge=.37, kick=.07, umbrella_open=.11)      # wind-up before the impact: the impact lands on the cue
HITS = {'punch_s', 'punch_m', 'punch_l', 'kick', 'dash', 'anvil_hit', 'zap', 'boom_s', 'boom_l', 'crash_land'}
VG = {'ben': 1.5, 'mira': 2, 'glut': 3.5, 'oma': 2, 'kemal': 1.5}; NEED = {'ben': 12}   # voice gain; wanted voice/background ratio in dB (others 11, shouts 11: they share the moment with the biggest effects)
kw = lambda x: hp(peak(x, 3000, 4, .5), 100)                                       # rough K-weighting for the ratio
rms = lambda x: 10*np.log10((x**2).mean()+1e-12)
S = sorted(CU['sfx'], key=lambda s: s['t']); stop = [s['t'] for s in S if s['name'] == 'vinyl_stop']; warned = set()
# --- sfx: hits steal the tail of earlier hits, so fast exchanges stay punchy instead of piling up
B = np.zeros((N+n_(8), 2))
for i, s in enumerate(S):
    nme, t = s['name'], s['t']
    if nme not in sfx.G:
        if nme not in warned: print('WARN unknown sfx', nme); warned.add(nme)
        continue
    x = sfx.make(nme, s.get('seed', i), s.get('dur')); x = rate(x, s.get('rate', 1) or 1); g = LV.get(nme, -8)+s.get('gain', 0)
    if nme in sfx.LOOPS: x = fade(x, .25 if len(x) > n_(1.5) else .05, .35 if len(x) > n_(1.5) else .08)
    if nme == 'anvil_drop':                                  # the falling tone ends exactly on the next impact
        h = [q['t'] for q in S if q['name'] in ('anvil_hit', 'boom_l') and q['t'] > t+.05]; t = h[0]-len(x)/SR if h else t
    if nme in HITS:
        later = [q['t'] for q in S if q['name'] in HITS and q['t'] > t+.05]
        if later and later[0]-t < 1.2:
            a = n_(later[0]-t+.01)                           # next hit pushes this tail down by 11 dB within 60 ms
            if a < len(x): e = np.ones(len(x)); k = min(n_(.06), len(x)-a); e[a:a+k] = np.linspace(1, .28, k); e[a+k:] = .28; x = x*e[:, None]
        same = sum(1 for q in S if q['name'] == nme and abs(q['t']-s['t']) < .4)
        g -= 1.6*max(0, min(same-2, 4))                      # flurries: single hits get lighter, the closing blow stays big
    x = st(x, s.get('pan', 0)); add(B, x, t-LEAD.get(nme, 0), db(g))
if stop:                                                     # re-lay everything from the stop on, without the older tails
    q0 = min(stop); k = n_(q0); B[k-n_(.005):k] *= np.linspace(1, 0, n_(.005))[:, None]; B[k:] = 0
    for i, s in enumerate(S):
        if s['t'] >= q0-1e-6 and s['name'] in sfx.G:
            x = rate(sfx.make(s['name'], s.get('seed', i), s.get('dur')), s.get('rate', 1) or 1); g = LV.get(s['name'], -8)+s.get('gain', 0)
            if s['name'] == 'vinyl_stop': nx = min([q['t'] for q in S if q['t'] > s['t']+.05], default=DUR); x = fade(x[:n_(min(.27, nx-s['t']))], 0, .02)
            add(B, st(x, s.get('pan', 0)), s['t']-LEAD.get(s['name'], 0), db(g))
B = B[:N]
lowm = lp(B.mean(1), 110); B = B-lp(B, 110)+st(lowm); B = hp(B, 32)                  # mono bass
B = comp(B*db(1.5), -9, 3, .008, .12); B = np.tanh(B*.85)/.85
# --- music
MG = dict(town=-1.5, tension=-.5, fight=.5, storm=1, forge=1, pause=-3.5, clash=1.5, oma=-2.5, outro=-1)      # the arc: loud specials, tiny jokes
CU['music'] = [{**m, 'gain': m.get('gain', 0)+MG.get(m['name'], 0)} for m in CU['music']]
Mu = music.render({**CU, 'music': [m for m in CU['music'] if not stop or m['t0'] < min(stop)]})
if stop:                                                     # sections that start after the stop survive
    q = min(stop); k = n_(q); nxt = [m['t0'] for m in CU['music'] if m['t0'] > q]; k2 = n_(min(nxt)) if nxt else N; Mu[k-n_(.005):k] *= np.linspace(1, 0, n_(.005))[:, None]; Mu[k:k2] = 0
    tail = music.render({**CU, 'music': [m for m in CU['music'] if m['t0'] > q]}); Mu[k:] = tail[k:]
# --- voices
V = np.zeros((N+n_(6), 2)); act = []
for l in CU['lines']:
    if l['id'] not in LN or not os.path.exists(f"{H}/work/{l['id']}.wav"): print('WARN no voice for', l['id']); continue
    x, _ = sf.read(f"{H}/work/{l['id']}.wav"); v = np.zeros_like(V); add(V, x, l['t'], db(VG[WHO[l['id']]]+l.get('gain', 0))); act.append((l['id'], l['t'], LN[l['id']]['dur']))
V = V[:N]
for q in stop: k = n_(q); late = [t for _, t, _ in act if t > q]; k2 = n_(min(late)) if late else N; V[k:k2] = 0
# --- sidechains: effects push the music a little, speech pushes both; each line gets as much ducking as it needs
e = env_follow(B, .003, .16); Mu = Mu*db(-6*np.clip(e/.6, 0, 1))[:, None]
def curve(depth):                                            # smooth gain curve in dB from (t0, t1, depth)
    c = np.zeros(N//48+1); T = np.arange(len(c))/1000
    for a, b, d in depth: c = np.minimum(c, -d*np.clip(np.minimum((T-a+.10)/.10, (b+.30-T)/.30), 0, 1)) if d else c
    return np.interp(np.arange(N), np.arange(len(c))*48, c)
need = {i: (13 if i == 'g3' else NEED.get(WHO[i], 11)) for i, _, _ in act}; dep = {i: 6. for i, _, _ in act}
mid = lambda x: bp(x, 350, 4500, 1)
def duck(x, k):
    d = curve([(t, t+D, dep[i]*k) for i, t, D in act]); return x*db(d)[:, None]-mid(x)*(db(d)*(1-db(d*.35)))[:, None]     # broadband + an extra dip where speech lives
def ratio(bg):
    r = {}; kv, kb = kw(V), kw(bg)
    for i, t, D in act: a, b = n_(t), min(N, n_(t+D)); r[i] = rms(kv[a:b])-rms(kb[a:b])
    return r
for it in range(7):
    m2, b2 = duck(Mu, 1.), duck(B, .85); R = ratio(m2+b2); bad = [i for i in R if R[i] < need[i]]
    if not bad: break
    for i in bad: dep[i] = min(26, dep[i]+(need[i]-R[i])*1.05+.4)
X = V+m2+b2
# --- master: glue, loudness, true-peak limiter with look-ahead
X = comp(X, -11, 1.8, .015, .2); meter = pl.Meter(SR); 
def limit(x, c):
    p = np.abs(resample_poly(x, 4, 1, axis=0)).max(1).reshape(-1, 4).max(1); g = np.minimum(1, c/np.maximum(p, 1e-9)); L_ = n_(.004); g = minimum_filter1d(g, 2*L_+1); h = g.copy(); r = np.exp(-1/(SR*.07)); v = 1.
    for k, q in enumerate(g.tolist()): v = q if q < v else 1-(1-v)*r if 1-(1-v)*r < q else q; h[k] = v
    h = uniform_filter1d(h, L_); return x*np.minimum(h, 1)[:, None], h
tp = lambda x: 20*np.log10(np.abs(resample_poly(x, 4, 1, axis=0)).max())
for ceil in (-1.7, -2.2, -2.7, -3.2):                        # AAC overshoots: lower the ceiling until the encoded file obeys -1 dBTP too
    CEIL = db(ceil); g = -14-meter.integrated_loudness(X)
    for _ in range(6):
        Y, h = limit(X*db(g), CEIL); l = meter.integrated_loudness(Y); g += -14-l
        if abs(l+14) < .05: break
    for q in stop:                                           # digital zero between the stop and the next sound
        a, b = n_(q+.28), n_(min([s['t'] for s in S if s['t'] > q+.05], default=DUR))-1; Y[a:b] = 0
    Y = fade(Y, .002, .05); sf.write(OUT+'.wav', Y, SR, subtype='PCM_24')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', OUT+'.wav', '-c:a', 'aac', '-b:a', '192k', OUT+'.m4a'], check=True)
    d = subprocess.run(['ffmpeg', '-v', 'error', '-i', OUT+'.m4a', '-f', 'f32le', '-ar', str(SR), '-'], capture_output=True).stdout; Z = np.frombuffer(d, np.float32).reshape(-1, 2).astype(float)
    if tp(Z) <= -1: break
stem = os.path.join(H, 'work'); [sf.write(f'{stem}/stem_{k}.wav', x, SR, subtype='FLOAT') for k, x in (('voice', V), ('music', m2), ('sfx', b2))]
# --- check
print('line    t   voice/bg  need  duck'); [print(f"{i:4s}{t:7.2f} {R[i]:7.1f} {need[i]:6.1f} {dep[i]:6.1f}{'' if R[i] >= need[i]-.3 else '   LOW'}") for i, t, _ in act]
gr = -20*np.log10(h); print(f"limiter: max {gr.max():.1f} dB, over 3 dB for {100*(gr > 3).mean():.1f}% of the time"); w = n_(1)
for a in range(0, int(DUR), 6): s = slice(n_(a), n_(a+6)); print(f"{a:4d}s LUFS {meter.integrated_loudness(Y[s]) if len(Y[s]) > SR else 0:6.1f}  GR max {gr[s].max():4.1f} mean {gr[s].mean():4.2f}", end='   ' if a % 12 == 0 else '\n')
for q in stop: nx = min([s['t'] for s in S if s['t'] > q+.05], default=DUR); z = Y[n_(q+.28):n_(nx-.002)]; print(f"\nsilence {q+.28:.2f}-{nx:.2f}s: peak {20*np.log10(np.abs(z).max()+1e-12):.0f} dBFS")
print(f"wav {meter.integrated_loudness(Y):.2f} LUFS, true peak {tp(Y):.2f} dBTP, {len(Y)/SR:.2f}s | m4a {meter.integrated_loudness(Z):.2f} LUFS, {tp(Z):.2f} dBTP, clipped {(np.abs(Y) >= .999).sum()}")

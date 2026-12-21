"""Original score, synthesised. Every section picks a whole number of bars that fills its slot exactly, so starts and ends are musical.
Drops inside storm / forge / clash lock to the picture cues (reveal_*, silence_ring, beam_loop). render(cues) -> stereo buffer."""
import sys, os, json; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from functools import lru_cache
from dsp import *
hz = lambda m: 440*2**((m-69)/12)
ex = lambda t, d: np.exp(-t/d)
N = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}
def M(s): return N[s[0]]+s.count('#')-s[1:].count('b')+12*(int(s[-1])+1)
def rn(*k): return np.random.default_rng(abs(hash(k)) % 2**32)
def saw(f, n, ph=0.):                                        # polyBLEP saw, constant or array frequency
    dt = np.broadcast_to(np.asarray(f, float)/SR, (n,)); p = (np.cumsum(dt)+ph) % 1; y = 2*p-1
    a = p < dt; u = p/dt; y = y-np.where(a, 2*u-u*u-1, 0); b = p > 1-dt; v = (p-1)/dt; return y-np.where(b, v*v+2*v+1, 0)
def env(n, a, r, s=1., d=.1):                                # attack, decay to s, release at the end
    t = np.arange(n)/SR; e = np.minimum(1, t/a)*(s+(1-s)*ex(np.maximum(0, t-a), d)); k = min(n, n_(r)); e[n-k:] *= np.linspace(1, 0, k); return e
def partials(f, d, L_):  t = t_(d); return sum(a*np.sin(2*np.pi*f*r*t+i)*ex(t, q) for i, (r, a, q) in enumerate(L_) if f*r < 18000)
C_ = lru_cache(4000)
@C_
def pizz(m, d, v=1):
    f = hz(m); t = t_(.7); y = sum(np.sin(2*np.pi*f*k*t)/k**1.3*ex(t, .20/k**.55)*np.sin(np.pi*k*.23) for k in range(1, 14) if f*k < 16000); return fade(y+.25*lp(rn(m).standard_normal(len(t)), 2500)*ex(t, .006), .001, .1)
@C_
def marimba(m, d, v=1): return partials(hz(m), .8, [(1, 1, .22), (3.93, .3, .06), (9.2, .12, .02)])+.1*hp(rn(m).standard_normal(n_(.8)), 1500)*ex(t_(.8), .004)
@C_
def musicbox(m, d, v=1): return partials(hz(m), 1.8, [(1, 1, .55), (2.0, .25, .4), (5.42, .3, .12), (8.9, .12, .05)])
@C_
def vibes(m, d, v=1): t = t_(d+1.2); return partials(hz(m), d+1.2, [(1, 1, 1.0), (4, .22, .35), (10.1, .06, .06)])*(1+.28*np.sin(2*np.pi*4.6*t))*env(len(t), .002, .8)
@C_
def upright(m, d, v=1):
    n = n_(d+.12); t = np.arange(n)/SR; f = hz(m)*(1+.02*ex(t, .02)); y = sum(np.sin(2*np.pi*np.cumsum(f)*k/SR)*a*ex(t, .6/k**.7) for k, a in ((1, 1), (2, .6), (3, .35), (4, .22), (5, .12), (6, .07))); return sat(y*env(n, .004, .1), 1.4)+.2*bp(rn(m).standard_normal(n), 500, 2500)*ex(t, .006)
@C_
def tuba(m, d, v=1): n = n_(d+.05); f = hz(m); y = lp(saw(f, n), min(900, f*7))+.6*np.sin(2*np.pi*f*np.arange(n)/SR); return sat(y*env(n, .02, .06, .7, .1), 1.5)
@C_
def clar(m, d, v=1): n = n_(d+.05); t = np.arange(n)/SR; f = hz(m)*(1+.005*np.sin(2*np.pi*5.2*t)*np.minimum(1, t/.25)); p = 2*np.pi*np.cumsum(f)/SR; return (np.sin(p)+.42*np.sin(3*p)+.22*np.sin(5*p)+.10*np.sin(7*p)+.06*np.sin(2*p))*env(n, .025, .05)
@C_
def accordion(m, d, v=1): n = n_(d+.06); f = hz(m); y = sum(saw(f*r, n, i*.3)*a for i, (r, a) in enumerate(((1, .6), (1.006, .6), (.995, .4), (2.004, .25)))); return peak(bp(y, 200, 4800), 1500, 5)*env(n, .03, .07)
@C_
def brass(m, d, v=1, br=1.):                                 # filter opens with the attack
    n = n_(d+.1); t = np.arange(n)/SR; f = hz(m)*(1-.02*ex(t, .03)); y = sum(saw(f*(1+q), n, i*.21) for i, q in enumerate((-.004, 0, .005))); e = np.minimum(1, t/.05)*(.65+.35*ex(t, .25)); lo, hi = lp(y, 500), lp(y, 2600*br); return sat((lo*(1-e*.6)+hi*e)*env(n, .02, .1)*.8, 1.6)
def st2(f):                                                  # decorrelated stereo voice
    g = lambda *a: np.stack([f(*a, s=0), f(*a, s=1)], 1); return C_(g)
@st2
def choir(m, d, v=1, s=0):
    n = n_(d+.9); t = np.arange(n)/SR; r = rn(m, s); y = sum(saw(hz(m)*(1+r.uniform(-.007, .007)+.004*np.sin(2*np.pi*r.uniform(4, 6)*t+i)), n, r.uniform()) for i in range(5)); return (sum(bp(y, c*.8, c*1.25, 1)*a for c, a in ((480, 1), (900, .7), (2600, .35), (3400, .2)))+.15*lp(y, 400))*env(n, .28, .9)*.5
@st2
def supersaw(m, d, v=1, s=0): n = n_(d+.08); r = rn(m, s, 1); y = sum(saw(hz(m)*(1+q+r.uniform(-.001, .001)), n, r.uniform()) for q in (-.011, -.006, 0, .006, .011)); return hp(lp(y, 6500), 180)*env(n, .003, .07, .6, .12)*.45
@st2
def strings(m, d, v=1, s=0): n = n_(d+.25); r = rn(m, s, 2); t = np.arange(n)/SR; y = sum(saw(hz(m)*(1+r.uniform(-.004, .004)+.003*np.sin(2*np.pi*5.5*t+i)), n, r.uniform()) for i in range(4)); return hp(lp(y, 4200), 150)*env(n, .06, .22)*.4
@C_
def reese(m, d, v=1): n = n_(d+.02); f = hz(m); y = saw(f*.994, n)+saw(f*1.006, n, .4)+.7*np.sin(2*np.pi*f*np.arange(n)/SR); y = sat(lp(y, 1400), 3); return (hp(y, 120)*.6+lp(sat(lp(y, 300), 2), 200))*env(n, .003, .02, .75, .08)
@C_
def arp(m, d, v=1): n = n_(.35); t = np.arange(n)/SR; y = saw(hz(m), n)+saw(hz(m)*1.007, n, .3); return (lp(y, 5000)*ex(t, .03)+lp(y, 1500)*ex(t, .10))*env(n, .002, .05)*.6
@C_
def bell(m, d, v=1): return partials(hz(m), 2.6, [(1, .8, 1.1), (2.76, .5, .6), (5.4, .3, .3), (.5, .4, 1.3), (8.9, .1, .1)])
# drums --------------------------------------------------
def nz(d, *k): return rn(*k).standard_normal(n_(d))
def sw(f0, f1, s, d): t = t_(d); return np.sin(2*np.pi*np.cumsum(f1+(f0-f1)*ex(t, s))/SR)
@C_
def kick(v=1): t = t_(.35); return sat(sw(190, 48, .028, .35)*ex(t, .13), 2.6)+.35*hp(nz(.35, 1), 2000)*ex(t, .003)
@C_
def snare(v=1): t = t_(.3); return .8*sw(300, 185, .015, .3)*ex(t, .05)+.9*bp(nz(.3, 2, v), 900, 9500)*ex(t, .075)+.5*hp(nz(.3, 3), 3000)*ex(t, .01)
@C_
def bigsnare(v=1): return rev(np.pad(snare(1), (0, n_(.4))), .5, 1.5, bright=6000)
@C_
def hat(v=1): t = t_(.06); return hp(nz(.06, 4, v), 7500)*ex(t, .014)
@C_
def ohat(v=1): t = t_(.3); return hp(nz(.3, 5), 7000)*ex(t, .09)
@C_
def shaker(v=1): t = t_(.09); return bp(nz(.09, 6, v), 4500, 11000)*np.sin(np.pi*t/.09)**2
@C_
def rim(v=1): return partials(820, .08, [(1, 1, .012), (2.1, .6, .008)])
@C_
def woodblock(v=1): return partials(980 if v == 1 else 740, .12, [(1, 1, .022), (2.4, .4, .012)])
@C_
def taiko(v=1): t = t_(1.1); f = 74*v; y = sw(f*2.2, f, .035, 1.1)*ex(t, .28)+.5*np.sin(2*np.pi*f*1.59*t)*ex(t, .12)+.6*bp(nz(1.1, 7, v), 200, 1800)*ex(t, .025); y = sat(y, 2.2); return rev(y+.4*bp(sat(y*2, 2), 120, 500), .3, 1.3, bright=3000)
@C_
def anvil(v=1): t = t_(1.); return rev(partials(690*v, 1., [(1, .7, .22), (1.51, .6, .2), (2.7, .6, .14), (4.3, .4, .09), (6.9, .3, .05)])+.4*hp(nz(1., 8), 3000)*ex(t, .004), .25, 1.2)
@C_
def crash(v=1): t = t_(2.2); return np.stack([hp(nz(2.2, 9, c), 3000)*ex(t, .55)+.4*bp(nz(2.2, 10, c), 1500, 5000)*ex(t, .2) for c in (0, 1)], 1)*.5
@C_
def revcym(d=1.): t = t_(d); return np.stack([hp(nz(d, 11, c), 2500) for c in (0, 1)], 1)*((t/d)**3)[:, None]*.5
@C_
def impact(v=1): t = t_(2.4); y = sat(sw(150, 36, .06, 2.4)*ex(t, .6), 2.5); y = y+.6*bp(sat(y*3+.3, 3), 100, 420)+.5*lp(nz(2.4, 12), 1800)*ex(t, .15); return rev(y, .3, 2.)
class Sec:
    """beats -> seconds grid (optionally warped), buses with their own reverb and kick pumping"""
    def __init__(s, dur, beats, bt=None): s.d = dur; s.n = beats; s.bt = bt or (lambda b: b*dur/beats); s.bus = {}; s.duck = []; s.rng = np.random.default_rng(int(dur*1000)+beats)
    def p(s, x, b, g=.5, pan=0., bus='dry', hum=0.):
        B = s.bus.setdefault(bus, np.zeros((n_(s.d+3.5), 2))); add(B, st(x, pan), max(0, s.bt(b)+hum*s.rng.uniform(-1, 1)), g)
    def ln(s, b, l): return round(s.bt(b+l)-s.bt(b), 3)
    def mel(s, ins, b, seq, g=.5, tr=0, leg=.95, **k):       # seq: "A4:.5 r:.5 C5:1"
        for q in seq.split():
            a, l = q.split(':'); l = float(l)
            if a != 'r': s.p(ins(M(a)+tr, s.ln(b, l*leg)), b, g, **k)
            b += l
        return b
    def ch(s, ins, b, notes, l, g=.3, spread=.0, tr=0, **k):
        for i, a in enumerate(notes.split()): s.p(ins(M(a)+tr, s.ln(b, l)), b, g, pan=spread*(2*i/max(1, len(notes.split())-1)-1), **k)
    def pat(s, ins, b, txt, step=.25, g=.5, **k):             # 'X' loud, 'x' normal, 'o' ghost
        for i, c in enumerate(txt.replace('|', '').replace(' ', '')):
            if c != '.': s.p(ins(), b+i*step, g*{'X': 1.25, 'x': .85, 'o': .35}[c], **k)
    def out(s, fx, lufs, cut=None):                          # fx: bus -> (reverb wet, rt, pump depth)
        y = np.zeros((n_(s.d+3.5), 2))
        for k, B in s.bus.items():
            wet, rt, pump = fx.get(k, (0, 1, 0))
            if pump and s.duck:
                e = np.ones(len(y)); r = 1-pump*np.exp(-t_(.35)/.09)
                for b in s.duck: i = n_(s.bt(b)); m = min(len(r), len(e)-i); e[i:i+m] = np.minimum(e[i:i+m], r[:m])
                B = B*e[:, None]
            y += rev(B, wet, rt)[:len(y)] if wet else B
        import pyloudnorm as pl; y = hp(y, 30); l = pl.Meter(SR).integrated_loudness(y[:n_(s.d)]); y = y*db(lufs-l)
        y = np.tanh(y*1.1)/1.1; k = n_(s.d+(3. if cut is None else cut)); y[max(0, k-n_(.4)):k] *= np.linspace(1, 0, k-max(0, k-n_(.4)))[:, None]; y[k:] = 0; return y
def beats_for(d, bpm, mult): return max(mult, int(round(d*bpm/60/mult))*mult)
# ---- town: sneaky pizzicato/clarinet tune in A minor over an oom-pah bass; the outro turns it to A major
T1 = "A4:.5 r:.5 C5:.5 B4:.25 C5:.25 A4:.5 E4:.5 r:.5 G#4:.5  B4:.5 r:.5 D5:.5 C5:.25 D5:.25 B4:.5 E4:.5 r:1"
T2 = "C5:.5 r:.5 F5:.5 E5:.25 D5:.25 C5:.5 A4:.5 r:.5 D5:.5  E5:.5 D#5:.5 E5:.5 G#4:.5 B4:.5 A4:.5 r:1"
CH = [('A2', 'E2', 'C4 E4 A4'), ('E2', 'B2', 'B3 D4 G#4'), ('F2', 'C3', 'A3 C4 F4'), ('E2', 'B2', 'B3 D4 G#4')]
def oom(s, b, ch, g=1., bass=upright):
    r, f, c = ch
    for k, n in ((0, r), (2, f)): s.p(bass(M(n), s.ln(b, .8)), b+k, .55*g)
    s.p(bass(M(r)+12, s.ln(b, .3)), b+3.5, .28*g)
    for k in (1, 3): s.ch(pizz, b+k, c, .4, .20*g, .5, bus='room', hum=.004)
def town(d, C):
    n = beats_for(d, 114, 4); s = Sec(d, n); B = n//4
    for b in range(B):
        k = b*4; last = b == B-1
        if not last: oom(s, k, CH[b % 4])
        else:                                                # stop-time ending: three stabs, then air for what comes
            for q in (0, 1, 2): s.ch(pizz, k+q, 'E3 B3 D4 G#4', .4, .35, .5, bus='room'); s.p(upright(M('E2'), .3), k+q, .6)
            s.p(revcym(round(s.ln(k, 3.8), 2)), k+.1, .35); continue
        s.pat(shaker, k, 'x.oxx.oxx.oxx.ox', g=.22, pan=.35, bus='room', hum=.004); s.pat(kick, k, 'x.......x.......', g=.32)
        s.pat(rim, k, '....x..o....x.o.', g=.38, pan=-.2, bus='room')
        if b % 4 == 3: s.pat(woodblock, k, '..........x.xxX.', g=.35, pan=.4, bus='room')
        if b % 2 == 0: s.mel(pizz if b < 4 else marimba, k, T1 if b % 4 == 0 else T2, .55, pan=-.15, bus='room'); s.mel(clar, k, T1 if b % 4 == 0 else T2, .13 if b < 4 else .22, tr=0 if b < 4 else 12, leg=.6, pan=.25, bus='room')
    return s.out({'room': (.16, .8, 0)}, -20)
def tension(d, C):                                           # stare-down: low heartbeat, lone clarinet questions, ticking wood, cluster strings
    n = beats_for(d, 84, 4); s = Sec(d, n); s.p(impact(), 0, .5)
    for b in range(0, n, 4):
        i = b//4; up = b/n
        for q in (0, .5): s.p(taiko(.8), b+q, .5-.2*(q > 0)); s.p(taiko(.8), b+2+q, .28)
        s.ch(strings, b, ['D2 A2', 'D2 Bb2', 'D2 G#2', 'D2 A2'][i % 4], 4, .5, .4, bus='hall'); s.pat(woodblock, b, '..x...x...x...x.', .25, .16+.2*up, pan=.5, bus='hall')
        if i >= n//8: s.ch(strings, b, 'A4 Bb4', 4, .10+.18*up, .8, bus='hall')
    s.mel(clar, 2, "D5:.75 C#5:.25 F5:1.5 r:1.5 E5:.5 D#5:.5 A4:2", .3, pan=-.4, bus='hall'); s.mel(tuba, 11, "D2:.75 D2:.25 Eb2:1 F2:.5 C#2:1.5", .55, pan=.3, bus='hall')
    s.mel(clar, 17, "A5:.25 r:.25 E5:.25 r:.25 G5:1.5", .24, bus='hall')
    for k in range(16): s.p(snare(1), n-4+k*.25, .03+.32*(k/15)**2, bus='hall')
    s.p(revcym(round(s.ln(0, 3), 2)), n-3, .6); return s.out({'hall': (.35, 2.2, 0)}, -22.5, .5)
# ---- the two character motifs: Mira = light, leaping upwards; Glut = heavy, dotted, crawling
MI = "D5:.5 A5:.5 G5:.25 A5:.25 E5:.5 F5:.75 C5:.25 E5:1  D5:.5 A5:.5 C6:.25 A5:.25 G5:.5 A5:1.5 r:.5"
GL = "D3:.75 D3:.25 Eb3:.5 D3:.5 F3:1 C#3:1  D3:.75 D3:.25 Ab3:.5 G3:.5 F3:.5 Eb3:.5 C#3:1"
BRK = ('X.....x...X.....', '....X..o.o..X..o', 'x.x.x.x.x.x.x.x.'); BRK2 = ('X..x..x...X..x..', '....X..o....X.xo', 'x.xxx.x.x.xxx.xx')
def drums(s, k, P, g=1.):
    s.pat(kick, k, P[0], g=.62*g); s.pat(snare, k, P[1], g=.5*g, bus='room'); s.pat(hat, k, P[2], g=.2*g, pan=.25)
    s.duck += [k+i*.25 for i, c in enumerate(P[0]) if c != '.']
RIFF = [('D2', 'D2 A3 D4 F4'), ('D2', 'D3 A3 D4 G4'), ('Bb1', 'Bb2 F3 Bb3 D4'), ('C2', 'C3 G3 C4 E4')]
def bassline(s, k, r, g=.5, P='x.xx.xx.x.xxX.x.', tr=0):
    for i, c in enumerate(P):
        if c != '.': s.p(reese(M(r)+tr+(12 if c == 'X' else 0), s.ln(k, .2)), k+i*.25, g, bus='pump')
def fight(d, C):
    n = beats_for(d, 150, 4); s = Sec(d, n); B = n//4; s.p(impact(), 0, .7); s.p(crash(), 0, .5)
    at = lambda t: int(round((t-C['t0'])/d*B)); sp = [x['t'] for x in C['sfx'] if x['name'] == 'hammer_spin' and C['t0'] < x['t'] < C['t0']+d]
    q0 = at(sp[0]) if sp else -9; quiet = [x['t'] for x in C['lines'] if C['t0']+d*.8 < x['t'] < C['t0']+d]; qe = int((min(quiet)-C['t0'])/d*n) if quiet else n
    for b in range(B):
        k = b*4; r, c = RIFF[b % 4]
        if k >= qe-1: s.ch(strings, k, 'D2 A2 D3', 4, .5, .4, bus='hall'); s.p(taiko(.8), k, .45); s.p(taiko(.8), k+2.5, .2); continue
        if q0 <= b < q0+2:                                   # hammer wind-up: band drops out, toms and a climbing line
            s.pat(taiko, k, 'X..x..x.X..x..x.', g=.55); s.pat(hat, k, 'x.x.x.x.xxxxxxxx', g=.2)
            for i in range(8): s.p(arp(M('D4')+[0, 1, 3, 4, 6, 7, 9, 10][i]+3*(b-q0), .2), k+i*.5, .4, bus='room')
            s.mel(brass, k, "D3:.75 D3:.25 Eb3:1 F3:.5 r:1.5", .5, tr=b-q0, bus='room'); continue
        drums(s, k, BRK if b % 2 == 0 else BRK2); bassline(s, k, r); s.pat(taiko, k, 'x.....x...x.....', g=.35)
        for i, x in enumerate('x..x..x...x.x...'):
            if x == 'x': s.ch(supersaw, k+i*.25, c, .2, .17, .6, bus='pump')
        if b % 8 in (0, 4, 8): s.p(crash(), k, .35)
        if b % 2 == 0:
            if (b//2) % 2 == 0: s.mel(supersaw, k, MI, .33, bus='pump'); s.mel(arp, k, MI, .30, tr=12, pan=.3, bus='room')
            else: s.mel(brass, k, GL, .60, pan=-.1, bus='room'); s.mel(brass, k, GL, .35, tr=-12, bus='room')
        if b % 4 == 3: s.pat(snare, k+3, 'xoXx', g=.5, bus='room')
    s.p(revcym(1.2), n-s.n*1.2/d, .5); return s.out({'room': (.14, .8, 0), 'pump': (.08, .8, .45), 'hall': (.35, 2.2, 0)}, -17.5, .4)
def drop(C, d, *names):                                      # seconds from section start to the picture cue
    t = [x['t']-C['t0'] for x in C['sfx'] if x['name'] in names and 0 < x['t']-C['t0'] < d-3]; return min(t) if t else 0.
def intro(d0, low, up, pad):                                 # held breath before a transformation
    s = Sec(d0, 4); s.p(taiko(.8), 0, .6); s.ch(strings, 0, low, 3.9, .55, .4, bus='hall'); s.ch(choir, 0, pad, 3.6, .4, .7, bus='hall')
    for i in range(12): s.p(taiko(1.), 1+i*.25, .06+.3*(i/11)**2)
    s.mel(up[0], .5, up[1], .4, bus='hall'); s.p(revcym(round(min(1.4, d0*.8), 2)), 4*(1-min(1.4, d0*.8)/d0), .6); return s.out({'hall': (.4, 2.4, 0)}, -21, .25)
def storm(d, C):                                             # D minor, ice choir + 16th arps, half-time giants
    a = drop(C, d, 'reveal_storm'); y = np.zeros((n_(d+3.5), 2))
    if a > .3: add(y, intro(a, 'D2 A2', (clar, 'A5:1 E6:2.4'), 'D4 A4 E5'), 0)
    D = d-a; n = beats_for(D, 138, 4); s = Sec(D, n); B = n//4; s.p(impact(), 0, .9); s.p(crash(), 0, .5); fz = drop(C, d, 'silence_ring'); fb = int(round((fz-a)/D*B)) if fz > a else -9
    H = [('D2', 'D4 A4 E5 F5', 'D4 A4 E5 F5 A5 E5 C5 A4'), ('Bb1', 'D4 F4 A4 E5', 'Bb3 F4 A4 D5 E5 D5 A4 F4'), ('G1', 'D4 G4 Bb4 F5', 'G3 D4 Bb4 F5 A5 F5 D5 Bb4'), ('A1', 'E4 A4 D5 G5', 'A3 E4 D5 G5 A5 G5 E5 D5')]
    for b in range(B):
        k = b*4; r, c, ar = H[b//1 % 4]
        if b == fb: s.p(bell(M('A6'), 1), k, .16, bus='hall'); s.ch(choir, k, 'D5 A5 E6', 3.2, .12, .8, bus='hall'); s.p(revcym(1.), k+4-1./s.ln(0, 1), .7); continue     # rain hangs in the air, so does the music
        hot = fb >= 0 and b > fb; s.ch(choir, k, c, 4, .50, .8, bus='hall'); s.p(upright(M(r)+12, s.ln(k, 3)), k, .3); s.p(reese(M(r)+(0 if M(r) > 33 else 12), s.ln(k, 3.6)), k, .32, bus='pump')
        A = [M(x) for x in ar.split()]
        for i in range(16): s.p(arp(A[i % 8]+(12 if i >= 8 else 0), .2), k+i*.25, .30, pan=.7*np.sin(i*.8), bus='hall')
        s.pat(taiko, k, 'X.....x.........' if not hot else 'X.....x...x...x.', g=.8); s.pat(kick, k, 'X.....x.........', g=.55); s.duck += [k, k+1.5]; s.p(bigsnare(), k+2, .62)
        if hot: s.pat(hat, k, 'x.xxx.xxx.xxx.xx', g=.2, pan=-.3); s.pat(snare, k, '............o.xX' if b % 2 else '................', g=.5, bus='hall')
        if b % 2 == 0: s.mel(strings, k, MI, .55, bus='hall'); s.mel(bell, k, "D5:3 A5:1 E5:3 r:1", .14, tr=12, bus='hall')
        if b == fb+1: s.p(impact(), k, .7); s.p(crash(), k, .6)
    add(y, s.out({'hall': (.32, 2.6, 0), 'pump': (.05, 1, .5)}, -17.8, .5), a); return y
def forge(d, C):                                             # D phrygian, brass and iron, quarter-note anvils
    a = drop(C, d, 'reveal_forge'); y = np.zeros((n_(d+3.5), 2))
    if a > .3: add(y, intro(a, 'D2 A2 D3', (tuba, 'D2:.5 D2:.25 Eb2:.75 F2:.5 C#2:1.2'), 'D3 A3 D4'), 0)
    D = d-a; n = beats_for(D, 108, 4); s = Sec(D, n); B = n//4; s.p(impact(), 0, .9); s.p(crash(), 0, .5)
    H = ['D3 A3 D4', 'Eb3 Bb3 Eb4', 'D3 A3 F4', 'C3 G3 Eb4']
    for b in range(B):
        k = b*4; c = H[b % 4]; r = c.split()[0]
        s.pat(taiko, k, 'X..xx.x.X..xx.xx', g=.62); s.pat(kick, k, 'X...x...X...x...', g=.5); s.duck += [k, k+1, k+2, k+3]
        for q in range(4): s.p(anvil(1. if q % 2 == 0 else .84), k+q, .30 if q % 2 else .20, pan=.35*(-1)**q)
        s.p(bigsnare(), k+1, .3); s.p(bigsnare(), k+3, .45); s.pat(shaker, k, 'xoxoxoxoxoxoxoxo', g=.25, pan=.4)
        bassline(s, k, r[:-1]+'2', .42, 'x.x.xx.xx.x.xx.X'); s.ch(choir, k, ' '.join(c.split()[1:]), 4, .28, .7, bus='hall')
        for q in (0, 1.5, 2.5): s.ch(brass, k+q, c, .4, .24, .5, bus='hall')
        if b % 2 == 0 and b < B-1: s.mel(brass, k, GL, .62, bus='hall'); s.mel(brass, k, GL, .5, tr=-12, bus='hall')
        if b == B-1: s.mel(brass, k, "D4:.5 C#4:.5 D4:.5 Eb4:.5 F4:.5 F#4:.5 G4:.5 G#4:.4", .55, bus='hall')   # climbs and never arrives: the pause cuts it off
    add(y, s.out({'hall': (.22, 1.8, 0), 'pump': (.04, 1, .4)}, -17.5, .03), a); return y
def pause(d, C):                                             # lift-lobby bossa nova in F
    n = beats_for(d, 138, 8); s = Sec(d, n)
    H = [('F2', 'C3', 'A3 E4 G4'), ('D2', 'A2', 'F3 C4 E4'), ('G2', 'D3', 'Bb3 F4 A4'), ('C2', 'G2', 'Bb3 E4 A4')]
    for b in range(n//4):
        k = b*4; r, f, c = H[b % 4]
        for q, x, l in ((0, r, 1.4), (1.5, f, .5), (2, f, 1.4), (3.5, r, .5)): s.p(upright(M(x), s.ln(k, l)), k+q, .5)
        for i, x in enumerate('x..x..x...x..x..' if b % 2 == 0 else '..x...x..x..x...'):
            if x == 'x': [s.p(pizz(M(q), .3), k+i*.25, .17, pan=-.35, bus='lobby', hum=.005) for q in c.split()]
        s.pat(rim, k, 'x.....x.....x...' if b % 2 == 0 else '....x.....x.....', g=.30, pan=.3, bus='lobby'); s.pat(shaker, k, 'xoxoxoxoxoxoxoxo', g=.17, pan=.45, bus='lobby', hum=.004); s.pat(kick, k, 'x.....o.x.....o.', g=.16)
        s.ch(strings, k, c, 4, .035, .8, bus='lobby')
    s.mel(vibes, 0, "C5:1.5 A4:.5 E5:1 D5:.5 C5:.5  r:.5 E5:1 F5:.5 E5:.5 C5:1.5  D5:1.5 A4:.5 Bb4:.5 D5:1 F5:.5  E5:1 D5:.5 A4:.5 r:.5 G4:1.5", .42, pan=.1, bus='lobby')
    return s.out({'lobby': (.16, 1.1, 0)}, -20.5, .05)
def clash_(d, C):                                            # both motifs on top of each other, tempo pulls ahead after the beam lock
    m = drop(C, d, 'beam_loop') or d*.55; m = m if .3*d < m < .75*d else d*.55; n = 16; v0, v1 = 8/m, 8/(d-m)
    s = Sec(d, n, lambda b: m*b/8 if b <= 8 else m+(d-m)*(1-(1-(b-8)/8*1.0)) if b <= 16 else d+(b-16)/v1); s.p(impact(), 0, 1.); s.p(crash(), 0, .6); s.p(impact(), 8, .9); s.p(crash(), 8, .6)
    for b in range(4):
        k = b*4; r, c = RIFF[(0, 2, 0, 3)[b]]; up = 2 if b > 1 else 0;      # everything steps up a tone at the lock
        drums(s, k, BRK2, 1.); s.pat(taiko, k, 'X..x..x.X..x..x.' if b < 2 else 'X.x.X.x.X.x.X.x.', g=.55); bassline(s, k, r, .5, 'xxxxxxxxxxxxxxxx' if b > 1 else 'x.xx.xx.x.xxX.x.', up)
        s.ch(choir, k, ' '.join(c.split()[1:]), 4, .30, .8, up, bus='hall'); s.pat(anvil, k, 'x...x...x...x...', g=.16)
        if b == 3: s.pat(snare, k, 'xxxxxxxxxxxxXXXX', g=.45, bus='room')
    for q, tr in ((0, 0), (8, 2)): s.mel(supersaw, q, MI, .34, tr=tr, bus='pump'); s.mel(strings, q, MI, .30, tr=12+tr, bus='hall'); s.mel(brass, q, GL, .55, tr=tr, bus='room'); s.mel(brass, q, GL, .42, tr=tr-12, bus='room')
    return s.out({'room': (.12, .8, 0), 'hall': (.25, 1.8, 0), 'pump': (.05, .8, .4)}, -16.5, .02)
def oma(d, C):                                               # tiny C major waltz: music box, a wheezing accordion, tuba
    n = beats_for(d, 156, 12); s = Sec(d, n); H = [('C3', 'E4 G4'), ('G2', 'F4 B4'), ('G2', 'F4 G4'), ('C3', 'E4 G4'), ('A2', 'E4 C5'), ('D3', 'F4 A4'), ('G2', 'F4 B4'), ('C3', 'E4 G4')]
    for b in range(n//3):
        k = b*3; r, c = H[b % 8]; s.p(tuba(M(r), s.ln(k, .7)), k, .30)
        for q in (1, 2): s.ch(accordion, k+q, c, .35, .10, .3, bus='room')
        s.p(rim(), k+1, .10, bus='room'); s.p(rim(), k+2, .10, bus='room')
    s.mel(musicbox, 0, "G5:1 E5:.5 F5:.5 G5:1  A5:1 G5:2  D5:1 F5:.5 E5:.5 D5:1  E5:2 r:1  C6:1 B5:.5 A5:.5 E5:1  A5:1.5 G5:.5 F5:1  G5:1 B4:1 D5:1  C5:2 r:1", .42, pan=.15, bus='room')
    s.mel(accordion, 12, "E5:3 D5:1.5 C5:1.5 D5:3 C5:2", .08, pan=-.35, bus='room'); return s.out({'room': (.18, 1., 0)}, -20.5, .4)
def outro(d, C):                                             # town tune again, sun is out (A major), button on the last beats
    n = beats_for(d, 116, 4); s = Sec(d, n); B = n//4; J = [('A2', 'E2', 'C#4 E4 A4'), ('E2', 'B2', 'B3 D4 G#4'), ('F#2', 'C#3', 'A3 C#4 F#4'), ('E2', 'B2', 'B3 D4 G#4')]
    mj = lambda q: q.replace('C5', 'C#5').replace('F5', 'F#5')
    for b in range(B-1):
        k = b*4; oom(s, k, J[b % 4] if b < B-2 else J[3] if b % 4 else J[1]); s.pat(shaker, k, 'x.oxx.oxx.oxx.ox', g=.24, pan=.35, bus='room'); s.pat(kick, k, 'x.......x.......', g=.35); s.pat(snare, k, '....x.......x..o', g=.16, bus='room')
        if b % 2 == 0: s.mel(marimba, k, mj(T1), .5, pan=-.15, bus='room'); s.mel(clar, k, mj(T1), .2, tr=12, leg=.6, pan=.25, bus='room'); s.mel(pizz, k, mj(T1), .35, bus='room')
    k = 4*(B-1)                                              # walk-up ... dum, DUM.
    s.mel(pizz, k, "E4:.5 F#4:.5 G#4:.5 B4:.5", .6, bus='room'); s.mel(clar, k, "E5:.5 F#5:.5 G#5:.5 B5:.5", .2, leg=.6, bus='room'); s.mel(upright, k, "E2:.5 F#2:.5 G#2:.5 B2:.5", .5)
    for q, c, r in ((2, 'E4 G#4 B4 D5', 'E2'), (2.5, 'A3 C#4 E4 A4 C#5', 'A2')): s.ch(pizz, k+q, c, .4, .40, .5, bus='room'); s.ch(marimba, k+q, c, .4, .22, .5, bus='room'); s.p(upright(M(r), .3), k+q, .7); s.p(kick(), k+q, .4); s.p(snare(), k+q, .16, bus='room')
    s.p(musicbox(M('A6'), .5), k+2.5, .2, bus='room'); return s.out({'room': (.16, .8, 0)}, -19.5, .0)
SECT = dict(town=town, tension=tension, fight=fight, storm=storm, forge=forge, pause=pause, clash=clash_, oma=oma, outro=outro)
def render(cues):
    y = np.zeros((n_(cues['duration']), 2))
    for m in sorted(cues.get('music', []), key=lambda m: m['t0']):
        if m['name'] not in SECT: print('WARN unknown music section', m['name']); continue
        x = SECT[m['name']](m['t1']-m['t0'], {'t0': m['t0'], 'sfx': cues['sfx'], 'lines': cues['lines']}); add(y, x, m['t0'], db(m.get('gain', 0)))
    return y
if __name__ == '__main__':
    import soundfile as sf, pyloudnorm as pl, time; H_ = os.path.dirname(os.path.abspath(__file__)); c = json.load(open(sys.argv[1] if len(sys.argv) > 1 else H_+'/cues.json')); t0 = time.time(); y = render(c); sf.write(H_+'/work/music.wav', y, SR, subtype='FLOAT')
    for m in c['music']: s = y[n_(m['t0']):n_(m['t1'])]; print(f"{m['name']:8s} {m['t1']-m['t0']:5.2f}s LUFS {pl.Meter(SR).integrated_loudness(s):6.1f} peak {np.abs(s).max():.2f} corr {np.corrcoef(s.T)[0,1]:.2f}")
    print('gen', round(time.time()-t0, 1), 's', np.isfinite(y).all())

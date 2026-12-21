"""Procedural sound effects. make(name, seed, dur) -> stereo 48 kHz, peak about -1 dBFS; every seed is a new variation.
Blocks: paint() = noise shaped by a free time/frequency mask, tone() = swept oscillator, modal() = struck metal/wood, rev() = room."""
import sys, os, zlib; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from dsp import *
G = {}; LOOPS = {'rain_loop', 'wind_loop', 'fire_loop', 'beam_loop', 'tornado_loop', 'hammer_spin'}
def sfx(f): G[f.__name__] = f; return f
def ex(t, d): return np.exp(-t/d)*(t >= 0)
def paint(g, dur, fn, stereo=True, N=1024):                  # fn(t[:,None], f[None]) -> gain
    h = N//4; n = n_(dur); F = n//h+6; w = np.sqrt(np.hanning(N+1)[:N]); t = (np.arange(F)*h/SR-N/2/SR)[:, None]; f = np.fft.rfftfreq(N, 1/SR)[None]
    m = fn(np.maximum(t, 0), np.maximum(f, 20)); m = np.broadcast_to(m, (F, N//2+1)); o = []
    for _ in range(2 if stereo else 1):
        X = np.fft.rfft(g.standard_normal((F, N))*w, axis=1)*m; y = np.fft.irfft(X, axis=1)*w; b = np.zeros((F+4)*h+N)
        for k in range(4): s = y[k::4]; b[k*h:k*h+len(s)*N] += s.reshape(-1)
        o.append(b[N//2:N//2+n]/1.5)
    return np.stack(o, 1) if stereo else o[0]
def band(f, c, w): return np.exp(-(np.log2(f/c)/w)**2)       # bell around c, w in octaves
def tone(f, dur=None, ph=0., shape='sin'):
    f = np.broadcast_to(f, (n_(dur),)) if np.ndim(f) == 0 else f; p = np.cumsum(f)/SR+ph
    if shape == 'sin': return np.sin(2*np.pi*p)
    if shape == 'saw': return sum(np.sin(2*np.pi*p*k)/k*(f*k < 20000) for k in range(1, 25))*.6
    if shape == 'sq': return sum(np.sin(2*np.pi*p*k)/k*(f*k < 20000) for k in range(1, 26, 2))*.8
    return 2*np.abs(2*(p % 1)-1)-1
def modal(g, dur, f0, ratios, decs, amps=None, jit=.012):
    t = t_(dur); y = np.zeros(len(t))
    for k, (r, d) in enumerate(zip(ratios, decs)):
        a = (amps[k] if amps is not None else 1/(1+k*.35)); f = f0*r*(1+g.uniform(-jit, jit))
        if f < 18000: y += a*np.sin(2*np.pi*f*t+g.uniform(0, 6.3))*ex(t, d)*(1+.25*np.sin(2*np.pi*g.uniform(2, 9)*t))
    return y
METAL = [1, 1.51, 2.09, 2.74, 3.41, 4.33, 5.18, 6.42, 7.9, 9.6, 11.8]
def thump(g, f1, f0, dur, dec, sw=.03, drive=2.2): t = t_(dur); y = sat(tone(f0+(f1-f0)*ex(t, sw))*ex(t, dec), drive); return fade(y+.5*bp(sat(y*3+.3, 2), 110, 500), 0, .03)
def crack(g, dur=.03, hpf=1500): return hp(g.standard_normal(n_(dur))*ex(t_(dur), dur/4), hpf)
def debris(g, dur, n, lo=300, hi=2600, t0=0.):              # small stones: short resonant ticks scattered in time
    b = np.zeros((n_(dur), 2))
    for _ in range(n):
        t = t0+(dur-t0-.1)*g.beta(1.1, 3); f = np.exp(g.uniform(np.log(lo), np.log(hi))); q = t_(.06)
        add(b, st(np.sin(2*np.pi*f*q*(1-.8*q))*ex(q, g.uniform(.004, .016))+.5*bp(g.standard_normal(len(q)), f*.7, f*1.6)*ex(q, .008), g.uniform(-.9, .9)), t, g.uniform(.1, 1)*(1-t/dur))
    return b
def L(dur, *parts):                                          # layer stack: (signal, time, gain[, pan])
    b = np.zeros((n_(dur), 2))
    for p in parts: add(b, st(fade(p[0], 0, min(.06, len(p[0])/SR/3)), p[3] if len(p) > 3 else 0), p[1], p[2])
    return b
def boomcore(g, dur, sub=42, big=1.):
    t = t_(dur); s = sat(tone(sub+(150*big)*ex(t, .035)+10*ex(t, .4))*ex(t, .42*big), 2.5)
    body = paint(g, dur, lambda t, f: ex(t, .22*big)*band(f, 90+1400*ex(t, .09*big), 1.5)*5+ex(t, .6*big)*band(f, 130, 1.1)*2.2)
    air = paint(g, dur, lambda t, f: ex(t, .05)*(f > 1800)*1.3+ex(t, .35*big)*band(f, 2600, 1.4)*.22)
    s = s*.8+.75*bp(sat(s*3+.4, 3), 95, 420)               # upper harmonics, so a phone speaker still 'hears' the sub
    return fade(st(s)*1.0+norm(sat(norm(body, 1.6), 1.3), .9)+norm(air, .5), 0, .08)
# ---- movement
def whoosh(g, d, lo, hi, w=.55, at=.45):
    k = g.uniform(.9, 1.12); y = paint(g, d, lambda t, f: np.exp(-((t/d-at)/.20)**2)*(band(f, lo*k+(hi-lo)*k*np.exp(-((t/d-at-.03)/.2)**2), w)*3+.35*band(f, hi*2.2*k, .8)*np.exp(-((t/d-at)/.1)**2)))
    t = t_(d)/d; p = g.choice([-1, 1])*np.clip((t-at)*1.7, -.7, .7); m = y.mean(1); a = (p+1)*np.pi/4; return norm(y*.5+np.stack([m*np.cos(a), m*np.sin(a)], 1))
@sfx
def whoosh_s(g, d): return whoosh(g, .30, 350, 2100)
@sfx
def whoosh_l(g, d): return rev(L(.8, (whoosh(g, .8, 160, 1300, .8), 0, 1), (tone(55+50*np.sin(np.pi*t_(.8)/.8))*np.sin(np.pi*t_(.8)/.8)**2, 0, .3)), .15, .8)
@sfx
def dash(g, d):
    a = whoosh(g, .42, 300, 4200, .6, .2); s = t_(.25); return rev(L(.6, (a, 0, 1), (thump(g, 240, 70, .2, .05), .03, .5), (tone(500+2600*(s/.25)**.5)*ex(s, .06), .02, .10)), .18, .7, bright=8000)
def punch(g, k):                                             # k 0..2 size: click + knuckle crunch + body + sub + room
    b = L(.5+.25*k, (crack(g, .018, 2200), 0, .55+.1*k), (sat(paint(g, .12, lambda t, f: ex(t, .022+.01*k)*band(f, 1050-180*k, 1.1)*4, False), 2), .002, .75),
          (thump(g, 330-40*k, 72-13*k, .45, .07+.045*k, .022), 0, .95), (sat(paint(g, .2, lambda t, f: ex(t, .05+.02*k)*band(f, 260, .8)*5, False), 2.5), .004, .55+.1*k))
    if k: add(b, st(crack(g, .02, 1200), g.uniform(-.5, .5)), .022, .35)
    if k > 1: add(b, boomcore(g, .8, 40, .5), .012, .55); add(b, debris(g, .7, 12), .05, .25)
    return rev(sat(b*1.25, 1.5), .10+.05*k, .5+.3*k, bright=5000)
@sfx
def punch_s(g, d): return punch(g, 0)
@sfx
def punch_m(g, d): return punch(g, 1)
@sfx
def punch_l(g, d): return punch(g, 2)
@sfx
def kick(g, d): return rev(L(.6, (whoosh(g, .2, 400, 1800), 0, .35), (punch(g, 1)[:n_(.6)], .07, .9), (thump(g, 180, 50, .4, .13), .07, .6)), .1, .6)
@sfx
def flick(g, d):                                             # tiny nail snap, then an absurdly big answer is up to the cue list
    t = t_(.12); return rev(L(.3, (crack(g, .006, 3000), 0, .7), (tone(1500+1500*ex(t, .01))*ex(t, .018), .001, .7), (modal(g, .1, 900, [1, 2.7], [.012, .008]), 0, .4)), .12, .5, bright=9000)
@sfx
def flyaway(g, d):                                           # upward, vanishing whistle with doppler flutter and a star ping
    D = 1.7; t = t_(D); f = 500*2**(2.1*(t/D)**.7)*(1+.012*np.sin(2*np.pi*(9+5*t)*t)); a = np.minimum(1, t/.04)*(1-t/D)**1.6
    b = L(2.6, (tone(f)*a, 0, .6, -.2), (tone(f*2.003)*a, 0, .13, .2), (paint(g, D, lambda t, f_: band(f_, 500*2**(2.1*(t/D)**.7), .25)*(1-t/D)*3), 0, .3)); add(b, twinkle(g, 0)[:n_(.9)], 1.72, .45); return rev(b, .3, 1.8)
@sfx
def slide(g, d):
    D = .75; r = 1+.5*np.interp(t_(D), np.linspace(0, D, 60), g.uniform(-1, 1, 60)); y = paint(g, D, lambda t, f: np.minimum(1, t/.03)*np.maximum(0, 1-t/D)**1.2*(band(f, 1300-700*t/D, .8)*2.5+band(f, 240, .8)*2)); return rev(L(D, (y*r[:, None], 0, 1), (debris(g, D, 26, 700, 4500), 0, .45)), .08, .5)
@sfx
def step(g, d): return rev(L(.16, (thump(g, 190, 85, .12, .025, .01, 1.5), 0, .7), (paint(g, .1, lambda t, f: ex(t, .014)*band(f, g.uniform(1100, 1700), .8)*3, False), .003, .7), (paint(g, .1, lambda t, f: ex(t, .02)*band(f, 3500, .6)*2, False), .035, .3)), .05, .3)
@sfx
def crash_land(g, d):
    b = L(2.2, (boomcore(g, 1.4, 38, .9), .0, 1), (punch(g, 2)[:n_(.8)], 0, .6), (debris(g, 1.6, 60, 250, 3000), .06, .7))
    for k in range(5): add(b, st(modal(g, .5, g.uniform(500, 1500), METAL[:6], [.12, .1, .08, .05, .04, .03]), g.uniform(-.8, .8)), .12+.13*k*g.uniform(.7, 1.3), .22*.75**k)
    return rev(b, .2, 1.4)
# ---- weapons
@sfx
def clang(g, d):                                             # hammer on umbrella: heavy anvil mode + bright shaft + spring rattle
    f = g.uniform(300, 360); b = L(1.8, (crack(g, .012, 2500), 0, .9), (sat(modal(g, 1.5, f, METAL, .55/(1+np.arange(11)*.45)), 1.4), 0, .75, -.15), (modal(g, 1.2, f*3.37, METAL[:7], .4/(1+np.arange(7)*.5)), .001, .30, .3),
          (thump(g, 260, 62, .4, .10), 0, .8), (paint(g, .3, lambda t, f: ex(t, .05)*band(f, 5200, .9)*3), 0, .3)); return rev(b, .22, 1.3, bright=9000)
def flap(g, f, dec): return paint(g, .25, lambda t, q: np.minimum(1, t/.006)*ex(t, dec)*(band(q, f, .9)*4+band(q, f*5, .8)))
@sfx
def umbrella_open(g, d):                                     # slide-click, FWUMP of cloth, ribs snapping tight, small ring
    b = L(.9, (whoosh(g, .16, 900, 3200), 0, .3), (crack(g, .01, 2500), .10, .5), (flap(g, 330, .05), .12, 1), (thump(g, 190, 70, .3, .07), .12, .75))
    for k in range(6): add(b, st(crack(g, .006, 1800), g.uniform(-.7, .7)), .135+.007*k, .3)
    add(b, st(modal(g, .6, 1450, METAL[:5], [.2, .15, .1, .07, .05])), .16, .09); return rev(b, .13, .6)
@sfx
def umbrella_block(g, d): return rev(L(.8, (flap(g, 260, .06), 0, .9), (thump(g, 240, 80, .35, .10), 0, .9), (modal(g, .7, 720*g.uniform(.95, 1.05), METAL[:6], [.18, .14, .1, .07, .05, .04]), .002, .28), (crack(g, .01), 0, .5), (tone(180-60*t_(.4)/.4)*np.sin(2*np.pi*24*t_(.4))*ex(t_(.4), .12), .02, .3)), .16, .8)
@sfx
def bonk(g, d):                                              # hollow helmet: detuned bell-wood, rubbery pitch drop, tiny birds
    t = t_(.5); b = L(1.2, (crack(g, .008, 1500), 0, .6), (tone(410+260*ex(t, .018))*ex(t, .10), 0, .9), (modal(g, .9, 520, [1, 1.47, 2.56, 4.1], [.3, .2, .12, .06]), 0, .5), (tone(300*(1+.10*np.sin(2*np.pi*13*t)))*ex(t, .16), .05, .28)); return rev(b, .12, .6)
@sfx
def hammer_spin(g, d):                                       # one heavy pass per turn, doppler on the pass, metallic hum on top
    t = t_(d); hz = np.minimum(1, .45+t/1.0)*6.2; p = np.cumsum(hz)/SR; e = np.exp(-((((p+.5) % 1)-.5)/.17)**2); pan = np.sin(2*np.pi*p)
    q = np.interp; T = t; y = paint(g, d, lambda t, f: (.25+q(t[:, 0], T, e)[:, None])*(band(f, 210+420*q(t[:, 0], T, e)[:, None], .7)*3+band(f, 1700, .9)*.7*q(t[:, 0], T, e)[:, None]))
    h = tone(74*(1+.10*(e-.4)), shape='saw')*(.25+e); h = lp(h, 700); return norm(np.stack([(y[:, 0]*.8+h*.35)*(1-.45*pan), (y[:, 1]*.8+h*.35)*(1+.45*pan)], 1), .8)
# ---- power
@sfx
def boom_s(g, d): return rev(boomcore(g, 1.1, 50, .55), .15, .9, bright=4000)
@sfx
def boom_l(g, d): return rev(L(2.8, (boomcore(g, 2.6, 33, 1.5), 0, 1), (crack(g, .03, 900), 0, .7), (debris(g, 2.2, 50), .1, .35)), .28, 2.4, bright=3500)
@sfx
def ground_crack(g, d):                                      # chain of splits running away, each lower and further out
    b = np.zeros((n_(1.7), 2)); t = 0
    for k in range(9): add(b, st(sat(paint(g, .14, lambda t, f: ex(t, .02)*band(f, 1900/(1+.25*k), 1.0)*5, False), 2.5), (-1)**k*k/10), t, .9*.88**k); add(b, st(thump(g, 200, 60, .2, .05)), t, .5*.85**k); t += g.uniform(.03, .11)
    add(b, paint(g, 1.6, lambda t, f: np.minimum(1, t/.1)*ex(t, .5)*band(f, 75, .8)*5), 0, .9); add(b, debris(g, 1.6, 45), .1, .5); return rev(b, .14, 1.)
def bolt(g, dur, n):                                         # tearing electric crackle: random clicks, denser at the start
    b = np.zeros(n_(dur)); i = (n_(dur)*g.beta(.8, 2.6, n)).astype(int); b[np.minimum(i, len(b)-1)] = g.uniform(.3, 1, n)*g.choice([-1, 1], n); return b
@sfx
def thunder(g, d):
    D = 3.4; b = L(D, (norm(hp(bolt(g, .5, 500)*1.+crack(g, .5, 800)*.8, 700)), 0, .8), (norm(bp(bolt(g, .8, 300), 250, 2500)), .01, .9), (boomcore(g, 1.6, 36, 1.), .03, .9)); r = np.interp(t_(D), np.linspace(0, D, 26), g.uniform(.15, 1, 26))
    add(b, paint(g, D, lambda t, f: np.minimum(1, t/.05)*ex(t, .95)*(band(f, 85, 1.0)*7+band(f, 300, .9)*1.6))*r[:, None], .05, 1.); return rev(b, .3, 2.8, bright=3500)
@sfx
def zap(g, d):
    D = .45; t = t_(D); w = np.interp(t, np.linspace(0, D, 90), g.uniform(-1, 1, 90)); f = 130*(1+.5*w)+900*ex(t, .03)
    b = L(.7, (sat(hp(tone(f, shape='saw'), 300)*(.5+.5*np.sign(np.sin(2*np.pi*61*t+3*w)))*ex(t, .13), 2.5), 0, .5), (hp(bolt(g, D, 260), 1500), 0, .9, .2), (crack(g, .03, 2500), 0, .8), (thump(g, 300, 80, .2, .05), 0, .4)); return rev(b, .16, .8, bright=10000)
@sfx
def lightning_barrage(g, d):
    D = 2.6; b = np.zeros((n_(D+1), 2)); t = 0
    while t < D-.2: k = g.uniform(.6, 1); add(b, st(rate(zap(g, 0), g.uniform(.7, 1.3)).mean(1), g.uniform(-.9, .9)), t, .7*k); add(b, st(norm(bp(bolt(g, .4, 200), 300, 5000)), g.uniform(-.8, .8)), t, .7*k); add(b, boomcore(g, .8, 45, .5), t+.01, .5*k); t += g.uniform(.09, .24)
    add(b, thunder(g, 0)[:n_(1.6)], D-.3, .9); return sat(b*.8, 1.6)
def crossloop(y, x=.25):                                     # equal-power seam so loops can be tiled by the mixer
    k = n_(x); a = np.linspace(0, 1, k)[:, None]; y = y.copy(); y[:k] = y[:k]*np.sqrt(a)+y[-k:]*np.sqrt(1-a); return y[:-k]
@sfx
def rain_loop(g, d):
    y = paint(g, d, lambda t, f: (f/3000)**.35*band(f, 5200, 1.7)*.9+band(f, 420, .9)*.35); b = np.zeros_like(y)
    for _ in range(int(55*d)): f = g.uniform(900, 4200); q = t_(.03); add(b, st(np.sin(2*np.pi*f*q*(1+4*q))*ex(q, .005), g.uniform(-1, 1)), g.uniform(0, d), g.uniform(.05, .3)**1.3)
    return norm(y, .6)+b*.8
def gust(g, d, k=7): return np.interp(t_(d), np.linspace(0, d, max(3, int(d*k/3))), g.uniform(.25, 1, max(3, int(d*k/3))))
def windy(g, d, c, sp, res):
    e = gust(g, d); T = t_(d); E_ = lambda t: np.interp(t[:, 0], T, e)[:, None]; return paint(g, d, lambda t, f: E_(t)**1.5*(band(f, c*2**(sp*(E_(t)-.5)), res)*2.5+band(f, c*3.1*2**(sp*(E_(t)-.5)), res*.5)*.5+band(f, 130, .8)*.8), N=2048)
@sfx
def wind_loop(g, d): return norm(windy(g, d, 420, 1.2, .35), .8)
@sfx
def tornado_loop(g, d):                                      # rotating howl: fast pan and amplitude, low roar, flying bits
    t = t_(d); y = windy(g, d, 300, 1.4, .4)*1.; r = paint(g, d, lambda t, f: band(f, 95, .9)*5+band(f, 900, .8)*.7); y = norm(y)+norm(r, .9); p = np.sin(2*np.pi*(1.7*t+.15*np.sin(2*np.pi*.3*t))); b = debris(g, d, int(14*d), 500, 3500)
    return norm(sat(np.stack([y[:, 0]*(1-.45*p), y[:, 1]*(1+.45*p)], 1)*.8, 1.4)+b*.2, .85)
@sfx
def fire_loop(g, d):
    y = paint(g, d, lambda t, f: band(f, 160, 1.1)*3+band(f, 700, 1.0)*.5)*(.5+.5*gust(g, d, 24))[:, None]; b = np.zeros_like(y)
    for _ in range(int(26*d)): add(b, st(norm(bp(g.standard_normal(n_(.02))*ex(t_(.02), .003), 700, 6000)), g.uniform(-1, 1)), g.uniform(0, d), g.uniform(.05, .8)**2.2)
    return norm(y, .65)+b*.8
@sfx
def beam_loop(g, d):                                         # thick detuned saw stack + sizzling air + slow phasing
    t = t_(d); o = []
    for c in (0, 1): s = sum(tone(np.full(len(t), f*(1+g.uniform(-.006, .006))), shape='saw', ph=g.uniform()) for f in (55, 110, 110.4, 165, 220.7, 331)); o.append(peak(peak(s, 900, 6), 2600, 5)*(1+.3*np.sin(2*np.pi*31*t+c)))
    y = sat(norm(np.stack(o, 1), 1.2), 2); return norm(y*.6+norm(paint(g, d, lambda t, f: band(f, 4500*(1+.3*np.sin(2*np.pi*1.3*t)), .9)), .6)+st(tone(41., d))*.4, .85)
@sfx
def lava_burst(g, d):                                        # wet bubble bloops into a fiery blast
    b = L(1.7, (boomcore(g, 1.4, 44, .8), .08, .9), (paint(g, 1.4, lambda t, f: np.minimum(1, t/.08)*ex(t, .4)*(band(f, 500+900*ex(t, .3), 1.0)*3)), .04, .55))
    for k in range(9): q = t_(.14); f = g.uniform(110, 300); add(b, st(tone(f*(1+1.6*(q/.14)**2))*np.sin(np.pi*q/.14)**.7, g.uniform(-.6, .6)), g.uniform(0, 1.0), g.uniform(.15, .5))
    f = fire_loop(g, 1.5); add(b, f*ex(t_(1.5), .5)[:, None], .1, .5); return rev(sat(b, 1.5), .18, 1.2, bright=4000)
@sfx
def anvil_drop(g, d):                                        # falling: descending air-tone with growing roar, ends right at impact
    D = 1.1; t = t_(D); u = t/D; f = 1250*2**(-1.9*u); y = L(D, (tone(f*(1+.006*np.sin(2*np.pi*17*t)))*u**1.2, 0, .4), (paint(g, D, lambda t, q: (t/D)**2*(band(q, 1500*2**(-1.6*t/D), .6)*2.5+band(q, 180, .9)*3)), 0, .9)); return fade(norm(y), .02, .03)
@sfx
def anvil_hit(g, d):
    f = g.uniform(195, 225); b = L(2.8, (boomcore(g, 2., 36, 1.1), 0, 1), (sat(modal(g, 2.6, f, METAL, 1.1/(1+np.arange(11)*.5)), 1.5), 0, .7), (modal(g, 1.5, f*5.1, METAL[:6], .5/(1+np.arange(6)*.5)), 0, .22, .3), (crack(g, .02, 2000), 0, .9), (debris(g, 1.5, 35), .06, .4)); return rev(b, .25, 1.8)
def riserbase(g, D, f0, octs, col):
    t = t_(D); u = t/D; f = f0*2**(octs*u**1.6); s = sum(tone(f*r, shape='saw')*a for r, a in ((1, .5), (1.503, .3), (2.01, .3))); s = lp(s, 5000)*u**1.4; tr = .55+.45*np.sin(2*np.pi*np.cumsum(5+22*u**2)/SR)
    return st(s*tr)*.35+paint(g, D, lambda t, q: (t/D)**1.8*band(q, col*2**(2.2*t/D), .7)*1.6)
@sfx
def charge_storm(g, d):
    D = d or 1.8; b = riserbase(g, D, 110, 2.2, 900); t = t_(D)
    for _ in range(int(14*D)): x = D*g.beta(2.5, 1); add(b, st(rate(norm(hp(bolt(g, .12, 60), 1800)), 1), g.uniform(-.9, .9)), min(x, D-.12), .35*x/D)
    return fade(norm(b), .05, .03)
@sfx
def charge_forge(g, d):
    D = d or 1.8; b = riserbase(g, D, 55, 1.5, 260); k = .0
    while k < D-.08: add(b, boomcore(g, .3, 48, .35), k, .35+.5*k/D); add(b, st(modal(g, .3, 420, METAL[:6], [.08]*6)), k, .10+.12*k/D); k += .34*(1-.75*k/D)
    add(b, fire_loop(g, D)*(t_(D)/D)[:, None]**2, 0, .7); return fade(norm(sat(b, 1.4)), .05, .03)
def chordpad(g, D, fs, bright, shape='saw'):
    o = []
    for c in (0, 1): o.append(sum(tone(np.full(n_(D), f*(1+g.uniform(-.005, .005))), shape=shape, ph=g.uniform()) for f in fs for _ in (0, 1)))
    return lp(np.stack(o, 1), bright)/len(fs)
def reveal(g, tail): return rev(tail, .32, 3.2, bright=5000, size=2)
@sfx
def reveal_storm(g, d):                                      # suck-in, impact, then an icy open chord blowing outwards
    D = 2.5; t = t_(2.1); e = np.minimum(1, t/.03)*ex(t, .9); b = L(D, (whoosh(g, .4, 300, 5000, .8, .85), 0, .7), (boomcore(g, 2.1, 31, 1.5), .36, 1.1), (thunder(g, 0)[:n_(2.1)], .38, .7),
        (chordpad(g, 2.1, [73.4, 110, 146.8, 220, 329.6, 440], 3800)*e[:, None], .38, .8), (paint(g, 2.1, lambda t, f: ex(t, .8)*band(f, 6500*2**(-1.5*t), .9)*2), .38, .45))
    for k in range(14): add(b, st(modal(g, .5, g.uniform(2200, 6000), [1, 2.76], [.12, .05]), g.uniform(-1, 1)), .5+1.5*g.beta(1, 2), .07)
    return reveal(g, sat(b*.8, 1.4))
@sfx
def reveal_forge(g, d):
    D = 2.5; t = t_(2.1); e = np.minimum(1, t/.02)*ex(t, .85); b = L(D, (lava_burst(g, 0)[:n_(.5)][::-1].copy(), 0, .45), (boomcore(g, 2.1, 29, 1.7), .36, 1.2), (anvil_hit(g, 0)[:n_(2.1)], .37, .55),
        (sat(chordpad(g, 2.1, [58.3, 87.3, 116.5, 138.6, 174.6], 1900)*2, 2)*e[:, None], .38, .75), (fire_loop(g, 2.1)*ex(t, 1.)[:, None], .38, .7)); return reveal(g, sat(b*.8, 1.6))
@sfx
def clash(g, d):                                             # both powers lock: clang + zap + blast, ring tearing upwards
    t = t_(1.6); return rev(L(2.2, (clang(g, 0)[:n_(1.8)], 0, .8), (zap(g, 0), 0, .7), (boomcore(g, 1.8, 36, 1.2), .005, 1), (tone(600*2**(.6*t))*np.sin(2*np.pi*43*t)*ex(t, .5), .02, .16)), .25, 1.8)
@sfx
def riser(g, d): return fade(norm(riserbase(g, d or 2., 80, 3, 500)), .05, .01)
# ---- comedy
@sfx
def vinyl_stop(g, d):                                        # needle scratch, then a groove slowing to a halt
    D = .27; t = t_(D); u = t/D; sp = np.maximum(0, 1-u)**1.5; ph = np.cumsum(sp)/SR; s = sum(np.sin(2*np.pi*f*ph*3)*a for f, a in ((220, .4), (277, .3), (330, .3), (110, .5)))*(.6+.4*np.sign(np.sin(2*np.pi*ph*9)))
    k = paint(g, .13, lambda t, f: np.sin(np.pi*np.minimum(1, t/.13))*band(f, 900+2600*np.abs(np.sin(2*np.pi*11*t)), .35)*4, False); return fade(norm(L(D, (k, 0, .9), (s*np.minimum(1, sp*4), .06, .6), (crack(g, .02), 0, .5))), .001, .03)
@sfx
def silence_ring(g, d): D = 2.2; t = t_(D); return st(tone(3150., D)*np.minimum(1, t/.05)*ex(t, .7)+.35*tone(3157., D)*ex(t, .9))*.35
@sfx
def awkward_silence(g, d):                                   # one cricket, faint wind
    D = d or 2.6; b = norm(windy(g, D, 380, .8, .4), .05); t0 = .35
    while t0 < D-.5:
        for k in range(3): q = t_(.045); add(b, st(tone(4350*(1+.01*np.sin(2*np.pi*40*q)))*np.sin(np.pi*q/.045)**.8*(.6+.4*np.sin(2*np.pi*130*q)), .45), t0+.062*k, .35)
        t0 += g.uniform(.75, .95)
    return rev(b, .10, .8)
@sfx
def squeak(g, d):                                            # dry axle: stick-slip chirp, two-note
    b = np.zeros((n_(.5), 2)); k = g.uniform(.93, 1.08)
    for t0, D, a, z in ((0, .16, 1150, 1650), (.22, .13, 1500, 1200)): q = t_(D); f = k*(a+(z-a)*q/D)*(1+.02*np.sin(2*np.pi*70*q)); add(b, st(bp(tone(f, shape='saw')*np.sin(np.pi*q/D)**.6*(.6+.4*np.sin(2*np.pi*95*q)), 900, 6500)), t0, .7)
    return rev(b, .08, .4)
@sfx
def twinkle(g, d):
    b = np.zeros((n_(1.1), 2)); r = g.integers(0, 3)
    for k, s in enumerate([0, 7, 12, 16, 24]): add(b, st(modal(g, .7, 1568*2**((s+r)/12), [1, 2.01, 3.9], [.22, .12, .05], [1, .3, .15], .001), (-1)**k*.6), .05*k, .35)
    return rev(b, .3, 1.4, bright=11000)
@sfx
def pop(g, d): t = t_(.09); k = g.uniform(.85, 1.2); return rev(L(.12, (tone(k*(320+900*(t/.09)**.6))*ex(t, .022)*np.minimum(1, t/.002), 0, .9), (crack(g, .005, 2000), 0, .25)), .06, .3)
@sfx
def ding(g, d): f = 1760*g.uniform(.99, 1.01); return rev(L(1.8, (modal(g, 1.7, f, [1, 2.41, 3.9, 5.6], [.7, .4, .2, .1], [1, .55, .3, .15], .002), 0, .7), (crack(g, .006, 3000), 0, .3), (modal(g, 1.4, f*1.0, [1, 2.41], [.6, .3], [1, .4], .004), .16, .45)), .15, .9, bright=9000)
@sfx
def stomach(g, d):                                           # wobbling formant gurgle with bubbles
    D = 1.25; t = t_(D); w = np.interp(t, np.linspace(0, D, 14), g.uniform(-1, 1, 14)); f = 62+26*w+22*np.sin(np.pi*t/D); s = tone(f, shape='saw')*(.55+.45*np.sin(2*np.pi*np.cumsum(13+7*w)/SR)); a = np.sin(np.pi*t/D)**.5
    y = L(D, (peak(peak(lp(s, 900), 230, 9, 2), 520, 8, 3)*a, 0, .7)); 
    for _ in range(9): q = t_(.09); add(y, st(tone(g.uniform(140, 330)*(1+q/.09))*np.sin(np.pi*q/.09)), g.uniform(.1, D-.15), .3)
    return rev(norm(sat(y, 1.6)), .05, .3)
@sfx
def duck(g, d):                                              # rubber duck: reed squeeze and sad release
    b = np.zeros((n_(.6), 2)); k = g.uniform(.95, 1.08)
    for t0, D, a, m, z, v in ((0, .17, 620, 1040, 900, 1), (.23, .20, 820, 760, 520, .6)): q = t_(D); u = q/D; f = k*np.interp(u, [0, .3, 1], [a, m, z]); y = tone(f, shape='sq'); y = peak(peak(bp(y, 500, 7000), 1450, 10, 2.5), 2900, 8, 3)*np.sin(np.pi*u)**.45+.12*g.standard_normal(len(q))*np.sin(np.pi*u); add(b, st(y), t0, .5*v)
    return rev(b, .08, .4)
@sfx
def coo(g, d):                                               # pigeon: gru-GRUU-gru, soft with throat roll
    b = np.zeros((n_(1.3), 2)); k = g.uniform(.94, 1.06)
    for t0, D, f, v in ((0, .22, 330, .6), (.27, .48, 395, 1), (.82, .30, 335, .7)): q = t_(D); u = q/D; y = tone(k*f*(1+.10*np.sin(np.pi*u)))*np.sin(np.pi*u)**.7*(.65+.35*np.sin(2*np.pi*23*q)); add(b, st(y+.25*sat(y*2, 2)+.05*lp(g.standard_normal(len(q)), 900)*np.sin(np.pi*u)), t0, .7*v)
    return rev(b, .14, .7)
@sfx
def boing(g, d): t = t_(1.0); f = 150*(1+.7*ex(t, .25))*(1+.32*np.sin(2*np.pi*(8+9*t)*t)*ex(t, .4)); y = tone(f, shape='tri')*ex(t, .28); return rev(L(1., (y, 0, .7), (tone(f*3.01)*ex(t, .16), 0, .22), (crack(g, .01), 0, .3)), .08, .4)
def vowel(g, D, f0, form, br):                               # little formant singer: glottal saw + breath through 4 bells
    t = t_(D); n = len(t); f = f0*(1+.008*np.sin(2*np.pi*g.uniform(4.8, 6)*t+g.uniform(0, 6))); s = tone(f, shape='saw', ph=g.uniform())+br*g.standard_normal(n); return sum(bp(s, c*.88, c*1.12, 1)*a for c, a in form)
@sfx
def crowd_gasp(g, d):                                        # 14 people breathing in sharply, some voiced "oh"
    D = 1.; b = np.zeros((n_(1.5), 2))
    for k in range(14):
        D = g.uniform(.35, .6); t = t_(D); a = np.sin(np.pi*np.minimum(1, t/D)**.7)**1.2; c = g.uniform(.85, 1.3); y = paint(g, D, lambda t, f: band(f, 1100*c*(1+.5*t/D), .35)*2+band(f, 2700*c, .3), False)*a
        if k % 2: y = norm(y, .5)+norm(vowel(g, D, g.uniform(150, 330)*np.linspace(.95, 1.22, len(t)), [(560*c, 1), (950*c, .7), (2600*c, .2)], .1), .55)*a
        add(b, st(norm(y, .5), g.uniform(-.9, .9)), g.uniform(0, .12), .5)
    return rev(b, .15, .8)
@sfx
def angel(g, d):                                             # holy choir shimmer on the doener: open major add9, slow bloom
    D = d or 3.; b = np.zeros((n_(D), 2)); t = t_(D); e = np.minimum(1, t/.35)*np.minimum(1, (D-t)/.7)
    for f in (261.6, 392, 523.3, 587.3, 659.3, 784): 
        for _ in range(3): add(b, st(norm(vowel(g, D, np.full(len(t), f*(1+g.uniform(-.004, .004))), [(800, 1), (1200, .6), (2800, .25), (3600, .15)], .05), .3)*e, g.uniform(-.9, .9)), 0, .5)
    for k in range(int(9*D)): add(b, st(modal(g, .5, g.choice([2093, 2349, 2637, 3136, 4186]), [1, 2.7], [.16, .05], [1, .2], .002), g.uniform(-1, 1)), g.uniform(.1, max(.2, D-.5)), .10)
    return rev(b, .45, 2.6, bright=9000)
@sfx
def bite(g, d):                                              # crust crunch + moist follow-up
    b = np.zeros((n_(.42), 2))
    for k in range(16): add(b, st(sat(paint(g, .03, lambda t, f: ex(t, .005)*band(f, g.uniform(1400, 4200), .7)*5, False), 2), g.uniform(-.4, .4)), .13*g.beta(1.2, 1.5)+(.17 if k > 9 else 0), g.uniform(.3, .9))
    add(b, paint(g, .2, lambda t, f: np.minimum(1, t/.02)*ex(t, .05)*band(f, 480, .7)*3), .02, .8); return rev(b, .03, .2)
@sfx
def slurp(g, d):                                             # straw at the bottom of the cup: airy suction breaking into gurgles
    D = d or 1.5; t = t_(D); u = t/D; e = np.minimum(1, t/.05)*np.minimum(1, (D-t)/.06); k = 10+20*u; gate = np.interp(t, np.linspace(0, D, int(D*42)), g.uniform(0, 1, int(D*42)))**(.4+2.4*0+0*u); gate = 1-(1-gate)*np.clip(u*2.2, .15, 1)
    y = paint(g, D, lambda t, f: band(f, 1500+700*t/D, .4)*2.2+band(f, 3800, .5)*.9)*(gate*e)[:, None]; y = norm(y, .7)
    for _ in range(int(26*D)): x = D*g.beta(2.2, 1); q = t_(.05); add(y, st(tone(g.uniform(350, 1100)*(1+.9*q/.05))*np.sin(np.pi*q/.05)), min(x, D-.06), g.uniform(.15, .5))
    return rev(y, .04, .25)
@sfx
def shutter(g, d):                                           # rolling shop shutter: slats rattle down, slam
    D = 1.0; b = np.zeros((n_(1.6), 2)); t = 0
    while t < D: add(b, st(modal(g, .12, g.uniform(700, 1100), METAL[:6], [.03, .025, .02, .015, .01, .01])+crack(g, .12, 1200)*.5, g.uniform(-.4, .4)), t, .30+.2*t); t += .034*g.uniform(.85, 1.15)
    add(b, boomcore(g, .5, 70, .35), D, .8); add(b, st(modal(g, .5, 310, METAL, [.18]*11)), D, .5); return rev(b, .12, .7)
@sfx
def tick(g, d): return rev(L(.08, (modal(g, .07, 2100*g.uniform(.95, 1.05), [1, 1.9, 3.1], [.008, .005, .003]), 0, .7), (crack(g, .004, 3000), 0, .5)), .05, .25)
def make(name, seed=0, dur=None):
    g = np.random.default_rng(zlib.crc32(f'{name}:{seed}'.encode())); f = G[name]
    if name in LOOPS: dur = dur or 3.; y = crossloop(f(g, min(dur, 9.)+.25)) if name not in ('hammer_spin',) else f(g, dur)
    else: y = f(g, dur or 0)
    if name in LOOPS and len(y) < n_(dur): y = np.tile(y, (-(-n_(dur)//len(y)), 1))[:n_(dur)]
    y = hp(y, 24); return fade(norm(y, .89), .001, .02)
if __name__ == '__main__':                                   # contact sheet: spectrogram + level numbers of every effect
    import matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as P, time
    names = sys.argv[2:] or list(G); r = -(-len(names)//8); fig, ax = P.subplots(r, 8, figsize=(26, 2.7*r)); ax = np.atleast_1d(ax).ravel()
    for a, n in zip(ax, names):
        t0 = time.time(); y = make(n); m = y.mean(1); q = np.abs(np.fft.rfft(m))**2; f = np.fft.rfftfreq(len(m), 1/SR); c = np.cumsum(q)/q.sum()
        print(f"{n:18s}{len(y)/SR:5.2f}s peak {np.abs(y).max():.2f} rms {20*np.log10(np.sqrt((y**2).mean())):6.1f} crest-attack {np.abs(m).argmax()/SR:4.2f}s  e10 {f[np.searchsorted(c, .1)]:5.0f} e50 {f[np.searchsorted(c, .5)]:5.0f} e90 {f[np.searchsorted(c, .9)]:5.0f} Hz  width {np.std(y[:,0]-y[:,1])/(np.std(m)+1e-9):.2f}  finite {np.isfinite(y).all()} gen {time.time()-t0:.2f}s")
        a.specgram(m+1e-9*np.random.randn(len(m)), NFFT=1024, Fs=SR, noverlap=800, cmap='magma', vmin=-130, vmax=-35); a.set_yscale('symlog', linthresh=500); a.set_ylim(0, 20000); a.set_title(n, fontsize=10); a.tick_params(labelsize=6)
    P.tight_layout(); P.savefig(sys.argv[1], dpi=55)

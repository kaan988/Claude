"""Shared DSP helpers. 48 kHz, float64. Mono = (n,), stereo = (n,2)."""
import numpy as np
from functools import lru_cache
from scipy.signal import butter, sosfilt, sosfiltfilt, fftconvolve, resample_poly, lfilter
SR = 48000
def n_(s): return int(round(s*SR))
def t_(d): return np.arange(n_(d))/SR
def db(x): return 10**(x/20)
def _sos(kind, f, o):
    f = np.clip(np.atleast_1d(f), 10, SR/2*.96); return butter(o, f if len(f) > 1 else f[0], kind, fs=SR, output='sos')
def lp(x, f, o=2): return sosfilt(_sos('low', f, o), x, axis=0)
def hp(x, f, o=2): return sosfilt(_sos('high', f, o), x, axis=0)
def bp(x, a, b, o=2): return sosfilt(_sos('band', [a, b], o), x, axis=0)
def peak(x, f, g, q=1.):                                     # RBJ bell EQ
    A = 10**(g/40); w = 2*np.pi*f/SR; al = np.sin(w)/2/q; c = np.cos(w)
    b = np.array([1+al*A, -2*c, 1-al*A]); a = np.array([1+al/A, -2*c, 1-al/A]); return lfilter(b/a[0], a/a[0], x, axis=0)
def sat(x, d=2.): return np.tanh(x*d)/np.tanh(d)
def norm(x, p=.95): m = np.abs(x).max() if len(x) else 0; return x*(p/m) if m > 1e-9 else x
def st(x, pan=0.):
    if x.ndim == 2: return x*np.array([min(1, 1-pan), min(1, 1+pan)])
    a = (pan+1)*np.pi/4; return np.stack([x*np.cos(a), x*np.sin(a)], 1)*2**.5
def add(buf, x, t, g=1.):                                     # mix x into buf at t seconds, clipped to the buffer
    i = n_(t); a = max(0, -i); m = min(len(x), len(buf)-i)
    if m > a: buf[i+a:i+m] += (x[a:m] if x.ndim == buf.ndim else x[a:m, None])*g
    return buf
def fade(x, a=.002, b=.01):
    x = x.copy(); A, B = min(n_(a), len(x)), min(n_(b), len(x)); s = (slice(None), None) if x.ndim == 2 else slice(None)
    if A: x[:A] *= (np.linspace(0, 1, A))[s]
    if B: x[len(x)-B:] *= (np.linspace(1, 0, B)**1.5)[s]
    return x
def rate(x, r):                                              # varispeed: r > 1 is higher and shorter
    if abs(r-1) < 1e-4: return x
    p = np.arange(0, len(x)-1, r)
    if r > 1: x = sosfiltfilt(_sos('low', SR/2/r*.95, 6), x, axis=0)
    i = np.arange(len(x)); return np.interp(p, i, x) if x.ndim == 1 else np.stack([np.interp(p, i, x[:, c]) for c in (0, 1)], 1)
@lru_cache(32)
def ir(rt=1.8, bright=6000, pre=.012, seed=1, size=1.):      # synthetic stereo room: early taps + dark exponential tail
    g = np.random.default_rng(seed); n = n_(rt*1.15); t = np.arange(n)/SR; x = g.standard_normal((n, 2))
    lo, mid, hi = lp(x, 500), bp(x, 500, 3000), hp(lp(x, bright), 3000)
    y = lo*np.exp(-6.9*t/(rt*1.1))[:, None]*.7 + mid*np.exp(-6.9*t/rt)[:, None] + hi*np.exp(-6.9*t/(rt*.55))[:, None]
    y *= np.minimum(1, t/(.02*size))[:, None]; e = np.zeros_like(y)
    for k in range(10): e[n_(g.uniform(.004, .055)*size), k % 2] += g.uniform(.5, 1)*(-1)**k*.9**k*8
    y = np.concatenate([np.zeros((n_(pre), 2)), y + e]); return hp(y, 120)/np.sqrt((y**2).sum()/2)
def rev(x, wet=.25, rt=1.8, dry=1., **k):
    x = st(x) if x.ndim == 1 else x; h = ir(rt, **k); w = np.stack([fftconvolve(x[:, c], h[:, c]) for c in (0, 1)], 1); w[:len(x)] *= wet
    w[len(x):] *= wet; w[:len(x)] += x*dry; return w
def env_follow(x, a=.004, r=.12, hop=48):                    # fast peak follower on a 1 ms grid, back to sample rate
    m = np.abs(x) if x.ndim == 1 else np.abs(x).max(1); k = -(-len(m)//hop); m = np.pad(m, (0, k*hop-len(m))).reshape(k, hop).max(1)
    A, R = np.exp(-hop/SR/a), np.exp(-hop/SR/r); e = np.empty(k); v = 0.
    for i, q in enumerate(m.tolist()): c = A if q > v else R; v = c*v+(1-c)*q; e[i] = v
    return np.interp(np.arange(len(x)), np.arange(k)*hop, e)
def comp(x, th=-20, ratio=3, a=.004, r=.12, makeup=0.):
    e = 20*np.log10(env_follow(x, a, r)+1e-9); g = db(np.minimum(0, (th-e)*(1-1/ratio))+makeup); return x*(g if x.ndim == 1 else g[:, None])

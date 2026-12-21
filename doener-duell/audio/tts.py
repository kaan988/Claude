"""Voices: Supertonic 3 (sherpa-onnx) -> several takes per line, best one by ASR round trip -> character FX -> work/<id>.wav + lines.json
Pitch+formant shift = generate faster/slower, then resample (no vocoder artefacts).  Usage: tts.py [ids...]"""
import sys, os, json, re
import numpy as np, soundfile as sf, sherpa_onnx as so
from scipy.signal import resample_poly
H = os.path.dirname(os.path.abspath(__file__)); D = H+'/../dl/'; sys.path.insert(0, H); from dsp import *
W = H+'/work'; os.makedirs(W+'/raw', exist_ok=True)
#        voice, net speed, semitones
ROLE = {'ben': (8, 1.13, .6), 'mira': (4, 1.04, 0), 'glut': (6, .98, -4.5), 'oma': (1, 1.0, 2.6), 'kemal': (7, .98, -.4)}
SPEED = {'m3': .70, 'g3': .66, 'm4': .78, 'g4': .76, 'g1': .88, 'k1': .88, 'k2': 1.0, 'm5': .95, 'g5': .85, 'o2': .92, 'm2': .95, 'n8': 1.05}
SHOUT = ('m3', 'g3', 'm4', 'g4'); TAKES = 5
SAY = {'n7': 'Baron Glut. Der badet in Lava. Mit Quietsche-Ente.', 'k1': "Morgen gibt's Lahmadschun!"}   # spoken spellings (screen text is unchanged)
d = D+'tts/supertonic3/'
def tts(): return so.OfflineTts(so.OfflineTtsConfig(model=so.OfflineTtsModelConfig(supertonic=so.OfflineTtsSupertonicModelConfig(
    duration_predictor=d+'duration_predictor.int8.onnx', text_encoder=d+'text_encoder.int8.onnx', vector_estimator=d+'vector_estimator.int8.onnx',
    vocoder=d+'vocoder.int8.onnx', tts_json=d+'tts.json', unicode_indexer=d+'unicode_indexer.bin', voice_style=d+'voice.bin'), num_threads=2)))
def asr():
    a = D+'asr/parakeet/'; return so.OfflineRecognizer.from_transducer(encoder=a+'encoder.int8.onnx', decoder=a+'decoder.int8.onnx',
        joiner=a+'joiner.int8.onnx', tokens=a+'tokens.txt', num_threads=2, model_type='nemo_transducer')
def say(T, text, sid, speed):
    g = so.GenerationConfig(); g.sid = sid; g.speed = speed; g.num_steps = 20; g.extra = {'lang': 'de'}; a = T.generate(text, g)
    return resample_poly(np.array(a.samples), 160, 147) if a.sample_rate == 44100 else resample_poly(np.array(a.samples), SR, a.sample_rate)
def hear(R, x):
    y = np.r_[np.zeros(4800), resample_poly(norm(x, .7), 1, 3), np.zeros(8000)].astype(np.float32); s = R.create_stream()
    s.accept_waveform(16000, y); R.decode_stream(s); return s.result.text, s.result.tokens, [t-.3 for t in s.result.timestamps]
nm = lambda s: re.sub(r'[^a-zäöüß0-9]', '', s.lower())
def align(a, b):                                             # char alignment a->b (edit distance); returns distance and map
    n, m = len(a), len(b); C = np.zeros((n+1, m+1), int); C[:, 0] = range(n+1); C[0] = range(m+1)
    for i in range(1, n+1):
        for j in range(1, m+1): C[i, j] = min(C[i-1, j]+1, C[i, j-1]+1, C[i-1, j-1]+(a[i-1] != b[j-1]))
    i, j, mp = n, m, [0]*n
    while i > 0:
        if j > 0 and C[i, j] == C[i-1, j-1]+(a[i-1] != b[j-1]): i -= 1; j -= 1; mp[i] = j
        elif C[i, j] == C[i-1, j]+1: i -= 1; mp[i] = min(j, m-1)
        else: j -= 1
    return C[n, m], mp
def trim(x):
    e = np.convolve(np.abs(x), np.ones(480)/480, 'same'); k = np.where(e > .018*e.max())[0]; return fade(x[max(0, k[0]-n_(.02)):k[-1]+n_(.05)], .005, .03)
def words(text, x, R):
    """script words with times: ASR token times -> char alignment -> onset snapped to the energy rise nearby"""
    _, tok, ts = hear(R, x); ch, ct = '', []
    for i, (k, t) in enumerate(zip(tok, ts)):
        c = nm(k); e = ts[i+1] if i+1 < len(ts) else t+.12
        for q in range(len(c)): ch += c[q]; ct.append(t+(min(e, t+.3)-t)*q/len(c))
    ws = text.split(); flat = ''.join(map(nm, ws)); _, mp = align(flat, ch); H_ = 100; N = len(x)*H_//SR
    e = np.convolve(np.abs(x), np.ones(n_(.02))/n_(.02), 'same')[::SR//H_][:N+1]; e = e/e.max(); T_ = len(e)-1
    vo = np.r_[0, np.cumsum(e > .05)]/H_                     # voiced time up to a frame: pauses do not count as word length
    want, p = [], 0
    for w in ws: want.append(ct[mp[p]]); p += len(nm(w))
    exp = np.array([len(re.findall('[aeiouyäöü]+', w.lower()))*.10+len(nm(w))*.035 for w in ws]); exp *= vo[-1]/exp.sum()
    q_ = np.r_[False, e <= .05, False].astype(int); ps = [(a, b) for a, b in zip(np.where(np.diff(q_) == 1)[0], np.where(np.diff(q_) == -1)[0]) if b-a >= 8 and a > 5 and b < T_-5]
    far = lambda i, s_: max(s_[0]-want[i]*H_, want[i]*H_-s_[1], 0); own = {}      # each pause belongs to its closest punctuation border
    for s_ in ps:
        c = [i for i in range(1, len(ws)) if ws[i-1][-1] in '.,:!?' and far(i, s_) < 22]
        if c: i = min(c, key=lambda i: (far(i, s_), abs(want[i]*H_-s_[1]))); own[i] = min([own[i], s_], key=lambda q: far(i, q)) if i in own else s_
    INF = 1e18; best = np.full((len(ws)+1, T_+1), INF); prev = np.zeros((len(ws)+1, T_+1), int); best[0, 0] = 0; tt = np.arange(T_+1)
    for i in range(1, len(ws)+1):                            # DP over the end frame of word i
        for j in (range(i, T_+1) if i < len(ws) else [T_]):
            k = np.arange(max(0, j-150), j); d_ = np.maximum(vo[j]-vo[k], .005); c = best[i-1, k]+(np.log(d_/exp[i-1])/.35)**2
            for a, b in ps:                                  # no word may straddle a real pause
                if j > b+3: c = c+np.where(k < a-3, 40, 0)
            q = int(np.argmin(c)); bc = 0 if i == len(ws) else ((j/H_-want[i])/.10)**2+5*e[j]
            if i in own: bc = 0 if own[i][0]-2 <= j <= own[i][1]+1 else 60      # punctuation next to a pause: the border lies in it
            best[i, j] = c[q]+bc; prev[i, j] = k[q]
    j = T_; cut = [T_]
    for i in range(len(ws), 0, -1): j = prev[i, j]; cut.append(j)
    cut = cut[::-1]; out = []
    lo, hi = cut[:-1], cut[1:]
    for a, b in ps:                                          # a border inside a pause: speech ends at its start, resumes at its end
        hi = [a if a-3 <= c <= b+2 else c for c in hi]; lo = [b if a-3 <= c <= b+2 else c for c in lo]
    for w, a, b in zip(ws, lo, hi):
        while a < b-5 and e[a] < .05: a += 1                 # trim pauses at both ends
        while b > a+5 and e[b-1] < .05: b -= 1
        out.append({'w': w, 't0': round(a/H_, 3), 't1': round(b/H_, 3)})
    return out
def level(x, target=-17):                                    # RMS of the voiced parts, so short shouts and long lines match
    f = x[:len(x)//2400*2400].reshape(-1, 2400); r = np.sqrt((f**2).mean(1)); r = r[r > .25*r.max()]; return x*db(target)/np.sqrt((r**2).mean())
def eq(x, who):
    x = hp(x, {'glut': 45, 'oma': 170, 'mira': 120}.get(who, 85))
    if who == 'ben': x = peak(peak(x, 260, -2.5), 3200, 3.5)
    if who == 'mira': x = peak(peak(x, 350, -2), 4200, 3.5)
    if who == 'glut': x = peak(peak(x, 95, 4, .8), 2400, 5, .8)
    if who == 'oma': x = peak(peak(x, 1500, 2.5), 3800, 3)
    if who == 'kemal': x = peak(peak(x, 220, 2), 2800, 4.5, .8)
    y = hp(x, 6000, 4); s = env_follow(y, .001, .05); th = .16*np.abs(x).max(); return x - y*(1-np.minimum(1, th/(s+1e-9)))[:]  # de-ess
def character(x, who, lid, dbl=None):
    """dry mono take -> stereo with tail"""
    x = level(comp(eq(x, who), -20, 3), -17); t = np.arange(len(x))/SR
    if who == 'oma': x = x*(1+.10*np.sin(2*np.pi*5.6*t+.8*np.sin(2*np.pi*.7*t))); x = np.interp(np.arange(len(x))+n_(.0004)*np.sin(2*np.pi*5.6*t), np.arange(len(x)), x)
    if who == 'glut':
        o = np.zeros_like(x); lo = lp(x, 900); q = rate(lo, .75); g = 1  # octave-ish growl: ring-modulated low band adds chest without smearing words
        x = level(.8*sat(x, 2.6)*np.abs(x).max()+.35*lp(sat(x*2, 3), 600)*np.abs(x).max()+.30*lo*np.sign(np.sin(2*np.pi*36*t)), -17)
        if lid not in SHOUT: return rev(x, .16, .7, bright=3500)
    if lid in SHOUT:
        big = 1.018 if who == 'mira' else .985; pad = lambda y: np.pad(y, (0, max(0, len(x)-len(y))))[:len(x)]
        d1, d2 = dbl; d1 = level(comp(eq(d1, who), -20, 4), -17); d2 = level(comp(eq(d2, who), -20, 4), -17)
        x = level(comp(sat(x, 1.8), -18, 4), -15); y = st(x)
        for v, p, dl, g in ((d1, -.75, .013, .22), (d2, .75, .021, .22), (rate(x, big)[:len(x)], .3, .008, .22)):
            z = np.zeros((len(y)+n_(.05), 2)); add(z, y, 0); add(z, st(v, p), dl, g); y = z
        if who == 'glut': z = lp(rate(x, 1.0)*np.abs(np.sin(2*np.pi*27*t)), 250); add(y, z, 0, .4)
        z = np.zeros((len(y)+n_(1.6), 2)); add(z, y, 0)       # ping-pong echo, darker each time
        w = hp(lp(y, 3200), 350)
        for k in range(1, 5): add(z, st(w.mean(1), (-1)**k*.8), .27*k, .24*.5**(k-1)); w = lp(w, 2400)
        return rev(z, .20, 2.6, bright=5000 if who == 'mira' else 3500, pre=.05, size=2.5)
    if who == 'kemal':                                       # across the street: thinner, slap from the house fronts
        y = np.zeros((len(x)+n_(.5), 2)); add(y, st(sat(hp(x, 180), 1.5)*np.abs(x).max(), -.1), 0); w = lp(hp(x, 400), 3000)
        add(y, st(w, .7), .115, .22); add(y, st(w, -.7), .19, .12); return rev(y, .16, 1.1, bright=4500)
    if who == 'mira': return rev(x, .09, .8, bright=6000)
    if who == 'oma': return rev(x, .07, .5)
    return rev(x, .035, .25)                                 # ben: close narrator
if __name__ == '__main__':
    L = json.load(open(H+'/script.json'))['lines']; only = sys.argv[1:]; J = H+'/lines.json'; M = json.load(open(J)) if os.path.exists(J) else {}
    T, R = tts(), asr()
    for l in L:
        i, who = l['id'], l['who']
        if '--words' in sys.argv: x = sf.read(f'{W}/raw/{i}.wav')[0]; M[i]['words'] = words(l['text'], x, R); continue   # realign only
        if only and i not in only: continue
        sid, sp, semi = ROLE[who]; sp = SPEED.get(i, sp); r = 2**(semi/12); c = []
        for k in range(TAKES):
            x = trim(rate(say(T, SAY.get(i, l['text']), sid, sp/r*(1+.02*(k-2))), r)); h = hear(R, x)[0]
            ref = nm(SAY.get(i, l['text'])); e = float(align(ref, nm(h))[0]/len(ref)); pau = np.abs(x).reshape(-1)[:len(x)//480*480].reshape(-1, 480).max(1)
            c.append((round(e, 3), abs(k-2)*.01, k, x, h))
        c.sort(key=lambda q: q[:3]); e, _, k, x, h = c[0]
        y = character(x, who, i, (c[1][3], c[2][3])); sf.write(f'{W}/raw/{i}.wav', x, SR); sf.write(f'{W}/{i}.wav', y, SR, subtype='FLOAT')
        M[i] = {'dur': round(len(x)/SR, 3), 'words': words(l['text'], x, R)}; hf = hear(R, y[:len(x)+n_(.1)].mean(1))[0]
        print(f"{i:4s}{who:6s}{len(x)/SR:5.2f}s cer {e:.2f} (all {[q[0] for q in c]}) | {h} | fx: {hf}", flush=True)
    json.dump({l['id']: M[l['id']] for l in L if l['id'] in M}, open(J, 'w'), ensure_ascii=False, indent=0)
    print('total', round(sum(m['dur'] for m in M.values()), 1))

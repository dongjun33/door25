"""웹판 소리 가운데 다른 게임(gekou)에서 가져온 녹음은 낱개의 출처를 확인할 수 없어 쓰지 않는다. 그 재료를 여기서 계산으로 만든다.
tools/snd.py는 고치지 않고 글로 읽어, 녹음을 읽는 함수 g만 이 파일의 make로 바꿔 돌린다."""
import numpy as np
from scipy.signal import butter, sosfilt
SR = 44100; Q = np.random.default_rng(2510)
T = lambda d: np.arange(int(d * SR)) / SR
def bp(x, a, b, o=2): return sosfilt(butter(o, [a / (SR / 2), min(.98, b / (SR / 2))], 'band', output='sos'), x)
def lp(x, f, o=2): return sosfilt(butter(o, f / (SR / 2), output='sos'), x)
def N(d): return Q.normal(0, 1, int(d * SR))
def nm(x, p=.8): return x / max(1e-9, abs(x).max()) * p
def add(o, x, t, g=1):
    i = int(t * SR); n = min(len(x), len(o) - i)
    if n > 0: o[i:i + n] += x[:n] * g
def curve(t, *p): return np.interp(t, *zip(*p))
def res(x, *fs): return sum(g * bp(x, f * (1 - w / 2), f * (1 + w / 2), 1) for f, w, g in fs)
def grains(d, dens, f0, f1, env):
    x = np.zeros(int(d * SR) + 4000)
    for t in Q.random(Q.poisson(dens * d)) * d:
        e = np.interp(t, *zip(*env)); L = int(Q.uniform(.004, .02) * SR); k = np.arange(L) / SR
        if e > .02: add(x, Q.normal(0, 1, L) * np.exp(-k * 5 * SR / L) * np.sin(6.2832 * Q.uniform(f0, f1) * k), t, e * Q.random() ** 2)
    return x[:int(d * SR)]
def crickets():
    d = 11; x = np.zeros(int(d * SR)); t = T(d)
    for i in range(11):  # 멀리서 이어지는 떨림
        f = Q.uniform(3500, 4700); r = Q.uniform(38, 62); am = np.clip(np.sin(6.2832 * r * t + Q.random() * 6), 0, 1) ** 1.6; sl = np.clip(np.sin(6.2832 * Q.uniform(.12, .5) * t + Q.random() * 6) * 2 + .9, 0, 1); x += np.sin(6.2832 * f * t) * am * sl * Q.uniform(.15, .6)
    for i in range(5):   # 가까이서 끊어 우는 귀뚜라미
        f = Q.uniform(3700, 4300); q = Q.random(); gap = Q.uniform(.55, .95)
        while q < d - .3:
            for k in range(3 + i % 2): L = .032; u = T(L); add(x, np.sin(6.2832 * f * (1 - .4 * u) * u) * np.sin(np.pi * u / L), q + k * .046, .55)
            q += gap * Q.uniform(.95, 1.05)
    return nm(x + bp(N(d), 3200, 5200) * .04, .5)
def voice(d, f0, forms, rough=.3, noise=.3, env=((0, 0), (.1, 1), (1, 0))):
    t = T(d); u = t / d; j = lp(N(d), 30); j /= abs(j).max(); f = curve(u, *f0) * (1 + .02 * np.sin(6.2832 * 6.1 * t) + .05 * j); ph = np.cumsum(f) / SR; s = 2 * (ph % 1) - 1
    s = s * (1 + rough * np.sign(np.sin(3.1416 * ph))) + noise * N(d); return nm(np.tanh(nm(res(s, *forms), 1) * 2.2) * curve(u, *env))
def scream2(): return voice(2.3, ((0, 520), (.12, 980), (.55, 900), (1, 480)), ((950, .3, 1), (1500, .25, .8), (2900, .25, .7), (4100, .3, .35)), .6, .35, ((0, 0), (.05, 1), (.6, .85), (1, 0)))
def gbreath():
    d = 3.2; t = T(d); u = t / d; e = curve(u, (0, 0), (.16, 1), (.36, .25), (.44, .05), (.55, .9), (.75, .55), (1, 0)); rat = .55 + .45 * np.clip(np.sin(6.2832 * np.cumsum(curve(u, (0, 34), (.4, 26), (1, 41))) / SR), -1, 1); return nm(res(N(d), (560, .5, 1.3), (1100, .4, .6), (2100, .5, .18)) * e * rat)
def pant():
    o = np.zeros(int(3.6 * SR))
    for k in range(4):
        for i, (L, f, g) in enumerate(((.34, 1.25, .6), (.42, 1, 1))): u = T(L) / L; add(o, res(N(L), (720 * f, .5, 1.2), (1400 * f, .4, .5), (2500, .4, .12)) * np.sin(np.pi * u) ** 1.4 * (1 - .4 * u), k * .86 + i * .39, g * (1 - .1 * k))
    return nm(o)
def heart():
    o = np.zeros(int(1.3 * SR))
    for at, f, d, a in ((.02, 46, .30, 1), (.31, 58, .22, .7)): t = T(d); add(o, np.sin(6.2832 * (f * t + 1.1 * (1 - np.exp(-t / .016)))) * np.exp(-t / (d * .27)) + lp(N(d), 240) * np.exp(-t / .03) * 1.2, at, a)
    return nm(lp(o, 420))
def click():
    o = np.zeros(int(.3 * SR))
    for at, f, a in ((.005, 2300, 1), (.062, 1700, .7)): t = T(.05); add(o, (np.sin(6.2832 * f * t) * np.exp(-t / .004) + .5 * np.sin(6.2832 * f * 2.6 * t) * np.exp(-t / .002) + .6 * Q.normal(0, 1, len(t)) * np.exp(-t / .0012)), at, a)
    return nm(o)
def paper(): return nm(bp(grains(.8, 1500, 900, 3800, ((0, 0), (.06, 1), (.2, .35), (.34, .9), (.55, .3), (.8, 0))), 500, 4500))
def rip(): d = .75; return lp(_rip(d), 4200)
def _rip(d): t = T(d); saw = np.clip(np.sin(6.2832 * np.cumsum(curve(t / d, (0, 70), (1, 150))) / SR), 0, 1) ** 4; return nm(bp(N(d), 1100, 8500) * (.25 + saw) * curve(t / d, (0, 0), (.06, 1), (.7, .8), (1, 0)) + grains(d, 1600, 1400, 7000, ((0, 1), (.75, 0))) * .6)
def chain(n=26, d=1.0):
    o = np.zeros(int((d + .4) * SR))
    for k in range(n):
        f = Q.uniform(1700, 3900); t = T(.22); add(o, sum(a * np.sin(6.2832 * f * m * t + Q.random() * 6) * np.exp(-t / w) for m, a, w in ((1, 1, .030), (1.47, .7, .022), (2.13, .6, .016), (3.31, .4, .009))) + Q.normal(0, 1, len(t)) * np.exp(-t / .0012), Q.random() ** 1.3 * d, Q.uniform(.15, 1))
    return nm(o)
def chain2(): return chain(14, .5)
def creak(d=1.7, a=(38, 95, 60)):
    n = int(d * SR); x = np.zeros(n); q = 0.
    while q < d - .02: i = int(q * SR); x[i:i + 3] += Q.uniform(.5, 1); q += 1 / (np.interp(q / d, (0, .55, 1), a) * Q.uniform(.86, 1.16))
    t = T(d); return nm(res(x + .02 * N(d), (430, .10, 1), (760, .08, .9), (1240, .08, .8), (2100, .1, .5)) * curve(t / d, (0, 0), (.1, .7), (.55, 1), (1, 0)))
def creak2(): return creak(2.6, (22, 60, 30))
def static(): d = 8; return nm(bp(N(d), 300, 9000) + grains(d, 60, 800, 6000, ((0, 1), (d, 1))) * 2)
_c = {}
def make(n, r=1):
    if n not in _c: _c[n] = globals()[n]()
    x = _c[n]; m = int(len(x) / r); y = np.interp(np.arange(m) * r, np.arange(len(x)), x); return y - y.mean()

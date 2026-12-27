# 글꼴 줄이기와 제목 그림 만들기. 원본(OFL)은 @fontsource npm 꾸러미에서 받는다.
import sys, glob, re, os
from fontTools import subset
from fontTools.ttLib import TTFont
from PIL import Image, ImageDraw, ImageFont, ImageFilter
import numpy as np
SRC, OUT = sys.argv[1], sys.argv[2]
ks = ''.join(bytes([a, b]).decode('euc-kr') for a in range(0xB0, 0xC9) for b in range(0xA1, 0xFF))
asc = ''.join(map(chr, range(32, 127))) + '…—·“”‘’「」〈〉×→←、。？！'
txt = ''.join(open(p, encoding='utf8').read() for p in glob.glob(OUT + '/../data/*.json') + glob.glob(OUT + '/../src/**/*.js', recursive=True) + [OUT + '/../index.html'])
han = ''.join(sorted(set(c for c in txt if '가' <= c <= '힣')))
def sub(src, dst, chars):
    o = subset.Options(); o.flavor = 'woff2'; o.layout_features = ['kern', 'liga']; o.hinting = False; f = subset.load_font(f'{SRC}/{src}.ttf', o); s = subset.Subsetter(o); s.populate(text=''.join(set(chars))); s.subset(f); subset.save_font(f, f'{OUT}/font/{dst}.woff2', o); print(dst, os.path.getsize(f'{OUT}/font/{dst}.woff2'))
os.makedirs(OUT + '/font', exist_ok=True)
sub('nm', 'serif', ks + asc + han); sub('nmb', 'serifb', han + asc); sub('dokdo', 'brush', han + asc); sub('syuku', 'kana', 'かんだらカンダラ')
# 제목: 세로로 쓴 네 글자. 마른 붓 자국을 더한다
W, H = 620, 1900; im = Image.new('L', (W, H), 0); d = ImageDraw.Draw(im); F = ImageFont.truetype(f'{SRC}/dokdo.ttf', 760); y = 10
for i, c in enumerate('칸칸다라'):
    b = F.getbbox(c); t = Image.new('L', (900, 900), 0); ImageDraw.Draw(t).text((120 - b[0], 120 - b[1]), c, font=F, fill=255); t = t.rotate([-2, 3, -3, 1][i], Image.BICUBIC, center=(450, 450)); bb = t.getbbox(); t = t.crop(bb); s = [1.0, .90, 1.04, 1.12][i] * 430 / t.width; t = t.resize((int(t.width * s), int(t.height * s)), Image.LANCZOS); im.paste(255, ((W - t.width) // 2 + [-6, 16, -10, 8][i], y), t); y += t.height + [16, 34, 22, 0][i]
im = im.crop((0, 0, W, y + 10)); a = np.asarray(im, float) / 255; h, w = a.shape; R = np.random.default_rng(4)
def noise(sx, sy): n = R.random((max(2, h // sy), max(2, w // sx))); return np.asarray(Image.fromarray((n * 255).astype('uint8')).resize((w, h), Image.BICUBIC), float) / 255

def run(b):  # 획의 길이: 가로로 긴 획인지 세로로 긴 획인지
    o = np.zeros(b.shape); c = np.zeros(b.shape[1])
    for i in range(b.shape[0]): c = (c + 1) * b[i]; o[i] = c
    c = np.zeros(b.shape[1])
    for i in range(b.shape[0] - 1, -1, -1): c = np.where(b[i], np.maximum(c, o[i]), 0); o[i] = c
    return o
B = (a > .5).astype(float); vr, hr = run(B), run(B.T).T; k = np.clip((vr - hr) / 60 + .5, 0, 1); k = np.asarray(Image.fromarray((k * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(9)), float) / 255
hs = noise(150, 5) * .6 + noise(60, 3) * .4; vs = noise(5, 150) * .6 + noise(3, 60) * .4; dry = hs * (1 - k) + vs * k; dry = (dry - .5) * (1 + 1.2 * k * (1 - k)) + .5; pat = noise(120, 160) * .6 + noise(50, 60) * .4; m = np.clip((dry - .10 - .40 * np.clip((pat - .50) * 3.2, 0, 1)) * 7, 0, 1); fine = noise(2, 2); a = a * np.clip(m * .92 + .08 * (fine > .3), 0, 1); sp = np.zeros((h, w))
S = Image.new('L', (w, h), 0); D = ImageDraw.Draw(S)
for _ in range(70): x, yy, r = R.random() * w, R.random() * h, R.random() ** 4 * 7 + .6; D.ellipse([x - r, yy - r * .9, x + r, yy + r], fill=int(120 + R.random() * 135))
a = np.maximum(a, np.asarray(S, float) / 255 * .8); a = np.asarray(Image.fromarray((np.clip(a, 0, 1) * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(.7)), float) / 255
rgb = np.ones((h, w, 3)) * np.array([232, 224, 206]); o = np.dstack([rgb, a * 255]).astype('uint8'); Image.fromarray(o).resize((w * 2 // 3, h * 2 // 3), Image.LANCZOS).save(OUT + '/title.webp', quality=88); print('title', w, h, os.path.getsize(OUT + '/title.webp'))
# 아이콘: 붉은 끝의 막대와 흰 무늬
c = Image.open(OUT + '/tex/crest_white.webp').convert('RGBA').resize((150, 150), Image.LANCZOS); ic = Image.new('RGB', (192, 192), (10, 12, 15)); ic.paste(c, (21, 21), c); ic.save(OUT + '/icon.png')

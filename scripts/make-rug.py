"""Weaves the zarbia of the table, knot by knot. Original design, inspired by the red carpets of Rabat.
   python3 scripts/make-rug.py        (needs numpy, opencv-python and pillow)
Writes src/assets/rug/{border,field,medallion}.webp"""
import os
import cv2
import numpy as np
from PIL import Image

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'assets', 'rug')
K = 6  # pixels per knot
RED, DARK, NAVY, CREAM, SAFFRON, GREEN, BLUE, ROSE = range(8)
WOOL = np.array([[134, 24, 30], [112, 17, 25], [22, 30, 54], [232, 214, 180], [222, 154, 44], [24, 92, 70], [44, 98, 140], [160, 40, 40]], np.float32)


def star(x, y):  # eight-pointed khatam: two squares, one turned
    a, b = np.abs(x), np.abs(y)
    return np.minimum(np.maximum(a, b), (a + b) / 1.4142)


def quad(n):  # coordinates of one quarter, mirrored, so that everything is symmetric
    g = np.arange(n)
    g = np.minimum(g, n - 1 - g)
    return np.meshgrid(g, g)


def border(C=45, E=88):
    x, y = quad(2 * C + E)
    d, u = np.minimum(x, y), np.maximum(x, y)
    out = np.full(d.shape, RED)
    out[d < 45] = NAVY
    # two narrow bands of teeth
    for start, ground, tooth in ((4, SAFFRON, DARK), (35, CREAM, GREEN)):
        k = d - start
        band = (k >= 0) & (k < 7)
        t = np.abs((u - 12) % 11 - 5)
        out[band] = np.where(t[band] <= (6 - k[band]) * .9, tooth, ground)
    # main band: a chain of stars
    k = d - 12
    main = (k >= 0) & (k < 22)
    cell = (u - 12) // 22
    cx, cy = (u - 12) % 22 - 10.5, k - 10.5
    s, even = star(cx, cy), cell % 2 == 0
    col = np.where(s < 9.6, CREAM, NAVY)
    col = np.where(s < 8.2, np.where(even, RED, GREEN), col)
    col = np.where(s < 5.2, SAFFRON, col)
    col = np.where(s < 4.0, np.where(even, NAVY, RED), col)
    col = np.where(np.abs(cx) + np.abs(cy) < 2.6, CREAM, col)
    side = np.abs(np.abs(cx) - 11) + np.abs(np.abs(cy) - 11)
    col = np.where(side < 4.2, SAFFRON, col)
    col = np.where(side < 2.4, RED, col)
    out[main] = col[main]
    for line in (3, 11, 34, 42):
        out[d == line] = CREAM
    out[(d == 43) | (d == 44)] = NAVY
    return out, d < 45


def field(n=128):
    y, x = np.mgrid[:n, :n]
    out = np.full((n, n), RED)
    p = 32
    a, b = x % p - 15.5, y % p - 15.5
    lattice = np.abs(np.abs(a) + np.abs(b) - 15.5)
    out[lattice < 1.1] = DARK
    for ox, oy, tone in ((0, 0, DARK), (16, 16, ROSE)):
        a, b = (x + ox) % p - 15.5, (y + oy) % p - 15.5
        s = star(a, b)
        out[(s < 5.8) & (s > 4.2)] = tone
        out[np.abs(a) + np.abs(b) < 2.2] = tone
        arm = (np.minimum(np.abs(a), np.abs(b)) < 1) & (s >= 5.8) & (s < 9)
        out[arm] = tone
    return out


def medallion(n=208):
    x, y = quad(n)
    c = (n - 1) / 2
    x, y = c - x, c - y
    s, r = star(x, y), np.hypot(x, y)
    ang = np.arctan2(y, x)
    fold = np.abs((ang + np.pi / 8) % (np.pi / 4) - np.pi / 8)  # one eighth
    across = r * np.sin(fold)
    out = np.full(s.shape, -1)
    for limit, tone in ((73, NAVY), (71, CREAM), (69.5, NAVY), (57, SAFFRON), (55.5, DARK), (54, GREEN), (41, CREAM), (39.5, NAVY), (38, RED), (27, SAFFRON), (25.5, NAVY), (15, CREAM), (13.5, RED)):
        out[s < limit] = tone
    # little diamonds along the bands
    tangent = np.where(np.maximum(np.abs(x), np.abs(y)) <= (np.abs(x) + np.abs(y)) / 1.4142, np.minimum(np.abs(x), np.abs(y)), np.abs(np.abs(x) - np.abs(y)) / 1.4142)
    for mid, half, count, tones in ((63.2, 5, 3, (RED, CREAM)), (47.5, 5, 2, (NAVY, SAFFRON)), (32.5, 4.4, 1, (NAVY, CREAM))):
        places = [mid * (.414 + .586 * (i + .5) / count) for i in range(count)]
        t = np.min([np.abs(tangent - q) for q in places], 0) + np.abs(s - mid)
        out[t < half] = tones[0]
        out[t < half - 2.6] = tones[1]
    petal = (across < 3.4 * np.sin(np.clip((r - 4) / 20, 0, 1) * np.pi)) & (s < 25)
    out[petal] = SAFFRON
    out[r < 4.4] = CREAM
    out[r < 2.6] = RED
    return out


def weave(knots, seed, wrap=False):
    rng = np.random.default_rng(seed)
    h, w = knots.shape
    base = WOOL[np.maximum(knots, 0)]
    # dye: every knot a little different, and the slow bands of a hand-dyed wool
    base = base * (1 + rng.normal(0, .055, (h, w, 1))) + rng.normal(0, 2.2, (h, w, 3))
    rows = np.sin(np.arange(h) * 2 * np.pi / h * 3) * .02 + np.sin(np.arange(h) * 2 * np.pi / h * 7 + 1) * .018
    base = (base * (1 + rows[:, None, None])).astype(np.float32)
    big = np.repeat(np.repeat(base, K, 0), K, 1)
    yy, xx = np.mgrid[:h * K, :w * K]
    shift = np.repeat(rng.integers(-1, 2, w), K)  # the pile does not stand in perfect lines
    u, v = (xx % K + .5) / K - .5, ((yy + shift[None]) % K + .5) / K - .5
    # each knot is a small tuft: bright on top, dark in the gap
    tuft = np.clip(1.08 - 1.15 * np.abs(u) ** 2.2 * 3 - 1.5 * np.abs(v + .06) ** 2 * 1.5, .5, 1.1) - v * .16
    lean = np.repeat(np.repeat(rng.normal(1, .06, (h, w)), K, 0), K, 1)
    fibre = cv2.GaussianBlur(rng.normal(0, 1, (h * K, w * K)).astype(np.float32), (0, 0), sigmaX=.5, sigmaY=1.7, borderType=cv2.BORDER_REPLICATE)
    out = big * (tuft * lean + fibre * .16)[..., None].astype(np.float32)
    mode = cv2.BORDER_WRAP if wrap else cv2.BORDER_REPLICATE
    pad = cv2.copyMakeBorder(out, 8, 8, 8, 8, mode)
    out = cv2.GaussianBlur(pad, (0, 0), .7)[8:-8, 8:-8]
    return np.clip(out, 0, 255).astype(np.uint8)


def save(name, rgb, mask=None, quality=80, size=None):
    img = Image.fromarray(rgb)
    if mask is not None:
        img.putalpha(Image.fromarray((np.repeat(np.repeat(mask, K, 0), K, 1) * 255).astype(np.uint8)))
    if size:
        img = img.resize(size, Image.LANCZOS)
    os.makedirs(OUT, exist_ok=True)
    path = os.path.join(OUT, name + '.webp')
    img.save(path, quality=quality, method=6, alpha_quality=90)
    print(name, img.size, os.path.getsize(path) // 1024, 'KB')


b, inside = border()
save('border', (weave(b, 1) * .82).astype(np.uint8), inside, 78)  # darkened here, a CSS filter costs frames
save('field', weave(field(), 2, True), None, 62)
m = medallion()
save('medallion', weave(m, 3), m >= 0, 74, (1040, 1040))

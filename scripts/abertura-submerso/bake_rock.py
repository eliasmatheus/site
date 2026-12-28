"""
Sculpts the submerged flank of the church's rock and bakes it for the browser.

  Blender -b --python scripts/abertura-submerso/bake_rock.py -- <out dir> rock
  Blender -b --python scripts/abertura-submerso/bake_rock.py -- <out dir> grain

One dense surface (2048 by 1024 samples) is carved with broken blocks at five sizes, joints and
fine erosion. The browser gets a light mesh (256 by 128, quantised positions) and what the dense
one leaves behind as maps: world normals, and occlusion, joints and tone. A small seamless
tile carries the grain of the stone at arm's length. Everything comes from the seed below: no
outside image is used. Blender is only here for its Python (numpy) and its PNG writer.
"""
import os
import sys
from concurrent.futures import ThreadPoolExecutor

import bpy
import numpy as np

OUT, PART = sys.argv[sys.argv.index("--") + 1 :][:2]
os.makedirs(OUT, exist_ok=True)
W, H = 2048, 1024
MW, MH = 257, 129


def rnd(i, j, k, s):
    """A repeatable random number in 0..1 for each integer cell."""
    h = (i * 374761393 + j * 668265263 + k * 1440662683 + s * 362437) & 0xFFFFFFFF
    h = ((h ^ (h >> 13)) * 1274126177) & 0xFFFFFFFF
    h = ((h ^ (h >> 16)) * 2246822519) & 0xFFFFFFFF
    return ((h ^ (h >> 15)) & 0xFFFFFF) / 16777215.0


def noise(p, s=0, wrap=None):
    i = np.floor(p).astype(np.int64)
    f = p - i
    f = f * f * f * (f * (f * 6 - 15) + 10)
    out = np.zeros(p.shape[:-1])
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                c = [i[..., 0] + dx, i[..., 1] + dy, i[..., 2] + dz]
                if wrap:
                    c[0], c[1] = c[0] % wrap, c[1] % wrap
                w = (
                    (f[..., 0] if dx else 1 - f[..., 0])
                    * (f[..., 1] if dy else 1 - f[..., 1])
                    * (f[..., 2] if dz else 1 - f[..., 2])
                )
                out += w * rnd(c[0], c[1], c[2], s)
    return out * 2 - 1


def fbm(p, octaves, s=0, wrap=None, ridged=False):
    out, a, f, n = 0, 1.0, 1, 0
    for o in range(octaves):
        v = noise(p * f, s + o * 17, wrap * f if wrap else None)
        out = out + a * (1 - 2 * np.abs(v) if ridged else v)
        n += a
        a *= 0.5
        f *= 2
    return out / n


def blocks(p, s, wrap=None):
    """Broken stone: every cell is a tilted face of its own; also how near its joint is."""
    i = np.floor(p).astype(np.int64)
    shape = p.shape[:-1]
    f1, f2 = np.full(shape, 9.0), np.full(shape, 9.0)
    h1, h2 = np.zeros(shape), np.zeros(shape)
    for dx in (-1, 0, 1):
        for dy in (-1, 0, 1):
            for dz in (-1, 0, 1):
                c = [i[..., 0] + dx, i[..., 1] + dy, i[..., 2] + dz]
                k = [c[0] % wrap, c[1] % wrap, c[2]] if wrap else c
                q = np.stack([c[a] + 0.12 + 0.76 * rnd(*k, s + a) for a in range(3)], -1)
                d = p - q
                r = np.sqrt((d * d).sum(-1))
                g = np.stack([rnd(*k, s + 5 + a) * 2 - 1 for a in range(3)], -1)
                h = (d * g).sum(-1) * 1.15 + (rnd(*k, s + 9) - 0.5) * 0.9
                near = r < f1
                second = (~near) & (r < f2)
                f2 = np.where(near, f1, np.where(second, r, f2))
                h2 = np.where(near, h1, np.where(second, h, h2))
                f1 = np.where(near, r, f1)
                h1 = np.where(near, h, h1)
    gap = f2 - f1
    t = np.clip(gap / 0.1, 0, 1)
    t = 0.5 + 0.5 * t * t * (3 - 2 * t)
    return h1 * t + h2 * (1 - t), np.exp(-((gap / 0.045) ** 2))


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def blur(a, r, axis_wrap=False):
    for ax in (0, 1):
        n = a.shape[ax]
        k = np.fft.rfftfreq(n if axis_wrap else 2 * n)
        g = np.exp(-2 * (np.pi * k * r) ** 2)
        b = a if axis_wrap else np.concatenate([a, np.flip(a, ax)], ax)
        sh = [1, 1]
        sh[ax] = -1
        b = np.fft.irfft(np.fft.rfft(b, axis=ax) * g.reshape(sh), n=b.shape[ax], axis=ax)
        a = np.take(b, range(n), ax)
    return a


def save(name, rgb):
    h, w = rgb.shape[:2]
    img = bpy.data.images.new(name, w, h, alpha=False)
    img.colorspace_settings.name = "Non-Color"
    px = np.ones((h, w, 4), np.float32)
    px[..., :3] = np.clip(rgb, 0, 1)
    img.pixels.foreach_set(px[::-1].ravel())
    img.filepath_raw = os.path.join(OUT, name + ".png")
    img.file_format = "PNG"
    img.save()


def rock():
    # ---- The flank: the shoreline hidden under the island, pushed out and down.
    a = np.linspace(0, np.pi / 2, 60)
    left = np.stack([np.full(60, -13.2), np.linspace(-62, -51, 60)], -1)
    c1 = np.stack([-8 - 5.2 * np.cos(a), -51 + 10 * np.sin(a)], -1)
    front = np.stack([np.linspace(-8, 8, 60), np.full(60, -41.0)], -1)
    c2 = np.stack([8 + 5.2 * np.sin(a), -51 + 10 * np.cos(a)], -1)
    right = np.stack([np.full(60, 13.2), np.linspace(-51, -60, 60)], -1)
    line = np.concatenate([left, c1[1:], front[1:], c2[1:], right[1:]])
    arc = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(line, axis=0).T))])
    u = np.linspace(0, arc[-1], W)
    sx, sz = np.interp(u, arc, line[:, 0]), np.interp(u, arc, line[:, 1])
    tx, tz = np.gradient(sx), np.gradient(sz)
    k = np.exp(-0.5 * (np.arange(-240, 241) / 80.0) ** 2)
    k /= k.sum()
    tx, tz = (np.convolve(np.pad(t, 240, "edge"), k, "valid") for t in (tx, tz))
    n = np.hypot(tx, tz)
    nx, nz = -tz / n, tx / n
    if nz[W // 2] < 0:
        nx, nz = -nx, -nz

    # Down the flank: a shelf that slips under the water, a shoulder, then the wall.
    prof = np.array(
        [[-1.5, 0.35], [2, -0.12], [6, -0.75], [8.6, -1.9], [10, -3.4], [11.4, -5.6], [13.2, -8.6], [15.6, -12], [19, -16.5]]
    )
    pa = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(prof, axis=0).T))])
    v = np.linspace(0, pa[-1], H)
    po, py = np.interp(v, pa, prof[:, 0]), np.interp(v, pa, prof[:, 1])
    kk = np.exp(-0.5 * (np.arange(-60, 61) / 22.0) ** 2)
    kk /= kk.sum()
    po, py = (np.convolve(np.pad(q, 60, "reflect", reflect_type="odd"), kk, "valid") for q in (po, py))
    to, ty = np.gradient(po), np.gradient(py)
    m = np.hypot(to, ty)
    no, ny = -ty / m, to / m

    # Steep on the left, so open water stays beside it; on the right it reaches out to the lens.
    squeeze = 0.2 + 1.2 * smooth(-10.5, 5, sx)
    base = np.stack(
        [sx + nx * po[:, None] * squeeze, np.repeat(py[:, None], W, 1), sz + nz * po[:, None] * squeeze], -1
    )
    norm = np.stack([nx * no[:, None], np.repeat(ny[:, None], W, 1), nz * no[:, None]], -1)
    norm /= np.linalg.norm(norm, axis=-1, keepdims=True)

    warp = np.stack([fbm(base * 0.33, 4, 100 + 31 * a) for a in range(3)], -1)
    p = base + warp * 0.55
    up = np.array([1, 0.55, 1])
    disp, joints = np.zeros((H, W)), np.zeros((H, W))
    layers = (
        (5.6, 2.9, 11, 0.3),
        (2.4, 1.15, 23, 0.2),
        (1.0, 0.44, 37, 0.08),
        (0.42, 0.16, 53, 0.03),
        (0.18, 0.055, 71, 0.008),
    )

    def layer(o):
        size, _, seed, _ = o
        fine = np.stack([fbm(base * 1.4 / size, 3, 200 + seed + 7 * a) for a in range(3)], -1)
        return blocks((p + fine * size * 0.09) * up / size, seed)

    # numpy lets go of the interpreter, so the five sizes are carved side by side.
    with ThreadPoolExecutor(5) as pool:
        carved = list(pool.map(layer, layers))
    for (h, j), (_, amp, _, crack) in zip(carved, layers):
        disp += h * amp - j * crack
        joints = np.maximum(joints, j * min(1, crack * 5))
    disp += 0.2 * fbm(p * 0.42, 6, 300, ridged=True) + 0.05 * fbm(base * 3.1, 5, 340)
    # The shelf stays under the water, and the top edge stays inside the island.
    depth = -base[..., 1]
    shelf = smooth(-0.2, 3.2, depth)
    disp *= 0.1 + 0.9 * shelf
    pos = base + norm * disp[..., None]
    pos[..., 1] = np.minimum(pos[..., 1], np.maximum(base[..., 1], -0.10 - 0.09 * po[:, None]) + 0.0)

    du = np.gradient(pos, axis=1)
    dv = np.gradient(pos, axis=0)
    nn = np.cross(du, dv)
    nn /= np.linalg.norm(nn, axis=-1, keepdims=True) + 1e-9
    if (nn * norm).sum(-1).mean() < 0:
        nn = -nn
    save("rock-normal", nn * 0.5 + 0.5)
    ao = np.zeros((H, W))
    for r, g in ((3, 9.0), (9, 4.5), (28, 2.0), (80, 0.8)):
        ao += np.clip((blur(disp, r) - disp) * g, -0.35, 1.2) * 0.4
    ao = np.exp(-np.clip(ao + 0.12, 0, 3))
    tone = 0.5 + 0.35 * fbm(base * np.array([0.5, 1.6, 0.5]), 6, 400) + 0.3 * fbm(base * 4.5, 4, 430)
    save("rock-tone", np.stack([ao, np.clip(joints, 0, 1), tone], -1))

    iy = np.linspace(0, H - 1, MH).round().astype(int)
    ix = np.linspace(0, W - 1, MW).round().astype(int)
    light = np.stack([blur(pos[..., a], 1.6) for a in range(3)], -1)[iy][:, ix]
    lo, hi = light.min((0, 1)), light.max((0, 1))
    q = np.round((light - lo) / (hi - lo) * 65535).astype("<u2")
    with open(os.path.join(OUT, "rock.bin"), "wb") as f:
        f.write(np.array([MW, MH], "<u2").tobytes())
        f.write(np.concatenate([lo, hi]).astype("<f4").tobytes())
        f.write(q.tobytes())
    print("BAKED", lo, hi)


def grain():
    # ---- The grain: one seamless tile. Red and green: slopes. Blue: height, for tone.
    N = 1024
    g = np.stack(np.meshgrid(np.arange(N) / N, np.arange(N) / N), -1)
    z = np.zeros((N, N, 1))
    P = lambda f: np.concatenate([g * f, z + 0.5], -1)
    w = np.stack([fbm(P(4), 5, 500 + a, wrap=4) for a in range(2)], -1) * 0.055
    g = g + w
    t = 0
    for f, amp, seed in ((4, 1.0, 510), (9, 0.5, 520), (21, 0.22, 530)):
        h, j = blocks(P(f), seed, wrap=f)
        t = t + amp * (h - 0.45 * j)
    t = t + 0.55 * fbm(P(6), 7, 540, wrap=6, ridged=True) + 0.25 * fbm(P(48), 4, 560, wrap=48)
    s = 22.0
    gx = (np.roll(t, -1, 1) - np.roll(t, 1, 1)) * s
    gy = (np.roll(t, -1, 0) - np.roll(t, 1, 0)) * s
    b = t - blur(t, 60, True)
    b = 0.5 + b / (6 * b.std())
    save("grain", np.stack([0.5 + 0.5 * np.tanh(gx / 4), 0.5 + 0.5 * np.tanh(gy / 4), b], -1))


{"rock": rock, "grain": grain}[PART]()

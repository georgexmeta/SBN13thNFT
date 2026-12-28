#!/usr/bin/env python3
"""Make docs/lake/<number>.webp: the real Clayson cut out of its own picture, given legs in the colour of its clothes,
chained at the neck, with the chain running straight down the middle to the bottom edge (the ring on its cement block).

  python3 site/tools/lake_figures.py MODELS_DIR [number ...]      (no numbers = every one of the 1,300 that is missing)

MODELS_DIR holds isnet-general-use.onnx and u2net.onnx from github.com/danielgatis/rembg/releases/tag/v0.0.0.
A few busy pictures lose part of the body that way. Redo those by number with LAKE_CAREFUL=1, which uses BiRefNet-general-bb_swin_v1_tiny-epoch_232.onnx
from the same page: ten times slower, but it holds on to everything.
Needs numpy, scipy, pillow and onnxruntime. LAKE_THREADS sets the processor threads (default 4).
"""
import os, sys
import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage as N

HERE = os.path.dirname(os.path.abspath(__file__))
ART, OUT = HERE + '/../../docs/art/', HERE + '/../../docs/lake/'
LEGS, COLLAR, CHAIN = (Image.open(f'{HERE}/lake_parts/{f}.png').convert('RGBA') for f in ('legs', 'collar', 'chain'))
W, H, AX, AY = 560, 1040, 24, 8                    # figure size, and where the 512 px picture sits in it
CAREFUL = bool(os.environ.get('LAKE_CAREFUL'))
NECK, COLLAR_W, WAIST = .50, .36, 219              # collar height and width as shares of the picture; waist width in legs.png


def models(folder):
    import onnxruntime as ort
    o = ort.SessionOptions(); o.intra_op_num_threads = int(os.environ.get('LAKE_THREADS', 4))
    files = ['BiRefNet-general-bb_swin_v1_tiny-epoch_232'] if CAREFUL else ['isnet-general-use', 'u2net']
    return [ort.InferenceSession(f'{folder}/{f}.onnx', o) for f in files]


def cutout(art, nets):
    """How much of each pixel is the Clayson. Two models, because each one alone sometimes loses a shovel or a saw."""
    best, usual = np.zeros(art.size[::-1], 'float32'), ([.485, .456, .406], [.229, .224, .225])
    for net, size, mean, std in [(nets[0], 1024, *usual)] if CAREFUL else [(nets[0], 1024, [.5] * 3, [1] * 3), (nets[1], 320, *usual)]:
        a = (np.asarray(art.resize((size, size), 1)).astype('float32') / 255 - np.float32(mean)) / np.float32(std)
        p = net.run(None, {net.get_inputs()[0].name: a.transpose(2, 0, 1)[None]})[0][0, 0]
        if CAREFUL: p = 1 / (1 + np.exp(-p))
        p = (p - p.min()) / (p.max() - p.min())
        best = np.maximum(best, np.asarray(Image.fromarray((p * 255).astype('uint8')).resize(art.size, 1)) / 255)
    return best


def body(art, mask):
    """The Clayson with legs, on a W x H canvas. Returns it with the middle of its hips."""
    a = np.asarray(art).astype(float)
    al = np.clip((mask - .35) / .5, 0, 1)
    lab, n = N.label(al > .3)
    if n > 1:                                      # drop loose specks of background
        size = N.sum(np.ones_like(lab), lab, range(1, n + 1))
        al[~N.binary_dilation(np.isin(lab, [i + 1 for i in range(n) if size[i] > max(size) * .012]), iterations=2)] = 0
    solid = N.binary_erosion(al > .97, iterations=2)
    if solid.any():                                # paint the edge with the colour just inside it, so no background shows
        i = N.distance_transform_edt(~solid, return_distances=False, return_indices=True)
        inner = np.dstack([N.gaussian_filter(a[i[0], i[1]][..., c], 1.2) for c in range(3)])
        w = np.clip(N.gaussian_filter(solid.astype(float), 1)[..., None] * 1.6 - .3, 0, 1)
        a = a * w + inner * (1 - w)
    # hips: the widest run of body along the bottom edge of the picture
    row = al[-14:].mean(0) > .5
    runs, n = N.label(row)
    x0, x1 = 175, 340
    if n:
        xs = np.where(runs == 1 + int(np.argmax(N.sum(row, runs, range(1, n + 1)))))[0]
        x0, x1 = xs[0], xs[-1]
    hips = (x0 + x1) / 2
    if x1 - x0 > 196: x0, x1 = hips - 98, hips + 98
    if x1 - x0 < 110: x0, x1 = hips - 70, hips + 70
    at = np.s_[-26:, int(x0) + 8:int(x1) - 8]
    cloth = a[at][al[at] > .9]
    cloth = np.median(cloth, 0) if len(cloth) else np.array([70, 70, 75.])
    out = Image.new('RGBA', (W, H))
    lw = int((x1 - x0) * LEGS.width / WAIST)
    legs = np.asarray(LEGS.resize((lw, int(lw * .86)), 1)).astype(float)
    boots = int(len(legs) * .748)
    legs[:boots, :, :3] = np.clip(cloth * (legs[:boots, :, :3].mean(2) / 185)[..., None] * 1.02, 0, 255)
    legs[..., :3] *= (np.clip(np.arange(len(legs)) / 38, 0, 1) * .45 + .55)[:, None, None]
    out.alpha_composite(Image.fromarray(legs.astype('uint8'), 'RGBA'), (max(0, int(AX + hips - lw / 2)), AY + 490))
    al[-10:] *= np.linspace(1, 0, 10)[:, None]
    out.alpha_composite(Image.fromarray(np.dstack([a, al * 255]).astype('uint8'), 'RGBA'), (AX, AY))
    return out, hips


def figure(art, mask):
    out, hips = body(art, mask)
    # the chain: a collar at the neck, then straight down
    nx, ny, cw = AX + int(.55 * 256 + .45 * hips), AY + int(NECK * 512), int(COLLAR_W * 512)
    collar = COLLAR.resize((cw, int(cw * COLLAR.height / COLLAR.width * .8)), 1)
    links = CHAIN.resize((int(CHAIN.width * .76), int(CHAIN.height * .76)), 1)
    metal = Image.new('RGBA', (W, H))
    y = ny + int(collar.height * .52)
    while y < H:
        metal.alpha_composite(links.crop((0, 0, links.width, min(links.height, H - y))), (nx - links.width // 2, y)); y += links.height
    metal.alpha_composite(collar.crop((0, 0, cw, int(collar.height * .62))), (nx - cw // 2, ny))
    dark = metal.getchannel('A').filter(ImageFilter.GaussianBlur(4)).point(lambda v: v // 2)
    shade = Image.new('RGBA', (W, H), (5, 8, 18, 0))
    shade.putalpha(Image.composite(dark, Image.new('L', (W, H)), out.getchannel('A')))
    out.alpha_composite(shade); out.alpha_composite(metal)
    v = np.asarray(out).astype(float)              # lake light
    v[..., :3] = np.clip(v[..., :3] * [.76, .92, 1] + [0, 8, 18], 0, 255)
    v[v[..., 3] < 3] = 0
    done = Image.new('RGBA', (W, H))
    done.paste(Image.fromarray(v.astype('uint8'), 'RGBA'), (W // 2 - nx, 0))   # the chain ends up on the centre line
    return done


if __name__ == '__main__':
    nets = models(sys.argv[1]); os.makedirs(OUT, exist_ok=True)
    todo = [int(x) for x in sys.argv[2:]] or [n for n in range(1, 1301) if not os.path.exists(f'{OUT}{n}.webp')]
    for n in todo:
        art = Image.open(f'{ART}{n}.jpg').convert('RGB')
        figure(art, cutout(art, nets)).resize((323, 600), 1).save(f'{OUT}{n}.webp', quality=78, method=4)

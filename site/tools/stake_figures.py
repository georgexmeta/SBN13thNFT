#!/usr/bin/env python3
"""The two players of a sacrifice: docs/stake/<number>.webp is the original tied up with rope, docs/stake/c<id>.webp the C1.5 made from it, holding a torch.

  LAKE_CAREFUL=1 python3 site/tools/stake_figures.py MODELS_DIR [C1.5 id ...]      (no ids = every published C1.5 that is missing)

Run it after new C1.5s are published in docs/c15. Same models and packages as lake_figures.py.
"""
import json, os, re, sys
import numpy as np
from PIL import Image, ImageFilter
from lake_figures import ART, AX, AY, H, HERE, W, body, cutout, models

C15, OUT = HERE + '/../../docs/c15/', HERE + '/../../docs/stake/'
ROPE, TORCH = (Image.open(f'{HERE}/lake_parts/{f}.png').convert('RGBA') for f in ('rope', 'torch'))
FEET = 850                                         # both figures are cut here, just under the boots


def shaded(base, top, at):
    """Lay a prop over a figure with a soft shadow under it."""
    layer = Image.new('RGBA', (W, H)); layer.alpha_composite(top, at)
    dark = layer.getchannel('A').filter(ImageFilter.GaussianBlur(5)).point(lambda v: int(v * .6))
    shade = Image.new('RGBA', (W, H), (10, 6, 14, 0))
    shade.putalpha(Image.composite(dark, Image.new('L', (W, H)), base.getchannel('A')))
    base.alpha_composite(shade); base.alpha_composite(layer)


def coils(width, squash, knot):
    """Rope wound round something: darker towards the sides, where it goes round the back."""
    r = ROPE.resize((width, int(width * ROPE.height / ROPE.width * squash)), 1)
    a = np.asarray(r).astype(float)
    x = np.linspace(-1, 1, width) * (1.0 if knot else 1.08)
    a[..., :3] *= (np.clip(1.12 - .75 * np.abs(x) ** 3, .3, 1) * .8)[None, :, None]
    if not knot:                                   # the plain part of the band, without the knot and its loose ends
        a = a[:int(len(a) * .77), :int(width * .8)]
        a[..., :3] *= (np.clip(1.15 - .7 * np.abs(np.linspace(-1, 1, a.shape[1])) ** 3, .3, 1))[None, :, None]
    return Image.fromarray(np.clip(a, 0, 255).astype('uint8'), 'RGBA')


def tied(art, mask):
    out, hips = body(art, mask)
    mid = int(AX + .45 * 256 + .55 * hips)
    for width, squash, y, knot in ((250, .5, 318, False), (225, .62, 440, True), (170, .55, 600, False)):
        r = coils(width, squash, knot)
        shaded(out, r, (int((mid if y < 590 else AX + hips) - r.width * (.46 if knot else .5)), AY + y))
    return out, mid


def bearer(art, mask):
    out, hips = body(art, mask)
    torch = TORCH.resize((int(TORCH.width * 400 / TORCH.height), 400), 1).rotate(-24, Image.BICUBIC, True)
    shaded(out, torch, (W - torch.width - 6, AY + 170))
    return out, W // 2


if __name__ == '__main__':
    nets = models(sys.argv[1]); os.makedirs(OUT, exist_ok=True)
    ids = [int(x) for x in sys.argv[2:]] or sorted(int(f[:-5]) for f in os.listdir(C15) if re.fullmatch(r'\d+\.json', f) and not os.path.exists(f'{OUT}c{f[:-5]}.webp'))
    for i in ids:
        meta = json.load(open(f'{C15}{i}.json'))
        n = int(next(a['value'] for a in meta['attributes'] if a['trait_type'] == 'Clayson').lstrip('#'))
        for name, src, make in ((f'c{i}', f'{C15}{i}.png', bearer), (str(n), f'{ART}{n}.jpg', tied)):
            art = Image.open(src).convert('RGB').resize((512, 512), 1)
            pic, mid = make(art, cutout(art, nets))
            whole = Image.new('RGBA', (W, H)); whole.paste(pic, (W // 2 - mid, 0))
            whole.crop((0, 0, W, FEET)).resize((420, round(420 * FEET / W)), 1).save(f'{OUT}{name}.webp', quality=82, method=4)

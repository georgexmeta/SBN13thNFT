#!/usr/bin/env python3
"""Make docs/bury/<number>.webp: the real Clayson cut out of its own picture, to lie in its coffin (the blanket hides where the picture ends).

  python3 site/tools/grave_figures.py MODELS_DIR [number ...]      (no numbers = every one of the 1,300 that is missing)

Same models as lake_figures.py; LAKE_CAREFUL=1 redoes a hard one with the slower model.
"""
import os, sys
import numpy as np
from PIL import Image
from scipy import ndimage as N
import lake_figures as L

OUT = L.HERE + '/../../docs/bury/'


def figure(art, mask):
    a, al = np.asarray(art).astype(float), np.clip((mask - .35) / .5, 0, 1)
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
    return Image.fromarray(np.dstack([a, al * 255]).clip(0, 255).astype('uint8'), 'RGBA')


if __name__ == '__main__':
    nets = L.models(sys.argv[1])
    os.makedirs(OUT, exist_ok=True)
    ids = [int(x) for x in sys.argv[2:]] or [i for i in range(1, 1301) if not os.path.exists(f'{OUT}{i}.webp')]
    for i in ids:
        art = Image.open(f'{L.ART}{i}.jpg').convert('RGB')
        figure(art, L.cutout(art, nets)).resize((400, 400), 1).save(f'{OUT}{i}.webp', quality=80, method=5)

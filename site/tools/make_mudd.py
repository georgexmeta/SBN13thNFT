#!/usr/bin/env python3
"""Make world/img/lake/mudd.webp: three wet lumps of MUDD side by side, cut from the clay of the grave mound (img/plot/mound.webp).

  python3 site/tools/make_mudd.py
"""
import os
import numpy as np
from PIL import Image, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
IMG = HERE + '/../world/img/'
S = 200
clay = Image.open(IMG + 'plot/mound.webp').convert('RGB')
sheet = Image.new('RGBA', (S * 3, S))
yy, xx = np.mgrid[0:S, 0:S]
for n, x0 in enumerate((215, 372, 530)):
    rng = np.random.default_rng(n + 13)
    tex = np.asarray(clay.crop((x0, 42, x0 + 145, 187)).resize((S, S), Image.LANCZOS)).astype(float)
    ang = np.arctan2(yy - S / 2, xx - S / 2)
    r = np.hypot(yy - S / 2, (xx - S / 2) * .94)
    edge = S * .41 + sum(rng.uniform(3, 9) / k ** .7 * np.sin(k * ang + rng.uniform(0, 6.28)) for k in (2, 3, 4, 5, 7))
    mask = np.clip(edge - r, 0, 1.6) / 1.6
    # round it: a light from the top left, dark underneath, wet highlight
    q = np.clip(r / edge, 0, 1)
    nz = np.sqrt(1 - q ** 2 * .97)
    light = np.clip((-np.cos(ang) * .42 - np.sin(ang) * .72) * q + nz * .62, 0, 1.2)
    grey = tex.mean(2, keepdims=True)
    mud = (tex * .5 + grey * .5) * np.array([.98, .83, .66])      # wetter and browner than grave dirt
    out = mud * (.34 + light[..., None] * .95) + 95 * np.clip(light - .84, 0, 1)[..., None]
    rgba = np.dstack([np.clip(out, 0, 255), mask * 255]).astype('uint8')
    sheet.paste(Image.fromarray(rgba, 'RGBA'), (n * S, 0))
sheet.save(IMG + 'lake/mudd.webp', quality=88, method=6)

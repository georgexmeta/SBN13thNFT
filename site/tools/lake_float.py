#!/usr/bin/env python3
"""Make docs/lake/f<number>.webp, a drowned Clayson trying to float with empty hands, and docs/lake/w<number>.webp, the weapon it dropped.

  python3 site/tools/lake_float.py DRAWINGS_DIR number ...

DRAWINGS_DIR holds <number>.png: the Clayson redrawn full length on flat magenta, arms and legs adrift, its weapon lying alone under its feet.
Numbers without a drawing are made first by the Gemini image model (GEMINI_API_KEY). The real picture in docs/art is the only reference.
Needs numpy, scipy and pillow.
"""
import base64, json, os, sys, urllib.request
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image
from scipy import ndimage as N

HERE = os.path.dirname(os.path.abspath(__file__))
ART, OUT = HERE + '/../../docs/art/', HERE + '/../../docs/lake/'
MODEL = os.environ.get('GEMINI_IMAGE_MODEL', 'gemini-2.5-flash-image')
NECKS = {228: (350, 268), 1231: (255, 295), 320: (190, 232), 322: (291, 218), 591: (301, 284), 799: (302, 320)}                                         # number: (x, y) in the cut-out figure, for any collar the search below gets wrong
PROMPT = """Redraw this exact clay character as a full-body figure drowning underwater, in agony, fighting the chain that drags it down. Keep the same face and head shape (if it is bald it stays bald, if it wears something on the head it keeps it), skin colour, hair, hat, wounds, clothes, backpack and accessories so it is instantly recognisable as the same character, in the same hand-made plasticine stop-motion look. POSE: weightless underwater, NOT standing, NOT squatting, NOT jumping: @POSE@. @FACE@ EMPTY hands with spread, clawing fingers, feet pointing down and touching nothing. Hair and loose cloth drift upwards. Oversized head as in the original, about one third of the whole height. The figure wears chunky brown clay work boots and fills most of the picture, from the top of the head to the toes. A thick rusty clay chain is wrapped once around the neck like a collar, close to the neck, with nothing hanging from it. WEAPON: whatever weapon or tool the character holds in the original is NOT in the hands and not on the body any more. Draw it once, separately, lying flat on its side at the very bottom of the picture, well below the feet, with a clear empty gap between it and the figure. If the character holds nothing, draw nothing there. BACKGROUND: one perfectly flat, even, solid bright magenta colour (#FF00FF) everywhere, no water, no floor, no shadow, no bubbles, no gradient. Neutral cool light on the figure, no magenta light on it. No text."""

# George 2026-12-31: drowned ones suffer like the Sent to Hell ones. A jaw that is bare bone still gapes, and a mask stays on
FACE = 'FACE: drowning, eyes bulging wide with terror (empty sockets stay empty), brow twisted in pain, mouth gaping open in a silent scream. If the face is covered by a mask, respirator or bandages, keep them exactly as they are and let the body show the agony. Do not add or remove any wound, tooth, eye, hair or piece of clothing, and keep every odd feature of the body, like an extra eye on a shoulder or bare bones. Belts and pouches are empty, with no tools in them.'
POSES = ['the whole body twists to one side, one arm claws straight up towards the surface with spread fingers, the other hand grips the chain at the throat, one knee is jerked up and the other leg trails far behind',
         'thrashing in panic, both arms flung out wide at different heights with clawing fingers, head thrown back, legs kicking far apart',
         'the whole body arches at a steep diagonal, head thrown back at the upper left and feet at the lower right, both hands clutching at the chain collar around the neck, legs swept away to the side',
         'straining upwards against the chain, chin lifted, both arms stretched up begging towards the surface, both legs kicked back behind the body with bent knees']


def draw(folder, n, more=''):
    art = base64.b64encode(open(f'{ART}{n}.jpg', 'rb').read()).decode()
    ask = {'contents': [{'parts': [{'inline_data': {'mime_type': 'image/jpeg', 'data': art}}, {'text': PROMPT.replace('@POSE@', POSES[n % 4]).replace('@FACE@', FACE) + more}]}],
           'generationConfig': {'responseModalities': ['IMAGE'], 'imageConfig': {'aspectRatio': '3:4'}}}
    problem = 'no picture came back'
    for _ in range(4):
        try:
            q = urllib.request.Request(f'https://generativelanguage.googleapis.com/v1beta/models/{MODEL}:generateContent', json.dumps(ask).encode(),
                                       {'Content-Type': 'application/json', 'x-goog-api-key': os.environ['GEMINI_API_KEY']})
            for p in json.load(urllib.request.urlopen(q, timeout=120))['candidates'][0]['content']['parts']:
                if 'inlineData' in p:
                    open(f'{folder}/{n}.png', 'wb').write(base64.b64decode(p['inlineData']['data'])); return
        except Exception as e: problem = e
    print(n, 'not drawn:', problem)


def lift(im):
    """Take the figure and the weapon off the magenta. Returns the picture with see-through background."""
    a = np.asarray(im.convert('RGB')).astype('float32')
    pink = np.minimum(a[..., 0], a[..., 2]) - a[..., 1]
    edge = np.r_[pink[8:40, 60:].ravel(), pink[60:-60, 6:26].ravel(), pink[60:-60, -26:-6].ravel()]
    h, w = pink.shape
    share = pink / max(60, np.percentile(edge, 20))
    hue = pink / np.maximum(a.max(2), 1)             # its own shadow on the backdrop is dark, but just as pink
    share = np.maximum(share, np.where(hue > .6, hue / max(.6, np.median(hue[8:40, 60:])), 0))
    al = np.clip((.80 - share) / .42, 0, 1)
    # pink or purple cloth inside the figure is not background: only what joins up with the border is
    out, n = N.label(share > .55)
    size = N.sum(np.ones_like(share), out, range(n + 1))
    back = np.isin(out, [i for i in range(1, n + 1) if size[i] > 250])
    al[~N.binary_dilation(back, iterations=4) & (share < .75)] = 1
    al[:int(h * .06), :int(w * .08)] = 0              # the model leaves a grey corner up there
    spill = np.clip(pink, 0, None) * (N.binary_dilation(back, iterations=5))
    a[..., 0] -= spill * .92; a[..., 2] -= spill * .92
    return a, al


def parts(a, al):
    """The figure is the biggest piece; the weapon is whatever lies below its boots."""
    lab, n = N.label(N.binary_closing(al > .35, iterations=2))
    size = N.sum(np.ones_like(al), lab, range(1, n + 1))
    me = 1 + int(np.argmax(size)); box = N.find_objects(lab)
    feet = box[me - 1][0].stop
    low = [i + 1 for i in range(n) if size[i] > 500 and i + 1 != me and (box[i][0].start + box[i][0].stop) / 2 > feet - 25]
    close = N.distance_transform_edt(lab != me) < 30
    near = [i + 1 for i in range(n) if size[i] > 90 and i + 1 not in low and box[i][0].stop < feet and close[lab == i + 1].any() and al[lab == i + 1].mean() > .75]
    for ids in ([me] + near, low):
        if not ids: yield None; continue
        keep = al * N.binary_dilation(np.isin(lab, ids), iterations=2)
        ys, xs = np.where(keep > .3)
        cut = np.s_[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
        yield Image.fromarray(np.clip(np.dstack([a, keep * 255]), 0, 255).astype('uint8')[cut], 'RGBA')


def wet(im):
    """The green light down there."""
    v = np.asarray(im).astype('float32')
    grey = v[..., :3].mean(2, keepdims=True)
    v[..., :3] = np.clip((v[..., :3] * .8 + grey * .2) * [.76, .97, .91] + [3, 14, 13], 0, 255)
    v[v[..., 3] < 3] = 0
    return Image.fromarray(v.astype('uint8'), 'RGBA')


def neck(im):
    """The middle of the collar: where the figure is narrowest between its head and its shoulders."""
    al = N.binary_fill_holes(np.asarray(im.getchannel('A')) > 128)
    dist = N.gaussian_filter(N.distance_transform_edt(np.pad(al, 1))[1:-1, 1:-1], 3)
    peaks = np.argwhere((dist == N.maximum_filter(dist, 41)) & (dist > .5 * dist.max()))
    hy, hx = peaks[0]                              # the head is the highest thick part
    r = dist[hy, hx]
    for y, x in peaks[1:]:                         # two peaks inside one head: keep the thicker
        if np.hypot(y - hy, x - hx) < .9 * r and dist[y, x] > dist[hy, hx]: hy, hx = y, x
    r = dist[hy, hx]
    far = np.hypot(*(np.indices(al.shape) - np.array([hy, hx])[:, None, None]))
    chest = np.where((far > 1.5 * r) & (far < 2.3 * r) & (np.arange(len(al))[:, None] > hy + .7 * r), dist, 0)
    by, bx = np.unravel_index(np.argmax(chest), chest.shape)
    t = 1.6 * r / max(1, np.hypot(by - hy, bx - hx))
    return hx + (bx - hx) * t, hy + (by - hy) * t


W, H, NX, NY = 680, 720, 340, 270                  # the finished picture always has the collar at NX, NY. The page counts on it
WW, WH = 360, 120                                  # the weapon's picture, on the same scale, lying on the bottom edge


def finish(folder, n):
    fig, weapon = parts(*lift(Image.open(f'{folder}/{n}.png')))
    v = np.array(fig)                                # the boots are always brown, so any pink on them is light from the backdrop
    low = v[int(len(v) * .84):].astype('float32'); low[..., 2] = np.minimum(low[..., 2], low[..., 1] * .95); low[..., 0] = np.minimum(low[..., 0], low[..., 1] * 1.35)
    v[int(len(v) * .84):] = low.astype('uint8'); fig = Image.fromarray(v, 'RGBA')
    x, y = NECKS.get(n) or neck(fig)
    s = min((NY - 4) / y, (H - NY - 4) / (fig.height - y), (NX - 4) / x, (W - NX - 4) / (fig.width - x))
    out = Image.new('RGBA', (W, H))
    small = wet(fig).resize((round(fig.width * s), round(fig.height * s)), 1)
    out.paste(small, (round(NX - x * s), round(NY - y * s)))
    out.save(f'{OUT}f{n}.webp', quality=80, method=4)
    if weapon:
        k = min(s, (WW - 4) / weapon.width, (WH - 4) / weapon.height)
        small = wet(weapon).resize((max(1, round(weapon.width * k)), max(1, round(weapon.height * k))), 1)
        lie = Image.new('RGBA', (WW, WH)); lie.paste(small, ((WW - small.width) // 2, WH - small.height))
        lie.save(f'{OUT}w{n}.webp', quality=80, method=4)
    return out


if __name__ == '__main__':
    folder, todo = sys.argv[1], [int(x) for x in sys.argv[2:]]
    with ThreadPoolExecutor(6) as pool:
        list(pool.map(lambda n: draw(folder, n), [n for n in todo if not os.path.exists(f'{folder}/{n}.png')]))
    for n in todo:
        if os.path.exists(f'{folder}/{n}.png'): finish(folder, n)

#!/usr/bin/env python3
"""Pictures and NFT info for the three endgame collections. Run by the C1.5 art job (tools/c15_art.sh) every round.

  python3 tools/endgame_art.py                 read the chain, then make whatever is missing
  python3 tools/endgame_art.py hell NUMBER...  only draw these Sent to Hell pictures
  python3 tools/endgame_art.py under NUMBER... only draw these Down the Lake pictures
  python3 tools/endgame_art.py grave NUMBER... only make these Laid to Rest pictures (no Gemini credit)

Sent to Hell (HELL_CA in docs/index.html): every Clayson burned at the post gets docs/hell/<number>.jpg and .json.
Down the Lake (LAKE_CA): every drowned Clayson gets docs/under/<number>.jpg and .json, and its floating figure in docs/lake.
Laid to Rest (GRAVE_CA): every buried Clayson gets docs/grave/<number>.jpg and .json, its coffin in the plot with its number on the lid.
Does nothing while those addresses are empty. Needs GEMINI_API_KEY to draw; OPENSEA_API_KEY makes OpenSea look again.
Until a picture is drawn the Clayson's own art stands in, marked by <number>.fallback, and the next round tries again.
"""
import base64, io, json, os, re, subprocess, sys, tempfile, time, urllib.request
from concurrent.futures import ThreadPoolExecutor
from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
DOCS, SITE = os.path.join(ROOT, 'docs'), 'https://claysons.xyz/'
RPC = os.environ.get('RPC', 'https://rpc.mainnet.chain.robinhood.com')
FIRST = int(os.environ.get('FROM_BLOCK', 148000000))    # the public RPC refuses scans that start at block 0
SACRIFICED = '0x5775dd722bdea6d49ec629b1cf3f2c28dc060a6bb4f2313aad40a4ab7321e674'                                    # Sacrificed(address,uint256,uint256)
DROWNED = '0x538f03872f7072fb2241ec74a3d93e9b7b506968f80fdf4cdaf8c640b26c604e'                                       # Drowned(address,uint256)
BURIED = '0x7172a0afbfba9fa78d43e7d79023dc8bd376557f691e23acb5e8527dbe2295a9'                                        # Buried(address,uint256)
AT_ONCE = 6                                             # new pictures a round, so the C1.5 pictures never wait long
HELL = ("This exact claymation character has been sent to hell and is burning there. Keep the same character: same head, face, wounds, clothes, gear, weapons, pose, framing and size in the picture, fully recognisable, no mask added and no horns added. "
        "The character itself is ON FIRE: bright chunky orange and yellow plasticine flames rise from the top of the head, the shoulders, the back, the sleeves, the hands and the gear, but the face stays clear. Replace the whole backdrop with a hand-made plasticine underworld cavern: jagged dark red clay rock pillars, drips of molten clay hanging from the roof, glowing orange clay lava swirling behind and below, faint smoke. "
        "Lit from below by orange lava glow with a deep crimson rim light; the clothes are singed and smouldering. Same detailed, sharp claymation look as the original. No text, no symbols, no other characters.")


def post(url, body, head, wait=120):
    head = {'Content-Type': 'application/json', 'User-Agent': 'claysons-art', **head}
    return json.load(urllib.request.urlopen(urllib.request.Request(url, json.dumps(body).encode(), head), timeout=wait))


def rpc(method, params):
    for i in range(6):
        try:
            r = post(RPC, {'jsonrpc': '2.0', 'id': 1, 'method': method, 'params': params}, {}, 30)
            if 'result' in r: return r['result']
            problem = r.get('error')
        except Exception as e: problem = e
        time.sleep(1.5 * (i + 1))
    raise SystemExit(f'{method}: {problem}')


def events(ca, topic):
    head, out = int(rpc('eth_blockNumber', []), 16), []
    for a in range(FIRST, head + 1, 2000000): out += rpc('eth_getLogs', [{'address': ca, 'topics': [topic], 'fromBlock': hex(a), 'toBlock': hex(min(head, a + 1999999))}])
    return out


def paint(prompt, art):
    ask = {'contents': [{'parts': [{'inline_data': {'mime_type': 'image/jpeg', 'data': base64.b64encode(open(art, 'rb').read()).decode()}}, {'text': prompt}]}],
           'generationConfig': {'responseModalities': ['IMAGE'], 'imageConfig': {'aspectRatio': '1:1'}}}
    model = os.environ.get('GEMINI_IMAGE_MODEL', 'gemini-2.5-flash-image')
    for _ in range(2):
        try:
            r = post(f'https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent', ask, {'x-goog-api-key': os.environ['GEMINI_API_KEY']}, 60)
            for p in r['candidates'][0]['content']['parts']:
                if 'inlineData' in p: return Image.open(io.BytesIO(base64.b64decode(p['inlineData']['data']))).convert('RGB')
            problem = 'no picture came back'
        except Exception as e: problem = e
    raise RuntimeError(problem)


def hell(n):
    return paint(HELL, f'{DOCS}/art/{n}.jpg')


def under(n):
    """The floating figure from the lake scene, chained by the neck to its cement block."""
    if not os.path.exists(f'{DOCS}/lake/f{n}.webp'):
        try: import numpy, scipy  # noqa: F401
        except ImportError: subprocess.run([sys.executable, '-m', 'pip', 'install', '-q', 'numpy', 'scipy'], check=True)
        with tempfile.TemporaryDirectory() as d: subprocess.run([sys.executable, f'{ROOT}/site/tools/lake_float.py', d, str(n)], check=True)
    fig = Image.open(f'{DOCS}/lake/f{n}.webp').convert('RGBA')
    block, chain = (Image.open(f'{DOCS}/img/lakebed/{x}.webp').convert('RGBA') for x in ('block', 'chain'))
    pic = Image.open(f'{ROOT}/site/tools/lake_plate.jpg').convert('RGB')
    shade = Image.new('L', pic.size, 0); shade.paste(170, (372, 950, 650, 985))
    pic.paste((3, 16, 16), mask=shade.filter(ImageFilter.GaussianBlur(16)))
    block = block.resize((230, 250), 1); pic.paste(block, (397, 730), block)
    if os.path.exists(f'{DOCS}/lake/w{n}.webp'):          # the weapon it let go of, on the lake floor
        w = Image.open(f'{DOCS}/lake/w{n}.webp').convert('RGBA'); pic.paste(w, (655, 965 - w.height + 25), w)
    # the collar sits at 340, 270 in every figure
    k = 1.12; fig = fig.resize((round(fig.width * k), round(fig.height * k)), 1)
    x, y = 512, 330; pic.paste(fig, (round(x - 340 * k), round(y - 270 * k)), fig)
    links = Image.new('RGBA', chain.size[:1] + (chain.height * 3,)); [links.paste(chain, (0, i * chain.height)) for i in range(3)]
    links = links.crop((0, links.height - 420, links.width, links.height)); pic.paste(links, (x - links.width // 2, 752 - 420), links)
    return pic


def grave(n):
    """The sealed coffin in its plot (George 2026-12-31), with the number in green clay on the lid."""
    pic = Image.open(f'{ROOT}/site/tools/coffin_plate.jpg').convert('RGB')
    font = ImageFont.truetype(f'{ROOT}/site/tools/fredoka/Fredoka.ttf', 84); font.set_variation_by_name('Bold')
    face = Image.new('L', pic.size, 0); ImageDraw.Draw(face).text((506, 672), f'#{n}', font=font, fill=255, anchor='mm')
    face = face.filter(ImageFilter.GaussianBlur(.8)); soft = face.filter(ImageFilter.GaussianBlur(4))
    part = lambda mask, share: mask.point(lambda v: int(v * share))
    edge = lambda x, y: part(ImageChops.multiply(ImageChops.subtract(face, ImageChops.offset(soft, x, y)), face), .8)
    pic.paste((20, 8, 14), mask=part(ImageChops.offset(face, 4, 6).filter(ImageFilter.GaussianBlur(4)), .8))
    pic.paste((116, 178, 24), mask=face)
    pic.paste((186, 230, 90), mask=edge(3, 4)); pic.paste((56, 94, 12), mask=edge(-3, -4))
    return pic


def info(kind, n, c15=None):
    pairs = [('Clayson', f'#{n}')]
    if kind == 'hell':
        name, text = f'Sent to Hell #{n}', f'Claysons #{n}, burned at the Sacrificial Post by its own C1.5 and sent to hell. The original is gone forever.'
        pairs += [('Fate', 'Burned at the post'), ('Lit by', f'C1.5 #{c15}')]
    elif kind == 'grave':
        name, text = f'Laid to Rest #{n}', f'Claysons #{n}, sealed in its coffin in the cemetery. It can be dug up from Friday, August 13, 2027. This picture can\'t be sold or moved.'
        pairs += [('Fate', 'Buried'), ('Comes back', 'August 13, 2027')]
    else:
        name, text = f'Down the Lake #{n}', f'Claysons #{n}, chained by the neck to a cement block at the bottom of the lake. It comes back up on Friday, August 13, 2027. This picture can\'t be sold or moved.'
        pairs += [('Fate', 'Drowned'), ('Comes back', 'August 13, 2027')]
    waiting = os.path.exists(f'{DOCS}/{kind}/{n}.fallback')
    return {'name': name, 'description': text, 'image': f'{SITE}{kind}/{n}.jpg' + ('?v=0' if waiting else ''), 'external_url': SITE,
            'attributes': [{'trait_type': a, 'value': b} for a, b in pairs]}


def make(kind, n):
    out = f'{DOCS}/{kind}/{n}'
    os.makedirs(os.path.dirname(out), exist_ok=True)
    try:
        {'hell': hell, 'under': under, 'grave': grave}[kind](n).resize((1024, 1024), 1).save(out + '.jpg', quality=88)
        if os.path.exists(out + '.fallback'): os.remove(out + '.fallback')
        return True
    except Exception as e:
        print(f'{kind} #{n} not drawn yet: {e}')
        if not os.path.exists(out + '.jpg'):
            Image.open(f'{DOCS}/art/{n}.jpg').convert('RGB').save(out + '.jpg', quality=88); open(out + '.fallback', 'w').close()


def nudge(ca, kind, n):
    """Ask OpenSea to look again once the site serves the finished picture."""
    key, mark = os.environ.get('OPENSEA_API_KEY'), f'/tmp/opensea-{kind}-{n}'
    if not key or os.path.exists(mark): return
    try:
        q = urllib.request.Request(f'{SITE}{kind}/{n}.json?t={int(time.time())}', headers={'User-Agent': 'claysons-art'})
        if json.load(urllib.request.urlopen(q, timeout=15)) != json.load(open(f'{DOCS}/{kind}/{n}.json')): return
        chain = os.environ.get('OPENSEA_CHAIN', 'robinhood')
        q = urllib.request.Request(f'https://api.opensea.io/api/v2/chain/{chain}/contract/{ca}/nfts/{n}/refresh', b'', {'X-API-KEY': key, 'User-Agent': 'claysons-art'}, method='POST')
        print(f'OpenSea refresh {kind} #{n}:', urllib.request.urlopen(q, timeout=20).status); open(mark, 'w').close()
    except Exception as e: print(f'OpenSea refresh {kind} #{n}: {e}')


def main():
    page = open(f'{DOCS}/index.html', encoding='utf-8').read()
    todo, seen = [], []
    for kind, name, topic in (('hell', 'HELL_CA', SACRIFICED), ('under', 'LAKE_CA', DROWNED), ('grave', 'GRAVE_CA', BURIED)):
        found = re.search(rf"\b{name}='(0x[0-9a-fA-F]{{40}})'", page)
        if not found: continue
        for e in events(found[1], topic):
            n, c15 = int(e['topics'][2], 16), int(e['topics'][3], 16) if kind == 'hell' else None
            old = os.path.exists(f'{DOCS}/{kind}/{n}.jpg') and not os.path.exists(f'{DOCS}/{kind}/{n}.fallback')
            seen.append((kind, n, c15, found[1], int(e['blockNumber'], 16)))
            if not old and (kind, n) not in todo: todo.append((kind, n))
    if not seen: return
    with ThreadPoolExecutor(3) as pool: list(pool.map(lambda t: make(*t), todo[:AT_ONCE]))
    for kind, n, c15, *_ in seen:
        if not os.path.exists(f'{DOCS}/{kind}/{n}.jpg'): continue
        path, new = f'{DOCS}/{kind}/{n}.json', json.dumps(info(kind, n, c15), indent=1)
        if not os.path.exists(path) or open(path).read() != new: open(path, 'w').write(new)
    # stage it for the job's own publish step
    subprocess.run(['git', 'add'] + [d for d in ('docs/hell', 'docs/under', 'docs/grave', 'docs/lake') if os.path.isdir(f'{ROOT}/{d}')], cwd=ROOT, check=False)
    head = int(rpc('eth_blockNumber', []), 16)
    for kind, n, _, ca, block in seen:
        if head - block < 200000 and os.path.exists(f'{DOCS}/{kind}/{n}.json'): nudge(ca, kind, n)
    print(f'endgame art: {len(seen)} on chain, {min(len(todo), AT_ONCE)} drawn this round, {max(0, len(todo) - AT_ONCE)} waiting')


if __name__ == '__main__':
    if len(sys.argv) > 2:
        with ThreadPoolExecutor(3) as pool: list(pool.map(lambda n: make(sys.argv[1], int(n)), sys.argv[2:]))
    else: main()

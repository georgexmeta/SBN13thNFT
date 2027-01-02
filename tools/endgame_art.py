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
Each picture starts from that number's original. Its marks are listed first (marks), and the drawing is checked against the original for them before it is used (alike). Until one passes, the Clayson's own art stands in, marked by
<number>.fallback. That file counts the drawings that were turned down: after TRIES of them it waits for a person, so it never eats the credit.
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
TRIES = 4                                               # drawings turned down before a person has to look
AT_ONCE = 6                                             # new pictures a round, so the C1.5 pictures never wait long
# George 2026-12-31: "yes on the bottom row": no weapons, burning in agony. Three poses, so a wall of them doesn't look the same
HELL = ('Redraw this exact claymation character burning in agony in hell. '
        'It must stay instantly recognisable as the same character: same head shape, skin, face, wounds, stitches, veins, hair, teeth, clothes, backpack or worn gear, close-up from the waist up with the big head filling the upper half of the picture. '
        'Do not add scars or wounds the original does not have. '
        'REMOVE EVERY WEAPON AND TOOL: nothing in the hands, nothing on the shoulder, nothing on the back or sticking out behind it, no shovel, bat, saw, blade, hook, hammer, mallet, sickle, axe or handle anywhere. '
        'Pouches and belts are empty, with no wrench or tool in them. '
        'If a hand was a hook, it becomes an ordinary clay hand. '
        'Both hands are EMPTY and fully visible. '
        '@POSE@ If the character wears a gas mask, respirator, hood or helmet, keep it on, with its hose and air tank: then the agony shows in the bulging eyes, the twisted brow and the hands. '
        'The character is ON FIRE: engulfed: tall chunky orange and yellow plasticine flames roar up from the head, back, shoulders, sleeves, chest and fingers and lick around the body, but the face stays clearly visible. '
        'The clay is softening and dripping like wax at the chin, sleeves and fingertips; clothes singed and smouldering. '
        'No blood, no gore. '
        'BACKGROUND: a hand-made plasticine underworld cavern, jagged dark red rock pillars, molten clay dripping from the roof, glowing orange lava swirling behind and below, smoke. '
        'Lit from below by orange lava with a deep crimson rim light. '
        'Detailed, sharp claymation look like the original. '
        'No horns, no text, no symbols, no other characters.')
POSES = ('POSE: writhing in agony, the body twisted to one side, head thrown far back, howling at the roof with the mouth stretched wide open, one hand clutching the side of the head, the other clawing up at the air with spread fingers.',
         'POSE: doubled over in agony, shoulders hunched up to the ears, both hands gripping the sides of the head with fingers digging in, eyes bulging wide with terror and pain, brows twisted up, mouth stretched in a scream.',
         'POSE: reaching out of the fire for help, one burning arm stretched straight towards the viewer with a big open grasping hand, the other hand clutching the chest, head tilted, eyes wide and pleading, mouth wide open in a scream.')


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


class Unlike(Exception):
    def __init__(self, why, pic=None): super().__init__(why); self.pic = pic


# What to insist on for a Clayson whose drawings kept being turned down.
INSIST = {24: ('Show it turned three-quarters to the right like the original, so the gear on its back is in view. '
               'Its pale cream mask with fine cracks covers ONLY the upper half of the face, from forehead to nose, held by a brown strap. The mask has FOUR openings: two dark mesh eyes with black streaks running down from them, and two slanted mesh openings above them like eyebrows. '
               'Below the mask the green chin, cheeks and closed mouth are bare skin. The head is lumpy green with dark stitches on top and one tuft of grey hair behind the ear. '
               'On its back are two big rusty metal batteries, one above the other, wound with cables. One sleeve is torn off at the elbow and that forearm is bare bone down to the green hand. The green hoodie has a hole in the chest that shows pale ribs.'),
          807: 'There is NO hook anywhere. Both arms end in ordinary empty clay hands with five open fingers, and no metal cuff.'}
FLOAT = {20: 'There is NO hammer, machete or any other tool on it: nothing in the hands and nothing sticking out of the backpack.',
         573: 'There is NO hook anywhere: both arms end in ordinary empty clay hands with five open fingers. Nothing sticks out of the backpack.',
         807: INSIST[807] + ' Nothing sticks out of the backpack.'}
# A picture that was drawn again after OpenSea had it needs a new address, or OpenSea keeps its old copy.
AGAIN = {('under', 807): 2}


PARTS = ('head', 'skin', 'face', 'hair', 'clothes')
LIST = ("List what makes this claymation character recognisable to its owner, so that an artist can draw it again in another pose. Up to 9 short lines, the most striking first, each with its colour and place: marks on the skin such as stitches, veins, cuts and holes; odd body parts; eyes and teeth; hair or hat; mask; jewellery or chain; clothes; backpack and what hangs on it. "
        "Name only things big enough to see at a glance, never splashes of blood or dirt, tiny spots or drawstrings. Leave out every weapon and tool, a hook instead of a hand, any tool belt or sheath and anything else that only belongs to them, the background, the pose and the expression.")
CHECK = ("The first picture is the original claymation character. The second is a new drawing that must show the SAME character, now @WHAT@. "
         "These changes are wanted, so never count them: pose, expression, an open mouth, lighting and colour cast, flames and singeing, drips, a chain round the neck, legs and boots that the original does not show, the whole background, and every missing weapon, tool or tool belt (a syringe, blade, hook or hook hand too). "
         "First compare: head (shape of head and ears), skin (base colour, or bare bone), face (eyes, nose, teeth, mask), hair (hair or hat), clothes (kind and colour): same or different. Something covered by a hand, a flame or the angle is the same, and so is missing blood or dirt. "
         "Then go through this numbered list of the original's features and look closely for each one in the second picture: @KEEP@. Answer in the same order, one word each: kept, missing, or hidden. Kept if the main thing is there, even when a small detail of it changed. Hidden only if a hand, flame, hood or the angle really covers the place where it should be. "
         "weapon: true if the character in the second picture holds or carries a weapon. why: a few words on whatever is different or missing.")


def look(parts, schema):
    """Ask a model that only looks, never draws. Costs a small part of a cent."""
    ask = {'contents': [{'parts': parts}], 'generationConfig': {'responseMimeType': 'application/json', 'temperature': 0, 'responseSchema': {'type': 'OBJECT', 'required': list(schema), 'properties': schema}}}
    model = os.environ.get('GEMINI_LOOK_MODEL', 'gemini-3.8-flash')
    for i in range(3):
        try:
            r = post(f'https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent', ask, {'x-goog-api-key': os.environ['GEMINI_API_KEY']}, 40)
            return json.loads(r['candidates'][0]['content']['parts'][-1]['text'])
        except Exception as e: problem = e; time.sleep(2 * i)
    raise RuntimeError(f'could not look: {problem}')


def seen(data): return {'inline_data': {'mime_type': 'image/jpeg', 'data': base64.b64encode(data).decode()}}
def original(n): return seen(open(f'{DOCS}/art/{n}.jpg', 'rb').read())


def marks(n):
    """What the owner would know this Clayson by. It goes into the drawing order, and the drawing is checked for it afterwards."""
    keep = look([original(n), {'text': LIST}], {'keep': {'type': 'ARRAY', 'items': {'type': 'STRING'}}})['keep'][:9]
    return [k for k in keep if not re.search(r'\b(hooks?|prosthe\w*)\b', k, re.I)]      # a hook hand becomes an ordinary one, so it must never be asked for again


def must(keep): return ' THIS CHARACTER MUST KEEP, clearly visible and in the same place: ' + '; '.join(keep) + '.'


def alike(n, pic, what, keep, chain=False):
    small = io.BytesIO(); pic.convert('RGB').resize((1024, round(1024 * pic.height / pic.width))).save(small, 'JPEG', quality=90)
    words = CHECK.replace('@WHAT@', what).replace('@KEEP@', ' '.join(f'({i}) {k}' for i, k in enumerate(keep, 1)))
    if chain: words += ' chained: true only if the second picture shows both a cement block and an unbroken chain running from the neck all the way down to it.'
    say = lambda *a: {'type': 'STRING', 'enum': list(a)}
    try: said = look([original(n), seen(small.getvalue()), {'text': words}], {**{k: say('same', 'different') for k in PARTS}, 'kept': {'type': 'ARRAY', 'items': say('kept', 'missing', 'hidden')}, 'weapon': {'type': 'BOOLEAN'}, 'why': {'type': 'STRING'}, **({'chained': {'type': 'BOOLEAN'}} if chain else {})})
    except Exception as e: raise Unlike(e, pic)                       # the drawing was paid for, so this counts as a try too
    off, gone = [k for k in PARTS if said[k] == 'different'], [k for k, v in zip(keep, said['kept']) if v == 'missing']
    if chain and not said['chained']: raise Unlike(f"turned down: not chained to its block, different {off}, missing {gone}", pic)
    if said['weapon'] or set(off) - {'hair'} or len(said['kept']) != len(keep) or len(gone) + len(off) > 1 or said['kept'].count('hidden') > 3:
        raise Unlike(f"turned down: different {off}, missing {gone}, weapon {said['weapon']}, {said['why']}", pic)
    return said


def hell(n):
    keep = marks(n)
    pic = paint(HELL.replace('@POSE@', POSES[n % 3]) + must(keep), f'{DOCS}/art/{n}.jpg')
    alike(n, pic, 'burning in hell with empty hands', keep)
    return pic


# George 2026-12-31: "I like the middle row for the style of art, just remove the weapons"
LAKE = ("This exact claymation zombie puppet has been thrown in the haunted lake and is sinking. Keep the same character: same head, face, wounds, skin colour, clothes, backpack and worn gear, fully recognisable, shown full length from head to boots and centred in the picture. A mask it already wears stays on exactly as it is, and no other mask is added. "
        "REMOVE EVERY WEAPON AND TOOL: both hands are EMPTY and open, nothing on the shoulder or sticking out behind the back, nothing floating in the water, no shovel, axe, blade, syringe, saw, hammer, fork or handle anywhere. If a hand was a hook, it becomes an ordinary clay hand. "
        "Change the scene to deep underwater in a hand-made plasticine lake at night: dark murky green-teal water, pale moonlight rays from the rippling surface far above, a few clay bubbles, clay lake weed rising from the dim silty floor, silt drifting. The character is lit by the same dim green water light, with deep shadows. "
        "A thick rusty clay chain is wrapped around the character's neck like a heavy collar and runs straight down, taut, in front of the body to one big square grey cement block hanging at the bottom of the picture, clearly visible, dragging the character down. Hair, straps and torn cloth float upward, arms drift out loosely, feet hang in the water above the block and never touch it. "
        "The whole head, the chain and the whole cement block are inside the frame. Same detailed claymation look, spooky and stylised. No blood in the water, no text, no other characters.")


def under(n):
    keep = marks(n)
    pic = paint(LAKE + must(keep) + ' ' + INSIST.get(n, ''), f'{DOCS}/art/{n}.jpg')
    alike(n, pic, 'sinking in a dark green lake with empty hands, chained to a cement block', keep, chain=True)
    return pic


COLLAR = ("This clay character wears one thick rusty chain round its neck like a collar. Another chain will be hooked onto the front of that collar. "
          "Give the point where it hooks on: the middle of the lowest link at the front of the neck, on the chain itself, not on the chin, chest or clothes. x and y from 0 to 1000, x from the left edge, y from the top edge.")


def collar(fig, guess):
    """Where the chain hooks on, in the cut-out figure. The guess from the outline is used when the answer can't be right."""
    flat = Image.new('RGB', fig.size, (120, 120, 120)); flat.paste(fig, mask=fig.getchannel('A'))
    data = io.BytesIO(); flat.save(data, 'JPEG', quality=92)
    try:
        said = look([seen(data.getvalue()), {'text': COLLAR}], {k: {'type': 'INTEGER'} for k in 'xy'})
        x, y = said['x'] / 1000 * fig.width, said['y'] / 1000 * fig.height
        if fig.getpixel((round(x), round(y)))[3] > 128 and abs(x - guess[0]) + abs(y - guess[1]) < .3 * fig.height: return x, y
        print('collar: answer', said, 'is off the neck')
    except Exception as e: print(f'collar: {e}')
    return guess


def floats(n):
    """True when the floating figure is there, or when TRIES drawings of it were turned down and a person has to look."""
    try: tried = int(open(f'{DOCS}/lake/f{n}.tried').read().split()[0])
    except (OSError, ValueError, IndexError): tried = 0
    return os.path.exists(f'{DOCS}/lake/f{n}.webp') or tried >= TRIES


def adrift(n):
    """The floating figure for the lake in the game. Until it is there, the page shows the drowned picture in a round frame."""
    if floats(n): return
    note, pic = f'{DOCS}/lake/f{n}.tried', None
    try:
        try: import numpy, scipy  # noqa: F401
        except ImportError: subprocess.run([sys.executable, '-m', 'pip', 'install', '-q', 'numpy', 'scipy'], check=True)
        sys.path.insert(0, f'{ROOT}/site/tools'); import lake_float
        with tempfile.TemporaryDirectory() as d:
            keep = marks(n); lake_float.draw(d, n, must(keep) + ' ' + FLOAT.get(n, ''))
            fig, weapon = lake_float.parts(*lake_float.lift(Image.open(f'{d}/{n}.png')))
            whole = Image.new('RGB', (fig.width + 60, fig.height + 60), (255, 0, 255)); whole.paste(fig, (30, 30), fig)   # only the figure: the dropped weapon is not in its hands
            alike(n, whole, 'floating, drawn full length on plain magenta with empty hands', keep)
            lake_float.finish(d, n, (fig, weapon), collar(fig, lake_float.neck(fig)))
        for f in [note] + [f'{DOCS}/lake/f{n}.try{i}.jpg' for i in range(1, TRIES + 1)]:
            if os.path.exists(f): os.remove(f)
    except Exception as e:
        print(f'lake figure #{n}: {e}')
        if not isinstance(e, Unlike): return                    # nothing was turned down, so the next round simply tries again
        why = [w for w in (open(note).read().split('\n')[1:] if os.path.exists(note) else []) if w]
        bad = len(why) + 1
        if e.pic: e.pic.save(f'{DOCS}/lake/f{n}.try{bad}.jpg', quality=85)
        open(note, 'w').write('\n'.join([str(bad)] + why + [f'{bad}: {e}'.replace('\n', ' ')]))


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
    return {'name': name, 'description': text, 'image': f'{SITE}{kind}/{n}.jpg' + ('?v=0' if waiting else f'?v={AGAIN[kind, n]}' if (kind, n) in AGAIN else ''), 'external_url': SITE,
            'attributes': [{'trait_type': a, 'value': b} for a, b in pairs]}


def turned_down(kind, n):
    try: return int(open(f'{DOCS}/{kind}/{n}.fallback').read().split()[0])
    except (OSError, ValueError, IndexError): return 0


def make(kind, n):
    out = f'{DOCS}/{kind}/{n}'
    os.makedirs(os.path.dirname(out), exist_ok=True)
    try:
        {'hell': hell, 'under': under, 'grave': grave}[kind](n).resize((1024, 1024), 1).save(out + '.jpg', quality=88)
        for i in range(1, TRIES + 1):
            if os.path.exists(f'{out}.try{i}.jpg'): os.remove(f'{out}.try{i}.jpg')
        if os.path.exists(out + '.fallback'): os.remove(out + '.fallback')
        return True
    except Exception as e:
        bad = turned_down(kind, n) + isinstance(e, Unlike)
        print(f'{kind} #{n} not drawn yet: {e}' + (f'. {bad} turned down, so a person has to look at this one' if bad >= TRIES else ''))
        if not os.path.exists(out + '.jpg'):
            Image.open(f'{DOCS}/art/{n}.jpg').convert('RGB').save(out + '.jpg', quality=88); open(out + '.fallback', 'w').close()
        if os.path.exists(out + '.fallback'):
            why = open(out + '.fallback').read().split('\n')[1:]                     # keep each reason and drawing, for the person who has to look
            if isinstance(e, Unlike):
                why = [w for w in why if w] + [f'{bad}: {e}'.replace('\n', ' ')]
                if e.pic: e.pic.resize((1024, 1024), 1).save(f'{out}.try{bad}.jpg', quality=85)
            open(out + '.fallback', 'w').write('\n'.join([str(bad)] + why))


def nudge(ca, kind, n):
    """Ask OpenSea to look again once the site serves the finished picture."""
    key, mark = os.environ.get('OPENSEA_API_KEY'), f'/tmp/opensea-{kind}-{n}'
    mark += '-' + json.load(open(f'{DOCS}/{kind}/{n}.json'))['image'].partition('?')[2]     # a picture that got a new address is asked for again
    if not key or os.path.exists(mark + '.done'): return
    asked = mark + '.asked'                                  # one ask is sometimes lost: ask again every 10 minutes, 6 times at most, until OpenSea has a picture
    times = open(asked).read().split() if os.path.exists(asked) else [os.path.getmtime(mark)] if os.path.exists(mark) else []
    if times and time.time() - float(times[-1]) < 600: return
    chain = os.environ.get('OPENSEA_CHAIN', 'robinhood')
    at, head = f'https://api.opensea.io/api/v2/chain/{chain}/contract/{ca}/nfts/{n}', {'X-API-KEY': key, 'User-Agent': 'claysons-art'}
    try:
        if times:
            if len(times) > 5 or json.load(urllib.request.urlopen(urllib.request.Request(at, headers=head), timeout=20))['nft'].get('image_url'): return open(mark + '.done', 'w').close()
        q = urllib.request.Request(f'{SITE}{kind}/{n}.json?t={int(time.time())}', headers={'User-Agent': 'claysons-art'})
        if json.load(urllib.request.urlopen(q, timeout=15)) != json.load(open(f'{DOCS}/{kind}/{n}.json')): return
        print(f'OpenSea refresh {kind} #{n}:', urllib.request.urlopen(urllib.request.Request(at + '/refresh', b'', head, method='POST'), timeout=20).status)
        open(asked, 'a').write(f'{time.time()}\n')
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
            if not old and (kind, n) not in todo and turned_down(kind, n) < TRIES: todo.append((kind, n))
    if not seen: return
    with ThreadPoolExecutor(3) as pool: list(pool.map(lambda t: make(*t), todo[:AT_ONCE]))
    if len(todo) < AT_ONCE: [adrift(n) for n in [s[1] for s in seen if s[0] == 'under' and not floats(s[1])][:2]]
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

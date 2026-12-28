"""C1.5: fit a minted Platinum or Gold mask onto a Clayson's own art with Gemini's image model.

    python3 tools/fit_mask.py <clayson image> <mask image> <platinum|gold> <out.png> [--seed N]

The Clayson image is the token's current art. The mask image is the gift render (xmas-gifts/platinum-masks or gold-masks).
The key comes from GEMINI_API_KEY. Model: GEMINI_IMAGE_MODEL (default gemini-2.5-flash-image). Each render costs about 4 cents.

Fit rules (George 2026-12-21): the mask is worn on the face, turned with the head (Claysons face about 45 degrees right),
scaled to that Clayson's head, and nothing else about the Clayson changes: pose, body, hands, weapon, backpack, clothes,
hair, hats or crowns, background and lighting stay as they are.
"""
import base64, json, os, sys, urllib.request

MODEL = os.environ.get("GEMINI_IMAGE_MODEL", "gemini-2.5-flash-image")

PROMPT = """Edit the first image only. It is a claymation character called a Clayson.
Put the {finish} mask from the second image on the Clayson's face, as if it were sculpted and fitted onto this exact figure:
- The mask covers the face only, from brow to chin, and sits snugly on it, held by a thin dark strap that wraps around the head.
- Turn the mask with the head. The head faces about 45 degrees to the viewer's right, so the mask must too: a three-quarter view, with the mask's nose pointing the same way as the Clayson's nose, its far eye partly hidden, and the same tilt and perspective as the face it covers. Never show the mask facing straight at the viewer.
- The head keeps exactly its size and position. Scale the mask down to this face: it is no wider or taller than the face it covers (decorations such as rays, ears or a crown may stick out a little around it), and its edges line up with the sides of the face and the jaw. Keep the mask's own design (its shape, features, rays, ears, crown or horns) recognisable, in polished {metal} with a hand-sculpted clay finish and soft studio reflections that match the scene's lighting.
- Hair, ears, hats, hoods, bonnets and crowns stay where they are and go over or around the mask naturally. The mask's eye holes show solid black darkness.
- Change nothing else. Only the face area is edited: the background scene (every building, tree, wall, sky and prop behind the Clayson) stays exactly as it is in the first image, and so do the pose, body, hands, held items, backpack, clothes, framing, colours and lighting. Same square image size.
Do not include the gift box, tissue paper, chain, padlock or anything else from the second image except the mask."""

# George 2026-12-26 3:57 PM ("adjust this mask to fit the head slightly better, his face reveals a bit"): --fix edits an
# already published C1.5 picture (first image) so the mask covers the whole face, changing nothing else.
FIX_PROMPT = """Edit the first image only. It is a claymation character wearing a {finish} mask; the second image shows that mask on its own.
The mask does not fully cover the face: part of the character's real face (skin, an eye, a brow or a cheek) shows beside the mask.
Refit the mask so it covers the whole face, edge to edge, with no skin, eye, brow or cheek of the face visible beside it. Keep the mask's
design, metal finish, three-quarter angle and the direction it faces; you may move it and make it a little wider to cover the face.
Fill any uncovered face area with the mask itself. Change nothing else: head shape and colour, hair, horns, ears, strap, body, pose, hands,
held items, clothes, background, framing, colours and lighting stay exactly as they are. Same square image size. {note}"""

METAL = {"platinum": "bright silvery platinum", "gold": "warm polished gold"}


def part(path):
    ext = path.lower().rsplit(".", 1)[-1]
    mime = {"png": "image/png", "webp": "image/webp"}.get(ext, "image/jpeg")
    return {"inline_data": {"mime_type": mime, "data": base64.b64encode(open(path, "rb").read()).decode()}}


# Parts of a mask the renders tend to drop. Added to every render of that mask.
MASK_RULES = {
    "queen": "The mask's crown is part of the mask: the crown rises straight out of the top of the mask's forehead as one single solid piece, with no hair, flowers or gap between crown and mask.",
    "wailer": "This is the Wailer mask: a wailing king's face with an open crying mouth and a dripping beard, wearing a tall pointed crown. The crown and the face are one single solid piece with no gap or band between them, and the mask covers the whole face, with no skull or teeth showing.",
    "sun": "The sun mask keeps its pointed sun rays all the way around the face.",
    "jester": "The Jester mask includes its jester hat: a three-pointed jester cap with a round bell on the tip of each point, sculpted as one solid piece with the mask and in the same metal, sitting on top of the head.",
    "owl": "The owl mask is a full-face mask: it extends down past the mouth to the bottom of the chin, with the owl's chest feathers covering the lower face, so no lips, mouth or chin skin show below it.",
}


# Every mask: the wearer must be able to see out.
EYES = "The mask's eye holes are filled with solid, pure black darkness: no eyes, pupils, irises, whites or skin show through them, and the mask has no solid metal eyeballs or closed sculpted eyes. Masks whose design has lenses over the eyes (gas masks, plague doctors) keep their lenses, but the lenses are dark smoky black glass with no eye, pupil, white or skin visible behind them."


# George 2026-12-28 ("#31 keep the nail crowns & blood drip above mask"): renders dropped details around the mask.
KEEP = ("Every detail of the first image that is not the face itself stays exactly as it is: nails, spikes, wounds, stitches, "
        "blood, drips and splatter on the head, hats, crowns, hair, and everything the hands hold (knives, machetes and tools keep their blood). "
        "Blood or drips that ran down over the face keep running down over the mask.")


def mask_rule(mask):
    name = os.path.basename(mask).lower()
    return " ".join([r for k, r in MASK_RULES.items() if k in name] + [EYES, KEEP])


def fit(clayson, mask, finish, out, seed=13, key=None, fix=None, note=None):
    rule = mask_rule(mask)
    note = " ".join(x for x in (rule, note) if x) or None
    fix = " ".join(x for x in (rule, fix) if x) if fix is not None else None
    text = FIX_PROMPT.format(finish=finish.capitalize(), note=fix) if fix is not None else PROMPT.format(finish=finish.capitalize(), metal=METAL[finish]) + ("\n" + note if note else "")
    body = {"contents": [{"parts": [part(clayson), part(mask), {"text": text}]}],
            "generationConfig": {"responseModalities": ["IMAGE"], "seed": seed, "imageConfig": {"aspectRatio": "1:1"}}}
    req = urllib.request.Request(f"https://generativelanguage.googleapis.com/v1beta/models/{MODEL}:generateContent",
                                 data=json.dumps(body).encode(), headers={"Content-Type": "application/json", **({"x-goog-api-key": key} if key else {})})
    with urllib.request.urlopen(req, timeout=180) as r:
        res = json.load(r)
    for c in res.get("candidates", []):
        for p in c.get("content", {}).get("parts", []):
            d = p.get("inline_data") or p.get("inlineData")
            if d:
                open(out, "wb").write(base64.b64decode(d["data"]))
                return out
    raise RuntimeError("no image returned: " + json.dumps(res)[:400])


if __name__ == "__main__":
    a = sys.argv[1:]
    if len(a) < 4 or a[2] not in METAL:
        sys.exit(__doc__)
    seed = int(a[a.index("--seed") + 1]) if "--seed" in a else 13
    fix = a[a.index("--fix") + 1] if "--fix" in a else None
    note = a[a.index("--note") + 1] if "--note" in a else None
    print(fit(a[0], a[1], a[2], a[3], seed, os.environ.get("GEMINI_API_KEY"), fix, note))

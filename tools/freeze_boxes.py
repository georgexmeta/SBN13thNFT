"""Freeze the Xmas box counts: on-chain Claysons holder snapshot -> site/world/boxes-frozen.json (and docs/).

    python3 tools/freeze_boxes.py            # snapshot at the latest block, write the files, print the box totals
    python3 tools/freeze_boxes.py --dry      # same, but only prints (writes /tmp/boxes-frozen.json)

George 2026-12-20/22: counts lock to the holders at 11:55 PM Pacific on Dec 24. ownerOf for every token at ONE pinned
block. A Clayson held by the hard-staking vault is credited to its staker (vault.stakerOf), so the vault never holds boxes.
The public RPC rate-limits: batches of 10, backoff and retry on 429/errors, per-token retries for anything missing.
"""
import json, os, re, sys, time, urllib.request, urllib.error
from collections import Counter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RPC = os.environ.get("RPC", "https://rpc.mainnet.chain.robinhood.com")
CA = "0xebeea5e9b5483d53df59da10dd753ee5a33baa19"          # Claysons
OWNER_OF, STAKER_OF = "0x6352211e", "0xac86e186"            # ownerOf(uint256), stakerOf(uint256)
IDS = range(0, 1306)                                         # 1..1300 exist; 0 and 1301+ are checked and simply revert
BURN = {"0x0000000000000000000000000000000000000000", "0x000000000000000000000000000000000000dead"}
PER_BOX, MIN_HELD, PER_SPECIAL, BOX_CAP = 6, 6, 7, 130       # must match alloc() in site/world/page.html


def post(payload):
    req = urllib.request.Request(RPC, data=json.dumps(payload).encode(),
                                 headers={"Content-Type": "application/json", "User-Agent": "claysons-freeze/1.0"})
    err = None
    for attempt in range(12):
        try:
            return json.load(urllib.request.urlopen(req, timeout=45))
        except urllib.error.HTTPError as e:
            err = e; time.sleep(min(30, 2 * (attempt + 1)) if e.code == 429 else 3 * (attempt + 1))
        except Exception as e:
            err = e; time.sleep(3 * (attempt + 1))
    raise RuntimeError(f"RPC failed after retries: {err}")


def call(to, data, block, i):
    return {"jsonrpc": "2.0", "id": i, "method": "eth_call", "params": [{"to": to, "data": data}, block]}


def addr(r):
    return "0x" + r[-40:].lower() if r and len(r) >= 66 else None


def batch_calls(to, sel, ids, block):
    """{id: address or None (reverted)}; ids that never answer are retried one by one."""
    out, todo = {}, list(ids)
    for rnd in range(6):
        left = []
        for k in range(0, len(todo), 10):
            chunk = todo[k:k + 10]
            res = post([call(to, sel + format(t, "064x"), block, t) for t in chunk])
            if isinstance(res, dict): res = [res]
            got = {r.get("id"): r for r in res if isinstance(r, dict)}
            for t in chunk:
                r = got.get(t)
                if r is None: left.append(t)
                elif "result" in r: out[t] = addr(r["result"])
                elif "error" in r and ("revert" in json.dumps(r["error"]).lower() or "invalid token" in json.dumps(r["error"]).lower()):
                    out[t] = None                              # nonexistent token
                else: left.append(t)                           # rate limit or other error: try again
            time.sleep(0.25)
        if not left: return out
        todo = left; time.sleep(5 * (rnd + 1))
    raise RuntimeError(f"no answer for ids {todo[:20]}")


def vault_address():
    v = os.environ.get("VAULT", "").strip().lower()
    if v: return v
    m = re.search(r"VAULT_CA='(0x[0-9a-fA-F]{40})'", open(os.path.join(ROOT, "site/world/page.html")).read())
    return m.group(1).lower() if m else ""


def alloc(H):
    A = {w: [n // PER_BOX if n >= MIN_HELD else 0, n // PER_SPECIAL, n] for w, n in H.items()}
    A = {w: a for w, a in A.items() if a[0] or a[1]}
    tot = sum(a[0] + a[1] for a in A.values())
    while tot > BOX_CAP:
        w = sorted(A, key=lambda x: (-(A[x][0] + A[x][1]), -A[x][2], x))[0]
        if A[w][0] > 0: A[w][0] -= 1
        elif A[w][1] > 0: A[w][1] -= 1
        else: break
        tot -= 1
    # George 2026-12-24: PutThePixelOn gets every box it earns; George's own wallets give up the difference (bigger first, same type first)
    FULL = ["0xd84e69fa5a0975da11edc9a9721cf893f7784bc6"]
    GIVE = ["0xe7d8a2c008a24c9877447df0876af436ab217041", "0xc3d6a3f1e0a8b875287de4da44fe3af37a95dc58"]
    for f in FULL:
        a = A.get(f)
        if not a: continue
        want = [a[2] // PER_BOX if a[2] >= MIN_HELD else 0, a[2] // PER_SPECIAL]
        for k in (0, 1):
            while a[k] < want[k]:
                g = sorted([w for w in GIVE if w in A and A[w][0] + A[w][1] > 0], key=lambda w: (-A[w][k], -(A[w][0] + A[w][1])))
                if not g: print("WARNING: George's wallets can't cover", f); break
                d = A[g[0]]
                if d[k] > 0: d[k] -= 1
                else: d[1 - k] -= 1
                a[k] += 1
    return A


def main():
    dry = "--dry" in sys.argv
    t0 = time.time()
    block = post({"jsonrpc": "2.0", "id": 1, "method": "eth_blockNumber", "params": []})["result"]
    owners = batch_calls(CA, OWNER_OF, IDS, block)
    vault = vault_address()
    staked = [t for t, a in owners.items() if a and vault and a == vault]
    if staked:
        st = batch_calls(vault, STAKER_OF, staked, block)
        for t in staked:
            if st.get(t) and st[t] not in BURN: owners[t] = st[t]
    H = Counter(a for a in owners.values() if a and a not in BURN and a != vault)
    snap = {"block": int(block, 16), "at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), "holders": dict(sorted(H.items(), key=lambda x: -x[1]))}
    A = alloc(snap["holders"])
    n, s = sum(a[0] for a in A.values()), sum(a[1] for a in A.values())
    print(f"block {snap['block']}  tokens {sum(H.values())}  holders {len(H)}  staked-in-vault {len(staked)}  "
          f"boxes {n} Nightmare + {s} Special = {n + s} across {len(A)} wallets  ({time.time() - t0:.0f}s)")
    paths = ["/tmp/boxes-frozen.json"] if dry else [os.path.join(ROOT, "site/world/boxes-frozen.json"), os.path.join(ROOT, "docs/boxes-frozen.json")]
    for p in paths:
        with open(p, "w") as f: json.dump(snap, f, separators=(",", ":"))
    print("wrote", ", ".join(paths))


if __name__ == "__main__":
    main()

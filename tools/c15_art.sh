#!/usr/bin/env bash
# C1.5 art: for every C1.5 minted on <contract>, write its metadata to <dir>/<id>.json and render <dir>/<id>.png
# (the minted mask fitted onto that Clayson's art with tools/fit_mask.py). Renders that already exist are kept.
#   GEMINI_API_KEY=... tools/c15_art.sh <contract> <dir under docs, e.g. c15> 
# If a render fails, the Clayson's own art is used for now and the next run tries again.
set -euo pipefail
CA="$1"; SUB="$2"; DIR="docs/$SUB"
tools/drop_switch.sh || true
# Sent to Hell and Down the Lake pictures and info (does nothing until HELL_CA and LAKE_CA are in the live page).
if [[ "$SUB" == c15 ]]; then timeout 240 python3 tools/endgame_art.py || echo "endgame art: failed this round"; fi
# George 2026-12-23 ("NO LEAKS ANYWHERE"): test C1.5 pictures stay unpublished until the Christmas Day mint opens (12:15 AM Pacific).
if [[ "$SUB" == c15test && $(date -u +%s) -lt 1798186500 ]]; then echo "holding test C1.5 pictures until Christmas Day"; exit 0; fi
mkdir -p "$DIR"
# Scan from just before each contract was deployed: the public RPC refuses log scans that start at block 0 (Dec 25, 12:38 AM).
FROM=146230000; [[ "$SUB" == c15test ]] && FROM=144000000
# George 2026-12-27: masks traded on the mask shelf (contracts/ClaysonMaskSwap.sol, address SWAP_CA in the live page).
name=SWAP_CA; [[ "$SUB" == c15test ]] && name=TEST_SWAP_CA
SWAP=$(grep -o "[ ,]$name='0x[0-9a-fA-F]*'" docs/index.html | grep -o '0x[0-9a-fA-F]*' | head -1 || true)
pending(){ node tools/upgrades.js pending "$CA" "$FROM" --json "$DIR" --images "https://claysons.xyz/$SUB/" ${SWAP:+--swap "$SWAP"} > /tmp/c15-pending.csv; }
pending
rm -f /tmp/c15-swapped
tail -n +2 /tmp/c15-pending.csv | while IFS=, read -r c15 clayson rest; do
  gift="${rest##*,}"; finish=gold; [[ "$gift" == *platinum* ]] && finish=platinum
  minted="${rest%,*}"; minted="${minted##*,}"
  # <id>.mask holds the mask the published picture shows, once it isn't simply the one it was minted with.
  drawn="$minted"; [[ -s "$DIR/$c15.mask" ]] && drawn=$(cat "$DIR/$c15.mask")
  if [[ -s "$DIR/$c15.png" && "$gift" != "$drawn" ]]; then
    echo "C1.5 #$c15: mask traded, $drawn -> $gift"
    # A mask this C1.5 wore before gets its earlier picture back, so hand-picked refits survive a swap there and back.
    seen=$(grep -lx "$gift" "$DIR/old/$c15"-v*.mask 2>/dev/null | sort -V | tail -1 || true); new=$(mktemp)
    if [[ -n "$seen" ]]; then cp "${seen%.mask}.png" "$new"
    else python3 tools/fit_mask.py "docs/art/$clayson.jpg" "docs/img/gifts/$gift.webp" "$finish" "$new" --seed "$c15" </dev/null || { rm -f "$new"; continue; }; fi
    mkdir -p "$DIR/old"; n=1; while [[ -e "$DIR/old/$c15-v$n.png" ]]; do n=$((n+1)); done
    # keep the old picture; a new version number also gives the picture a new address, so OpenSea fetches it again
    cp "$DIR/$c15.png" "$DIR/old/$c15-v$n.png"
    [[ -e "$DIR/$c15.fallback" ]] || echo "$drawn" > "$DIR/old/$c15-v$n.mask"
    cat "$new" > "$DIR/$c15.png"; echo "$gift" > "$DIR/$c15.mask"; rm -f "$new" "$DIR/$c15.fallback"; touch /tmp/c15-swapped
    continue
  fi
  [[ -s "$DIR/$c15.png" && ! -e "$DIR/$c15.fallback" ]] && continue
  echo "C1.5 #$c15: Clayson #$clayson + $gift"
  if python3 tools/fit_mask.py "docs/art/$clayson.jpg" "docs/img/gifts/$gift.webp" "$finish" "$DIR/$c15.png" --seed "$c15" </dev/null; then
    rm -f "$DIR/$c15.fallback"
    if [[ "$gift" != "$minted" ]]; then echo "$gift" > "$DIR/$c15.mask"; fi
  else
    python3 -c "from PIL import Image; Image.open('docs/art/$clayson.jpg').save('$DIR/$c15.png')"; touch "$DIR/$c15.fallback"
  fi
done
# write the metadata again with the new picture addresses
if [[ -e /tmp/c15-swapped ]]; then pending; fi

# After a trade, OpenSea can keep showing the old mask: its re-read may land while an old copy of the JSON is still cached (C1.5 #74, Dec 28).
# So every 10 minutes, compare what OpenSea shows for each traded C1.5 with ours and ask again until they match. Needs OPENSEA_API_KEY.
if [[ "$SUB" == c15 && -n "${OPENSEA_API_KEY:-}" ]]; then
  os="${OPENSEA_API:-https://api.opensea.io}/api/v2/chain/${OPENSEA_CHAIN:-robinhood}/contract/$CA/nfts"
  desc(){ python3 -c 'import json,sys; j=json.load(sys.stdin); print((j.get("nft") or j).get("description") or "")' 2>/dev/null || true; }
  stamp=/tmp/c15-os-check; now=$(date +%s); last=$(cat "$stamp" 2>/dev/null || echo 0)
  if (( now - last >= 600 )); then
    echo "$now" > "$stamp"
    for f in "$DIR"/*.mask; do
      [[ -e "$f" ]] || continue
      id=$(basename "$f" .mask); want=$(desc < "$DIR/$id.json")
      shown=$(curl -s -m 15 -H "X-API-KEY: $OPENSEA_API_KEY" "$os/$id" | desc || true)
      # no answer from OpenSea, or already right: nothing to do
      [[ -z "$shown" || "$shown" == "$want" ]] && continue
      # only ask once the site itself serves the new details
      [[ "$(curl -s -m 15 "${SITE_URL:-https://claysons.xyz}/$SUB/$id.json" | desc)" == "$want" ]] || continue
      code=$(curl -s -m 15 -o /dev/null -w '%{http_code}' -X POST -H "X-API-KEY: $OPENSEA_API_KEY" "$os/$id/refresh" || true)
      echo "OpenSea still shows the old mask on C1.5 #$id, asked again: $code"
    done
  fi
fi

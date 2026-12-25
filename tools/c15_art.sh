#!/usr/bin/env bash
# C1.5 art: for every C1.5 minted on <contract>, write its metadata to <dir>/<id>.json and render <dir>/<id>.png
# (the minted mask fitted onto that Clayson's art with tools/fit_mask.py). Renders that already exist are kept.
#   GEMINI_API_KEY=... tools/c15_art.sh <contract> <dir under docs, e.g. c15> 
# If a render fails, the Clayson's own art is used for now and the next run tries again.
set -euo pipefail
CA="$1"; SUB="$2"; DIR="docs/$SUB"
tools/drop_switch.sh || true
# George 2026-12-23 ("NO LEAKS ANYWHERE"): test C1.5 pictures stay unpublished until the Christmas Day mint opens (12:15 AM Pacific).
if [[ "$SUB" == c15test && $(date -u +%s) -lt 1798186500 ]]; then echo "holding test C1.5 pictures until Christmas Day"; exit 0; fi
mkdir -p "$DIR"
# Scan from just before each contract was deployed: the public RPC refuses log scans that start at block 0 (Dec 25, 12:38 AM).
FROM=146230000; [[ "$SUB" == c15test ]] && FROM=144000000
node tools/upgrades.js pending "$CA" "$FROM" --json "$DIR" --images "https://claysons.xyz/$SUB/" > /tmp/c15-pending.csv
tail -n +2 /tmp/c15-pending.csv | while IFS=, read -r c15 clayson rest; do
  gift="${rest##*,}"; finish=gold; [[ "$gift" == *platinum* ]] && finish=platinum
  [[ -s "$DIR/$c15.png" && ! -e "$DIR/$c15.fallback" ]] && continue
  echo "C1.5 #$c15: Clayson #$clayson + $gift"
  if python3 tools/fit_mask.py "docs/art/$clayson.jpg" "docs/img/gifts/$gift.webp" "$finish" "$DIR/$c15.png" --seed "$c15"; then
    rm -f "$DIR/$c15.fallback"
  else
    python3 -c "from PIL import Image; Image.open('docs/art/$clayson.jpg').save('$DIR/$c15.png')"; touch "$DIR/$c15.fallback"
  fi
done

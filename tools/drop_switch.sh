#!/usr/bin/env bash
# George 2026-12-23/24 ("I don't want them revealed", "NO LEAKS ANYWHERE"). Run by the C1.5 art job every 10 minutes.
# 1. Gift pictures, films and posters wait outside the served docs/ folder, in drop-hold/, so claysons.xyz/img/gifts/... and
#    /media/gifts/... return 404 until the drop. They go back at 12:00 AM Pacific on Dec 25, 15 minutes before boxes open at
#    12:15 AM, so a late scheduled run or a slow Pages build can't leave holders opening boxes with no pictures.
#    Manual fallback: Actions > "C1.5 art" > Run workflow (or: git mv drop-hold/img/gifts docs/img/gifts; git mv drop-hold/media/gifts docs/media/gifts).
# 2. Until 12:15 AM Pacific on Dec 25 the Gift Boxes and C1.5 collection and box metadata show a neutral "Christmas Day" picture
#    (docs/drop/soon.jpg). The real files wait in docs/drop/real/ and come back at 12:15 AM, when minting opens.
# Both steps stage their changes for the job's publish step.
set -euo pipefail
NOW=$(date -u +%s)
ASSETS_AT=${ASSETS_AT:-1798185600}   # 2026-12-25 00:00 Pacific
DROP=${DROP_AT:-1798186500}          # 2026-12-25 00:15 Pacific
if [[ -d drop-hold && $NOW -ge $ASSETS_AT ]]; then
  for d in img/gifts media/gifts; do
    if [[ -d "drop-hold/$d" && ! -e "docs/$d" ]]; then git mv "drop-hold/$d" "docs/$d"; fi
  done
  echo "drop: gift pictures and films are back in docs/"
fi
if [[ -e docs/drop/HIDDEN && $NOW -ge $DROP ]]; then
  ( cd docs/drop/real && find . -type f ) | while read -r f; do cp "docs/drop/real/$f" "docs/$f"; git add "docs/$f"; done
  git rm -q docs/drop/HIDDEN
  echo "drop revealed: real box and C1.5 metadata restored"
fi

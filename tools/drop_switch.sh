#!/usr/bin/env bash
# George 2026-12-23 ("I don't want them revealed"): until the drop, the Gift Boxes and C1.5 collection and box metadata show a neutral
# "Christmas Day" picture (docs/drop/soon.jpg). The real files wait in docs/drop/real/. At 12:15 AM Pacific on Dec 25 (when minting opens)
# the C1.5 art job runs this, puts the real files back, and stages them for its publish step.
set -euo pipefail
DROP=${DROP_AT:-1798186500}
[[ -e docs/drop/HIDDEN && $(date -u +%s) -ge $DROP ]] || exit 0
( cd docs/drop/real && find . -type f ) | while read -r f; do cp "docs/drop/real/$f" "docs/$f"; git add "docs/$f"; done
git rm -q docs/drop/HIDDEN
echo "drop revealed: real box and C1.5 metadata restored"

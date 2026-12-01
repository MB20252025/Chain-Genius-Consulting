#!/usr/bin/env bash
# Reproduces the a1-calendar-v1 evaluation and its proof of non-interference. Run from the repository root with NODE_PATH holding xlsx.
# Step 1 rebuilds, in a temp folder, the engine that wrote the approved A1 outputs inventory-eval-v4-30d/60d.json: js/ at commit deff1c5
# (shadow version stage3c-p2-v4; before Fading Stage 1). The as-is runs then prove the wrapper reproduces those outputs byte for byte.
set -euo pipefail
D=applications/inventory-intelligence-engine/stage3-design/stage3c/phase2; A=$D/a1-calendar; E=$(mktemp -d /tmp/a1cal-engine-XXXX)
git archive deff1c5 applications/inventory-intelligence-engine/js | tar -x -C "$E"; ENG="$E/applications/inventory-intelligence-engine"
for lt in 30 60; do
  node $A/inventory-eval-calendar.js $lt --app "$ENG" --asis --out "$E/asis-$lt.json"
  cmp "$E/asis-$lt.json" "$D/inventory-eval-v4-${lt}d.json" && echo "as-is $lt d: byte-identical to the approved output"
  node $A/inventory-eval-calendar.js $lt --app "$ENG" --out "$A/inventory-eval-a1-calendar-v1-${lt}d.json"
done
python3 $A/compare-a1.py > $A/a1-calendar-v1-comparison.json
rm -rf "$E"

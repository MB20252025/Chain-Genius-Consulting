#!/usr/bin/env bash
# Month-length audit of the protected A1 replay tool tests/stage3c/inventory-eval.js (read only; never modified in the repository).
# Runs it twice in a THROWAWAY copy of a given app folder: as it is, and with DIM set to the calendar lengths of Nov - Oct
# ([30,31,31,28,31,30,31,30,31,31,30,31]); everything else identical. SYNTHETIC. Output: two JSON files in the given output folder.
# Usage: bash run-inventory-eval-calendar.sh <app folder (e.g. the pre-implementation copy)> <lead days> <output folder> [tool file name, default inventory-eval.js; also inventory-eval-scenarios.js]
set -euo pipefail
APP="$1"; LT="$2"; OUT="$3"; TOOL="${4:-inventory-eval.js}"; B="${TOOL%.js}"; T=$(mktemp -d /tmp/inveval-XXXX); cp -r "$APP"/js "$APP"/tests "$T"/ 2>/dev/null || true
mkdir -p "$T/app"; mv "$T/js" "$T/tests" "$T/app/"
grep -q "const DIM = \[30, 31, 30, 31, 31, 28, 31, 30, 31, 30, 31, 31\];" "$T/app/tests/stage3c/$TOOL"
node "$T/app/tests/stage3c/$TOOL" "$LT" > "$OUT/$B-asis-lt$LT.json"
sed -i "s/const DIM = \[30, 31, 30, 31, 31, 28, 31, 30, 31, 30, 31, 31\];/const DIM = [30, 31, 31, 28, 31, 30, 31, 30, 31, 31, 30, 31];/" "$T/app/tests/stage3c/$TOOL"
node "$T/app/tests/stage3c/$TOOL" "$LT" > "$OUT/$B-calendar-lt$LT.json"
rm -rf "$T"; echo "done $LT"

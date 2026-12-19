#!/usr/bin/env bash
# Run in the prepared working folder, outside the repository.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
mkdir -p frames
export SPP=6 SCALE=100 DEST=frames
if [[ -n "${BLENDKIT_DIR:-}" ]]; then export SPP=9 SCALE=90 RECESS=1; fi
node "$here/dress.mjs"
# Bound memory use and make it easy to rerender a single performance.
for cut in 0:156 156:334 334:459 459:516 516:568; do
  end=${cut#*:}
  for ((i=${cut%:*}; i<end; i+=36)); do
    stop=$((i + 36 < end ? i + 36 : end))
    heavy "${BLENDER:-blender}" -b -t 7 --factory-startup --disable-autoexec --python-exit-code 1 \
      -P "$here/render.py" -- "$i:$stop"
  done
done
bash "$here/encode.sh"

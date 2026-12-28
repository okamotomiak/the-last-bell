#!/bin/bash
# mac.sh <version>: on the Mac with the graphics card. Films the newest cloud/knight-footman and sends the ten contact sheets to the branch films/<version>, for whoever builds in the cloud.
# The single pictures stay here for the judges. Needs `npm run dev -- -p 4428` running in this checkout.
set -euo pipefail; cd "$(dirname "$0")/../.."; V=${1:?version, such as f5}; [[ $V =~ ^[a-z0-9-]+$ ]]; D=tools/kill-film; export PORT=${PORT:-4428}
[ -e "$D/$V" ] && { echo "$V is filmed already"; exit 1; }; git ls-remote --exit-code origin "refs/heads/films/$V" >/dev/null && { echo "films/$V is on GitHub already"; exit 1; }
[ -z "$(git status --porcelain)" ] || { echo "this checkout has changes of its own"; exit 1; }
git fetch -q origin cloud/knight-footman; git merge -q --ff-only origin/cloud/knight-footman; curl -sf -o /dev/null "localhost:$PORT" || { echo "no game on port $PORT"; exit 1; }; sleep 5
$(command -v heavy || true) node $D/film.mjs "$V"
# a branch of pictures alone, made beside this checkout, which stays as it is
export GIT_INDEX_FILE; GIT_INDEX_FILE=$(mktemp -u); git add -f "$D/$V/sheets"; T=$(git write-tree); rm -f "$GIT_INDEX_FILE"; unset GIT_INDEX_FILE
C=$(printf 'Film %s of %s, on the Mac\n' "$V" "$(git rev-parse --short HEAD)" | git commit-tree "$T"); git push -q origin "$C:refs/heads/films/$V"; echo "films/$V is on GitHub"

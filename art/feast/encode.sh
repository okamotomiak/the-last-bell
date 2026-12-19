#!/usr/bin/env bash
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
output="$here/../../public/campaign/kingsbell-feast.mp4"
for ((i=0; i<568; i++)); do
  name=$(printf 'frames/%04d.jpg' "$i")
  if [[ ! -s "$name" ]]; then echo "Missing $name" >&2; exit 1; fi
done
# Encode locally first. Do not ship voiced dialogue or update the tracked
# copy until every frame has encoded successfully.
heavy ffmpeg -nostdin -loglevel error -xerror -y -framerate 24 -i frames/%04d.jpg -frames:v 568 \
  -vf "scale=1920:1080:in_range=pc:out_range=tv:out_color_matrix=bt709,format=yuv420p" \
  -c:v libx264 -crf 20 -preset medium -threads 5 \
  -color_primaries bt709 -colorspace bt709 -color_trc bt709 -g 24 \
  -force_key_frames "expr:eq(n,156)+eq(n,334)+eq(n,459)+eq(n,516)" \
  -metadata title="The Last Bell | The feast at Kingsbell" \
  -metadata comment="$(cat "$here"/../../public/campaign/{PROPS,TABLEWARE,BLENDKIT}-CREDITS.txt)" \
  -an -movflags +faststart kingsbell-feast.mp4
cp kingsbell-feast.mp4 "$output"

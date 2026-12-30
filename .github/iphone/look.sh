#!/bin/bash
# look.sh <the app> <where the pictures go>: every tour, on the smallest and the largest iPhone here
set -u
APP="$1"; OUT="$2"; HERE="$(cd "$(dirname "$0")" && pwd)"
pick() { xcrun simctl list devices available -j | python3 -c "
import json,sys,re
d=[x for r,l in sorted(json.load(sys.stdin)['devices'].items()) if 'iOS' in r for x in l if re.search(sys.argv[1],x['name'])]
print(d[-1]['udid'] if d else '')" "$1"; }
BIG=$(pick 'iPhone .*Pro Max'); SMALL=$(pick 'iPhone (SE|[0-9]+e)'); [ -n "$SMALL" ] || SMALL=$(pick 'iPhone [0-9]+$')
bad=0
for size in big small; do
  ID=$BIG; [ $size = small ] && ID=$SMALL
  [ -n "$ID" ] || continue
  xcrun simctl boot "$ID"; xcrun simctl bootstatus "$ID" -b
  xcrun simctl status_bar "$ID" override --time 9:41 --batteryState charged --batteryLevel 100
  xcrun simctl install "$ID" "$APP" || { bad=1; continue; }
  mkdir -p "$OUT/$size"
  for tour in visitor trainee team chairman english; do
    ( cd "$OUT/$size" && maestro --device "$ID" test "$HERE/$tour.yaml" > "$tour.txt" 2>&1 ) || { bad=1; echo "$size $tour stopped"; tail -5 "$OUT/$size/$tour.txt"; xcrun simctl io "$ID" screenshot "$OUT/$size/$tour-stopped.png"; }
  done
  xcrun simctl spawn "$ID" log show --last 20m --predicate 'process CONTAINS "nbras" AND messageType >= 16' --style compact 2>/dev/null | tail -150 > "$OUT/$size/log.txt"
  xcrun simctl shutdown "$ID"
done
# lighter pictures
find "$OUT" -name '*.png' | while read -r f; do sips -s format jpeg -s formatOptions 70 -Z 1400 "$f" --out "${f%.png}.jpg" >/dev/null && rm "$f"; done
exit $bad

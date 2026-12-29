#!/usr/bin/env bash
# Moves the `latest` tag of both images to one commit's: production pulls `latest`, so this is the
# deploy (docs/deployment.md §3). It runs last in docker.yml, once both of the commit's images are
# pushed as `sha-<short sha>` and have started.
#
# - An older commit never replaces a newer one: each image's `latest` names the commit it was built
#   from, and the new one must come after it in the history, or be the same.
# - The API moves first, so a new app is never `latest` beside an older API.
#
# Usage: scripts/move-latest.sh <full commit sha>, in a checkout with the whole history.
set -euo pipefail

SHA=$1
API=ghcr.io/johnmathews/tracker-api
WEB=ghcr.io/johnmathews/tracker
LABEL=org.opencontainers.image.revision

# The commit an image's `latest` was built from. Every platform's image carries the same label.
live_commit() {
  docker buildx imagetools inspect "$1:latest" --format '{{json .Image}}' \
    | python3 -c 'import json, sys
images = json.load(sys.stdin).values()
(commit,) = {i["config"]["Labels"][sys.argv[1]] for i in images}
print(commit)' "$LABEL"
}

# Both are checked before either moves.
for image in "$API" "$WEB"; do
  live=$(live_commit "$image")
  [ -n "$live" ] || { echo "can't tell which commit $image:latest was built from" >&2; exit 1; }
  if git merge-base --is-ancestor "$live" "$SHA"; then
    echo "$image:latest is ${live::7}; ${SHA::7} is that commit or comes after it"
  elif git merge-base --is-ancestor "$SHA" "$live"; then
    echo "$image:latest is ${live::7}, newer than ${SHA::7}: nothing moves"
    exit 0
  else
    echo "$image:latest is ${live::7}, which is not in the history of ${SHA::7}" >&2
    exit 1
  fi
done

for image in "$API" "$WEB"; do
  docker buildx imagetools create -t "$image:latest" "$image:sha-${SHA::7}"
  echo "$image:latest is now ${SHA::7}"
done

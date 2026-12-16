#!/usr/bin/env bash
set -e

cd "$(dirname "$0")/.."

for dir in packages/*; do
  name=$(node -p "require('./$dir/package.json').name")
  tag=$(git describe --tags --abbrev=0 --match "$name@*" 2>/dev/null) || continue
  paths=("$dir")
  [ "$name" = @knip/mcp ] && paths+=(packages/docs/src/content/docs)
  commits=$(git log --no-merges --format='  * %s (%h)' "$tag..HEAD" -- "${paths[@]}")
  if [ -n "$commits" ]; then
    echo "$name (since $tag)"
    echo "$commits"
  fi
done

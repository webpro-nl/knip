#!/usr/bin/env bash
set -e

source "$(dirname "$0")/preflight.sh"

# Extra args passed to `pnpm release` (after `--`) are forwarded to every release-it invocation,
# e.g. `pnpm release -- --npm.stage --no-git.requireCleanWorkingDir`
EXTRA=("$@")

"$(dirname "$0")/changed-packages.sh"

# Running the release cycle twice to ensure a single clean commit with multiple tags will be pushed,
# with manual bump/skip ("Exit") for each package separately. Publish one-offs from package dir.

HEAD_BEFORE=$(git rev-parse HEAD)

# The first bumped package creates the release commit, the next ones amend it
set_commit_args() {
  COMMIT=()
  [ "$(git rev-parse HEAD)" = "$HEAD_BEFORE" ] || COMMIT=(--git.commitArgs=--amend "$@")
}

is_tagged() {
  git rev-parse --quiet --verify "refs/tags/$(node -p "const p = require('./packages/$1/package.json'); p.name + '@' + p.version")" > /dev/null
}

# Start with globster: knip depends on it, so its version has to be bumped before knip is published
set_commit_args
pnpm run --dir packages/globster release --only-version --no-git.changelog --no-git.tag --no-git.push "${COMMIT[@]}" "${EXTRA[@]}"

# Publish knip core package (amending the release commit with its commit message)
set_commit_args
pnpm run --dir packages/knip release --only-version --no-git.tag --no-git.push --no-github.release "${COMMIT[@]}" "${EXTRA[@]}"

# Bump and publish other packages
for dir in create-config language-server mcp-server vscode-knip; do
  set_commit_args --no-git.commitMessage --git.commitArgs=--no-edit
  pnpm run --dir "packages/$dir" release --only-version --no-git.changelog --no-git.tag --no-git.push "${COMMIT[@]}" "${EXTRA[@]}"
done

# Tag bumped packages (this is why we run the show twice: git-amend + git-tag is moving target but we want to keep it clean)
TAG=(--ci --no-git.changelog --no-increment --no-git.commit --no-git.push)
for dir in globster create-config language-server mcp-server; do
  is_tagged "$dir" || pnpm run --dir "packages/$dir" release "${TAG[@]}" --no-npm.publish "${EXTRA[@]}"
done
is_tagged vscode-knip || pnpm run --dir packages/vscode-knip release "${TAG[@]}" --no-hooks "${EXTRA[@]}"

# End with core knip package to push & release, or only push if knip was not bumped
PUSH=(--git.pushArgs=--follow-tags --git.pushArgs=--atomic)
if ! is_tagged knip; then
  pnpm run --dir packages/knip release --ci --no-increment --no-npm.publish --no-git.commit --no-hooks "${PUSH[@]}" "${EXTRA[@]}"
elif [ "$(git rev-parse HEAD)" != "$HEAD_BEFORE" ]; then
  git push --follow-tags --atomic
fi

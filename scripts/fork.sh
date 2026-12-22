#!/usr/bin/env bash
set -euo pipefail
src=muthuthangam2005/StoryFrameAI
dest=jerrish18/StoryFrameAI
[[ $(gh api user --jq .login) == jerrish18 ]] || { echo "Sign in to gh as jerrish18"; exit 1; }
if ! gh api "repos/$dest" --silent; then
  gh api -X POST "repos/$src/forks" -F default_branch_only=false --silent
fi
for i in {1..30}; do
  if [[ $(gh api "repos/$dest" --jq 'select(.fork and .visibility=="public") | .parent.full_name') == "$src" ]]; then
    git push "https://github.com/$dest.git" HEAD:refs/heads/storyframe-audit
    echo "https://github.com/$dest/tree/storyframe-audit"
    exit 0
  fi
  sleep 2
done
echo "Could not verify public fork" >&2
exit 1

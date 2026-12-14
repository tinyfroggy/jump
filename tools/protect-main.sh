#!/bin/sh
# Turn on GitHub's real branch rules for this repository (owner only; needs `gh auth login`).
#   main      PRs only for everyone: 1 approval, the `local-check` status green (posted by
#             tools/merge-pr.mjs after npm run check) on a branch up to date with main (so it was tested with everything already merged), no force-push, no deletion.
#             The owner (repository admin) may merge their own PR without an approval,
#             but cannot push to main directly either.
#   original  read-only archive: no pushes, no force-push, no deletion.
# Rulesets need a public repository (this one is) or GitHub Pro. .githooks/ is the extra guard.
# Safe to run again.
set -eu
repo=${1:-$(gh repo view --json nameWithOwner --jq .nameWithOwner)}

apply() { # name, json
  id=$(gh api "repos/$repo/rulesets" --jq ".[] | select(.name == \"$1\") | .id" 2>/dev/null) || {
    echo "GitHub refused: rulesets need GitHub Pro for a private repository (or a public one)." >&2
    echo "Nothing changed. The git hooks and tools/merge-pr.mjs keep working meanwhile." >&2
    exit 1
  }
  if [ -n "$id" ]; then
    printf '%s' "$2" | gh api -X PUT "repos/$repo/rulesets/$id" --input - >/dev/null && echo "updated: $1"
  else
    printf '%s' "$2" | gh api -X POST "repos/$repo/rulesets" --input - >/dev/null && echo "created: $1"
  fi
}

apply "main: pull requests only" '{
  "name": "main: pull requests only",
  "target": "branch",
  "enforcement": "active",
  "conditions": { "ref_name": { "include": ["refs/heads/main"], "exclude": [] } },
  "bypass_actors": [ { "actor_id": 5, "actor_type": "RepositoryRole", "bypass_mode": "pull_request" } ],
  "rules": [
    { "type": "deletion" },
    { "type": "non_fast_forward" },
    { "type": "pull_request", "parameters": {
        "required_approving_review_count": 1,
        "dismiss_stale_reviews_on_push": true,
        "require_code_owner_review": false,
        "require_last_push_approval": false,
        "required_review_thread_resolution": true } },
    { "type": "required_status_checks", "parameters": {
        "strict_required_status_checks_policy": true,
        "required_status_checks": [ { "context": "local-check" } ] } }
  ]
}'

apply "original: read-only archive" '{
  "name": "original: read-only archive",
  "target": "branch",
  "enforcement": "active",
  "conditions": { "ref_name": { "include": ["refs/heads/original"], "exclude": [] } },
  "rules": [ { "type": "deletion" }, { "type": "non_fast_forward" }, { "type": "update" } ]
}'

gh api -X PATCH "repos/$repo" -F delete_branch_on_merge=true >/dev/null && echo "merged PR branches are deleted automatically"

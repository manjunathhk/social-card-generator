#!/usr/bin/env bash
# Run from the deployment root. A fixed project name lets Compose replace
# the same service even though each candidate has its own configuration.
set -euo pipefail
candidate=${1:?}
exec 9>.deploy.lock
flock -w 120 9

compose() {
  local dir=$1
  shift
  docker compose -p social-card-production --env-file "$dir/deploy.env" -f "$dir/compose.yml" "$@"
}

docker network inspect local-network >/dev/null
compose "$candidate" pull
if compose "$candidate" up -d --wait --wait-timeout 120; then
  ln -s "$candidate" "$candidate.next"
  mv -Tf "$candidate.next" current
  exit 0
fi

if [[ -L current ]]; then
  echo 'Deployment failed. Restoring previous configuration.' >&2
  compose current up -d --wait --wait-timeout 120 --force-recreate
else
  echo 'First deployment failed. Removing unhealthy service.' >&2
  compose "$candidate" down
fi
exit 1

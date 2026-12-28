#!/usr/bin/env bash
# Exercise both sides of the transfer locally. Only Compose config uses Docker.
set -euo pipefail
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
export HOME=$work
export VPS_HOST=test VPS_PORT=22 VPS_USER=test VPS_SSH_KEY=test VPS_KNOWN_HOSTS=test
export IMAGE=example/sandbox VERSION=1.0.0 DOMAIN=cards.example.org
export CARD_AUTHOR='Ada Lovelace #1'
ssh() {
  [[ $* == *StrictHostKeyChecking=yes* ]]
  bash -c "${!#}"
}
docker() {
  echo "$*" >> "$HOME/log"
  if [[ $1 == network ]]; then return 0; fi
  command docker "${@:1:7}" config --format json > "$HOME/config" || exit 1
  jq -e '.name == "apps" and .services["social-card-studio"].container_name == "social-card-studio"' "$HOME/config" >/dev/null || exit 1
  if [[ $8 == up && $7 != current/* && ${FAIL:-} == yes ]]; then return 1; fi
  return 0
}
export -f ssh docker

root=$HOME/social-card-generator
if FAIL=yes bash deploy/send.sh; then exit 1; fi
grep -q ' down$' "$HOME/log"
[[ ! -L $root/current ]]
bash deploy/send.sh
jq -e '.services["social-card-studio"] | .image == "example/sandbox:1.0.0" and
  .environment.CARD_AUTHOR == env.CARD_AUTHOR and (.ports == null) and
  .labels.service == "social-card-studio" and
  (.networks | has("local-network")) and
  (.labels["traefik.http.routers.social-card.rule"] | contains(env.DOMAIN))' "$HOME/config"
previous=$(readlink "$root/current")
export VERSION=1.0.1 CARD_AUTHOR=Grace
if FAIL=yes bash deploy/send.sh; then exit 1; fi
[[ $(readlink "$root/current") == "$previous" ]]
grep -q 'current/compose.yml up .*--force-recreate' "$HOME/log"
jq -e '.services["social-card-studio"].image == "example/sandbox:1.0.0" and .services["social-card-studio"].environment.CARD_AUTHOR == "Ada Lovelace #1"' "$HOME/config"
bash deploy/send.sh
[[ $(readlink "$root/current") != "$previous" ]]
jq -e '.services["social-card-studio"].image == "example/sandbox:1.0.1"' "$HOME/config"

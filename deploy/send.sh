#!/usr/bin/env bash
set -euo pipefail
umask 077
: "${VPS_HOST:?}" "${VPS_USER:?}" "${VPS_SSH_KEY:?}" "${VPS_KNOWN_HOSTS:?}"
[[ $DOMAIN =~ ^[a-zA-Z0-9.-]+$ && $IMAGE =~ ^[a-z0-9._/-]+$ ]]
stage=$(mktemp -d)
trap 'rm -rf "$stage"' EXIT
printf '%s\n' "$VPS_SSH_KEY" > "$stage/key"
printf '%s\n' "$VPS_KNOWN_HOSTS" > "$stage/hosts"
printf 'DEPLOY_IMAGE=%s:%s\nDEPLOY_DOMAIN=%s\n' "$IMAGE" "$VERSION" "$DOMAIN" > "$stage/deploy.env"

for name in CARD_AUTHOR CARD_AVATAR_URL CARD_WEBSITE CARD_SERIES CARD_FOOTER_MARK CARD_ISSUE_LABEL CARD_LINKEDIN CARD_TWITTER CARD_CREDIT; do
  value=${!name:-}
  if [[ $value == *$'\n'* || $value == *$'\r'* ]]; then
    echo "$name must be a single line" >&2
    exit 1
  fi
  printf '%s=%s\n' "$name" "$value"
done > "$stage/branding.env"

tar -czf - -C deploy compose.yml apply.sh -C "$stage" deploy.env branding.env |
  ssh -i "$stage/key" -p "$VPS_PORT" -o BatchMode=yes -o IdentitiesOnly=yes \
    -o StrictHostKeyChecking=yes -o UserKnownHostsFile="$stage/hosts" \
    -o ConnectTimeout=20 -- "$VPS_USER@$VPS_HOST" '
      set -eu
      umask 077
      mkdir -p ~/social-card-generator
      cd ~/social-card-generator
      candidate=$(mktemp -d release.XXXXXXXX)
      tar -xzf - -C "$candidate"
      bash "$candidate/apply.sh" "$candidate"
    '

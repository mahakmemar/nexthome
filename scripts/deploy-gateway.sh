#!/usr/bin/env bash
set -euo pipefail
# Installed outside releases by an administrator; the Actions key cannot replace it.
if [[ ! "${SSH_ORIGINAL_COMMAND:-}" =~ ^(upload|activate)\ ([a-f0-9]{40})$ ]]; then
  echo "Only NextHome upload/activate commands are permitted" >&2
  exit 1
fi
action="${BASH_REMATCH[1]}"
revision="${BASH_REMATCH[2]}"
deploy_dir=/home/ec2-user/nexthome
if [[ "$action" == upload ]]; then
  release="$deploy_dir/releases/$revision"
  mkdir -p "$release"
  tar --no-same-owner -xf - -C "$release"
else
  exec bash "$deploy_dir/activate.sh" "$deploy_dir" "$revision"
fi

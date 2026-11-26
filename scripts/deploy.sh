#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
: "${DEPLOY_SSH_TARGET:=ec2-user@35.166.67.174}"
: "${DEPLOY_REMOTE_DIR:=/home/ec2-user/nexthome}"
: "${DEPLOY_SSH_KEY:?Set DEPLOY_SSH_KEY to a private key file}"
: "${DEPLOY_KNOWN_HOSTS:?Set DEPLOY_KNOWN_HOSTS to a verified known_hosts file}"
[[ "$DEPLOY_REMOTE_DIR" =~ ^/[a-zA-Z0-9/_-]+$ ]] || exit 1
ssh_args=(-F /dev/null -i "$DEPLOY_SSH_KEY" -o BatchMode=yes -o StrictHostKeyChecking=yes -o "UserKnownHostsFile=$DEPLOY_KNOWN_HOSTS")
revision="$(git rev-parse HEAD)"
git diff --quiet && git diff --cached --quiet || { echo "Commit changes before deployment" >&2; exit 1; }
git archive HEAD | ssh "${ssh_args[@]}" "$DEPLOY_SSH_TARGET" "upload $revision"
ssh "${ssh_args[@]}" "$DEPLOY_SSH_TARGET" "activate $revision"

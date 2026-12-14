#!/usr/bin/env bash
set -euo pipefail
deploy_dir="$1"
revision="$2"
exec 9>"$deploy_dir/deploy.lock"
flock 9
release="$deploy_dir/releases/$revision"
test -s "$deploy_dir/.env.tunnel"
test -s "$deploy_dir/.env.production"
ln -sfn "$deploy_dir/.env.tunnel" "$release/.env.tunnel"
ln -sfn "$deploy_dir/.env.production" "$release/.env.production"
export DEPLOY_REVISION="$revision"
cd "$release"
docker compose -p nexthome config --quiet
# A revision's image can also be prepared before activation. Reuse it on retries.
if ! docker image inspect "nexthome:$revision" >/dev/null 2>&1; then
  docker compose -p nexthome build app
fi
previous="$(readlink "$deploy_dir/current" || true)"
# Back up the persistent database before applying this release's migrations.
if [[ -n "$previous" ]]; then
  mkdir -p "$deploy_dir/backups"
  docker compose -p nexthome exec -T app node -e \
    "require('better-sqlite3')('/app/data/app.db').backup('/app/data/pre-deploy.db').then(()=>{})"
  docker compose -p nexthome cp app:/app/data/pre-deploy.db "$deploy_dir/backups/$revision.db"
  chmod 600 "$deploy_dir/backups/$revision.db"
fi
if ! docker compose -p nexthome up -d --wait --wait-timeout 420; then
  docker compose -p nexthome logs --tail 80 app || true
  if [[ -n "$previous" && "$previous" != "$release" ]]; then
    cd "$previous"
    export DEPLOY_REVISION="$(basename "$previous")"
    docker compose -p nexthome up -d --no-build --wait --wait-timeout 420
  fi
  exit 1
fi
ln -sfn "$release" "$deploy_dir/current"
printf 'Deployed NextHome %s\n' "$revision"
docker compose -p nexthome ps

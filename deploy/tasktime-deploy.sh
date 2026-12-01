#!/bin/sh
# Deploys one commit of the public Tasktime repo to the VPS.
# Installed as /usr/local/bin/tasktime-deploy and run as the SSH forced command for the
# GitHub Actions deploy key, so that key can do nothing except call this with a commit SHA.
#
#   ssh -i deploy_key root@VPS <40-char commit sha>
#
# Only client/, server/ and package.json come from git. compose.yaml, Dockerfile, the Nginx
# config and .env secrets stay on the server. Only the api and web containers are rebuilt;
# the database keeps running. If the new containers aren't healthy, the previous code is restored.
set -eu

REPO="varuntejreddy03/suntek-tasktime"
APP_DIR="/var/www/flymeds-site"
SHA="${SSH_ORIGINAL_COMMAND:-${1:-}}"

case "$SHA" in
  *[!0-9a-f]* | "") echo "usage: tasktime-deploy <40-char commit sha>" >&2; exit 2 ;;
esac
[ "${#SHA}" -eq 40 ] || { echo "commit sha must be 40 hex characters" >&2; exit 2; }

exec 9>/var/lock/tasktime-deploy.lock
flock -w 600 9 || { echo "another deploy is still running" >&2; exit 1; }

cd "$APP_DIR"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

echo "==> Downloading $REPO@$SHA"
curl -fsSL --retry 3 "https://codeload.github.com/$REPO/tar.gz/$SHA" | tar -xz -C "$work" --strip-components=1
[ -f "$work/client/package.json" ] && [ -f "$work/server/package.json" ] || { echo "archive is missing client/ or server/" >&2; exit 1; }

echo "==> Keeping the current code for rollback"
rm -rf .previous && mkdir .previous
cp -a client server package.json .previous/

swap_in() { # $1 = source dir holding client/, server/, package.json
  rsync -a --delete --exclude node_modules --exclude dist "$1/client/" client/
  rsync -a --delete --exclude node_modules --exclude dist "$1/server/" server/
  cp "$1/package.json" package.json
}

swap_in "$work"
echo "==> Building and starting api + web"
if docker compose up -d --build --wait --wait-timeout 300 api web; then
  echo "$SHA" > .deployed-sha
  docker image prune -f >/dev/null
  echo "==> Deployed $SHA"
else
  echo "!! New containers are unhealthy, rolling back" >&2
  docker compose logs --tail 40 api >&2 || true
  swap_in .previous
  docker compose up -d --build --wait --wait-timeout 300 api web
  echo "!! Rolled back to $(cat .deployed-sha 2>/dev/null || echo 'the previous code')" >&2
  exit 1
fi

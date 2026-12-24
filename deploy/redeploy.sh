#!/bin/sh
# Pull, build and redeploy Wrap Anything on ms65537-box.
#   studio (dist/)        -> served by wrap-anything.service, tailnet only (Serve :8447)
#   viewer (dist-viewer/) -> public site "wrap" on public-host-box (subvps-3), served at /wrap/ by the pubsites stack
# Only the viewer's files are replaced; its on/off switch stays with the pubsites dashboard. Serve/Funnel config is untouched.
set -eu
cd "$(dirname "$0")/.."
SHARE_BASE=${SHARE_BASE:-https://public-host-box.tail779d6c.ts.net/wrap/}
SITE=/home/SubVPS/data/subvps-3/root/srv/public/site/wrap
git pull --ff-only
npm ci
VITE_SHARE_BASE="$SHARE_BASE" npm run build
npm run build:viewer
cmp -s deploy/wrap-anything.service /etc/systemd/system/wrap-anything.service \
  || echo "note: the installed systemd unit differs from deploy/wrap-anything.service; see the README to update it"
sudo systemctl restart wrap-anything
systemctl is-active wrap-anything
if [ -d "$SITE" ]; then
  sudo rsync -a --delete dist-viewer/ "$SITE/"
  sudo chown -R root:root "$SITE" && sudo chmod -R a+rX,go-w "$SITE"
  echo "viewer updated in $SITE"
fi

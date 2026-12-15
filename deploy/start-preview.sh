#!/usr/bin/env bash
# Temporary HTTPS preview that needs no shared Nginx changes.
set -euo pipefail
ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd -P)"
[[ "$ROOT" == /home/ubuntu/genarch && "$(cat "$ROOT/.genarch-owned")" == GenArch ]] || exit 1
if docker inspect genarch-preview >/dev/null 2>&1; then
  [[ "$(docker inspect --format '{{index .Config.Labels "com.genarch.project"}}' genarch-preview)" == genarch ]] || exit 1
  docker start genarch-preview >/dev/null
else
  docker run -d --name genarch-preview --label com.genarch.project=genarch --restart unless-stopped --network container:genarch-web --user "$(id -u):$(id -g)" --cap-drop ALL --security-opt no-new-privileges --read-only --memory 128m --cpus .25 --pids-limit 64 -v /usr/local/bin/cloudflared:/usr/bin/cloudflared:ro --entrypoint /usr/bin/cloudflared node:22-alpine tunnel --no-autoupdate --protocol http2 --metrics 127.0.0.1:20249 --url http://127.0.0.1:4325 >/dev/null
fi
docker logs --tail 20 genarch-preview 2>&1 | tee "$ROOT/logs/preview-start.log"

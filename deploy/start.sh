#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd -P)"
[[ "$ROOT" == /home/ubuntu/genarch ]] || { echo 'Expected /home/ubuntu/genarch'; exit 1; }
[[ "$(cat "$ROOT/.genarch-owned")" == GenArch ]] || exit 1
mkdir -p "$ROOT/logs" "$ROOT/cache/npm" "$ROOT/releases" "$ROOT/acme" "$ROOT/tls" "$ROOT/data" "$ROOT/secrets"
start_owned() {
  local name="$1"; shift
  if docker inspect "$name" >/dev/null 2>&1; then
    [[ "$(docker inspect --format '{{index .Config.Labels "com.genarch.project"}}' "$name")" == genarch ]] || { echo "Refusing to touch unrelated container $name"; exit 1; }
    docker start "$name"
  else
    docker run -d --name "$name" --label com.genarch.project=genarch --restart unless-stopped --user "$(id -u):$(id -g)" --cap-drop ALL --security-opt no-new-privileges --read-only --tmpfs /tmp:rw,noexec,nosuid,size=256m "$@"
  fi
}
start_owned genarch-web --cpus .5 --memory 512m --pids-limit 96 -p 127.0.0.1:4326:4325 -v "$ROOT:/workspace:ro" -v "$ROOT/data:/workspace/data:rw" -v "$ROOT/secrets:/workspace/secrets:ro" --tmpfs /workspace/keys:rw,noexec,nosuid,size=1m --tmpfs /workspace/tls:rw,noexec,nosuid,size=1m --tmpfs /workspace/source:rw,noexec,nosuid,size=1m -e GENARCH_ROOT=/workspace -e HOST=0.0.0.0 -e PORT=4325 node:22-alpine node /workspace/deploy/static-server.mjs
start_owned genarch-publisher --cpus 1 --memory 1536m --pids-limit 192 -v "$ROOT:/workspace:rw" --tmpfs /workspace/secrets:rw,noexec,nosuid,size=1m --tmpfs /workspace/data:rw,noexec,nosuid,size=1m -v "$ROOT/deploy:/workspace/deploy:ro" --tmpfs /workspace/keys:rw,noexec,nosuid,size=1m --tmpfs /workspace/tls:rw,noexec,nosuid,size=1m --tmpfs /workspace/source:rw,noexec,nosuid,size=1m -e GENARCH_ROOT=/workspace node:22-alpine node /workspace/deploy/publisher.mjs
echo 'GenArch containers started. Shared Nginx configuration was not modified.'

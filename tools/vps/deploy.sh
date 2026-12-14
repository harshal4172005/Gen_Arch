#!/usr/bin/env bash
# Build here, copy to the VPS, restart. Run from the repo root on your PC (Git Bash):
#   bash tools/vps/deploy.sh            build + deploy the site and server (live data is never touched)
#   bash tools/vps/deploy.sh --seed     also copy studio/ and web/public/studio to the VPS (first deploy only:
#                                       it would overwrite what the admin saved there)
#   bash tools/vps/deploy.sh --env      also copy the secrets from web/.env to /etc/genarch.env
set -euo pipefail
HOST="${VPS_HOST:?Set VPS_HOST to your GenArch SSH destination}"
APP=/opt/genarch
cd "$(dirname "$0")/../.."
SEED=0; ENV=0
for a in "$@"; do [ "$a" = --seed ] && SEED=1; [ "$a" = --env ] && ENV=1; done

(cd web && npm run build && npm run build:server)

if [ "$ENV" = 1 ]; then
  # only the keys the server needs; values are never printed
  grep -E '^(ADMIN_PASSWORD|ADMIN_SECRET|DATABASE_URL|S3_[A-Z_]+|IMAGES_PUBLIC_URL|AI_IMAGE_KEY|AI_IMAGE_MODEL|LEADS_WEBHOOK_URL|LEADS_SECRET)=' web/.env \
    | ssh "$HOST" 'cat > /etc/genarch.env && chown root:genarch /etc/genarch.env && chmod 640 /etc/genarch.env'
  echo "Secrets copied."
fi

echo "Copying site and server..."
tar -C web -cf - dist dist-server | ssh "$HOST" "set -e; cd $APP/web; rm -rf dist dist-server; tar -xf -; chown -R genarch:genarch dist dist-server"

if [ "$SEED" = 1 ]; then
  echo "Seeding live data..."
  tar -cf - studio web/public/studio | ssh "$HOST" "set -e; cd $APP; tar -xf - ; chown -R genarch:genarch studio web/public"
fi

ssh "$HOST" "systemctl restart genarch-studio; sleep 2; systemctl is-active genarch-studio; curl -s -o /dev/null -w 'health %{http_code}\n' http://127.0.0.1:4010/healthz"

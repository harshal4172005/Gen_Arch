#!/usr/bin/env bash
# Run only after explicit approval of the listed shared gateway/renewal entries.
set -euo pipefail
[[ "${1:-}" == --approved-genarch-entries ]] || { echo 'Explicit approval of shared GenArch entries is required.'; exit 1; }
ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd -P)"
[[ "$ROOT" == /home/ubuntu/genarch && "$(cat "$ROOT/.genarch-owned")" == GenArch ]] || exit 1
ENTRY=/etc/nginx/sites-enabled/genarch
for f in "$ENTRY" /etc/systemd/system/genarch-renew.service /etc/systemd/system/genarch-renew.timer; do
  if [[ -e "$f" || -L "$f" ]]; then [[ "$(readlink -f "$f")" == "$ROOT/"* ]] || { echo "Refusing to replace an existing unrelated entry: $f"; exit 1; }; fi
done
sudo nginx -t
# Record the other site configurations without copying or modifying their contents.
sudo find /etc/nginx/sites-enabled -maxdepth 1 ! -name genarch \( -type f -o -type l \) -exec sha256sum {} + | sort > "$ROOT/logs/other-sites-before.sha256"
cp "$ROOT/deploy/nginx-http.conf" "$ROOT/deploy/nginx-active.conf"
if [[ ! -L "$ENTRY" ]]; then sudo ln -s "$ROOT/deploy/nginx-active.conf" "$ENTRY"; fi
if ! sudo nginx -t; then sudo unlink "$ENTRY"; exit 1; fi
sudo nginx -s reload
sudo certbot certonly --webroot --webroot-path "$ROOT/acme" --cert-name genarch -d genarch.140.245.195.222.sslip.io --config-dir "$ROOT/tls/config" --work-dir "$ROOT/tls/work" --logs-dir "$ROOT/logs/letsencrypt" --non-interactive --agree-tos --register-unsafely-without-email --preferred-challenges http
cp "$ROOT/deploy/nginx-https.conf" "$ROOT/deploy/nginx-active.conf"
if ! sudo nginx -t; then cp "$ROOT/deploy/nginx-http.conf" "$ROOT/deploy/nginx-active.conf"; exit 1; fi
sudo nginx -s reload
for unit in genarch-renew.service genarch-renew.timer; do if [[ ! -L "/etc/systemd/system/$unit" ]]; then sudo ln -s "$ROOT/deploy/$unit" "/etc/systemd/system/$unit"; fi; done
sudo systemctl daemon-reload
sudo systemctl enable --now genarch-renew.timer
sudo find /etc/nginx/sites-enabled -maxdepth 1 ! -name genarch \( -type f -o -type l \) -exec sha256sum {} + | sort > "$ROOT/logs/other-sites-after.sha256"
diff "$ROOT/logs/other-sites-before.sha256" "$ROOT/logs/other-sites-after.sha256"
echo 'GenArch HTTPS activated. Other site configuration hashes are unchanged.'

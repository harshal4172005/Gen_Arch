# GenArch Oracle operations

## Isolation

All project files are under `/home/ubuntu/genarch`: `source` for the Git working copy, `releases/<sha>` for tested builds, `current` as the active relative symlink, `deploy` for bootstrap configuration, `keys` for the repository-scoped Git deploy key, `tls` for this site's certificates, and `logs`/`cache` for operational files. The only allowed shared-system entries, if explicitly approved, are the new GenArch Nginx entry, new GenArch certificate-renewal unit links and the timer enable link. No existing project or Nginx site configuration should be edited.

Two project-labelled Docker containers provide the static host and CI publisher. They have CPU/memory/PID limits, no Docker socket, no extra capabilities and no privileged mode. Starting them does not restart other containers. The host exposes the static application only on loopback port 4326. Nginx provides the public HTTPS route at `genarch.140.245.195.222.sslip.io`, using the same free DNS pattern as Prism.

## Source and releases

The repository is `harshal4172005/Gen_Arch`. Normal development: edit locally, run checks, commit and push to `main`. GitHub Actions runs `GenArch checks`. Every three minutes, the publisher checks the most recent completed push run; it only deploys if that run succeeded. It downloads the exact SHA, installs/builds inside the GenArch container, reruns unit checks and atomically replaces the `current` symlink. Failed updates leave the active build intact. This is eventual delivery, not instant synchronization of unsaved edits.

The server working copy is separate from immutable releases. For server-side development, edit `/home/ubuntu/genarch/source`, commit and push there, then `git pull --ff-only` locally before more local work. Never edit `current` directly. A repository-scoped deploy key can authorize server pushes without copying a personal GitHub token. Keys and TLS material must never enter Git, image build contexts or CI logs.

Initial activation and changes to infrastructure scripts are manual and reviewed. The frontend publisher does not have host administration access and cannot reload Nginx or modify existing sites. Updating `deploy/static-server.mjs` requires a deliberate restart of `genarch-web`; normal frontend releases require no process restart.

## Health and rollback

- `https://genarch.140.245.195.222.sslip.io/healthz` reports readiness and the release revision.
- `/home/ubuntu/genarch/deployment-state.json` reports publisher status. Build details are in `logs/<sha>.log`.
- `docker logs --tail 50 genarch-web` and `docker logs --tail 50 genarch-publisher` inspect only this project.
- To roll back, verify an existing release's `web/dist/index.html`, then atomically replace `current` with a relative `releases/<sha>` symlink. Pause only `genarch-publisher` first so it does not immediately redeploy. Do not stop other project containers.
- Certificate renewal uses only `tls/config`, `tls/work` and `logs/letsencrypt`; the dedicated timer checks daily and gracefully reloads Nginx only after a renewed certificate passes configuration validation.

The static server rejects mutating requests and private dot paths, applies camera/self-origin policy, blocks inherited admin/API routes, and serves a local-storage privacy notice. There is no production AI backend yet. Any provider integration needs its own server authorization, limits, secrets and privacy design before uploads are enabled.

The free sslip.io address depends on a third-party DNS service and is suitable for the current test deployment. Use an owned domain for a commercial launch. A temporary Cloudflare quick tunnel is a fallback only and does not provide a stable deployment address.

The direct room-design backend is integrated into the web host. Private configuration is in `secrets/backend.json`; jobs/results use `data/generation`. Only that data directory is writable by the web container; private configuration is read-only. The build publisher has no access to generation data or secrets. The original database/API/admin routes remain disabled. Use the current service setup guide for the single Gemini-key integration.

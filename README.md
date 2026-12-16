# GenArch

GenArch Interior Studio is the main product at `/`, built on the preserved original photo editor with GenArch branding, catalogue editing, quick previews and a persisted light/dark choice. New work lives in `/development`: guided capture/chat at `/development/capture` and floor plans/3D at `/development/architecture`. The older `/redesign` and `/architecture` addresses remain compatible.

Test the hosted app: **https://genarch.140.245.195.222.sslip.io/**. The HTTPS address supports phone camera access after permission is granted.

## Run locally

```sh
cd web
npm ci
npm run dev
```

Open the Vite URL, normally http://localhost:5173/. No account, database or paid API key is required for these local workflows.

## Photo room studio

- Upload JPG, PNG or WebP photos, or use guided camera capture with manual and automatic modes.
- Plain-language prompts suggest a doorway view, another corner and a focus area. Capture checks brightness, image detail, movement and changed viewpoints; it does not identify objects or prove complete coverage.
- Choose a main image, mark areas, set a room/style brief and describe changes in chat.
- Save complete design requests with the exact photos, marked regions and settings. Export portable project JSON or provider-ready request JSON.
- Projects and photos are stored locally in IndexedDB, with multiple projects, import and autosave. Clearing site data removes them; export backups.
- Dedicated layouts serve phones, portrait/landscape tablets and desktop. Guided capture stops the camera when closed, when reviewing shots or when the tab is hidden.

**AI image generation is not connected.** The brief assistant is a deterministic preparation workflow. It never claims to produce a redesigned image. Your own image-editing provider will be connected through a server endpoint later; no API-key field or credential storage is exposed in the frontend. No room photos or prompts are uploaded by this release.

Mobile camera access requires HTTPS, camera permission and a supported browser. If the camera is unavailable or blocked, uploads remain available. Browser tests use synthetic video, not a physical phone camera.

## Floor plans and 3D

The supplied residential drawing is reconstructed into 21 concept spaces, 48 procedural furniture objects and shared walls with openings. Edit materials, furniture, room corners, scale and openings; inspect cutaway/full-wall/walkthrough views and export JSON, SVG, GLB, PNG and room schedules. New drawings require calibrated tracing. Automatic floor-plan recognition and construction/BIM certification are not implemented. See [architecture notes](docs/ARCHITECTURE-STUDIO.md).

## Build and verify

```sh
cd web
npm run test:redesign
npm run test:architecture
npm run test:credentials
npm run test:server
npm run build
npm run test:browser
```

Browser acceptance tests require Google Chrome and exercise desktop, phone and tablet layouts, annotations, chat requests, persistence, import/export and synthetic camera capture. They verify that photos/prompts are not sent to a server. The inherited catalogue round-trip test has a separate known preview-field normalization failure.

## Hosting and delivery

The isolated Oracle deployment lives at `/home/ubuntu/genarch`. A static Node server exposes only built assets; inherited admin/API endpoints are disabled. Container restart policies and an automated CI-gated publisher keep the workspace available independently of a local terminal. Source and release configuration stay within the GenArch directory. Dedicated Nginx routing and certificate-renewal links need the owner's scoped permission because they are shared-system entries.

Pushes to GitHub `main` run `GenArch checks`. The server polls successful runs and builds/publishes a release atomically; a failed build keeps the current release. See [deployment operations](docs/GENARCH-DEPLOYMENT.md). The inherited manual `Deploy to VPS` workflow is unrelated; do not use it for this deployment.

The previous photo interior studio remains at `/living` in local development. Its cloud/AI/backend services are not enabled on the new static deployment. Configure only your own credentials for future services. See [credits](CREDITS.md) and [brand assets](brand/README.md).

See [GenArch service configuration](docs/GENARCH-SERVICE-SETUP.md) for provider and backend settings. Paid generation remains disabled until the GenArch backend and credentials have been configured and validated.

The main editor now includes the direct room-design backend. Only one Gemini API key and model access are required for this path; PostgreSQL/object storage are not required. See [current generation setup](docs/GENARCH-SERVICE-SETUP.md). The Development Lab is password-protected and hidden from main navigation.

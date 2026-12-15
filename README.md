# GenArch

GenArch is a local-first architectural workspace with a real, editable 3D model. The default project reconstructs the supplied residential plan into 21 spaces, 48 procedural furniture objects, and shared walls with door/window openings.

## Start

```sh
cd web
npm ci
npm run dev
```

Open the Vite URL (normally http://localhost:5173/). The architecture workspace is at `/` and `/architecture`. No account, API key, database or paid service is needed for it. The previous photo interior studio remains at `/living`; its cloud and AI functions need your own configuration.

## Use the product

- Orbit and zoom the 3D model; select a space or furniture item. Switch between cutaway, full walls, walkthrough and editable 2D plan.
- Change floor finishes, room names, wall dimensions and design presets. Add, move, resize, rotate or duplicate furniture; undo/redo changes.
- Compare the source image, calibrate a known distance, trace new rooms, edit their corners and place door/window openings. New PNG/JPEG/WebP plans use this guided manual workflow.
- Save multiple projects on this device. Export/import project JSON as a backup, export a vector SVG plan, GLB model, PNG view or CSV room schedule.

Projects are saved in this browser's IndexedDB. Clearing site data removes them; export JSON backups. Private browsing may not retain storage. Walkthrough uses WASD/arrows after focusing the 3D canvas; dragging changes the view. Mobile devices can use 2D editing if WebGL is unavailable.

## Build and serve

```sh
cd web
npm run build
npm run build:server
node dist-server/server.mjs
```

The bundled server listens at http://127.0.0.1:4010. For the architecture workspace alone, the Vite `dist` output can also be hosted statically with an SPA fallback. HTTPS is required for offline support outside localhost. Reload after a new service-worker version has installed to use the latest release.

## Validation

```sh
cd web
npm run test:architecture
npm run test:credentials
npm run build
npm audit
```

Architecture checks cover geometry, shared walls, scale, self-intersections, overlaps, project validation, sample containment, import isolation and escaped vector exports. The inherited catalogue round-trip test has a separate known preview-field normalization failure.

## Scope and deployment

This release is a working concept-design product foundation. The supplied drawing was reconstructed manually using its labelled dimensions; arbitrary images are not automatically recognized by AI. Dimensions, circulation, furnishings and allowances need professional review. It is not a structural, building-code, BIM or permit drawing system. Floor rates are illustrative INR assumptions, not quotations.

There are no inherited sign-in IDs or built-in owner credentials. Cloud authentication, payments, collaboration and AI services remain unconfigured. Use only your own secrets in ignored environment files; never put server keys in Vite client variables. See [architecture notes](docs/ARCHITECTURE-STUDIO.md), [project notes](docs/PROJECT-NOTES.md), and [credits](CREDITS.md). Configure inherited deployment tooling for your own infrastructure before using it.

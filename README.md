# GenArch

GenArch is an AI interior design studio built with React, TypeScript and Vite, with a Node.js backend and PostgreSQL catalogue.

## Run locally

```sh
cd web
npm ci
npm run dev
```

The visitor app runs at `http://localhost:5173`; the admin panel is at `/admin`.

To explore the product before setting up accounts, add `VITE_UI_PREVIEW=1` to `web/.env.local` and restart or rebuild. On localhost this opens the sample-room editor directly, with room navigation and photo upload. Preview mode does not sign in a user, grant API access, upload photos to the backend or sync leads. Other hostnames still require authentication.

## Build

```sh
cd web
npm run build
npm run build:server
```

AI generation, Google sign-in, persistence and image storage require your own environment settings. Keep credentials in `web/.env`; environment files are excluded from Git. Set `VITE_SITE_URL` to your GenArch deployment URL when publishing.

Copy `web/.env.example` to `web/.env` and fill it with your own settings. There are no built-in Google client IDs or super-admin accounts. Set `GOOGLE_CLIENT_ID` and `VITE_GOOGLE_CLIENT_ID` to your own OAuth client ID, `SUPER_ADMINS` to your owner emails, and `STAFF_SESSION_SECRET` to a new random secret. Until configured, Google sign-in stays disabled and its SDK is not loaded.

## Project structure

- `web/`: visitor app, admin panel, API and server.
- `studio/`: catalogue, room data and source assets.
- `tests/`: existing automated checks.
- `tools/`: catalogue utilities and deployment scripts.
- `brand/`: brand assets.

The UI, app icons, design exports and share text use GenArch branding. Migration `web/db/migrations/021_brand_genarch.sql` renames an existing master workspace without changing its ID.

## Deployment and inherited setup

Deployment is manual until GenArch has its own server and secrets. The inherited deployment workflow and utilities still describe the original infrastructure; configure these before using them. Configure your own contact details before launch.

Additional technical notes are in [docs/PROJECT-NOTES.md](docs/PROJECT-NOTES.md). Example domains in these notes must be replaced with your own deployment settings. See [CREDITS.md](CREDITS.md) for bundled asset and dependency licences.

## Validation

`npm run build` passed after the GenArch rebrand. The inherited catalogue round-trip test currently fails on preview-field normalization; see the existing tests before changing catalogue persistence.

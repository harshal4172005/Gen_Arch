# GenArch service configuration

The main public interior editor runs locally in the customer's browser. Recolouring/catalogue previews and editing are distinct from AI-generated images. The public deployment currently serves static assets and rejects inherited API/admin routes. Connecting paid generation requires deploying and validating the GenArch backend; pasting an API key into the browser does not enable it.

## First image provider

The existing `web/db/providers/nano.mjs` adapter reads `GEMINI_KEY`, and the tagging/segmentation modules use the same environment variable. This is the simplest existing integration to validate first using the owner's Google AI project. `NANO_MODEL` selects its image model. Check provider availability and run a real test when configuring it; no paid calls have been made during development. Other inherited provider adapters should remain off until deliberately configured and tested.

## Backend dependencies

- `DATABASE_URL`: a GenArch-owned PostgreSQL connection for the existing database/job workflow.
- `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `IMAGES_PUBLIC_URL`: GenArch-owned object storage for uploaded images and generated results if using the existing storage adapter.
- `STAFF_SESSION_SECRET`, `STAFF_PEPPER`, `ROOM_TOKEN_SECRET`: fresh server-side secrets when enabling sessions and protected room access. Never reuse inherited values.
- Optional Google sign-in: `GOOGLE_CLIENT_ID` and `VITE_GOOGLE_CLIENT_ID` from the same GenArch OAuth application; configure the exact production origin and own owner emails in `SUPER_ADMINS`.

Keep `VITE_ENABLE_CLOUD` blank during public on-device editing. Only enable it after GenArch's backend, authentication, upload validation, storage and generation tests are complete. Never put provider/storage secret keys in `VITE_` variables. Google client IDs are public identifiers; provider keys are not.

The owner should enter credentials privately in the server's GenArch-only secret configuration, outside the Git checkout. Do not paste secrets into chat, place them in GitHub source, print them in logs, or reuse any credential from the original project. The next backend release must validate authorization, quotas, uploads, job retries/cancellation and result persistence before public AI generation is enabled.

# Approved GenArch customer experience

The public app opens on Home. It uses the existing folded-G SVG, architectural room imagery, graphite/ivory surfaces, violet actions and an editorial heading style. There is no sign-in gate. Private development routes remain independently protected on the server.

## Working customer flow

1. **Home:** a real loading state with the brand mark, a room-photo hero, Redesign my room and Try a sample room. Recent projects are read from this browser; first-time visitors get guidance rather than invented project data.
2. **Capture/upload:** accept up to three JPG/PNG/HEIC files (HEIC decoding depends on browser support). Explain camera permission, offer guided manual/auto capture and upload fallback. Basic frame-quality checks measure brightness/detail/movement, not object recognition, measured geometry or complete room coverage. Camera tracks stop during review, when hidden and on close. The selected photo opens first; other photos become separate editable room views. AI currently designs from the selected view, not a reconstructed multi-view model.
3. **Studio:** original masked material editing remains available. Create AI design opens a photo-first workbench with a written brief, style choices, keep preferences and explicit provider consent. Keep preferences guide the model; they do not guarantee that geometry is locked. A missing provider key disables generation while local tools keep working.
4. **Result:** show the real returned image, Before/After when the matching original reference is available, intentional refinement, download and Save to project. Refinement uses the previous real output as its image reference. A failed refinement retains the previous result. Job IDs are stored per room so reopening recovers a pending/completed job without issuing another paid call. No fake percentages or automatic paid retries.
5. **Projects:** IndexedDB stores the original source photo, displayed preview/result and editing state. Save, rename, reopen, delete with confirmation, image download and device file sharing work without an account. Share image uses the device share sheet when supported and a download fallback otherwise. No fake cloud links are generated.

## Settings

Appearance lives only inside Settings, with System / Light / Dark. Explicit choices persist; System responds to OS theme changes. Settings displays the public AI readiness endpoint without exposing key values. Privacy copy distinguishes local projects from temporary server results. Browser Back/Forward supports the customer screens.

Projects are local to this browser and are not encrypted cloud backups. Clearing site data deletes them. Save or download useful results before the server's 24-hour expiry. Until a project is explicitly saved, its in-memory uploaded photos are not guaranteed to survive a page reload.

## Tomorrow's connection work

**Real AI:** follow [GENARCH-SERVICE-SETUP.md](GENARCH-SERVICE-SETUP.md). The direct generation backend already exists. Supply the owner's own Gemini key, confirm the chosen image model is available in that account, and explicitly enable the paid service. Test one real design deliberately; provider permissions and actual output quality cannot be verified by mocked tests.

**Accounts:** the approved Sign in / Create account screens are implemented under Settings → account options. Their Google, email and password controls are deliberately inactive and do not accept/store credentials. The real identity provider/backend integration, Google OAuth setup, email delivery/verification, password recovery and account-to-project cloud sync still need implementation and configuration. Adding a Google client ID alone does not enable secure password authentication or sync. Keep local access working while completing that integration. Never store passwords in browser storage or put provider secrets in frontend variables.

The older inherited database/auth routes stay disabled. None of the new customer flows depend on old credentials.

## Verification

- `node tests/customer-browser.mjs`: complete local project and photo flows at 390/820/1440 widths; System appearance changes; account controls inactive; real browser Back/Forward; synthetic guided camera and track cleanup.
- `node tests/editor-browser.mjs`: five responsive widths; theme persistence; complete catalogue/material choice; AI and upload entry; no horizontal overflow; lab still locked.
- `node tests/backend-browser.mjs`: actual canvas transport into a mock provider, consent gating, result recovery without duplicate generation, intentional refinement and local archiving of the returned result.
- Existing backend, architectural, capture and service-worker/lock regression suites remain in GitHub CI.

These software tests use synthetic camera input and a mock AI provider. Actual phone camera behaviour and real model output should also be checked on the owner's devices and account before a customer rollout.

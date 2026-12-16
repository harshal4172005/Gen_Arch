# GenArch product direction

The public product now opens on the approved Home experience at `/`, followed by guided capture/upload, the preserved material editor, the AI design workbench, local projects and Settings. See [CUSTOMER-EXPERIENCE.md](CUSTOMER-EXPERIENCE.md) for current behaviour, verification and the exact remaining account-integration work. Appearance controls belong only in Settings. All branding and identities belong to GenArch. The old source in Downloads is reference material only; do not restore its credentials, infrastructure, branding or owner accounts.

`/development` is the private development hub. Experimental capture/chat preparation is at `/development/capture` (with `/redesign` retained as a compatible route). Floor plans and 3D are at `/development/architecture` (with `/architecture` retained). These stay absent from customer navigation and server-protected. The public capture flow reuses the reviewed camera component without exposing the experimental lab routes.

Public local editing grants no staff identity or protected API access. Inherited API/admin routes remain disabled. New direct AI generation has its own server-side credential configuration. Keep the current live release until the candidate's CI checks pass.

Next: configure the owner's Gemini account using [GENARCH-SERVICE-SETUP.md](GENARCH-SERVICE-SETUP.md) and verify one real design deliberately. Account screens are prepared, but real Google/email/password identity and cloud sync still need implementation and setup; do not claim that a client ID alone enables them. Ask for service choices and configuration readiness, never keys pasted into chat. Never display or commit any keys. Server changes are limited to the GenArch directory and the already-approved GenArch routing/renewal entries. Leave other projects untouched.

The owner requested overnight continuation after their usage reset. No task-creation scheduler is available in this session, so no automatic continuation has been scheduled. Do not claim one exists.

Update: the direct generation backend is implemented and the lab is server-password-protected. The current setup guide supersedes the earlier database-backed setup plan. Real model/account validation awaits the owner’s key. Do not re-enable inherited admin/API routes to use this new integration.

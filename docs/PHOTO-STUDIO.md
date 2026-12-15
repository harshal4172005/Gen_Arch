# Photo room studio

The default entry is `/redesign`. `model.ts` defines projects, embedded raster photos, normalized edit regions, conversations and immutable request snapshots. Versioned project import rejects remote URLs, invalid geometry/references, unsupported request states and oversized collections. `providerPayload` creates an explicit future integration contract; it does not call a provider.

`capture.ts` downsizes images locally to a 1600-pixel long edge. Guided capture samples 80x60 frames every 300 ms, checks luminance/detail/motion, requires 1.8 seconds of stability in auto mode and rejects an unchanged viewpoint after capture. These are heuristics, not semantic room detection or reliable physical pose estimation. Mirrored scenes, blank walls, low light and large exposure changes can affect acceptance; manual capture and upload are always available. The guided flow suggests three views but allows review/use of a single image.

`CameraCapture.tsx` requests video only after the user opens capture. It never requests audio. Tracks are stopped on close, review, camera changes, hidden tabs and unmount, including late permission resolutions. Captured photos are reviewed before adding them to the project.

`storage.ts` uses the separate `genarch-photo-studio` IndexedDB database. Autosave is debounced and project switching saves the prior document first. Export/import is a full local backup. Device quota failures are surfaced persistently. There is no cloud account, cross-device synchronization or inference queue.

The chat is a local brief assistant. Each submitted request snapshots the primary/reference photos, annotations, style and preservation instructions. No generated result or price/measurement estimate is fabricated. Deleting a photo also removes requests that depend on it, with an explicit notification. The next integration should add a server-side provider adapter, validation, generation costs/limits, explicit upload consent, job progress, retry/cancel, result history and controlled image editing. Never ship provider secrets in Vite variables or store them in the browser.

Layouts use a desktop workspace, tablet split panes with a navigation drawer, and phone photo/brief/chat tabs. Modal focus is trapped with Escape support, controls have accessible names, reduced-motion preferences are respected, and touch fields avoid iOS input zoom. Automated browser tests exercise multiple dimensions but do not replace actual iOS/Safari and physical-camera acceptance testing.

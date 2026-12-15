import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
const require = createRequire(new URL("../web/package.json", import.meta.url));
const { buildSync } = require("esbuild");
const out = buildSync({
  stdin: {
    contents: "export * from './model'; export * from './capture';",
    resolveDir: fileURLToPath(new URL("../web/src/redesign/", import.meta.url)),
  },
  bundle: true,
  platform: "node",
  format: "esm",
  write: false,
});
const M = await import(
  "data:text/javascript;base64," +
    Buffer.from(out.outputFiles[0].text).toString("base64")
);
let count = 0;
const check = (f) => {
  f();
  count++;
};
const blank = M.newProject();
check(() => assert.deepEqual(M.validateProject(blank), blank));
check(() => assert.throws(() => M.makeRequest(blank, "New sofa"), /photo/));
const photo = {
  id: "photo-1",
  name: "room.jpg",
  src: "data:image/jpeg;base64,/9j/AA==",
  width: 100,
  height: 80,
  source: "upload",
  capturedAt: M.now(),
};
const p = { ...blank, photos: [photo], primaryPhotoId: photo.id };
check(() => assert.deepEqual(M.readProject(JSON.stringify(p)), p));
check(() => assert.throws(() => M.readProject("{broken"), /valid project/));
check(() => assert.throws(() => M.readProject("x".repeat(30000001)), /30 MB/));
check(() =>
  assert.throws(
    () =>
      M.validateProject({
        ...p,
        photos: [{ ...photo, src: "https://example.org/track.png" }],
      }),
    /raster/,
  ),
);
check(() =>
  assert.throws(
    () => M.validateProject({ ...p, photos: [photo, photo] }),
    /photo/,
  ),
);
check(() =>
  assert.throws(
    () => M.validateProject({ ...p, primaryPhotoId: "missing" }),
    /primary/,
  ),
);
check(() =>
  assert.throws(
    () => M.validateProject({ ...p, photos: [{ ...photo, width: Infinity }] }),
    /photo/,
  ),
);
check(() =>
  assert.throws(
    () =>
      M.validateProject({
        ...p,
        zones: [
          {
            id: "zone",
            photoId: photo.id,
            label: "Floor",
            x: 0.8,
            y: 0.2,
            width: 0.5,
            height: 0.2,
          },
        ],
      }),
    /area/,
  ),
);
check(() => assert.throws(() => M.makeRequest(p, " "), /Describe/));
check(() => assert.throws(() => M.makeRequest(p, "x".repeat(2001)), /2,000/));
const r = M.makeRequest(p, "Keep the windows and add warm lighting.");
const withRequest = {
  ...p,
  requests: [r],
  messages: [
    ...p.messages,
    { id: M.id(), role: "user", text: r.prompt, at: M.now(), requestId: r.id },
  ],
};
check(() => assert.deepEqual(M.validateProject(withRequest), withRequest));
check(() => {
  p.brief.style = "Changed later";
  assert.notEqual(r.brief.style, p.brief.style);
});
check(() => {
  const payload = M.providerPayload(withRequest, r);
  assert.equal(payload.status, "awaiting-provider");
  assert.equal(payload.images[0].dataUrl, photo.src);
  assert.equal(payload.primaryPhotoId, photo.id);
  assert.equal(payload.instructions.user, r.prompt);
});
check(() =>
  assert.throws(() => M.providerPayload({ ...p, photos: [] }, r), /reference/),
);
check(() => {
  const removed = M.removePhoto(withRequest, photo.id);
  assert.equal(removed.photos.length, 0);
  assert.equal(removed.requests.length, 0);
  assert.equal(removed.primaryPhotoId, null);
  assert.ok(!removed.messages.some((m) => m.requestId === r.id));
  M.validateProject(removed);
});
check(() =>
  assert.throws(
    () =>
      M.validateProject({ ...p, requests: [{ ...r, status: "generated" }] }),
    /brief/,
  ),
);
check(() =>
  assert.throws(() => M.validateProject({ ...p, requests: [r, r] }), /brief/),
);
check(() =>
  assert.throws(
    () =>
      M.validateProject({
        ...p,
        messages: [
          {
            id: "bad",
            role: "assistant",
            text: "made up",
            at: M.now(),
            requestId: "missing",
          },
        ],
      }),
    /conversation/,
  ),
);
const frame = (type) => {
  const a = new Uint8ClampedArray(80 * 60 * 4);
  for (let y = 0; y < 60; y++)
    for (let x = 0; x < 80; x++) {
      const i = (y * 80 + x) * 4,
        v =
          type === "dark"
            ? 3
            : type === "bright"
              ? 254
              : type === "flat"
                ? 120
                : (Math.floor(x / 5) + Math.floor(y / 5)) % 2
                  ? 190
                  : 65;
      a[i] = a[i + 1] = a[i + 2] = v;
      a[i + 3] = 255;
    }
  return a;
};
check(() => assert.equal(M.inspectFrame(frame("dark"), 80, 60).ready, false));
check(() =>
  assert.match(M.inspectFrame(frame("bright"), 80, 60).hint, /bright/),
);
check(() =>
  assert.equal(
    M.inspectFrame(frame("flat"), 80, 60, new Array(80 * 60).fill(120)).ready,
    false,
  ),
);
const first = M.inspectFrame(frame("detailed"), 80, 60);
check(() =>
  assert.equal(
    M.inspectFrame(frame("detailed"), 80, 60, first.signature).ready,
    true,
  ),
);
check(() =>
  assert.equal(
    M.inspectFrame(frame("detailed"), 80, 60, new Array(80 * 60).fill(0)).ready,
    false,
  ),
);
check(() =>
  assert.equal(M.frameDifference(first.signature, first.signature), 0),
);
check(() =>
  assert.ok(
    M.frameDifference(first.signature, new Array(80 * 60).fill(0)) > 14,
  ),
);
console.log(
  `photo redesign: ${count} checks passed (project isolation, request snapshots, image references, region validation, camera quality and cleanup).`,
);

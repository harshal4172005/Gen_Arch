import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
const require = createRequire(new URL("../web/package.json", import.meta.url));
const { buildSync } = require("esbuild");
const result = buildSync({
  stdin: {
    contents:
      "export * from './model'; export * from './sample'; export * from './drawing'; export * from './storage';",
    resolveDir: fileURLToPath(
      new URL("../web/src/architecture/", import.meta.url),
    ),
  },
  bundle: true,
  platform: "node",
  format: "esm",
  write: false,
});
const M = await import(
  "data:text/javascript;base64," +
    Buffer.from(result.outputFiles[0].text).toString("base64")
);
let checks = 0;
const check = (f) => {
  f();
  checks++;
};
const rect = [
    [0, 0],
    [4, 0],
    [4, 3],
    [0, 3],
  ],
  next = [
    [4, 0],
    [7, 0],
    [7, 3],
    [4, 3],
  ];
const room = (id, points) => ({
  id,
  name: id,
  kind: "bedroom",
  points,
  floor: "oak",
  color: "#eeeeee",
});
check(() => assert.equal(M.area(rect), 12));
check(() =>
  assert.equal(
    M.area([
      [0, 0],
      [3, 0],
      [3, 1],
      [1, 1],
      [1, 3],
      [0, 3],
    ]),
    5,
  ),
);
check(() => {
  assert.equal(M.inside([2, 1], rect), true);
  assert.equal(M.inside([5, 1], rect), false);
});
check(() => assert.equal(M.distanceToSegment([2, 1], [0, 0], [4, 0]), 1));
check(() => {
  const walls = M.wallsOf([room("a", rect), room("b", next)]);
  assert.equal(walls.length, 7);
  assert.equal(walls.filter((w) => w.rooms.length === 2).length, 1);
  assert.equal(new Set(walls.map((w) => w.id)).size, 7);
});
check(() => {
  const walls = M.wallsOf([
    room("a", rect),
    room("b", [
      [4, 0],
      [6, 0],
      [6, 1.5],
      [4, 1.5],
    ]),
  ]);
  assert.equal(walls.length, 8);
  assert.equal(walls.filter((w) => w.rooms.length === 2).length, 1);
});
check(() =>
  assert.equal(
    M.wallsOf([{ ...room("open", rect), openEdges: [0, 1, 2, 3] }]).length,
    0,
  ),
);
check(() => {
  assert.equal(M.polygonsOverlap(rect, next), false);
  assert.equal(M.polygonsOverlap(rect, rect), true);
  assert.equal(
    M.polygonsOverlap(rect, [
      [2, 1],
      [5, 1],
      [5, 4],
      [2, 4],
    ]),
    true,
  );
});
check(() => {
  assert.equal(M.simplePolygon(rect), true);
  assert.equal(
    M.simplePolygon([
      [0, 0],
      [4, 0],
      [0, 3],
      [4, 4],
      [0, 4],
    ]),
    false,
  );
});
const project = M.sampleProject();
check(() => {
  assert.equal(project.rooms.length, 21);
  assert.ok(project.furniture.length >= 45);
  assert.equal(project.calibrated, true);
  assert.deepEqual(M.validateProject(project), project);
});
check(() => {
  const bed = project.rooms.find((r) => r.id === "bed2"),
    b = M.bounds(bed.points);
  assert.ok(Math.abs(b.depth - 3.8) < 0.05);
  assert.ok(Math.abs(b.width - 3) < 0.05);
});
check(() => {
  const walls = M.wallsOf(project.rooms);
  assert.equal(new Set(walls.map((w) => w.id)).size, walls.length);
  assert.ok(walls.length > 60);
  assert.ok(
    project.openings.filter((o) => walls.some((w) => M.openingOnWall(o, w)))
      .length >= 20,
  );
});
check(() => {
  const scaled = M.scaleProject(project, 1.25);
  assert.ok(
    Math.abs(
      M.area(scaled.rooms[0].points) -
        M.area(project.rooms[0].points) * 1.25 ** 2,
    ) < 1e-8,
  );
  assert.equal(scaled.reference.width, 18.75);
  assert.deepEqual(M.validateProject(scaled), scaled);
});
check(() => assert.throws(() => M.scaleProject(project, 0), /Scale/));
check(() => {
  const restored = M.validateProject(JSON.parse(JSON.stringify(project)));
  assert.deepEqual(restored, project);
  restored.rooms[0].name = "Edited";
  assert.notEqual(project.rooms[0].name, "Edited");
});
check(() =>
  assert.throws(
    () =>
      M.validateProject({
        ...project,
        reference: {
          ...project.reference,
          src: "https://untrusted.example/track.png",
        },
      }),
    /reference/,
  ),
);
check(() =>
  assert.throws(
    () =>
      M.validateProject({
        ...project,
        rooms: [...project.rooms, project.rooms[0]],
      }),
    /geometry/,
  ),
);
check(() =>
  assert.throws(
    () =>
      M.validateProject({
        ...project,
        rooms: project.rooms.map((r, i) =>
          i ? r : { ...r, floor: "__proto__" },
        ),
      }),
    /geometry/,
  ),
);
check(() =>
  assert.throws(
    () =>
      M.validateProject({
        ...project,
        furniture: [
          ...project.furniture,
          { ...project.furniture[0], id: "bad", roomId: "missing" },
        ],
      }),
    /furniture/,
  ),
);
check(() =>
  assert.throws(
    () => M.validateProject({ ...project, wallHeight: NaN }),
    /dimensions/,
  ),
);
check(() =>
  assert.throws(
    () => M.validateProject({ ...project, provenance: { unsafe: true } }),
    /metadata/,
  ),
);
check(() => {
  const f = {
    ...project.furniture[0],
    x: 2,
    z: 1.5,
    rotation: 0,
    width: 1,
    depth: 1,
  };
  assert.equal(M.fits(f, room("a", rect)), true);
  assert.equal(M.fits({ ...f, x: 0.1 }, room("a", rect)), false);
});
check(() => {
  const a = room("a", rect),
    b = room("b", [
      [1, 1],
      [3, 1],
      [3, 2],
      [1, 2],
    ]);
  assert.throws(
    () =>
      M.validateProject({
        ...project,
        rooms: [a, b],
        furniture: [],
        openings: [],
      }),
    /overlap/,
  );
});
check(() =>
  assert.ok(
    project.furniture.every((f) =>
      M.fits(
        f,
        project.rooms.find((r) => r.id === f.roomId),
      ),
    ),
  ),
);
check(() =>
  assert.throws(
    () =>
      M.validateProject({
        ...project,
        rooms: project.rooms.map((r, i) =>
          i ? r : { ...r, note: { unsafe: true } },
        ),
      }),
    /geometry/,
  ),
);
check(() => {
  const svg = M.drawingSvg({
    ...project,
    name: "<script>alert(1)</script>",
    rooms: project.rooms.map((r, i) =>
      i ? r : { ...r, name: "Room & <tag>" },
    ),
  });
  assert.ok(!svg.includes("<script>"));
  assert.ok(svg.includes("&lt;script&gt;"));
  assert.ok(svg.includes("Room &amp; &lt;tag&gt;"));
  assert.ok(!svg.includes("NaN"));
});
check(() =>
  assert.throws(() => M.readProject("{broken"), /valid project JSON/),
);
check(() =>
  assert.throws(() => M.readProject(" ".repeat(25000001)), /too large/),
);
console.log(
  `architecture: ${checks} checks passed (geometry, shared walls, sample scale, project validation and isolation)`,
);
console.log(
  "Sample model:",
  project.rooms.length,
  "rooms,",
  project.furniture.length,
  "furniture objects,",
  M.wallsOf(project.rooms).length,
  "unique wall segments.",
);
console.log(
  "Furniture outside its assigned room:",
  project.furniture
    .filter(
      (f) =>
        !M.fits(
          f,
          project.rooms.find((r) => r.id === f.roomId),
        ),
    )
    .map((f) => f.id + ":" + f.kind),
);

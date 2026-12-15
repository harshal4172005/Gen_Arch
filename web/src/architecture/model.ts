export type Point = [number, number];
export type Floor =
  "oak" | "walnut" | "stone" | "concrete" | "terrazzo" | "deck";
export type Room = {
  id: string;
  name: string;
  kind: string;
  points: Point[];
  floor: Floor;
  color: string;
  openEdges?: number[];
  note?: string;
};
export type Furniture = {
  id: string;
  roomId: string;
  kind: string;
  x: number;
  z: number;
  rotation: number;
  width: number;
  depth: number;
  color: string;
};
export type Opening = {
  id: string;
  kind: "door" | "window";
  at: Point;
  width: number;
  height: number;
  sill: number;
};
export type Project = {
  version: 1;
  name: string;
  rooms: Room[];
  furniture: Furniture[];
  openings: Opening[];
  wallHeight: number;
  wallThickness: number;
  wallColor: string;
  reference: { src: string; width: number; height: number; opacity: number };
  provenance: string;
  updatedAt: string;
  calibrated?: boolean;
  rates?: Partial<Record<Floor, number>>;
};
export type Wall = { id: string; a: Point; b: Point; rooms: string[] };
export const FLOORS: Record<
  Floor,
  { name: string; color: string; price: number }
> = {
  oak: { name: "Natural oak", color: "#c5ad87", price: 2400 },
  walnut: { name: "Smoked walnut", color: "#826348", price: 3200 },
  stone: { name: "Warm limestone", color: "#dad6c9", price: 2800 },
  concrete: { name: "Soft concrete", color: "#adb2ad", price: 1600 },
  terrazzo: { name: "Ivory terrazzo", color: "#e5dfd3", price: 2600 },
  deck: { name: "Timber decking", color: "#aa8862", price: 3000 },
};
export const CATALOGUE = [
  {
    kind: "sofa",
    name: "Linen sofa",
    width: 2.3,
    depth: 0.95,
    color: "#d7c9b4",
  },
  {
    kind: "bed",
    name: "Platform bed",
    width: 1.7,
    depth: 2.1,
    color: "#ddd7c7",
  },
  {
    kind: "table",
    name: "Dining table",
    width: 1.8,
    depth: 0.9,
    color: "#a38059",
  },
  {
    kind: "chair",
    name: "Lounge chair",
    width: 0.8,
    depth: 0.8,
    color: "#be8d66",
  },
  {
    kind: "coffee",
    name: "Coffee table",
    width: 1.1,
    depth: 0.65,
    color: "#9a7959",
  },
  {
    kind: "desk",
    name: "Writing desk",
    width: 1.4,
    depth: 0.65,
    color: "#b99e77",
  },
  {
    kind: "plant",
    name: "Indoor olive",
    width: 0.5,
    depth: 0.5,
    color: "#627e58",
  },
  {
    kind: "island",
    name: "Kitchen island",
    width: 0.85,
    depth: 2.2,
    color: "#d7d6c9",
  },
  {
    kind: "cabinet",
    name: "Storage cabinet",
    width: 1.5,
    depth: 0.55,
    color: "#c3b299",
  },
  {
    kind: "bath",
    name: "Freestanding bath",
    width: 0.8,
    depth: 1.7,
    color: "#f6f4ed",
  },
  { kind: "rug", name: "Woven rug", width: 2.4, depth: 1.8, color: "#d1c4ac" },
  {
    kind: "car",
    name: "Garage vehicle",
    width: 1.8,
    depth: 4.1,
    color: "#e4e6df",
  },
];
export const uid = () => crypto.randomUUID();
export function area(points: Point[]) {
  return (
    Math.abs(
      points.reduce((n, p, i) => {
        const q = points[(i + 1) % points.length];
        return n + p[0] * q[1] - q[0] * p[1];
      }, 0),
    ) / 2
  );
}
export function bounds(points: Point[]) {
  const xs = points.map((p) => p[0]),
    zs = points.map((p) => p[1]);
  return {
    x: Math.min(...xs),
    z: Math.min(...zs),
    width: Math.max(...xs) - Math.min(...xs),
    depth: Math.max(...zs) - Math.min(...zs),
  };
}
export function inside(p: Point, polygon: Point[]) {
  let c = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i],
      b = polygon[j];
    if (
      a[1] > p[1] !== b[1] > p[1] &&
      p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]
    )
      c = !c;
  }
  return c;
}
export function distanceToSegment(p: Point, a: Point, b: Point) {
  const dx = b[0] - a[0],
    dz = b[1] - a[1],
    len = dx * dx + dz * dz;
  const t = len
    ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / len))
    : 0;
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dz);
}
const cross = (a: Point, b: Point, c: Point) =>
  (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
const crossing = (a: Point, b: Point, c: Point, d: Point) =>
  cross(a, b, c) * cross(a, b, d) < -1e-9 &&
  cross(c, d, a) * cross(c, d, b) < -1e-9;
export function simplePolygon(ps: Point[]) {
  for (let i = 0; i < ps.length; i++) {
    if (
      Math.hypot(
        ps[i][0] - ps[(i + 1) % ps.length][0],
        ps[i][1] - ps[(i + 1) % ps.length][1],
      ) < 0.01
    )
      return false;
    for (let j = i + 1; j < ps.length; j++) {
      if (j === i + 1 || (i === 0 && j === ps.length - 1)) continue;
      if (
        crossing(
          ps[i],
          ps[(i + 1) % ps.length],
          ps[j],
          ps[(j + 1) % ps.length],
        ) ||
        distanceToSegment(ps[i], ps[j], ps[(j + 1) % ps.length]) < 0.0001 ||
        distanceToSegment(
          ps[(i + 1) % ps.length],
          ps[j],
          ps[(j + 1) % ps.length],
        ) < 0.0001 ||
        distanceToSegment(ps[j], ps[i], ps[(i + 1) % ps.length]) < 0.0001 ||
        distanceToSegment(
          ps[(j + 1) % ps.length],
          ps[i],
          ps[(i + 1) % ps.length],
        ) < 0.0001
      )
        return false;
    }
  }
  return true;
}
export function polygonsOverlap(a: Point[], b: Point[]) {
  const strictInside = (p: Point, ps: Point[]) =>
    inside(p, ps) &&
    ps.every(
      (v, i) => distanceToSegment(p, v, ps[(i + 1) % ps.length]) > 0.001,
    );
  return (
    a.some((p) => strictInside(p, b)) ||
    b.some((p) => strictInside(p, a)) ||
    a.some((p, i) =>
      b.some((q, j) =>
        crossing(p, a[(i + 1) % a.length], q, b[(j + 1) % b.length]),
      ),
    ) ||
    (strictInside(roomCenter({ points: a } as Room), b) &&
      strictInside(roomCenter({ points: b } as Room), a))
  );
}
export function wallsOf(rooms: Room[]): Wall[] {
  const edges = rooms.flatMap((r) =>
    r.points.flatMap((a, i) =>
      r.openEdges?.includes(i)
        ? []
        : [{ a, b: r.points[(i + 1) % r.points.length], room: r.id }],
    ),
  );
  const all = edges.flatMap((e) => [e.a, e.b]),
    map = new Map<string, Wall>();
  const key = (p: Point) => p.map((x) => Math.round(x * 1000)).join(",");
  for (const e of edges) {
    const dx = e.b[0] - e.a[0],
      dz = e.b[1] - e.a[1],
      len = dx * dx + dz * dz;
    if (len < 0.0025) continue;
    const ts = [
      ...new Set([
        0,
        1,
        ...all
          .filter((p) => distanceToSegment(p, e.a, e.b) < 0.001)
          .map((p) =>
            Math.max(
              0,
              Math.min(1, ((p[0] - e.a[0]) * dx + (p[1] - e.a[1]) * dz) / len),
            ),
          ),
      ]),
    ].sort((a, b) => a - b);
    for (let i = 1; i < ts.length; i++) {
      const a: Point = [e.a[0] + dx * ts[i - 1], e.a[1] + dz * ts[i - 1]],
        b: Point = [e.a[0] + dx * ts[i], e.a[1] + dz * ts[i]];
      if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.01) continue;
      const id = [key(a), key(b)].sort().join("|"),
        existing = map.get(id);
      if (existing) {
        if (!existing.rooms.includes(e.room)) existing.rooms.push(e.room);
      } else map.set(id, { id, a, b, rooms: [e.room] });
    }
  }
  return [...map.values()];
}
export function openingOnWall(o: Opening, w: Wall) {
  return (
    distanceToSegment(o.at, w.a, w.b) < 0.12 &&
    Math.hypot(o.at[0] - w.a[0], o.at[1] - w.a[1]) > 0.05 &&
    Math.hypot(o.at[0] - w.b[0], o.at[1] - w.b[1]) > 0.05
  );
}
export function fits(f: Furniture, room: Room) {
  const c = Math.cos(f.rotation),
    s = Math.sin(f.rotation);
  return [
    [0, 0],
    [-0.46, -0.46],
    [0.46, -0.46],
    [0.46, 0.46],
    [-0.46, 0.46],
  ].every(([x, z]) =>
    inside(
      [
        f.x + x * f.width * c - z * f.depth * s,
        f.z + x * f.width * s + z * f.depth * c,
      ],
      room.points,
    ),
  );
}
export function roomCenter(r: Room): Point {
  const b = bounds(r.points),
    center: Point = [b.x + b.width / 2, b.z + b.depth / 2];
  if (inside(center, r.points)) return center;
  for (let z = b.z + 0.2; z < b.z + b.depth; z += 0.2)
    for (let x = b.x + 0.2; x < b.x + b.width; x += 0.2)
      if (inside([x, z], r.points)) return [x, z];
  return r.points[0];
}
export function validateProject(value: unknown): Project {
  if (!value || typeof value !== "object")
    throw new Error("This is not a GenArch project.");
  const p = value as Project;
  const finite = (n: unknown, min: number, max: number) =>
    typeof n === "number" && Number.isFinite(n) && n >= min && n <= max;
  const color = (v: unknown) =>
    typeof v === "string" && /^#[a-f0-9]{6}$/i.test(v);
  const text = (v: unknown, max = 100) =>
    typeof v === "string" && v.length > 0 && v.length <= max;
  const point = (v: unknown): v is Point =>
    Array.isArray(v) && v.length === 2 && v.every((n) => finite(n, -100, 500));
  if (
    p.version !== 1 ||
    !text(p.name) ||
    !Array.isArray(p.rooms) ||
    p.rooms.length > 100 ||
    !Array.isArray(p.furniture) ||
    p.furniture.length > 500 ||
    !Array.isArray(p.openings) ||
    p.openings.length > 500
  )
    throw new Error("Unsupported or oversized project.");
  const ids = new Set<string>();
  for (const r of p.rooms) {
    if (
      !text(r.id) ||
      ids.has(r.id) ||
      !text(r.name) ||
      !text(r.kind) ||
      (r.note !== undefined &&
        (typeof r.note !== "string" || r.note.length > 500)) ||
      !Array.isArray(r.points) ||
      r.points.length < 3 ||
      r.points.length > 64 ||
      !r.points.every(point) ||
      area(r.points) < 0.1 ||
      !simplePolygon(r.points) ||
      !Object.prototype.hasOwnProperty.call(FLOORS, r.floor) ||
      !color(r.color) ||
      (r.openEdges &&
        (!Array.isArray(r.openEdges) ||
          !r.openEdges.every(
            (i) => Number.isInteger(i) && i >= 0 && i < r.points.length,
          )))
    )
      throw new Error(
        "Invalid room geometry or material. Corners must form a non-crossing polygon.",
      );
    ids.add(r.id);
  }
  for (let i = 0; i < p.rooms.length; i++)
    for (let j = i + 1; j < p.rooms.length; j++)
      if (polygonsOverlap(p.rooms[i].points, p.rooms[j].points))
        throw new Error(
          `Rooms overlap: ${p.rooms[i].name} and ${p.rooms[j].name}. Keep their floor areas separate.`,
        );
  const objectIds = new Set<string>();
  for (const f of p.furniture) {
    if (
      !text(f.id) ||
      objectIds.has(f.id) ||
      !ids.has(f.roomId) ||
      !CATALOGUE.some((c) => c.kind === f.kind) ||
      !finite(f.x, -100, 500) ||
      !finite(f.z, -100, 500) ||
      !finite(f.width, 0.1, 30) ||
      !finite(f.depth, 0.1, 30) ||
      !finite(f.rotation, -100, 100) ||
      !color(f.color)
    )
      throw new Error("Invalid furniture item.");
    objectIds.add(f.id);
  }
  for (const o of p.openings) {
    if (
      !text(o.id) ||
      objectIds.has(o.id) ||
      !["door", "window"].includes(o.kind) ||
      !point(o.at) ||
      !finite(o.width, 0.2, 10) ||
      !finite(o.height, 0.2, 5) ||
      !finite(o.sill, 0, 4)
    )
      throw new Error("Invalid door or window.");
    objectIds.add(o.id);
  }
  if (
    !finite(p.wallHeight, 2, 5) ||
    !finite(p.wallThickness, 0.08, 0.6) ||
    !color(p.wallColor)
  )
    throw new Error("Invalid building dimensions.");
  if (p.calibrated !== undefined && typeof p.calibrated !== "boolean")
    throw new Error("Invalid scale confirmation.");
  if (
    p.rates &&
    (typeof p.rates !== "object" ||
      Object.entries(p.rates).some(
        ([k, v]) =>
          !Object.prototype.hasOwnProperty.call(FLOORS, k) ||
          !finite(v, 0, 1000000),
      ))
  )
    throw new Error("Invalid finish allowance.");
  if (
    typeof p.provenance !== "string" ||
    p.provenance.length > 2000 ||
    typeof p.updatedAt !== "string" ||
    !Number.isFinite(Date.parse(p.updatedAt))
  )
    throw new Error("Invalid project metadata.");
  if (
    !p.reference ||
    typeof p.reference.src !== "string" ||
    p.reference.src.length > 22000000 ||
    !/^(?:\/plans\/[\w.-]+\.png|data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+)$/.test(
      p.reference.src,
    ) ||
    !finite(p.reference.width, 1, 500) ||
    !finite(p.reference.height, 1, 500) ||
    !finite(p.reference.opacity, 0, 1)
  )
    throw new Error("Invalid reference image. Use a local PNG, JPEG or WebP.");
  return structuredClone(p);
}
export function scaleProject(p: Project, ratio: number): Project {
  if (!Number.isFinite(ratio) || ratio < 0.05 || ratio > 20)
    throw new Error("Scale is outside the supported range.");
  return {
    ...p,
    rooms: p.rooms.map((r) => ({
      ...r,
      points: r.points.map(([x, z]) => [x * ratio, z * ratio] as Point),
    })),
    furniture: p.furniture.map((f) => ({
      ...f,
      x: f.x * ratio,
      z: f.z * ratio,
    })),
    openings: p.openings.map((o) => ({
      ...o,
      at: o.at.map((v) => v * ratio) as Point,
      width: o.width * ratio,
    })),
    reference: {
      ...p.reference,
      width: p.reference.width * ratio,
      height: p.reference.height * ratio,
    },
  };
}

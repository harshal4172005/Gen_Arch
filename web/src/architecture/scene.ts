import * as T from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import {
  area,
  bounds,
  distanceToSegment,
  FLOORS,
  openingOnWall,
  roomCenter,
  wallsOf,
  type Furniture,
  type Point,
  type Project,
  type Wall,
} from "./model";

export type ViewMode = "dollhouse" | "full" | "walk";
export type SceneOptions = {
  mode: ViewMode;
  labels: boolean;
  furniture: boolean;
  grid: boolean;
  evening: boolean;
  measure: boolean;
  selected: string | null;
  selectedObject: string | null;
};
export type SceneEvents = {
  selectRoom(id: string): void;
  selectObject(id: string): void;
  moveObject(id: string, x: number, z: number): void;
  notice(text: string): void;
};

function texture(kind: string) {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d")!;
  g.fillStyle = "#ffffff";
  g.fillRect(0, 0, 256, 256);
  let seed = 37;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  if (["oak", "walnut", "deck"].includes(kind)) {
    for (let row = 0; row < 8; row++) {
      g.fillStyle = `rgba(70,45,18,${0.02 + random() * 0.09})`;
      g.fillRect(0, row * 32, 256, 32);
      g.strokeStyle = "rgba(42,29,14,.19)";
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(0, row * 32);
      g.lineTo(256, row * 32);
      g.stroke();
      const off = row % 2 ? 90 : 212;
      g.fillRect(off, row * 32, 1, 32);
      for (let i = 0; i < 24; i++) {
        g.strokeStyle = `rgba(82,58,30,${random() * 0.08})`;
        const y = row * 32 + random() * 30;
        g.beginPath();
        g.moveTo(0, y);
        g.bezierCurveTo(80, y + 2, 160, y - 2, 256, y);
        g.stroke();
      }
    }
  } else if (kind === "terrazzo") {
    for (let i = 0; i < 1500; i++) {
      g.fillStyle = ["#d0c9bc", "#b9bab1", "#e5ddd0", "#c4b2a2"][i % 4];
      const x = random() * 256,
        y = random() * 256;
      g.beginPath();
      g.ellipse(x, y, 1 + random() * 2, 0.7 + random() * 2, random() * 3, 0, 7);
      g.fill();
    }
  } else {
    for (let i = 0; i < 5000; i++) {
      g.fillStyle = `rgba(50,50,40,${random() * 0.045})`;
      g.fillRect(random() * 256, random() * 256, 1, 1);
    }
    g.strokeStyle = "rgba(70,70,60,.13)";
    g.strokeRect(0.5, 0.5, 255, 255);
  }
  const t = new T.CanvasTexture(c);
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.repeat.set(kind === "deck" ? 0.8 : 0.55, kind === "deck" ? 0.8 : 0.55);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export class ArchitectureScene {
  renderer: T.WebGLRenderer;
  scene = new T.Scene();
  camera = new T.PerspectiveCamera(40, 1, 0.04, 250);
  controls: OrbitControls;
  model = new T.Group();
  grid: T.GridHelper;
  sun: T.DirectionalLight;
  ambient: T.HemisphereLight;
  project!: Project;
  options!: SceneOptions;
  events: SceneEvents;
  mats = new Map<string, T.MeshStandardMaterial>();
  textures = new Map<string, T.Texture>();
  observer: ResizeObserver;
  dirty = true;
  disposed = false;
  private ray = new T.Raycaster();
  private pointer = new T.Vector2();
  private down: Point = [0, 0];
  private dragging: {
    id: string;
    object: T.Object3D;
    start: T.Vector3;
  } | null = null;
  private keys = new Set<string>();
  private last = 0;
  private measurements: Point[] = [];
  private wallList: Wall[] = [];
  constructor(
    public host: HTMLElement,
    events: SceneEvents,
  ) {
    this.events = events;
    this.renderer = new T.WebGLRenderer({
      antialias: true,
      alpha: false,
      preserveDrawingBuffer: true,
      powerPreference: "high-performance",
    });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.outputColorSpace = T.SRGBColorSpace;
    this.renderer.toneMapping = T.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.18;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = T.PCFSoftShadowMap;
    const canvas = this.renderer.domElement;
    canvas.tabIndex = 0;
    canvas.setAttribute(
      "aria-label",
      "Interactive 3D architectural model. Drag to orbit, scroll to zoom. Select furniture to move it.",
    );
    host.appendChild(canvas);
    this.scene.background = new T.Color("#e8ece8");
    this.scene.fog = new T.Fog("#e8ece8", 65, 130);
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.09;
    this.controls.minDistance = 2;
    this.controls.maxDistance = 65;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.02;
    this.controls.target.set(7.5, 0, 11);
    this.camera.position.set(33, 32, 40);
    this.ambient = new T.HemisphereLight("#ffffff", "#c0b8a4", 2.5);
    this.scene.add(this.ambient);
    this.sun = new T.DirectionalLight("#fff1d5", 3.4);
    this.sun.position.set(-8, 23, 8);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    Object.assign(this.sun.shadow.camera, {
      left: -24,
      right: 24,
      top: 24,
      bottom: -24,
      near: 0.5,
      far: 80,
    });
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.035;
    this.sun.target.position.set(7, 0, 11);
    this.scene.add(this.sun, this.sun.target);
    const ground = new T.Mesh(
      new T.PlaneGeometry(180, 180),
      this.material("#dfe5de"),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(7.5, -0.18, 11);
    ground.receiveShadow = true;
    this.scene.add(ground);
    this.grid = new T.GridHelper(80, 80, "#bbc6bc", "#d3dbd3");
    this.grid.position.set(7.5, -0.17, 11);
    this.scene.add(this.grid, this.model);
    this.observer = new ResizeObserver(() => {
      const { width, height } = host.getBoundingClientRect();
      if (!width || !height) return;
      this.renderer.setSize(width, height);
      this.camera.aspect = width / height;
      this.camera.updateProjectionMatrix();
      this.dirty = true;
    });
    this.observer.observe(host);
    canvas.addEventListener("pointerdown", this.pointerDown, true);
    canvas.addEventListener("pointermove", this.pointerMove);
    canvas.addEventListener("pointerup", this.pointerUp);
    canvas.addEventListener("pointercancel", this.pointerCancel);
    canvas.addEventListener("keydown", this.keyDown);
    canvas.addEventListener("keyup", this.keyUp);
    canvas.addEventListener("blur", this.clearKeys);
    canvas.addEventListener("webglcontextlost", this.contextLost);
    this.renderer.setAnimationLoop(this.animate);
  }
  material(color: string, map?: T.Texture, metalness = 0) {
    const key = color + (map?.uuid ?? "") + metalness;
    let m = this.mats.get(key);
    if (!m) {
      m = new T.MeshStandardMaterial({ color, roughness: 0.8, metalness, map });
      this.mats.set(key, m);
    }
    return m;
  }
  box(
    parent: T.Object3D,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: string,
    round = false,
  ) {
    const mesh = new T.Mesh(
      round
        ? new RoundedBoxGeometry(
            w,
            h,
            d,
            2,
            Math.min(0.055, w / 5, h / 5, d / 5),
          )
        : new T.BoxGeometry(w, h, d),
      this.material(color),
    );
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }
  cylinder(
    parent: T.Object3D,
    x: number,
    y: number,
    z: number,
    r: number,
    h: number,
    color: string,
    top = r,
  ) {
    const m = new T.Mesh(
      new T.CylinderGeometry(top, r, h, 16),
      this.material(color),
    );
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  }
  private clearModel() {
    this.model.traverse((o) => {
      if (o instanceof T.Mesh || o instanceof T.Line) {
        (o.geometry as T.BufferGeometry)?.dispose();
        if (o.userData.ephemeral) {
          const materials = Array.isArray(o.material)
            ? o.material
            : [o.material];
          materials.forEach((m) => m.dispose());
        }
      }
      if (o instanceof T.Sprite) {
        const m = o.material;
        m.map?.dispose();
        m.dispose();
      }
    });
    this.model.clear();
  }
  update(project: Project, options: SceneOptions) {
    const previous = this.options;
    this.project = project;
    this.options = options;
    this.wallList = wallsOf(project.rooms);
    this.clearModel();
    this.grid.visible = options.grid;
    this.scene.background = new T.Color(
      options.evening ? "#283b47" : "#e8ece8",
    );
    (this.scene.fog as T.Fog).color.copy(this.scene.background as T.Color);
    this.sun.color.set(options.evening ? "#ffb36b" : "#fff1d5");
    this.sun.intensity = options.evening ? 2.5 : 3.4;
    this.sun.position.set(
      options.evening ? -14 : -8,
      options.evening ? 7 : 23,
      8,
    );
    this.ambient.intensity = options.evening ? 1.4 : 2.5;
    for (const r of project.rooms) {
      const shape = new T.Shape(
        r.points.map((p) => new T.Vector2(p[0], -p[1])),
      );
      const geo = new T.ExtrudeGeometry(shape, {
        depth: 0.12,
        bevelEnabled: false,
      });
      geo.rotateX(-Math.PI / 2);
      let tx = this.textures.get(r.floor);
      if (!tx) {
        tx = texture(r.floor);
        this.textures.set(r.floor, tx);
      }
      const floor = new T.Mesh(geo, this.material(FLOORS[r.floor].color, tx));
      floor.position.y = -0.12;
      floor.receiveShadow = true;
      floor.userData.roomId = r.id;
      this.model.add(floor);
      if (options.mode === "walk" && r.kind !== "outdoor") {
        const ceilingGeo = new T.ShapeGeometry(shape);
        ceilingGeo.rotateX(-Math.PI / 2);
        const ceiling = new T.Mesh(
          ceilingGeo,
          new T.MeshStandardMaterial({
            color: "#f5f1e9",
            roughness: 1,
            side: T.DoubleSide,
          }),
        );
        ceiling.position.y = project.wallHeight;
        ceiling.userData.ephemeral = true;
        this.model.add(ceiling);
      }
      if (r.id === options.selected) {
        const ps = [...r.points, r.points[0]].map(
          ([x, z]) => new T.Vector3(x, 0.035, z),
        );
        const line = new T.Line(
          new T.BufferGeometry().setFromPoints(ps),
          new T.LineBasicMaterial({ color: "#715cec" }),
        );
        line.userData.ephemeral = true;
        this.model.add(line);
      }
      if (options.labels) {
        const [x, z] = roomCenter(r);
        this.label(`${r.name}\n${area(r.points).toFixed(1)} m²`, x, 0.08, z);
      }
    }
    const height =
      options.mode === "dollhouse"
        ? Math.min(1.05, project.wallHeight)
        : project.wallHeight;
    for (const w of this.wallList) this.wall(w, height);
    for (const r of project.rooms.filter((r) => r.kind === "outdoor")) {
      const b = bounds(r.points);
      for (const [x, z] of [
        [b.x, b.z],
        [b.x + b.width, b.z],
        [b.x + b.width, b.z + b.depth],
        [b.x, b.z + b.depth],
      ])
        this.box(
          this.model,
          x,
          Math.min(height, 2.65) / 2,
          z,
          0.14,
          Math.min(height, 2.65),
          0.14,
          "#696d65",
        );
    }
    if (options.furniture) for (const f of project.furniture) this.furniture(f);
    for (const p of this.measurements)
      this.cylinder(this.model, p[0], 0.06, p[1], 0.07, 0.1, "#715cec");
    if (this.measurements.length === 2) {
      const [a, b] = this.measurements;
      const line = new T.Line(
        new T.BufferGeometry().setFromPoints([
          new T.Vector3(a[0], 0.08, a[1]),
          new T.Vector3(b[0], 0.08, b[1]),
        ]),
        new T.LineBasicMaterial({ color: "#715cec" }),
      );
      line.userData.ephemeral = true;
      this.model.add(line);
      this.label(
        `${Math.hypot(a[0] - b[0], a[1] - b[1]).toFixed(2)} m`,
        (a[0] + b[0]) / 2,
        0.2,
        (a[1] + b[1]) / 2,
      );
    }
    if (previous?.mode !== options.mode) {
      this.controls.minDistance = options.mode === "walk" ? 0.15 : 2;
      this.controls.maxPolarAngle =
        options.mode === "walk" ? Math.PI * 0.94 : Math.PI / 2 - 0.02;
      if (options.mode === "walk") {
        const r =
          project.rooms.find((r) => r.id === options.selected) ||
          project.rooms.find((r) => r.kind === "living");
        if (r) this.focus(r.id, true);
      } else if (previous?.mode === "walk") this.home();
    }
    this.dirty = true;
  }
  private wall(w: Wall, height: number) {
    const p = this.project,
      len = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]),
      angle = Math.atan2(w.b[1] - w.a[1], w.b[0] - w.a[0]);
    const group = new T.Group();
    group.position.set(w.a[0], 0, w.a[1]);
    group.rotation.y = -angle;
    group.userData.roomId = w.rooms[0];
    this.model.add(group);
    const color =
      p.rooms.find((r) => r.id === w.rooms[0])?.color || p.wallColor;
    const openings = p.openings
      .filter((o) => openingOnWall(o, w))
      .map((o) => ({
        ...o,
        t:
          (o.at[0] - w.a[0]) * Math.cos(angle) +
          (o.at[1] - w.a[1]) * Math.sin(angle),
      }))
      .sort((a, b) => a.t - b.t);
    let cursor = 0;
    for (const o of openings) {
      const left = Math.max(cursor, Math.max(0, o.t - o.width / 2)),
        right = Math.min(len, o.t + o.width / 2);
      if (right <= left) continue;
      if (left > cursor + 0.005)
        this.box(
          group,
          (cursor + left) / 2,
          height / 2,
          0,
          left - cursor,
          height,
          p.wallThickness,
          color,
        );
      const sill = Math.min(height, o.sill),
        top = Math.min(height, o.sill + o.height);
      if (sill > 0.01)
        this.box(
          group,
          (left + right) / 2,
          sill / 2,
          0,
          right - left,
          sill,
          p.wallThickness,
          color,
        );
      if (top < height)
        this.box(
          group,
          (left + right) / 2,
          (top + height) / 2,
          0,
          right - left,
          height - top,
          p.wallThickness,
          color,
        );
      if (o.kind === "window" && top > sill + 0.04) {
        const mid = (left + right) / 2,
          h = top - sill;
        this.box(
          group,
          mid,
          sill + 0.02,
          0,
          right - left,
          0.04,
          0.19,
          "#525d59",
        );
        this.box(
          group,
          mid,
          top - 0.02,
          0,
          right - left,
          0.04,
          0.19,
          "#525d59",
        );
        for (const x of [left + 0.02, right - 0.02, mid])
          this.box(group, x, (sill + top) / 2, 0, 0.035, h, 0.14, "#525d59");
        const glass = new T.Mesh(
          new T.BoxGeometry(right - left - 0.04, h - 0.04, 0.018),
          new T.MeshPhysicalMaterial({
            color: "#c7e3df",
            transparent: true,
            opacity: 0.24,
            roughness: 0.1,
            metalness: 0.12,
          }),
        );
        glass.position.set(mid, (sill + top) / 2, 0);
        glass.userData.ephemeral = true;
        group.add(glass);
      }
      if (o.kind === "door") {
        for (const x of [left + 0.025, right - 0.025])
          this.box(
            group,
            x,
            Math.min(height, 2.15) / 2,
            0,
            0.05,
            Math.min(height, 2.15),
            0.19,
            "#b4a38a",
          );
        if (height > 2.15)
          this.box(
            group,
            (left + right) / 2,
            2.15,
            0,
            right - left,
            0.05,
            0.19,
            "#b4a38a",
          );
      }
      cursor = right;
    }
    if (cursor < len - 0.005)
      this.box(
        group,
        (cursor + len) / 2,
        height / 2,
        0,
        len - cursor,
        height,
        p.wallThickness,
        color,
      );
    // A thin skirting board makes the architectural scale legible.
    if (!openings.length)
      this.box(
        group,
        len / 2,
        0.045,
        0,
        len,
        0.09,
        p.wallThickness + 0.025,
        "#dedbd1",
      );
  }
  private label(text: string, x: number, y: number, z: number) {
    const c = document.createElement("canvas");
    c.width = 512;
    c.height = 128;
    const g = c.getContext("2d")!;
    g.fillStyle = "rgba(255,255,255,.9)";
    g.beginPath();
    g.roundRect(8, 4, 496, 116, 20);
    g.fill();
    g.textAlign = "center";
    const lines = text.split("\n");
    g.font = "600 30px Arial";
    g.fillStyle = "#3a4542";
    g.fillText(lines[0], 256, lines.length > 1 ? 52 : 76);
    if (lines[1]) {
      g.font = "25px Arial";
      g.fillStyle = "#74817b";
      g.fillText(lines[1], 256, 91);
    }
    const tx = new T.CanvasTexture(c);
    tx.colorSpace = T.SRGBColorSpace;
    const sprite = new T.Sprite(
      new T.SpriteMaterial({ map: tx, depthTest: false, transparent: true }),
    );
    sprite.position.set(x, y + 0.14, z);
    sprite.scale.set(2.35, 0.59, 1);
    sprite.renderOrder = 4;
    sprite.userData.label = true;
    this.model.add(sprite);
  }
  private furniture(f: Furniture) {
    const g = new T.Group();
    g.position.set(f.x, 0.015, f.z);
    g.rotation.y = -f.rotation;
    g.userData.objectId = f.id;
    g.userData.roomId = f.roomId;
    this.model.add(g);
    const w = f.width,
      d = f.depth,
      wood = "#a48a68",
      dark = "#515751",
      cloth = f.color;
    const box = (
      x: number,
      y: number,
      z: number,
      bw: number,
      bh: number,
      bd: number,
      c = cloth,
      round = false,
    ) => this.box(g, x, y, z, bw, bh, bd, c, round);
    if (f.kind === "bed") {
      box(0, 0.13, 0, w + 0.08, 0.22, d + 0.05, wood, true);
      box(0, 0.32, 0, w, 0.25, d, "#f4f0e7", true);
      box(0, 0.49, 0.19, w + 0.02, 0.11, d * 0.74, cloth, true);
      box(0, 0.58, d * 0.24, w + 0.035, 0.035, d * 0.23, "#a9b2a2");
      box(0, 0.6, -d / 2, w + 0.12, 1.0, 0.12, wood, true);
      for (const x of [-w * 0.24, w * 0.24])
        box(x, 0.53, -d * 0.32, w * 0.42, 0.14, 0.38, "#faf7ef", true);
    } else if (f.kind === "sofa") {
      box(0, 0.12, 0, w - 0.12, 0.16, d - 0.1, dark, true);
      box(0, 0.35, 0, w, 0.4, d, cloth, true);
      box(0, 0.67, -d * 0.4, w, 0.48, 0.2, cloth, true);
      for (const x of [-w / 2 + 0.08, w / 2 - 0.08])
        box(x, 0.56, 0, 0.17, 0.3, d, cloth, true);
      const seats = w > 2 ? 3 : 2;
      for (let i = 0; i < seats; i++)
        box(
          -w / 2 + 0.24 + ((w - 0.48) / seats) * (i + 0.5),
          0.58,
          0.05,
          (w - 0.5) / seats,
          0.1,
          d * 0.65,
          "#e4d9c7",
          true,
        );
      box(-w * 0.28, 0.73, -d * 0.2, 0.33, 0.26, 0.18, "#a6ac97", true);
    } else if (["table", "desk", "coffee"].includes(f.kind)) {
      const h = f.kind === "coffee" ? 0.39 : 0.76;
      box(0, h, 0, w, 0.085, d, cloth, true);
      for (const x of [-w * 0.4, w * 0.4])
        for (const z of [-d * 0.35, d * 0.35])
          this.cylinder(g, x, h / 2, z, 0.035, h, dark);
      if (f.kind === "desk") {
        box(0, h + 0.13, -d * 0.15, 0.46, 0.28, 0.025, dark);
        box(0, h + 0.015, d * 0.17, 0.42, 0.015, 0.16, "#c8ccc5");
      }
      if (f.kind === "coffee") {
        this.cylinder(g, w * 0.21, h + 0.1, 0, 0.09, 0.13, "#dfd3b8");
        box(-w * 0.15, h + 0.07, 0.03, 0.28, 0.04, 0.2, "#79836d");
      }
    } else if (f.kind === "chair") {
      box(0, 0.42, 0, w, 0.14, d * 0.85, cloth, true);
      box(0, 0.69, -d * 0.37, w, 0.48, 0.13, cloth, true);
      for (const x of [-w * 0.36, w * 0.36])
        for (const z of [-d * 0.3, d * 0.3])
          this.cylinder(g, x, 0.2, z, 0.025, 0.4, dark);
    } else if (f.kind === "cabinet" || f.kind === "island") {
      const h = f.kind === "island" ? 0.87 : 0.72;
      box(0, h / 2, 0, w, h, d, cloth, true);
      box(0, h + 0.025, 0, w + 0.04, 0.055, d + 0.05, "#eeebe2");
      for (let x = -w / 2 + 0.3; x < w / 2; x += 0.5)
        box(x, h * 0.57, d / 2 + 0.005, 0.012, h * 0.7, 0.015, "#a39d8f");
      if (f.kind === "island") {
        box(0, h + 0.065, -d * 0.13, w * 0.7, 0.02, d * 0.25, "#777e77");
        box(0, h + 0.075, -d * 0.13, w * 0.56, 0.02, d * 0.2, "#afb8ae");
        this.cylinder(g, w * 0.25, h + 0.2, -d * 0.28, 0.018, 0.35, "#747b73");
      }
    } else if (f.kind === "plant") {
      this.cylinder(g, 0, 0.22, 0, w * 0.36, 0.44, "#d3c5ae", w * 0.48);
      this.cylinder(g, 0, 0.8, 0, 0.025, 1.15, wood);
      for (let i = 0; i < 10; i++) {
        const a = i * 2.4,
          leaf = new T.Mesh(
            new T.SphereGeometry(0.23, 8, 6),
            this.material(cloth),
          );
        leaf.position.set(
          Math.sin(a) * w * 0.4,
          0.9 + (i % 4) * 0.17,
          Math.cos(a) * w * 0.4,
        );
        leaf.scale.set(0.8, 1.4, 0.65);
        leaf.castShadow = true;
        g.add(leaf);
      }
    } else if (f.kind === "bath") {
      box(0, 0.26, 0, w, 0.5, d, "#f4f4ed", true);
      box(0, 0.51, 0, w * 0.77, 0.025, d * 0.81, "#c3d3d0", true);
      this.cylinder(g, w * 0.46, 0.51, -d * 0.35, 0.018, 0.9, "#838b82");
    } else if (f.kind === "rug") {
      box(0, 0.025, 0, w, 0.025, d, cloth);
      for (let i = 0; i < 8; i++)
        box(
          -w * 0.45 + i * w * 0.13,
          0.041,
          0,
          0.012,
          0.003,
          d * 0.94,
          "#b4a58e",
        );
    } else if (f.kind === "car") {
      box(0, 0.43, 0, w, 0.5, d * 0.92, cloth, true);
      box(0, 0.8, -d * 0.04, w * 0.83, 0.5, d * 0.5, "#687b80", true);
      box(0, 1.05, -d * 0.04, w * 0.74, 0.08, d * 0.27, cloth, true);
      for (const x of [-w * 0.48, w * 0.48])
        for (const z of [-d * 0.29, d * 0.29]) {
          const tire = this.cylinder(g, x, 0.3, z, 0.27, 0.15, "#373d3e");
          tire.rotation.z = Math.PI / 2;
        }
      for (const x of [-w * 0.32, w * 0.32])
        box(x, 0.48, -d * 0.47, w * 0.18, 0.1, 0.04, "#f6e7bc");
    }
    if (f.id === this.options.selectedObject) {
      const outline = new T.BoxHelper(g, 0x7863e7);
      outline.userData.ephemeral = true;
      this.model.add(outline);
    }
  }
  home(overhead = false) {
    const points = this.project.rooms.flatMap((r) => r.points);
    const b = bounds(
      points.length
        ? points
        : [
            [0, 0],
            [this.project.reference.width, this.project.reference.height],
          ],
    );
    const span = Math.max(b.width, b.depth);
    this.controls.target.set(b.x + b.width / 2, 0, b.z + b.depth / 2);
    this.camera.position
      .copy(this.controls.target)
      .add(overhead
        ? new T.Vector3(0, Math.max(b.depth, b.width / this.camera.aspect, 1) * 0.58 / Math.tan(T.MathUtils.degToRad(this.camera.fov / 2)), 0.01)
        : new T.Vector3(span * 0.95, span * 1.04, span * 1.1));
    this.controls.update();
    this.dirty = true;
  }
  focus(id: string, walk = this.options.mode === "walk") {
    const r = this.project.rooms.find((r) => r.id === id);
    if (!r) return;
    const [x, z] = roomCenter(r),
      b = bounds(r.points);
    if (walk) {
      this.camera.position.set(x, 1.65, z + 0.6);
      this.controls.target.set(x, 1.6, z - 1);
    } else {
      const span = Math.max(b.width, b.depth);
      this.controls.target.set(x, 0, z);
      this.camera.position.set(x + span * 0.95, span * 1.7, z + span * 1.1);
    }
    this.controls.update();
    this.dirty = true;
  }
  private hits(event: PointerEvent) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.set(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      (-(event.clientY - rect.top) / rect.height) * 2 + 1,
    );
    this.ray.setFromCamera(this.pointer, this.camera);
    return this.ray
      .intersectObjects(this.model.children, true)
      .filter((h) => !h.object.userData.label);
  }
  private floorHit(event: PointerEvent) {
    this.hits(event);
    const p = new T.Vector3();
    return this.ray.ray.intersectPlane(
      new T.Plane(new T.Vector3(0, 1, 0), 0),
      p,
    );
  }
  private objectInfo(object: T.Object3D) {
    let p: T.Object3D | null = object;
    while (p && p !== this.model) {
      if (p.userData.objectId) return p;
      p = p.parent;
    }
    return null;
  }
  private pointerDown = (e: PointerEvent) => {
    this.down = [e.clientX, e.clientY];
    this.renderer.domElement.focus({ preventScroll: true });
    if (e.button !== 0) return;
    const hit = this.hits(e)[0];
    const object = hit && this.objectInfo(hit.object);
    if (
      object &&
      object.userData.objectId === this.options.selectedObject &&
      !this.options.measure &&
      this.options.mode !== "walk"
    ) {
      this.dragging = {
        id: object.userData.objectId,
        object,
        start: object.position.clone(),
      };
      this.controls.enabled = false;
      this.renderer.domElement.setPointerCapture(e.pointerId);
    }
  };
  private pointerMove = (e: PointerEvent) => {
    if (!this.dragging) return;
    const point = this.floorHit(e);
    if (point) {
      this.dragging.object.position.set(
        Math.round(point.x * 10) / 10,
        0.015,
        Math.round(point.z * 10) / 10,
      );
      this.dirty = true;
    }
  };
  private pointerCancel = () => {
    if (this.dragging) this.dragging.object.position.copy(this.dragging.start);
    this.dragging = null;
    this.controls.enabled = true;
    this.dirty = true;
  };
  private pointerUp = (e: PointerEvent) => {
    if (e.button !== 0) return;
    if (this.dragging) {
      const d = this.dragging;
      this.dragging = null;
      this.controls.enabled = true;
      if (this.renderer.domElement.hasPointerCapture(e.pointerId))
        this.renderer.domElement.releasePointerCapture(e.pointerId);
      this.events.moveObject(d.id, d.object.position.x, d.object.position.z);
      d.object.position.copy(d.start);
      this.dirty = true;
      return;
    }
    if (Math.hypot(e.clientX - this.down[0], e.clientY - this.down[1]) > 5)
      return;
    if (this.options.measure) {
      const p = this.floorHit(e);
      if (p) {
        if (this.measurements.length === 2) this.measurements = [];
        this.measurements.push([p.x, p.z]);
        if (this.measurements.length === 2) {
          const [a, b] = this.measurements;
          this.events.notice(
            `Measured ${Math.hypot(a[0] - b[0], a[1] - b[1]).toFixed(2)} m · concept-model dimensions`,
          );
        }
        this.update(this.project, this.options);
      }
      return;
    }
    const hits = this.hits(e);
    for (const h of hits) {
      const item = this.objectInfo(h.object);
      if (item) {
        this.events.selectObject(item.userData.objectId);
        return;
      }
      let o: T.Object3D | null = h.object;
      while (o && o !== this.model) {
        if (o.userData.roomId) {
          this.events.selectRoom(o.userData.roomId);
          return;
        }
        o = o.parent;
      }
    }
  };
  private keyDown = (e: KeyboardEvent) => {
    if (
      [
        "KeyW",
        "KeyA",
        "KeyS",
        "KeyD",
        "ArrowUp",
        "ArrowDown",
        "ArrowLeft",
        "ArrowRight",
      ].includes(e.code)
    ) {
      this.keys.add(e.code);
      e.preventDefault();
    }
  };
  private keyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };
  private clearKeys = () => {
    this.keys.clear();
  };
  private contextLost = (e: Event) => {
    e.preventDefault();
    this.events.notice(
      "3D graphics context was lost. Switch to 2D or reload to recover.",
    );
  };
  private animate = (now: number) => {
    if (this.disposed) return;
    const delta = Math.min((now - this.last) / 1000, 0.05);
    this.last = now;
    let moving = false;
    if (this.options?.mode === "walk" && this.keys.size) {
      const forward = new T.Vector3();
      this.camera.getWorldDirection(forward);
      forward.y = 0;
      forward.normalize();
      const right = new T.Vector3().crossVectors(
        forward,
        new T.Vector3(0, 1, 0),
      );
      const move = new T.Vector3();
      if (this.keys.has("KeyW") || this.keys.has("ArrowUp")) move.add(forward);
      if (this.keys.has("KeyS") || this.keys.has("ArrowDown"))
        move.sub(forward);
      if (this.keys.has("KeyA") || this.keys.has("ArrowLeft")) move.sub(right);
      if (this.keys.has("KeyD") || this.keys.has("ArrowRight")) move.add(right);
      move.normalize().multiplyScalar(delta * 2.5);
      const next = this.camera.position.clone().add(move);
      const p: Point = [next.x, next.z];
      const blocked = this.wallList.some(
        (w) =>
          distanceToSegment(p, w.a, w.b) <
            0.22 + this.project.wallThickness / 2 &&
          !this.project.openings.some(
            (o) =>
              o.kind === "door" &&
              openingOnWall(o, w) &&
              Math.hypot(o.at[0] - p[0], o.at[1] - p[1]) < o.width / 2 - 0.12,
          ),
      );
      if (!blocked) {
        this.camera.position.add(move);
        this.controls.target.add(move);
        moving = true;
      }
    }
    const changed = this.controls.update();
    if (!document.hidden && (changed || moving || this.dirty)) {
      this.renderer.render(this.scene, this.camera);
      this.dirty = false;
    }
  };
  async png() {
    this.renderer.render(this.scene, this.camera);
    return new Promise<Blob>((resolve, reject) =>
      this.renderer.domElement.toBlob(
        (b) => (b ? resolve(b) : reject(new Error("Image export failed."))),
        "image/png",
      ),
    );
  }
  async glb() {
    const group = this.model.clone(true);
    const remove: T.Object3D[] = [];
    group.traverse((o) => {
      if (
        o instanceof T.Sprite ||
        o instanceof T.Line ||
        o instanceof T.BoxHelper
      )
        remove.push(o);
    });
    remove.forEach((o) => o.removeFromParent());
    group.name = this.project.name;
    group.userData = {
      source: "GenArch",
      units: "metres",
      status: "concept reconstruction",
      provenance: this.project.provenance,
    };
    const buffer = await new GLTFExporter().parseAsync(group, {
      binary: true,
      onlyVisible: true,
    });
    return new Blob([buffer as ArrayBuffer], { type: "model/gltf-binary" });
  }
  dispose() {
    this.disposed = true;
    this.renderer.setAnimationLoop(null);
    this.observer.disconnect();
    this.controls.dispose();
    const c = this.renderer.domElement;
    c.removeEventListener("pointerdown", this.pointerDown, true);
    c.removeEventListener("pointermove", this.pointerMove);
    c.removeEventListener("pointerup", this.pointerUp);
    c.removeEventListener("pointercancel", this.pointerCancel);
    c.removeEventListener("keydown", this.keyDown);
    c.removeEventListener("keyup", this.keyUp);
    c.removeEventListener("blur", this.clearKeys);
    c.removeEventListener("webglcontextlost", this.contextLost);
    this.clearModel();
    this.scene.traverse((o) => {
      if (o instanceof T.Mesh || o instanceof T.LineSegments)
        o.geometry.dispose();
    });
    this.mats.forEach((m) => m.dispose());
    this.textures.forEach((t) => t.dispose());
    this.renderer.dispose();
    c.remove();
  }
}

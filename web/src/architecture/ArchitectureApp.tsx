import {
  Component,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  area,
  bounds,
  CATALOGUE,
  distanceToSegment,
  fits,
  FLOORS,
  openingOnWall,
  roomCenter,
  scaleProject,
  uid,
  validateProject,
  wallsOf,
  type Floor,
  type Furniture,
  type Point,
  type Project,
  type Room,
} from "./model";
import { sampleProject } from "./sample";
import {
  download,
  listProjects,
  readProject,
  safeName,
  saveProject,
  type SavedProject,
} from "./storage";
import { PlanView, type PlanTool } from "./PlanView";
import { Viewport, type ViewportAPI } from "./Viewport";
import type { SceneOptions, ViewMode } from "./scene";
import "./architecture.css";
import { drawingSvg } from "./drawing";

const PATHS: Record<string, string> = {
  cube: "m12 3 9 5v8l-9 5-9-5V8l9-5Zm0 9 9-4M12 12 3 8m9 4v9",
  plan: "M4 4h16v16H4V4Zm0 8h9V4m0 8v8m0-5h7",
  undo: "M9 5 4 10l5 5M4 10h9a6 6 0 0 1 6 6v3",
  redo: "m15 5 5 5-5 5m5-5h-9a6 6 0 0 0-6 6v3",
  upload: "M12 16V3m-5 5 5-5 5 5M4 15v5h16v-5",
  download: "M12 3v13m-5-5 5 5 5-5M4 17v4h16v-4",
  plus: "M12 4v16M4 12h16",
  focus: "M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5M8 12h8m-4-4v8",
  home: "m3 11 9-8 9 8M5 10v11h14V10m-10 11v-8h6v8",
  measure: "m3 16 13-13 5 5L8 21l-5-5Zm5-5 3 3m1-7 3 3m1-7 3 3",
  sun: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Zm0-6v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2",
  eye: "M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Zm10-3a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z",
  grid: "M3 3h18v18H3V3Zm6 0v18m6-18v18M3 9h18M3 15h18",
  close: "m5 5 14 14M19 5 5 19",
  chevron: "m9 5 7 7-7 7",
  folder: "M3 6h7l2 3h9v11H3V6Z",
  check: "m4 12 5 5L20 6",
  trash: "M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7",
  rotate: "M20 10a8 8 0 1 0-2 8M20 3v7h-7",
  copy: "M8 8h13v13H8V8ZM3 16V3h13",
  walk: "M13 3a2 2 0 1 0 0 4 2 2 0 0 0 0-4ZM8 22l3-8 3 4v4M5 13l5-5h4l3 5h4m-11-5 1 6",
  image: "M3 3h18v18H3V3Zm0 14 6-6 5 5 3-3 4 4M7 7h.01",
  edit: "m4 16 12-12 4 4L8 20H4v-4ZM13 7l4 4",
  door: "M4 21V3h15v18M8 21V5l8 2v14m-4-7h.01",
  window: "M3 3h18v18H3V3Zm9 0v18M3 12h18",
  menu: "M4 6h16M4 12h16M4 18h16",
  info: "M12 11v6m0-10h.01M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Z",
};
function Icon({ name, size = 18 }: { name: string; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={PATHS[name] || PATHS.cube} />
    </svg>
  );
}
function IconButton({
  icon,
  label,
  onClick,
  disabled,
  active,
}: {
  icon: string;
  label: string;
  onClick(): void;
  disabled?: boolean;
  active?: boolean;
}) {
  return (
    <button
      className={`a-icon-btn${active ? " active" : ""}`}
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
    >
      <Icon name={icon} />
    </button>
  );
}
function NumberField({
  label,
  value,
  onCommit,
  min = 0,
  max = 500,
  step = 0.05,
  unit = "m",
}: {
  label: string;
  value: number;
  onCommit(n: number): void;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
}) {
  const [draft, setDraft] = useState(String(+value.toFixed(2)));
  useEffect(() => setDraft(String(+value.toFixed(2))), [value]);
  return (
    <label className="a-number">
      <span>{label}</span>
      <div>
        <input
          type="number"
          value={draft}
          min={min}
          max={max}
          step={step}
          aria-label={label}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={() => {
            const n = Number(draft);
            setDraft(String(+value.toFixed(2)));
            if (draft !== "" && Number.isFinite(n) && n >= min && n <= max)
              onCommit(n);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
          }}
        />
        <em>{unit}</em>
      </div>
    </label>
  );
}
function TextField({
  value,
  label,
  onCommit,
}: {
  value: string;
  label: string;
  onCommit(s: string): void;
}) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  return (
    <input
      className="a-text-input"
      aria-label={label}
      value={draft}
      maxLength={90}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => {
        if (draft.trim() && draft !== value) onCommit(draft.trim());
        else setDraft(value);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
      }}
    />
  );
}
const perimeter = (r: Room) =>
  r.points.reduce(
    (v, p, i) =>
      v +
      Math.hypot(
        p[0] - r.points[(i + 1) % r.points.length][0],
        p[1] - r.points[(i + 1) % r.points.length][1],
      ),
    0,
  );
const sumArea = (p: Project) =>
  p.rooms
    .filter((r) => r.kind !== "outdoor")
    .reduce((n, r) => n + area(r.points), 0);
const money = (v: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(v);
function candidatePosition(f: Furniture, room: Room, others: Furniture[]) {
  const b = bounds(room.points),
    c = roomCenter(room);
  const candidates: Point[] = [c];
  for (let z = b.z + 0.35; z < b.z + b.depth; z += 0.25)
    for (let x = b.x + 0.35; x < b.x + b.width; x += 0.25)
      candidates.push([x, z]);
  candidates.sort(
    (a, b) =>
      Math.hypot(a[0] - c[0], a[1] - c[1]) -
      Math.hypot(b[0] - c[0], b[1] - c[1]),
  );
  return candidates.find(
    ([x, z]) =>
      fits({ ...f, x, z }, room) &&
      others.every(
        (o) =>
          Math.abs(x - o.x) > (f.width + o.width) / 2 + 0.12 ||
          Math.abs(z - o.z) > (f.depth + o.depth) / 2 + 0.12,
      ),
  );
}

class Boundary extends Component<{ children: ReactNode }, { error: boolean }> {
  state = { error: false };
  static getDerivedStateFromError() {
    return { error: true };
  }
  render() {
    return this.state.error ? (
      <div className="a-crash">
        <h1>Your project is still on this device.</h1>
        <p>
          The workspace encountered a problem. Reload to restore the last saved
          version.
        </p>
        <button onClick={() => location.reload()}>Reload workspace</button>
      </div>
    ) : (
      this.props.children
    );
  }
}
export default function ArchitectureApp() {
  return (
    <Boundary>
      <Workspace />
    </Boundary>
  );
}
function Workspace() {
  const [doc, setDoc] = useState<SavedProject>(() => ({
    id: uid(),
    project: sampleProject(),
    savedAt: new Date().toISOString(),
  }));
  const docRef = useRef(doc);
  docRef.current = doc;
  const history = useRef<{ past: Project[]; future: Project[] }>({
    past: [],
    future: [],
  });
  const [ready, setReady] = useState(false),
    [saveState, setSaveState] = useState("Opening project…");
  const [selected, setSelected] = useState<string | null>("family"),
    [objectId, setObjectId] = useState<string | null>(null),
    [view, setView] = useState<"3d" | "2d">("3d"),
    [mode, setMode] = useState<ViewMode>("dollhouse");
  const [labels, setLabels] = useState(false),
    [furniture, setFurniture] = useState(true),
    [grid, setGrid] = useState(true),
    [evening, setEvening] = useState(false),
    [measure, setMeasure] = useState(false),
    [reference, setReference] = useState(false),
    [dimensions, setDimensions] = useState(true);
  const [tab, setTab] = useState<"space" | "furniture" | "project">("space"),
    [tool, setTool] = useState<PlanTool>("select"),
    [draft, setDraft] = useState<Point[]>([]),
    [traceName, setTraceName] = useState("New room"),
    [traceKind, setTraceKind] = useState("bedroom"),
    [knownLength, setKnownLength] = useState("3.8");
  const [modal, setModal] = useState<
      "projects" | "export" | "reference" | null
    >(null),
    [projects, setProjects] = useState<SavedProject[]>([]),
    [toast, setToast] = useState(""),
    [query, setQuery] = useState(""),
    [busy, setBusy] = useState(false);
  const [roomsOpen, setRoomsOpen] = useState(false),
    [inspectorOpen, setInspectorOpen] = useState(() => window.innerWidth > 900);
  const viewport = useRef<ViewportAPI>(null),
    imageInput = useRef<HTMLInputElement>(null),
    jsonInput = useRef<HTMLInputElement>(null);
  const p = doc.project,
    room = p.rooms.find((r) => r.id === selected),
    item = p.furniture.find((f) => f.id === objectId);
  const notice = useCallback((text: string) => {
    setToast(text);
  }, []);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 6500);
    return () => clearTimeout(t);
  }, [toast]);
  useEffect(() => {
    let alive = true;
    listProjects()
      .then((list) => {
        if (!alive) return;
        if (list[0]) {
          try {
            const loaded = {
              ...list[0],
              project: validateProject(list[0].project),
            };
            setDoc(loaded);
            setSelected(loaded.project.rooms[0]?.id || null);
          } catch {
            notice(
              "A saved project could not be read. The reference model has been opened instead.",
            );
          }
        }
      })
      .catch((e) => alive && notice(e.message))
      .finally(() => alive && setReady(true));
    return () => {
      alive = false;
    };
  }, [notice]);
  useEffect(() => {
    document.title = `${p.name} · GenArch`;
    document.documentElement.dataset.theme = "light";
  }, [p.name]);
  useEffect(() => {
    if (!ready) return;
    setSaveState("Saving…");
    const t = setTimeout(
      () =>
        saveProject({ ...doc, savedAt: new Date().toISOString() })
          .then(() => setSaveState("Saved on this device"))
          .catch((e) => {
            setSaveState("Export to keep your work");
            notice(e.message);
          }),
      700,
    );
    return () => clearTimeout(t);
  }, [doc, ready, notice]);
  const commit = useCallback(
    (next: Project) => {
      try {
        const checked = validateProject({
          ...next,
          updatedAt: new Date().toISOString(),
        });
        history.current.past.push(docRef.current.project);
        history.current.past = history.current.past.slice(-60);
        history.current.future = [];
        const updated = { ...docRef.current, project: checked };
        docRef.current = updated;
        setDoc(updated);
        return true;
      } catch (e) {
        notice((e as Error).message);
        return false;
      }
    },
    [notice],
  );
  const change = (f: (p: Project) => Project) =>
    commit(f(docRef.current.project));
  const undo = () => {
    const previous = history.current.past.pop();
    if (!previous) return;
    history.current.future.push(docRef.current.project);
    const next = { ...docRef.current, project: previous };
    docRef.current = next;
    setDoc(next);
  };
  const redo = () => {
    const nextProject = history.current.future.pop();
    if (!nextProject) return;
    history.current.past.push(docRef.current.project);
    const next = { ...docRef.current, project: nextProject };
    docRef.current = next;
    setDoc(next);
  };
  const exportJson = () => {
    const current = docRef.current.project;
    download(
      new Blob([JSON.stringify(current, null, 2)], {
        type: "application/json",
      }),
      `${safeName(current.name)}.genarch.json`,
    );
    notice("Editable project exported. Keep this file as a backup.");
  };
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (
        (e.target as HTMLElement)?.matches(
          "input,textarea,select,[contenteditable]",
        )
      )
        return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        e.shiftKey ? redo() : undo();
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        exportJson();
      }
      if (e.key === "Escape") {
        setDraft([]);
        setTool("select");
        setModal(null);
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  const selectRoom = useCallback((id: string) => {
    setSelected(id);
    setObjectId(null);
    setTab("space");
    setInspectorOpen(true);
    setRoomsOpen(false);
  }, []);
  const selectObject = useCallback((id: string) => {
    setObjectId(id);
    const f = docRef.current.project.furniture.find((f) => f.id === id);
    if (f) setSelected(f.roomId);
    setTab("furniture");
    setInspectorOpen(true);
  }, []);
  const moveObject = useCallback(
    (id: string, x: number, z: number) => {
      const project = docRef.current.project,
        f = project.furniture.find((f) => f.id === id);
      if (!f) return;
      const candidate = { ...f, x, z };
      const target = project.rooms.find((r) => fits(candidate, r));
      if (!target) {
        notice(
          "Keep the entire object inside a room. Try a smaller item or another position.",
        );
        return;
      }
      commit({
        ...project,
        furniture: project.furniture.map((o) =>
          o.id === id ? { ...candidate, roomId: target.id } : o,
        ),
      });
      setSelected(target.id);
    },
    [commit, notice],
  );
  const options = useMemo<SceneOptions>(
    () => ({
      mode,
      labels,
      furniture,
      grid,
      evening,
      measure,
      selected,
      selectedObject: objectId,
    }),
    [mode, labels, furniture, grid, evening, measure, selected, objectId],
  );
  const updateRoom = (partial: Partial<Room>) =>
    change((p) => ({
      ...p,
      rooms: p.rooms.map((r) => (r.id === selected ? { ...r, ...partial } : r)),
    }));
  const updateObject = (partial: Partial<Furniture>) => {
    if (!item) return;
    const candidate = { ...item, ...partial };
    const r = p.rooms.find((r) => r.id === candidate.roomId);
    if (r && !fits(candidate, r)) {
      notice(
        "That size or rotation crosses the room boundary. Move or resize the item first.",
      );
      return;
    }
    change((p) => ({
      ...p,
      furniture: p.furniture.map((f) => (f.id === item.id ? candidate : f)),
    }));
  };
  const addObject = (kind: string) => {
    if (!room) {
      notice("Select a room first.");
      return;
    }
    const def = CATALOGUE.find((c) => c.kind === kind)!;
    const f = { ...def, id: uid(), roomId: room.id, x: 0, z: 0, rotation: 0 };
    const pos = candidatePosition(
      f,
      room,
      p.furniture.filter((f) => f.roomId === room.id && f.kind !== "rug"),
    );
    if (!pos) {
      notice(
        "No clear space for this item. Remove an object or select a larger room.",
      );
      return;
    }
    f.x = pos[0];
    f.z = pos[1];
    change((p) => ({ ...p, furniture: [...p.furniture, f] }));
    setObjectId(f.id);
    setFurniture(true);
  };
  const autoFurnish = () => {
    if (!room) return;
    const kinds: Record<string, string[]> = {
      bedroom: ["bed", "cabinet", "plant"],
      living: ["sofa", "coffee", "chair", "plant"],
      dining: ["table", "chair", "plant"],
      kitchen: ["island", "cabinet"],
      bathroom: ["bath", "cabinet"],
      study: ["desk", "chair", "plant"],
      cinema: ["sofa", "coffee"],
      garage: ["car"],
      outdoor: ["sofa", "coffee", "plant"],
      wardrobe: ["cabinet"],
      utility: ["cabinet"],
      circulation: ["plant"],
    };
    const placed: Furniture[] = [];
    for (const kind of kinds[room.kind] || ["chair", "plant"]) {
      const def = CATALOGUE.find((c) => c.kind === kind)!;
      const f = { ...def, id: uid(), roomId: room.id, x: 0, z: 0, rotation: 0 };
      const pos = candidatePosition(f, room, placed);
      if (pos) placed.push({ ...f, x: pos[0], z: pos[1] });
    }
    if (!placed.length) {
      notice("This room is too small for the available furniture.");
      return;
    }
    change((p) => ({
      ...p,
      furniture: [
        ...p.furniture.filter((f) => f.roomId !== room.id),
        ...placed,
      ],
    }));
    setObjectId(null);
    setFurniture(true);
    notice(
      `Placed ${placed.length} properly sized objects in ${room.name}. Undo is available.`,
    );
  };
  const useProject = async (project: Project, id: string = uid()) => {
    try {
      await saveProject({
        ...docRef.current,
        savedAt: new Date().toISOString(),
      });
    } catch {
      notice(
        "The previous project could not be saved. Export a backup before replacing it.",
      );
      return false;
    }
    const record = {
      id,
      project: validateProject(project),
      savedAt: new Date().toISOString(),
    };
    history.current = { past: [], future: [] };
    docRef.current = record;
    setDoc(record);
    setSelected(project.rooms[0]?.id || null);
    setObjectId(null);
    setDraft([]);
    setModal(null);
    setTool("select");
    setReady(true);
    setTimeout(() => viewport.current?.home(), 100);
    return true;
  };
  const importImage = async (file: File) => {
    setBusy(true);
    try {
      if (
        !["image/png", "image/jpeg", "image/webp"].includes(file.type) ||
        file.size > 15 * 1024 * 1024
      )
        throw new Error("Choose a PNG, JPEG or WebP smaller than 15 MB.");
      const image = await createImageBitmap(file);
      if (image.width * image.height > 40000000) {
        image.close();
        throw new Error(
          "This image is too large. Use an image under 40 megapixels.",
        );
      }
      const canvas = document.createElement("canvas"),
        ratio = Math.min(1, 2000 / Math.max(image.width, image.height));
      canvas.width = Math.round(image.width * ratio);
      canvas.height = Math.round(image.height * ratio);
      canvas
        .getContext("2d")!
        .drawImage(image, 0, 0, canvas.width, canvas.height);
      image.close();
      const next: Project = {
        ...sampleProject(),
        name:
          file.name.replace(/\.[^.]+$/, "").slice(0, 70) ||
          "Untitled residence",
        rooms: [],
        furniture: [],
        openings: [],
        calibrated: false,
        reference: {
          src: canvas.toDataURL("image/png"),
          width: canvas.width / 80,
          height: canvas.height / 80,
          opacity: 0.7,
        },
        provenance:
          "User-uploaded drawing. Scale and room geometry must be calibrated and traced before dimensions can be used.",
      };
      if (!(await useProject(next))) return;
      setView("2d");
      setReference(true);
      setTool("calibrate");
      notice(
        "First set the scale: click the two ends of a known distance, then enter its length.",
      );
    } catch (e) {
      notice((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const importJson = async (file: File) => {
    setBusy(true);
    try {
      if (file.size > 25000000)
        throw new Error("Project files must be under 25 MB.");
      if (!(await useProject(readProject(await file.text())))) return;
      notice("Project imported. Its geometry and materials are editable.");
    } catch (e) {
      notice((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const startTool = (next: PlanTool) => {
    setTool(next);
    setDraft([]);
    setView("2d");
    if (next === "trace") setTraceName(`Room ${p.rooms.length + 1}`);
    if (next === "calibrate") setReference(true);
  };
  const addPoint = (point: Point) => {
    if (tool === "trace") {
      if (draft.length >= 64) {
        notice("A room can have at most 64 corners.");
        return;
      }
      setDraft([...draft, point]);
    } else if (tool === "calibrate")
      setDraft(draft.length >= 2 ? [point] : [...draft, point]);
    else if (tool === "door" || tool === "window") {
      const candidates = wallsOf(p.rooms)
        .map((w) => ({ w, d: distanceToSegment(point, w.a, w.b) }))
        .sort((a, b) => a.d - b.d);
      const candidate = candidates[0];
      if (!candidate || candidate.d > 0.5) {
        notice("Click directly on a wall to place an opening.");
        return;
      }
      const w = candidate.w,
        dx = w.b[0] - w.a[0],
        dz = w.b[1] - w.a[1],
        len = Math.hypot(dx, dz),
        width = tool === "door" ? 0.9 : 1.5;
      if (len < width + 0.15) {
        notice("Choose a longer wall for this opening.");
        return;
      }
      const t = Math.max(
        width / 2 + 0.05,
        Math.min(
          len - width / 2 - 0.05,
          ((point[0] - w.a[0]) * dx + (point[1] - w.a[1]) * dz) / len,
        ),
      );
      const at: Point = [w.a[0] + (dx * t) / len, w.a[1] + (dz * t) / len];
      if (
        p.openings.some(
          (o) =>
            openingOnWall(o, w) &&
            Math.hypot(o.at[0] - at[0], o.at[1] - at[1]) <
              (o.width + width) / 2 + 0.05,
        )
      ) {
        notice(
          "This opening overlaps another one. Choose a clear part of the wall.",
        );
        return;
      }
      change((p) => ({
        ...p,
        openings: [
          ...p.openings,
          {
            id: uid(),
            kind: tool,
            at,
            width,
            height: tool === "door" ? 2.15 : 1.4,
            sill: tool === "door" ? 0 : 0.85,
          },
        ],
      }));
      notice(
        `${tool === "door" ? "Door" : "Window"} added to the wall. It is also cut into the 3D model.`,
      );
    }
  };
  const finishRoom = () => {
    if (draft.length < 3 || area(draft) < 0.5) {
      notice("Trace at least three corners and a room larger than 0.5 m².");
      return;
    }
    const id = uid();
    if (
      !change((p) => ({
        ...p,
        rooms: [
          ...p.rooms,
          {
            id,
            name: traceName.trim() || `Room ${p.rooms.length + 1}`,
            kind: traceKind,
            points: draft,
            floor: traceKind === "bathroom" ? "terrazzo" : "oak",
            color: p.wallColor,
          },
        ],
      }))
    )
      return;
    setSelected(id);
    setDraft([]);
    setTool("select");
    setTab("space");
    setInspectorOpen(true);
  };
  const editOutline = (id: string, points: Point[]) => {
    const candidate = { ...p.rooms.find((r) => r.id === id)!, points };
    if (area(points) < 0.5) {
      notice("Keep the room larger than 0.5 m².");
      return;
    }
    if (
      p.furniture
        .filter((f) => f.roomId === id)
        .some((f) => !fits(f, candidate))
    ) {
      notice(
        "Move furniture away from this corner before changing the outline.",
      );
      return;
    }
    change((p) => ({
      ...p,
      rooms: p.rooms.map((r) => (r.id === id ? candidate : r)),
    }));
  };
  const calibrate = () => {
    const length = Number(knownLength);
    if (draft.length !== 2 || !Number.isFinite(length) || length <= 0) {
      notice("Choose two points and enter a valid length in metres.");
      return;
    }
    const distance = Math.hypot(
      draft[0][0] - draft[1][0],
      draft[0][1] - draft[1][1],
    );
    if (distance < 0.02) {
      notice("The two calibration points are too close.");
      return;
    }
    try {
      commit({
        ...scaleProject(p, length / distance),
        calibrated: true,
        provenance:
          "Scaled from a distance provided by the user. Concept geometry; verify all dimensions before construction.",
      });
      setTool("select");
      setDraft([]);
      notice(
        "Plan calibrated. New dimensions and the 3D model use this scale.",
      );
    } catch (e) {
      notice((e as Error).message);
    }
  };
  const csv = () => {
    const rows = [
      [
        "Space",
        "Type",
        "Area (m2)",
        "Perimeter (m)",
        "Floor finish",
        "Allowance INR/m2",
        "Floor allowance INR",
      ],
      ...p.rooms.map((r) => {
        const rate = p.rates?.[r.floor] ?? FLOORS[r.floor].price;
        return [
          r.name,
          r.kind,
          area(r.points).toFixed(2),
          perimeter(r).toFixed(2),
          FLOORS[r.floor].name,
          String(rate),
          (rate * area(r.points)).toFixed(0),
        ];
      }),
    ];
    download(
      new Blob(
        [
          "\uFEFF" +
            rows
              .map((row) =>
                row
                  .map(
                    (v) =>
                      '"' +
                      (/^[=+@\t\r-]/.test(v) ? "'" : "") +
                      v.replace(/"/g, '""') +
                      '"',
                  )
                  .join(","),
              )
              .join("\r\n"),
        ],
        { type: "text/csv;charset=utf-8" },
      ),
      `${safeName(p.name)}-room-schedule.csv`,
    );
  };
  const export3d = async (kind: "png" | "glb") => {
    setBusy(true);
    try {
      if (view !== "3d") {
        notice("Switch to the 3D model before exporting an image or GLB.");
        return;
      }
      const blob =
        kind === "png"
          ? await viewport.current!.png()
          : await viewport.current!.glb();
      download(blob, `${safeName(p.name)}.${kind}`);
      notice(
        `${kind === "png" ? "Current 3D view" : "Editable 3D geometry"} exported.`,
      );
    } catch (e) {
      notice((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const openProjects = async () => {
    try {
      setProjects(await listProjects());
      setModal("projects");
    } catch (e) {
      notice((e as Error).message);
    }
  };
  const visibleRooms = p.rooms.filter((r) =>
    r.name.toLowerCase().includes(query.toLowerCase()),
  );
  const allowance = p.rooms.reduce(
    (n, r) =>
      n + area(r.points) * (p.rates?.[r.floor] ?? FLOORS[r.floor].price),
    0,
  );
  return (
    <div className="arch-shell" data-testid="architecture-app">
      <header className="a-header">
        <a href="/" className="a-brand" aria-label="GenArch architecture home">
          <img src="/brand/genarch-logo.svg" width="35" height="36" alt="" aria-hidden="true" />
          <b>
            GenArch<span>ARCHITECTURE LAB</span>
          </b>
        </a>
        <div className="a-project-title">
          <TextField
            value={p.name}
            label="Project name"
            onCommit={(name) => change((p) => ({ ...p, name }))}
          />
          <span className="a-save">
            <i className={saveState.startsWith("Saved") ? "saved" : ""} />
            {saveState}
          </span>
        </div>
        <div className="a-header-actions">
          <button aria-label="Projects" onClick={openProjects}>
            <Icon name="folder" />
            <span>Projects</span>
          </button>
          <div className="a-history">
            <IconButton
              icon="undo"
              label="Undo (Ctrl Z)"
              onClick={undo}
              disabled={!history.current.past.length}
            />
            <IconButton
              icon="redo"
              label="Redo (Ctrl Shift Z)"
              onClick={redo}
              disabled={!history.current.future.length}
            />
          </div>
          <button
            aria-label="Import floor plan"
            onClick={() => imageInput.current?.click()}
            disabled={busy}
          >
            <Icon name="upload" />
            <span>Import plan</span>
          </button>
          <button
            className="a-primary"
            aria-label="Export project"
            onClick={() => setModal("export")}
          >
            <Icon name="download" />
            <span>Export</span>
          </button>
        </div>
      </header>
      <div className="a-mobile-tools">
        <button onClick={() => setRoomsOpen(!roomsOpen)}>
          <Icon name="menu" />
          Spaces
        </button>
        <span>
          {p.rooms.length} spaces · {sumArea(p).toFixed(0)} m²
        </span>
        <button onClick={() => setInspectorOpen(!inspectorOpen)}>
          <Icon name="edit" />
          Properties
        </button>
      </div>
      <div className="a-workspace">
        <aside className={`a-sidebar${roomsOpen ? " is-open" : ""}`}>
          <div className="a-sidebar-title">
            <span>PROJECT SPACES</span>
            <b>{p.rooms.length}</b>
          </div>
          <label className="a-search">
            <svg
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
            >
              <circle cx="10" cy="10" r="6" />
              <path d="m15 15 6 6" />
            </svg>
            <input
              placeholder="Find a space…"
              aria-label="Find a space"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <div className="a-room-list">
            {visibleRooms.map((r) => (
              <button
                key={r.id}
                className={selected === r.id ? "selected" : ""}
                onClick={() => selectRoom(r.id)}
                onDoubleClick={() => {
                  setView("3d");
                  viewport.current?.focus(r.id);
                }}
                data-testid={`space-${r.id}`}
              >
                <span className={`a-room-symbol kind-${r.kind}`}>
                  <Icon
                    name={
                      r.kind === "outdoor"
                        ? "sun"
                        : r.kind === "circulation"
                          ? "door"
                          : r.kind === "study"
                            ? "edit"
                            : "plan"
                    }
                    size={16}
                  />
                </span>
                <span>
                  <b>{r.name}</b>
                  <small>
                    {r.kind.replace(/\b\w/g, (s) => s.toUpperCase())}
                  </small>
                </span>
                <em>
                  {area(r.points).toFixed(1)}
                  <small>m²</small>
                </em>
              </button>
            ))}
            {!p.rooms.length && (
              <p className="a-empty">
                Calibrate your drawing, then trace the corners of each room.
              </p>
            )}
          </div>
          <button className="a-add-room" onClick={() => startTool("trace")}>
            <Icon name="plus" />
            Draw a new space
          </button>
          <div className="a-source-card">
            <button
              onClick={() => setModal("reference")}
              aria-label="Review original floor plan"
            >
              <img src={p.reference.src} alt="Your original floor plan" />
              <span>
                <b>Source drawing</b>
                <small>
                  {p.calibrated ? "Reference scale set" : "Calibration needed"}
                </small>
              </span>
              <Icon name="chevron" size={15} />
            </button>
            <p>
              <Icon name="info" size={13} />
              Concept reconstruction. Verify dimensions before construction.
            </p>
          </div>
          <a className="a-old-studio" href="/redesign">
            Open photo room studio <Icon name="chevron" size={14} />
          </a>
        </aside>
        <main className="a-stage">
          <div className="a-stage-top">
            <div className="a-view-tabs" aria-label="View mode">
              <button
                className={view === "2d" ? "active" : ""}
                onClick={() => {
                  setView("2d");
                  setMeasure(false);
                }}
              >
                <Icon name="plan" />
                2D plan
              </button>
              <button
                className={view === "3d" && mode !== "walk" ? "active" : ""}
                onClick={() => {
                  setView("3d");
                  if (mode === "walk") setMode("dollhouse");
                  setTool("select");
                }}
              >
                <Icon name="cube" />
                3D model
              </button>
              <button
                className={view === "3d" && mode === "walk" ? "active" : ""}
                onClick={() => {
                  setView("3d");
                  setMode("walk");
                  setLabels(false);
                  setTool("select");
                }}
              >
                <Icon name="walk" />
                Walkthrough
              </button>
            </div>
            <div className="a-model-state">
              <span />
              {view === "3d" ? "LIVE 3D" : "EDITABLE PLAN"}
            </div>
          </div>
          <div className="a-stage-tools">
            {view === "3d" ? (
              <>
                <div className="a-small-segment">
                  <button
                    className={mode === "dollhouse" ? "active" : ""}
                    onClick={() => setMode("dollhouse")}
                  >
                    Cutaway
                  </button>
                  <button
                    className={mode === "full" ? "active" : ""}
                    onClick={() => setMode("full")}
                  >
                    Full walls
                  </button>
                </div>
                {mode !== "walk" && (
                  <button onClick={() => viewport.current?.home(true)} title="View the whole model from above">
                    <Icon name="plan" size={15} /> Overhead
                  </button>
                )}
                <label>
                  <input
                    type="checkbox"
                    checked={labels}
                    onChange={(e) => setLabels(e.target.checked)}
                  />
                  Room labels
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={furniture}
                    onChange={(e) => setFurniture(e.target.checked)}
                  />
                  Furniture
                </label>
                <IconButton
                  icon="sun"
                  label="Toggle evening sunlight"
                  onClick={() => setEvening(!evening)}
                  active={evening}
                />
              </>
            ) : (
              <>
                <button
                  className={tool === "select" ? "active" : ""}
                  onClick={() => startTool("select")}
                >
                  Select
                </button>
                <button
                  className={tool === "trace" ? "active" : ""}
                  onClick={() => startTool("trace")}
                >
                  <Icon name="plus" size={15} />
                  Draw room
                </button>
                <button
                  className={tool === "calibrate" ? "active" : ""}
                  onClick={() => startTool("calibrate")}
                >
                  <Icon name="measure" size={15} />
                  Set scale
                </button>
                <button
                  className={tool === "door" ? "active" : ""}
                  onClick={() => startTool("door")}
                >
                  <Icon name="door" size={15} />
                  Door
                </button>
                <button
                  className={tool === "window" ? "active" : ""}
                  onClick={() => startTool("window")}
                >
                  <Icon name="window" size={15} />
                  Window
                </button>
                <label>
                  <input
                    type="checkbox"
                    checked={reference}
                    onChange={(e) => setReference(e.target.checked)}
                  />
                  Source
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={dimensions}
                    onChange={(e) => setDimensions(e.target.checked)}
                  />
                  Dimensions
                </label>
              </>
            )}
          </div>
          <div className="a-canvas-area">
            {!ready ? (
              <div className="a-opening">
                <span className="a-spinner" />
                Opening your workspace…
              </div>
            ) : view === "3d" ? (
              <Viewport
                ref={viewport}
                project={p}
                options={options}
                events={{ selectRoom, selectObject, moveObject, notice }}
              />
            ) : (
              <PlanView
                project={p}
                selected={selected}
                selectedObject={objectId}
                tool={tool}
                reference={reference}
                dimensions={dimensions}
                draft={draft}
                onPoint={addPoint}
                onSelect={selectRoom}
                onSelectObject={selectObject}
                onMoveObject={moveObject}
                onEdit={editOutline}
              />
            )}
            {tool === "trace" && view === "2d" && (
              <div className="a-draw-bar">
                <span>
                  <b>Trace room corners</b>
                  <small>
                    {draft.length} points · Click around the inside edge
                  </small>
                </span>
                <input
                  aria-label="New room name"
                  value={traceName}
                  onChange={(e) => setTraceName(e.target.value)}
                  placeholder="Room name"
                />
                <select
                  aria-label="New room type"
                  value={traceKind}
                  onChange={(e) => setTraceKind(e.target.value)}
                >
                  {[
                    "bedroom",
                    "living",
                    "dining",
                    "kitchen",
                    "bathroom",
                    "study",
                    "outdoor",
                    "garage",
                    "circulation",
                  ].map((k) => (
                    <option key={k}>{k}</option>
                  ))}
                </select>
                <button
                  className="a-primary"
                  disabled={draft.length < 3}
                  onClick={finishRoom}
                >
                  Finish room
                </button>
                <IconButton
                  icon="close"
                  label="Cancel tracing"
                  onClick={() => startTool("select")}
                />
              </div>
            )}
            {tool === "calibrate" && view === "2d" && (
              <div className="a-draw-bar">
                <span>
                  <b>Set a known distance</b>
                  <small>
                    {draft.length < 2
                      ? "Click the two ends of a dimension on the drawing"
                      : "Enter that distance in metres"}
                  </small>
                </span>
                <input
                  aria-label="Known distance in metres"
                  type="number"
                  value={knownLength}
                  min=".1"
                  step=".1"
                  onChange={(e) => setKnownLength(e.target.value)}
                />
                <span>m</span>
                <button
                  className="a-primary"
                  disabled={draft.length !== 2}
                  onClick={calibrate}
                >
                  Apply scale
                </button>
                <IconButton
                  icon="close"
                  label="Cancel calibration"
                  onClick={() => startTool("select")}
                />
              </div>
            )}
            {(tool === "door" || tool === "window" || tool === "edit") &&
              view === "2d" && (
                <div className="a-tool-hint">
                  {tool === "edit"
                    ? "Drag a corner handle to edit the selected room. Furniture must remain inside."
                    : `Click a wall to add a ${tool}.`}
                  <button onClick={() => startTool("select")}>Done</button>
                </div>
              )}
            <div className="a-scene-caption">
              <span className="a-caption-line" />
              <div>
                <b>{p.name}</b>
                <small>
                  {p.rooms.length} spaces · {sumArea(p).toFixed(1)} m² internal
                  concept area
                </small>
              </div>
            </div>
            <div className="a-viewport-controls">
              {view === "3d" && (
                <>
                  <IconButton
                    icon="home"
                    label="Fit whole building"
                    onClick={() => viewport.current?.home()}
                  />
                  <IconButton
                    icon="focus"
                    label="Focus selected room"
                    onClick={() =>
                      selected && viewport.current?.focus(selected)
                    }
                    disabled={!selected}
                  />
                  <span />
                  <IconButton
                    icon="measure"
                    label="Measure two points in 3D"
                    active={measure}
                    onClick={() => {
                      setMeasure(!measure);
                      notice(
                        measure
                          ? "Measurement tool off."
                          : "Click two points on the floor to measure.",
                      );
                    }}
                  />
                  <IconButton
                    icon="grid"
                    label="Toggle ground grid"
                    active={grid}
                    onClick={() => setGrid(!grid)}
                  />
                </>
              )}
              {view === "2d" && (
                <button onClick={() => setReference(!reference)}>
                  <Icon name="image" size={16} />
                  {reference ? "Hide" : "Show"} drawing
                </button>
              )}
            </div>
            <div className="a-navigation-hint">
              {view === "3d"
                ? mode === "walk"
                  ? "Click the view · WASD to walk · Drag to look"
                  : "Drag to orbit · Scroll to zoom · Right-drag to pan"
                : "Select a room · Select an object, then drag to move"}
            </div>
          </div>
          <footer className="a-statusbar">
            <span>
              <i />
              {p.calibrated
                ? "Approximate source scale · metres"
                : "Scale not confirmed · calibrate before using dimensions"}
            </span>
            <span>LOCAL-FIRST · NO API KEYS</span>
          </footer>
        </main>
        <aside className={`a-inspector${inspectorOpen ? " is-open" : ""}`}>
          <div className="a-inspector-tabs">
            {(["space", "furniture", "project"] as const).map((t) => (
              <button
                key={t}
                className={tab === t ? "active" : ""}
                onClick={() => setTab(t)}
              >
                {t === "space"
                  ? "Space"
                  : t === "furniture"
                    ? "Furniture"
                    : "Project"}
              </button>
            ))}
            <button
              className="a-close-inspector"
              aria-label="Close properties"
              onClick={() => setInspectorOpen(false)}
            >
              <Icon name="close" size={16} />
            </button>
          </div>
          <div className="a-inspector-content">
            {tab === "space" &&
              (room ? (
                <>
                  <div className="a-eyebrow">SPACE PROPERTIES</div>
                  <TextField
                    value={room.name}
                    label="Room name"
                    onCommit={(name) => updateRoom({ name })}
                  />
                  <select
                    className="a-select"
                    aria-label="Room type"
                    value={room.kind}
                    onChange={(e) => updateRoom({ kind: e.target.value })}
                  >
                    {[
                      "bedroom",
                      "living",
                      "dining",
                      "kitchen",
                      "bathroom",
                      "study",
                      "cinema",
                      "garage",
                      "outdoor",
                      "wardrobe",
                      "utility",
                      "circulation",
                    ].map((k) => (
                      <option key={k}>{k}</option>
                    ))}
                  </select>
                  <div className="a-room-metrics">
                    <div>
                      <b>
                        {area(room.points).toFixed(1)}
                        <small>m²</small>
                      </b>
                      <span>Floor area</span>
                    </div>
                    <div>
                      <b>
                        {perimeter(room).toFixed(1)}
                        <small>m</small>
                      </b>
                      <span>Perimeter</span>
                    </div>
                  </div>
                  {room.note && <p className="a-source-note">{room.note}</p>}
                  <section>
                    <h3>Floor material</h3>
                    <div className="a-materials">
                      {Object.entries(FLOORS).map(([key, m]) => (
                        <button
                          key={key}
                          className={room.floor === key ? "active" : ""}
                          aria-label={m.name}
                          aria-pressed={room.floor === key}
                          onClick={() => updateRoom({ floor: key as Floor })}
                        >
                          <span
                            style={{ backgroundColor: m.color }}
                            className={`floor-${key}`}
                          >
                            {room.floor === key && (
                              <Icon name="check" size={16} />
                            )}
                          </span>
                          <small>{m.name}</small>
                        </button>
                      ))}
                    </div>
                  </section>
                  <section>
                    <h3>Wall finish</h3>
                    <div className="a-colors">
                      {[
                        "#eeeae2",
                        "#d7d9cd",
                        "#c7b7a2",
                        "#a6b4ad",
                        "#c3b6b2",
                        "#f6f4ed",
                      ].map((c) => (
                        <button
                          key={c}
                          style={{ background: c }}
                          aria-label={`Wall color ${c}`}
                          className={room.color === c ? "active" : ""}
                          onClick={() => updateRoom({ color: c })}
                        />
                      ))}
                      <label
                        className="a-custom-color"
                        title="Custom wall color"
                      >
                        <input
                          type="color"
                          value={room.color}
                          aria-label="Custom wall color"
                          onChange={(e) =>
                            updateRoom({ color: e.target.value })
                          }
                        />
                        <Icon name="plus" size={14} />
                      </label>
                    </div>
                  </section>
                  <section>
                    <h3>Make it yours</h3>
                    <button className="a-wide-button" onClick={autoFurnish}>
                      <Icon name="cube" />
                      Furnish this space
                      <small>Fits real object dimensions</small>
                    </button>
                    <button
                      className="a-wide-button"
                      onClick={() => {
                        setView("3d");
                        setTimeout(() => viewport.current?.focus(room.id), 60);
                      }}
                    >
                      <Icon name="focus" />
                      Focus room in 3D
                    </button>
                    <button
                      className="a-wide-button"
                      onClick={() => startTool("edit")}
                    >
                      <Icon name="edit" />
                      Edit room outline
                    </button>
                  </section>
                  <section>
                    <h3>Finish allowance</h3>
                    <NumberField
                      label="Assumed floor rate"
                      value={p.rates?.[room.floor] ?? FLOORS[room.floor].price}
                      min={0}
                      max={1000000}
                      step={100}
                      unit="₹/m²"
                      onCommit={(n) =>
                        change((p) => ({
                          ...p,
                          rates: { ...p.rates, [room.floor]: n },
                        }))
                      }
                    />
                    <p className="a-allowance">
                      {money(
                        area(room.points) *
                          (p.rates?.[room.floor] ?? FLOORS[room.floor].price),
                      )}
                      <small>
                        Illustrative floor finish only. Set your own rate.
                      </small>
                    </p>
                  </section>
                  <button
                    className="a-delete"
                    onClick={() => {
                      const remaining = p.rooms.filter((r) => r.id !== room.id),
                        walls = wallsOf(remaining);
                      change((p) => ({
                        ...p,
                        rooms: remaining,
                        furniture: p.furniture.filter(
                          (f) => f.roomId !== room.id,
                        ),
                        openings: p.openings.filter((o) =>
                          walls.some((w) => openingOnWall(o, w)),
                        ),
                      }));
                      setSelected(remaining[0]?.id || null);
                      setObjectId(null);
                    }}
                  >
                    <Icon name="trash" size={15} />
                    Remove room · undo available
                  </button>
                </>
              ) : (
                <div className="a-empty">
                  <Icon name="plan" size={28} />
                  <h3>Select a space</h3>
                  <p>Click a room in the model or trace one on your drawing.</p>
                  <button
                    className="a-primary"
                    onClick={() => startTool("trace")}
                  >
                    Draw a room
                  </button>
                </div>
              ))}
            {tab === "furniture" && (
              <>
                {item && (
                  <section className="a-object-properties">
                    <div className="a-eyebrow">SELECTED OBJECT</div>
                    <h2>{CATALOGUE.find((c) => c.kind === item.kind)?.name}</h2>
                    <p className="a-muted">
                      Drag the selected item in the model or edit its position.
                    </p>
                    <div className="a-field-grid">
                      <NumberField
                        label="Width"
                        value={item.width}
                        min={0.1}
                        max={12}
                        onCommit={(width) => updateObject({ width })}
                      />
                      <NumberField
                        label="Depth"
                        value={item.depth}
                        min={0.1}
                        max={12}
                        onCommit={(depth) => updateObject({ depth })}
                      />
                      <NumberField
                        label="Position X"
                        value={item.x}
                        min={-100}
                        onCommit={(x) => moveObject(item.id, x, item.z)}
                      />
                      <NumberField
                        label="Position Y"
                        value={item.z}
                        min={-100}
                        onCommit={(z) => moveObject(item.id, item.x, z)}
                      />
                      <NumberField
                        label="Rotation"
                        value={
                          ((((item.rotation * 180) / Math.PI) % 360) + 360) %
                          360
                        }
                        min={0}
                        max={360}
                        step={15}
                        unit="°"
                        onCommit={(n) =>
                          updateObject({ rotation: (n * Math.PI) / 180 })
                        }
                      />
                      <label className="a-number">
                        <span>Upholstery</span>
                        <input
                          type="color"
                          value={item.color}
                          aria-label="Object color"
                          onChange={(e) =>
                            updateObject({ color: e.target.value })
                          }
                        />
                      </label>
                    </div>
                    <div className="a-object-actions">
                      <button
                        onClick={() =>
                          updateObject({
                            rotation:
                              (item.rotation + Math.PI / 2) % (Math.PI * 2),
                          })
                        }
                      >
                        <Icon name="rotate" size={15} />
                        Rotate
                      </button>
                      <button onClick={() => addObject(item.kind)}>
                        <Icon name="copy" size={15} />
                        Duplicate
                      </button>
                      <button
                        className="danger"
                        onClick={() => {
                          change((p) => ({
                            ...p,
                            furniture: p.furniture.filter(
                              (f) => f.id !== item.id,
                            ),
                          }));
                          setObjectId(null);
                        }}
                      >
                        <Icon name="trash" size={15} />
                        Delete
                      </button>
                    </div>
                  </section>
                )}
                <div className="a-eyebrow">OBJECT LIBRARY</div>
                <h2>Bring the space to life.</h2>
                <p className="a-muted">
                  Select a room, then add an object. Everything is editable.
                </p>
                <div className="a-catalogue">
                  {CATALOGUE.map((c) => (
                    <button
                      key={c.kind}
                      onClick={() => addObject(c.kind)}
                      disabled={!room}
                      aria-label={`Add ${c.name}`}
                    >
                      <span className={`a-object-art art-${c.kind}`}>
                        <i style={{ background: c.color }} />
                        <Icon
                          name={
                            c.kind === "plant"
                              ? "sun"
                              : c.kind === "rug"
                                ? "grid"
                                : "cube"
                          }
                          size={25}
                        />
                        <b>+</b>
                      </span>
                      <strong>{c.name}</strong>
                      <small>
                        {c.width} × {c.depth} m
                      </small>
                    </button>
                  ))}
                </div>
                {room && (
                  <section>
                    <h3>In {room.name}</h3>
                    <div className="a-object-list">
                      {p.furniture
                        .filter((f) => f.roomId === room.id)
                        .map((f) => (
                          <button
                            key={f.id}
                            className={objectId === f.id ? "active" : ""}
                            onClick={() => selectObject(f.id)}
                          >
                            <Icon name="cube" size={14} />
                            {CATALOGUE.find((c) => c.kind === f.kind)?.name}
                            <Icon name="chevron" size={13} />
                          </button>
                        ))}
                    </div>
                  </section>
                )}
              </>
            )}
            {tab === "project" && (
              <>
                <div className="a-eyebrow">BUILDING ENVELOPE</div>
                <h2>A real spatial model.</h2>
                <p className="a-muted">
                  Edit the building geometry and keep a portable copy of your
                  work.
                </p>
                <div className="a-field-grid">
                  <NumberField
                    label="Wall height"
                    value={p.wallHeight}
                    min={2}
                    max={5}
                    step={0.1}
                    onCommit={(wallHeight) =>
                      change((p) => ({ ...p, wallHeight }))
                    }
                  />
                  <NumberField
                    label="Wall thickness"
                    value={p.wallThickness}
                    min={0.08}
                    max={0.6}
                    step={0.02}
                    onCommit={(wallThickness) =>
                      change((p) => ({ ...p, wallThickness }))
                    }
                  />
                </div>
                <section>
                  <h3>Design direction</h3>
                  <div className="a-presets">
                    {[
                      {
                        name: "Warm minimal",
                        floor: "oak",
                        wall: "#eeeae2",
                        cloth: "#d7c9b4",
                      },
                      {
                        name: "Quiet gallery",
                        floor: "concrete",
                        wall: "#f6f4ed",
                        cloth: "#a6b4ad",
                      },
                      {
                        name: "Earth & timber",
                        floor: "walnut",
                        wall: "#d6c6ae",
                        cloth: "#b68b69",
                      },
                    ].map((t) => (
                      <button
                        key={t.name}
                        onClick={() =>
                          change((p) => ({
                            ...p,
                            wallColor: t.wall,
                            rooms: p.rooms.map((r) => ({
                              ...r,
                              color: t.wall,
                              floor: [
                                "bathroom",
                                "utility",
                                "garage",
                                "outdoor",
                              ].includes(r.kind)
                                ? r.floor
                                : (t.floor as Floor),
                            })),
                            furniture: p.furniture.map((f) =>
                              ["sofa", "chair"].includes(f.kind)
                                ? { ...f, color: t.cloth }
                                : f,
                            ),
                          }))
                        }
                      >
                        <span
                          style={{
                            background: `linear-gradient(135deg,${FLOORS[t.floor as Floor].color} 50%,${t.wall} 50%)`,
                          }}
                        />
                        {t.name}
                      </button>
                    ))}
                  </div>
                </section>
                <section>
                  <h3>Plan & scale</h3>
                  <button
                    className="a-wide-button"
                    onClick={() => startTool("calibrate")}
                  >
                    <Icon name="measure" />
                    Calibrate from a known dimension
                  </button>
                  <label className="a-range">
                    Source drawing opacity
                    <span>{Math.round(p.reference.opacity * 100)}%</span>
                    <input
                      type="range"
                      min=".1"
                      max="1"
                      step=".05"
                      value={p.reference.opacity}
                      onChange={(e) =>
                        change((p) => ({
                          ...p,
                          reference: {
                            ...p.reference,
                            opacity: Number(e.target.value),
                          },
                        }))
                      }
                    />
                  </label>
                </section>
                <section className="a-project-summary">
                  <h3>Project schedule</h3>
                  <p>
                    <span>Internal concept area</span>
                    <b>{sumArea(p).toFixed(1)} m²</b>
                  </p>
                  <p>
                    <span>Spaces / objects</span>
                    <b>
                      {p.rooms.length} / {p.furniture.length}
                    </b>
                  </p>
                  <p>
                    <span>Floor allowances</span>
                    <b>{money(allowance)}</b>
                  </p>
                  <small>
                    Assumed finish rates only. Excludes structure, furniture,
                    labour, taxes and services. Not a quotation.
                  </small>
                  <button className="a-wide-button" onClick={csv}>
                    <Icon name="download" />
                    Download room schedule
                  </button>
                </section>
                <p className="a-provenance">
                  <Icon name="info" size={15} />
                  {p.provenance}
                </p>
              </>
            )}
          </div>
          <div className="a-inspector-footer">
            <Icon name="check" size={14} />
            Private by default. Saved in your browser.
          </div>
        </aside>
      </div>
      <input
        ref={imageInput}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void importImage(f);
          e.target.value = "";
        }}
      />
      <input
        ref={jsonInput}
        type="file"
        accept=".json"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void importJson(f);
          e.target.value = "";
        }}
      />
      {toast && (
        <div className="a-toast" role="status">
          <Icon name="info" size={17} />
          <span>{toast}</span>
          <button aria-label="Dismiss message" onClick={() => setToast("")}>
            <Icon name="close" size={14} />
          </button>
        </div>
      )}
      {modal && (
        <div className="a-modal-backdrop" onClick={() => setModal(null)}>
          <section
            className={`a-modal ${modal === "reference" ? "a-reference-modal" : ""}`}
            role="dialog"
            aria-modal="true"
            aria-label={
              modal === "projects"
                ? "Your projects"
                : modal === "export"
                  ? "Export project"
                  : "Source floor plan"
            }
            onClick={(e) => e.stopPropagation()}
          >
            <header>
              <div>
                <span className="a-eyebrow">GENARCH WORKSPACE</span>
                <h2>
                  {modal === "projects"
                    ? "Your projects. Your device."
                    : modal === "export"
                      ? "Take your work further."
                      : "The drawing behind the model."}
                </h2>
              </div>
              <IconButton
                icon="close"
                label="Close dialog"
                onClick={() => setModal(null)}
              />
            </header>
            {modal === "projects" ? (
              <>
                <p className="a-muted">
                  Projects stay in this browser. Export a JSON file to back up
                  or move a project.
                </p>
                <div className="a-project-actions">
                  <button
                    className="a-primary"
                    onClick={() => void useProject(sampleProject())}
                  >
                    <Icon name="plus" />
                    New reference project
                  </button>
                  <button onClick={() => jsonInput.current?.click()}>
                    <Icon name="upload" />
                    Import project JSON
                  </button>
                </div>
                <div className="a-saved-list">
                  {projects.map((saved) => (
                    <button
                      key={saved.id}
                      onClick={() => void useProject(saved.project, saved.id)}
                    >
                      <span className="a-saved-icon">
                        <Icon name="cube" size={24} />
                      </span>
                      <span>
                        <b>{saved.project.name}</b>
                        <small>
                          {saved.project.rooms.length} spaces ·{" "}
                          {new Date(saved.savedAt).toLocaleString()}
                        </small>
                      </span>
                      <Icon name="chevron" />
                    </button>
                  ))}
                  {!projects.length && (
                    <p className="a-empty">
                      This project will appear here after its first save.
                    </p>
                  )}
                </div>
              </>
            ) : modal === "export" ? (
              <>
                <p className="a-muted">
                  Your geometry is real and portable. Choose how you want to use
                  it.
                </p>
                <div className="a-export-grid">
                  <button
                    onClick={() =>
                      download(
                        new Blob([drawingSvg(p)], { type: "image/svg+xml" }),
                        `${safeName(p.name)}-floor-plan.svg`,
                      )
                    }
                  >
                    <Icon name="plan" size={26} />
                    <b>Vector floor plan</b>
                    <span>SVG · scalable drawing with real geometry</span>
                  </button>
                  <button onClick={exportJson}>
                    <Icon name="folder" size={26} />
                    <b>Editable project</b>
                    <span>JSON · rooms, furniture and materials</span>
                  </button>
                  <button
                    onClick={() => void export3d("glb")}
                    disabled={busy || view !== "3d"}
                  >
                    <Icon name="cube" size={26} />
                    <b>3D model</b>
                    <span>GLB · Blender, Three.js and other tools</span>
                  </button>
                  <button
                    onClick={() => void export3d("png")}
                    disabled={busy || view !== "3d"}
                  >
                    <Icon name="image" size={26} />
                    <b>Current 3D view</b>
                    <span>PNG · the view you composed</span>
                  </button>
                  <button onClick={csv}>
                    <Icon name="plan" size={26} />
                    <b>Room schedule</b>
                    <span>CSV · dimensions and floor allowances</span>
                  </button>
                </div>
                <p className="a-export-note">
                  Concept-model dimensions are approximate. This is a design and
                  review workspace, not a permit-ready drawing set.
                </p>
              </>
            ) : (
              <>
                <div className="a-reference-image">
                  <img
                    src={p.reference.src}
                    alt="Original user-supplied floor plan"
                  />
                </div>
                <p className="a-muted">{p.provenance}</p>
                <button
                  className="a-primary"
                  onClick={() => {
                    setModal(null);
                    setView("2d");
                    setReference(true);
                  }}
                >
                  Compare with the editable plan
                </button>
              </>
            )}
          </section>
        </div>
      )}
    </div>
  );
}

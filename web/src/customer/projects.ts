import { useStore, isCustom } from "../store";
import { loadRoom, setCustomAssets } from "../loader";
import { makeCustomAssets, photoToCanvas } from "../custom";

type State = ReturnType<typeof useStore.getState>;
export interface Project {
  id: string;
  name: string;
  roomId: string;
  updatedAt: number;
  source: Blob;
  preview: Blob;
  result?: Blob;
  choices: State["choices"][string];
  drawn: State["drawn"][string];
  versions: State["versions"][string];
  current: number;
  requests: string[];
}
let active: string | undefined;
export function newProject() {
  active = undefined;
}
const announce = () =>
  window.dispatchEvent(new Event("genarch-projects-changed"));
async function database() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("genarch-customer-projects", 1);
    request.onupgradeneeded = () =>
      request.result.createObjectStore("projects", { keyPath: "id" });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(
        Error(
          "Device storage is unavailable. Download your design to keep it.",
        ),
      );
  });
}
async function transaction<T>(
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await database();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("projects", mode),
      req = run(tx.objectStore("projects"));
    tx.oncomplete = () => {
      db.close();
      resolve(req.result);
    };
    tx.onerror = () => {
      db.close();
      reject(
        Error(
          "Could not save on this device. Storage may be full or blocked. Download a copy instead.",
        ),
      );
    };
    tx.onabort = () => {
      db.close();
      reject(Error("Saving was interrupted. Please try again."));
    };
  });
}
export const listProjects = () =>
  transaction<Project[]>("readonly", (store) => store.getAll()).then((items) =>
    items.sort((a, b) => b.updatedAt - a.updatedAt),
  );
export async function deleteProject(id: string) {
  await transaction("readwrite", (store) => store.delete(id));
  if (active === id) active = undefined;
  announce();
}
const blobFromCanvas = (canvas: HTMLCanvasElement) =>
  new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (blob) =>
        blob
          ? resolve(blob)
          : reject(Error("Could not prepare the room image.")),
      "image/jpeg",
      0.9,
    ),
  );
export async function saveProject(result?: Blob) {
  const s = useStore.getState(),
    roomId = s.roomId;
  const canvas = document.querySelector<HTMLCanvasElement>(
    '[data-testid="composite"]',
  );
  if (!canvas) throw Error("Open a room before saving a project.");
  const assets = await loadRoom(roomId),
    existing = active
      ? await transaction<Project | undefined>("readonly", (store) =>
          store.get(active!),
        )
      : undefined;
  const project: Project = {
    id: existing?.id || crypto.randomUUID(),
    name:
      existing?.name || s.rooms.find((r) => r.id === roomId)?.name || "My room",
    roomId,
    updatedAt: Date.now(),
    source: await blobFromCanvas(assets.base),
    preview: result || (await blobFromCanvas(canvas)),
    result: result || existing?.result,
    choices: structuredClone(s.choices[roomId] || {}),
    drawn: structuredClone(s.drawn[roomId] || []),
    versions: structuredClone(s.versions[roomId]?.length?s.versions[roomId]:[{label:'Original',choices:{}}]),
    current: s.verCur[roomId] || 0,
    requests: [...(s.requests[roomId] || [])],
  };
  await transaction("readwrite", (store) => store.put(project));
  active = project.id;
  announce();
  return project;
}
export async function renameProject(project: Project, name: string) {
  const trimmed = name.trim().slice(0, 70);
  if (!trimmed) throw Error("Give your project a name.");
  await transaction("readwrite", (store) =>
    store.put({ ...project, name: trimmed, updatedAt: Date.now() }),
  );
  announce();
}
export async function openProject(project: Project) {
  const roomId = isCustom(project.roomId)
    ? `custom-${project.id}`
    : project.roomId;
  if (isCustom(roomId)) {
    const canvas = await photoToCanvas(
      new File([project.source], "room.jpg", { type: "image/jpeg" }),
    );
    setCustomAssets(
      await makeCustomAssets(canvas, project.name, roomId),
      roomId,
    );
  }
  useStore.setState((s) => ({
    roomId,
    screen: "room",
    selectedId: null,
    chooser: null,
    category: null,
    drawMode: false,
    compare: false,
    rooms: [
      ...s.rooms.filter((r) => r.id !== roomId),
      { id: roomId, name: project.name },
    ],
    choices: { ...s.choices, [roomId]: project.choices },
    drawn: { ...s.drawn, [roomId]: project.drawn },
    versions: { ...s.versions, [roomId]: project.versions?.length?project.versions:[{label:'Original',choices:{}}] },
    verCur: { ...s.verCur, [roomId]: project.current },
    requests: { ...s.requests, [roomId]: project.requests },
    undo: [],
    redo: [],
  }));
  active = project.id;
}
export function downloadBlob(blob: Blob, name = "GenArch-room-design.jpg") {
  const url = URL.createObjectURL(blob),
    link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
export async function shareProject(project: Project) {
  const file = new File(
    [project.result || project.preview],
    "GenArch-room-design.jpg",
    { type: "image/jpeg" },
  );
  if (navigator.canShare?.({ files: [file] }))
    await navigator.share({ title: project.name, files: [file] });
  else {
    downloadBlob(file);
    return "Image downloaded. Share the saved image with your client or family.";
  }
  return "Shared using your device.";
}

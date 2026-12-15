import { validateProject, type RoomProject } from "./model";
const open = () =>
  new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open("genarch-photo-studio", 1);
    req.onupgradeneeded = () =>
      req.result.createObjectStore("projects", { keyPath: "id" });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () =>
      reject(
        Error(
          "Device storage is unavailable. Export a project file to keep your work.",
        ),
      );
    req.onblocked = () =>
      reject(Error("Close other GenArch tabs and try saving again."));
  });
export async function save(p: RoomProject) {
  const checked = validateProject(p),
    db = await open();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction("projects", "readwrite");
      tx.objectStore("projects").put(checked);
      tx.oncomplete = () => resolve();
      tx.onerror = () =>
        reject(
          Error("Could not save on this device. Export your project now."),
        );
      tx.onabort = () =>
        reject(
          Error("Storage is full or unavailable. Export your project now."),
        );
    });
  } finally {
    db.close();
  }
}
export async function list(): Promise<RoomProject[]> {
  const db = await open();
  try {
    return await new Promise((resolve, reject) => {
      const req = db.transaction("projects").objectStore("projects").getAll();
      req.onsuccess = () =>
        resolve(
          req.result.sort((a: RoomProject, b: RoomProject) =>
            b.updatedAt.localeCompare(a.updatedAt),
          ),
        );
      req.onerror = () => reject(Error("Saved projects could not be read."));
    });
  } finally {
    db.close();
  }
}

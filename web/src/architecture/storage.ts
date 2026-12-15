import { validateProject, type Project } from "./model";
export type SavedProject = { id: string; project: Project; savedAt: string };
const database = () =>
  new Promise<IDBDatabase>((resolve, reject) => {
    const r = indexedDB.open("genarch-architecture", 1);
    r.onupgradeneeded = () =>
      r.result.createObjectStore("projects", { keyPath: "id" });
    r.onsuccess = () => resolve(r.result);
    r.onerror = () =>
      reject(
        new Error(
          "Project storage is unavailable in this browser. Export a project file to keep your work.",
        ),
      );
  });
export async function saveProject(record: SavedProject) {
  const db = await database();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction("projects", "readwrite");
      tx.objectStore("projects").put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () =>
        reject(
          new Error(
            "Could not save on this device. Export your project to keep your work.",
          ),
        );
      tx.onabort = () =>
        reject(new Error("Device storage is full. Export your project."));
    });
  } finally {
    db.close();
  }
}
export async function listProjects(): Promise<SavedProject[]> {
  const db = await database();
  try {
    return await new Promise((resolve, reject) => {
      const r = db.transaction("projects").objectStore("projects").getAll();
      r.onsuccess = () =>
        resolve(
          (r.result as SavedProject[]).sort((a, b) =>
            b.savedAt.localeCompare(a.savedAt),
          ),
        );
      r.onerror = () => reject(new Error("Could not read saved projects."));
    });
  } finally {
    db.close();
  }
}
export function readProject(text: string) {
  if (text.length > 25000000)
    throw new Error("Project file is too large (25 MB maximum).");
  let p: unknown;
  try {
    p = JSON.parse(text);
  } catch {
    throw new Error("This file is not valid project JSON.");
  }
  return validateProject(p);
}
export function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob),
    a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
export const safeName = (s: string) =>
  s
    .trim()
    .replace(/[^a-zA-Z0-9 _-]/g, "")
    .replace(/\s+/g, "-")
    .slice(0, 70) || "GenArch-project";

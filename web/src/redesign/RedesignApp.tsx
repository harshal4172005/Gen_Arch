import {
  Component,
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { CameraCapture, useDialog } from "./CameraCapture";
import { photoFromFile } from "./capture";
import {
  download,
  id,
  MAX_PHOTOS,
  newProject,
  now,
  makeRequest,
  providerPayload,
  readProject,
  removePhoto,
  safeName,
  validateProject,
  type Brief,
  type Photo,
  type RoomProject,
  type Zone,
} from "./model";
import * as storage from "./storage";
import "./redesign.css";

const ICONS: Record<string, string> = {
  camera: "M3 7h4l2-3h6l2 3h4v13H3V7Zm9 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8",
  upload: "M12 16V3m-5 5 5-5 5 5M4 16v5h16v-5",
  plus: "M12 4v16M4 12h16",
  arrow: "M5 12h14m-6-6 6 6-6 6",
  send: "m3 3 18 9-18 9 4-9-4-9Zm4 9h14",
  photo: "M3 3h18v18H3V3Zm0 14 6-6 5 5 3-3 4 4M7 7h.01",
  chat: "M3 3h18v14H8l-5 4V3Zm4 5h10M7 12h7",
  grid: "M3 3h7v7H3V3Zm11 0h7v7h-7V3ZM3 14h7v7H3v-7Zm11 0h7v7h-7v-7",
  download: "M12 3v13m-5-5 5 5 5-5M4 17v4h16v-4",
  focus: "M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5",
  check: "m4 12 5 5L20 6",
  close: "m5 5 14 14M19 5 5 19",
  menu: "M4 6h16M4 12h16M4 18h16",
  lock: "M5 10h14v11H5V10Zm3 0V6a4 4 0 0 1 8 0v4",
  undo: "M9 5 4 10l5 5M4 10h9a6 6 0 0 1 6 6v3",
  target: "M4 4h16v16H4V4Zm4 4h8v8H8V8",
  folder: "M3 6h7l2 3h9v12H3V6Z",
  spark: "m12 2 3 7 7 3-7 3-3 7-3-7-7-3 7-3 3-7",
};
function Icon({ name, size = 19 }: { name: string; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={ICONS[name] || ICONS.photo} />
    </svg>
  );
}
class Boundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <div className="r-fatal">
        <h1>Let’s reopen your room.</h1>
        <p>
          The workspace encountered a problem. Your last saved project stays on
          this device.
        </p>
        <button onClick={() => location.reload()}>Reload workspace</button>
      </div>
    ) : (
      this.props.children
    );
  }
}
export default function RedesignApp() {
  return (
    <Boundary>
      <Studio />
    </Boundary>
  );
}

function Studio() {
  const [project, setProject] = useState<RoomProject>(newProject),
    latest = useRef(project);
  latest.current = project;
  const [ready, setReady] = useState(false),
    [saving, setSaving] = useState("Opening…"),
    [notice, setNotice] = useState(""),
    [persistentError, setPersistentError] = useState(""),
    [busy, setBusy] = useState(false),
    [active, setActive] = useState<string | null>(null),
    [prompt, setPrompt] = useState(""),
    [mobile, setMobile] = useState<"photo" | "brief" | "chat">("photo"),
    [drawer, setDrawer] = useState(false),
    [panel, setPanel] = useState<"chat" | "brief" | "ideas">("chat"),
    [mark, setMark] = useState(false),
    [zoneLabel, setZoneLabel] = useState("Area to change"),
    [camera, setCamera] = useState(false),
    [modal, setModal] = useState<"projects" | "setup" | null>(null),
    [projects, setProjects] = useState<RoomProject[]>([]),
    [selectedRequest, setSelectedRequest] = useState<string | null>(null);
  const upload = useRef<HTMLInputElement>(null),
    importInput = useRef<HTMLInputElement>(null),
    chatEnd = useRef<HTMLDivElement>(null),
    draftInput = useRef<HTMLTextAreaElement>(null);
  const current =
      project.photos.find((p) => p.id === active) ||
      project.photos.find((p) => p.id === project.primaryPhotoId) ||
      project.photos[0],
    request = project.requests.find((r) => r.id === selectedRequest),
    zones = project.zones.filter((z) => z.photoId === current?.id);
  const say = useCallback((s: string) => setNotice(s), []);
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(""), 6500);
    return () => clearTimeout(t);
  }, [notice]);
  useEffect(() => {
    let alive = true;
    storage
      .list()
      .then((items) => {
        if (!alive) return;
        for (const p of items) {
          try {
            const checked = validateProject(p);
            latest.current = checked;
            setProject(checked);
            setActive(checked.primaryPhotoId);
            break;
          } catch {
            say(
              "An unreadable saved project was skipped. You can import a backup.",
            );
          }
        }
      })
      .catch((e) => alive && setPersistentError(e.message))
      .finally(() => alive && setReady(true));
    return () => {
      alive = false;
    };
  }, [say]);
  useEffect(() => {
    if (!ready) return;
    setSaving("Saving…");
    const t = setTimeout(
      () =>
        storage
          .save(project)
          .then(() => {
            setSaving("Saved on this device");
            setPersistentError("");
          })
          .catch((e) => {
            setSaving("Save unavailable");
            setPersistentError(e.message);
          }),
      550,
    );
    return () => clearTimeout(t);
  }, [project, ready]);
  useEffect(() => {
    const flush = () => {
      if (document.hidden && ready)
        void storage
          .save(latest.current)
          .catch((e) => setPersistentError(e.message));
    };
    document.addEventListener("visibilitychange", flush);
    return () => document.removeEventListener("visibilitychange", flush);
  }, [ready]);
  useEffect(() => {
    document.title = `${project.name} · GenArch`;
    document.documentElement.dataset.theme = "light";
  }, [project.name]);
  useEffect(() => {
    chatEnd.current?.scrollIntoView({ block: "nearest" });
  }, [project.messages.length, panel]);
  const commit = useCallback(
    (fn: (p: RoomProject) => RoomProject) => {
      try {
        const p = validateProject({ ...fn(latest.current), updatedAt: now() });
        latest.current = p;
        setProject(p);
        return true;
      } catch (e) {
        say((e as Error).message);
        return false;
      }
    },
    [say],
  );
  const useProject = async (p: RoomProject) => {
    try {
      await storage.save(latest.current);
      const checked = validateProject(p);
      latest.current = checked;
      setProject(checked);
      setActive(checked.primaryPhotoId);
      setModal(null);
      setDrawer(false);
      setSelectedRequest(null);
      setMark(false);
      setPrompt("");
      setMobile("photo");
    } catch (e) {
      setPersistentError((e as Error).message);
    }
  };
  const addPhotos = (photos: Photo[]) => {
    const available = MAX_PHOTOS - latest.current.photos.length;
    const seen = new Set(latest.current.photos.map((f) => f.src));
    const unique = photos.filter((f) => {
      if (seen.has(f.src)) return false;
      seen.add(f.src);
      return true;
    });
    if (!unique.length) {
      say("These photos are already in this project.");
      return;
    }
    const added = unique.slice(0, available);
    if (!added.length) {
      say("A project can hold up to eight photos.");
      return;
    }
    if (
      commit((p) => ({
        ...p,
        photos: [...p.photos, ...added],
        primaryPhotoId: p.primaryPhotoId || added[0].id,
      }))
    ) {
      setActive(added[0].id);
      setMobile("photo");
      setCamera(false);
      say(
        `${added.length === 1 ? "Photo" : `${added.length} photos`} added. Choose a main view, then describe your changes.`,
      );
    }
  };
  const handleFiles = async (files: FileList | null) => {
    if (!files) return;
    setBusy(true);
    const photos: Photo[] = [];
    let error = "";
    try {
      for (const file of Array.from(files).slice(
        0,
        MAX_PHOTOS - latest.current.photos.length,
      )) {
        try {
          photos.push(await photoFromFile(file));
        } catch (e) {
          error = (e as Error).message;
        }
      }
      if (photos.length) addPhotos(photos);
      if (error) say(error);
    } finally {
      setBusy(false);
      if (upload.current) upload.current.value = "";
    }
  };
  const demo = async () => {
    setBusy(true);
    try {
      const res = await fetch("/studio/rooms/living-01/photo.webp");
      if (!res.ok)
        throw Error(
          "The sample photo could not be loaded. Upload your own photo instead.",
        );
      const blob = await res.blob();
      addPhotos([
        await photoFromFile(
          new File([blob], "Sample living room.webp", { type: "image/webp" }),
          "sample",
        ),
      ]);
    } catch (e) {
      say((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const submit = (event?: React.FormEvent) => {
    event?.preventDefault();
    const text = prompt.trim();
    if (!text) return;
    if (latest.current.messages.length > 116) {
      say("This conversation is full. Start a new project to continue.");
      return;
    }
    if (!latest.current.photos.length) {
      commit((p) => ({
        ...p,
        messages: [
          ...p.messages,
          { id: id(), role: "user", text, at: now() },
          {
            id: id(),
            role: "assistant",
            text: "I’ve saved your message. Add a room photo so we can attach it to a design brief. You can use the guided camera, upload a photo, or try the sample room.",
            at: now(),
          },
        ],
      }));
      setPrompt("");
      return;
    }
    try {
      const r = makeRequest(latest.current, text);
      if (
        commit((p) => ({
          ...p,
          requests: [r, ...p.requests],
          messages: [
            ...p.messages,
            { id: id(), role: "user", text, at: now(), requestId: r.id },
            {
              id: id(),
              role: "assistant",
              text: `Your design brief is ready with ${r.photoIds.length} reference ${r.photoIds.length === 1 ? "photo" : "photos"}${r.zones.length ? ` and ${r.zones.length} marked ${r.zones.length === 1 ? "area" : "areas"}` : ""}. Style: ${r.brief.style}. Keep: ${r.brief.keep.trim() || "No elements specified yet"}.\n\nAI image generation is not connected yet, so no redesigned image has been created. You can review or export this request now.`,
              at: now(),
              requestId: r.id,
            },
          ],
        }))
      ) {
        setPrompt("");
        setSelectedRequest(r.id);
        setPanel("chat");
      }
    } catch (e) {
      say((e as Error).message);
    }
  };
  const setBrief = (k: keyof Brief, value: string) =>
    commit((p) => ({ ...p, brief: { ...p.brief, [k]: value } }));
  const exportProject = () =>
    download(
      JSON.stringify(latest.current, null, 2),
      `${safeName(project.name)}.genarch-room.json`,
    );
  const exportRequest = (rid: string) => {
    try {
      const r = latest.current.requests.find((x) => x.id === rid);
      if (r)
        download(
          JSON.stringify(providerPayload(latest.current, r), null, 2),
          `${safeName(project.name)}-design-request.json`,
        );
    } catch (e) {
      say((e as Error).message);
    }
  };
  const showProjects = async () => {
    try {
      setProjects(await storage.list());
      setModal("projects");
    } catch (e) {
      say((e as Error).message);
    }
  };
  const changePanel = (next: "chat" | "brief" | "ideas") => {
    setPanel(next);
    setMobile(next === "brief" ? "brief" : "chat");
  };
  if (!ready)
    return (
      <div className="r-opening">
        <img src="/brand/genarch-logo.svg" width="42" alt="GenArch" />
        <p>Opening your room studio…</p>
      </div>
    );
  return (
    <div className="r-app">
      <header className="r-header">
        <button
          className="r-icon-button r-mobile-menu"
          onClick={() => setDrawer(!drawer)}
          aria-label="Open room projects"
        >
          <Icon name="menu" />
        </button>
        <a className="r-brand" href="/redesign">
          <img src="/brand/genarch-logo.svg" alt="" />
          <span>
            GenArch<small>ROOM STUDIO</small>
          </span>
        </a>
        <div className="r-project-name">
          <ProjectName
            value={project.name}
            onChange={(name) => commit((p) => ({ ...p, name }))}
          />
          <span>
            <i className={saving.startsWith("Saved") ? "saved" : ""} />
            {saving}
          </span>
        </div>
        <div className="r-header-end">
          <button className="r-ai-state" onClick={() => setModal("setup")}>
            <span />
            AI setup pending
          </button>
          <button className="r-export" onClick={exportProject}>
            <Icon name="download" />
            <span>Export project</span>
          </button>
        </div>
      </header>
      {persistentError && (
        <div className="r-storage-error" role="alert">
          {persistentError}{" "}
          <button onClick={exportProject}>Export backup</button>
        </div>
      )}
      <div className="r-layout">
        {drawer && (
          <button
            className="r-drawer-scrim"
            aria-label="Close navigation"
            onClick={() => setDrawer(false)}
          />
        )}
        <aside className={`r-sidebar ${drawer ? "open" : ""}`}>
          <div className="r-sidebar-heading">
            <span className="r-eyebrow">YOUR WORKSPACE</span>
            <button
              className="r-icon-button"
              aria-label="New room project"
              onClick={() => void useProject(newProject())}
            >
              <Icon name="plus" size={17} />
            </button>
          </div>
          <button className="r-room-active" onClick={() => setDrawer(false)}>
            <span className="r-room-avatar">
              {project.photos[0] ? (
                <img src={project.photos[0].src} alt="" />
              ) : (
                <Icon name="photo" />
              )}
            </span>
            <span>
              <b>{project.brief.room}</b>
              <small>
                {project.photos.length
                  ? `${project.photos.length} reference ${project.photos.length === 1 ? "photo" : "photos"}`
                  : "Ready for your first photo"}
              </small>
            </span>
          </button>
          <button className="r-saved-link" onClick={() => void showProjects()}>
            <Icon name="folder" />
            Saved projects
            <Icon name="arrow" size={15} />
          </button>
          <div className="r-process">
            <span className="r-eyebrow">FROM ROOM TO REDESIGN</span>
            {[
              {
                n: 1,
                title: "Show your room",
                body: "A photo is enough to start.",
                done: project.photos.length > 0,
                action: () => setMobile("photo"),
              },
              {
                n: 2,
                title: "Make it yours",
                body: "Set a style and what to keep.",
                done: Boolean(project.brief.change.trim()),
                action: () => changePanel("brief"),
              },
              {
                n: 3,
                title: "Describe your changes",
                body: "Prepare a clear design request.",
                done: project.requests.length > 0,
                action: () => changePanel("chat"),
              },
            ].map((step) => (
              <button
                key={step.n}
                className={step.done ? "complete" : ""}
                onClick={step.action}
              >
                <span>
                  {step.done ? <Icon name="check" size={14} /> : step.n}
                </span>
                <div>
                  <b>{step.title}</b>
                  <small>{step.body}</small>
                </div>
              </button>
            ))}
          </div>
          <div className="r-sidebar-note">
            <Icon name="lock" />
            <b>Your room stays yours.</b>
            <p>
              Photos and conversations are stored in this browser. Nothing is
              sent to an AI service yet.
            </p>
          </div>
          <a className="r-plan-link" href="/architecture">
            <Icon name="grid" />
            <span>
              Floor plan & 3D studio
              <small>Explore your architectural model</small>
            </span>
            <Icon name="arrow" size={15} />
          </a>
        </aside>
        <main
          className={`r-workspace ${mobile === "photo" ? "mobile-visible" : ""}`}
        >
          <div className="r-workspace-heading">
            <div>
              <span className="r-eyebrow">A NEW PERSPECTIVE ON YOUR SPACE</span>
              <h1>
                {project.photos.length
                  ? "Your room. Your next chapter."
                  : "Start with the room you live in."}
              </h1>
              <p>
                {project.photos.length
                  ? "Keep the character. Change what comes next."
                  : "Capture it naturally. Tell us what you imagine."}
              </p>
            </div>
            {project.photos.length > 0 && (
              <button
                className="r-subtle"
                onClick={() => setCamera(true)}
                disabled={project.photos.length >= MAX_PHOTOS || busy}
              >
                <Icon name="camera" />
                Add a view
              </button>
            )}
          </div>
          {current ? (
            <>
              <div className="r-photo-toolbar">
                <span>
                  <i />
                  Original photo{" "}
                  {current.source === "sample" && <em>Sample room</em>}
                </span>
                <div>
                  <button
                    aria-pressed={mark}
                    onClick={() => {
                      setMark(!mark);
                      if (!mark)
                        say(
                          "Drag a rectangle over the part you want to change.",
                        );
                    }}
                  >
                    <Icon name="target" size={17} />
                    {mark ? "Finish marking" : "Mark an area"}
                  </button>
                  <button
                    onClick={() => {
                      const a = document.createElement("a");
                      a.href = current.src;
                      a.download = current.name;
                      a.click();
                    }}
                    aria-label="Download current photo"
                  >
                    <Icon name="download" size={17} />
                  </button>
                </div>
              </div>
              {mark && (
                <div className="r-mark-controls">
                  <span>Drag over an area</span>
                  <label>
                    Label
                    <select
                      value={zoneLabel}
                      onChange={(e) => setZoneLabel(e.target.value)}
                    >
                      {[
                        "Area to change",
                        "Walls",
                        "Floor",
                        "Sofa",
                        "Lighting",
                        "Keep this area",
                      ].map((s) => (
                        <option key={s}>{s}</option>
                      ))}
                    </select>
                  </label>
                  <span>Draw up to 40 areas per project.</span>
                </div>
              )}
              <PhotoCanvas
                key={current.id}
                photo={current}
                zones={zones}
                marking={mark}
                onMark={(zone) => {
                  if (project.zones.length >= 40) {
                    say("This project already has 40 marked areas.");
                    return;
                  }
                  commit((p) => ({
                    ...p,
                    zones: [
                      ...p.zones,
                      {
                        ...zone,
                        id: id(),
                        photoId: current.id,
                        label: zoneLabel,
                      },
                    ],
                  }));
                }}
              />
              <div className="r-photo-caption">
                <span>
                  {current.name} · {current.width} × {current.height}
                </span>
                <button
                  className={
                    project.primaryPhotoId === current.id ? "primary" : ""
                  }
                  onClick={() =>
                    commit((p) => ({ ...p, primaryPhotoId: current.id }))
                  }
                >
                  {project.primaryPhotoId === current.id ? (
                    <>
                      <Icon name="check" size={14} />
                      Main redesign view
                    </>
                  ) : (
                    "Use as main view"
                  )}
                </button>
              </div>
              {zones.length > 0 && (
                <div className="r-zone-list">
                  {zones.map((z, i) => (
                    <span key={z.id}>
                      {i + 1}. {z.label}
                      <button
                        aria-label={`Remove marked area ${i + 1}`}
                        onClick={() =>
                          commit((p) => ({
                            ...p,
                            zones: p.zones.filter((a) => a.id !== z.id),
                          }))
                        }
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              )}
              <div className="r-photo-tray">
                {project.photos.map((p, i) => (
                  <button
                    key={p.id}
                    className={p.id === current.id ? "selected" : ""}
                    onClick={() => {
                      setActive(p.id);
                      setMark(false);
                    }}
                    aria-label={`View photo ${i + 1}: ${p.name}`}
                    aria-pressed={p.id === current.id}
                  >
                    <img src={p.src} alt={p.name} />
                    <span>
                      {p.id === project.primaryPhotoId
                        ? "MAIN VIEW"
                        : `VIEW ${i + 1}`}
                    </span>
                  </button>
                ))}
                {project.photos.length < MAX_PHOTOS && (
                  <button
                    className="r-add-photo"
                    onClick={() => upload.current?.click()}
                    disabled={busy}
                  >
                    <Icon name="plus" />
                    <span>Add photos</span>
                  </button>
                )}
              </div>
              <div className="r-reference-actions">
                <span>
                  One clear photo works. Different viewpoints give more context.
                </span>
                <button
                  onClick={() => {
                    commit((p) => removePhoto(p, current.id));
                    setMark(false);
                    say(
                      "Photo removed. Design requests using it were also removed.",
                    );
                  }}
                >
                  Remove this photo
                </button>
              </div>
              <div className="r-next-action">
                <Icon name="chat" />
                <span>
                  <b>What would make this room feel more like you?</b>
                  <small>
                    Describe your changes in the chat. Your original photo stays
                    untouched.
                  </small>
                </span>
                <button
                  onClick={() => {
                    changePanel("chat");
                    draftInput.current?.focus();
                  }}
                >
                  <Icon name="arrow" />
                </button>
              </div>
            </>
          ) : (
            <div className="r-welcome">
              <div className="r-capture-intro">
                <div className="r-camera-illustration">
                  <span />
                  <Icon name="camera" size={40} />
                  <i />
                  <b />
                </div>
                <span className="r-eyebrow">
                  REAL ROOM. REAL POSSIBILITIES.
                </span>
                <h2>
                  Good design starts
                  <br />
                  with your point of view.
                </h2>
                <p>
                  A clear room photo is all you need to begin. For more context,
                  let us guide you through a few different views.
                </p>
                <div className="r-entry-actions">
                  <button
                    className="r-primary"
                    onClick={() => setCamera(true)}
                    disabled={busy}
                  >
                    <Icon name="camera" />
                    Open guided camera
                  </button>
                  <button
                    onClick={() => upload.current?.click()}
                    disabled={busy}
                  >
                    <Icon name="upload" />
                    {busy ? "Preparing photo…" : "Upload room photos"}
                  </button>
                </div>
                <div className="r-welcome-foot">
                  <span>JPG, PNG, WebP · up to 15 MB each</span>
                  <button onClick={() => void demo()} disabled={busy}>
                    Or explore a sample room <Icon name="arrow" size={14} />
                  </button>
                </div>
              </div>
              <div className="r-sample-preview">
                <img
                  src="/studio/rooms/living-01/photo.webp"
                  alt="A furnished sample living room with warm wood, sofas and natural daylight"
                />
                <span className="r-sample-label">A SPACE TO IMAGINE</span>
                <div>
                  <span>SAME ROOM. NEW POSSIBILITIES.</span>
                  <p>
                    Keep what you love.
                    <br />
                    Rethink the rest.
                  </p>
                  <small>
                    Reference photo · AI edits become available after setup
                  </small>
                </div>
              </div>
            </div>
          )}
          <footer className="r-workspace-footer">
            <span>
              <Icon name="lock" size={12} />
              Stored on this device
            </span>
            <span>
              Photo redesign is a visual concept. Measurements require
              verification.
            </span>
          </footer>
        </main>
        <aside
          className={`r-inspector ${mobile !== "photo" ? "mobile-visible" : ""}`}
        >
          <nav className="r-panel-tabs" aria-label="Design panel">
            {(["chat", "brief", "ideas"] as const).map((t) => (
              <button
                className={panel === t ? "active" : ""}
                key={t}
                onClick={() => changePanel(t)}
                aria-pressed={panel === t}
              >
                {t === "chat"
                  ? "Design chat"
                  : t === "brief"
                    ? "Room brief"
                    : `Requests${project.requests.length ? ` · ${project.requests.length}` : ""}`}
              </button>
            ))}
          </nav>
          {panel === "chat" ? (
            <>
              <div className="r-chat-heading">
                <span className="r-assistant-avatar">
                  <Icon name="spark" size={20} />
                </span>
                <div>
                  <b>Your design conversation</b>
                  <small>Brief assistant · AI not connected</small>
                </div>
              </div>
              <div
                className="r-chat-history"
                role="log"
                aria-label="Design conversation"
                aria-live="polite"
              >
                {project.messages.map((m) => (
                  <div key={m.id} className={`r-message ${m.role}`}>
                    <span>
                      {m.role === "user" ? "YOU" : "GENARCH · BRIEF ASSISTANT"}
                    </span>
                    <p>{m.text}</p>
                    {m.role === "assistant" && m.requestId && (
                      <button
                        onClick={() => {
                          setSelectedRequest(m.requestId!);
                          changePanel("ideas");
                        }}
                      >
                        Review design request <Icon name="arrow" size={14} />
                      </button>
                    )}
                  </div>
                ))}
                <div ref={chatEnd} />
              </div>
              {project.messages.length < 3 && (
                <div className="r-prompt-suggestions">
                  {[
                    "Make it warm and contemporary",
                    "Keep my furniture, refresh the colours",
                    "Help me create a calm workspace",
                  ].map((s) => (
                    <button
                      key={s}
                      onClick={() => {
                        setPrompt(s);
                        draftInput.current?.focus();
                      }}
                    >
                      {s}
                      <span>↗</span>
                    </button>
                  ))}
                </div>
              )}
              <form className="r-composer" onSubmit={submit}>
                <label htmlFor="design-prompt" className="r-sr-only">
                  Describe your room redesign
                </label>
                <textarea
                  id="design-prompt"
                  ref={draftInput}
                  value={prompt}
                  maxLength={2000}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder="What would you like to change?"
                  rows={3}
                  onKeyDown={(e) => {
                    if (
                      e.key === "Enter" &&
                      !e.shiftKey &&
                      !e.nativeEvent.isComposing
                    ) {
                      e.preventDefault();
                      submit();
                    }
                  }}
                />
                <div>
                  <span>
                    {prompt.length
                      ? `${prompt.length}/2,000`
                      : "Your ideas, in your words."}
                  </span>
                  <button
                    type="submit"
                    disabled={!prompt.trim() || busy}
                    aria-label="Prepare design request"
                  >
                    <Icon name="send" size={17} />
                  </button>
                </div>
              </form>
              <p className="r-composer-note">
                Saves a design request. Image generation awaits your AI setup.
              </p>
            </>
          ) : panel === "brief" ? (
            <div className="r-brief-panel">
              <span className="r-eyebrow">
                A LITTLE DIRECTION GOES A LONG WAY
              </span>
              <h2>Make the brief yours.</h2>
              <p className="r-muted">
                These choices are attached to your next request. You can change
                them any time.
              </p>
              <label>
                What space is this?
                <select
                  aria-label="What space is this?"
                  value={project.brief.room}
                  onChange={(e) => setBrief("room", e.target.value)}
                >
                  {[
                    "Living room",
                    "Bedroom",
                    "Kitchen",
                    "Dining room",
                    "Home office",
                    "Bathroom",
                    "Commercial space",
                    "Other space",
                  ].map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </label>
              <label>
                Design direction
                <select
                  aria-label="Design direction"
                  value={project.brief.style}
                  onChange={(e) => setBrief("style", e.target.value)}
                >
                  {[
                    "Warm contemporary",
                    "Soft minimal",
                    "Natural & earthy",
                    "Modern Indian",
                    "Classic & elegant",
                    "Bold & expressive",
                    "Help me decide",
                  ].map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </label>
              <label>
                Budget direction
                <select
                  aria-label="Budget direction"
                  value={project.brief.budget}
                  onChange={(e) => setBrief("budget", e.target.value)}
                >
                  {[
                    "Exploring ideas",
                    "Refresh what I have",
                    "A few considered upgrades",
                    "A complete transformation",
                  ].map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </label>
              <label>
                What should stay?
                <textarea
                  value={project.brief.keep}
                  maxLength={2000}
                  rows={3}
                  onChange={(e) => setBrief("keep", e.target.value)}
                  placeholder="For example: windows, flooring, my existing sofa"
                />
              </label>
              <label>
                What would you like to change?
                <textarea
                  value={project.brief.change}
                  maxLength={2000}
                  rows={4}
                  onChange={(e) => setBrief("change", e.target.value)}
                  placeholder="More storage, softer lighting, a place to work…"
                />
              </label>
              <button
                className="r-primary r-wide"
                onClick={() => {
                  changePanel("chat");
                  if (project.brief.change.trim())
                    setPrompt(project.brief.change);
                  draftInput.current?.focus();
                }}
              >
                Continue in chat <Icon name="arrow" size={16} />
              </button>
              <div className="r-inline-info">
                Budget is a design preference. This workspace does not estimate
                product prices or renovation costs from a photo.
              </div>
            </div>
          ) : (
            <div className="r-requests-panel">
              <span className="r-eyebrow">YOUR DESIGN DIRECTIONS</span>
              <h2>Ready for the next step.</h2>
              <p className="r-muted">
                Saved briefs, with the exact photos and settings used. No AI
                images have been generated.
              </p>
              {project.requests.length === 0 ? (
                <div className="r-empty-requests">
                  <Icon name="chat" size={28} />
                  <h3>Your next idea starts in chat.</h3>
                  <p>
                    Add a photo and describe a change. The complete request will
                    appear here.
                  </p>
                  <button onClick={() => changePanel("chat")}>
                    Open design chat →
                  </button>
                </div>
              ) : (
                project.requests.map((r, i) => (
                  <article
                    className={`r-request-card ${r.id === request?.id ? "expanded" : ""}`}
                    key={r.id}
                  >
                    <button
                      className="r-request-title"
                      onClick={() =>
                        setSelectedRequest(
                          r.id === selectedRequest ? null : r.id,
                        )
                      }
                    >
                      <span>
                        DIRECTION {project.requests.length - i}
                        <small>
                          {new Date(r.createdAt).toLocaleDateString(undefined, {
                            month: "short",
                            day: "numeric",
                          })}
                        </small>
                      </span>
                      <h3>{r.prompt}</h3>
                      <em>Brief ready · waiting for AI</em>
                    </button>
                    {r.id === request?.id && (
                      <div className="r-request-detail">
                        <div className="r-request-photos">
                          {r.photoIds.map((pid) => {
                            const f = project.photos.find((x) => x.id === pid);
                            return f ? (
                              <img key={pid} src={f.src} alt={f.name} />
                            ) : null;
                          })}
                        </div>
                        <dl>
                          <dt>Style</dt>
                          <dd>{r.brief.style}</dd>
                          <dt>Keep</dt>
                          <dd>{r.brief.keep || "Not specified"}</dd>
                          <dt>Change</dt>
                          <dd>{r.brief.change || r.prompt}</dd>
                          <dt>Areas</dt>
                          <dd>{r.zones.length} marked</dd>
                        </dl>
                        <button
                          className="r-wide"
                          onClick={() => exportRequest(r.id)}
                        >
                          <Icon name="download" size={16} />
                          Export request with photos
                        </button>
                        <p className="r-small">
                          Downloads a local JSON file for integration. It does
                          not contact an AI service.
                        </p>
                      </div>
                    )}
                  </article>
                ))
              )}
            </div>
          )}
        </aside>
      </div>
      <nav className="r-mobile-nav" aria-label="Mobile workspace">
        {[
          { key: "photo", label: "Room photos", icon: "photo" },
          { key: "brief", label: "Room brief", icon: "grid" },
          { key: "chat", label: "Design chat", icon: "chat" },
        ].map((t) => (
          <button
            key={t.key}
            className={mobile === t.key ? "active" : ""}
            onClick={() => {
              setMobile(t.key as typeof mobile);
              if (t.key !== "photo") setPanel(t.key as "brief" | "chat");
            }}
          >
            <Icon name={t.icon} />
            {t.label}
          </button>
        ))}
      </nav>
      <input
        className="r-hidden"
        ref={upload}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple
        onChange={(e) => void handleFiles(e.target.files)}
      />
      <input
        className="r-hidden"
        ref={importInput}
        type="file"
        accept="application/json,.json"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          if (file) {
            try {
              if (file.size > 30000000)
                throw Error("Use a project under 30 MB.");
              const p = readProject(await file.text());
              await useProject({
                ...p,
                id: id(),
                name: `${p.name.slice(0, 75)} (imported)`,
                updatedAt: now(),
              });
            } catch (e) {
              say((e as Error).message);
            }
          }
          if (importInput.current) importInput.current.value = "";
        }}
      />
      {camera && (
        <CameraCapture
          remaining={MAX_PHOTOS - project.photos.length}
          onClose={() => setCamera(false)}
          onUse={addPhotos}
          onUpload={() => {
            setCamera(false);
            upload.current?.click();
          }}
        />
      )}
      {modal && (
        <Modal
          title={
            modal === "projects"
              ? "Your rooms, saved here."
              : "Ready when your AI service is."
          }
          onClose={() => setModal(null)}
        >
          {modal === "projects" ? (
            <>
              <p className="r-muted">
                Projects live in this browser. Export a project to back it up or
                move it to another device.
              </p>
              <div className="r-dialog-actions">
                <button
                  className="r-primary"
                  onClick={() => void useProject(newProject())}
                >
                  New room project
                </button>
                <button onClick={() => importInput.current?.click()}>
                  Import project JSON
                </button>
              </div>
              <div className="r-project-list">
                {projects.map((p) => (
                  <button key={p.id} onClick={() => void useProject(p)}>
                    {p.photos[0] ? (
                      <img src={p.photos[0].src} alt="" />
                    ) : (
                      <span>
                        <Icon name="photo" />
                      </span>
                    )}
                    <div>
                      <b>{p.name}</b>
                      <small>
                        {p.photos.length} photos · {p.requests.length} design
                        briefs
                      </small>
                    </div>
                    <Icon name="arrow" size={16} />
                  </button>
                ))}
              </div>
            </>
          ) : (
            <>
              <p className="r-muted">
                Capture your room, mark areas and prepare design requests now.
                The workspace never pretends to generate a redesign.
              </p>
              <ol className="r-setup-steps">
                <li>
                  <b>Ready now</b>Guided camera, uploads, marked areas, room
                  brief, chat and saved projects.
                </li>
                <li>
                  <b>Next integration</b>A secure server connection to your
                  chosen image-editing provider using your own keys.
                </li>
                <li>
                  <b>After connection</b>Photorealistic results, before/after
                  comparisons and iterative edits.
                </li>
              </ol>
              <p className="r-inline-info">
                No API keys belong in browser storage or frontend code. Keys
                will be configured on our server. Photos will only be sent after
                a clear generation action.
              </p>
              <button
                className="r-primary r-wide"
                onClick={() => {
                  setModal(null);
                  changePanel("chat");
                }}
              >
                Continue preparing my room →
              </button>
            </>
          )}
        </Modal>
      )}
      {notice && (
        <div className="r-toast" role="status">
          {notice}
          <button onClick={() => setNotice("")} aria-label="Dismiss message">
            ×
          </button>
        </div>
      )}
    </div>
  );
}

function PhotoCanvas({
  photo,
  zones,
  marking,
  onMark,
}: {
  photo: Photo;
  zones: Zone[];
  marking: boolean;
  onMark(z: Pick<Zone, "x" | "y" | "width" | "height">): void;
}) {
  const box = useRef<HTMLDivElement>(null),
    [drag, setDrag] = useState<{
      x: number;
      y: number;
      toX: number;
      toY: number;
    } | null>(null);
  const point = (e: React.PointerEvent) => {
    const b = box.current!.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (e.clientX - b.left) / b.width)),
      y: Math.max(0, Math.min(1, (e.clientY - b.top) / b.height)),
    };
  };
  return (
    <div className={`r-photo-stage ${marking ? "marking" : ""}`}>
      <div
        className="r-photo-frame"
        ref={box}
        onPointerDown={(e) => {
          if (!marking || e.button !== 0) return;
          e.preventDefault();
          e.currentTarget.setPointerCapture(e.pointerId);
          const p = point(e);
          setDrag({ ...p, toX: p.x, toY: p.y });
        }}
        onPointerMove={(e) => {
          if (!drag) return;
          const p = point(e);
          setDrag({ ...drag, toX: p.x, toY: p.y });
        }}
        onPointerUp={(e) => {
          if (!drag) return;
          const p = point(e),
            z = {
              x: Math.min(drag.x, p.x),
              y: Math.min(drag.y, p.y),
              width: Math.abs(p.x - drag.x),
              height: Math.abs(p.y - drag.y),
            };
          setDrag(null);
          e.currentTarget.releasePointerCapture(e.pointerId);
          if (z.width > 0.015 && z.height > 0.015) onMark(z);
        }}
        onPointerCancel={() => setDrag(null)}
      >
        <img
          src={photo.src}
          alt={`Original room reference: ${photo.name}`}
          draggable={false}
        />
        <svg
          viewBox="0 0 1000 1000"
          preserveAspectRatio="none"
          aria-label="Marked areas on the room photo"
        >
          {zones.map((z, i) => (
            <g key={z.id}>
              <rect
                x={z.x * 1000}
                y={z.y * 1000}
                width={z.width * 1000}
                height={z.height * 1000}
                fill="#8c70ef"
                fillOpacity=".1"
                stroke="#a68bff"
                strokeWidth="2"
                vectorEffect="non-scaling-stroke"
              />
              <rect
                x={z.x * 1000}
                y={z.y * 1000}
                width="36"
                height="40"
                fill="#7353d0"
              />
              <text
                x={z.x * 1000 + 18}
                y={z.y * 1000 + 28}
                textAnchor="middle"
                fill="white"
                fontFamily="Arial,sans-serif"
                fontSize="25"
              >
                {i + 1}
              </text>
            </g>
          ))}
          {drag && (
            <rect
              x={Math.min(drag.x, drag.toX) * 1000}
              y={Math.min(drag.y, drag.toY) * 1000}
              width={Math.abs(drag.x - drag.toX) * 1000}
              height={Math.abs(drag.y - drag.toY) * 1000}
              fill="#8c70ef"
              fillOpacity=".15"
              stroke="#fff"
              strokeDasharray="6 4"
              strokeWidth="2"
              vectorEffect="non-scaling-stroke"
            />
          )}
        </svg>
      </div>
    </div>
  );
}
function Modal({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose(): void;
  children: ReactNode;
}) {
  const root = useDialog(onClose);
  return (
    <div className="r-dialog-backdrop">
      <div
        className="r-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="room-dialog-title"
        ref={root}
      >
        <header>
          <div>
            <span className="r-eyebrow">GENARCH ROOM STUDIO</span>
            <h2 id="room-dialog-title">{title}</h2>
          </div>
          <button
            onClick={onClose}
            className="r-icon-button"
            aria-label="Close dialog"
          >
            <Icon name="close" />
          </button>
        </header>
        {children}
      </div>
    </div>
  );
}

function ProjectName({
  value,
  onChange,
}: {
  value: string;
  onChange(name: string): void;
}) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  return (
    <input
      aria-label="Project name"
      maxLength={90}
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => {
        if (draft.trim()) onChange(draft.trim());
        else setDraft(value);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
      }}
    />
  );
}

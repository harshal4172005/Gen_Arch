import {
  lazy,
  Suspense,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { useStore, type Screen } from "../store";
import { Ic } from "../components/Flow";
import { checkFile, photoToCanvas } from "../custom";
import { openRooms } from "../components/CustomStart";
import {
  deleteProject,
  downloadBlob,
  listProjects,
  newProject,
  openProject,
  renameProject,
  saveProject,
  shareProject,
  type Project,
} from "./projects";
const Camera = lazy(() =>
  import("../redesign/CameraCapture").then((module) => ({
    default: module.CameraCapture,
  })),
);
const HERO = "/demo/living-wide.jpg";
const go = (screen: Screen) => useStore.getState().go(screen);
const ICONS = {
  home: "M3 10l9-7 9 7v11h-6v-7H9v7H3z",
  projects: "M3 6h7l2 3h9v12H3z",
  settings:
    "M9 3h6l1 4 4 1 2 4-3 3v4l-4 1-3 2-3-2-4-1v-4l-3-3 2-4 4-1zM15 12a3 3 0 11-6 0 3 3 0 016 0",
};
export function SaveProjectButton() {
  const [busy, setBusy] = useState(false);
  return (
    <button
      className="customer-save-button"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        try {
          await saveProject();
          useStore.getState().notify("Project saved on this device");
        } catch (e) {
          useStore.getState().notify((e as Error).message);
        } finally {
          setBusy(false);
        }
      }}
    >
      {busy ? "Saving…" : "Save project"}
    </button>
  );
}
export function CustomerFrame({
  screen,
  children,
}: {
  screen: Screen;
  children: ReactNode;
}) {
  const active =
    screen === "projects"
      ? "projects"
      : screen === "settings" || screen === "account"
        ? "settings"
        : "home";
  const previousScreen = useRef(screen);
  useEffect(() => {
    history.replaceState(
      {
        ...history.state,
        genarchCustomer: true,
        screen,
        roomId: useStore.getState().roomId,
      },
      "",
    );
    const pop = (event: PopStateEvent) => {
      const target = event.state?.genarchCustomer ? event.state.screen : "home";
      if (
        ![
          "home",
          "projects",
          "settings",
          "account",
          "how",
          "room",
          "shared",
          "details",
          "rooms",
          "setup",
        ].includes(target)
      )
        return;
      previousScreen.current = target;
      if (target === "room" && event.state.roomId)
        useStore.getState().start(event.state.roomId);
      else go(target);
    };
    window.addEventListener("popstate", pop);
    return () => window.removeEventListener("popstate", pop);
  }, []);
  useEffect(() => {
    if (previousScreen.current === screen) return;
    previousScreen.current = screen;
    history.pushState(
      {
        ...history.state,
        genarchCustomer: true,
        screen,
        roomId: useStore.getState().roomId,
      },
      "",
    );
  }, [screen]);
  useEffect(() => {
    const media = matchMedia("(prefers-color-scheme: dark)");
    const update = () => {
      try {
        if (localStorage.getItem("genarch-appearance") === "system")
          useStore.setState({ theme: media.matches ? "dark" : "light" });
      } catch {}
    };
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  return (
    <div className="customer-frame">
      <a className="customer-skip" href="#app">
        Skip to workspace
      </a>
      <aside className="customer-sidebar">
        <a className="customer-brand" href="/" aria-label="GenArch home">
          <img src="/brand/genarch-logo.svg" alt="" />
          GenArch
        </a>
        <nav aria-label="Main navigation">
          {(["home", "projects"] as const).map((item) => (
            <button
              key={item}
              aria-current={active === item ? "page" : undefined}
              onClick={() => go(item)}
            >
              <Ic n={ICONS[item]} s={21} />
              {item === "home" ? "Home" : "My projects"}
            </button>
          ))}
        </nav>
        <button
          className="customer-settings"
          onClick={() => go("settings")}
          aria-current={active === "settings" ? "page" : undefined}
        >
          <Ic n={ICONS.settings} s={20} />
          Settings
        </button>
      </aside>
      <div className="customer-content">{children}</div>
      <nav className="customer-mobile-nav" aria-label="Mobile navigation">
        {(["home", "projects", "settings"] as const).map((item) => (
          <button
            key={item}
            onClick={() => go(item)}
            aria-current={active === item ? "page" : undefined}
          >
            <Ic n={ICONS[item]} s={20} />
            {item === "projects"
              ? "Projects"
              : item === "home"
                ? "Home"
                : "Settings"}
          </button>
        ))}
      </nav>
    </div>
  );
}
function useProjects() {
  const [projects, setProjects] = useState<Project[]>([]),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(true);
  useEffect(() => {
    let alive = true;
    const load = () =>
      listProjects()
        .then((items) => {
          if (alive) {
            setProjects(items);
            setError("");
          }
        })
        .catch((e) => {
          if (alive) setError(e.message);
        })
        .finally(() => {
          if (alive) setLoading(false);
        });
    void load();
    window.addEventListener("genarch-projects-changed", load);
    return () => {
      alive = false;
      window.removeEventListener("genarch-projects-changed", load);
    };
  }, []);
  return { projects, error, loading };
}
function BlobImage({ blob, alt }: { blob: Blob; alt: string }) {
  const [src, setSrc] = useState("");
  useEffect(() => {
    const url = URL.createObjectURL(blob);
    setSrc(url);
    return () => URL.revokeObjectURL(url);
  }, [blob]);
  return <img src={src || undefined} alt={alt} />;
}
export function CustomerPages({ screen }: { screen: Screen }) {
  if (screen === "how") return <CapturePage />;
  if (screen === "projects") return <ProjectsPage />;
  if (screen === "settings") return <SettingsPage />;
  if (screen === "account") return <AccountPage />;
  return <HomePage />;
}
function HomePage() {
  const { projects, error, loading } = useProjects(),
    rooms = useStore((s) => s.rooms),
    [message, setMessage] = useState("");
  const sample = () => {
    if (!rooms.length) return;
    newProject();
    useStore
      .getState()
      .start(rooms.find((r) => r.id === "living-01")?.id || rooms[0].id);
  };
  return (
    <main className="customer-page customer-home" data-testid="customer-home">
      <header className="customer-mobile-brand">
        <img src="/brand/genarch-logo.svg" alt="" />
        GenArch
      </header>
      <section className="customer-hero">
        <div className="customer-hero-copy">
          <p className="customer-kicker">ROOM FOR A NEW PERSPECTIVE</p>
          <h1>
            Your space.
            <br />A new perspective.
          </h1>
          <span className="customer-sage-line" />
          <p>
            Start with a room photo.
            <br />
            Make it yours.
          </p>
          <button className="customer-primary" onClick={() => go("how")}>
            Redesign my room <Ic n="next" />
          </button>
          <button
            className="customer-text-action"
            onClick={sample}
            disabled={!rooms.length}
          >
            Try a sample room <Ic n="next" />
          </button>
          <small>No sign-in needed to get started.</small>
        </div>
        <img
          className="customer-hero-photo"
          src={HERO}
          alt="A calm living room with warm oak and natural light"
          fetchPriority="high"
        />
        <span className="customer-photo-note">
          A LITTLE INSPIRATION. A WORLD OF POSSIBILITY.
        </span>
      </section>
      <section className="customer-recent">
        <div className="customer-section-heading">
          <h2>
            {projects.length
              ? "Continue a project"
              : "From a room photo to a fresh idea."}
          </h2>
          {projects.length > 0 && (
            <button onClick={() => go("projects")}>
              View projects <Ic n="next" s={15} />
            </button>
          )}
        </div>
        {loading ? (
          <p className="customer-muted" role="status">
            Opening your projects…
          </p>
        ) : projects.length ? (
          <div className="customer-project-grid">
            {projects.slice(0, 2).map((project) => (
              <button
                className="customer-project-card"
                key={project.id}
                onClick={() =>
                  void openProject(project).catch((e) => setMessage(e.message))
                }
              >
                <BlobImage blob={project.preview} alt={project.name} />
                <span>
                  <b>{project.name}</b>
                  <small>Saved on this device</small>
                </span>
                <Ic n="next" />
              </button>
            ))}
          </div>
        ) : (
          <div className="customer-home-steps">
            <span>
              <b>01</b>
              <strong>Bring your room</strong>
              <small>Upload a photo or let us guide your camera.</small>
            </span>
            <span>
              <b>02</b>
              <strong>Make it yours</strong>
              <small>Explore finishes or describe a new direction.</small>
            </span>
            <span>
              <b>03</b>
              <strong>Keep the possibilities</strong>
              <small>Save projects and download your favourites.</small>
            </span>
          </div>
        )}
        {(error || message) && <p role="alert">{error || message}</p>}
      </section>
    </main>
  );
}
type CapturePhoto = { src: string; canvas: HTMLCanvasElement };
function CapturePage() {
  const file = useRef<HTMLInputElement>(null),
    [photos, setPhotos] = useState<CapturePhoto[]>([]),
    [selected, setSelected] = useState(0),
    [camera, setCamera] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [name, setName] = useState("Living room refresh");
  const loadFiles = async (files: File[]) => {
    if (!files.length) return;
    setBusy(true);
    setError("");
    try {
      const loaded: CapturePhoto[] = [];
      for (const item of files.slice(0, 3)) {
        const problem = checkFile(item, "photo");
        if (problem) throw Error(problem);
        const canvas = await photoToCanvas(item);
        loaded.push({ canvas, src: canvas.toDataURL("image/jpeg", 0.8) });
      }
      setPhotos(loaded);
      setSelected(0);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
      if (file.current) file.current.value = "";
    }
  };
  const usePhotos = async () => {
    setBusy(true);
    setError("");
    try {
      newProject();
      const ordered = [
        photos[selected],
        ...photos.filter((_, i) => i !== selected),
      ];
      await openRooms(
        ordered.map((p) => p.canvas),
        ordered.map((_, i) =>
          i
            ? `${name.trim() || "My room"} · View ${i + 1}`
            : name.trim() || "My room",
        ),
      );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <main className="customer-page customer-capture" data-testid="welcome">
      <button className="customer-back" onClick={() => go("home")}>
        <Ic n="back" />
        Home
      </button>
      <p className="customer-kicker">01 / BRING YOUR ROOM</p>
      <h1>
        Bring your room
        <br />
        into focus.
      </h1>
      <p className="customer-description">
        One clear photo is all you need to start.
        <br />
        Extra views are welcome, too.
      </p>
      <div className="customer-capture-options">
        <button
          className="customer-upload-card"
          data-testid="custom-card"
          onClick={() => file.current?.click()}
          disabled={busy}
        >
          <Ic n="up" s={36} />
          <b>Upload room photos</b>
          <span>JPG, PNG or HEIC · Up to 3 photos</span>
          <span className="customer-primary">Choose photos</span>
        </button>
        <div className="customer-camera-card">
          <div className="customer-camera-photo">
            <img
              src={HERO}
              alt="Example of a room photo showing the floor and walls"
            />
            <span className="customer-camera-corners" />
          </div>
          <div>
            <h2>Or use your camera.</h2>
            <p>
              Start near the doorway. Keep some floor and two walls in view.
              We’ll guide you from there.
            </p>
            <button
              className="customer-secondary"
              onClick={() => setCamera(true)}
              disabled={busy}
            >
              Open guided camera <Ic n="next" />
            </button>
          </div>
        </div>
      </div>
      <input
        type="file"
        ref={file}
        data-testid="file-photo"
        accept="image/jpeg,image/png,image/heic,image/heif,.heic,.heif"
        multiple
        hidden
        onChange={(e) => void loadFiles(Array.from(e.target.files || []))}
      />
      {busy && <p role="status">Preparing your room photos…</p>}
      {error && (
        <p className="customer-error" role="alert">
          {error}
        </p>
      )}
      {photos.length > 0 && (
        <section className="customer-photo-review">
          <div className="customer-section-heading">
            <h2>Your room, your perspective.</h2>
            <button
              onClick={() => {
                setPhotos([]);
                setSelected(0);
              }}
            >
              Start again
            </button>
          </div>
          <p>
            Choose the view to start with. Each extra photo opens as its own
            view in the studio.
          </p>
          <div className="customer-view-list">
            {photos.map((photo, i) => (
              <button
                key={i}
                aria-pressed={selected === i}
                onClick={() => setSelected(i)}
              >
                <img src={photo.src} alt={`Room view ${i + 1}`} />
                <span>
                  {selected === i ? "✓ Starting view" : `View ${i + 1}`}
                </span>
              </button>
            ))}
          </div>
          <label className="customer-field">
            Project name
            <input
              value={name}
              maxLength={70}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <button
            className="customer-primary"
            onClick={() => void usePhotos()}
            disabled={busy}
          >
            Make it yours <Ic n="next" />
          </button>
        </section>
      )}
      <p className="customer-privacy">
        <Ic n="M12 3l8 3v5c0 5-8 10-8 10S4 16 4 11V6z" />
        Camera access is requested only when you open it. Photos are processed
        on your device until you choose AI generation.
      </p>
      {camera &&
        createPortal(
          <div className="customer-camera-modal">
            <Suspense fallback={<p role="status">Opening camera controls…</p>}>
              <Camera
                remaining={3}
                onClose={() => setCamera(false)}
                onUpload={() => {
                  setCamera(false);
                  file.current?.click();
                }}
                onUse={(shots) => {
                  setCamera(false);
                  try {
                    void loadFiles(
                      shots.map(
                        (shot) =>
                          new File(
                            [
                              Uint8Array.from(
                                atob(shot.src.split(",")[1]),
                                (character) => character.charCodeAt(0),
                              ),
                            ],
                            "room.jpg",
                            { type: "image/jpeg" },
                          ),
                      ),
                    );
                  } catch {
                    setError(
                      "Could not open those photos. Please try uploading instead.",
                    );
                  }
                }}
              />
            </Suspense>
          </div>,
          document.body,
        )}
    </main>
  );
}
function ProjectsPage() {
  const { projects, error, loading } = useProjects(),
    [selected, setSelected] = useState<Project | null>(null),
    [message, setMessage] = useState(""),
    [confirm, setConfirm] = useState<string | null>(null),
    [name, setName] = useState("");
  const action = async (fn: () => Promise<unknown>, success = "") => {
    try {
      await fn();
      setMessage(success);
    } catch (e) {
      if ((e as Error).name !== "AbortError") setMessage((e as Error).message);
    }
  };
  return (
    <main className="customer-page" data-testid="customer-projects">
      <p className="customer-kicker">YOUR PROJECT LIBRARY</p>
      <div className="customer-section-heading">
        <h1>
          Your spaces,
          <br />
          coming together.
        </h1>
        <button className="customer-primary" onClick={() => go("how")}>
          <Ic n="plus" />
          New project
        </button>
      </div>
      <p className="customer-description">
        Kept on this device. Yours to revisit.
      </p>
      {loading ? (
        <p role="status">Opening your projects…</p>
      ) : !projects.length ? (
        <div className="customer-empty">
          <Ic n={ICONS.projects} s={44} />
          <h2>Every room starts somewhere.</h2>
          <p>Save your first design from the studio and you’ll find it here.</p>
          <button className="customer-primary" onClick={() => go("how")}>
            Start a room project
          </button>
        </div>
      ) : (
        <div className="customer-library">
          <div className="customer-project-grid">
            {projects.map((project) => (
              <button
                key={project.id}
                className="customer-project-card"
                onClick={() => {
                  setSelected(project);
                  setName(project.name);
                  setConfirm(null);
                }}
                aria-pressed={selected?.id === project.id}
              >
                <BlobImage blob={project.preview} alt={project.name} />
                <span>
                  <b>{project.name}</b>
                  <small>
                    {new Date(project.updatedAt).toLocaleDateString(undefined, {
                      day: "numeric",
                      month: "short",
                    })}{" "}
                    · On this device
                  </small>
                </span>
                <Ic n="next" />
              </button>
            ))}
          </div>
          {selected && (
            <section
              className="customer-project-details"
              aria-label="Project details"
            >
              <BlobImage
                blob={selected.preview}
                alt={`Saved design: ${selected.name}`}
              />
              <label className="customer-field">
                Project name
                <input
                  value={name}
                  maxLength={70}
                  onChange={(e) => setName(e.target.value)}
                />
              </label>
              <div className="customer-detail-actions">
                <button
                  className="customer-text-action"
                  onClick={() =>
                    void action(async () => {
                      await renameProject(selected, name);
                      setSelected({ ...selected, name: name.trim() });
                    }, "Project renamed.")
                  }
                >
                  Rename
                </button>
                <button
                  className="customer-primary"
                  onClick={() => void action(() => openProject(selected))}
                >
                  Continue editing <Ic n="next" />
                </button>
                <button
                  className="customer-secondary"
                  onClick={() =>
                    downloadBlob(selected.result || selected.preview)
                  }
                >
                  Download image
                </button>
                <button
                  className="customer-secondary"
                  onClick={() =>
                    void action(async () => {
                      setMessage(await shareProject(selected));
                    })
                  }
                >
                  Share image
                </button>
                {confirm === selected.id ? (
                  <div className="customer-delete-confirm">
                    <p>Delete this saved project from this device?</p>
                    <button
                      onClick={() =>
                        void action(async () => {
                          await deleteProject(selected.id);
                          setSelected(null);
                          setConfirm(null);
                        }, "Project deleted.")
                      }
                    >
                      Delete project
                    </button>
                    <button onClick={() => setConfirm(null)}>Keep it</button>
                  </div>
                ) : (
                  <button
                    className="customer-text-action customer-delete"
                    onClick={() => setConfirm(selected.id)}
                  >
                    Delete project
                  </button>
                )}
              </div>
            </section>
          )}
        </div>
      )}
      {(error || message) && (
        <p role="status" className="customer-notice">
          {error || message}
        </p>
      )}
      <p className="customer-muted">
        Download important designs as a backup. Clearing this browser’s site
        data removes local projects. Account sync is not connected yet.
      </p>
    </main>
  );
}
function SettingsPage() {
  const theme = useStore((s) => s.theme),
    [appearance, setAppearance] = useState(() => {
      try {
        return localStorage.getItem("genarch-appearance") || theme;
      } catch {
        return theme;
      }
    }),
    [connection, setConnection] = useState("Checking connection…");
  useEffect(() => {
    let alive = true;
    fetch("/api/room-designs/status")
      .then((r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then((data) => {
        if (alive)
          setConnection(
            data.configured
              ? "Connected · Ready to create designs"
              : "Not connected · Your own AI credentials are still needed",
          );
      })
      .catch(() => {
        if (alive)
          setConnection("Temporarily unavailable. Local editing still works.");
      });
    return () => {
      alive = false;
    };
  }, []);
  const change = (value: string) => {
    setAppearance(value);
    useStore
      .getState()
      .setTheme(
        value === "system"
          ? matchMedia("(prefers-color-scheme: dark)").matches
            ? "dark"
            : "light"
          : (value as "light" | "dark"),
      );
    try {
      localStorage.setItem("genarch-appearance", value);
    } catch {}
  };
  return (
    <main
      className="customer-page customer-settings-page"
      data-testid="customer-settings"
    >
      <p className="customer-kicker">MAKE YOURSELF AT HOME</p>
      <h1>
        A studio that
        <br />
        feels like you.
      </h1>
      <p className="customer-description">
        The details, just how you like them.
      </p>
      <section className="customer-setting-card">
        <div>
          <h2>Appearance</h2>
          <p>Choose your light. System follows your device.</p>
        </div>
        <label>
          Colour theme
          <select
            aria-label="Colour theme"
            value={appearance}
            onChange={(e) => change(e.target.value)}
          >
            <option value="system">System</option>
            <option value="light">Light</option>
            <option value="dark">Dark</option>
          </select>
        </label>
      </section>
      <section className="customer-setting-card">
        <div>
          <h2>Your account</h2>
          <p>
            Google and email sign-in will connect here. You can use local
            editing now.
          </p>
        </div>
        <button className="customer-secondary" onClick={() => go("account")}>
          Explore account options <Ic n="next" />
        </button>
      </section>
      <section className="customer-setting-card">
        <div>
          <h2>AI design service</h2>
          <p role="status">{connection}</p>
          <small>
            API credentials stay on the server. They are never entered or
            displayed here.
          </small>
        </div>
      </section>
      <section className="customer-setting-card">
        <div>
          <h2>Your room photos</h2>
          <p>
            Local projects stay in this browser. Generating a design sends the
            selected view to the configured AI provider, with your consent.
          </p>
          <small>
            Server generation results expire after 24 hours. Save a local copy
            or download to keep them.
          </small>
        </div>
        <button className="customer-secondary" onClick={() => go("projects")}>
          My projects
        </button>
      </section>
      <button className="customer-text-action" onClick={() => go("home")}>
        <Ic n="back" />
        Back to home
      </button>
    </main>
  );
}
function AccountPage() {
  const [signup, setSignup] = useState(false);
  return (
    <main className="customer-page customer-account">
      <div className="customer-account-photo">
        <img src={HERO} alt="Warm natural living room" />
        <div>
          <img src="/brand/genarch-logo.svg" alt="" />
          <h1>
            Your next chapter.
            <br />
            Beautifully designed.
          </h1>
        </div>
      </div>
      <section>
        <button className="customer-back" onClick={() => go("settings")}>
          <Ic n="back" />
          Settings
        </button>
        <p className="customer-kicker">YOUR GENARCH SPACE</p>
        <h2>{signup ? "A home for your ideas." : "Welcome back."}</h2>
        <p className="customer-description">
          {signup
            ? "Create, collect, and return to what inspires you."
            : "Pick up where inspiration left off."}
        </p>
        <div className="customer-account-tabs">
          <button aria-pressed={!signup} onClick={() => setSignup(false)}>
            Sign in
          </button>
          <button aria-pressed={signup} onClick={() => setSignup(true)}>
            Create account
          </button>
        </div>
        <p className="customer-notice">
          Account connections are being prepared. Keep exploring without signing
          in.
        </p>
        <button className="customer-secondary" disabled>
          Continue with Google
        </button>
        <div className="customer-or">or use your email</div>
        <form onSubmit={(e) => e.preventDefault()}>
          {signup && (
            <label className="customer-field">
              Your name
              <input autoComplete="name" disabled placeholder="Your name" />
            </label>
          )}
          <label className="customer-field">
            Email
            <input
              type="email"
              autoComplete="email"
              disabled
              placeholder="you@example.com"
            />
          </label>
          <label className="customer-field">
            Password
            <input
              type="password"
              autoComplete={signup ? "new-password" : "current-password"}
              disabled
              placeholder={signup ? "Create a password" : "Your password"}
            />
          </label>
          <button className="customer-primary" disabled>
            {signup ? "Create account" : "Sign in"}
          </button>
        </form>
        <button className="customer-text-action" onClick={() => go("home")}>
          Keep exploring <Ic n="next" />
        </button>
      </section>
    </main>
  );
}

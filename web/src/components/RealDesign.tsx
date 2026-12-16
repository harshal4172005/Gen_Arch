import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useStore } from "../store";
import { saveProject } from "../customer/projects";
import { photoToCanvas } from "../custom";
export function RealDesign() {
  const [open, setOpen] = useState(false),
    [configured, setConfigured] = useState(false),
    [prompt, setPrompt] = useState(""),
    [consent, setConsent] = useState(false),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [result, setResult] = useState("");
  const [before, setBefore] = useState(""),
    [compare, setCompare] = useState<"before" | "after">("after");
  const roomId = useStore((state) => state.roomId);
  const [style, setStyle] = useState("Warm minimal"),
    [keep, setKeep] = useState(["Windows", "Room layout"]),
    [saving, setSaving] = useState(false);
  const jobKey = "genarch-generation-" + roomId;
  const alive = useRef(true);
  useEffect(() => {
    setResult("");
    setBefore("");
    setPrompt("");
    setConsent(false);
  }, [roomId]);
  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    document.querySelector<HTMLTextAreaElement>("#real-design-prompt")?.focus();
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        setOpen(false);
      }
      if (event.key === "Tab") {
        const items = Array.from(
          document.querySelectorAll<HTMLElement>(
            ".genarch-design-overlay button:not(:disabled),.genarch-design-overlay textarea:not(:disabled),.genarch-design-overlay input:not(:disabled),.genarch-design-overlay a[href]",
          ),
        ).filter(element=>element.getClientRects().length>0);
        const first = items[0],
          last = items[items.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first?.focus();
        }
      }
    };
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("keydown", key);
      previous?.focus();
    };
  }, [open]);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  async function show() {
    setOpen(true);
    const canvas = document.querySelector<HTMLCanvasElement>(
      '[data-testid="composite"]',
    );
    if (canvas && !result) setBefore(canvas.toDataURL("image/jpeg", 0.88));
    try {
      const r = await fetch("/api/room-designs/status");
      const s = await r.json();
      setConfigured(s.configured === true);
      let previous: string | null = null;
      try {
        previous = localStorage.getItem(jobKey);
      } catch {}
      if (previous && /^[a-f0-9-]{36}$/.test(previous) && !busy) {
        const saved = await fetch("/api/room-designs/" + previous).then((r) =>
          r.ok ? r.json() : null,
        );
        if (saved?.job) {
          try {
            const reference = JSON.parse(
              sessionStorage.getItem("genarch-generation-reference") || "null",
            );
            setBefore(reference?.jobId === saved.job.id ? reference.image : "");
          } catch {
            setBefore("");
          }
          setBusy(true);
          try {
            await waitForJob(saved.job);
          } finally {
            if (alive.current) setBusy(false);
          }
        }
      }
    } catch {
      setMessage("The design service is unavailable. Please try again later.");
    }
  }
  async function waitForJob(initial: {
    id: string;
    status: string;
    error?: string;
    resultUrl: string;
  }) {
    let job = initial;
    for (
      let i = 0;
      i < 100 && ["queued", "running"].includes(job.status);
      i++
    ) {
      setMessage("Preparing your room design…");
      await new Promise((r) => setTimeout(r, 2000));
      if (!alive.current) return;
      const response = await fetch("/api/room-designs/" + job.id);
      const data = await response.json();
      if (!response.ok)
        throw Error(data.error || "Could not check design status.");
      job = data.job;
    }
    if (job.status !== "done")
      throw Error(
        job.error ||
          "This design is taking longer than expected. Reopen this panel to check it.",
      );
    setResult(job.resultUrl);
    setMessage("Your design is ready. Download it to keep a copy.");
  }
  async function generate() {
    const canvas = document.querySelector<HTMLCanvasElement>(
      '[data-testid="composite"]',
    );
    if (!canvas) {
      setMessage("Open a room photo first.");
      return;
    }
    setBusy(true);
    setMessage("Preparing your room design…");
    const previousResult = result;
    setResult("");
    let source = canvas.toDataURL("image/jpeg", 0.88);
    if (!before) setBefore(source);
    setCompare("after");
    try {
      if (previousResult) {
        const imageResponse = await fetch(previousResult);
        if (!imageResponse.ok)
          throw Error(
            "This result has expired. Open your saved project or start a new design.",
          );
        const refined = await photoToCanvas(
          new File([await imageResponse.blob()], "reference.jpg", {
            type: "image/jpeg",
          }),
        );
        source = refined.toDataURL("image/jpeg", 0.88);
      }
      const response = await fetch("/api/room-designs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          image: source,
          prompt: `${prompt.trim()}\nStyle direction: ${style}. Please preserve: ${keep.join(", ") || "existing room geometry"}. Keep the camera viewpoint, architectural proportions and believable furniture scale. Use natural material textures and realistic lighting. Change only what the brief asks for.`,
          consent,
        }),
      });
      const body = await response.json();
      if (!response.ok)
        throw Error(body.error || "The design could not be started.");
      let job = body.job;
      try {
        localStorage.setItem(jobKey, job.id);
        sessionStorage.setItem(
          "genarch-generation-reference",
          JSON.stringify({ jobId: job.id, image: before || source }),
        );
      } catch {}
      for (
        let i = 0;
        i < 100 && ["queued", "running"].includes(job.status);
        i++
      ) {
        await new Promise((r) => setTimeout(r, 2000));
        if (!alive.current) return;
        const r = await fetch("/api/room-designs/" + job.id);
        const data = await r.json();
        if (!r.ok) throw Error(data.error || "Could not check design status.");
        job = data.job;
      }
      if (job.status !== "done")
        throw Error(job.error || "This design is taking longer than expected.");
      setResult(job.resultUrl);
      setMessage("Your design is ready. Download it to keep a copy.");
    } catch (e) {
      if (previousResult) setResult(previousResult);
      setMessage((e as Error).message);
    } finally {
      if (alive.current) setBusy(false);
    }
  }
  async function saveResult() {
    setSaving(true);
    try {
      const response = await fetch(result);
      if (!response.ok) throw Error("This result is no longer available.");
      await saveProject(await response.blob());
      setMessage("Saved to My projects on this device.");
    } catch (error) {
      setMessage((error as Error).message);
    } finally {
      setSaving(false);
    }
  }
  return (
    <>
      <button
        className="genarch-ai-launch"
        aria-label="Create AI design"
        onClick={() => void show()}
      >
        Create AI design
      </button>
      {open &&
        createPortal(
          <div
            className="genarch-design-overlay customer-workbench"
            role="dialog"
            aria-modal="true"
            aria-label="Create a room design"
          >
            <section>
              <header className="customer-workbench-header">
                <span>
                  <img src="/brand/genarch-logo.svg" alt="" />
                  GenArch <small>DESIGN STUDIO</small>
                </span>
                <button
                  className="genarch-close"
                  aria-label="Close design dialog"
                  onClick={() => setOpen(false)}
                >
                  ×
                </button>
              </header>
              <div className="customer-workbench-layout">
                <div className="customer-workbench-preview">
                  {before || result ? (
                    <img
                      src={
                        compare === "before" && before
                          ? before
                          : result || before
                      }
                      alt={
                        compare === "before" && before
                          ? "Original design reference"
                          : result
                            ? "AI-generated room design"
                            : "Room design reference"
                      }
                    />
                  ) : (
                    <p>Open a room photo to start.</p>
                  )}
                  {result && before && (
                    <div
                      className="customer-result-toggle"
                      aria-label="Compare design"
                    >
                      <button
                        aria-pressed={compare === "before"}
                        onClick={() => setCompare("before")}
                      >
                        Before
                      </button>
                      <button
                        aria-pressed={compare === "after"}
                        onClick={() => setCompare("after")}
                      >
                        After
                      </button>
                    </div>
                  )}
                  <span className="customer-reference-label">
                    {result
                      ? compare === "before"
                        ? "Original reference"
                        : "AI design concept"
                      : "YOUR ROOM · YOUR STARTING POINT"}
                  </span>
                </div>
                <div className="customer-workbench-tools">
                  <p className="customer-kicker">
                    {result ? "YOUR NEW PERSPECTIVE" : "02 / MAKE IT YOURS"}
                  </p>
                  <h2>
                    {result
                      ? "A room that feels like you."
                      : "What would you change?"}
                  </h2>
                  <p>
                    {result
                      ? "Compare, refine, and keep what you love."
                      : "Start with your ideas. We’ll help bring them into focus."}
                  </p>
                  <label htmlFor="real-design-prompt">
                    What would you change?
                  </label>
                  <textarea
                    id="real-design-prompt"
                    value={prompt}
                    onChange={(e) => setPrompt(e.target.value)}
                    maxLength={1500}
                    rows={3}
                    placeholder="Make it warm and calm. Keep my sofa and windows."
                  />
                  <fieldset className="customer-style-options">
                    <legend>Style direction</legend>
                    {["Warm minimal", "Natural", "Contemporary"].map(
                      (option) => (
                        <button
                          key={option}
                          type="button"
                          aria-pressed={style === option}
                          onClick={() => setStyle(option)}
                          disabled={busy}
                        >
                          {option}
                        </button>
                      ),
                    )}
                  </fieldset>
                  <fieldset className="customer-keep-options">
                    <legend>Keep in place</legend>
                    {["Windows", "Room layout", "My furniture"].map(
                      (option) => (
                        <button
                          key={option}
                          type="button"
                          aria-pressed={keep.includes(option)}
                          onClick={() =>
                            setKeep((old) =>
                              old.includes(option)
                                ? old.filter((item) => item !== option)
                                : [...old, option],
                            )
                          }
                          disabled={busy}
                        >
                          {keep.includes(option) ? "✓ " : ""}
                          {option}
                        </button>
                      ),
                    )}
                  </fieldset>
                  <small className="customer-model-note">
                    These guide the design. Check the result for any unwanted
                    changes.
                  </small>
                  {!configured && (
                    <p className="customer-notice" role="status">
                      AI generation is not connected yet. Your editor and quick
                      previews still work.
                    </p>
                  )}
                  <label className="genarch-design-consent">
                    <input
                      type="checkbox"
                      checked={consent}
                      onChange={(e) => setConsent(e.target.checked)}
                      disabled={busy}
                    />
                    Send this room photo and my instructions to Gemini to
                    generate a design.
                  </label>
                  <button
                    className="customer-generate"
                    aria-label="Generate room design"
                    disabled={!configured || busy || !consent || !prompt.trim()}
                    onClick={() => void generate()}
                  >
                    {busy
                      ? "Creating your design…"
                      : result
                        ? "Refine design"
                        : "Create design"}{" "}
                    <span aria-hidden="true">✦</span>
                  </button>
                  <p
                    className="customer-generation-status"
                    role="status"
                    aria-live="polite"
                  >
                    {message}
                  </p>
                  {result && (
                    <div className="customer-result-actions">
                      <button
                        disabled={saving || busy}
                        onClick={() => void saveResult()}
                      >
                        {saving ? "Saving…" : "Save to project"}
                      </button>
                      <a href={result} download="GenArch-room-design.jpg">
                        Download design
                      </a>
                    </div>
                  )}
                  <p className="customer-model-note">
                    AI concept image. Check dimensions before making changes.
                    Server results expire after 24 hours; save or download to
                    keep a copy.
                  </p>
                </div>
              </div>
            </section>
          </div>,
          document.body,
        )}
    </>
  );
}

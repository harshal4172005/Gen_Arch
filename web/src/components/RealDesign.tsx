import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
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
  const alive = useRef(true);
  useEffect(()=>{if(!open)return;const previous=document.activeElement as HTMLElement|null;document.querySelector<HTMLTextAreaElement>('#real-design-prompt')?.focus();const key=(event:KeyboardEvent)=>{if(event.key==='Escape'){event.preventDefault();event.stopPropagation();setOpen(false);}if(event.key==='Tab'){const items=Array.from(document.querySelectorAll<HTMLElement>('.genarch-design-overlay button:not(:disabled),.genarch-design-overlay textarea,.genarch-design-overlay input,.genarch-design-overlay a'));const first=items[0],last=items[items.length-1];if(event.shiftKey&&document.activeElement===first){event.preventDefault();last?.focus();}else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus();}}};document.addEventListener('keydown',key);return()=>{document.removeEventListener('keydown',key);previous?.focus();};},[open]);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  async function show() {
    setOpen(true);
    try {
      const r = await fetch("/api/room-designs/status");
      const s = await r.json();
      setConfigured(s.configured === true);
      const previous = localStorage.getItem("genarch-last-generation");
      if (previous && /^[a-f0-9-]{36}$/.test(previous) && !busy) {
        const saved = await fetch("/api/room-designs/" + previous).then((r) =>
          r.ok ? r.json() : null,
        );
        if (saved?.job) {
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
    setResult("");
    const source = canvas.toDataURL("image/jpeg", 0.88);
    setBefore(source);
    setCompare("after");
    try {
      const response = await fetch("/api/room-designs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          image: source,
          prompt,
          consent,
        }),
      });
      const body = await response.json();
      if (!response.ok)
        throw Error(body.error || "The design could not be started.");
      let job = body.job;
      try {
        localStorage.setItem("genarch-last-generation", job.id);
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
      setMessage((e as Error).message);
    } finally {
      if (alive.current) setBusy(false);
    }
  }
  return (
    <>
      <button className="genarch-ai-launch" aria-label="Create AI design" onClick={() => void show()}>Create AI design</button>
      {open && createPortal(
        <div
          className="genarch-design-overlay"
          role="dialog"
          aria-modal="true"
          aria-label="Create a room design"
        >
          <section>
            <button
              className="genarch-close"
              onClick={() => {
                setOpen(false);
              }}
              aria-label="Close design dialog"
            >
              ×
            </button>
            <h2>Imagine your room differently.</h2>
            <p>
              Describe the changes you want. The current photo and visible edits
              will be your reference.
            </p>
            {!configured && (
              <p role="status">
                AI generation is not connected yet. Your editor and quick
                previews still work.
              </p>
            )}
            <label htmlFor="real-design-prompt">What would you change?</label>
            <textarea
              id="real-design-prompt"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              maxLength={2000}
              rows={4}
              placeholder="Keep the windows and sofa. Add warm lighting and natural colours."
            />
            <label className="genarch-design-consent">
              <input
                type="checkbox"
                checked={consent}
                onChange={(e) => setConsent(e.target.checked)}
              />
              Send this room photo and my instructions to Gemini to generate a
              design.
            </label>
            <button
              onClick={() => void generate()}
              disabled={!configured || busy || !consent || !prompt.trim()}
            >
              {busy ? "Creating your design…" : "Generate room design"}
            </button>
            <p role="status">{message}</p>
            {result && (
              <>
                {before && (
                  <div style={{ display: "flex", gap: 8, margin: "12px 0" }}>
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
                <img
                  src={compare === "before" && before ? before : result}
                  alt={
                    compare === "before" && before
                      ? "Original design reference"
                      : "AI-generated room design"
                  }
                />
                <a href={result} download="GenArch-room-design.jpg">
                  Download design
                </a>
                <p>
                  AI concept image. Verify proportions, product suitability and
                  construction details. Results are retained for 24 hours.
                </p>
              </>
            )}
          </section>
        </div>, document.body
      )}
    </>
  );
}

import { useEffect, useRef, useState } from "react";
import {
  CAPTURE_STEPS,
  frameDifference,
  inspectFrame,
  photoFromVideo,
  type FrameQuality,
} from "./capture";
import type { Photo } from "./model";

export function useDialog(onClose: () => void) {
  const root = useRef<HTMLDivElement>(null),
    close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null,
      bodyOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    root.current?.querySelector<HTMLElement>("button,input,textarea")?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        close.current();
      }
      if (e.key === "Tab") {
        const nodes = [
          ...(root.current?.querySelectorAll<HTMLElement>(
            "button:not(:disabled),input:not(:disabled),textarea,select,a[href]",
          ) || []),
        ].filter((n) => n.getClientRects().length);
        if (!nodes.length) return;
        const first = nodes[0],
          last = nodes[nodes.length - 1];
        if (
          e.shiftKey &&
          (document.activeElement === first ||
            !root.current?.contains(document.activeElement))
        ) {
          last.focus();
          e.preventDefault();
        } else if (
          !e.shiftKey &&
          (document.activeElement === last ||
            !root.current?.contains(document.activeElement))
        ) {
          first.focus();
          e.preventDefault();
        }
      }
    };
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("keydown", key);
      document.body.style.overflow = bodyOverflow;
      previous?.focus();
    };
  }, []);
  return root;
}

export function CameraCapture({
  onClose,
  onUse,
  onUpload,
  remaining,
}: {
  onClose(): void;
  onUse(photos: Photo[]): void;
  onUpload(): void;
  remaining: number;
}) {
  const root = useDialog(onClose),
    video = useRef<HTMLVideoElement>(null),
    stream = useRef<MediaStream | null>(null),
    previous = useRef<number[]>(),
    lastCapture = useRef<number[]>(),
    stable = useRef(0),
    qualityRef = useRef<FrameQuality>(),
    shotsRef = useRef<Photo[]>([]),
    autoRef = useRef(false),
    takeRef = useRef<() => void>(() => {});
  const [shots, setShots] = useState<Photo[]>([]),
    [error, setError] = useState(""),
    [auto, setAuto] = useState(false),
    [quality, setQuality] = useState<FrameQuality>(),
    [progress, setProgress] = useState(0),
    [live, setLive] = useState(false),
    [review, setReview] = useState(false),
    [facing, setFacing] = useState<"environment" | "user">("environment"),
    [retry, setRetry] = useState(0),
    [visible, setVisible] = useState(!document.hidden),
    [needsNewView, setNeedsNewView] = useState(false);
  const target = Math.min(3, remaining),
    step = CAPTURE_STEPS[Math.min(shots.length, 2)];
  shotsRef.current = shots;
  autoRef.current = auto;
  const stop = () => {
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    if (video.current) video.current.srcObject = null;
  };
  useEffect(() => {
    const change = () => setVisible(!document.hidden);
    document.addEventListener("visibilitychange", change);
    return () => document.removeEventListener("visibilitychange", change);
  }, []);
  useEffect(() => {
    if (review || !visible) return;
    let cancelled = false;
    setError("");
    setLive(false);
    previous.current = undefined;
    stable.current = 0;
    setProgress(0);
    (async () => {
      try {
        if (!window.isSecureContext)
          throw Error(
            "The in-app camera needs a secure HTTPS address on your phone. You can upload room photos now.",
          );
        if (!navigator.mediaDevices?.getUserMedia)
          throw Error(
            "This browser cannot open the camera. Upload room photos instead.",
          );
        const s = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: facing },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
          audio: false,
        });
        if (cancelled) {
          s.getTracks().forEach((t) => t.stop());
          return;
        }
        stream.current = s;
        const v = video.current;
        if (v) {
          v.srcObject = s;
          await v.play();
        }
      } catch (e) {
        if (cancelled) return;
        stop();
        setLive(false);
        const name = (e as DOMException).name;
        setError(
          name === "NotAllowedError"
            ? "Camera access was not allowed. Enable it in your browser’s site permissions, or upload photos instead."
            : name === "NotFoundError"
              ? "No camera was found. You can upload photos from your device."
              : name === "NotReadableError"
                ? "The camera is busy in another app. Close it there and try again."
                : (e as Error).message,
        );
      }
    })();
    return () => {
      cancelled = true;
      stop();
    };
  }, [review, visible, facing, retry]);
  takeRef.current = () => {
    const v = video.current;
    if (!v || shotsRef.current.length >= target) return;
    try {
      const shot = photoFromVideo(v, shotsRef.current.length);
      const next = [...shotsRef.current, shot];
      shotsRef.current = next;
      setShots(next);
      lastCapture.current = qualityRef.current?.signature;
      stable.current = 0;
      setProgress(0);
      if (next.length >= target) setReview(true);
    } catch (e) {
      setError((e as Error).message);
    }
  };
  useEffect(() => {
    if (!live || review || !visible) return;
    const canvas = document.createElement("canvas");
    canvas.width = 80;
    canvas.height = 60;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return;
    const timer = setInterval(() => {
      const v = video.current;
      if (!v || v.readyState < 2) return;
      ctx.drawImage(v, 0, 0, 80, 60);
      const data = ctx.getImageData(0, 0, 80, 60),
        q = inspectFrame(data.data, 80, 60, previous.current);
      previous.current = q.signature;
      qualityRef.current = q;
      setQuality(q);
      const different =
        !lastCapture.current ||
        frameDifference(q.signature, lastCapture.current) > 14;
      setNeedsNewView(!different);
      if (q.ready && different && autoRef.current) {
        stable.current += 300;
        setProgress(Math.min(1, stable.current / 1800));
        if (stable.current >= 1800) takeRef.current();
      } else {
        stable.current = 0;
        setProgress(0);
      }
    }, 300);
    return () => clearInterval(timer);
  }, [live, review, visible]);
  return (
    <div className="r-dialog-backdrop">
      <div
        className="r-camera-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="capture-title"
        ref={root}
      >
        <header>
          <div>
            <span className="r-eyebrow">GUIDED ROOM CAPTURE</span>
            <h2 id="capture-title">
              {review ? "Your room, from your perspective." : step.title}
            </h2>
          </div>
          <button
            className="r-icon-button"
            onClick={onClose}
            aria-label="Close camera"
          >
            ✕
          </button>
        </header>
        {review ? (
          <>
            <p className="r-muted">
              Choose clear, different views. You can redesign from one photo;
              extra views add context.
            </p>
            <div className="r-capture-review">
              {shots.map((s, i) => (
                <div key={s.id}>
                  <img src={s.src} alt={`Captured room view ${i + 1}`} />
                  <span>View {i + 1}</span>
                  <button
                    onClick={() => {
                      setShots(shots.filter((x) => x.id !== s.id));
                      lastCapture.current = undefined;
                    }}
                    aria-label={`Remove captured view ${i + 1}`}
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>
            <div className="r-dialog-actions">
              <button
                onClick={() => {
                  setReview(false);
                  lastCapture.current = undefined;
                }}
                disabled={shots.length >= target}
              >
                Capture another view
              </button>
              <button
                className="r-primary"
                onClick={() => onUse(shots)}
                disabled={!shots.length}
              >
                Use {shots.length} {shots.length === 1 ? "photo" : "photos"} →
              </button>
            </div>
          </>
        ) : (
          <>
            <p className="r-muted">
              {step.hint} No special angles or measurements needed.
            </p>
            <div className="r-camera-view">
              <video
                ref={video}
                autoPlay
                muted
                playsInline
                onLoadedData={() => setLive(true)}
                aria-label="Live room camera"
              />
              {!live && !error && (
                <div className="r-camera-message">
                  {visible
                    ? "Opening your camera…"
                    : "Camera paused while this tab is hidden."}
                </div>
              )}
              {error ? (
                <div className="r-camera-message">
                  <b>Let’s get a clear view.</b>
                  <p>{error}</p>
                  <button onClick={() => setRetry((n) => n + 1)}>
                    Try camera again
                  </button>
                  <button onClick={onUpload}>Upload photos instead</button>
                </div>
              ) : (
                <>
                  <div className="r-viewfinder" />
                  <span className="r-live-pill">
                    {live ? "● CAMERA ON" : "CONNECTING"}
                  </span>
                  <div className="r-camera-coach" role="status">
                    {needsNewView
                      ? "Take a few steps to a different viewpoint."
                      : quality?.hint ||
                        "Hold your phone comfortably and show the room."}
                    {auto && (
                      <div className="r-capture-progress">
                        <i style={{ width: `${progress * 100}%` }} />
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
            <div className="r-capture-controls">
              <button
                onClick={() => {
                  setFacing((x) =>
                    x === "environment" ? "user" : "environment",
                  );
                  setLive(false);
                }}
                disabled={Boolean(error)}
              >
                Switch camera
              </button>
              <button
                className="r-shutter"
                onClick={() => takeRef.current()}
                disabled={!live || Boolean(error)}
                aria-label={`Capture room view ${shots.length + 1}`}
              >
                <span />
              </button>
              <button
                aria-pressed={auto}
                className={auto ? "active" : ""}
                onClick={() => setAuto(!auto)}
                disabled={Boolean(error)}
              >
                Auto capture {auto ? "on" : "off"}
              </button>
            </div>
            <div className="r-capture-bottom">
              <span>
                {shots.length} of {target} suggested views
                {auto ? " · Hold still to capture" : ""}
              </span>
              <button onClick={() => setReview(true)} disabled={!shots.length}>
                Review photos →
              </button>
            </div>
            <div className="r-capture-thumbs">
              {shots.map((s, i) => (
                <img key={s.id} src={s.src} alt={`Captured view ${i + 1}`} />
              ))}
            </div>
            <p className="r-small">
              Photos stay on this device. Auto capture checks light, image
              detail and movement; it does not identify objects or verify
              complete room coverage.
            </p>
          </>
        )}
      </div>
    </div>
  );
}

import { lazy, StrictMode, Suspense, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
const photoStudio =
  location.pathname.startsWith("/redesign") ||
  location.pathname.startsWith("/development/capture");
const architecture =
  location.pathname.startsWith("/architecture") ||
  location.pathname.startsWith("/development/architecture");
const development = location.pathname === "/development";
const Root = lazy(() =>
  development
    ? import("./DevelopmentLab")
    : photoStudio
      ? import("./redesign/RedesignApp")
      : architecture
        ? import("./architecture/ArchitectureApp")
        : import("./LegacyApp"),
);
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Suspense
      fallback={
        <div style={{ padding: 40, fontFamily: "system-ui", color: "#68755f" }}>
          Opening GenArch…
        </div>
      }
    >
      <LabGuard>
        <Root />
      </LabGuard>
    </Suspense>
  </StrictMode>,
);
if ((architecture || photoStudio) && "serviceWorker" in navigator)
  void navigator.serviceWorker
    .register("/sw.js")
    .then((r) => r.update())
    .catch(() => {});

function LabGuard({ children }: { children: React.ReactNode }) {
  const restricted = development || architecture || photoStudio;
  const [ok, setOk] = useState(!restricted);
  useEffect(() => {
    if (!restricted) return;
    fetch("/api/lab/session", { cache: "no-store" })
      .then((r) => {
        if (r.ok) setOk(true);
        else location.replace("/lab/login");
      })
      .catch(() => location.replace("/lab/login"));
  }, [restricted]);
  return ok ? (
    <>{children}</>
  ) : (
    <div style={{ padding: 40, fontFamily: "system-ui" }}>
      Checking private workspace access…
    </div>
  );
}

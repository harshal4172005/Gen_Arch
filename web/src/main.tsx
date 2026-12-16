import { lazy, StrictMode, Suspense } from "react";
import { createRoot } from "react-dom/client";
const photoStudio =
  location.pathname.startsWith("/redesign") || location.pathname.startsWith("/development/capture");
const architecture = location.pathname.startsWith("/architecture") || location.pathname.startsWith("/development/architecture");
const development = location.pathname === "/development";
const Root = lazy(() =>
  development ? import("./DevelopmentLab") : photoStudio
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
      <Root />
    </Suspense>
  </StrictMode>,
);
if ((architecture || photoStudio) && "serviceWorker" in navigator)
  void navigator.serviceWorker
    .register("/sw.js")
    .then((r) => r.update())
    .catch(() => {});

import { lazy, StrictMode, Suspense, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import "./boot.css";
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
        <div className="genarch-boot" role="status"><span className="genarch-boot-lines" aria-hidden="true"/><img src="/brand/genarch-logo.svg" alt=""/><strong>GenArch</strong><small>Opening your studio…</small></div>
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
    let alive=true;
    const check=()=>fetch("/api/lab/session", { cache: "no-store" })
      .then((r) => {
        if(!alive)return;
        if (r.ok) setOk(true);
        else {setOk(false);location.replace("/lab/login");}
      })
      .catch(() => {if(alive){setOk(false);location.replace("/lab/login");}});
    void check();
    const shown=()=>{void check();};
    const visible=()=>{if(!document.hidden)void check();};
    const locked=(event:StorageEvent)=>{if(event.key==='genarch-lab-lock'){setOk(false);location.replace('/lab/login');}};
    window.addEventListener('pageshow',shown);document.addEventListener('visibilitychange',visible);
    window.addEventListener('storage',locked);
    const timer=setInterval(shown,10000);
    return()=>{alive=false;clearInterval(timer);window.removeEventListener('storage',locked);window.removeEventListener('pageshow',shown);document.removeEventListener('visibilitychange',visible);};
  }, [restricted]);
  return ok ? (
    <>{children}</>
  ) : (
    <div style={{ padding: 40, fontFamily: "system-ui" }}>
      Checking private workspace access…
    </div>
  );
}

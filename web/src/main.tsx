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
    <Suspense fallback={null}>
      <LabGuard>
        <Root />
        <StudioReady />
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

function StudioReady() {
  useEffect(() => {
    const entrance = document.getElementById("studio-entrance");
    if (!entrance) return;
    let firstVisit = location.pathname === "/";
    try {
      firstVisit &&= !sessionStorage.getItem("genarch-entered");
    } catch { /* Storage may be disabled. */ }
    const animate = firstVisit && !matchMedia("(prefers-reduced-motion: reduce)").matches;
    const shownSince = performance.getEntriesByName("first-contentful-paint")[0]?.startTime ?? 0;
    let removal: number | undefined;
    const finish = window.setTimeout(() => {
      try { sessionStorage.setItem("genarch-entered", "1"); } catch {}
      entrance.classList.add("boot-finished");
      removal = window.setTimeout(() => entrance.remove(), animate ? 220 : 0);
    }, animate ? Math.max(0, 1450 - (performance.now() - shownSince)) : 0);
    return () => { clearTimeout(finish); clearTimeout(removal); };
  }, []);
  return null;
}

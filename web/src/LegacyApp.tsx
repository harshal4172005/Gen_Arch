import { App } from "./App";
import { ScoreSheet } from "./components/StaffHome";
import { UpdateBar } from "./components/UpdateBar";
import { startGlassWatch } from "./glass";
import { startOffline } from "./offline";
import { useStore } from "./store";
import { startSync } from "./sync";
import "./styles.css";
import "./studio-polish.css";
import "./customer/customer.css";
((window as any).__genarch ??= {}).store = useStore;
startGlassWatch();
startOffline();
startSync();
export default function LegacyApp() {
  return (
    <>
      <App />
      <ScoreSheet />
      <UpdateBar />
    </>
  );
}

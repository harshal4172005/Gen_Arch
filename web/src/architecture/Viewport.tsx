import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import {
  ArchitectureScene,
  type SceneEvents,
  type SceneOptions,
} from "./scene";
import type { Project } from "./model";
export type ViewportAPI = {
  home(overhead?: boolean): void;
  focus(id: string): void;
  png(): Promise<Blob>;
  glb(): Promise<Blob>;
};
export const Viewport = forwardRef<
  ViewportAPI,
  { project: Project; options: SceneOptions; events: SceneEvents }
>(function Viewport({ project, options, events }, ref) {
  const host = useRef<HTMLDivElement>(null),
    scene = useRef<ArchitectureScene | null>(null),
    latest = useRef(events);
  latest.current = events;
  const [error, setError] = useState("");
  useEffect(() => {
    if (!host.current) return;
    let instance: ArchitectureScene | undefined;
    try {
      instance = new ArchitectureScene(host.current, {
        selectRoom: (id) => latest.current.selectRoom(id),
        selectObject: (id) => latest.current.selectObject(id),
        moveObject: (id, x, z) => latest.current.moveObject(id, x, z),
        notice: (t) => latest.current.notice(t),
      });
      scene.current = instance;
      instance.update(project, options);
      instance.home();
    } catch {
      instance?.dispose();
      scene.current = null;
      setError(
        "3D graphics could not start on this device. The 2D editor is still available. Try a browser with WebGL enabled.",
      );
      return;
    }
    return () => {
      instance?.dispose();
      scene.current = null;
    };
  }, []); // one renderer per viewport
  useEffect(() => {
    scene.current?.update(project, options);
  }, [project, options]);
  useImperativeHandle(
    ref,
    () => ({
      home: (overhead) => scene.current?.home(overhead),
      focus: (id) => scene.current?.focus(id),
      png: () =>
        scene.current
          ? scene.current.png()
          : Promise.reject(new Error("3D view is unavailable.")),
      glb: () =>
        scene.current
          ? scene.current.glb()
          : Promise.reject(new Error("3D view is unavailable.")),
    }),
    [],
  );
  return (
    <div className="a-three" ref={host} data-testid="architecture-3d">
      {error && (
        <div className="a-graphics-error">
          <b>2D mode is ready</b>
          <p>{error}</p>
        </div>
      )}
    </div>
  );
});

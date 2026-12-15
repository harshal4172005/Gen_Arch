import { useRef, useState } from "react";
import {
  area,
  bounds,
  FLOORS,
  roomCenter,
  type Point,
  type Project,
} from "./model";
export type PlanTool =
  "select" | "trace" | "calibrate" | "door" | "window" | "edit";
export function PlanView({
  project,
  selected,
  selectedObject,
  tool,
  reference,
  dimensions,
  draft,
  onPoint,
  onSelect,
  onSelectObject,
  onMoveObject,
  onEdit,
}: {
  project: Project;
  selected: string | null;
  selectedObject: string | null;
  tool: PlanTool;
  reference: boolean;
  dimensions: boolean;
  draft: Point[];
  onPoint(p: Point): void;
  onSelect(id: string): void;
  onSelectObject(id: string): void;
  onMoveObject(id: string, x: number, z: number): void;
  onEdit(id: string, points: Point[]): void;
}) {
  const svg = useRef<SVGSVGElement>(null);
  const [drag, setDrag] = useState<{
    kind: "vertex" | "item";
    id: string;
    index?: number;
    point: Point;
  } | null>(null);
  const rect = bounds([
    [0, 0],
    [project.reference.width, project.reference.height],
    ...project.rooms.flatMap((r) => r.points),
  ]);
  const pos = (e: React.PointerEvent | React.MouseEvent): Point => {
    const matrix = svg.current?.getScreenCTM();
    if (!matrix) return [0, 0];
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(
      matrix.inverse(),
    );
    return [Math.round(p.x * 20) / 20, Math.round(p.y * 20) / 20];
  };
  const up = (e: React.PointerEvent) => {
    if (!drag) return;
    const p = pos(e);
    if (drag.kind === "item") onMoveObject(drag.id, p[0], p[1]);
    else {
      const room = project.rooms.find((r) => r.id === drag.id);
      if (room)
        onEdit(
          room.id,
          room.points.map((v, i) => (i === drag.index ? p : v)),
        );
    }
    setDrag(null);
  };
  return (
    <svg
      ref={svg}
      className={`a-plan tool-${tool}`}
      viewBox={`${rect.x - 1} ${rect.z - 1} ${rect.width + 2} ${rect.depth + 2}`}
      aria-label="Editable 2D floor plan"
      onClick={(e) => {
        if (tool !== "select" && tool !== "edit" && !drag) onPoint(pos(e));
      }}
      onPointerMove={(e) => {
        if (drag) setDrag({ ...drag, point: pos(e) });
      }}
      onPointerUp={up}
      onPointerCancel={() => setDrag(null)}
    >
      <defs>
        <pattern id="a-grid" width="1" height="1" patternUnits="userSpaceOnUse">
          <path
            d="M 1 0 L 0 0 0 1"
            fill="none"
            stroke="#d5dce0"
            strokeWidth=".012"
          />
        </pattern>
      </defs>
      <rect
        x={rect.x - 1}
        y={rect.z - 1}
        width={rect.width + 2}
        height={rect.depth + 2}
        fill="url(#a-grid)"
      />
      {reference && (
        <image
          href={project.reference.src}
          x="0"
          y="0"
          width={project.reference.width}
          height={project.reference.height}
          opacity={project.reference.opacity}
          preserveAspectRatio="none"
          pointerEvents="none"
        />
      )}
      {project.rooms.map((r) => {
        const ps =
          drag?.kind === "vertex" && drag.id === r.id
            ? r.points.map((p, i) => (i === drag.index ? drag.point : p))
            : r.points;
        const [x, z] = roomCenter({ ...r, points: ps });
        const b = bounds(ps);
        return (
          <g
            key={r.id}
            onClick={(e) => {
              if (tool === "select" || tool === "edit") {
                e.stopPropagation();
                onSelect(r.id);
              }
            }}
            className="a-plan-room"
            data-testid={`plan-room-${r.id}`}
          >
            <polygon
              points={ps.map((p) => p.join(",")).join(" ")}
              fill={FLOORS[r.floor].color}
              fillOpacity={reference ? 0.46 : 0.68}
              stroke={selected === r.id ? "#7760dd" : "#798582"}
              strokeWidth={selected === r.id ? 0.065 : 0.025}
            />
            <text
              x={x}
              y={z - 0.08}
              fontSize=".18"
              textAnchor="middle"
              fill="#303d39"
            >
              {r.name}
            </text>
            <text
              x={x}
              y={z + 0.2}
              fontSize=".14"
              textAnchor="middle"
              fill="#687570"
            >
              {area(ps).toFixed(1)} m²
            </text>
            {dimensions && b.width > 1 && (
              <>
                <text
                  x={b.x + b.width / 2}
                  y={b.z - 0.13}
                  textAnchor="middle"
                  fontSize=".14"
                  fill="#6f767b"
                >
                  {b.width.toFixed(2)} m
                </text>
                <text
                  x={b.x - 0.13}
                  y={b.z + b.depth / 2}
                  textAnchor="middle"
                  fontSize=".14"
                  fill="#6f767b"
                  transform={`rotate(-90 ${b.x - 0.13} ${b.z + b.depth / 2})`}
                >
                  {b.depth.toFixed(2)} m
                </text>
              </>
            )}
          </g>
        );
      })}
      {project.furniture.map((f) => {
        const p =
          drag?.kind === "item" && drag.id === f.id ? drag.point : [f.x, f.z];
        return (
          <g
            key={f.id}
            data-object-id={f.id}
            aria-label={f.kind}
            transform={`translate(${p[0]} ${p[1]}) rotate(${(f.rotation * 180) / Math.PI})`}
            onClick={(e) => {
              if (tool === "select") {
                e.stopPropagation();
                onSelectObject(f.id);
              }
            }}
            onPointerDown={(e) => {
              if (tool === "select" && selectedObject === f.id) {
                e.stopPropagation();
                e.currentTarget.setPointerCapture(e.pointerId);
                setDrag({ kind: "item", id: f.id, point: [f.x, f.z] });
              }
            }}
          >
            <rect
              x={-f.width / 2}
              y={-f.depth / 2}
              width={f.width}
              height={f.depth}
              rx=".06"
              fill={f.color}
              stroke={selectedObject === f.id ? "#6e54e4" : "#817e70"}
              strokeWidth={selectedObject === f.id ? 0.06 : 0.018}
            />
            <path
              d={`M ${-f.width / 2 + 0.06} ${-f.depth / 2 + 0.1} H ${f.width / 2 - 0.06}`}
              stroke="#9b9587"
              strokeWidth=".035"
            />
          </g>
        );
      })}
      {project.openings.map((o) => (
        <g
          key={o.id}
          transform={`translate(${o.at[0]} ${o.at[1]})`}
          pointerEvents="none"
        >
          <circle r=".07" fill={o.kind === "door" ? "#b1844d" : "#58928c"} />
        </g>
      ))}
      {tool === "edit" &&
        project.rooms
          .find((r) => r.id === selected)
          ?.points.map((p, i) => (
            <circle
              key={i}
              cx={
                drag?.kind === "vertex" && drag.index === i
                  ? drag.point[0]
                  : p[0]
              }
              cy={
                drag?.kind === "vertex" && drag.index === i
                  ? drag.point[1]
                  : p[1]
              }
              r=".11"
              fill="white"
              stroke="#735be0"
              strokeWidth=".045"
              onPointerDown={(e) => {
                e.stopPropagation();
                e.currentTarget.setPointerCapture(e.pointerId);
                setDrag({ kind: "vertex", id: selected!, index: i, point: p });
              }}
            />
          ))}
      {draft.length > 0 && (
        <g pointerEvents="none">
          <polyline
            points={draft.map((p) => p.join(",")).join(" ")}
            fill={tool === "trace" ? "#a898eb33" : "none"}
            stroke="#7256dc"
            strokeWidth=".055"
            strokeDasharray=".15 .08"
          />
          {draft.map(([x, z], i) => (
            <circle key={i} cx={x} cy={z} r=".08" fill="#7256dc" />
          ))}
        </g>
      )}
    </svg>
  );
}

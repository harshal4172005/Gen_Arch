import {
  area,
  bounds,
  FLOORS,
  openingOnWall,
  roomCenter,
  wallsOf,
  type Project,
} from "./model";
const esc = (v: string) =>
  v.replace(
    /[&<>"']/g,
    (c) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&apos;",
      })[c]!,
  );
export function drawingSvg(p: Project) {
  const b = bounds([
      [0, 0],
      [p.reference.width, p.reference.height],
      ...p.rooms.flatMap((r) => r.points),
    ]),
    parts: string[] = [], labels: string[] = [];
  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${b.x - 1} ${b.z - 1.5} ${b.width + 2} ${b.depth + 3}" width="${(b.width + 2) * 20}mm" height="${(b.depth + 3) * 20}mm"><title>${esc(p.name)} — GenArch concept plan</title><metadata>Units in viewBox: metres. Approximate source reconstruction. Verify dimensions before construction.</metadata><rect x="${b.x - 1}" y="${b.z - 1.5}" width="${b.width + 2}" height="${b.depth + 3}" fill="#ffffff"/><g font-family="Arial,sans-serif"><text x="${b.x}" y="${b.z - 0.75}" font-size=".32" fill="#334139">${esc(p.name)}</text><text x="${b.x}" y="${b.z - 0.4}" font-size=".13" fill="#7f8d78">GENARCH · CONCEPT PLAN · METRES · VERIFY DIMENSIONS</text>`,
  );
  for (const r of p.rooms) {
    const [x, z] = roomCenter(r),
      rb = bounds(r.points);
    parts.push(
      `<polygon points="${r.points.map((p) => p.join(",")).join(" ")}" fill="${FLOORS[r.floor].color}" fill-opacity=".25"/>`,
    );
    labels.push(
      `<text x="${x}" y="${z - 0.08}" text-anchor="middle" font-size=".18" fill="#39473e">${esc(r.name)}</text><text x="${x}" y="${z + 0.18}" text-anchor="middle" font-size=".13" fill="#7d8974">${area(r.points).toFixed(1)} m²</text><text x="${rb.x + rb.width / 2}" y="${rb.z - 0.08}" text-anchor="middle" font-size=".115" fill="#7d8974">${rb.width.toFixed(2)} m</text>`,
    );
  }
  for (const f of p.furniture)
    parts.push(
      `<rect x="${-f.width / 2}" y="${-f.depth / 2}" width="${f.width}" height="${f.depth}" rx=".035" transform="translate(${f.x} ${f.z}) rotate(${(f.rotation * 180) / Math.PI})" fill="${f.color}" fill-opacity=".55" stroke="#9f9d8c" stroke-width=".014"/>`,
    );
  for (const w of wallsOf(p.rooms)) {
    parts.push(
      `<path d="M${w.a.join(" ")}L${w.b.join(" ")}" stroke="#46524a" stroke-width="${p.wallThickness}" fill="none"/>`,
    );
    const angle = Math.atan2(w.b[1] - w.a[1], w.b[0] - w.a[0]);
    for (const o of p.openings.filter((o) => openingOnWall(o, w))) {
      const dx = (Math.cos(angle) * o.width) / 2,
        dz = (Math.sin(angle) * o.width) / 2;
      parts.push(
        `<path d="M${o.at[0] - dx} ${o.at[1] - dz}L${o.at[0] + dx} ${o.at[1] + dz}" stroke="${o.kind === "door" ? "#ffffff" : "#90b5b0"}" stroke-width="${p.wallThickness + 0.035}" fill="none"/>`,
      );
    }
  }
  parts.push(`<g paint-order="stroke" stroke="#ffffff" stroke-width=".045" stroke-linejoin="round">${labels.join('')}</g>`);
  parts.push(
    `<text x="${b.x}" y="${b.z + b.depth + 1}" font-size=".12" fill="#87927f">Concept geometry. Not a construction or permit drawing. © GenArch</text></g></svg>`,
  );
  return parts.join("");
}

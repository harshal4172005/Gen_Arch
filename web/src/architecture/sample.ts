import { type Room, type Project, type Point, CATALOGUE } from "./model";
const points = (p: number[][]) => p.map(([x, z]) => [x / 80, z / 80] as Point);
const room = (
  id: string,
  name: string,
  kind: string,
  p: number[][],
  floor: Room["floor"] = "oak",
  openEdges: number[] = [],
  note = "",
): Room => ({
  id,
  name,
  kind,
  points: points(p),
  floor,
  color: "#e8e4dc",
  openEdges,
  note,
});
export function sampleProject(): Project {
  const rooms = [
    room(
      "bed2",
      "Bedroom 02",
      "bedroom",
      [
        [47, 47],
        [286, 47],
        [286, 354],
        [47, 354],
      ],
      "oak",
      [],
      "3.8 × 3.0 m on supplied plan",
    ),
    room(
      "bed3",
      "Bedroom 03",
      "bedroom",
      [
        [286, 47],
        [519, 47],
        [519, 354],
        [286, 354],
      ],
      "oak",
      [],
      "3.8 × 3.0 m on supplied plan",
    ),
    room(
      "bed4",
      "Bedroom 04",
      "bedroom",
      [
        [519, 47],
        [760, 47],
        [760, 354],
        [519, 354],
      ],
      "oak",
      [],
      "3.8 × 3.0 m on supplied plan",
    ),
    room(
      "kids",
      "Kids’ retreat",
      "living",
      [
        [210, 354],
        [760, 354],
        [760, 555],
        [425, 555],
        [425, 835],
        [348, 835],
        [348, 708],
        [302, 708],
        [302, 451],
        [210, 451],
      ],
      "oak",
      [2, 3, 4, 8, 9],
    ),
    room(
      "laundry",
      "Laundry",
      "utility",
      [
        [47, 354],
        [210, 354],
        [210, 485],
        [47, 485],
      ],
      "terrazzo",
    ),
    room(
      "wc",
      "Powder room",
      "bathroom",
      [
        [47, 485],
        [210, 485],
        [210, 560],
        [47, 560],
      ],
      "terrazzo",
    ),
    room(
      "bath",
      "Shared bathroom",
      "bathroom",
      [
        [47, 560],
        [302, 560],
        [302, 708],
        [47, 708],
      ],
      "terrazzo",
    ),
    room(
      "hall",
      "Inner hall",
      "circulation",
      [
        [210, 451],
        [302, 451],
        [302, 560],
        [210, 560],
      ],
      "oak",
      [0, 1, 2],
    ),
    room(
      "dining",
      "Dining room",
      "dining",
      [
        [425, 555],
        [760, 555],
        [760, 755],
        [760, 835],
        [425, 835],
        [425, 760],
      ],
      "oak",
      [2, 3, 4],
      "4.2 × 3.5 m on supplied plan",
    ),
    room(
      "alfresco",
      "Alfresco terrace",
      "outdoor",
      [
        [760, 340],
        [1035, 340],
        [1035, 755],
        [760, 755],
      ],
      "deck",
      [0, 1, 2, 3],
      "5.4 × 3.6 m on supplied plan",
    ),
    room(
      "bed1",
      "Primary suite",
      "bedroom",
      [
        [47, 708],
        [348, 708],
        [348, 835],
        [425, 835],
        [425, 1014],
        [198, 1014],
        [47, 1014],
      ],
      "oak",
      [],
      "4.7 × 3.9 m on supplied plan",
    ),
    room(
      "ensuite",
      "Ensuite",
      "bathroom",
      [
        [47, 1014],
        [198, 1014],
        [198, 1090],
        [293, 1090],
        [293, 1223],
        [47, 1223],
      ],
      "stone",
    ),
    room(
      "wir",
      "Walk-in wardrobe",
      "wardrobe",
      [
        [198, 1014],
        [425, 1014],
        [425, 1223],
        [293, 1223],
        [293, 1090],
        [198, 1090],
      ],
      "oak",
    ),
    room(
      "kitchen",
      "Kitchen",
      "kitchen",
      [
        [425, 835],
        [610, 835],
        [610, 1155],
        [490, 1155],
        [490, 1223],
        [425, 1223],
      ],
      "stone",
      [0, 1],
    ),
    room(
      "pantry",
      "Walk-in pantry",
      "utility",
      [
        [490, 1155],
        [610, 1155],
        [610, 1223],
        [490, 1223],
      ],
      "stone",
    ),
    room(
      "family",
      "Family lounge",
      "living",
      [
        [760, 755],
        [1035, 755],
        [1035, 1223],
        [610, 1223],
        [610, 835],
        [760, 835],
      ],
      "oak",
      [3, 4, 5],
      "5.8 × 5.3 m on supplied plan",
    ),
    room(
      "entry",
      "Entry gallery",
      "circulation",
      [
        [410, 1223],
        [740, 1223],
        [740, 1331],
        [535, 1331],
        [535, 1506],
        [535, 1580],
        [410, 1580],
        [410, 1331],
      ],
      "stone",
      [0, 3, 7],
    ),
    room(
      "cinema",
      "Cinema room",
      "cinema",
      [
        [47, 1223],
        [410, 1223],
        [410, 1580],
        [47, 1580],
      ],
      "walnut",
      [],
      "4.6 × 4.5 m on supplied plan",
    ),
    room(
      "study",
      "Home office",
      "study",
      [
        [535, 1331],
        [740, 1331],
        [740, 1580],
        [535, 1580],
        [535, 1506],
      ],
      "oak",
      [4],
      "3.0 × 2.5 m on supplied plan",
    ),
    room(
      "garage",
      "Double garage",
      "garage",
      [
        [740, 1223],
        [1190, 1223],
        [1190, 1675],
        [740, 1675],
      ],
      "concrete",
    ),
    room(
      "porch",
      "Entrance porch",
      "outdoor",
      [
        [410, 1580],
        [740, 1580],
        [740, 1770],
        [410, 1770],
      ],
      "stone",
      [0, 1, 2, 3],
    ),
  ];
  let count = 0;
  const furniture: Project["furniture"] = [];
  const put = (
    roomId: string,
    kind: string,
    x: number,
    z: number,
    rotation = 0,
    width?: number,
    depth?: number,
    color?: string,
  ) => {
    const c = CATALOGUE.find((c) => c.kind === kind)!;
    furniture.push({
      ...c,
      id: `sample-${++count}`,
      roomId,
      x: x / 80,
      z: z / 80,
      rotation: (rotation * Math.PI) / 180,
      width: width ?? c.width,
      depth: depth ?? c.depth,
      color: color ?? c.color,
    });
  };
  put("bed2", "bed", 185, 176, 90);
  put("bed3", "bed", 384, 176, -90);
  put("bed4", "bed", 630, 153);
  put("bed1", "bed", 194, 825);
  for (const [id, x, z] of [
    ["bed2", 85, 105],
    ["bed3", 475, 105],
    ["bed4", 713, 103],
    ["bed1", 278, 785],
  ] as [string, number, number][]) {
    put(id, "cabinet", x, z, 0, 0.5, 0.48);
  }
  put("bed1", "chair", 115, 951, 35);
  put("bed1", "plant", 365, 925);
  put("kids", "sofa", 610, 510, 0, 1.9, 0.75);
  put("kids", "cabinet", 585, 379, 0, 1.6, 0.35);
  put("dining", "table", 592, 690, 0, 1.85, 0.95);
  for (const x of [541, 592, 644]) {
    put("dining", "chair", x, 619, 0, 0.42, 0.48, "#a59883");
    put("dining", "chair", x, 759, 180, 0.42, 0.48, "#a59883");
  }
  put("family", "rug", 887, 1005, 0, 3.05, 3.4);
  put("family", "sofa", 879, 876, 0, 2.4, 0.9);
  put("family", "sofa", 784, 1007, 90, 2.35, 0.9);
  put("family", "chair", 887, 1120, 180);
  put("family", "coffee", 884, 995, 0, 1.1, 0.7);
  put("family", "cabinet", 1000, 1005, 90, 2, 0.35);
  put("family", "plant", 992, 808);
  put("kitchen", "island", 575, 920, 0, 0.72, 1.85);
  put("kitchen", "cabinet", 452, 975, 90, 2.5, 0.55);
  put("pantry", "cabinet", 550, 1200, 0, 1.25, 0.35);
  put("cinema", "rug", 228, 1415, 0, 3.5, 3.4);
  put("cinema", "sofa", 107, 1422, 90, 2.6, 0.85, "#8d9290");
  put("cinema", "sofa", 216, 1520, 180, 2.25, 0.85, "#8d9290");
  put("cinema", "cabinet", 378, 1410, 90, 2.3, 0.35, "#544c46");
  put("study", "desk", 678, 1440, 90, 1.55, 0.65);
  put("study", "chair", 611, 1440, -90, 0.55, 0.55);
  put("study", "plant", 579, 1531);
  put("bath", "bath", 86, 631);
  put("bath", "cabinet", 174, 679, 0, 1.05, 0.48, "#e5ddd0");
  put("ensuite", "cabinet", 206, 1188, 0, 1.65, 0.48);
  put("ensuite", "bath", 97, 1154, 0, 0.65, 1.15);
  put("laundry", "cabinet", 104, 377, 0, 1.3, 0.6);
  put("wir", "cabinet", 385, 1101, 90, 1.8, 0.5);
  put("alfresco", "sofa", 895, 416, 0, 1.95, 0.8, "#bebbb0");
  put("alfresco", "chair", 850, 641, 25);
  put("alfresco", "coffee", 966, 641, 0, 0.75, 0.75);
  put("alfresco", "plant", 1001, 376);
  put("garage", "car", 854, 1445);
  put("garage", "car", 1055, 1445);
  const openings: Project["openings"] = [];
  const open = (
    kind: "door" | "window",
    x: number,
    z: number,
    width: number,
    height = kind === "door" ? 2.15 : 1.45,
    sill = kind === "door" ? 0 : 0.85,
  ) =>
    openings.push({
      id: `opening-${openings.length}`,
      kind,
      at: [x / 80, z / 80],
      width,
      height,
      sill,
    });
  [
    [258, 354],
    [331, 354],
    [726, 354],
    [210, 449],
    [210, 527],
    [264, 560],
    [389, 835],
    [242, 1090],
    [550, 1155],
    [703, 1223],
    [474, 1580],
  ].forEach(([x, z]) => open("door", x, z, 0.86));
  [
    [171, 47],
    [404, 47],
    [760, 202],
    [47, 631],
    [47, 860],
    [47, 1394],
    [233, 1580],
    [634, 1580],
    [1035, 871],
    [1035, 1133],
    [760, 435],
    [760, 650],
  ].forEach(([x, z]) => open("window", x, z, 1.5));
  open("door", 966, 1675, 4.4, 2.4);
  open("door", 894, 755, 2.65, 2.4);
  return {
    version: 1,
    calibrated: true,
    name: "Linden Residence",
    rooms,
    furniture,
    openings,
    wallHeight: 2.8,
    wallThickness: 0.16,
    wallColor: "#eeeae2",
    reference: {
      src: "/plans/reference-floorplan.png",
      width: 15,
      height: 22.7625,
      opacity: 0.35,
    },
    provenance:
      "Manually reconstructed from your supplied image at approximately 80 px/m, calibrated against the 3.8 m bedroom depth. Labels are the source dimensions; generated dimensions are approximate. Verify on site before construction.",
    updatedAt: new Date().toISOString(),
  };
}

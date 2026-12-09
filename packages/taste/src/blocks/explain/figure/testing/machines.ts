type Raw = Readonly<Record<string, unknown>>
type At = readonly [number, number, number]
export type Scene = {
  readonly camera?: { readonly azimuth: number; readonly elevation: number }
  readonly pose?: { readonly apart: number }
  readonly groups?: readonly { readonly name: string; readonly apart: At }[]
  readonly parts: readonly Raw[]
}

const box = (name: string, at: At, size: At, more: Raw = {}): Raw => ({
  name,
  kind: "box",
  tone: "structure",
  at,
  size,
  ...more,
})
const cyl = (name: string, at: At, radius: number, height: number, more: Raw = {}): Raw => ({
  name,
  kind: "cylinder",
  tone: "structure",
  at,
  radius,
  height,
  ...more,
})
const rod = (name: string, axis: "x" | "y", at: At, length: number, radius: number, more: Raw = {}): Raw => ({
  name,
  kind: "rod",
  tone: "structure",
  axis,
  at,
  length,
  radius,
  ...more,
})
const lit = { tone: "lit" }
const base = { tone: "base" }
const corners = (x: number, y: number) =>
  [
    [-x, -y],
    [x, -y],
    [-x, y],
    [x, y],
  ] as const

const stage: Scene = {
  camera: { azimuth: -35, elevation: 30 },
  groups: [
    { name: "carriage", apart: [0, 0, 40] },
    { name: "knob", apart: [40, 0, 0] },
  ],
  parts: [
    box("Base", [-100, -40, 0], [200, 80, 10], { ...base, round: 3 }),
    ...corners(88, 30).map(([x, y], at) => cyl(`Foot ${String(at + 1)}`, [x, y, -4], 5, 4, base)),
    box("End block 1", [-100, -30, 10], [12, 60, 30]),
    box("End block 2", [88, -30, 10], [12, 60, 30]),
    rod("Rail 1", "x", [-88, -20, 14], 176, 4),
    rod("Rail 2", "x", [-88, 20, 14], 176, 4),
    rod("Screw 1", "x", [-88, 0, 22], 68, 3),
    rod("Screw 2", "x", [20, 0, 22], 68, 3),
    box("Carriage", [-20, -30, 18], [40, 60, 16], { ...lit, group: "carriage" }),
    box("Table", [-24, -34, 34], [48, 68, 4], { round: 2, group: "carriage" }),
    rod("Knob", "x", [100, 0, 22], 10, 7, { group: "knob" }),
    rod("Knob cap", "x", [110, 0, 22], 2, 5, { group: "knob" }),
    ...corners(94, 20).map(([x, y], at) => cyl(`Block bolt ${String(at + 1)}`, [x, y, 40], 3, 2)),
    {
      name: "Travel scale",
      kind: "ticks",
      on: "Base",
      tone: "base",
      at: [-80, 32, 10],
      axis: "x",
      length: 160,
      every: 4,
      major: 5,
      mark: 3,
    },
    { name: "Pointer", kind: "needle", on: "Table", tone: "base", at: [0, -26, 38], length: 6, turn: 0.5 },
    { name: "Knob grip", kind: "knurl", on: "Knob", tone: "base", count: 30 },
  ],
}

const pillowBlock: Scene = {
  camera: { azimuth: -40, elevation: 28 },
  groups: [
    { name: "cap", apart: [0, 0, 30] },
    { name: "pulley", apart: [-40, 0, 0] },
  ],
  parts: [
    box("Base plate", [-80, -40, 0], [160, 80, 8], { ...base, round: 3 }),
    ...corners(70, 32).map(([x, y], at) => cyl(`Foot ${String(at + 1)}`, [x, y, -3], 6, 3, base)),
    box("Housing", [-25, -30, 8], [50, 60, 40], { round: 4 }),
    box("Bearing cap", [-20, -25, 48], [40, 50, 6], { round: 3, group: "cap" }),
    ...[-12, 12].flatMap((x, at) => [
      cyl(`Cap washer ${String(at + 1)}`, [x, -12, 54], 4.5, 1, { group: "cap" }),
      cyl(`Cap bolt ${String(at + 1)}`, [x, -12, 55], 3, 4, { group: "cap" }),
    ]),
    cyl("Grease nipple", [0, 15, 54], 2, 5, { group: "cap" }),
    { name: "Nipple seat", kind: "ring", on: "Bearing cap", tone: "base", at: [0, 15, 54], radius: 3.5 },
    rod("Shaft 1", "x", [-80, 0, 28], 55, 8, lit),
    rod("Pulley", "x", [-92, 0, 28], 12, 20, { group: "pulley" }),
    rod("Shaft 2", "x", [25, 0, 28], 35, 8),
    rod("Collar", "x", [60, 0, 28], 6, 11),
    rod("Shaft 3", "x", [66, 0, 28], 14, 8),
    ...corners(60, 28).flatMap(([x, y], at) => [
      cyl(`Washer ${String(at + 1)}`, [x, y, 8], 6, 1),
      cyl(`Hold-down ${String(at + 1)}`, [x, y, 9], 4, 3),
    ]),
    { name: "Collar grip", kind: "knurl", on: "Collar", tone: "base", count: 24 },
  ],
}

const bracket: Scene = {
  camera: { azimuth: -30, elevation: 32 },
  groups: [
    { name: "bolts", apart: [0, 0, 30] },
    { name: "pin", apart: [0, -40, 0] },
  ],
  parts: [
    box("Plate", [-60, -40, 0], [120, 80, 6], { ...base, round: 2 }),
    box("Web", [-40, -6, 6], [80, 12, 60]),
    box("Flange", [-40, 6, 6], [80, 30, 6]),
    box("Rib", [-3, 6, 12], [6, 24, 30]),
    ...[-28, 28].flatMap((x, at) => [
      cyl(`Bolt washer ${String(at + 1)}`, [x, 22, 12], 6, 1, { group: "bolts" }),
      cyl(`Bolt ${String(at + 1)}`, [x, 22, 13], 4.5, 4, { group: "bolts" }),
    ]),
    rod("Pin", "y", [20, -26, 48], 20, 4, { ...lit, group: "pin" }),
    rod("Collar", "y", [20, -32, 48], 6, 7, { group: "pin" }),
    box("Stop block", [-48, -34, 6], [18, 18, 14], { round: 5 }),
    cyl("Roller", [-22, -25, 6], 8, 14),
    ...corners(54, 34).map(([x, y], at) => cyl(`Screw ${String(at + 1)}`, [x, y, 6], 3, 1.5, base)),
    {
      name: "Plate scale",
      kind: "ticks",
      on: "Plate",
      tone: "base",
      at: [10, -38, 6],
      axis: "x",
      length: 36,
      every: 3,
      major: 4,
      mark: 2,
    },
    { name: "Collar grip", kind: "knurl", on: "Collar", tone: "base", count: 20 },
  ],
}

const motorPump: Scene = {
  camera: { azimuth: -50, elevation: 26 },
  pose: { apart: 0 },
  groups: [
    { name: "motor", apart: [-60, 0, 0] },
    { name: "coupling", apart: [0, 0, 40] },
  ],
  parts: [
    box("Base", [-120, -40, 0], [240, 80, 8], { ...base, round: 4 }),
    box("Foot 1", [-100, -30, 8], [10, 60, 10], { group: "motor" }),
    box("Foot 2", [-50, -30, 8], [10, 60, 10], { group: "motor" }),
    rod("Motor body", "x", [-110, 0, 40], 80, 22, { group: "motor" }),
    rod("End cap", "x", [-30, 0, 40], 6, 18, { group: "motor" }),
    rod("Motor shaft", "x", [-24, 0, 40], 20, 4, { group: "motor" }),
    box("Terminal box", [-80, -10, 62], [24, 20, 10], { group: "motor" }),
    ...[-95, -45].flatMap((x) =>
      [-24, 24].map((y) => cyl(`Foot bolt ${String(x)} ${String(y)}`, [x, y, 18], 3, 3, { group: "motor" })),
    ),
    rod("Coupling", "x", [-4, 0, 40], 8, 9, { ...lit, group: "coupling" }),
    rod("Pump shaft", "x", [4, 0, 40], 16, 4),
    box("Pump body", [20, -28, 8], [60, 56, 56], { round: 6 }),
    cyl("Outlet", [50, 0, 64], 10, 20),
    cyl("Outlet flange", [50, 0, 84], 14, 3),
    rod("Inlet", "x", [80, 0, 30], 20, 10),
    rod("Inlet flange", "x", [100, 0, 30], 3, 14),
    cyl("Gauge", [35, -15, 64], 8, 4),
    {
      name: "Gauge dial",
      kind: "ticks",
      on: "Gauge",
      tone: "base",
      at: [35, -15, 68],
      axis: "round",
      radius: 7,
      count: 24,
      major: 4,
      mark: 1.5,
    },
    { name: "Gauge needle", kind: "needle", on: "Gauge", tone: "base", at: [35, -15, 68], length: 5, turn: 0.3 },
    { name: "Coupling grip", kind: "knurl", on: "Coupling", tone: "base", count: 24 },
  ],
}

const leverPump: Scene = {
  camera: { azimuth: -45, elevation: 30 },
  groups: [{ name: "handle", apart: [0, 0, 30] }],
  parts: [
    box("Base", [-90, -50, 0], [180, 100, 8], { ...base, round: 4 }),
    box("Pump foot", [-20, -20, 8], [40, 40, 8], { round: 3 }),
    cyl("Barrel", [0, 0, 16], 12, 70),
    cyl("Barrel cap", [0, 0, 86], 14, 4),
    cyl("Piston rod", [0, 0, 90], 3, 30, lit),
    box("Pivot post", [6, -3, 90], [6, 6, 30]),
    rod("Handle", "x", [-60, 0, 123], 100, 3, { group: "handle" }),
    rod("Grip", "x", [40, 0, 123], 20, 4, { group: "handle" }),
    rod("Spout", "x", [-42, 0, 70], 30, 4),
    cyl("Spout tip", [-38, 0, 58], 4, 8),
    cyl("Bucket", [-38, 0, 8], 14, 30),
    ...corners(80, 40).map(([x, y], at) => cyl(`Bolt ${String(at + 1)}`, [x, y, 8], 3, 2, base)),
    { name: "Bucket rim", kind: "ring", on: "Bucket", tone: "base", at: [-38, 0, 38], radius: 12 },
    { name: "Grip knurl", kind: "knurl", on: "Grip", tone: "base", count: 20 },
    {
      name: "Stroke scale",
      kind: "ticks",
      on: "Base",
      tone: "base",
      at: [30, -44, 8],
      axis: "x",
      length: 40,
      every: 5,
      major: 2,
      mark: 3,
    },
  ],
}

const handles = (drawer: string, z: number, group?: string) => {
  const more = group === undefined ? {} : { group }
  return [
    box(`${drawer} post 1`, [-15, -46, z], [4, 4, 4], more),
    box(`${drawer} post 2`, [11, -46, z], [4, 4, 4], more),
    box(`${drawer} pull`, [-15, -48, z], [30, 2, 4], more),
  ]
}

const cabinet: Scene = {
  camera: { azimuth: -30, elevation: 25 },
  groups: [{ name: "drawer", apart: [0, -60, 0] }],
  parts: [
    box("Plinth", [-60, -40, 0], [120, 80, 6], base),
    ...corners(52, 32).map(([x, y], at) => cyl(`Foot ${String(at + 1)}`, [x, y, -4], 4, 4, base)),
    box("Side 1", [-60, -40, 6], [6, 80, 100]),
    box("Side 2", [54, -40, 6], [6, 80, 100]),
    box("Back", [-54, 34, 6], [108, 6, 100]),
    box("Top", [-62, -42, 106], [124, 84, 6]),
    box("Shelf 1", [-54, -40, 40], [108, 74, 2]),
    box("Shelf 2", [-54, -40, 72], [108, 74, 2]),
    box("Drawer 1", [-52, -42, 6], [104, 76, 32]),
    box("Drawer 2", [-52, -42, 42], [104, 76, 28], { ...lit, group: "drawer" }),
    box("Drawer 3", [-52, -42, 74], [104, 76, 30]),
    ...handles("Drawer 1", 20),
    ...handles("Drawer 2", 54, "drawer"),
    ...handles("Drawer 3", 87),
    { name: "Top dots", kind: "dots", on: "Top", tone: "base", at: [-40, -30, 112], columns: 5, rows: 3, gap: 6 },
  ],
}

const train = (name: string, x: number, y: number, low: number, radius: number, more: Raw = {}) => [
  cyl(`${name} arbor 1`, [x, y, 6], 2, low - 6),
  cyl(`${name} wheel`, [x, y, low], radius, 4, more),
  cyl(`${name} pinion`, [x, y, low + 4], 6, 4),
  cyl(`${name} arbor 2`, [x, y, low + 8], 2, 38 - low),
  { name: `${name} teeth`, kind: "knurl", on: `${name} wheel`, tone: "base", count: 40 },
]

const gearTrain: Scene = {
  camera: { azimuth: -35, elevation: 40 },
  groups: [{ name: "top", apart: [0, 0, 40] }],
  parts: [
    box("Plate", [-70, -50, 0], [140, 100, 6], base),
    ...corners(60, 40).map(([x, y], at) => cyl(`Pillar ${String(at + 1)}`, [x, y, 6], 4, 40)),
    box("Top plate", [-70, -50, 46], [140, 100, 4], { group: "top" }),
    ...train("First", -30, 0, 20, 16),
    ...train("Second", 0, 10, 26, 14, lit),
    ...train("Third", 30, 0, 20, 16),
    { name: "Top ring", kind: "ring", on: "Top plate", tone: "base", at: [0, 10, 50], radius: 8 },
  ],
}

const lock: Scene = {
  camera: { azimuth: -40, elevation: 25 },
  groups: [
    { name: "key", apart: [-40, 0, 0] },
    { name: "bar", apart: [0, 0, 30] },
  ],
  parts: [
    box("Cradle", [-50, -20, 0], [100, 40, 10], base),
    rod("Plug", "x", [-50, 0, 22], 100, 12),
    ...[-30, -10, 10, 30].flatMap((x, at) => [
      cyl(`Key pin ${String(at + 1)}`, [x, 0, 34], 3, 8, at === 1 ? lit : {}),
      cyl(`Driver pin ${String(at + 1)}`, [x, 0, 42], 3, 10),
      cyl(`Spring ${String(at + 1)}`, [x, 0, 52], 2.5, 18),
    ]),
    ...corners(53, 13).map(([x, y], at) => box(`Post ${String(at + 1)}`, [x - 3, y - 3, 0], [6, 6, 70])),
    box("Bar", [-56, -16, 70], [112, 32, 6], { group: "bar" }),
    box("Key", [-80, -2, 18], [30, 4, 8], { group: "key" }),
    box("Bow", [-96, -10, 14], [16, 20, 16], { group: "key", round: 4 }),
    { name: "Bar dots", kind: "dots", on: "Bar", tone: "base", at: [-50, -6, 76], columns: 12, rows: 2, gap: 4 },
  ],
}

const thermostat: Scene = {
  camera: { azimuth: -30, elevation: 50 },
  groups: [{ name: "dial", apart: [0, 0, 20] }],
  parts: [
    box("Wall plate", [-50, -50, 0], [100, 100, 6], { ...base, round: 8 }),
    cyl("Body", [0, 0, 6], 40, 14),
    cyl("Dial ring", [0, 0, 20], 34, 4, { group: "dial" }),
    cyl("Face", [0, 0, 24], 28, 1, { group: "dial" }),
    cyl("Hub", [0, 0, 25], 3, 2, { ...lit, group: "dial" }),
    ...[-30, -6, 18].map((x, at) => box(`Button ${String(at + 1)}`, [x, -48, 6], [12, 6, 3])),
    ...corners(42, 42).map(([x, y], at) => cyl(`Screw ${String(at + 1)}`, [x, y, 6], 2.5, 1.5, base)),
    cyl("Lamp", [30, 35, 6], 2, 2),
    {
      name: "Scale",
      kind: "ticks",
      on: "Face",
      tone: "base",
      at: [0, 0, 25],
      axis: "round",
      radius: 26,
      count: 40,
      major: 5,
      mark: 2,
    },
    { name: "Needle", kind: "needle", on: "Face", tone: "base", at: [0, 0, 25], length: 20, turn: 0.3 },
  ],
}

const robotArm: Scene = {
  camera: { azimuth: -40, elevation: 25 },
  groups: [{ name: "forearm", apart: [40, 0, 0] }],
  parts: [
    box("Base", [-50, -50, 0], [100, 100, 8], { ...base, round: 6 }),
    cyl("Turret", [0, 0, 8], 30, 16),
    box("Shoulder", [-12, -15, 24], [24, 30, 30]),
    rod("Shoulder pin 1", "y", [0, -25, 44], 10, 6),
    rod("Shoulder pin 2", "y", [0, 15, 44], 10, 6),
    box("Upper arm", [-8, -10, 54], [16, 20, 60]),
    rod("Elbow pin 1", "y", [0, -20, 104], 10, 5),
    rod("Elbow pin 2", "y", [0, 10, 104], 10, 5),
    box("Forearm", [8, -8, 96], [70, 16, 14], { group: "forearm" }),
    rod("Wrist", "x", [78, 0, 103], 8, 7, { group: "forearm" }),
    box("Gripper", [86, -12, 96], [6, 24, 14], { ...lit, group: "forearm" }),
    box("Finger 1", [92, -12, 96], [16, 4, 6], { group: "forearm" }),
    box("Finger 2", [92, 8, 96], [16, 4, 6], { group: "forearm" }),
    ...corners(40, 40).map(([x, y], at) => cyl(`Bolt ${String(at + 1)}`, [x, y, 8], 3, 2, base)),
    {
      name: "Turret scale",
      kind: "ticks",
      on: "Turret",
      tone: "base",
      at: [0, 0, 24],
      axis: "round",
      radius: 29,
      count: 36,
      major: 3,
      mark: 2,
    },
    { name: "Wrist knurl", kind: "knurl", on: "Wrist", tone: "base", count: 20 },
  ],
}

const rack: Scene = {
  camera: { azimuth: -35, elevation: 22 },
  groups: [{ name: "pulled", apart: [0, -60, 0] }],
  parts: [
    box("Plinth", [-40, -30, 0], [80, 60, 4], base),
    ...corners(38, 28).map(([x, y], at) => box(`Post ${String(at + 1)}`, [x - 2, y - 2, 4], [4, 4, 96])),
    ...[20, 44, 68].map((z, at) => box(`Shelf ${String(at + 1)}`, [-36, -30, z], [72, 60, 2])),
    box("Top", [-40, -30, 100], [80, 60, 4]),
    ...[4, 22, 46, 70].flatMap((z, at) => [
      box(`Server ${String(at + 1)}`, [-34, -28, z], [68, 56, 14], at === 1 ? { ...lit, group: "pulled" } : {}),
      {
        name: `Server ${String(at + 1)} lamps`,
        kind: "dots",
        on: `Server ${String(at + 1)}`,
        tone: "base",
        at: [-30, -24, z + 14],
        columns: 6,
        rows: 1,
        gap: 4,
      },
    ]),
  ],
}

const dialGauge: Scene = {
  camera: { azimuth: -45, elevation: 35 },
  groups: [{ name: "work", apart: [0, -50, 0] }],
  parts: [
    box("Base", [-60, -40, 0], [120, 80, 14], { ...base, round: 4 }),
    ...corners(50, 30).map(([x, y], at) => cyl(`Foot ${String(at + 1)}`, [x, y, -3], 5, 3, base)),
    cyl("Column", [-40, 0, 14], 6, 90),
    box("Clamp", [-34, -6, 80], [10, 12, 14]),
    rod("Arm", "x", [-24, 0, 87], 50, 3),
    cyl("Body", [40, 0, 80], 14, 14),
    cyl("Bezel", [40, 0, 94], 14, 2),
    cyl("Hub", [40, 0, 96], 1.5, 1.5),
    cyl("Stem", [40, 0, 70], 3, 10),
    cyl("Plunger", [40, 0, 50], 1.5, 20, lit),
    cyl("Contact point", [40, 0, 46], 2.5, 4),
    box("Workpiece", [25, -15, 14], [30, 30, 32], { group: "work" }),
    rod("Clamp screw", "y", [-29, -12, 87], 6, 2.5),
    rod("Clamp knob", "y", [-29, -18, 87], 6, 5),
    {
      name: "Dial",
      kind: "ticks",
      on: "Bezel",
      tone: "base",
      at: [40, 0, 96],
      axis: "round",
      radius: 12,
      count: 50,
      major: 5,
      mark: 1.5,
    },
    { name: "Hand", kind: "needle", on: "Bezel", tone: "base", at: [40, 0, 96], length: 10, turn: 0.2 },
    {
      name: "Base scale",
      kind: "ticks",
      on: "Base",
      tone: "base",
      at: [-20, -36, 14],
      axis: "x",
      length: 70,
      every: 5,
      major: 2,
      mark: 3,
    },
    { name: "Knob grip", kind: "knurl", on: "Clamp knob", tone: "base", count: 20 },
  ],
}

export const machines = {
  stage,
  pillowBlock,
  bracket,
  motorPump,
  leverPump,
  cabinet,
  gearTrain,
  lock,
  thermostat,
  robotArm,
  rack,
  dialGauge,
} satisfies Readonly<Record<string, Scene>>

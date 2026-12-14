type Raw = Record<string, unknown>

const box = (name: string, at: readonly number[], size: readonly number[], tone = "structure"): Raw => ({
  name,
  kind: "box",
  tone,
  at,
  size,
})
const turned = (
  name: string,
  axis: string,
  at: readonly number[],
  profile: readonly (readonly number[])[],
  tone = "structure",
): Raw => ({
  name,
  kind: "turned",
  tone,
  at,
  axis,
  profile,
})
const pipe = (name: string, points: readonly (readonly number[])[], radius: number, more: Raw = {}): Raw => ({
  name,
  kind: "pipe",
  tone: "subject",
  points,
  radius,
  ...more,
})
const spindle = (...args: Parameters<typeof turned>): Raw => ({ ...turned(...args), group: "spindle" })
const stem = (...args: Parameters<typeof turned>): Raw => ({ ...turned(...args), group: "stem" })
const floor = box("Floor", [-200, -140, -8], [400, 280, 8], "base")

export const loopScene = {
  camera: { azimuth: -35, elevation: 25 },
  groups: [{ name: "line", apart: [0, -140, 0] }],
  parts: [
    floor,
    { name: "Column", kind: "cylinder", tone: "lit", at: [0, 0, 0], radius: 20, height: 160 },
    { ...box("Inlet", [-120, -55, 0], [20, 20, 50]), group: "line" },
    { ...box("Outlet", [100, -55, 0], [20, 20, 130]), group: "line" },
    pipe(
      "Loop",
      [
        [-100, -45, 40],
        [45, -45, 40],
        [45, 45, 40],
        [-45, 45, 40],
        [-45, 45, 120],
        [-45, -45, 120],
        [100, -45, 120],
      ],
      4,
      { bend: 12, collars: [{ at: 0.05, radius: 7, length: 6 }], group: "line" },
    ),
  ],
}

export const crossingScene = {
  camera: { azimuth: 30, elevation: 30 },
  groups: [{ name: "rise", apart: [0, 0, 60] }],
  parts: [
    floor,
    pipe(
      "Pipe A",
      [
        [-150, 0, 30],
        [150, 0, 30],
      ],
      4,
    ),
    pipe(
      "Pipe B",
      [
        [0, -120, 48],
        [0, 120, 48],
      ],
      4,
    ),
    {
      ...pipe(
        "Pipe C",
        [
          [-150, -100, 14],
          [-40, -100, 14],
          [60, 100, 64],
          [150, 100, 64],
        ],
        3,
        { bend: 20, group: "rise" },
      ),
      tone: "lit",
    },
    box("Block", [-30, -30, 0], [60, 20, 22]),
  ],
}

export const slotScene = {
  camera: { azimuth: -50, elevation: 25 },
  groups: [{ name: "spindle", apart: [0, 90, 0] }],
  parts: [
    floor,
    box("Bracket base", [-30, -10, 0], [60, 8, 40]),
    box("Bracket left", [-30, -10, 40], [20, 8, 40]),
    box("Bracket right", [10, -10, 40], [20, 8, 40]),
    box("Far bracket", [-30, 70, 0], [60, 8, 44]),
    spindle(
      "Shaft A",
      "y",
      [0, 0, 50],
      [
        [-60, 5],
        [10, 5],
      ],
    ),
    spindle(
      "Pulley",
      "y",
      [0, 0, 50],
      [
        [10, 8],
        [12, 8],
        [12, 30],
        [16, 30],
        [20, 24],
        [24, 30],
        [28, 30],
        [28, 8],
        [30, 8],
      ],
      "lit",
    ),
    spindle(
      "Shaft B",
      "y",
      [0, 0, 50],
      [
        [30, 5],
        [70, 5],
      ],
    ),
    spindle(
      "Shaft end",
      "y",
      [0, 0, 50],
      [
        [78, 5],
        [90, 5],
        [94, 3],
      ],
    ),
  ],
}

export const socketScene = {
  camera: { azimuth: 20, elevation: 35 },
  groups: [
    { name: "ball", apart: [0, 0, 30] },
    { name: "stem", apart: [40, 0, 0] },
  ],
  parts: [
    floor,
    turned(
      "Socket post",
      "z",
      [0, 0, 0],
      [
        [0, 20],
        [10, 20],
        [10, 12],
        [14, 12],
      ],
    ),
    { name: "Ball", kind: "ball", tone: "lit", group: "ball", at: [0, 0, 24], radius: 10 },
    ...[0, 1, 2, 3].map((at) => {
      const angle = (at * Math.PI) / 2
      const [x, y] = [Math.cos(angle), Math.sin(angle)]
      const [cx, cy] = [x * 12, y * 12]
      return box(`Claw ${String(at + 1)}`, [cx - 2, cy - 2, 16], [4, 4, 16])
    }),
    { name: "Stem ball", kind: "ball", tone: "subject", group: "stem", at: [60, 0, 40], radius: 18 },
    stem(
      "Stem",
      "x",
      [0, 0, 40],
      [
        [10, 3],
        [42, 3],
      ],
    ),
  ],
}

const belt = (y: number, name: string): Raw =>
  pipe(
    name,
    [
      [76, y, 29],
      [179, y, 29],
      [179, y, -29],
      [-29, y, -29],
      [-29, y, 29],
      [74, y, 29],
    ],
    3,
    { bend: 29 },
  )

const pulley = (name: string, x: number, tone = "structure") =>
  turned(
    name,
    "y",
    [x, 0, 0],
    [
      [-12, 30],
      [-6, 30],
      [-6, 26],
      [6, 26],
      [6, 30],
      [12, 30],
    ],
    tone,
  )

export const beltScene = {
  camera: { azimuth: -60, elevation: 20 },
  groups: [{ name: "belt", apart: [0, 0, 60] }],
  parts: [
    box("Floor", [-80, -60, -100], [310, 120, 8], "base"),
    pulley("Drive pulley", 0, "lit"),
    pulley("Driven pulley", 150),
    { ...belt(0, "Belt"), tone: "subject", group: "belt" },
    turned(
      "Drive shaft",
      "y",
      [0, 0, 0],
      [
        [12, 6],
        [40, 6],
      ],
    ),
    turned(
      "Driven shaft",
      "y",
      [150, 0, 0],
      [
        [12, 6],
        [40, 6],
      ],
    ),
  ],
}

export const hardScenes = {
  loop: loopScene,
  crossing: crossingScene,
  slot: slotScene,
  socket: socketScene,
  belt: beltScene,
}

const columns = [0, 1, 2, 3, 4, 5].map((k) => -150 + k * 60)

export const machineScene = {
  camera: { azimuth: -125, elevation: 28 },
  parts: [
    box("Base", [-200, -100, -10], [400, 200, 10], "base"),
    box("Header", [-190, 40, 60], [380, 30, 30]),
    box("Leg 1", [-180, 45, 0], [20, 20, 60]),
    box("Leg 2", [160, 45, 0], [20, 20, 60]),
    turned(
      "Left cap",
      "x",
      [0, 55, 75],
      [
        [-202, 10],
        [-196, 10],
        [-196, 12],
        [-190, 12],
      ],
    ),
    turned(
      "Right cap",
      "x",
      [0, 55, 75],
      [
        [190, 12],
        [196, 12],
        [196, 10],
        [202, 10],
      ],
    ),
    ...columns.flatMap((x, k) => [
      turned(
        `Tank ${String(k + 1)}`,
        "z",
        [x, -50, 0],
        [
          [0, 20],
          [60, 20],
          [60, 14],
          [70, 14],
        ],
        "subject",
      ),
      {
        name: `Gauge ${String(k + 1)}`,
        kind: "cylinder",
        tone: "structure",
        at: [x + 30, 55, 90],
        radius: 8,
        height: 6,
      },
      turned(
        `Wheel ${String(k + 1)}`,
        "y",
        [x, 0, 75],
        [
          [26, 12],
          [30, 12],
          [30, 4],
          [40, 4],
        ],
      ),
      pipe(
        `Feed ${String(k + 1)}`,
        [
          [x, -50, 70],
          [x, -50, 110],
          [x, 55, 110],
          [x, 55, 90],
        ],
        4,
        { bend: 10, collars: [{ at: 0.5, radius: 6, length: 4 }], ...(k === 0 ? { tone: "lit" } : {}) },
      ),
    ]),
  ],
}

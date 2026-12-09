type Raw = Record<string, unknown>

const lit = (part: Raw, at: number): Raw => ({ ...part, tone: at === 0 ? "lit" : "structure" })

export const pile = (count: number) => ({
  parts: Array.from({ length: count }, (_, at) =>
    lit(
      {
        name: `S${String(at)}`,
        kind: "cylinder",
        at: [(at % 10) * 3, Math.floor(at / 10) * 3, (at % 3) * 2],
        radius: 4,
        height: 3,
      },
      at,
    ),
  ),
})

export const column = (count: number) => ({
  parts: Array.from({ length: count }, (_, at) =>
    lit({ name: `Disc ${String(at)}`, kind: "cylinder", at: [0, 0, at * 2], radius: 40, height: 2 }, at),
  ),
})

export const shingles = (count: number) => ({
  camera: { azimuth: 45, elevation: 20 },
  parts: Array.from({ length: count }, (_, at) => {
    const turn = at % 3
    const ring = Math.floor(at / 3)
    const box =
      turn === 0
        ? { at: [ring * 0.5, 0, turn * 4 + ring * 10], size: [60, 8, 6] }
        : turn === 1
          ? { at: [52 + ring * 0.5, -40, turn * 4 + ring * 10], size: [8, 60, 6] }
          : { at: [ring * 0.5 + 6, -48, turn * 4 + ring * 10], size: [8, 60, 6] }
    return lit({ name: `Slat ${String(at)}`, kind: "box", ...box }, at)
  }),
})

export const ticked = (count: number) => ({
  parts: [
    { name: "Board", kind: "box", tone: "lit", at: [0, 0, 0], size: [4000, 4000, 4] },
    ...Array.from({ length: count - 1 }, (_, at) => ({
      name: `Scale ${String(at)}`,
      kind: "ticks",
      on: "Board",
      tone: "base",
      at: [10, at * 20 + 10, 4],
      axis: "x",
      length: 3900,
      every: 1,
      mark: 5,
    })),
  ],
})

export const knurled = (count: number) => ({
  parts: [
    { name: "Drum", kind: "cylinder", tone: "lit", at: [0, 0, 0], radius: 100, height: 100 },
    ...Array.from({ length: count - 1 }, (_, at) => ({
      name: `Grip ${String(at)}`,
      kind: "knurl",
      on: "Drum",
      tone: "base",
      count: 120,
    })),
  ],
})

export const rings = (count: number) => ({
  parts: [
    { name: "Plate", kind: "box", tone: "lit", at: [-500, -500, 0], size: [1000, 1000, 4] },
    ...Array.from({ length: count - 1 }, (_, at) => ({
      name: `Ring ${String(at)}`,
      kind: "ring",
      on: "Plate",
      tone: "base",
      at: [0, 0, 4],
      radius: 10 + at * 2,
    })),
  ],
})

export const studs = (count: number) => ({
  parts: [
    { name: "Plate", kind: "box", tone: "structure", at: [-150, -150, -4], size: [300, 300, 4], round: 8 },
    ...Array.from({ length: count - 1 }, (_, at) =>
      lit(
        {
          name: `Stud ${String(at)}`,
          kind: at % 2 ? "cylinder" : "box",
          ...(at % 2
            ? { at: [(at % 14) * 20 - 130, Math.floor(at / 14) * 20 - 130, 0], radius: 8, height: 10 + (at % 7) * 4 }
            : {
                at: [(at % 14) * 20 - 138, Math.floor(at / 14) * 20 - 138, 0],
                size: [16, 16, 10 + (at % 5) * 6],
                round: 3,
              }),
        },
        at + 1,
      ),
    ),
  ].map((part, at) => (at === 1 ? { ...part, tone: "lit" } : part)),
})

const frame = (name: string, at: readonly number[], size: readonly number[], tone = "structure") => ({
  name,
  kind: "box",
  tone,
  at,
  size,
})

export const links = (pairs: number, azimuth = -80, elevation = 30) => ({
  camera: { azimuth, elevation },
  parts: Array.from({ length: pairs }, (_, k) => {
    const y = k * 45
    const shift = (k % 3) * 6
    return [
      frame(`A${String(k)} top`, [-30 + shift, y - 2, 30], [60, 4, 4], k === 0 ? "lit" : "structure"),
      frame(`A${String(k)} bottom`, [-30 + shift, y - 2, -4], [60, 4, 4]),
      frame(`A${String(k)} left`, [-34 + shift, y - 2, -4], [4, 4, 38]),
      frame(`A${String(k)} right`, [30 + shift, y - 2, -4], [4, 4, 38]),
      frame(`B${String(k)} top`, [10 + shift, y - 20, 10], [4, 40, 4]),
      frame(`B${String(k)} bottom`, [10 + shift, y - 20, -20], [4, 40, 4]),
      frame(`B${String(k)} front`, [10 + shift, y - 20, -16], [4, 4, 26]),
      frame(`B${String(k)} back`, [10 + shift, y + 16, -16], [4, 4, 26]),
    ]
  }).flat(),
})

export const pulleys = (count: number) => ({
  parts: Array.from({ length: count }, (_, at) =>
    lit(
      {
        name: `Pulley ${String(at)}`,
        kind: "turned",
        at: [0, 0, at * 3],
        axis: "z",
        profile: [
          [0, 40],
          [1, 40],
          [1, 30],
          [2, 30],
          [2, 40],
          [3, 40],
        ],
      },
      at,
    ),
  ),
})

export const balls = (count: number) => ({
  parts: Array.from({ length: count }, (_, at) =>
    lit(
      {
        name: `Ball ${String(at)}`,
        kind: "ball",
        at: [(at % 10) * 20, Math.floor(at / 10) * 20, (at % 3) * 0.5],
        radius: 10,
      },
      at,
    ),
  ),
})

export const zigzag = (pipes: number) => ({
  camera: { azimuth: 30, elevation: 20 },
  parts: Array.from({ length: pipes }, (_, k) =>
    lit(
      {
        name: `Line ${String(k)}`,
        kind: "pipe",
        radius: 1,
        bend: 1.5,
        points: Array.from({ length: 24 }, (_, at) => [at * 4, (at % 2) * 3.9, k * 3]),
      },
      k,
    ),
  ),
})

export const lattice = (rods: number, pipes: number) => ({
  camera: { azimuth: 35, elevation: 30 },
  parts: [
    ...Array.from({ length: rods }, (_, at) =>
      lit({ name: `Rod ${String(at)}`, kind: "rod", axis: "y", at: [at * 12, -60, 0], length: 120, radius: 2 }, at),
    ),
    ...Array.from({ length: pipes }, (_, k) => ({
      name: `Weave ${String(k)}`,
      kind: "pipe",
      tone: "subject",
      radius: 1.5,
      bend: 3,
      points: Array.from({ length: 24 }, (_, at) => [at * 12 - 12, k * 9 - 50, (at + k) % 2 === 0 ? 5 : -5]),
    })),
  ],
})

export const profiles = (count: number) => ({
  parts: Array.from({ length: count }, (_, at) =>
    lit(
      {
        name: `Fin ${String(at)}`,
        kind: "turned",
        at: [0, 0, at * 24],
        axis: "z",
        profile: Array.from({ length: 24 }, (_, step) => [step, step % 2 === 0 ? 40 : 20]),
      },
      at,
    ),
  ),
})

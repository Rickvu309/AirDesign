type Raw = Readonly<Record<string, unknown>>

const shapes = {
  box: (x: number, y: number, z: number): Raw => ({ kind: "box", at: [x - 10, y - 8, z], size: [20, 16, 8] }),
  rounded: (x: number, y: number, z: number): Raw => ({
    kind: "box",
    at: [x - 10, y - 8, z],
    size: [20, 16, 8],
    round: 5,
  }),
  cylinder: (x: number, y: number, z: number): Raw => ({ kind: "cylinder", at: [x, y, z], radius: 8, height: 10 }),
  rodX: (x: number, y: number, z: number): Raw => ({
    kind: "rod",
    axis: "x",
    at: [x - 12, y, z + 5],
    length: 24,
    radius: 5,
  }),
  rodY: (x: number, y: number, z: number): Raw => ({
    kind: "rod",
    axis: "y",
    at: [x, y - 12, z + 5],
    length: 24,
    radius: 5,
  }),
}
const tops = { box: 8, rounded: 8, cylinder: 10, rodX: 10, rodY: 10 }
type Shape = keyof typeof shapes

export const pairs = (Object.keys(shapes) as Shape[]).flatMap((lower) =>
  (Object.keys(shapes) as Shape[]).flatMap((upper) =>
    [
      [0.5, 3, -2],
      [3, -5, 4],
      [20, 6, 6],
    ].map(([gap, dx, dy]) => ({
      name: `${upper} ${String(gap)} above ${lower} at ${String(dx)}, ${String(dy)}`,
      scene: {
        parts: [
          { name: "Floor", kind: "box", tone: "base", at: [-60, -60, -4], size: [120, 120, 4] },
          { name: "Lower", tone: "structure", ...shapes[lower](0, 0, 0) },
          { name: "Upper", tone: "lit", ...shapes[upper](dx!, dy!, tops[lower] + gap!) },
          ...[-50, 50].flatMap((x) =>
            [-50, 0, 50].map((y) => ({
              name: `Stud ${String(x)} ${String(y)}`,
              kind: "cylinder",
              tone: "base",
              at: [x, y, 0],
              radius: 3,
              height: 2,
            })),
          ),
        ],
      },
    })),
  ),
)

const triple = [
  { at: [26, 15, 0], size: [40, 6, 10] },
  { at: [19, 20, 5], size: [6, 40, 10] },
  { at: [17, 11, 10], size: [40, 6, 10] },
] as const

export const woven = (count: number) => ({
  camera: { azimuth: 30, elevation: 30 },
  parts: Array.from({ length: count }, (_, at) =>
    triple.map(({ at: [x, y, z], size }, bar) => ({
      name: `Bar ${String(at + 1)}${"abc"[bar]!}`,
      kind: "box",
      tone: at + bar === 0 ? "lit" : "structure",
      at: [x + (at % 8) * 100, y + Math.floor(at / 8) * 100, z],
      size,
    })),
  ).flat(),
})

export const logPile = (count: number) => ({
  parts: Array.from({ length: count }, (_, at) => {
    const [layer, place] = [Math.floor(at / 10), at % 10]
    const axis = layer % 2 === 0 ? "x" : "y"
    const across = place * 12 - 54
    return {
      name: `Log ${String(at + 1)}`,
      kind: "rod",
      tone: at === 0 ? "lit" : "structure",
      axis,
      at: axis === "x" ? [-60, across, 5 + layer * 11] : [across, -60, 5 + layer * 11],
      length: 120,
      radius: 5,
    }
  }),
})

export const scales = (count: number) => ({
  parts: [
    { name: "Board", kind: "box", tone: "lit", at: [0, 0, 0], size: [4000, 4000, 4] },
    ...Array.from({ length: count - 1 }, (_, at) => ({
      name: `Scale ${String(at + 1)}`,
      kind: "ticks",
      on: "Board",
      tone: "base",
      at: [10, at * 20 + 10, 4],
      axis: "x",
      length: 3900,
      every: (3900 * (count - 1)) / 2300,
      mark: 5,
    })),
  ],
})

export const lattice = (count: number) => ({
  pose: { apart: 1 },
  groups: [
    { name: "Under", apart: [0, 0, 0] },
    { name: "Over", apart: [0, 0, 10] },
  ],
  parts: Array.from({ length: count * 2 }, (_, at) => {
    const [over, place] = [at >= count, at % count]
    return {
      name: `${over ? "Over" : "Under"} ${String(place + 1)}`,
      kind: "box",
      tone: at === 0 ? "lit" : "structure",
      group: over ? "Over" : "Under",
      at: over ? [place * 10, 0, 0] : [0, place * 10, 0],
      size: over ? [5, count * 10, 1] : [count * 10, 5, 1],
    }
  }),
})

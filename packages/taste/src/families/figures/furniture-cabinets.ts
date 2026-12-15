import design from "./furniture.json" with { type: "json" }
import { type Build, sides } from "./furniture-kit.js"
import { figureFacts } from "./facts.js"

type Kit = Parameters<Build>[0]
const c = design.casework
const t = design.worktop
function counter(
  { box, disc, tube }: Kit,
  w: number,
  d: number,
  h: number,
  bay: number,
  centre: number,
  sink: boolean,
  hob: boolean,
) {
  const a = w / 2,
    b = d / 2,
    z = h - c.cap / 2
  const x = -a + Math.max(bay / 2, c.bay / 2)
  const half = t.span / 2,
    r = t.bowl / 2
  if (sink) {
    const left = a + x - half,
      right = a - x - half
    box("top", [(x - half - a) / 2, 0, z], [left, d, c.cap])
    box("top", [(x + half + a) / 2, 0, z], [right, d, c.cap])
    for (const side of sides) {
      const edge = centre + side * r
      box("top", [x, (side * b + edge) / 2, z], [t.span, b - side * edge, c.cap])
      box("sink", [x, edge, h - t.drop / 2], [t.span, 1, t.drop])
      box("sink", [x + side * half, centre, h - t.drop / 2], [1, t.bowl, t.drop])
    }
    box("sink", [x, centre, h - t.drop], [t.span, t.bowl, 1])
    disc("hardware", [x, centre, h - t.drop + 1], c.rail, 1)
    const y = centre + t.offsetTap,
      peak = h + t.faucet
    tube("hardware", t.nozzle, [
      [x, y, h],
      [x, y, peak - t.bend],
      [x, y - t.bend, peak],
      [x, y - t.neck, peak],
      [x, y - t.offsetTap, peak - t.bend],
      [x, y - t.offsetTap, peak - t.neck],
    ])
  } else box("top", [0, 0, z], [w, d, c.cap])
  if (hob) {
    const at = -x
    box("hob", [at, centre, h + t.glass / 2], [t.plate, t.span, t.glass], t.glass / 2)
    for (const i of sides)
      for (const j of sides) {
        const radius = i === j ? t.ring : t.pan
        disc(
          "hardware",
          [at + i * t.burners, centre + j * t.burner, h + t.glass + t.ringGauge / 2],
          radius,
          t.ringGauge,
          radius - t.ringGauge,
        )
      }
  }
}

export const cabinets: Build = (kit) => {
  const { kind, width, depth, height, box, many, yes, size } = kit
  const tall = kind === "wardrobe",
    run = kind === "kitchen",
    island = kind === "island"
  const w = tall ? width() : size("width", run ? design.sizes.kitchen[0]! : design.sizes.island[0]!, c.minRun, c.maxRun)
  const sink = !tall && yes("sink", run),
    hob = !tall && yes("hob", run)
  const d = tall
    ? depth()
    : run
      ? size("depth", design.sizes.kitchen[1]!, c.minDepth, c.maxDepth)
      : size(
          "depth",
          design.sizes.island[1]!,
          (sink || hob ? c.minDepth : c.minIsland) + c.overhang,
          c.maxDepth + c.overhang,
        )
  const h = height()
  const n = many("doors", Math.round(w / c.bay), 2, Math.min(c.most, Math.floor(w / c.minBay)))
  const drawers = many("drawers", tall ? 0 : c.drawers, 0, c.shelf)
  const bay = w / n,
    body = d - (island ? c.overhang : 0),
    rear = body - d / 2,
    front = -d / 2 + c.rail
  const z = h - c.cap,
    span = z - c.toe
  box("base", [0, rear - body / 2, c.toe / 2], [w - c.toe, body - c.toe, c.toe])
  box("", [0, (front + rear) / 2, c.toe + c.rail / 2], [w, body - c.rail, c.rail])
  box("base", [0, front + 1, (z + c.toe) / 2], [w - 2 * c.rail, 2, span])
  box("", [0, rear - 1, (z + c.toe) / 2], [w, 2, span])
  for (const side of sides) box("", [side * (w / 2 - 1), (front + rear) / 2, (z + c.toe) / 2], [2, body - c.rail, span])
  for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * bay,
      stack = i === n - 1 && drawers > 0
    const rows = stack ? drawers : 1
    for (let j = 0; j < rows; j++) {
      const level = c.toe + ((j + 1 / 2) * span) / rows
      box(stack ? "drawers" : "doors", [x, front - 1, level], [bay - c.reveal, 2, span / rows - c.reveal])
      const grip = stack ? x : x + (i % 2 === 0 ? 1 : -1) * (bay / 2 - c.pullOffset)
      box(
        "handles",
        [grip, front - c.grip, stack ? level : tall ? h / 2 : z - c.pull],
        stack ? [c.pull, c.grip, c.handle] : [c.handle, c.grip, c.pull],
      )
    }
  }
  if (tall) box("", [0, 0, h - c.cap / 2], [w, d, c.cap])
  else counter(kit, w, d, h, bay, (body - d) / 2, sink, hob)
}

export const shelf: Build = ({ width, depth, height, many, box }) => {
  const w = width(),
    d = depth(),
    h = height(),
    n = many("bays", c.shelf, 1, c.most)
  box("back", [0, d / 2 - 1, h / 2], [w, 2, h])
  for (const side of sides) box("", [(side * (w - c.rail)) / 2, -1, h / 2], [c.rail, d - 2, h])
  for (let i = 0; i <= n; i++)
    box("shelves", [0, -1, c.rail / 2 + ((h - c.rail) * i) / n], [w - 2 * c.rail, d - 2, c.rail])
}

export const altar: Build = ({ width, depth, height, box, disc }) => {
  const w = width(),
    d = depth(),
    h = height(),
    a = design.altarDetails
  const bottom = a.legs + a.beam,
    top = h - a.rail - a.beam,
    span = w - 2 * (a.recess + a.posts)
  for (const side of sides) {
    for (const end of sides)
      box(
        "",
        [side * (w / 2 - a.recess - a.posts / 2), end * (d / 2 - a.recess - a.posts / 2), top / 2],
        [a.posts, a.posts, top],
        1,
      )
    box("", [side * (w / 2 - a.recess - a.posts / 2), 0, (top + bottom) / 2], [a.panel, d - 2 * a.recess, top - bottom])
  }
  for (const level of [a.legs, top]) box("", [0, 0, level + a.beam / 2], [w - 2 * a.recess, d - 2 * a.recess, a.beam])
  box("", [0, 0, h - a.rail / 2], [w, d, a.rail], 1)
  box("", [0, 0, h - a.rail - 2], [w - a.recess, d - a.recess, a.panel], 1)
  const y = -d / 2 + a.recess,
    mid = (top + bottom) / 2
  box("", [0, -y - a.panel / 2, mid], [span, a.panel, top - bottom])
  for (const side of sides) {
    const x = side * span * a.quarter
    box("panels", [x, y + a.panel, mid], [span / 2 - a.reveal, a.panel, top - bottom])
    for (const end of sides) {
      box("", [x + end * (span * a.quarter - a.flute), y, mid], [a.flute, a.panel, top - bottom])
      box("", [x, y, mid + end * ((top - bottom) / 2 - a.flute)], [span / 2 - a.reveal, a.panel, a.flute])
    }
    for (let i = -a.reeds; i <= a.reeds; i++)
      box("", [x + (i * span) / a.pitch, y, mid], [1, a.panel, top - bottom - 2 * a.flute])
    disc("handles", [side * a.recess, y - a.panel / 2, mid], a.handle, a.panel, 0, [figureFacts.quarterTurn, 0, 0])
  }
}

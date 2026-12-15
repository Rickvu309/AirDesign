import {
  accent,
  data,
  drawing,
  edge,
  fine,
  frame,
  ink,
  paper,
  round,
  type Drawing,
  type Label,
} from "./floor-plan-ink.js"
import { area, PlanError, readPlan, type Point, type Room, type Side } from "./floor-plan-input.js"
import { symbol } from "./floor-plan-symbols.js"
import { clamp, clearance, facade, inside, joinery, masonry, partitions, type Swing } from "./floor-plan-walls.js"

function floor(art: Drawing, { zone, outline }: Room) {
  if (!zone) return
  art.paint(data(outline, true), { public: "accent3+84", sleep: "accent2+86", wet: "background2" }[zone])
  if (outline.length !== 4) return
  const [x, y] = outline[0]!,
    [a, b] = outline[1]!,
    [c, d] = outline[2]!,
    [u, v] = outline[3]!
  if (x !== a || b !== d || c !== u || v !== y) return
  let lines = ""
  for (let row = y + 0.25; row < b - 0.01; row += 0.25)
    lines += data([
      [x, row],
      [c, row],
    ])
  if (lines) art.paint(lines, "none", "text+86", 0.009)
}

function position(row: ReturnType<typeof partitions>[number], swings: Swing[]) {
  const { outline, furniture } = row[0]!.room
  const xs = outline.map((p) => p[0]),
    ys = outline.map((p) => p[1])
  const l = Math.min(...xs),
    r = Math.max(...xs),
    t = Math.min(...ys),
    b = Math.max(...ys)
  let best = -Infinity,
    point = { x: (l + r) / 2, y: (t + b) / 2 }
  const step = Math.max(0.2, (r - l) / 40, (b - t) / 40)
  for (let y = t + 0.35; y < b - 0.2; y += step)
    for (let x = l + 0.35; x < r - 0.2; x += step) {
      const p: Point = [x, y]
      if (!inside(outline, p)) continue
      let space = Infinity
      for (const wall of row) {
        const [u, v] = wall.at(clamp(wall.along(p), wall.length), 0)
        space = Math.min(space, Math.hypot(x - u, y - v))
      }
      for (const piece of furniture) space = Math.min(space, clearance(piece, p))
      for (const s of swings) space = Math.min(space, Math.hypot(x - s.hx, y - s.hy) - s.width)
      space -= 0.025 * Math.hypot(x - (l + r) / 2, y - (t + b) / 2)
      if (space > best) {
        best = space
        point = { x, y }
      }
    }
  const size = (r - l).toFixed(2) + " × " + (b - t).toFixed(2) + " m"
  return { ...point, size: Math.abs(area(outline) - (r - l) * (b - t)) < 0.001 ? size : size + " max" }
}

function dimensions(
  art: Drawing,
  left: number,
  top: number,
  right: number,
  bottom: number,
  north: boolean,
  inset: number,
  margin: Record<Side, number>,
) {
  const { line, paint, labels } = art
  const y = top - margin.top - 0.42,
    x = left - margin.left - 0.42
  const tick = (u: number, v: number) => line([u - 0.07, v + 0.07], [u + 0.07, v - 0.07], edge, 0.028)
  const l = left + inset,
    r = right - inset,
    t = top + inset,
    b = bottom - inset
  for (const u of [l, r]) {
    line([u, top - 0.08], [u, y - 0.1], fine)
    tick(u, y)
  }
  for (const v of [t, b]) {
    line([left - 0.08, v], [x - 0.1, v], fine)
    tick(x, v)
  }
  line([l, y], [r, y], fine)
  line([x, t], [x, b], fine)
  labels.push(
    { text: (r - l).toFixed(2) + " m", x: (left + right) / 2, y: y - 0.27 },
    { text: (b - t).toFixed(2) + " m", x: x - 0.28, y: (top + bottom) / 2, turn: -90 },
  )
  const base = bottom + margin.bottom + 0.46
  for (let i = 0; i <= 2; i++) {
    const u = left + i
    if (i < 2)
      paint(
        data(
          [
            [u, base],
            [u + 1, base],
            [u + 1, base + 0.09],
            [u, base + 0.09],
          ],
          true,
        ),
        i ? paper : ink,
        ink,
        0.01,
      )
    labels.push({ text: i === 2 ? "2 m" : String(i), x: u, y: base + 0.42 })
  }
  if (north) {
    for (const s of [-1, 1])
      paint(
        data(
          [
            [right, base - 0.24],
            [right + 0.13 * s, base + 0.12],
            [right, base + 0.04],
          ],
          true,
        ),
        s < 0 ? ink : paper,
        ink,
        0.014,
      )
    labels.push({ text: "N", x: right - 0.5, y: base - 0.07 })
  }
}

const hundredths = (n: number) => Math.round(n * 100 + 1e-8) / 100

function drawPlan({ rooms, north, camera, lot, clearArea, street, party }: ReturnType<typeof readPlan>) {
  const art = drawing(),
    rows = partitions(rooms),
    pieces = rooms.flatMap((r) => r.furniture)
  const { doors, windows } = facade(rows, street, party)
  const corners = rooms.flatMap((r) => r.outline)
  for (const room of rooms) floor(art, room)
  for (const piece of pieces) if (piece.kind === "rug") symbol(art, piece)
  for (const row of rows) masonry(art, row, (p) => corners.push(p))
  const swings = joinery(art, rows, pieces)
  for (const piece of pieces) if (piece.kind !== "rug") symbol(art, piece)
  if (camera) {
    const { shape, oval, path } = art.local(frame(camera))
    shape(
      [
        [0, 0],
        [0.8, -0.4],
        [0.8, 0.4],
      ],
      "accent1+65",
      accent,
    )
    oval(0, 0, 0.18, 0.18, accent, paper, 0.03)
    path(
      [
        [-0.05, -0.065],
        [0.055, 0],
        [-0.05, 0.065],
      ],
      paper,
      0.03,
    )
  }
  const xs = corners.map((p) => p[0]),
    ys = corners.map((p) => p[1])
  const left = Math.min(...xs),
    right = Math.max(...xs),
    top = Math.min(...ys),
    bottom = Math.max(...ys)
  const w = round(right - left),
    h = round(bottom - top)
  const locator = { paths: [...art.paths], viewBox: [left, top, w, h] }
  const total = hundredths(rooms.reduce((n, r) => n + area(r.outline), 0))
  if (lot && (Math.abs(w - lot[0]) > 0.001 || Math.abs(h - lot[1]) > 0.001))
    throw new PlanError(
      "lot",
      "The footprint including walls is " +
        String(w) +
        " × " +
        String(h) +
        " m. Resize the inside outlines to fit " +
        lot.join(" × ") +
        " m, allowing for both outer walls.",
    )
  if (clearArea !== undefined && Math.abs(total - clearArea) > 0.005)
    throw new PlanError(
      "clearArea",
      "The rooms total " +
        String(total) +
        " m². Resize the outlines to meet the clear area excluding walls and thresholds.",
    )
  const margin = { top: 0, right: 0, bottom: 0, left: 0 }
  for (const door of doors) margin[door.side] = 1
  dimensions(art, left, top, right, bottom, north, rooms.length === 1 ? rooms[0]!.wall : 0, margin)
  for (const {
    at: [x, y],
    side,
    text,
  } of doors) {
    const dx = side === "left" ? -1 : side === "right" ? 1 : 0
    const dy = side === "top" ? -1 : side === "bottom" ? 1 : 0
    art.labels.push({ text, x: x + dx * 0.64, y: y + dy * 0.64, turn: dx ? -90 : 0 })
  }
  let entry: Label | undefined
  for (const wall of rows.flat()) {
    const door = wall.openings.find((o) => o.name && o.kind === "door")
    if (door) {
      entry = { text: door.name!, x: wall.at(door.at + door.width / 2, 0)[0], y: bottom + 0.38 }
      art.labels.push(entry)
      break
    }
  }
  const keys = rooms.map(({ name, outline }, i) => ({
    code: String(i + 1).padStart(2, "0"),
    name,
    area: hundredths(area(outline)),
    ...position(rows[i]!, swings),
  }))
  return {
    paths: art.paths,
    labels: art.labels,
    locator,
    view: [
      left - 1.2 - margin.left,
      top - 0.9 - margin.top,
      w + 1.7 + margin.left + margin.right,
      h + 1.85 + margin.top + margin.bottom,
    ],
    windows,
    entry,
    keys,
    swings,
    areas: Object.fromEntries(keys.map((k) => [k.name, k.area])),
    total,
    footprint: { w, h, area: hundredths(w * h) },
  }
}

export function floorPlan(input: Parameters<typeof readPlan>[0]) {
  try {
    return drawPlan(readPlan(input))
  } catch (error) {
    if (error instanceof PlanError) return { field: error.field, note: error.message }
    throw error
  }
}

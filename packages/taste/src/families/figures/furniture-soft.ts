import design from "./furniture.json" with { type: "json" }
import { type Build, cloth, sides } from "./furniture-kit.js"
import type { Point } from "./camera.js"

const loft = design.loft
function pillow(w: number, d: number, h: number) {
  const { crown, shoulder, haunch, edge, power, segments } = loft
  const sections = [
    [-1 / 2, crown],
    [-shoulder, shoulder],
    [-haunch, edge],
    [0, 1 / 2],
    [haunch, edge],
    [shoulder, shoulder],
    [1 / 2, crown],
  ].map(([z, r]) => [h * z!, w * r!, d * r!])
  return { kind: "loft", power, segments, sections }
}

const lounge = design.lounge
export const sofa: Build = ({ kind, width, depth, size, many, pick, box, add }) => {
  const c = lounge,
    single = kind === "armchair",
    w = width(),
    d = depth()
  const arm = size("arms", single ? c.oneArm : c.arm, c.narrow, single ? c.arm : c.wide)
  const n = single
    ? 1
    : many(
        "seats",
        Math.min(c.seats, Math.floor((w - 2 * arm) / c.seat)),
        2,
        Math.min(c.most, Math.floor((w - 2 * arm) / c.seat)),
      )
  const bay = (w - 2 * arm) / n
  const chaise = single ? "none" : pick("chaise", ["none", "left", "right"])
  const pillows = many("cushions", single ? 1 : 2, 0, single ? 1 : 2)
  box("base", [0, 0, c.foot / 2], [w - c.back, d - c.arm, c.foot])
  box("", [0, 0, c.foot + c.rail / 2], [w, d, c.rail], c.foot / 2)
  box("", [0, (d - c.back) / 2, c.seat + c.foot], [w, c.back, c.loose + c.foot], c.round)
  for (const side of sides) {
    box(
      "",
      [(side * (w - arm)) / 2, -c.back / 2, c.seat],
      [arm, d - c.back, c.crestLevel - c.back],
      Math.min(c.round, arm / 2),
    )
  }
  for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * bay
    const extra = (i === 0 && chaise === "left") || (i === n - 1 && chaise === "right") ? c.extra : 0
    if (extra) {
      box("base", [x, -(d + extra) / 2 + c.foot, c.foot / 2], [bay - c.arm, extra, c.foot])
      box("", [x, -(d + extra) / 2, c.foot + c.rail / 2], [bay, extra, c.rail], c.foot / 2)
    }
    box("seat", [x, -(c.back + extra) / 2, c.seat - c.foam / 2], [bay - 1, d - c.back + extra, c.foam], c.round)
    add("back", pillow(bay, c.loose, c.back), [x, d / 2 - c.back - c.foot, c.seat + c.loose / 2 - 1], [c.lean, 0, 0])
  }
  for (let i = 0; i < pillows; i++) {
    const side = i === 0 ? -1 : 1
    const span = Math.min(single ? c.small : c.scatter, bay - 2)
    const rise = i === 0 ? span : span * c.lumbar
    add(
      "cushions",
      pillow(span, rise, c.foam),
      [side * (w / 2 - arm - span * c.tuck), d / 2 - c.back - c.small, c.seat + rise / 2 - 2],
      [c.lean - c.foot, i === 0 ? c.angle : -2, -side * c.angle],
    )
  }
}

const bedding = design.bedding
export const bed: Build = ({ size, height, box, add: part, yes }) => {
  const bunk = yes("bunk", false)
  const c = bedding,
    w = size("width", bunk ? design.bunk.single : design.sizes.bed[0]!, c.single, c.king),
    d = size("depth", design.sizes.bed[1]!, c.short, c.long),
    h = height(),
    a = w / 2,
    b = d / 2
  const base = c.level - c.mattress
  box("base", [0, 0, (base - c.frame) / 2], [w - c.board, d - c.post, base - c.frame])
  box("base", [0, 0, base - c.frame / 2], [w + c.ledge, d + c.frame, c.frame], 2)
  box("headboard", [0, b + c.frame / 2, (h + base) / 2], [w + c.board, c.ledge, h - base], c.corner)
  box("", [0, 0, base + c.mattress / 2], [w, d, c.mattress], c.corner)
  if (bunk) {
    const { rise, post, guard, ladder, rungs, pitch } = design.bunk
    const top = rise + c.level + guard
    const end = b + (c.frame + post) / 2
    box("base", [0, 0, rise + base - c.frame / 2], [w + c.ledge, d + c.frame, c.frame], 2)
    box("", [0, 0, rise + base + c.mattress / 2], [w, d, c.mattress], c.corner)
    box("headboard", [0, end, (top + rise + base) / 2], [w, post, top - rise - base])
    for (const side of sides) {
      const x = side * (a + c.corner)
      for (const y of sides) box("base", [x, y * end, top / 2], [post, post, top])
      for (const z of [top - post, top - guard / 2]) box("base", [x, 0, z], [post, d + c.post, post])
      box("ladder", [(side * ladder) / 2, -end, top / 2], [post, post, top])
      const span = a + c.corner - ladder / 2
      box("base", [(side * (span + ladder)) / 2, -end, top - guard / 2], [span, post, guard])
    }
    for (let i = 1; i <= rungs; i++) box("ladder", [0, -end, i * pitch], [ladder, post, post], 1)
  }
  const add: typeof part = (role, form, at = [0, 0, 0], rotate) => {
    part(role, form, at, rotate)
    if (bunk) part(role, form, [at[0], at[1], at[2] + design.bunk.rise], rotate)
  }
  const pairs = w < c.full ? 1 : 2,
    span = Math.min(w / pairs, c.full - c.stack)
  for (let i = 0; i < pairs; i++) {
    const center = (i - (pairs - 1) / 2) * span
    add("pillows", pillow(span, c.stack, c.thick), [center, b - c.thick, c.level + c.sham / 2], [c.tilt, 0, 0])
    add(
      "shams",
      pillow(span * c.bulge, c.sham, c.thick),
      [center * c.bulge, b - c.sham, c.level + c.drop / 2],
      [c.small, 0, 0],
    )
  }
  const drape = (role: string, rows: number[][], lift: number) => {
    const xs = [a + c.over, a + c.foot, a + c.fold, a + c.corner]
    const grid = [
      ...xs.map((x) => -x),
      ...Array.from({ length: c.rows + 1 }, (_, i) => (w - 2) * (i / c.rows - 1 / 2)),
      ...xs.reverse(),
    ]
    const fabric = rows.map(([y, drop], j) =>
      grid.map((across, i): Point => {
        const e = Math.min(i, grid.length - 1 - i)
        const fall = Math.max([c.drop + lift, c.fall, c.lip, 2][e] ?? -c.fold, drop!)
        const fold =
          Math.sin(across * c.wave + j * c.phase) +
          Math.sin(c.fine * across - y! * c.ripple) +
          c.crest * Math.sin(c.ripple * (across + y!))
        return [
          across + Math.sign(across) * lift * c.hem,
          y! + c.crest * Math.sin(c.ripple * across + j / 2),
          c.crestLevel + lift - fall + fold,
        ]
      }),
    )
    add(role, cloth(fabric, 2))
  }
  const turn = b - c.crestLevel
  drape(
    "duvet",
    [
      [-b - c.lip, c.drop],
      [-b - c.fold, c.fall],
      [-b - c.corner, c.corner],
      [-b, 0],
      [-b / 2, 0],
      [0, 0],
      [turn - c.turn, 0],
      [turn - c.ledge, 0],
      [turn - c.lip, c.corner],
      [turn - c.fold, 0],
      [turn, -c.fold],
      [turn + c.frame, -c.fold],
      [turn + c.post, -2],
      [turn + c.back, c.corner],
    ],
    0,
  )
  drape(
    "throw",
    [
      [-b + c.ledge, 1],
      [-b + c.post, 0],
      [-b + c.drop, 0],
      [-b + c.stack, 0],
      [-b + c.small, 0],
      [-b + c.tilt, 1],
    ],
    c.corner,
  )
}

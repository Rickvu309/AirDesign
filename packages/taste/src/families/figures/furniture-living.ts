import { figureFacts } from "./facts.js"
import design from "./furniture.json" with { type: "json" }
import { type Build, sides, cloth } from "./furniture-kit.js"
import type { Point } from "./camera.js"

const joinery = design.joinery
export const chair: Build = ({ kind, width, height, depth, tube, box, disc, add }) => {
  const stool = kind === "stool",
    c = joinery,
    w = width(),
    d = stool ? w : depth(),
    h = height()
  const z = stool ? h : Math.min(h - c.brace, c.seat)
  const a = w / 2 - c.splay,
    b = d / 2 - c.splay
  if (stool) {
    disc("seat", [0, 0, z - c.foam / 2], w / 2, c.foam)
    disc("", [0, 0, c.brace], a, a / c.lean, a - c.post)
  } else {
    box("seat", [0, 0, z - c.foam / 2], [w, d, c.foam], c.foam / 2)
    box("", [0, b, h - c.topRail / 2], [w, c.splay, c.topRail], 2, [-c.lean, 0, 0])
    for (const side of sides)
      tube("", c.post, [
        [side * a, b - c.splay, z - c.foam],
        [side * a, b, h - 2],
      ])
  }
  for (const side of sides)
    for (const end of sides) {
      const x = stool ? w * c.spread : a,
        y = stool ? x : b
      add("", {
        kind: "loft",
        segments: figureFacts.circleSteps,
        sections: [
          [0, 2, 2, side * x, end * y],
          [z - c.foam + 1, c.post, c.post, side * (x - c.splay), end * (y - c.splay)],
        ],
      })
    }
  if (!stool)
    for (const side of sides)
      box("", [side * (a - c.splay), 0, z - c.foam - c.splay / 2], [c.splay, d - c.topRail, c.splay])
}

export const table: Build = ({ kind, width, depth, height, pick, box, disc }) => {
  const coffee = kind === "coffeeTable",
    c = joinery
  const round = pick("form", coffee ? ["round", "rectangle"] : ["rectangle", "round"]) === "round"
  const w = width(round && !coffee ? c.round : undefined),
    h = height(),
    z = h - c.rim
  if (round) {
    disc("top", [0, 0, z + c.rim / 2], w / 2, c.rim)
    disc("", [0, 0, z - 1], w * c.lip, 2)
    disc("", [0, 0, (z - 2) / 2], w * c.foot, z - 2)
  } else {
    const d = depth()
    box("top", [0, 0, z + c.rim / 2], [w, d, c.rim], 1)
    for (const side of sides) {
      const x = side * (w / 2 - c.topRail)
      box("", [x, 0, z / 2], [c.apron, d - c.brace, z], 1)
      box("", [0, side * (d / 2 - c.brace), z - c.apron / 2], [w - 2 * c.topRail, 2, c.apron])
    }
  }
}
const weave = design.weave
export const rug: Build = ({ width, depth, height, box }) => {
  const w = width(),
    d = depth(),
    h = height(),
    c = weave
  box("", [0, 0, h / 2], [w, d, h], h / c.quarter)
  for (const side of sides) {
    box("binding", [side * (w / 2 - c.border), 0, h], [c.thread, d - 2 * c.border, c.tuft])
    box("binding", [0, side * (d / 2 - c.border), h], [w - 2 * c.border + c.thread, c.thread, c.tuft])
  }
}
export const curtain: Build = ({ width, height, depth, many, box, add }) => {
  const w = width(),
    h = height(),
    d = depth(),
    c = weave
  const count = many("pleats", Math.round(w / c.pleats), c.least, c.most) * c.fold
  box("rail", [0, 0, h - c.rail / 2], [w, d / 2, c.rail], 1)
  const rows = Array.from({ length: c.rows + 1 }, (_, j) => {
    const t = j / c.rows
    return Array.from({ length: count + 1 }, (_, i): Point => {
      const u = i / count,
        angle = (2 * Math.PI * i) / c.fold
      const wave = Math.sin(angle + (1 - t) * Math.sin(u * c.pleats))
      return [(u - 1 / 2) * w * (1 - c.flare * t), wave * d * c.fall, (h - 2) * t + c.sag * (1 - t) * Math.max(0, wave)]
    })
  })
  add("", cloth(rows))
}

const light = design.light
export const lamp: Build = ({ kind, width, height, lathe, disc }) => {
  const w = width(),
    h = height(),
    c = light
  if (kind === "pendant") {
    const z = w * c.lantern
    disc("", [0, 0, h - 2], w * c.cap, c.capDepth)
    disc("", [0, 0, (z + h) / 2], c.wire, h - z)
    disc("", [0, 0, z + 2], c.socket, c.capDepth)
    const profile = [
      [0, 0],
      [0, w * c.cap],
    ]
    for (let i = 1; i < c.rings; i++) {
      const a = (Math.PI * i) / c.rings
      profile.push([(z * (1 - Math.cos(a))) / 2, (w * Math.sin(a)) / 2])
    }
    lathe("shade", [0, 0, 0], [...profile, [z, w * c.cap], [z, 0]])
    disc("", [0, 0, z + 1 / 2], w * c.cap, 1)
  } else {
    const z = Math.max(h / 2, h - w * c.shade)
    disc("", [0, 0, 1], w * c.foot, 2)
    disc("", [0, 0, z / 2], c.stem, z)
    if (kind === "tableLamp")
      lathe(
        "",
        [0, 0, 0],
        [
          [2, 0],
          [2, w * c.bulb],
          [z * c.cap, w * c.globe],
          [z / 2, w * c.foot],
          [z * c.lantern, w * c.bulb],
          [z - 2, w * c.neck],
          [z, w * c.neck],
          [z, 0],
        ],
      )
    lathe(
      "shade",
      [0, 0, z],
      [
        [0, 0],
        [0, w / 2],
        [h - z, w * c.rim],
        [h - z, 0],
      ],
    )
  }
}

const growth = design.growth
export const plant: Build = ({ width, height, lathe, tube, disc, add }) => {
  const c = growth,
    w = width(),
    h = height(),
    r = w * c.pot,
    z = h * c.spread
  lathe(
    "",
    [0, 0, 0],
    [
      [0, 0],
      [0, w * c.heel],
      [z, r],
      [z, r - 2],
      [z - 2, r - 2],
      [z - 2, 0],
    ],
  )
  disc("stem", [0, 0, z - 2], r - 2, 1)
  for (let j = 0; j < c.branches; j++) {
    const a = j * c.golden,
      top = h * (c.crown - j * c.rise)
    const point = (t: number): Point => [
      w * c.spread * t * Math.cos(a),
      w * c.spread * t * Math.sin(a),
      z + (top - z) * t,
    ]
    tube("stem", c.trunk, [point(0), point(1)])
    for (let i = 0; i < c.leaves; i++) {
      const u = i / (c.leaves - 1),
        angle = i * c.golden + j
      const at = point(c.start + u * (1 - c.start))
      const rows = [0, c.quarter, 1 / 2, 1].map((t): Point[] =>
        [-1, 0, 1].map((s): Point => [
          w * c.blade * t,
          s * w * (c.half * Math.sin(t * Math.PI) + c.vein / 2),
          w * (c.tip * t + Math.sin(t * Math.PI) * c.curve + s * s * c.vein),
        ]),
      )
      add((i + j) % c.branches ? "leaves" : "shoots", cloth(rows), at, [0, 0, (angle * figureFacts.halfTurn) / Math.PI])
    }
  }
}

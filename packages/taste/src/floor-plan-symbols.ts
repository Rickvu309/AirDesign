import { accent, edge, fine, frame, ink, paper, shade, wood, type Drawing, type Frame } from "./floor-plan-ink.js"
import type { Piece, Point } from "./floor-plan-input.js"

function car(drawing: Drawing, at: Frame, w: number, d: number) {
  const { shape, path, rect } = drawing.local((x, y) => at(x * w, y * d))
  const half: Point[] = [
    [0.31, -0.5],
    [0.43, -0.48],
    [0.48, -0.42],
    [0.5, -0.23],
    [0.5, 0.36],
    [0.46, 0.46],
    [0.36, 0.49],
    [0.22, 0.5],
  ]
  shape([...half, ...half.toReversed().map(([x, y]): Point => [-x, y])])
  shape(
    [
      [-0.42, -0.21],
      [-0.3, -0.245],
      [0, -0.26],
      [0.3, -0.245],
      [0.42, -0.21],
      [0.44, 0.26],
      [0.36, 0.35],
      [0, 0.37],
      [-0.36, 0.35],
      [-0.44, 0.26],
    ],
    "text+65",
  )
  rect(-0.34, -0.1, 0.68, 0.34)
  for (const s of [-1, 1]) {
    path([
      [s * 0.42, -0.21],
      [s * 0.34, -0.1],
      [s * 0.34, 0.24],
      [s * 0.4, 0.31],
    ])
    path(
      [
        [s * 0.34, 0.07],
        [s * 0.43, 0.07],
      ],
      edge,
      0.04,
    )
    path(
      [
        [s * 0.23, -0.46],
        [s * 0.39, -0.44],
        [s * 0.43, -0.4],
      ],
      fine,
      0.035,
    )
    path(
      [
        [s * 0.45, 0.4],
        [s * 0.33, 0.43],
        [s * 0.2, 0.43],
      ],
      fine,
      0.035,
    )
  }
}

function stair(drawing: Drawing, at: Frame, w: number, d: number, bend: boolean) {
  const { shape, path } = drawing.local(at)
  const width = bend ? 1 : w,
    x = (width - w) / 2,
    left = -w / 2,
    right = left + width,
    top = -d / 2,
    bottom = d / 2
  const landing = bend ? top + width : top
  shape(
    bend
      ? [
          [left, bottom],
          [left, top],
          [w / 2, top],
          [w / 2, landing],
          [right, landing],
          [right, bottom],
        ]
      : [
          [left, bottom],
          [left, top],
          [right, top],
          [right, bottom],
        ],
  )
  const run = bottom - landing,
    cut = bottom - run * (bend ? 0.78 : 0.48)
  const steps = Math.min(30, Math.round(run / 0.27))
  for (let i = 1; i <= steps; i++) {
    const y = bottom - (run * i) / steps
    if (Math.abs(y - cut) > 0.15)
      path(
        [
          [left, y],
          [right, y],
        ],
        y < cut ? fine : edge,
        0.014,
        y < cut ? "dash" : undefined,
      )
  }
  if (bend) {
    const n = Math.min(30, Math.round((w - width) / 0.27))
    for (let i = 0; i < n; i++) {
      const u = right + ((w - width) * i) / n
      path(
        [
          [u, top],
          [u, landing],
        ],
        fine,
        0.014,
        "dash",
      )
    }
  }
  for (const dy of [-0.045, 0.045])
    path(
      [
        [left, cut + dy + 0.12],
        [right, cut + dy - 0.12],
      ],
      ink,
      0.025,
    )
  const end: Point = bend ? [w / 2 - 0.2, top + 0.5] : [x, top + 0.2]
  const [u, v] = end
  const route: Point[] = [[x, bottom - 0.12]]
  if (bend) route.push([x, v])
  path([...route, end], accent, 0.045)
  shape(
    bend ? [end, [u - 0.28, v - 0.12], [u - 0.28, v + 0.12]] : [end, [u - 0.12, v + 0.28], [u + 0.12, v + 0.28]],
    accent,
    accent,
  )
}

export function symbol(drawing: Drawing, piece: Piece) {
  const {
      size: [w, d],
      kind,
    } = piece,
    x = -w / 2,
    y = -d / 2,
    at = frame(piece)
  const { rect, oval, path } = drawing.local(at)
  switch (kind) {
    case "car":
      return car(drawing, at, w, d)
    case "stair":
    case "stairL":
      return stair(drawing, at, w, d, kind === "stairL")
    case "rug":
      rect(x, y, w, d, shade)
      return rect(x + 0.06, y + 0.06, w - 0.12, d - 0.12)
    case "plant":
      for (let a = 0; a < 6; a++) oval(0.11 * Math.cos(a), 0.11 * Math.sin(a), w / 5, d / 5, "accent2+60", "accent2")
      return
    case "bed": {
      const h = Math.min(0.42, d * 0.22),
        p = w * 0.38,
        fold = y + 0.26 + h
      rect(x, y, w, d)
      rect(x, y, w, Math.min(0.12, d * 0.08), wood)
      rect(x + 0.08, y + 0.18, p, h)
      rect(-x - p - 0.08, y + 0.18, p, h)
      rect(x + 0.05, fold, w - 0.1, -y - 0.05 - fold, shade)
      return path([
        [x + 0.05, fold + 0.22],
        [x + 0.27, fold],
        [-x - 0.05, fold],
      ])
    }
    case "sofa":
    case "armchair": {
      const arm = Math.min(0.16, w * 0.12),
        back = Math.min(0.24, d * 0.32),
        seats = kind === "armchair" ? 1 : w > 2 ? 3 : w > 1 ? 2 : 1,
        pitch = (w - arm * 2) / seats
      rect(x, y, w, d)
      rect(x, y, arm, d)
      rect(-x - arm, y, arm, d)
      rect(x + arm, y, w - arm * 2, back)
      for (let i = 0; i < seats; i++) rect(x + arm + i * pitch + 0.03, y + back + 0.04, pitch - 0.06, d - back - 0.1)
      return
    }
    case "chair":
      rect(x, y, w, d)
      return rect(x, y, w, Math.min(0.08, d * 0.18), wood)
    case "stool":
      return oval(0, 0, w / 2, d / 2)
    case "appliance":
      rect(x, y, w, d)
      return path([
        [x, y],
        [-x, -y],
      ])
    case "lamp":
      oval(0, 0, w / 2, d / 2)
      return oval(0, 0, w / 5, d / 5, wood)
    case "table":
    case "dining":
      oval(0, 0, w / 2, d / 2)
      if (kind === "dining")
        for (const [u, v] of [
          [0, -1],
          [0, 1],
          [-1, 0],
          [1, 0],
        ] as const)
          rect(u * (w / 2 + 0.24) - 0.18, v * (d / 2 + 0.24) - 0.18, 0.36, 0.36)
      return
    case "kitchen":
      rect(x, y, w, d, wood)
      oval(-w * 0.22, 0, Math.min(0.16, d * 0.28), Math.min(0.12, d * 0.22), paper, ink, 0.025)
      for (let i = 0; i < 4; i++) oval(w * 0.12 + (i % 2) * 0.18, i < 2 ? -0.1 : 0.1, 0.05, 0.05)
      return
    case "wc":
      rect(x, y, w, d * 0.28)
      return oval(0, y + d * 0.62, w * 0.42, d * 0.3)
    case "basin":
      oval(0, 0.04, w * 0.42, d * 0.36)
      return path(
        [
          [0, y],
          [0, 0],
        ],
        ink,
        0.025,
      )
    case "shower":
      rect(x, y, w, d, "none")
      path(
        [
          [x, y],
          [-x, -y],
        ],
        fine,
      )
      path(
        [
          [-x, y],
          [x, -y],
        ],
        fine,
      )
      return path(
        [
          [x, y + 0.08],
          [x, -y - 0.08],
        ],
        edge,
        0.015,
        "dot",
      )
    case "wardrobe":
      rect(x, y, w, d, wood)
      path(
        [
          [x + 0.06, y + 0.14],
          [-x - 0.06, y + 0.14],
        ],
        edge,
        0.015,
        "dash",
      )
      return path([
        [0, y + 0.14],
        [0, -y],
      ])
    case "desk":
      rect(x, y, w, d * 0.62, wood)
      return rect(-0.22, y + d * 0.62 + 0.06, 0.44, 0.36)
  }
}

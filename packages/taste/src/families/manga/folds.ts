import { counts } from "../../tree/index.js"
import { mangaFacts as f } from "./facts.js"
import { type Paint, type Piece, type Stroke, curve, loop, polygon } from "./ink.js"
import { pointsOf } from "./outline.js"
import { soleOval, soleSeen } from "./shoe.js"
import { type Joint, type Skeleton, type Side, sides } from "./skeleton.js"
import { type Flat, type Vec3, type View, apply, flat, plus } from "./view.js"

const n = counts({
  straight: 150,
  loose: 105,
  drop: 0.78,
  inner: 0.22,
  outer: 0.55,
  flare: 0.08,
  front: 0.22,
  back: 0.95,
  lean: 0.86,
  raised: 0.08,
  hang: 0.55,
  sag: 0.24,
  pack: 0.13,
  half: 0.26,
  bow: 0.11,
  hem: 0.08,
  seam: 0.1,
  pocket: 0.26,
  pocketDeep: 0.14,
  zip: 0.72,
  plate: 0.28,
  traced: 8,
  samples: 3,
  band: 4,
  spread: 4,
  pair: 0.5,
  near: 0.28,
  far: 0.72,
  high: 0.2,
  mid: 0.45,
  low: 0.7,
})

const titleOf = (side: Side) => (side === "left" ? "Left" : "Right")

const unit3 = (v: Vec3): Vec3 => {
  const length = Math.hypot(...v) || 1
  return [v[0] / length, v[1] / length, v[2] / length]
}

const unit2 = (v: Flat): Flat => {
  const length = Math.hypot(v[0], v[1]) || 1
  return [v[0] / length, v[1] / length]
}

const opening = (a: Vec3, b: Vec3, c: Vec3) => {
  const u = unit3([a[0] - b[0], a[1] - b[1], a[2] - b[2]])
  const v = unit3([c[0] - b[0], c[1] - b[1], c[2] - b[2]])
  const dot = Math.min(1, Math.max(-1, u[0] * v[0] + u[1] * v[1] + u[2] * v[2]))
  return (Math.acos(dot) * f.halfTurn) / Math.PI
}

const intoOf = (a: Vec3, b: Vec3, c: Vec3, view: View): Flat => {
  const u = unit3([a[0] - b[0], a[1] - b[1], a[2] - b[2]])
  const v = unit3([c[0] - b[0], c[1] - b[1], c[2] - b[2]])
  const sum: Vec3 = [u[0] + v[0], u[1] + v[1], u[2] + v[2]]
  const dir = Math.hypot(...sum) < f.thinnest ? ([0, -1, 0] as Vec3) : unit3(sum)
  const [tip, at] = [flat(plus(b, dir), view), flat(b, view)]
  return unit2([tip[0] - at[0], tip[1] - at[1]])
}

const line = (name: string, points: readonly Flat[]): Stroke => ({ name, d: curve(points), stroke: "ink" })

const holds = (d: string, [px, py]: Flat) => {
  const points = pointsOf(d)
  let hit = false
  for (let i = 0, k = points.length - 1; i < points.length; k = i++) {
    const [a, b] = [points[i]!, points[k]!]
    if (a[1] > py !== b[1] > py && px < ((b[0] - a[0]) * (py - a[1])) / (b[1] - a[1] || 1) + a[0]) hit = !hit
  }
  return hit
}

function crease(joint: Flat, toward: Flat, into: Flat, girth: number, index: number): Flat[] {
  const bone = unit2([toward[0] - joint[0], toward[1] - joint[1]])
  let normal: Flat = [-bone[1], bone[0]]
  if (normal[0] * into[0] + normal[1] * into[1] < 0) normal = [-normal[0], -normal[1]]
  const along = girth * n.pack * index
  const half = girth * n.seam
  const bow = girth * n.bow * (1 + Math.abs(index) * n.half)
  const centre: Flat = [joint[0] + bone[0] * along, joint[1] + bone[1] * along]
  return [
    [centre[0] - normal[0] * half, centre[1] - normal[1] * half],
    [centre[0] + into[0] * bow, centre[1] + into[1] * bow],
    [centre[0] + normal[0] * half, centre[1] + normal[1] * half],
  ]
}

function findStroke(pieces: readonly Piece[], name: string) {
  return pieces.flatMap((piece) => piece.strokes).find((stroke) => stroke.name === name)
}

function add(pieces: Piece[], host: string, strokes: readonly Stroke[]): Piece[] {
  const ready = strokes.filter((stroke) => stroke.d.length > n.traced)
  if (ready.length === 0) return pieces
  const index = pieces.findIndex((piece) => piece.strokes.some((stroke) => stroke.name === host))
  const piece = pieces[index]
  if (piece === undefined) return pieces
  const next = pieces.slice()
  next[index] = { ...piece, strokes: [...piece.strokes, ...ready] }
  return next
}

function replace(pieces: Piece[], name: string, d: string): Piece[] {
  if (d.length <= n.traced) return pieces
  return pieces.map((piece) => ({
    ...piece,
    strokes: piece.strokes.map((stroke) => (stroke.name === name ? { ...stroke, d } : stroke)),
  }))
}

function clothAt(pieces: readonly Piece[], point: Flat, names: readonly string[]): string {
  for (const name of names) {
    const stroke = findStroke(pieces, name)
    if (stroke?.fill !== undefined && holds(stroke.d, point)) return stroke.d
  }
  return ""
}

function tuck(points: readonly Flat[], cloth: string): Flat[] {
  if (cloth.length === 0) return [...points]
  const mid = points[Math.floor(points.length / 2)]!
  return points.map((point) => {
    let [x, y] = [point[0], point[1]]
    for (let step = 0; step < n.samples + 2 && !holds(cloth, [x, y]); step++) {
      x += (mid[0] - x) * n.front
      y += (mid[1] - y) * n.front
    }
    return [x, y]
  })
}

function shadow(name: string, lines: readonly (readonly Flat[])[]): Stroke | undefined {
  if (lines.length < 2) return undefined
  const tuck = (points: readonly Flat[]): Flat[] => {
    const mid = points[1]!
    return points.map(([x, y]) => [mid[0] + (x - mid[0]) * n.zip, mid[1] + (y - mid[1]) * n.zip])
  }
  const [first, last] = [tuck(lines[0]!), tuck(lines[lines.length - 1]!)]
  const d = polygon([first[0]!, first[1]!, first[2]!, last[2]!, last[1]!, last[0]!])
  return d.length > n.traced ? { name, d, fill: "shade" } : undefined
}

function panelOf(side: Side, skeleton: Skeleton, view: View): Flat[] {
  const joints = skeleton.joints
  const hip = joints[`${side}Hip`].at
  const pelvis = joints.pelvis
  const out = side === "left" ? 1 : -1
  const girth = skeleton.build.girth
  const fall = skeleton.build.thigh + skeleton.build.shin * n.drop
  const [top, bottom] = [hip[1] + girth * n.outer, hip[1] - fall]
  const at = (y: number, wide: number, back: number): Vec3 => {
    const [x, , z] = apply(pelvis.turn, [wide * out * girth, 0, -back * girth])
    return [hip[0] + x, y, hip[2] + z]
  }
  return [
    at(top, -n.inner, -n.front),
    at(top, n.half, n.flare),
    at(bottom, n.outer + n.flare, n.back),
    at(bottom, -n.inner, n.back * n.front),
  ].map((point) => flat(point, view))
}

function flap(name: string, corners: readonly Flat[], fill: Paint): Stroke {
  return { name, d: polygon(corners), fill, stroke: "ink" }
}

function hemBand(points: readonly Flat[], girth: number): Stroke | undefined {
  if (points.length < 2) return undefined
  const low = Math.max(...points.map(([, y]) => y))
  const hem = points.filter(([, y]) => y > low - girth * n.hem * n.band)
  if (hem.length < 2) return undefined
  const [a, b] = [hem[0]!, hem[hem.length - 1]!]
  const lift = girth * n.hem
  return {
    name: "Hem band",
    d: polygon([a, b, [b[0], b[1] - lift], [a[0], a[1] - lift]]),
    fill: "shade",
    stroke: "ink",
  }
}

export function sew(pieces: readonly Piece[], skeleton: Skeleton, view: View): Piece[] {
  let next: Piece[] = pieces.map((piece) => ({ ...piece, strokes: [...piece.strokes] }))
  const girth = skeleton.build.girth
  const joints = skeleton.joints
  for (const side of sides) {
    const title = titleOf(side)
    const tail = `${title} coat tail`
    if (findStroke(next, tail) !== undefined) {
      const corners = panelOf(side, skeleton, view)
      next = replace(next, tail, polygon(corners))
      const mid = (a: Flat, b: Flat): Flat => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
      const band = hemBand(corners, girth)
      const [topIn, topOut, bottomOut, bottomIn] = [corners[0]!, corners[1]!, corners[2]!, corners[corners.length - 1]!]
      const tone = flap(
        `${title} coat tail shadow`,
        [topIn, mid(topIn, topOut), mid(bottomIn, bottomOut), bottomIn],
        "shade",
      )
      next = add(next, tail, band === undefined ? [tone] : [band, tone])
    }
    const sole = `${title} sole`
    if (findStroke(next, sole) !== undefined && soleSeen(joints[`${side}Ankle`], view)) {
      next = replace(
        next,
        sole,
        loop(
          soleOval(
            {
              ankle: joints[`${side}Ankle`],
              height: skeleton.build.ankle,
              length: skeleton.build.foot,
              girth,
            },
            view,
          ),
        ),
      )
    }
  }
  const names = new Set(next.flatMap((piece) => piece.strokes.map((stroke) => stroke.name)))
  for (const side of sides) {
    const title = titleOf(side)
    const [shoulder, elbow, wrist, hip, knee, ankle] = (
      ["Shoulder", "Elbow", "Wrist", "Hip", "Knee", "Ankle"] as const
    ).map((joint) => joints[`${side}${joint}` as Joint].at)
    const elbowAt = flat(elbow!, view)
    const elbowOpen = opening(shoulder!, elbow!, wrist!)
    const elbowCount = elbowOpen > n.straight ? 0 : elbowOpen > n.loose ? 2 : n.samples
    const elbowLines = Array.from({ length: elbowCount }, (_, i) =>
      crease(elbowAt, flat(wrist!, view), intoOf(shoulder!, elbow!, wrist!, view), girth, i - (elbowCount - 1) / 2),
    )
    const elbowHost = names.has(`${title} sleeve`) ? `${title} sleeve` : `${title} forearm`
    const elbowCloth = clothAt(next, elbowAt, [`${title} sleeve`, `${title} forearm`])
    const elbowKept = elbowLines.map((points) => tuck(points, elbowCloth))
    const elbowShadow = elbowCloth.length > 0 ? shadow("Elbow fold shadow", elbowKept) : undefined
    next = add(next, elbowHost, [
      ...elbowKept.map((points) => line("Elbow fold", points)),
      ...(elbowShadow === undefined ? [] : [elbowShadow]),
    ])
    const kneeAt = flat(knee!, view)
    const kneeOpen = opening(hip!, knee!, ankle!)
    const kneeCount = kneeOpen > n.straight ? 1 : kneeOpen > n.loose ? 2 : n.samples
    const kneeLines = Array.from({ length: kneeCount }, (_, i) =>
      crease(kneeAt, flat(ankle!, view), intoOf(hip!, knee!, ankle!, view), girth, i - (kneeCount - 1) / 2),
    )
    const kneeHost = names.has(`${title} trouser leg`) ? `${title} trouser leg` : `${title} shin`
    const kneeCloth = clothAt(next, kneeAt, [`${title} trouser leg`, `${title} shin`])
    next = add(
      next,
      names.has(kneeHost) ? kneeHost : `${title} shin`,
      kneeLines.map((points) => line("Knee fold", tuck(points, kneeCloth))),
    )
    if (elbow![1] > shoulder![1] + girth * n.raised) {
      const into = intoOf(joints.neck.at, shoulder!, elbow!, view)
      const chest = clothAt(next, flat(shoulder!, view), ["Chest"])
      const lines = [-n.pair, n.pair].map((i) => tuck(crease(flat(shoulder!, view), elbowAt, into, girth, i), chest))
      next = add(
        next,
        "Chest",
        lines.map((points) => line("Shoulder fold", points)),
      )
    }
    if (elbow![1] - wrist![1] > skeleton.build.fore * n.hang) {
      const [from, to] = [elbowAt, flat(wrist!, view)]
      const bone = unit2([to[0] - from[0], to[1] - from[1]])
      let normal: Flat = [-bone[1], bone[0]]
      if (normal[1] < 0) normal = [-normal[0], -normal[1]]
      const mid: Flat = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2]
      next = add(next, elbowHost, [
        line(
          "Hang fold",
          tuck(
            [
              [from[0] + (to[0] - from[0]) * n.near, from[1] + (to[1] - from[1]) * n.near],
              [mid[0] + normal[0] * girth * n.sag, mid[1] + normal[1] * girth * n.sag],
              [from[0] + (to[0] - from[0]) * n.far, from[1] + (to[1] - from[1]) * n.far],
            ],
            elbowCloth,
          ),
        ),
      ])
    }
  }
  const spine = unit3([
    joints.chest.at[0] - joints.pelvis.at[0],
    joints.chest.at[1] - joints.pelvis.at[1],
    joints.chest.at[2] - joints.pelvis.at[2],
  ])
  if (spine[1] < n.lean) {
    const [waist, belly] = [flat(joints.spine.at, view), flat(joints.pelvis.at, view)]
    const across = girth * n.outer
    next = add(
      next,
      "Chest",
      [n.high, n.mid, n.low].map((t) =>
        line("Waist fold", [
          [waist[0] - across, waist[1] + (belly[1] - waist[1]) * t],
          [waist[0], waist[1] + (belly[1] - waist[1]) * t + girth * n.bow],
          [waist[0] + across, waist[1] + (belly[1] - waist[1]) * t],
        ]),
      ),
    )
  }
  const neck = flat(joints.neck.at, view)
  const chest = flat(joints.chest.at, view)
  const pelvis = flat(joints.pelvis.at, view)
  const hoodie =
    names.has("Neckline") && names.has("Hem") && !names.has("Placket") && !names.has("Zip") && !names.has("Lapel")
  const down = (t: number) => neck[1] + (pelvis[1] - neck[1]) * t
  if (hoodie) {
    const hemY = down(n.zip)
    const span = girth * n.pocket
    next = add(next, "Chest", [
      line("Zip", [
        [neck[0], down(n.hem)],
        [chest[0], down(n.front)],
        [pelvis[0], hemY],
      ]),
      flap(
        "Pocket",
        [
          [chest[0] - span, down(n.back)],
          [chest[0] + span, down(n.back)],
          [chest[0] + span * n.drop, down(n.back) + girth * n.pocketDeep],
          [chest[0] - span * n.drop, down(n.back) + girth * n.pocketDeep],
        ],
        "shade",
      ),
      flap(
        "Hem band",
        [
          [chest[0] - span, hemY],
          [chest[0] + span, hemY],
          [chest[0] + span * n.drop, hemY + girth * n.hem],
          [chest[0] - span * n.drop, hemY + girth * n.hem],
        ],
        "shade",
      ),
    ])
  }
  if (names.has("Lapel") && names.has("Crest") && !names.has("Pocket")) {
    const left = flat(joints.leftShoulder.at, view)
    const x = left[0] * n.front + chest[0] * (1 - n.front)
    const y = chest[1] + (pelvis[1] - chest[1]) * n.front
    const wide = girth * n.seam
    next = add(next, "Chest", [
      flap(
        "Pocket",
        [
          [x - wide, y],
          [x + wide, y],
          [x + wide, y + girth * n.pocketDeep],
          [x - wide, y + girth * n.pocketDeep],
        ],
        "paper",
      ),
    ])
  }
  if ([...names].some((name) => name.endsWith("coat tail"))) {
    const left = flat(joints.leftShoulder.at, view)
    const x = left[0] * n.flare * n.spread + chest[0] * (1 - n.flare * n.spread)
    const y = chest[1] + girth * n.inner
    next = add(next, "Chest", [
      flap(
        "Pocket",
        [
          [x - girth * n.seam, y],
          [x + girth * n.seam, y],
          [x + girth * n.seam, y + girth * n.pocketDeep],
          [x - girth * n.seam, y + girth * n.pocketDeep],
        ],
        "shade",
      ),
    ])
  }
  if (names.has("Placket") && !names.has("Ribbon")) {
    const hip = flat(joints.leftHip.at, view)
    const shoulder = flat(joints.leftShoulder.at, view)
    next = add(next, "Chest", [line("Seam", [shoulder, [(shoulder[0] + hip[0]) / 2, (shoulder[1] + hip[1]) / 2], hip])])
  }
  if (names.has("Name tape")) {
    next = add(next, "Chest", [
      line("Seam", [
        [chest[0] - girth * n.plate, chest[1]],
        [chest[0], chest[1] + girth * n.hem],
        [chest[0] + girth * n.plate, chest[1]],
      ]),
    ])
  }
  return next.map((piece) => {
    const hem = piece.strokes.find((stroke) => stroke.name === "Hem")
    if (hem === undefined) return piece
    const points = pointsOf(hem.d)
    if (points.length < 2) return piece
    const [start, end] = [points[0]!, points[points.length - 1]!]
    let normal = unit2([-(end[1] - start[1]), end[0] - start[0]])
    if (normal[1] < 0) normal = [-normal[0], -normal[1]]
    const lifted = points.map(([x, y]): Flat => [x + normal[0] * girth * n.hem, y + normal[1] * girth * n.hem])
    return { ...piece, strokes: [...piece.strokes, line("Hem band", lifted)] }
  })
}

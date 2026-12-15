import { combinePaths, pathHolds } from "@airdesign/doom"
import { counts } from "../../tree/index.js"
import art from "./art.json" with { type: "json" }
import { mangaFacts as f } from "./facts.js"
import { type Clothes, clothe } from "./garments.js"
import { type Paint, type Piece, type Stroke, curve, evened, hull, loop, mapped } from "./ink.js"
import { type Last, lastPoints } from "./shoe.js"
import { quad, tracedOf, union } from "./outline.js"
import { type Joint, type Skeleton, sides } from "./skeleton.js"
import { type Flat, type Vec3, type View, apply, flat, nearness, plus, project, scaled } from "./view.js"

type Section = readonly number[]
export type Loft = {
  readonly name: string
  readonly from: Joint
  readonly to: Joint
  readonly sections: readonly Section[]
  readonly paint: Paint
  readonly bias: number
  readonly hang?: Section
  readonly sway?: number
  readonly last?: Last
}
export type Trim = {
  readonly name: string
  readonly on: string
  readonly joint: Joint
  readonly points: readonly (readonly number[])[]
  readonly closed?: boolean
  readonly paint?: Paint
  readonly stroke?: Paint
}
type Raw = Readonly<Record<string, unknown>>

const sided = (text: string, side: string) =>
  text.replaceAll("{side}", side).replaceAll("{Side}", side === "left" ? "Left" : "Right")

export function bySide<T extends Raw>(items: readonly T[]): readonly T[] {
  return items.flatMap((item) => {
    if (!Object.values(item).some((value) => typeof value === "string" && value.includes("{side}"))) return [item]
    return sides.map(
      (side) =>
        Object.fromEntries(
          Object.entries(item).map(([key, value]) => [key, typeof value === "string" ? sided(value, side) : value]),
        ) as T,
    )
  })
}

export const loftOf = (raw: Raw): Loft => ({
  name: raw.name as string,
  from: raw.from as Joint,
  to: raw.to as Joint,
  sections: raw.sections as readonly Section[],
  paint: (raw.paint as Paint | undefined) ?? "paper",
  bias: (raw.bias as number | undefined) ?? 0,
  ...(raw.hang === undefined ? {} : { hang: raw.hang as Section }),
  ...(raw.sway === undefined ? {} : { sway: raw.sway as number }),
  ...(raw.last === undefined ? {} : { last: raw.last as Last }),
})

export const bodyLofts: readonly Loft[] = bySide(art.lofts as readonly Raw[]).map(loftOf)

type Mark = {
  readonly name: string
  readonly on: string
  readonly joint: Joint
  readonly pen: number
  readonly points: readonly Vec3[]
}
const anatomy: readonly Mark[] = bySide(art.anatomy as readonly Raw[]).flatMap((raw) => {
  const mark = raw as unknown as Mark
  const out = sides.some((side) => mark.joint.startsWith(side) && side === "right") ? -1 : 1
  const turned = (k: number) => mark.points.map(([x, y, z]): Vec3 => [x * k, y, z])
  return raw.mirror === true ? [1, -1].map((k) => ({ ...mark, points: turned(k) })) : [{ ...mark, points: turned(out) }]
})

const mixed = (a: Flat, c: Flat, u: number): Flat => [a[0] + (c[0] - a[0]) * u, a[1] + (c[1] - a[1]) * u]

function taper(name: string, points: readonly Flat[], width: number): Stroke {
  const count = points.length
  const edge = (k: number) =>
    points.map((p, i): Flat => {
      const [a, c] = [points[Math.max(0, i - 1)]!, points[Math.min(count - 1, i + 1)]!]
      const length = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1
      const half = (width / 2) * Math.sin((Math.PI * i) / (count - 1)) * k
      return [p[0] - ((c[1] - a[1]) / length) * half, p[1] + ((c[0] - a[0]) / length) * half]
    })
  return { name, d: loop([...edge(1), ...edge(-1).toReversed().slice(1, -1)]), fill: "ink" }
}

function marked(pieces: Piece[], skeleton: Skeleton, view: View): void {
  const girth = skeleton.build.girth
  for (const mark of anatomy) {
    const host = pieces.findIndex((piece) => piece.strokes[0]?.name === mark.on)
    const shape = pieces[host]?.strokes[0]?.d ?? ""
    if (shape.length === 0) continue
    const joint = skeleton.joints[mark.joint]
    const middle = mark.points[Math.floor(mark.points.length / 2)] ?? [0, 0, 0]
    const normal = apply(joint.turn, [middle[0], 0, middle[2]])
    if (project(plus(joint.at, normal), view)[2] - project(joint.at, view)[2] < b.facing * Math.hypot(...normal))
      continue
    const [p0, p1, p2] = mark.points.map((p) => flat(plus(joint.at, apply(joint.turn, scaled(p, girth))), view))
    if (p0 === undefined || p1 === undefined || p2 === undefined) continue
    const holds = pathHolds(shape)
    const runs: Flat[][] = [[]]
    for (let k = 0; k <= b.samples; k++) {
      const u = k / b.samples
      const at = mixed(mixed(p0, p1, u), mixed(p1, p2, u), u)
      if (holds({ x: at[0], y: at[1] })) runs[runs.length - 1]!.push(at)
      else runs.push([])
    }
    const run = runs.reduce((best, each) => (each.length > best.length ? each : best))
    if (run.length < f.third) continue
    pieces[host] = { ...pieces[host]!, strokes: [...pieces[host]!.strokes, taper(mark.name, run, mark.pen * girth)] }
  }
}

const mix = (a: number, c: number, u: number) => a + (c - a) * u

function smooth(sections: readonly Section[]): readonly Section[] {
  if (sections.length < f.third) return sections
  const full = sections.map((section) => Array.from({ length: b.fields }, (_, n) => section[n] ?? 0))
  const at = (i: number) => full[Math.max(0, Math.min(full.length - 1, i))]!
  return full.flatMap((section, i) => {
    if (i === full.length - 1) return [section]
    const [before, after, beyond] = [at(i - 1), at(i + 1), at(i + 2)]
    return Array.from({ length: b.steps }, (_, k) => {
      const u = k / b.steps
      return section.map((p1, n) => {
        const [p0 = 0, p2 = 0, p3 = 0] = [before[n], after[n], beyond[n]]
        if (n === 0) return mix(p1, p2, u)
        const [c1, c2] = [p1 + (p2 - p0) * f.tangent, p2 - (p3 - p1) * f.tangent]
        const [q0, q1, q2] = [mix(p1, c1, u), mix(c1, c2, u), mix(c2, p2, u)]
        const value = mix(mix(q0, q1, u), mix(q1, q2, u), u)
        return Math.max(Math.min(p1, p2), Math.min(Math.max(p1, p2), value))
      })
    })
  })
}
const spread = (points: readonly Flat[]) => {
  const xs = points.map(([x]) => x)
  return xs.length === 0 ? 0 : Math.max(...xs) - Math.min(...xs)
}
const ring = Array.from({ length: f.loftRing }, (_, i) => (i / f.loftRing) * Math.PI * 2)
const caps = Array.from({ length: f.sweepCaps }, (_, i) => (i / (f.sweepCaps - 1) - 1 / 2) * 2 * f.capSpan)
const unit = (v: Vec3): Vec3 => {
  const length = Math.hypot(...v) || 1
  return [v[0] / length, v[1] / length, v[2] / length]
}
const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]

export type Shaped = { readonly depth: number; readonly stroke: Stroke; readonly under?: Stroke }

export function shapedLoft(loft: Loft, skeleton: Skeleton, view: View, girth: number): Shaped {
  const [from, to] = [skeleton.joints[loft.from], skeleton.joints[loft.to]]
  const bent: Vec3 = [to.at[0] - from.at[0], to.at[1] - from.at[1], to.at[2] - from.at[2]]
  const sway = loft.sway ?? 0
  const along: Vec3 = plus(scaled(bent, 1 - sway), [0, -Math.hypot(...bent) * sway, 0])
  const bone = unit(along)
  const lateral = apply(from.turn, [1, 0, 0])
  const dot = lateral[0] * bone[0] + lateral[1] * bone[1] + lateral[2] * bone[2]
  const side = unit(plus(lateral, scaled(bone, -dot)))
  const front = cross(bone, side)
  const limb = sides.some((side) => loft.from.startsWith(side))
  const pelvis = skeleton.joints.pelvis
  const out = Math.sign(from.at[0] - pelvis.at[0]) || 1
  const drift = (back = 0, wide = 0): Vec3 => {
    const [x, , z] = apply(pelvis.turn, [wide * out * girth, 0, -back * girth])
    return [x, 0, z]
  }
  const rings = smooth(loft.sections).map(([t = 0, across = 0, deep = 0, back = 0, wide = 0, ahead = 0]) => {
    const centre = plus(plus(plus(from.at, scaled(along, t)), drift(back, wide)), scaled(front, ahead * girth))
    const near = limb ? girth * nearness(centre, view) : girth
    const [a, d] = [across * near, deep * near]
    return ring.flatMap((turn) =>
      caps.map((cap) => {
        const [cos, sin] = [Math.cos(cap), Math.sin(cap)]
        const offset = plus(
          plus(scaled(side, Math.cos(turn) * a * cos), scaled(front, Math.sin(turn) * d * cos)),
          scaled(bone, Math.min(a, d) * sin),
        )
        return flat(plus(centre, offset), view)
      }),
    )
  })
  const points = rings.flat()
  if (loft.hang !== undefined) {
    const [drop = 0, wide = 0, deep = 0, back = 0, out = 0] = loft.hang
    const centre = plus(
      plus(from.at, scaled(unit(plus(bone, [0, -1, 0])), Math.hypot(...along) * drop)),
      drift(back, out),
    )
    const [sx, , sz] = unit([side[0], 0, side[2]])
    for (const turn of ring) {
      const [c, s] = [Math.cos(turn) * wide * girth, Math.sin(turn) * deep * girth]
      points.push(flat(plus(centre, [sx * c - sz * s, 0, sz * c + sx * s]), view))
    }
  }
  const reach: Flat[] = []
  if (loft.name === "Chest") {
    for (const side of sides) {
      const [shoulder, elbow] = [skeleton.joints[`${side}Shoulder`].at, skeleton.joints[`${side}Elbow`].at]
      const lat = elbow[1] > shoulder[1] ? b.lat : 0
      reach.push(flat(shoulder, view), flat(plus(shoulder, scaled(plus(elbow, scaled(shoulder, -1)), lat)), view))
    }
  }
  const foot = { ankle: from, height: skeleton.build.ankle, length: skeleton.build.foot, girth }
  if (loft.last !== undefined) points.push(...lastPoints(loft.last.upper, foot, view))
  const widest = rings.reduce<readonly Flat[]>((best, each) => (spread(each) > spread(best) ? each : best), [])
  const outline =
    loft.hang === undefined && loft.last === undefined && rings.length > 2
      ? evened(
          tracedOf(
            union([
              ...rings.slice(1).map((each, i) => quad(hull([...rings[i]!, ...each]))),
              ...(reach.length > 0 ? [quad(hull([...widest, ...reach]))] : []),
            ]),
          ),
        )
      : evened(hull([...points, ...reach]))
  const depthOf = (a: Joint, b: Joint) =>
    project(scaled(plus(skeleton.joints[a].at, skeleton.joints[b].at), f.middle), view)[2]
  const toward = (a: Joint, b: Joint) => {
    const [from, to] = [skeleton.joints[a].at, skeleton.joints[b].at]
    const rise = project(to, view)[2] - project(from, view)[2]
    return rise > Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]) * f.middle
  }
  let depth = depthOf(loft.from, loft.to) + loft.bias
  for (const side of sides) {
    if (loft.to === `${side}Elbow` && !toward(`${side}Elbow`, `${side}Wrist`))
      depth = Math.max(depth, depthOf(loft.to, `${side}Wrist`) + f.smallest)
    if (loft.name === "Skirt") depth = Math.max(depth, depthOf(`${side}Knee`, `${side}Ankle`) + f.smallest)
  }
  const stroke: Stroke = { name: loft.name, d: loop(outline), fill: loft.paint, stroke: "ink" }
  if (loft.last === undefined) return { depth, stroke }
  const sole = loop(evened(hull(lastPoints(loft.last.sole, foot, view))))
  const paint = loft.paint === "ink" ? "shade" : "paper"
  return { depth, stroke, under: { name: loft.name.replace(/shoe$/, "sole"), d: sole, fill: paint, stroke: "ink" } }
}

export function trimOf(trim: Trim, skeleton: Skeleton, view: View): readonly Stroke[] {
  const joint = skeleton.joints[trim.joint]
  const points = trim.points.map(([a = 0, b = 0, c = 0]): Vec3 => [a, b, c])
  const centre = points.reduce((sum, p) => plus(sum, scaled(p, 1 / points.length)), [0, 0, 0] as Vec3)
  const [, , facing] = project(apply(joint.turn, [centre[0], 0, centre[2]]), view)
  if (facing < -f.smallest) return []
  const seen = points.map((p): Flat => flat(plus(joint.at, apply(joint.turn, p)), view))
  if (trim.closed === true) return [{ name: trim.name, d: loop(seen), fill: trim.paint ?? "paper", stroke: "ink" }]
  return [{ name: trim.name, d: curve(seen), stroke: trim.stroke ?? "ink" }]
}

const bare = (stroke: Stroke): Stroke => ({
  name: stroke.name,
  d: stroke.d,
  ...(stroke.fill === undefined ? {} : { fill: stroke.fill }),
})

const titled = (piece: Piece) => piece.strokes[0]?.name ?? ""

function opening(a: Vec3, b: Vec3, c: Vec3) {
  const u: Vec3 = [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
  const v: Vec3 = [c[0] - b[0], c[1] - b[1], c[2] - b[2]]
  const [lu, lv] = [Math.hypot(...u) || 1, Math.hypot(...v) || 1]
  const d = (u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) / (lu * lv)
  return (Math.acos(Math.min(1, Math.max(-1, d))) * f.halfTurn) / Math.PI
}

function across(at: Flat, aim: Flat, girth: number, bow: number): readonly Flat[] {
  const [dx, dy] = [aim[0] - at[0], aim[1] - at[1]]
  const len = Math.hypot(dx, dy) || 1
  const [nx, ny, half] = [-dy / len, dx / len, girth * b.crease]
  return [
    [at[0] - nx * half, at[1] - ny * half],
    [at[0] + (dx / len) * bow, at[1] + (dy / len) * bow],
    [at[0] + nx * half, at[1] + ny * half],
  ]
}

const line = (name: string, points: readonly Flat[]): Stroke => ({ name, d: curve(points), stroke: "ink" })

const b = counts({
  crease: 0.12,
  front: 110,
  shoe: 0.03,
  sock: 0.015,
  bareSock: 0.02,
  elbow: 150,
  elbowBow: 0.04,
  knee: 155,
  kneeBow: 0.03,
  shoeWide: 0.7,
  shoeBow: 0.02,
  sockTop: 0.3,
  sockBelow: 0.18,
  sockWide: 0.85,
  sockBow: 0.01,
  chinSide: 0.04,
  chinDrop: 0.11,
  traced: 8,
  lat: 0.3,
  steps: 3,
  fields: 6,
  facing: 0.2,
  samples: 8,
})

const facing = (turn: number) => {
  const wrapped = ((turn % f.turn) + f.turn) % f.turn
  return wrapped < b.front || wrapped > f.turn - b.front
}

export function embody(
  pieces: readonly Piece[],
  skeleton: Skeleton,
  view: View,
  light: number | undefined,
  clothes: Clothes,
): Piece[] {
  const next = clothe(pieces, skeleton, view, light, clothes)
  marked(next, skeleton, view)
  const at = (name: string) => next.findIndex((piece) => piece.strokes.some((stroke) => stroke.name === name))
  const rewrite = (name: string, edit: (stroke: Stroke) => Stroke) => {
    const index = at(name)
    const piece = next[index]
    if (piece === undefined) return
    next[index] = { ...piece, strokes: piece.strokes.map((each) => (each.name === name ? edit(each) : each)) }
  }
  for (const side of ["Left", "Right"] as const) {
    const lower = side.toLowerCase() as "left" | "right"
    const sock = `${side} Sock`
    rewrite(sock, bare)
    const shin = at(`${side} shin`)
    const shoe = at(`${side} shoe`)
    if (shin >= 0 && shoe >= 0)
      next[shoe] = { ...next[shoe]!, depth: Math.max(next[shoe]!.depth, next[shin]!.depth + b.shoe) }
    const sockAt = at(sock)
    if (shin >= 0 && sockAt >= 0)
      next[sockAt] = { ...next[sockAt]!, depth: next[shin]!.depth + (shoe >= 0 ? b.sock : b.bareSock) }
    const joints = skeleton.joints
    const bend = (a: Joint, b: Joint, c: Joint) => opening(joints[a].at, joints[b].at, joints[c].at)
    const host = at(`${side} forearm`)
    if (host >= 0 && bend(`${lower}Shoulder`, `${lower}Elbow`, `${lower}Wrist`) < b.elbow) {
      const elbow = flat(joints[`${lower}Elbow`].at, view)
      const wrist = flat(joints[`${lower}Wrist`].at, view)
      next[host] = {
        ...next[host]!,
        strokes: [...next[host]!.strokes, line("Elbow crease", across(elbow, wrist, skeleton.build.girth, b.elbowBow))],
      }
    }
    const kneeHost = at(`${side} shin`)
    if (kneeHost >= 0 && bend(`${lower}Hip`, `${lower}Knee`, `${lower}Ankle`) < b.knee) {
      const knee = flat(joints[`${lower}Knee`].at, view)
      const ankle = flat(joints[`${lower}Ankle`].at, view)
      next[kneeHost] = {
        ...next[kneeHost]!,
        strokes: [...next[kneeHost]!.strokes, line("Knee line", across(knee, ankle, skeleton.build.girth, b.kneeBow))],
      }
    }
    const shoeHost = at(`${side} shoe`)
    if (shoeHost >= 0) {
      const ankle = flat(joints[`${lower}Ankle`].at, view)
      const toe = flat(joints[`${lower}Toe`].at, view)
      next[shoeHost] = {
        ...next[shoeHost]!,
        strokes: [
          ...next[shoeHost]!.strokes,
          line("Shoe top", across(ankle, toe, skeleton.build.girth * b.shoeWide, b.shoeBow)),
        ],
      }
    }
    const sockHost = at(`${side} Sock`)
    if (sockHost >= 0) {
      const ankle = joints[`${lower}Ankle`].at
      const knee = joints[`${lower}Knee`].at
      const toward = (t: number): Vec3 => [
        ankle[0] + (knee[0] - ankle[0]) * t,
        ankle[1] + (knee[1] - ankle[1]) * t,
        ankle[2] + (knee[2] - ankle[2]) * t,
      ]
      const [top, below] = [toward(b.sockTop), toward(b.sockBelow)]
      next[sockHost] = {
        ...next[sockHost]!,
        strokes: [
          ...next[sockHost]!.strokes,
          line(
            `${side} Sock`,
            across(flat(top, view), flat(below, view), skeleton.build.girth * b.sockWide, b.sockBow),
          ),
        ],
      }
    }
  }
  if (light === undefined || !Number.isFinite(light)) return next.filter((piece) => titled(piece).length > 0)
  if (facing(view.turn)) {
    const rad = (light * Math.PI) / f.halfTurn
    const face = next[at("Head")]?.strokes.find((each) => each.name === "Head")?.d ?? ""
    const jaw = mapped(face, (x, y) => [x - Math.cos(rad) * b.chinSide, y + skeleton.build.girth * b.chinDrop])
    const neck = at("Neck")
    const shade = neck < 0 || face.length === 0 ? "" : combinePaths("intersect", [next[neck]!.strokes[0]!.d, jaw])
    if (shade.length > b.traced)
      next[neck] = {
        ...next[neck]!,
        strokes: [
          next[neck]!.strokes[0]!,
          { name: "Chin shadow", d: shade, fill: "shade" },
          ...next[neck]!.strokes.slice(1),
        ],
      }
  }
  return next.filter((piece) => titled(piece).length > 0)
}

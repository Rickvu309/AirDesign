import { ribbon } from "../shapes/index.js"
import { mangaFacts as f } from "./facts.js"
import { gripAt } from "./held.js"
import { type Paint, type Piece, type Stroke, evened, hull, loop } from "./ink.js"
import type { Joint, Side, Skeleton } from "./skeleton.js"
import data from "./things.json" with { type: "json" }
import { type Flat, type Vec3, type View, about, apply, plus, project, scaled, times } from "./view.js"

export const thingNames = [
  "bicycle",
  "scooter",
  "motorbike",
  "chair",
  "bench",
  "step",
  "box",
  "bag",
  "child",
  "partner",
  "katana",
  "sword",
] as const
export type ThingName = (typeof thingNames)[number]
const acts = ["ride", "push", "fall", "seat", "carry", "bag", "back", "hug", "hands", "duel"] as const
export type Act = (typeof acts)[number]

type Spec = readonly (string | number)[]
type Part = {
  readonly kind: string
  readonly name: string
  readonly at?: Spec
  readonly points?: readonly Spec[]
  readonly runs?: readonly (readonly Spec[])[]
  readonly r?: number
  readonly half?: number | readonly number[]
  readonly spokes?: number
  readonly axis?: number
  readonly paint?: string
  readonly paints?: readonly string[]
  readonly grip?: boolean
  readonly smooth?: boolean
}
type Thing = {
  readonly lift: number
  readonly anchors: Readonly<Record<string, Spec>>
  readonly parts: readonly Part[]
}
const things = data.things as unknown as Readonly<Record<string, Thing>>
const a = data.acts

type Frame = {
  readonly origin: Vec3
  readonly axes: readonly [Vec3, Vec3, Vec3]
  readonly size: number
  readonly anchors: Record<string, Vec3>
  readonly settle?: number
}
type Solid = {
  readonly points: readonly Vec3[]
  readonly grip: boolean
  readonly draw: (to: (p: Vec3) => Vec3) => Stroke[]
}

const mid = (p: Vec3, q: Vec3): Vec3 => scaled(plus(p, q), f.middle)
const minus = (p: Vec3, q: Vec3): Vec3 => plus(p, scaled(q, -1))
const body: readonly [Vec3, Vec3, Vec3] = [
  [0, 0, 1],
  [0, 1, 0],
  [1, 0, 0],
]
const local = ({ axes, size }: Frame, [x = 0, y = 0, z = 0]: readonly number[]): Vec3 =>
  scaled(plus(plus(scaled(axes[0], x), scaled(axes[1], y)), scaled(axes[2], z)), size)

const number = (value: number) => String(Math.round(value * f.thousandths) / f.thousandths)
const path = (points: readonly Flat[], closed: boolean) =>
  "M" + points.map(([x, y]) => `${number(x)} ${number(y)}`).join("L") + (closed ? "Z" : "")
const flatOf = ([x, y]: Vec3): Flat => [x, y]

function solids(thing: Thing, frame: Frame, skeleton: Skeleton): readonly Solid[] {
  const [heavy = 0, mid = 0, fine = 0] = a.inks.map((ink) => ink * a.scale * skeleton.build.heads)
  const lines = { heavy, mid, fine }
  const named = (name: string): Vec3 =>
    frame.anchors[name] ??
    (name === "origin"
      ? frame.origin
      : name === "ground"
        ? minus(frame.origin, local(frame, [0, thing.lift, 0]))
        : skeleton.joints[name as Joint].at)
  const at = (spec: Spec): Vec3 =>
    typeof spec[0] === "string"
      ? plus(named(spec[0]), local(frame, spec.slice(1) as number[]))
      : plus(frame.origin, local(frame, spec as number[]))
  const [fw, up, side] = frame.axes
  const ring = (centre: Vec3, u: Vec3, v: Vec3, r: number) =>
    Array.from({ length: a.ring }, (_, i): Vec3 => {
      const t = (i / a.ring) * Math.PI * 2
      return plus(centre, plus(scaled(u, Math.cos(t) * r), scaled(v, Math.sin(t) * r)))
    })
  const toward = (n: Vec3, to: (p: Vec3) => Vec3) => to(n)[2] - to([0, 0, 0])[2]
  const face = (name: string, points: readonly Vec3[], paint: string, to: (p: Vec3) => Vec3, line = lines.mid) => ({
    name,
    d: path(
      points.map((p) => flatOf(to(p))),
      true,
    ),
    fill: paint as Paint,
    stroke: "ink" as const,
    width: line,
  })
  return thing.parts.map((part): Solid => {
    const paint = part.paint ?? "paper"
    const grip = part.grip === true
    if (part.kind === "wheel") {
      const centre = at(part.at!)
      const r = (part.r ?? 1) * frame.size
      const tyre = ring(centre, fw, up, r)
      return {
        points: tyre,
        grip,
        draw: (to) => {
          const loopOf = (points: readonly Vec3[]) => loop(points.map((p) => flatOf(to(p))))
          const spokes = part.spokes ?? 0
          const cast = spokes < a.ring
          const spoke = Array.from({ length: spokes }, (_, i) => {
            const t = (i / spokes) * Math.PI * 2
            const out = plus(scaled(fw, Math.cos(t)), scaled(up, Math.sin(t)))
            return path(
              [
                to(plus(centre, scaled(out, r * a.hub))),
                to(plus(centre, scaled(out, r * (cast ? a.disc : a.rim)))),
              ].map(flatOf),
              false,
            )
          }).join("")
          const disc = ring(centre, fw, up, r * a.disc)
          return [
            { name: `${part.name} tyre`, d: loopOf(tyre), fill: "ink", stroke: "ink", width: lines.heavy },
            {
              name: `${part.name} rim`,
              d: loopOf(ring(centre, fw, up, r * a.rim)),
              fill: "paper",
              stroke: "ink",
              width: lines.fine,
            },
            ...(cast
              ? [
                  {
                    name: `${part.name} disc`,
                    d: loopOf(disc),
                    fill: "tone" as const,
                    stroke: "ink" as const,
                    width: lines.fine,
                  },
                ]
              : []),
            {
              name: `${part.name} spokes`,
              d: spoke,
              stroke: cast ? "paper" : "ink",
              width: cast ? lines.mid : lines.fine,
            },
            {
              name: `${part.name} hub`,
              d: loopOf(ring(centre, fw, up, r * a.hub)),
              fill: "shade",
              stroke: "ink",
              width: lines.fine,
            },
          ]
        },
      }
    }
    if (part.kind === "disc") {
      const axes = [fw, up, side]
      const others = axes.filter((_, i) => i !== part.axis)
      const points = ring(at(part.at!), others[0]!, others[1]!, (part.r ?? 1) * frame.size)
      return {
        points,
        grip,
        draw: (to) => [
          {
            name: part.name,
            d: loop(points.map((p) => flatOf(to(p)))),
            fill: paint as Paint,
            stroke: "ink",
            width: lines.mid,
          },
        ],
      }
    }
    if (part.kind === "tube") {
      const points = part.points!.map(at)
      const width = (part.r ?? 0) * 2 * frame.size
      return {
        points,
        grip,
        draw: (to) => [
          {
            name: part.name,
            d: ribbon(points.map((p) => [...flatOf(to(p)), width] as const)),
            fill: paint as Paint,
            stroke: "ink",
            width: lines.mid,
          },
        ],
      }
    }
    if (part.kind === "line") {
      const runs = part.runs!.map((run) => run.map(at))
      return {
        points: runs.flat(),
        grip,
        draw: (to) => [
          {
            name: part.name,
            d: runs
              .map((run) =>
                path(
                  run.map((p) => flatOf(to(p))),
                  false,
                ),
              )
              .join(""),
            stroke: "ink",
            width: lines.fine,
          },
        ],
      }
    }
    if (part.kind === "box") {
      const centre = at(part.at!)
      const half = (part.half as readonly number[]).map((h) => h * frame.size)
      const axes = [fw, up, side]
      const order = [1, 0, 2]
      const faces = order.flatMap((i) =>
        [1, -1].map((sign) => {
          const [j, k] = [0, 1, 2].filter((each) => each !== i) as [number, number]
          const normal = scaled(axes[i]!, sign)
          const base = plus(centre, scaled(normal, half[i]!))
          const corner = (p: number, q: number) =>
            plus(base, plus(scaled(axes[j]!, p * half[j]!), scaled(axes[k]!, q * half[k]!)))
          return {
            normal,
            points: [corner(1, 1), corner(1, -1), corner(-1, -1), corner(-1, 1)],
            paint: part.paints![order.indexOf(i)]!,
          }
        }),
      )
      return {
        points: faces.flatMap(({ points }) => points),
        grip,
        draw: (to) =>
          faces
            .filter(({ normal }) => toward(normal, to) > 0)
            .map(({ points, paint: own }) => face(part.name, points, own, to)),
      }
    }
    const profile = part.points!.map(at)
    const half = scaled(side, (part.half as number) * frame.size)
    const near = profile.map((p) => plus(p, half))
    const far = profile.map((p) => minus(p, half))
    return {
      points: [...near, ...far],
      grip,
      draw: (to) => {
        const [front, back] = toward(side, to) >= 0 ? [near, far] : [far, near]
        const silhouette = hull([...front, ...back].map((p) => flatOf(to(p))))
        const outline = (points: readonly Flat[]) => (part.smooth === true ? loop(evened(points)) : path(points, true))
        return [
          { name: part.name, d: outline(silhouette), fill: paint as Paint, stroke: "ink", width: lines.heavy },
          { ...face(part.name, front, paint, to, lines.fine), d: outline(front.map((p) => flatOf(to(p)))) },
        ]
      },
    }
  })
}

const resolved = (thing: Thing, frame: Frame, skeleton: Skeleton, given: Readonly<Record<string, Vec3>>): Frame => {
  const anchors: Record<string, Vec3> = { ...given }
  const into = { ...frame, anchors }
  for (const [name, spec] of Object.entries(thing.anchors)) {
    if (given[name] !== undefined) continue
    anchors[name] =
      typeof spec[0] === "string"
        ? plus(anchors[spec[0]] ?? skeleton.joints[spec[0] as Joint].at, local(into, spec.slice(1) as number[]))
        : plus(frame.origin, local(into, spec as number[]))
  }
  return into
}

type Hold = { readonly view: View; readonly hand: number }

function frameOf(act: Act, name: ThingName, skeleton: Skeleton, hold: Hold): Frame {
  const thing = things[name]!
  const j = skeleton.joints
  const size = a.scale * skeleton.build.heads
  const grip = (side: Side) => gripAt(side, { wrist: j[`${side}Wrist`], hand: hold.hand, view: hold.view })
  const foot = (side: Side) =>
    plus(j[`${side}Ankle`].at, scaled(minus(j[`${side}Toe`].at, j[`${side}Ankle`].at), a.footAt))
  const lowest = Math.min(j.leftToe.at[1], j.rightToe.at[1], j.leftAnkle.at[1], j.rightAnkle.at[1])
  const frame = (origin: Vec3, own = size, axes = body): Frame => ({ origin, axes, size: own, anchors: {} })
  const seat = plus(j.pelvis.at, local(frame([0, 0, 0]), [-a.seatBack, -a.seatDrop, 0]))
  if (act === "ride") {
    const [left, right] = [foot("left"), foot("right")]
    return resolved(thing, frame(mid(left, right)), skeleton, {
      seat,
      bar: mid(grip("left"), grip("right")),
      barLeft: grip("left"),
      barRight: grip("right"),
      pedalLeft: left,
      pedalRight: right,
    })
  }
  if (act === "push") {
    const start = resolved(thing, frame([0, 0, 0]), skeleton, {})
    const shift = minus(grip("right"), start.anchors.barLeft!)
    const origin: Vec3 = [shift[0], lowest + thing.lift * size, shift[2]]
    const placed = resolved(thing, frame(origin), skeleton, {})
    const lift: Vec3 = [0, grip("right")[1] - placed.anchors.barLeft![1], 0]
    for (const bar of ["bar", "barLeft", "barRight"]) placed.anchors[bar] = plus(placed.anchors[bar]!, lift)
    return placed
  }
  if (act === "fall") {
    const turn = times(about.y(a.fallTurn), about.z(a.fallRoll))
    const axes = body.map((axis) => apply(turn, axis)) as unknown as readonly [Vec3, Vec3, Vec3]
    const origin = plus(j.pelvis.at, [a.fallBack[0]!, -a.fallDrop, a.fallBack[1]!])
    return { ...resolved(thing, frame(origin, size, axes), skeleton, {}), settle: j.pelvis.at[1] - a.fallDrop }
  }
  if (act === "seat") return resolved(thing, frame([seat[0], lowest, seat[2]]), skeleton, { seat })
  if (act === "carry") {
    const [left, right] = [grip("left"), grip("right")]
    const span = Math.hypot(left[0] - right[0], left[2] - right[2]) * f.middle
    return resolved(thing, frame(mid(left, right), span), skeleton, { boxLeft: left, boxRight: right })
  }
  return resolved(thing, frame(plus(j.leftHip.at, [0, 0, a.bagFront])), skeleton, { hold: grip("right") })
}

export type Drawn = {
  readonly pieces: readonly Piece[]
  readonly gripped: readonly Piece[]
  readonly marks: Readonly<Record<string, Flat>>
}

export function drawThing(act: Act, name: ThingName, skeleton: Skeleton, hold: Hold): Drawn {
  const thing = things[name]!
  const frame = frameOf(act, name, skeleton, hold)
  const built = solids(thing, frame, skeleton)
  const low = Math.min(...built.flatMap(({ points }) => points.map(([, y]) => y)))
  const shift: Vec3 = [0, frame.settle === undefined ? 0 : frame.settle - low, 0]
  const to = (p: Vec3) => project(plus(p, shift), hold.view)
  const depthOf = (points: readonly Vec3[]) => points.reduce((sum, p) => sum + to(p)[2], 0) / points.length
  const piece = ({ points, draw }: Solid): Piece => ({ depth: depthOf(points), bare: true, strokes: draw(to) })
  const ground = minus(frame.origin, local(frame, [0, thing.lift, 0]))
  const marks: Record<string, Flat> = {
    ground: flatOf(to(frame.settle === undefined ? ground : [ground[0], low, ground[2]])),
  }
  for (const [key, at] of Object.entries(frame.anchors)) marks[key] = flatOf(to(at))
  return {
    pieces: built.filter(({ grip }) => !grip).map(piece),
    gripped: built.filter(({ grip }) => grip).map(piece),
    marks,
  }
}
export const partnerLook = a.partnerLook

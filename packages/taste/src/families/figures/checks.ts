import { quote } from "../../tree/index.js"
import { type Sized, detailProblems } from "./ends.js"
import { figureFacts as f } from "./facts.js"
import type { Work } from "./contact.js"
import { type Found, atRest, linksOf, restProblems, sizesOf } from "./rest.js"
import type { RoundPart, Scene, SolidPart } from "./scene.js"
import { titleProblems, truthProblems } from "./truth.js"
import { arrowProblems, flowProblems } from "./arrows.js"
import { outsideProblems, standProblems } from "./stand.js"

export type FigureProblem = Found & {
  readonly code:
    | "figure-sunk"
    | "figure-unsupported"
    | "figure-hairline-gap"
    | "figure-detail-off"
    | "figure-slabs"
    | "figure-label-hidden"
    | "figure-hanging"
    | "figure-near-miss"
    | "figure-title-part"
    | "figure-arrow-unseen"
    | "figure-arrow-backward"
    | "figure-stand"
    | "figure-arrows-outside"
    | "figure-print-font"
    | "figure-floating"
    | "figure-buried"
    | "figure-poking"
    | "figure-arrow-buried"
    | "figure-pin-off"
    | "figure-view-blocked"
}

type Body = SolidPart | RoundPart

const lengthOf = (points: readonly (readonly number[])[]) =>
  points.reduce(
    (sum, point, at) => (at === 0 ? 0 : sum + Math.hypot(...point.map((each, axis) => each - points[at - 1]![axis]!))),
    0,
  )

function volumeOf(part: Body) {
  if (part.kind === "ball") return (Math.PI * part.radius * part.radius * part.radius) / f.sphere
  if (part.kind === "pipe") return Math.PI * part.radius ** 2 * lengthOf(part.points)
  if (part.kind === "turned")
    return part.profile.reduce((sum, [s0, r0], at) => {
      const next = part.profile[at + 1]
      return next === undefined
        ? sum
        : sum + (Math.PI * (next[0] - s0) * (r0 * r0 + r0 * next[1] + next[1] * next[1])) / f.triple
    }, 0)
  if (part.kind === "cylinder") return Math.PI * part.radius ** 2 * part.height
  if (part.kind === "rod") return Math.PI * part.radius ** 2 * part.length
  const [w, d, h] = part.size
  const r = Math.min(part.round, w / 2, d / 2)
  const [across, deep] = [w - 2 * r, d - 2 * r]
  return (across * deep + 2 * r * (across + deep) + Math.PI * r * r) * h
}

function sidesOf(part: Body): readonly number[] {
  if (part.kind === "ball") return [part.radius * 2, part.radius * 2, part.radius * 2]
  if (part.kind === "pipe") return [lengthOf(part.points), part.radius * 2, part.radius * 2]
  if (part.kind === "turned") {
    const widest = Math.max(...part.profile.map(([, radius]) => radius)) * 2
    return [part.profile.at(-1)![0] - part.profile[0]![0], widest, widest]
  }
  return part.kind === "box"
    ? [...part.size]
    : part.kind === "cylinder"
      ? [part.radius * 2, part.radius * 2, part.height]
      : [part.length, part.radius * 2, part.radius * 2]
}

function flat(part: Body) {
  const [thin, middle] = sidesOf(part).toSorted((a, b) => a - b)
  return thin! <= middle! * f.flatLimit
}

function slabProblems(scene: Scene): readonly Found[] {
  const count = scene.parts.length
  if (count < f.fewestParts)
    return [
      {
        code: "figure-slabs",
        says: `The figure has ${String(count)} part${count === 1 ? "" : "s"}, so it reads as a few slabs, not a machine. Write the parts the real machine is built from, each resting on another: its base and feet, its frame, each moving part and what holds or guides it.`,
      },
    ]
  const solids = scene.parts.filter((part): part is Body => !("on" in part))
  const volumes = solids.map(volumeOf)
  const total = volumes.reduce((sum, each) => sum + each, 0)
  const most = volumes.indexOf(Math.max(...volumes))
  const share = volumes[most]! / total
  if (share <= f.plainLimit || flat(solids[most]!)) return []
  return [
    {
      code: "figure-slabs",
      says: `${quote(solids[most]!.name)} holds ${String(Math.floor(share * f.percent))}% of the figure's volume, so it reads as one plain slab. Build it from the parts it is made of (a base, a frame, panels, a door with its handle), each a box, cylinder or rod of its own.`,
    },
  ]
}

export function figureProblems(
  scene: Scene,
  sized: Sized,
  tally: Work = { work: 0 },
  title = "",
): readonly FigureProblem[] {
  const cores = atRest(scene)
  const sizes = sizesOf(cores)
  const links = linksOf(cores, sizes, tally)
  const rest = restProblems(scene, cores, sizes, tally, links)
  return [
    ...rest,
    ...(rest.length === 0 ? truthProblems(scene, cores, links, sizes, title, tally) : []),
    ...detailProblems(scene, cores, sizes, sized, tally),
    ...slabProblems(scene),
    ...titleProblems(scene, title),
    ...arrowProblems(scene.arrows, scene.camera, tally),
    ...flowProblems(scene),
    ...standProblems(scene, cores, links, sizes, tally, title),
    ...outsideProblems(scene),
  ] as readonly FigureProblem[]
}

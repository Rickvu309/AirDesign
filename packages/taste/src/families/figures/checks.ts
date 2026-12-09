import { type Sized, detailProblems } from "./ends.js"
import { figureFacts as f } from "./facts.js"
import type { Work } from "./contact.js"
import { type Found, atRest, restProblems, sizesOf } from "./rest.js"
import type { Scene, SolidPart } from "./scene.js"

export type FigureProblem = Found & {
  readonly code: "figure-sunk" | "figure-unsupported" | "figure-hairline-gap" | "figure-detail-off" | "figure-slabs"
}

function volumeOf(part: SolidPart) {
  if (part.kind === "cylinder") return Math.PI * part.radius ** 2 * part.height
  if (part.kind === "rod") return Math.PI * part.radius ** 2 * part.length
  const [w, d, h] = part.size
  const r = Math.min(part.round, w / 2, d / 2)
  const [across, deep] = [w - 2 * r, d - 2 * r]
  return (across * deep + 2 * r * (across + deep) + Math.PI * r * r) * h
}

function flat(part: SolidPart) {
  const sides =
    part.kind === "box"
      ? [...part.size]
      : part.kind === "cylinder"
        ? [part.radius * 2, part.radius * 2, part.height]
        : [part.length, part.radius * 2, part.radius * 2]
  const [thin, middle] = sides.toSorted((a, b) => a - b)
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
  const solids = scene.parts.filter((part): part is SolidPart => !("on" in part))
  const volumes = solids.map(volumeOf)
  const total = volumes.reduce((sum, each) => sum + each, 0)
  const most = volumes.indexOf(Math.max(...volumes))
  const share = volumes[most]! / total
  if (share <= f.plainLimit || flat(solids[most]!)) return []
  return [
    {
      code: "figure-slabs",
      says: `"${solids[most]!.name}" holds ${String(Math.floor(share * f.percent))}% of the figure's volume, so it reads as one plain slab. Build it from the parts it is made of (a base, a frame, panels, a door with its handle), each a box, cylinder or rod of its own.`,
    },
  ]
}

export function figureProblems(scene: Scene, sized: Sized, tally: Work = { work: 0 }): readonly FigureProblem[] {
  const cores = atRest(scene)
  const sizes = sizesOf(cores)
  return [
    ...restProblems(scene, cores, sizes, tally),
    ...detailProblems(scene, cores, sizes, sized, tally),
    ...slabProblems(scene),
  ] as readonly FigureProblem[]
}

import { channels, contrastRatio, type Motion, type Resolved } from "@airdesign/doom"
import type { Region } from "../brush.js"
import { around, cornersIn, overlap } from "../geometry.js"
import type { Spot } from "../stood.js"
import { onlyColor } from "../worded.js"
import type { Places } from "./places.js"
import { holds, platesIn, solidity } from "./plates.js"
import type { Staged } from "./staged.js"

type Side = "left" | "right" | "top" | "bottom"
export type Stray = { readonly layer: string; readonly side: Side; readonly start: number; readonly end: number }

const sliver = {
  step: 0.25,
  seconds: 0.4,
  thick: 0.02,
  hidden: 4,
  long: 0.04,
  seen: 0.3,
  points: 24,
  next: 0.05,
  speed: 0.01,
  far: 0.05,
  like: 0.1,
  same: 0.005,
  most: 3,
} as const
const tells = 1.15

function edgeOf({ x, y, w, h }: Region, tall: number): { readonly side: Side; readonly strip: Region } | undefined {
  const strip = overlap({ x, y, w, h }, { x: 0, y: 0, w: 1, h: tall })
  if (strip.w === 0) return undefined
  const thin = (part: number, whole: number, side: number) =>
    part <= sliver.thick * side && whole >= sliver.hidden * part
  if (thin(strip.w, w, 1) && strip.h >= sliver.long && (x < 0 || x + w > 1))
    return { side: x < 0 ? "left" : "right", strip }
  if (thin(strip.h, h, tall) && strip.w >= sliver.long && (y < 0 || y + h > tall))
    return { side: y < 0 ? "top" : "bottom", strip }
  return undefined
}

const alongside = ({ x, y, w, h }: Region): readonly Spot[] =>
  Array.from({ length: sliver.points }, (_, at) => {
    const share = (at + 0.5) / sliver.points
    return h > w ? { x: x + w / 2, y: y + share * h } : { x: x + share * w, y: y + h / 2 }
  })

const paints = (node: Resolved) =>
  node.text === null &&
  node.geometry?.kind !== "path" &&
  solidity(node) >= sliver.seen &&
  node.fills.some(({ kind }) => kind !== "image")

const places = ["x", "y", "w", "h", "scale", "scaleX", "scaleY", "on", "as"] as const
const travels = (motion: Motion | undefined) =>
  motion?.moves.some(({ from, to, steps = [] }) =>
    [from, to, ...steps].some((pose) => pose !== undefined && places.some((name) => pose[name] !== undefined)),
  ) === true

const isAlike = (one: Resolved["box"], other: Resolved["box"]) =>
  Math.abs(one.w - other.w) <= sliver.like * other.w && Math.abs(one.h - other.h) <= sliver.like * other.h

export function straysIn(staged: Staged, stands: Places, own: Places, bpm: number): readonly Stray[] {
  const { standAt, beats, tall } = stands
  const { ground, size } = staged.plan.shot
  const { all, isHidden, clipsOf, layered, platesAt } = platesIn(staged, stands)
  const pace = (sliver.speed * size.w * sliver.next * 60) / bpm
  const moved = all.flatMap((layer) => {
    const { id, path } = layer
    const movers = path.filter((node) => travels(staged.directed.motion[node.id]))
    const [mover] = movers
    if (mover === undefined || !own.paths.has(id) || !paints(path.at(-1)!)) return []
    const beside = path[path.indexOf(mover) - 1]?.children ?? staged.plan.shot.layers
    const alike = beside.filter(({ id, box }) => id !== mover.id && isAlike(box, mover.box) && stands.paths.has(id))
    const [x, y] = [path.reduce((sum, { box }) => sum + box.x, 0), path.reduce((sum, { box }) => sum + box.y, 0)]
    const { w, h } = path.at(-1)!.box
    return [{ ...layer, mover: mover.id, movers, alike, design: { x, y, w, h } }]
  })
  const areaAt = (id: string, beat: number) => {
    const { matrix, node } = standAt(id, beat).found
    return around(cornersIn(matrix, { x: 0, y: 0, w: node.box.w, h: node.box.h }))
  }
  const isOutside = (area: Region) => {
    const inside = overlap(area, { x: 0, y: 0, ...size })
    return inside.w * inside.h * sliver.hidden <= area.w * area.h
  }
  const apart = (one: Region, other: Region) => Math.hypot(one.x - other.x, one.y - other.y, one.w - other.w)
  const isMeant = (design: Region, area: Region) => {
    const shown = overlap(design, { x: 0, y: 0, ...size })
    return shown.w * shown.h > 0 && apart(design, area) <= sliver.same * size.w
  }
  const wasElsewhere = (id: string, area: Region) =>
    Array.from({ length: Math.ceil(beats / sliver.step) }, (_, at) => at * sliver.step).some(
      (beat) => apart(areaAt(id, beat), area) > sliver.far * size.w,
    )
  const open = new Map<string, Stray>()
  const found: Stray[] = []

  function strayAt(layer: (typeof moved)[number], beat: number): Side | undefined {
    if (isHidden(layer, beat)) return undefined
    const { found: stand, matrix } = standAt(layer.id, beat)
    if (stand.opacity * solidity(stand.node) < sliver.seen) return undefined
    const { box, fills } = stand.node
    const area = areaAt(layer.id, beat)
    if (![area, ...layer.movers.map(({ id }) => areaAt(id, beat))].every(isOutside)) return undefined
    if (isMeant(layer.design, area) || layer.alike.some(({ id }) => !isOutside(areaAt(id, beat)))) return undefined
    const quad = cornersIn(matrix, { x: 0, y: 0, w: box.w, h: box.h })
    const edge = edgeOf(around(quad), tall)
    if (edge === undefined || apart(areaAt(layer.id, beat + sliver.next), area) > pace) return undefined
    if (!wasElsewhere(layer.id, area)) return undefined
    const [plates, clips] = [platesAt(beat), clipsOf(layer, beat)]
    const color = stand.now.fill ?? onlyColor(fills)
    const isSeen = (point: Spot) => {
      if (![quad, ...clips].every((each) => holds(each, point))) return false
      const here = plates.filter(({ quads }) => quads.every((each) => holds(each, point)))
      if (here.some(({ at }) => at > layer.at)) return false
      const beneath = here.findLast(({ at }) => at < layer.at)
      const under = beneath === undefined ? ground?.kind === "solid" && ground.color : beneath.color
      return !color || !under || contrastRatio(channels(color), channels(under)) >= tells
    }
    const points = alongside(edge.strip)
    return points.filter(isSeen).length >= sliver.seen * points.length ? edge.side : undefined
  }

  for (let beat = sliver.step / 2; beat < beats; beat += sliver.step) {
    const now = new Set<string>()
    for (const layer of layered(moved, beat)) {
      const { mover } = layer
      const side = now.has(mover) ? undefined : strayAt(layer, beat)
      if (side === undefined) continue
      now.add(mover)
      const start = open.get(mover)?.start ?? beat - sliver.step / 2
      open.set(mover, { layer: mover, side, start, end: beat + sliver.step / 2 })
    }
    for (const [id, one] of open)
      if (!now.has(id)) {
        found.push(one)
        open.delete(id)
      }
  }
  const long = ({ start, end }: Stray) => ((end - start) * 60) / bpm
  return [...found, ...open.values()]
    .filter((one) => long(one) >= sliver.seconds)
    .toSorted((one, other) => long(other) - long(one))
    .filter(({ layer }, at, every) => every.findIndex((other) => other.layer === layer) === at)
    .slice(0, sliver.most)
}

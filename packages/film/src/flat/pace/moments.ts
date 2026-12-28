import type { Move, Resolved } from "@airdesign/doom"
import { appears } from "../plan/camera.js"
import { type Plan, textOf } from "../plan/plan.js"
import { pathsIn } from "../plan/stand.js"
import { touchedBy } from "../see/brief.js"
import type { Staged } from "../see/staged.js"

type MomentKind = "pressed" | "closer" | "back" | "types" | "counts" | "changes" | "comes" | "leaves" | "moves"
type Found = {
  readonly at: number
  readonly seen: number
  readonly kind: MomentKind
  readonly layer?: string
}
export type Moment = Found & { readonly weight: number; readonly name?: string; readonly said?: string }

const faint = 0.1
const together = 0.5
const whole = 0.9
const near = 0.5
const answers = 1
const telling: Readonly<Partial<Record<MomentKind, number>>> = { pressed: 3, types: 1, counts: 1, changes: 1 }
const sayings = (node: Resolved): readonly string[] =>
  [textOf(node).trim(), ...node.children.flatMap(sayings)].filter((said) => said !== "")

function kindOf(move: Move): MomentKind | undefined {
  const poses = [move.from, move.to, ...(move.steps ?? [])]
  const says = (name: "typed" | "count" | "text" | "x" | "y" | "on" | "scroll") =>
    poses.some((pose) => pose?.[name] !== undefined)
  if (says("typed")) return "types"
  if (says("count")) return "counts"
  if (says("text")) return "changes"
  if (appears(move)) return "comes"
  const last = move.to ?? move.steps?.at(-1)
  const gone = [last?.opacity, last?.scale, last?.scaleX, last?.scaleY, last?.reveal]
  if (move.back !== true && gone.some((value) => (value ?? 1) <= faint)) return "leaves"
  return says("x") || says("y") || says("on") || says("scroll") ? "moves" : undefined
}

function looksSeen({ looks, shot: { size, camera } }: Plan): readonly Found[] {
  let wide = size.w
  return looks.flatMap(({ start, end, see, opens }): Found[] => {
    const lands = camera.findLast(({ at }) => Math.abs(at - end) < 1e-6)
    if (lands === undefined) return []
    const was = wide
    wide = "w" in lands ? lands.w : size.w * near
    if (opens) return []
    if (wide <= was * whole)
      return [{ at: start, seen: end, kind: "closer", ...(see === undefined ? {} : { layer: see }) }]
    return wide >= size.w * whole && was < size.w * whole ? [{ at: start, seen: end, kind: "back" }] : []
  })
}

export function momentsIn(staged: Staged): readonly Moment[] {
  const { directed, plan } = staged
  const paths = pathsIn(directed.layers)
  const { presses, spans, shot } = plan
  const touched = presses.map((press) => ({ ...press, on: touchedBy(staged, press) }))
  const pointers = new Set(touched.flatMap(({ by, on }) => (by === on ? [] : [by])))
  const pressed = touched.map(({ at, on }): Found => ({
    seen: at,
    at,
    kind: "pressed",
    ...(on === undefined ? {} : { layer: on }),
  }))
  const isAnswer = (layer: string, at: number) =>
    touched.some((press) => press.on === layer && at >= press.at - answers && at <= press.at + answers)
  const moves = Object.entries(directed.motion).flatMap(([layer, { moves: all }]) =>
    pointers.has(layer)
      ? []
      : all.flatMap((move): Found[] => {
          const [kind, { start: at, end }] = [kindOf(move), spans.get(layer)!.get(move.id)!]
          return kind === undefined || (kind === "moves" && isAnswer(layer, at))
            ? []
            : [{ at, seen: kind === "leaves" ? at : end, kind, layer }]
        }),
  )
  const calledOf = (layer: string | undefined) => {
    const node = layer === undefined ? undefined : paths.get(layer)?.at(-1)
    if (layer === undefined || node === undefined) return {}
    const [said, other] = sayings(node)
    const name = directed.names[layer]
    return { ...(name === undefined ? {} : { name }), ...(said === undefined || other !== undefined ? {} : { said }) }
  }
  const areaOf = (layer: string | undefined) => {
    const box = layer === undefined ? undefined : paths.get(layer)?.at(-1)?.box
    return box === undefined ? 0 : box.w * box.h
  }
  const weightOf = ({ kind, layer }: Found) =>
    kind === "closer" || kind === "back"
      ? 0
      : (telling[kind] ?? 0) + Math.min(1, areaOf(layer) / (shot.size.w * shot.size.h)) * (kind === "leaves" ? 0.5 : 1)
  const parentOf = (all: readonly string[]) => {
    const [first, ...others] = all.map((id): readonly Resolved[] => paths.get(id)?.slice(0, -1) ?? [])
    return first?.findLast(({ id }) => others.every((path) => path.some((node) => node.id === id)))?.id
  }
  const kept: Found[] = []
  const open = moves.toSorted((one, other) => one.at - other.at)
  while (open.length > 0) {
    const first = open.shift()!
    const beside = open.filter(({ at, kind }) => kind === first.kind && at - first.at < together)
    for (const each of beside) open.splice(open.indexOf(each), 1)
    const all = [first, ...beside].flatMap(({ layer }) => layer ?? [])
    const largest = all.toSorted((one, other) => areaOf(other) - areaOf(one))[0]!
    kept.push({ ...first, layer: (all.length > 2 ? parentOf(all) : undefined) ?? largest })
  }
  return [...pressed, ...looksSeen(plan), ...kept]
    .filter(({ at }) => at < shot.beats)
    .toSorted((one, other) => one.at - other.at)
    .map((found) => ({ ...found, weight: weightOf(found), ...calledOf(found.layer) }))
}

import type { Move, Resolved } from "@airdesign/doom"
import { appears } from "../plan/camera.js"
import { type Plan, textOf } from "../plan/plan.js"
import { pathsIn } from "../plan/stand.js"
import { touchedBy } from "../see/brief.js"
import type { Staged } from "../see/staged.js"
import { dragIn } from "./drags.js"
import { type Part, touch } from "./waits.js"
import { wordsIn } from "./word.js"

type MomentKind = "pressed" | "closer" | "back" | "types" | "counts" | "changes" | "comes" | "leaves" | "moves"
type Found = {
  readonly parts: readonly Part[]
  readonly inside?: readonly Part[]
  readonly at: number
  readonly seen: number
  readonly kind: MomentKind
  readonly layer?: string
  readonly dragged?: boolean
}
export type Moment = Found & { readonly weight: number; readonly name?: string; readonly said?: string }

const faint = 0.1
const together = 0.5
const chained = 0.3
const drags = 2
const within: ReadonlySet<MomentKind> = new Set(["types", "counts", "changes"])
const whole = 0.9
const near = 0.5
const answers = 1
const piece = / (?:left|right|start|end|\d+)$/iu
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
  return looks.flatMap(({ start, end, see, opens }, look): Found[] => {
    const lands = camera.findLast(({ at }) => Math.abs(at - end) < 1e-6)
    if (lands === undefined) return []
    const was = wide
    wide = "w" in lands ? lands.w : size.w * near
    if (opens) return []
    const parts = [{ look }]
    if (wide <= was * whole)
      return [{ parts, at: start, seen: end, kind: "closer", ...(see === undefined ? {} : { layer: see }) }]
    return wide >= size.w * whole && was < size.w * whole ? [{ parts, at: start, seen: end, kind: "back" }] : []
  })
}

export function momentsIn(staged: Staged): readonly Moment[] {
  const { directed, plan } = staged
  const paths = pathsIn(directed.layers)
  const { presses, spans, shot } = plan
  const touched = presses.map((press) => ({ ...press, on: touchedBy(staged, press) }))
  const pointers = new Set(touched.flatMap(({ by, on }) => (by === on ? [] : [by])))
  const pressed = touched.map(({ at, on, by, move }): Found => ({
    parts: [{ layer: by, move }],
    seen: at,
    at,
    kind: "pressed",
    ...(on === undefined ? {} : { layer: on }),
  }))
  const isAnswer = (layer: string, at: number) =>
    touched.some((press) => press.on === layer && at >= press.at - answers && at <= press.at + answers)
  const all = Object.entries(directed.motion).flatMap(([layer, { moves }]) =>
    moves.flatMap((move) => {
      const [kind, { start, end }] = [kindOf(move), spans.get(layer)!.get(move.id)!]
      if (kind === undefined || (kind === "moves" && isAnswer(layer, start))) return []
      const found: Found = { parts: [{ layer, move: move.id }], at: start, seen: end, kind, layer }
      return [{ found: kind === "leaves" ? { ...found, seen: start } : found, layer, start, end }]
    }),
  )
  const moves = all.flatMap(({ found, layer }) => (pointers.has(layer) ? [] : [found]))
  const order = [...paths.keys()]

  function dragged({ kind, at, parts }: Found, group: readonly Found[]): Partial<Found> {
    if (kind !== "moves") return {}
    const own = all.filter(
      ({ found, layer, start }) =>
        group.includes(found) || (pointers.has(layer) && found.kind === kind && Math.abs(start - at) <= touch),
    )
    const drag = dragIn(plan, order, own)
    if (drag === undefined) return {}
    if (drag.hand !== undefined) pointers.add(drag.hand)
    const last = Math.max(...own.map(({ end }) => end))
    const inside = all.flatMap(({ found, start }) =>
      within.has(found.kind) && start >= at && start < last ? found.parts : [],
    )
    const rides = own.flatMap(({ found }) => (group.includes(found) ? [] : found.parts))
    return { layer: drag.held, dragged: true, parts: [...parts, ...rides], inside }
  }

  const calledOf = (layer: string | undefined) => {
    const node = layer === undefined ? undefined : paths.get(layer)?.at(-1)
    if (layer === undefined || node === undefined) return {}
    const [first, other] = sayings(node)
    const word = wordsIn(paths.get(layer)!.at(-2)?.children ?? directed.layers).find(({ ids }) => ids.includes(layer))
    const [spelt, ...others] = other === undefined ? [] : wordsIn(node.children)
    const isSpelt = spelt !== undefined && others.length === 0 && spelt.ids.length === sayings(node).length
    if (word?.broken || (isSpelt && spelt.broken)) {
      const name = directed.names[layer]?.replace(piece, "")
      return name === undefined ? {} : { name }
    }
    const said = isSpelt ? spelt.chars : other === undefined ? (word?.chars ?? first) : undefined
    const name = directed.names[layer]
    return { ...(name === undefined ? {} : { name }), ...(said === undefined ? {} : { said }) }
  }
  const areaOf = (layer: string | undefined) => {
    const box = layer === undefined ? undefined : paths.get(layer)?.at(-1)?.box
    return box === undefined ? 0 : box.w * box.h
  }
  const weightOf = ({ kind, layer, dragged }: Found) =>
    kind === "closer" || kind === "back"
      ? 0
      : (telling[kind] ?? 0) +
        (dragged === true ? drags : 0) +
        Math.min(1, areaOf(layer) / (shot.size.w * shot.size.h)) * (kind === "leaves" ? 0.5 : 1)
  const parentOf = (all: readonly string[]) => {
    const [first, ...others] = all.map((id): readonly Resolved[] => paths.get(id)?.slice(0, -1) ?? [])
    return first?.findLast(({ id }) => others.every((path) => path.some((node) => node.id === id)))?.id
  }
  const kept: Found[] = []
  const open = moves.toSorted((one, other) => one.at - other.at)
  while (open.length > 0) {
    const first = open.shift()!
    const group = [first]
    for (const each of [...open]) {
      const follows = each.at - first.at < together || each.at - group.at(-1)!.at <= chained
      if (!(each.kind === first.kind ? follows : each.at - first.at <= touch)) continue
      group.push(each)
      open.splice(open.indexOf(each), 1)
    }
    const told = group.reduce((one, other) => (weightOf(other) > weightOf(one) ? other : one))
    const all = group.flatMap(({ kind, layer }) => (kind === told.kind ? (layer ?? []) : []))
    const largest = all.toSorted((one, other) => areaOf(other) - areaOf(one))[0]!
    const { kind, seen } = group.find((each) => each.kind === told.kind)!
    const parts = group.flatMap((each) => each.parts)
    const layer = (all.length > 2 ? parentOf(all) : undefined) ?? largest
    const found = { parts, at: first.at, seen, kind, layer }
    kept.push({ ...found, ...dragged(found, group) })
  }
  return [...pressed, ...looksSeen(plan), ...kept]
    .filter(({ at, kind, layer }) => at < shot.beats && (kind === "pressed" || !pointers.has(layer ?? "")))
    .toSorted((one, other) => one.at - other.at)
    .map((found) => ({ ...found, weight: weightOf(found), ...calledOf(found.layer) }))
}

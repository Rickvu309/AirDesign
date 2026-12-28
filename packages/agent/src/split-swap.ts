import * as doom from "@airdesign/doom"

import { addedTo } from "./split-added.js"
import { type Match, matchOf, type Screen } from "./split-match.js"
import { mergedLooks } from "./split-merge.js"
import { shownParts } from "./split-piece.js"
import { finest, redrawn, type Values } from "./split-redraw.js"

type Redraw = Extract<doom.Intent, { readonly op: "redraw" }>
type Laid = {
  readonly wide: number
  readonly scale: number
  readonly sharp: boolean
  readonly original: { readonly box: doom.Props["box"]; readonly fills: doom.Props["fills"] }
}
export type Swap = {
  readonly intent: Redraw
  readonly changed: ReadonlyMap<doom.NodeId, string>
  readonly moved: readonly doom.NodeId[]
  readonly added: readonly string[]
  readonly gone: readonly string[]
  readonly kept: readonly doom.NodeId[]
  readonly names: ReadonlyMap<doom.NodeId, string>
  readonly doubted: ReadonlyMap<string, string>
  readonly unsure: readonly { readonly id: doom.NodeId; readonly reads: string }[]
  readonly lost: readonly string[]
}

const unpainted = { fills: null, strokes: null, effects: null } as const

const filled = (fills: doom.Props["fills"] | undefined) => (fills === undefined ? {} : { fills })

function referredTo(motion: doom.Props["motion"] | undefined): readonly string[] {
  const found: string[] = []
  const walk = (value: unknown): void => {
    if (typeof value === "string") found.push(value)
    else if (typeof value === "object" && value !== null) for (const each of Object.values(value)) walk(each)
  }
  walk(motion?.moves)
  return found
}

function goneFrom({ film, filmBy, both, known, above }: Match) {
  const lost = new Set(film.filter((own) => known(own) && both(own) === undefined).map(({ thing }) => thing.key))
  const holding = new Set(
    film.flatMap((own) => (lost.has(own.thing.key) ? [] : above(own).map(({ thing }) => thing.key))),
  )
  const away = [...lost].filter((key) => !holding.has(key))
  const whole = away.filter((key) => {
    const { up } = filmBy.get(key)!.thing
    return !lost.has(up) || holding.has(up)
  })
  return { gone: whole as doom.NodeId[], emptied: [...lost].filter((key) => holding.has(key)) as doom.NodeId[] }
}

function losing(view: doom.Doom, frame: doom.Node, gone: readonly doom.NodeId[]): string[] {
  const away = new Set<string>(gone.flatMap((id) => [id, ...doom.descendantsOf(view, id).map((each) => each.id)]))
  return doom.descendantsOf(view, doom.slideOf(view, frame.id) ?? frame.id).flatMap((node) => {
    const motion = doom.propOf(node, "motion")
    const told = away.has(node.id) ? motion !== undefined : referredTo(motion).some((id) => away.has(id))
    return told ? [doom.propOf(node, "name") ?? node.id] : []
  })
}

export function swapOf(
  view: doom.Doom,
  frame: doom.Node,
  screens: readonly [Screen, Screen],
  { wide, scale, sharp, original }: Laid,
): Swap {
  const { parts, original: under, page } = shownParts(view, frame.id)
  const match = matchOf(view, parts, screens, wide)
  const { film, filmBy, both, holderOf } = match
  const props = new Map<doom.NodeId, Values>()
  const set = (id: doom.NodeId, values: Values) => {
    if (Object.keys(values).length > 0) props.set(id, { ...props.get(id), ...values })
  }
  const changed = new Map<doom.NodeId, string>()
  const [moved, kept, unsure]: [doom.NodeId[], doom.NodeId[], Swap["unsure"][number][]] = [[], [], []]
  for (const own of film) {
    const pair = both(own)
    if (pair === undefined) continue
    const id = own.thing.key as doom.NodeId
    const made = redrawn(own, pair, holderOf(own), { scale, sharp })
    set(id, made.values)
    if (made.says !== undefined) changed.set(id, made.says)
    if (made.moved === true) moved.push(id)
    if (made.kept === true) kept.push(id)
    if (made.unsure !== undefined) unsure.push({ id, reads: made.unsure })
  }
  const { gone, emptied } = goneFrom(match)
  for (const id of emptied) set(id, unpainted)
  const { added, names, doubted } = addedTo({
    view,
    frame,
    match,
    under: (page ?? under)?.id ?? null,
    boxOf: ({ held }) => (props.get(held.key as doom.NodeId)?.box as doom.Props["box"] | undefined) ?? held.props.box!,
  })
  const paper = page ?? frame
  const [was, now] = screens
  const off = finest * scale
  set(paper.id, mergedLooks(filled(doom.propOf(paper, "fills")), filled(was.fills), filled(now.fills), off).props)
  if (under !== undefined) set(under.id, original)
  return {
    intent: { op: "redraw", target: frame.id, props: props as Redraw["props"], added, gone },
    changed,
    moved,
    added: names,
    gone: gone.map((id) => filmBy.get(id)!.held.name),
    kept,
    names: new Map(film.map(({ held }) => [held.key as doom.NodeId, held.name])),
    unsure,
    doubted,
    lost: losing(view, frame, gone),
  }
}

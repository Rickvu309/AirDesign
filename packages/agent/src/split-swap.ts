import * as doom from "@airdesign/doom"

import type { SplitLayer } from "./split-groups.js"
import { hex, type Split } from "./split-layers.js"
import { type Held, heldOf, partHeld, thingsIn } from "./split-like.js"
import { alike, mergedLooks, mergedText, recoloured } from "./split-merge.js"
import { type Pair, pairsOf, type Thing } from "./split-pairs.js"
import { shownParts } from "./split-piece.js"

type Box = doom.Props["box"]
type Redraw = Extract<doom.Intent, { readonly op: "redraw" }>
type Values = Record<string, unknown>
type Spot = { readonly x: number; readonly y: number }
export type Screen = {
  readonly split: Split
  readonly at: Spot & { readonly scale: number }
  readonly tree: readonly doom.TreeNode[]
  readonly fills: doom.Props["fills"] | undefined
}
type Part = Spot & {
  readonly thing: Thing
  readonly held: Held
  readonly tree?: doom.TreeNode
  readonly layer?: SplitLayer
  readonly ink?: Spot
}
type Laid = {
  readonly wide: number
  readonly scale: number
  readonly sharp: boolean
  readonly original: { readonly box: Box; readonly fills: doom.Props["fills"] }
}
export type Swap = {
  readonly intent: Redraw
  readonly changed: ReadonlyMap<doom.NodeId, string>
  readonly moved: readonly doom.NodeId[]
  readonly added: readonly string[]
  readonly gone: readonly string[]
  readonly kept: readonly doom.NodeId[]
  readonly names: ReadonlyMap<doom.NodeId, string>
  readonly unsure: readonly { readonly id: doom.NodeId; readonly reads: string }[]
  readonly lost: readonly string[]
}

const moved = 1.5
const same = 0.5
const finest = 0.6

const heldAll = (held: readonly Held[]): Held[] => held.flatMap((each) => [each, ...heldAll(each.in)])

function partsOf(
  held: readonly Held[],
  wide: number,
  more: (key: string) => Partial<Pick<Part, "tree" | "layer" | "ink">>,
): Part[] {
  const known = new Map(heldAll(held).map((each) => [each.key, each]))
  return thingsIn(held, wide).map((thing) => ({
    ...more(thing.key),
    thing,
    held: known.get(thing.key)!,
    x: thing.box.x * wide,
    y: thing.box.y * wide,
  }))
}

function screenParts({ split, tree, at }: Screen, wide: number): Part[] {
  const page = split.layers.find(({ parent }) => parent < 0)!
  const layers = new Map(split.layers.map((layer) => [String(layer.id), layer]))
  const nodes = new Map<string, doom.TreeNode>()
  const walk = (held: readonly doom.TreeNode[], parent: number) => {
    for (const [index, layer] of split.layers.filter((each) => each.parent === parent).entries()) {
      nodes.set(String(layer.id), held[index]!)
      walk(held[index]!.children ?? [], layer.id)
    }
  }
  walk(tree, page.id)
  return partsOf(partHeld(tree, split.layers, page.id), wide, (key) => {
    const layer = layers.get(key)!
    const ink = { x: at.x + layer.box.x * at.scale, y: at.y + layer.box.y * at.scale }
    return { tree: nodes.get(key)!, layer, ink }
  })
}

function untouched(film: readonly Part[], was: readonly Part[]): Map<Thing, Thing> {
  const found = new Map<Thing, Thing>()
  const free = new Set(was)
  const near = (a: Part, b: Part) =>
    Math.abs(a.x - b.x) < same &&
    Math.abs(a.y - b.y) < same &&
    alike(a.held.props.box, b.held.props.box, same) &&
    a.thing.sort === b.thing.sort &&
    a.thing.text === b.thing.text &&
    alike(a.held.props.fills, b.held.props.fills, 0)
  for (const one of film)
    for (const other of free) {
      if (!near(one, other)) continue
      found.set(one.thing, other.thing)
      free.delete(other)
      break
    }
  return found
}

function filmPairs(film: readonly Part[], was: readonly Part[]): Pair[] {
  const known = untouched(film, was)
  const taken = new Set(known.values())
  const things = (parts: readonly Part[], out: (thing: Thing) => boolean) =>
    parts.flatMap(({ thing }) => (out(thing) ? [] : [thing]))
  return [
    ...[...known].map(([now, then]) => ({ now, was: then })),
    ...pairsOf(
      things(film, (each) => known.has(each)),
      things(was, (each) => taken.has(each)),
    ),
  ]
}

const isUnsure = (part: Part | undefined) => part?.layer?.kind === "picture" && part.layer.unsure === true
const saysOf = ({ thing, layer }: Part) => (layer?.kind === "picture" ? (layer.text ?? "") : thing.text)
const colourOf = ({ layer }: Part): doom.Hex | undefined =>
  layer?.kind === "picture" && layer.colour !== null ? hex(layer.colour) : undefined
const far = (a: number, b: number, off: number) => Math.abs(a - b) > off
const apart = (a: Spot, b: Spot | undefined): Spot => ({ x: a.x - (b?.x ?? 0), y: a.y - (b?.y ?? 0) })
const fine = (value: number) => Math.round(value * 1_000) / 1_000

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

export function swapOf(
  view: doom.Doom,
  frame: doom.Node,
  [before, after]: readonly [Screen, Screen],
  { wide, scale, sharp, original }: Laid,
): Swap {
  const { parts, original: under, page } = shownParts(view, frame.id)
  const [was, now] = [screenParts(before, wide), screenParts(after, wide)]
  const film = partsOf(heldOf(view, parts), wide, () => ({}))
  const [wasBy, nowBy, filmBy] = [was, now, film].map((all) => new Map(all.map((each) => [each.thing.key, each]))) as [
    Map<string, Part>,
    Map<string, Part>,
    Map<string, Part>,
  ]
  const ofNow = new Map(pairsOf(now.map(({ thing }) => thing), was.map(({ thing }) => thing)).map((pair) => [pair.was.key, pair.now.key])) // prettier-ignore
  const ofFilm = new Map(filmPairs(film, was).map((pair) => [pair.now.key, pair.was.key]))
  const inFilm = new Map([...ofFilm].map(([own, old]) => [old, own]))
  const wasOf = new Map([...ofNow].map(([old, fresh]) => [fresh, old]))
  const props = new Map<doom.NodeId, Values>()
  const changed = new Map<doom.NodeId, string>()
  const [movedOn, kept, unsure]: [doom.NodeId[], doom.NodeId[], Swap["unsure"][number][]] = [[], [], []]
  const both = (own: Part) => {
    const old = wasBy.get(ofFilm.get(own.thing.key) ?? "")
    const fresh = old && nowBy.get(ofNow.get(old.thing.key) ?? "")
    return old === undefined || fresh === undefined ? undefined : { old, fresh }
  }
  const holderOf = (own: Part) => {
    for (let at = filmBy.get(own.thing.up); at !== undefined; at = filmBy.get(at.thing.up)) {
      const pair = both(at)
      if (pair !== undefined) return { own: at, ...pair }
    }
    return undefined
  }

  const boxAfter = (own: Part, old: Part, fresh: Part, said: boolean): Box | undefined => {
    const holder = holderOf(own)
    if (!said && own.thing.sort === "words" && old.thing.sort !== fresh.thing.sort) {
      const [then, next] = [apart(old.ink!, holder?.old), apart(fresh.ink!, holder?.fresh)]
      const [across, down] = [next.x - then.x, next.y - then.y]
      const held = own.held.props.box!
      const stayed = Math.hypot(apart(own, holder?.own).x - then.x, apart(own, holder?.own).y - then.y) < held.h
      if (!stayed || Math.max(Math.abs(across), Math.abs(down)) <= moved * scale) return undefined
      return { ...held, x: fine(held.x + across), y: fine(held.y + down) }
    }
    const [then, next, stands] = [apart(old, holder?.old), apart(fresh, holder?.fresh), apart(own, holder?.own)]
    const [held, first, last] = [own.held.props.box!, old.held.props.box!, fresh.held.props.box!]
    const off = said ? 0.01 : moved * scale
    const shifts = far(then.x, next.x, off) || far(then.y, next.y, off)
    const grows = far(first.w, last.w, off) || far(first.h, last.h, off)
    if (!shifts && !grows) return undefined
    const stayed = !far(stands.x, then.x, moved * scale) && !far(stands.y, then.y, moved * scale)
    const [w, h] = [held.w / first.w, held.h / first.h]
    return {
      ...held,
      ...(stayed ? { x: fine(held.x + next.x - stands.x), y: fine(held.y + next.y - stands.y) } : {}),
      ...(alike(w, h, 0.05) ? { w: fine(last.w * w), h: fine(last.h * h) } : {}),
    }
  }

  const redraw = (own: Part, old: Part, fresh: Part) => {
    const id = own.thing.key as doom.NodeId
    const [mine, then, next] = [own.held.props, old.held.props, fresh.held.props]
    const values: Values = {}
    const [reads, says] = [saysOf(old), saysOf(fresh)]
    const swaps = own.thing.sort === "words" || fresh.thing.sort === "words"
    let said = false
    if (swaps) {
      const written = mine.text
      if (written !== undefined && isUnsure(fresh) && reads === says) {
        const color = colourOf(fresh)
        const now = color === undefined ? undefined : recoloured(written, then.text, color)
        if (now !== undefined) {
          values.text = now
          changed.set(id, "")
        }
      } else if (written !== undefined && next.text !== undefined) {
        const merged = mergedText(written, then.text ?? { ...next.text, chars: written.chars }, next.text, {
          off: finest * scale,
          sharp,
        })
        if (merged.value !== undefined) values.text = merged.value
        if (merged.kept === true) kept.push(id)
      } else if (written === undefined && next.text !== undefined)
        Object.assign(values, { text: next.text, fills: null })
      else if (written === undefined) Object.assign(values, mergedLooks(mine, then, next, finest * scale).props)
      else if (then.text !== undefined && written.chars !== then.text.chars) kept.push(id)
      else Object.assign(values, { text: null, fills: next.fills })
      const text = values.text as doom.Props["text"] | null | undefined
      said =
        text === null ||
        (text !== undefined && text.chars !== written?.chars) ||
        (written === undefined && reads !== says)
      if (said) changed.set(id, text === undefined || text === null ? "" : text.chars)
      else if (text !== undefined) changed.set(id, "")
      if (says !== reads && isUnsure(fresh) && (text === null || written === undefined))
        unsure.push({ id, reads: says })
    } else if (!swaps) {
      const looked = mergedLooks(mine, then, next, finest * scale)
      Object.assign(values, looked.props)
      if (looked.kept.length > 0) kept.push(id)
      if (fresh.thing.sort !== "picture" && Object.keys(looked.props).length > 0) changed.set(id, "")
    }
    const placed = boxAfter(own, old, fresh, said)
    if (placed !== undefined) {
      values.box = placed
      if (!changed.has(id)) movedOn.push(id)
    }
    if (Object.keys(values).length > 0) props.set(id, { ...props.get(id), ...values })
  }

  const goneKeys = new Set<string>()
  for (const own of film) {
    const pair = both(own)
    if (pair !== undefined) redraw(own, pair.old, pair.fresh)
    else if (ofFilm.has(own.thing.key)) goneKeys.add(own.thing.key)
  }
  const holdsMore = new Set<string>()
  for (const own of film)
    if (!goneKeys.has(own.thing.key))
      for (let at = filmBy.get(own.thing.up); at !== undefined; at = filmBy.get(at.thing.up))
        holdsMore.add(at.thing.key)
  const gone: doom.NodeId[] = []
  for (const key of goneKeys) {
    const own = filmBy.get(key)!
    if (holdsMore.has(key))
      props.set(key as doom.NodeId, { ...props.get(key as doom.NodeId), fills: null, strokes: null, effects: null }) // prettier-ignore
    else if (!goneKeys.has(own.thing.up) || holdsMore.has(own.thing.up)) gone.push(key as doom.NodeId)
  }

  const nowIn = new Map<string, Part[]>()
  for (const each of now) nowIn.set(each.thing.up, [...(nowIn.get(each.thing.up) ?? []), each])
  const isNew = (part: Part) => !wasOf.has(part.thing.key)
  const wraps = (part: Part): boolean => (nowIn.get(part.thing.key) ?? []).some((each) => !isNew(each) || wraps(each))
  const siblings = (parent: string) => doom.childrenOf(view, parent as doom.NodeId).map(({ id }) => id as string)
  const added: { parent: doom.NodeId; after: doom.NodeId | null; pieces: doom.TreeNode[] }[] = []
  const names: string[] = []
  const taken = new Set(film.map(({ held }) => held.name))
  const freeName = (name: string) => {
    let [own, count] = [name, 1]
    while (taken.has(own)) own = `${name} ${String((count += 1))}`
    taken.add(own)
    return own
  }
  const freshNames = (tree: doom.TreeNode): doom.TreeNode => ({
    ...tree,
    name: freeName(tree.name ?? "Layer"),
    ...(tree.children === undefined ? {} : { children: tree.children.map(freshNames) }),
  })
  const treeOf = (part: Part, at: Spot): doom.TreeNode => {
    const given = part.tree!.props as Partial<doom.Props>
    const placed = { ...given, box: { ...given.box!, x: fine(at.x), y: fine(at.y) } }
    if (!wraps(part)) return { ...part.tree!, props: placed }
    const { clip: _clip, ...look } = placed as Partial<doom.Props>
    return { type: "shape", name: part.thing.name, props: { ...look, geometry: { kind: "rect" } } }
  }
  const underAll = (page ?? under)?.id ?? null
  const place = (list: readonly Part[], host: Part | undefined) => {
    const hostNode = host === undefined ? frame : view.nodes.get(host.held.key as doom.NodeId)!
    const holds = hostNode.type !== "shape"
    const parent = holds ? hostNode.id : doom.parentOf(hostNode)!.id
    const from = host === undefined ? { x: 0, y: 0 } : nowBy.get(ofNow.get(ofFilm.get(host.thing.key)!)!)!
    const lift = host === undefined || holds ? { x: 0, y: 0 } : { ...(props.get(hostNode.id)?.box as Box | undefined ?? host.held.props.box!) } // prettier-ignore
    let last: string | null = holds ? (host === undefined ? underAll : null) : hostNode.id
    const put = (part: Part, before: string | null) => {
      const known = added.find((each) => each.parent === parent && each.after === before)
      const piece = freshNames(treeOf(part, { x: part.x - from.x + lift.x, y: part.y - from.y + lift.y }))
      if (known === undefined) added.push({ parent, after: before as doom.NodeId | null, pieces: [piece] })
      else known.pieces.push(piece)
      names.push(piece.name!)
    }
    const walk = (own: readonly Part[]) => {
      const row = siblings(parent)
      for (const part of own) {
        const mine = inFilm.get(wasOf.get(part.thing.key) ?? "")
        if (!isNew(part)) {
          if (mine !== undefined && row.includes(mine)) last = mine
          continue
        }
        if (!wraps(part)) {
          put(part, last)
          continue
        }
        const lowest = Math.min(
          ...heldAllNow(part).flatMap((each) => {
            const at = row.indexOf(inFilm.get(wasOf.get(each.thing.key) ?? "") ?? "")
            return at < 0 ? [] : [at]
          }),
        )
        if (part.thing.sort !== "group") put(part, lowest === Infinity ? last : (row[lowest - 1] ?? null))
        walk(nowIn.get(part.thing.key) ?? [])
      }
    }
    walk(list)
  }
  const heldAllNow = (part: Part): Part[] =>
    (nowIn.get(part.thing.key) ?? []).flatMap((each) => [each, ...heldAllNow(each)])
  place(nowIn.get("") ?? [], undefined)
  for (const own of film) {
    const pair = both(own)
    const inside = pair && nowIn.get(pair.fresh.thing.key)
    if (inside !== undefined) place(inside, own)
  }

  const paper = page ?? frame
  const looked = mergedLooks(
    filled(doom.propOf(paper, "fills")),
    filled(before.fills),
    filled(after.fills),
    finest * scale,
  )
  if (Object.keys(looked.props).length > 0) props.set(paper.id, { ...props.get(paper.id), ...looked.props })
  if (under !== undefined) props.set(under.id, original)
  const lostKeys = new Set(gone.flatMap((id) => [id, ...doom.descendantsOf(view, id).map((each) => each.id)]))
  const slide = doom.slideOf(view, frame.id)
  const lost = doom.descendantsOf(view, slide ?? frame.id).flatMap((node) => {
    const motion = doom.propOf(node, "motion")
    const own = lostKeys.has(node.id)
      ? motion !== undefined
      : referredTo(motion).some((id) => lostKeys.has(id as doom.NodeId))
    return own ? [doom.propOf(node, "name") ?? node.id] : []
  })
  return {
    intent: { op: "redraw", target: frame.id, props: props as Redraw["props"], added, gone },
    changed,
    moved: movedOn,
    added: names,
    gone: gone.map((id) => filmBy.get(id)!.held.name),
    kept,
    names: new Map(film.map(({ held }) => [held.key as doom.NodeId, held.name])),
    unsure,
    lost,
  }
}

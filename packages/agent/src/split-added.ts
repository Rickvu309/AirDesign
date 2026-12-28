import * as doom from "@airdesign/doom"

import { apart, fine, isUnsure, type Match, type Part, saysOf, type ScreenPart, type Spot } from "./split-match.js"
import { isOver } from "./split-hidden.js"
import type { Lifted } from "./split-lift.js"
import type { Places } from "./split-place.js"

type Added = {
  readonly parent: doom.NodeId
  readonly after: doom.NodeId | null
  readonly lifted?: doom.NodeId[]
  readonly pieces: doom.TreeNode[]
}
type Ask = {
  readonly view: doom.Doom
  readonly frame: doom.Node
  readonly match: Match
  readonly under: doom.NodeId | null
  readonly keptOut: ReadonlySet<ScreenPart>
  readonly places: Places
  readonly lifted: readonly Lifted[]
}

function namesFrom({ now, film }: Match, keptOut: ReadonlySet<ScreenPart>) {
  const out = new Map([...keptOut].map((part) => [part.tree, saysOf(part)]))
  const reads = new Map(
    now.flatMap((part) => (part.thing.sort === "words" ? [] : [[part.tree, saysOf(part)] as const])),
  )
  const taken = new Set(film.map(({ held }) => held.name))
  const doubts = new Map(
    now.flatMap((part) => (isUnsure(part) && !keptOut.has(part) ? [[part.tree, saysOf(part)] as const] : [])),
  )
  const [doubted, away, read] = [new Map<string, string>(), new Map<string, string>(), new Map<string, string>()]
  const free = (name: string) => {
    let [own, count] = [name, 1]
    while (taken.has(own)) own = `${name} ${String((count += 1))}`
    taken.add(own)
    return own
  }
  const named = (tree: doom.TreeNode, source = tree): doom.TreeNode => {
    const name = free(tree.name ?? "Layer")
    if (isHidden(tree)) return { ...tree, name }
    for (const [from, to] of [
      [doubts, doubted],
      [out, away],
      [reads, read],
    ] as const) {
      const says = from.get(source)
      if (says !== undefined) to.set(name, says)
    }
    const props = out.has(source) ? { props: { ...tree.props, hidden: true } } : {}
    return { ...tree, name, ...props, ...(tree.children && { children: tree.children.map((each) => named(each)) }) }
  }
  return { named, doubted, away, read }
}

const isHidden = ({ props }: doom.TreeNode) => (props as Partial<doom.Props> | undefined)?.hidden === true

export function addedTo({ view, frame, match, under, keptOut, places, lifted }: Ask) {
  const { now, film, filmBy, above, both, isNew, ownOf } = match
  const { named, doubted, away, read } = namesFrom(match, keptOut)
  const inside = new Map<string, ScreenPart[]>()
  for (const each of now) inside.set(each.thing.up, [...(inside.get(each.thing.up) ?? []), each])
  const held = (part: ScreenPart) => inside.get(part.thing.key) ?? []
  const allHeld = (part: ScreenPart): ScreenPart[] => held(part).flatMap((each) => [each, ...allHeld(each)])
  const wraps = (part: ScreenPart) => allHeld(part).some((each) => !isNew(each))
  const treeOf = (part: ScreenPart, at: Spot): doom.TreeNode => {
    const given = part.tree.props as Partial<doom.Props>
    const props = { ...given, box: { ...given.box!, x: fine(at.x), y: fine(at.y) } }
    if (!wraps(part)) return { ...part.tree, props }
    const { clip: _clip, ...look } = props as Partial<doom.Props>
    return { type: "shape", name: part.thing.name, props: { ...look, geometry: { kind: "rect" } } }
  }
  const added: Added[] = []
  const leaves = new Set(lifted.map(({ own }) => own.held.key))
  for (const { over, own } of lifted) {
    const [base, id] = [view.nodes.get(over.held.key as doom.NodeId)!, own.held.key as doom.NodeId]
    const [holds, parent] = [base.type !== "shape", base.type === "shape" ? doom.parentOf(base)!.id : base.id]
    const stays = holds ? doom.childrenOf(view, base.id).filter((each) => !leaves.has(each.id)) : [base]
    const after = stays.at(-1)?.id ?? null
    const beside = added.find((each) => each.parent === parent && each.after === after)
    if (beside === undefined) added.push({ parent, after, lifted: [id], pieces: [] })
    else beside.lifted!.push(id)
  }
  const names: string[] = []

  const hidesIn = (part: ScreenPart) =>
    part.thing.sort !== "words"
      ? now.slice(now.indexOf(part) + 1).filter((each) => !isNew(each) && isOver(part.thing, each.thing))
      : []

  const place = (parts: readonly ScreenPart[], host?: { readonly own: Part; readonly fresh: ScreenPart }) => {
    const node = host === undefined ? frame : view.nodes.get(host.own.held.key as doom.NodeId)!
    const holds = node.type !== "shape"
    const parent = holds ? node.id : doom.parentOf(node)!.id
    const row = doom.childrenOf(view, parent).map(({ id }) => id)
    const lift = host === undefined ? { x: 0, y: 0 } : places.liftOf(host.own, holds)
    let last: doom.NodeId | null = !holds ? node.id : host === undefined ? under : null
    const put = (part: ScreenPart, after: doom.NodeId | null) => {
      const piece = named(treeOf(part, apart(part, lift)), part.tree)
      const beside = added.find((each) => each.parent === parent && each.after === after)
      if (beside === undefined) added.push({ parent, after, pieces: [piece] })
      else beside.pieces.push(piece)
      if (!keptOut.has(part) && !isHidden(piece)) names.push(piece.name!)
    }
    const beneath = (part: ScreenPart) => {
      const places = hidesIn(part).flatMap((each) => {
        const own = filmBy.get(ownOf(each) ?? "")
        return own === undefined ? [] : [own, ...above(own)].map(({ held }) => row.indexOf(held.key as doom.NodeId))
      })
      const lowest = Math.min(...places.filter((at) => at >= 0))
      const own = last === null ? -1 : row.indexOf(last)
      return lowest > own ? last : (row[lowest - 1] ?? null)
    }
    const lowestIn = (part: ScreenPart) => {
      const places = allHeld(part).map((each) => row.indexOf(ownOf(each)!))
      return Math.min(...places.filter((at) => at >= 0))
    }
    const holdsOwn = (part: ScreenPart) => allHeld(part).some((each) => ownOf(each) !== undefined)
    const walk = (own: readonly ScreenPart[]) => {
      for (const part of own) {
        const mine = ownOf(part)
        if (!isNew(part) && (mine !== undefined || !keptOut.has(part))) {
          if (mine !== undefined && row.includes(mine)) last = mine
          else if (mine === undefined && (part.thing.sort === "group" || holdsOwn(part))) walk(held(part))
        } else if (wraps(part)) {
          const lowest = lowestIn(part)
          if (part.thing.sort !== "group") put(part, lowest === Infinity ? beneath(part) : (row[lowest - 1] ?? null))
          walk(held(part))
        } else put(part, beneath(part))
      }
    }
    walk(parts)
  }
  place(inside.get("") ?? [])
  for (const own of film) {
    const fresh = both(own)?.fresh
    if (fresh !== undefined) place(held(fresh), { own, fresh })
  }
  return { added, names, doubted, away, read }
}

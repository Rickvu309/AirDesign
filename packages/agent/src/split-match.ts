import * as doom from "@airdesign/doom"

import type { SplitLayer } from "./split-groups.js"
import type { Split } from "./split-layers.js"
import { type Held, heldOf, partHeld, thingsIn } from "./split-like.js"
import { alike } from "./split-merge.js"
import { type Pair, pairsOf, type Thing } from "./split-pairs.js"

export type Spot = { readonly x: number; readonly y: number }
export type Screen = {
  readonly split: Split
  readonly at: Spot & { readonly scale: number }
  readonly tree: readonly doom.TreeNode[]
  readonly fills: doom.Props["fills"] | undefined
}
type FromScreen = { readonly tree: doom.TreeNode; readonly layer: SplitLayer; readonly ink: Spot }
export type Part = Spot & { readonly thing: Thing; readonly held: Held }
export type ScreenPart = Part & FromScreen
export type Both = { readonly old: ScreenPart; readonly fresh: ScreenPart }

const same = 0.5

export const fine = (value: number) => Math.round(value * 1_000) / 1_000
export const apart = (a: Spot, b: Spot | undefined): Spot => ({ x: a.x - (b?.x ?? 0), y: a.y - (b?.y ?? 0) })

const heldAll = (held: readonly Held[]): Held[] => held.flatMap((each) => [each, ...heldAll(each.in)])

function partsOf<More>(held: readonly Held[], wide: number, more: (key: string) => More): (Part & More)[] {
  const known = new Map(heldAll(held).map((each) => [each.key, each]))
  return thingsIn(held, wide).map((thing) => ({
    ...more(thing.key),
    thing,
    held: known.get(thing.key)!,
    x: thing.box.x * wide,
    y: thing.box.y * wide,
  }))
}

function screenParts({ split, tree, at }: Screen, wide: number): ScreenPart[] {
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

export const isUnsure = ({ layer }: ScreenPart) => layer.kind === "picture" && layer.unsure === true
export const saysOf = ({ thing, layer }: ScreenPart) => (layer.kind === "picture" ? (layer.text ?? "") : thing.text)

const byKey = <Each extends Part>(parts: readonly Each[]) => new Map(parts.map((each) => [each.thing.key, each]))

export function matchOf(
  view: doom.Doom,
  parts: readonly doom.Node[],
  [before, after]: readonly [Screen, Screen],
  wide: number,
) {
  const [was, now] = [screenParts(before, wide), screenParts(after, wide)]
  const film = partsOf(heldOf(view, parts), wide, () => ({}))
  const things = (each: readonly Part[]) => each.map(({ thing }) => thing)
  const [wasBy, nowBy, filmBy] = [byKey(was), byKey(now), byKey(film)]
  const nowOf = new Map(pairsOf(things(now), things(was)).map((pair) => [pair.was.key, pair.now.key]))
  const wasOf = new Map([...nowOf].map(([old, fresh]) => [fresh, old]))
  const filmed = filmPairs(film, was)
  const wasOfFilm = new Map(filmed.map((pair) => [pair.now.key, pair.was.key]))
  const filmOf = new Map(filmed.map((pair) => [pair.was.key, pair.now.key]))
  const both = (own: Part): Both | undefined => {
    const old = wasBy.get(wasOfFilm.get(own.thing.key) ?? "")
    const fresh = old && nowBy.get(nowOf.get(old.thing.key) ?? "")
    return old === undefined || fresh === undefined ? undefined : { old, fresh }
  }
  const above = (own: Part) => {
    const found: Part[] = []
    for (let at = filmBy.get(own.thing.up); at !== undefined; at = filmBy.get(at.thing.up)) found.push(at)
    return found
  }
  return {
    now,
    film,
    filmBy,
    both,
    above,
    holderOf: (own: Part) => {
      for (const at of above(own)) {
        const pair = both(at)
        if (pair !== undefined) return { own: at, ...pair }
      }
      return undefined
    },
    known: (own: Part) => wasOfFilm.has(own.thing.key),
    isNew: (part: ScreenPart) => !wasOf.has(part.thing.key),
    ownOf: (part: ScreenPart) => filmOf.get(wasOf.get(part.thing.key) ?? "") as doom.NodeId | undefined,
  }
}
export type Match = ReturnType<typeof matchOf>

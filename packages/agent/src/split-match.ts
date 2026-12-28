import * as doom from "@airdesign/doom"

import { isLeftOut, type SplitLayer } from "./split-groups.js"
import type { Split } from "./split-layers.js"
import { type Held, heldOf, partHeld, thingsIn } from "./split-like.js"
import { alike } from "./split-merge.js"
import { type Pair, pairsOf, type Thing } from "./split-pairs.js"
import { appWordsIn, insideOf, type Over } from "./split-phone.js"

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
export type Card = { readonly box: Over["box"]; readonly stays: boolean }
export type Both = { readonly old: ScreenPart; readonly fresh: ScreenPart }

const same = 0.5
const lines = 2
const isBlock = (a: Thing, b: Thing) => a.sort === "picture" && b.sort === "words" && a.box.h > lines * b.box.h

export const fine = (value: number) => Math.round(value * 1_000) / 1_000
export const apart = (a: Spot, b: Spot | undefined): Spot => ({ x: a.x - (b?.x ?? 0), y: a.y - (b?.y ?? 0) })

export const heldAll = (held: readonly Held[]): Held[] => held.flatMap((each) => [each, ...heldAll(each.in)])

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
  const parts = partsOf(partHeld(tree, split.layers, page.id), wide, (key) => {
    const layer = layers.get(key)!
    const ink = { x: at.x + layer.box.x * at.scale, y: at.y + layer.box.y * at.scale }
    return { tree: nodes.get(key)!, layer, ink }
  })
  return parts.map((part) => {
    const { layer, thing } = part
    if (layer.kind !== "picture" || layer.text === undefined) return part
    return { ...part, thing: { ...thing, reads: layer.text } }
  })
}

function untouched(film: readonly Part[], was: readonly Part[]): Map<Thing, Thing> {
  const found = new Map<Thing, Thing>()
  const free = new Set(was)
  const sizeOf = ({ held: { props } }: Part) => props.box && { ...props.box, x: 0, y: 0 }
  const near = (a: Part, b: Part) =>
    Math.abs(a.x - b.x) < same &&
    Math.abs(a.y - b.y) < same &&
    alike(sizeOf(a), sizeOf(b), same) &&
    a.thing.sort === b.thing.sort &&
    a.thing.text === b.thing.text &&
    alike(a.held.props.fills, b.held.props.fills, 0)
  const nameOf = ({ held: { name } }: Part) => name.replace(/ \d+$/u, "")
  const standing = (a: Part, b: Part) => {
    const [mine, its] = [a.held.props.box, b.held.props.box]
    if (mine === undefined || its === undefined || a.thing.sort !== b.thing.sort || nameOf(a) !== nameOf(b))
      return false
    const off = [a.x - b.x, a.x + mine.w - b.x - its.w, a.x + mine.w / 2 - b.x - its.w / 2]
    return off.some((each) => Math.abs(each) < same) && Math.abs(a.y + mine.h / 2 - b.y - its.h / 2) < its.h / 2
  }
  for (const fits of [near, standing])
    for (const one of film) {
      if (found.has(one.thing)) continue
      const other = [...free].find((each) => fits(one, each))
      if (other === undefined) continue
      found.set(one.thing, other.thing)
      free.delete(other)
    }
  return found
}

const picturesIn = ({ held }: Part) =>
  (held.props.fills ?? []).flatMap((fill) => (fill.kind === "image" ? [fill.asset as string] : []))

function filmPairs(film: readonly Part[], was: readonly Part[]): Pair[] {
  const things = (parts: readonly Part[]) => parts.map(({ thing }) => thing)
  const own = untouched(film, was)
  const known = [...own].map(([now, then]) => ({ now, was: then }))
  const cut = new Set(was.flatMap(picturesIn))
  const isLaidOn = (part: Part) => !own.has(part.thing) && picturesIn(part).some((asset) => !cut.has(asset))
  return pairsOf(things(film.filter((part) => !isLaidOn(part))), things(was), known)
}

export const isUnsure = ({ layer }: ScreenPart) => layer.kind === "picture" && layer.unsure === true
export const saysOf = ({ thing, layer }: ScreenPart) => (layer.kind === "picture" ? (layer.text ?? "") : thing.text)

const byKey = <Each extends Part>(parts: readonly Each[]) => new Map(parts.map((each) => [each.thing.key, each]))

export function matchOf(
  view: doom.Doom,
  parts: readonly doom.Node[],
  [before, after]: readonly [Screen, Screen],
  wide: number,
  aside: ReadonlySet<string>,
  card: Card | undefined,
) {
  const [was, now] = [screenParts(before, wide), screenParts(after, wide)]
  const film = partsOf(heldOf(view, parts), wide, () => ({})).filter(({ thing }) => !aside.has(thing.key))
  const things = (each: readonly Part[]) => each.map(({ thing }) => thing)
  const [wasBy, nowBy, filmBy] = [byKey(was), byKey(now), byKey(film)]
  const inCard = card === undefined ? [] : was.filter(({ layer }) => insideOf([layer], card).length > 0)
  const own = new Set(appWordsIn(inCard.map(({ layer }) => layer)))
  const isCarded = (part: ScreenPart) => inCard.includes(part) && !own.has(saysOf(part))
  const isLifted = (part: ScreenPart) => card?.stays === false && isCarded(part)
  const pairs = pairsOf(things(now), things(was)).filter(
    (pair) => !isLifted(wasBy.get(pair.was.key)!) && !isBlock(pair.now, pair.was) && !isBlock(pair.was, pair.now),
  )
  const nowOf = new Map(pairs.map((pair) => [pair.was.key, pair.now.key]))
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
  const leftOut = new Set<string>()
  for (const { layer, thing } of was) if (isLeftOut(layer) || leftOut.has(thing.up)) leftOut.add(thing.key)
  return {
    was,
    now,
    pairs,
    isLeftOut: (part: ScreenPart) => leftOut.has(part.thing.key),
    isCarded,
    isLifted,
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
    oldOf: (part: ScreenPart) => wasBy.get(wasOf.get(part.thing.key) ?? ""),
    filmFor: (part: ScreenPart) => filmBy.get(filmOf.get(part.thing.key) ?? ""),
    freshOf: (part: ScreenPart) => nowBy.get(nowOf.get(part.thing.key) ?? ""),
    isNew: (part: ScreenPart) => !wasOf.has(part.thing.key),
    ownOf: (part: ScreenPart) => filmOf.get(wasOf.get(part.thing.key) ?? "") as doom.NodeId | undefined,
  }
}
export type Match = ReturnType<typeof matchOf>

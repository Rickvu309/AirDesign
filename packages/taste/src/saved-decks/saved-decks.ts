import { readFileSync, readdirSync } from "node:fs"
import path from "node:path"
import { gunzipSync } from "node:zlib"
import * as doom from "@airdesign/doom"
import {
  BlockPropertyError,
  block,
  placementRules,
  rebuildOf,
  roomOfLayer,
  startRules,
  styles,
  variablesOf,
} from "../index.js"

const folder = path.join(import.meta.dirname, "fixtures")
export const measure = doom.measureWith({})
const newWords = "New words"
export const restyledTo = styles.find(({ id }) => id === "consulting")!

type Stored = { readonly format: string; readonly fold: unknown }
export type Saved = { readonly commit: string; readonly committed: string; readonly decks: readonly Stored[] }
export type Deck = { readonly theme: doom.Theme; readonly size: { readonly w: number; readonly h: number } }
export type Drawn = { readonly fold: doom.Doom; readonly root: doom.Node }

const sorted = (value: unknown): unknown =>
  Array.isArray(value)
    ? value.map(sorted)
    : typeof value === "object" && value !== null
      ? Object.fromEntries(
          Object.keys(value)
            .sort()
            .map((key) => [key, sorted((value as Readonly<Record<string, unknown>>)[key])]),
        )
      : value
export const canon = (value: unknown): string => JSON.stringify(sorted(value)) ?? "unset"

export const short = (value: unknown) => {
  const text = typeof value === "string" ? value : canon(value)
  return text.length > 120 ? `${text.slice(0, 117)}...` : text
}

let minted = 0
let edits = 0
const mint = () => doom.nodeId(`replayed:${String((minted += 1))}`)
const by = (): doom.LandBy => ({
  author: { kind: "person", id: "corpus" },
  once: `corpus-${String((edits += 1))}`,
  measure,
  starts: startRules,
  variables: variablesOf,
})

export function restyled(fold: doom.Doom, theme: doom.Theme): doom.Doom {
  const session = doom.intentSession(fold, {
    author: { kind: "person", id: "corpus" },
    once: `corpus-${String((edits += 1))}`,
    mint,
    placement: placementRules,
    starts: startRules,
    measure,
  })
  const stepped = session.step({ op: "variables", theme }, false).next()
  if (!stepped.done || doom.isRefusal(stepped.value)) throw new Error(canon(stepped))
  const switched = session.finish()
  if (doom.isRefusal(switched)) throw new Error(canon(switched))
  return switched.after
}

export function rebuilt(fold: doom.Doom, root: doom.Node, change: object): doom.Doom | string {
  const { theme, size, values } = doom.deckOf(fold)
  const room = roomOfLayer(root)
  const { base, next } = rebuildOf(doom.propOf(root, "origin")!, change, { theme, size, values, room })
  const compiled = doom.intentWrites(fold, [{ op: "rebuild", target: root.id, base, next }], {
    mint,
    placement: placementRules,
    starts: startRules,
    measure,
  })
  if (doom.isRefusal(compiled)) return canon(compiled)
  const landing = doom.land(fold, compiled.writes, by())
  return doom.isRefusal(landing) ? canon(landing) : landing.after
}

export function placedFresh(name: string, props: object, deck: Deck, room: Readonly<Record<"w" | "h", number>>) {
  try {
    const fold = doom.doomFromTree({
      ...deck,
      slides: [{ name, children: [block(name, props, { ...deck, room })] }],
    }).doom
    return { fold, root: doom.childrenOf(fold, doom.slidesOf(fold)[0]!.id)[0]! }
  } catch (error) {
    if (error instanceof BlockPropertyError) return error.message
    throw error
  }
}

const nameOf = (node: doom.Node) => doom.propOf(node, "name") ?? node.type

export type Layer = { readonly path: string; readonly node: doom.Node }

export function layersOf({ fold, root }: Drawn, at = ""): readonly Layer[] {
  const here = at === "" ? nameOf(root) : at
  const kids = doom.childrenOf(fold, root.id)
  const names = kids.map(nameOf)
  return [
    { path: here, node: root },
    ...kids.flatMap((kid, index) => {
      const name = names[index]!
      const segment = names.indexOf(name) === names.lastIndexOf(name) ? name : `${name}[${String(index)}]`
      return layersOf({ fold, root: kid }, `${here}/${segment}`)
    }),
  ]
}

export function matched(left: Drawn, right: Drawn): ReadonlyMap<doom.NodeId, doom.Node> {
  const out = new Map<doom.NodeId, doom.Node>()
  const walk = (a: doom.Node, b: doom.Node) => {
    out.set(a.id, b)
    const leftKids = doom.childrenOf(left.fold, a.id)
    const rightKids = doom.childrenOf(right.fold, b.id)
    if (
      leftKids.length === rightKids.length &&
      leftKids.every((kid, index) => nameOf(kid) === nameOf(rightKids[index]!))
    )
      leftKids.forEach((kid, index) => walk(kid, rightKids[index]!))
  }
  walk(left.root, right.root)
  return out
}

export function propsOf(fold: doom.Doom, node: doom.Node): Readonly<Record<string, unknown>> {
  const { id: _id, rev: _rev, parent: _parent, ...props } = node as doom.Node & { readonly parent?: unknown }
  const geometry = doom.propOf(node, "geometry")
  const named = (end: doom.End) =>
    "node" in end ? { ...end, node: doom.propOf(fold.nodes.get(end.node), "name") ?? end.node } : end
  return geometry?.kind === "line"
    ? { ...props, geometry: { ...geometry, start: named(geometry.start), end: named(geometry.end) } }
    : props
}

export const plain = (words: string) => words.replace(/\s+/gu, " ").trim()
export const charsOf = (node: doom.Node | undefined) => doom.propOf(node, "text")?.chars

export const shownWords = (drawn: Drawn) =>
  layersOf(drawn).flatMap(({ node }) => {
    const chars = charsOf(node)
    return chars === undefined ? [] : [plain(chars)]
  })

export const unpunctuated = (words: string) => plain(words.replace(/[?.!:]$/u, ""))

export const shows = (drawn: Drawn, words: string) =>
  shownWords(drawn).some((shown) => shown.includes(unpunctuated(words)))

export const sameDrawing = (saved: Drawn, fresh: Drawn) =>
  canon(layersOf(saved).map(({ path, node }) => [path, propsOf(saved.fold, node)])) ===
  canon(layersOf(fresh).map(({ path, node }) => [path, propsOf(fresh.fold, node)]))

type Leaf = { readonly path: readonly (string | number)[]; readonly words: string }

export function leavesOf(value: unknown, at: readonly (string | number)[] = []): readonly Leaf[] {
  if (typeof value === "string") return value.trim() === "" ? [] : [{ path: at, words: value }]
  if (Array.isArray(value)) return value.flatMap((each, index) => leavesOf(each, [...at, index]))
  if (typeof value === "object" && value !== null)
    return Object.entries(value).flatMap(([key, each]) => leavesOf(each, [...at, key]))
  return []
}

export function withLeaf(value: unknown, [head, ...rest]: readonly (string | number)[], words: string): unknown {
  if (head === undefined) return words
  if (Array.isArray(value)) return value.map((each, index) => (index === head ? withLeaf(each, rest, words) : each))
  const record = value as Readonly<Record<string, unknown>>
  return { ...record, [head]: withLeaf(record[head], rest, words) }
}

export type Feed = { readonly path: readonly (string | number)[]; readonly words: string; readonly layer: Layer }
export type Skip = { readonly path: readonly (string | number)[]; readonly why: string }

export function textFeeds(
  saved: Drawn,
  props: object,
): { readonly feeds: readonly Feed[]; readonly skips: readonly Skip[] } {
  const leaves = leavesOf(props)
  const layers = layersOf(saved).filter(({ node }) => charsOf(node) !== undefined)
  const sorted = leaves.map((leaf): Feed | Skip => {
    if (leaves.some((other) => other !== leaf && other.words === leaf.words))
      return { path: leaf.path, why: "another prop has the same words" }
    const holding = layers.filter(({ node }) => plain(charsOf(node)!).includes(plain(leaf.words)))
    if (holding.length === 0) return { path: leaf.path, why: "no text layer shows its words" }
    if (holding.length > 1) return { path: leaf.path, why: "more than one text layer shows its words" }
    return { ...leaf, layer: holding[0]! }
  })
  return {
    feeds: sorted.filter((each): each is Feed => "layer" in each),
    skips: sorted.filter((each): each is Skip => "why" in each),
  }
}

type StoredFold = {
  readonly nodes: Readonly<Record<string, { readonly parent?: { readonly id: string } }>>
  readonly revs: Readonly<Record<string, unknown>>
}

export function slideOnly(stored: unknown, slide: doom.NodeId): doom.Doom {
  const fold = stored as StoredFold
  const parentOf = (id: string) => fold.nodes[id]?.parent?.id
  const chain = (id: string): readonly string[] => {
    const up = parentOf(id)
    return up === undefined ? [id] : [id, ...chain(up)]
  }
  const above = new Set(chain(slide))
  const kept = (id: string) => above.has(id) || chain(id).includes(slide)
  const only = (record: Readonly<Record<string, unknown>>) =>
    Object.fromEntries(Object.entries(record).filter(([id]) => kept(id)))
  return doom.readFold({ ...fold, nodes: only(fold.nodes), revs: only(fold.revs) })!
}

export const stamp = (file: string) => file.replace(/\.json\.gz$/u, "")

export function savedDecks(): readonly { readonly file: string; readonly saved: Saved }[] {
  return readdirSync(folder)
    .filter((file) => file.endsWith(".json.gz"))
    .sort()
    .map((file) => ({ file, saved: JSON.parse(gunzipSync(readFileSync(path.join(folder, file))).toString("utf8")) }))
}

export const wordsFor = (old: string) => `${newWords}${/[?.!:]$/u.exec(old.trim())?.[0] ?? ""}`

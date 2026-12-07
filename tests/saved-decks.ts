import { readFileSync, readdirSync } from "node:fs"
import path from "node:path"
import { gunzipSync } from "node:zlib"
import * as doom from "@airdesign/doom"
import { BlockPropertyError, block, placementRules, rebuildOf, startRules, styles, variablesOf } from "@airdesign/taste"

const folder = path.join(import.meta.dirname, "fixtures/saved-decks")
export const measure = doom.measureWith({})
const newWords = "New words"
export const restyledTo = styles.find(({ id }) => id === "consulting")!

type Stored = { readonly format: string; readonly fold: unknown }
export type Saved = { readonly commit: string; readonly committed: string; readonly decks: readonly Stored[] }
export type Deck = { readonly theme: doom.Theme; readonly size: { readonly w: number; readonly h: number } }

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
export const canon = (value: unknown): string => JSON.stringify(sorted(value)) ?? "nothing"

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

function landed(fold: doom.Doom, writes: readonly doom.Write[]): doom.Doom {
  const landing = doom.land(fold, writes, by())
  if (doom.isRefusal(landing)) throw new Error(canon(landing))
  return landing.after
}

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

export function rebuilt(fold: doom.Doom, root: doom.Node, change: object): doom.Doom {
  const { theme, size } = doom.deckOf(fold)
  const { w, h } = doom.propOf(root, "box")!
  const { base, next } = rebuildOf(doom.propOf(root, "origin")!, change, { theme, size, room: { w, h } })
  const compiled = doom.intentWrites(fold, [{ op: "rebuild", target: root.id, base, next }], {
    mint,
    placement: placementRules,
    starts: startRules,
    measure,
  })
  if (doom.isRefusal(compiled)) throw new Error(canon(compiled))
  return landed(fold, compiled.writes)
}

export type Drawn = { readonly fold: doom.Doom; readonly root: doom.Node }

export function placedFresh(
  name: string,
  props: object,
  deck: Deck,
  room: { readonly w: number; readonly h: number },
): Drawn {
  const fold = doom.doomFromTree({
    ...deck,
    slides: [{ name, children: [block(name, props, { ...deck, room })] }],
  }).doom
  return { fold, root: doom.childrenOf(fold, doom.slidesOf(fold)[0]!.id)[0]! }
}

function treeOf(fold: doom.Doom, node: doom.Node): unknown {
  const { id: _id, rev: _rev, parent: _parent, ...props } = node as doom.Node & { readonly parent?: unknown }
  const geometry = doom.propOf(node, "geometry")
  const named = (end: doom.End) =>
    "node" in end ? { ...end, node: doom.propOf(fold.nodes.get(end.node), "name") ?? end.node } : end
  return {
    ...props,
    ...(geometry?.kind === "line"
      ? { geometry: { ...geometry, start: named(geometry.start), end: named(geometry.end) } }
      : {}),
    children: doom.childrenOf(fold, node.id).map((child) => treeOf(fold, child)),
  }
}

type Pair = { readonly path: string; readonly left: doom.Node; readonly right: doom.Node }

function pairs(left: Drawn, right: Drawn, a = left.root, b = right.root, at = ""): readonly Pair[] {
  const here = `${at}/${doom.propOf(a, "name") ?? a.type}`
  const leftKids = doom.childrenOf(left.fold, a.id)
  const rightKids = doom.childrenOf(right.fold, b.id)
  const same =
    leftKids.length === rightKids.length &&
    leftKids.every((kid, index) => doom.propOf(kid, "name") === doom.propOf(rightKids[index]!, "name"))
  return [
    { path: here, left: a, right: b },
    ...(same ? leftKids.flatMap((kid, index) => pairs(left, right, kid, rightKids[index]!, here)) : []),
  ]
}

const layersOf = (fold: doom.Doom, node: doom.Node): readonly doom.Node[] => [
  node,
  ...doom.childrenOf(fold, node.id).flatMap((child) => layersOf(fold, child)),
]
const plain = (words: string) => words.replace(/\s+/gu, " ").trim()
const charsOf = (node: doom.Node | undefined) => doom.propOf(node, "text")?.chars
export const shownWords = (fold: doom.Doom, top: doom.Node) =>
  layersOf(fold, top)
    .flatMap((each) => charsOf(each) ?? [])
    .map(plain)

type Leaf = { readonly path: readonly (string | number)[]; readonly words: string }

function leavesOf(value: unknown, at: readonly (string | number)[] = []): readonly Leaf[] {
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

type Feed = { readonly leaf: Leaf; readonly drawnToday: boolean; readonly drift: string }

export function textFeeds(saved: Drawn, today: Drawn, props: object): readonly Feed[] {
  const leaves = leavesOf(props)
  const layers = layersOf(saved.fold, saved.root).filter((each) => charsOf(each) !== undefined)
  const todays = new Map(pairs(saved, today).map(({ left, right }) => [left.id, right]))
  const feeds = leaves.flatMap((leaf) => {
    if (leaves.some((other) => other !== leaf && other.words === leaf.words)) return []
    const holding = layers.filter((each) => plain(charsOf(each)!).includes(plain(leaf.words)))
    if (holding.length !== 1) return []
    const layer = holding[0]!
    const twin = todays.get(layer.id)
    const then = (doom.propOf(layer, "text") ?? {}) as Readonly<Record<string, unknown>>
    const now = (doom.propOf(twin, "text") ?? {}) as Readonly<Record<string, unknown>>
    const drift = [...new Set([...Object.keys(then), ...Object.keys(now)])]
      .filter((field) => canon(then[field]) !== canon(now[field]))
      .map((field) => `text.${field} saved ${short(then[field])}, today ${short(now[field])}`)
      .join("; ")
    return [{ leaf, drawnToday: drift === "", drift }]
  })
  return [...feeds.filter((each) => !each.drawnToday), ...feeds.filter((each) => each.drawnToday)]
}

const short = (value: unknown) => {
  const text = canon(value)
  return text.length > 160 ? `${text.slice(0, 157)}...` : text
}

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

function fieldsApart(at: string, mine: unknown, theirs: unknown, other: string): readonly string[] {
  if (!isRecord(mine) || !isRecord(theirs)) return [`${at} is ${short(mine)}, ${other} has ${short(theirs)}`]
  return [...new Set([...Object.keys(mine), ...Object.keys(theirs)])]
    .sort()
    .filter((key) => canon(mine[key]) !== canon(theirs[key]))
    .flatMap((key) => fieldsApart(`${at}.${key}`, mine[key], theirs[key], other))
}

export function differences(left: Drawn, right: Drawn, other: string): readonly string[] {
  return pairs(left, right).flatMap(({ path, left: a, right: b }) => {
    const { children: leftKids, ...mine } = treeOf(left.fold, a) as Readonly<Record<string, unknown>>
    const { children: rightKids, ...theirs } = treeOf(right.fold, b) as Readonly<Record<string, unknown>>
    const names = [...new Set([...Object.keys(mine), ...Object.keys(theirs)])].sort()
    const props = names
      .filter((name) => canon(mine[name]) !== canon(theirs[name]))
      .flatMap((name) => fieldsApart(`${path} ${name}`, mine[name], theirs[name], other))
    const kids = (list: unknown) => (list as readonly { readonly name?: string }[]).map(({ name }) => name)
    return canon(kids(leftKids)) === canon(kids(rightKids))
      ? props
      : [...props, `${path} holds ${short(kids(leftKids))}, ${other} holds ${short(kids(rightKids))}`]
  })
}

export function oldFills(drawn: Drawn, fresh: Drawn, before: doom.Doom) {
  return pairs(drawn, fresh).flatMap(({ path, left, right }) => {
    const kept = canon(doom.propOf(left, "fills"))
    const today = canon(doom.propOf(right, "fills"))
    const was = before.nodes.get(left.id)
    return kept !== today && was !== undefined && kept === canon(doom.propOf(was, "fills"))
      ? [{ path, kept, today }]
      : []
  })
}

export function apart(
  expected: readonly string[],
  shown: readonly string[],
): readonly [readonly string[], readonly string[]] {
  const left = [...shown]
  const missing = expected.filter((words) => {
    const at = left.indexOf(words)
    if (at === -1) return true
    left.splice(at, 1)
    return false
  })
  return [missing, left]
}

export function drawnOrRefused<T>(draw: () => T): T | string {
  try {
    return draw()
  } catch (error) {
    if (error instanceof BlockPropertyError) return error.message
    throw error
  }
}

export function once<T>(make: () => T): () => T {
  let made: { readonly value: T } | undefined
  return () => (made ??= { value: make() }).value
}

const withoutIds = (nodes: readonly doom.Resolved[]): readonly unknown[] =>
  nodes.map(({ id: _id, children, ...painted }) => ({ ...painted, children: withoutIds(children) }))

export const paintOf = ({ fold, root }: Drawn) => withoutIds(doom.resolveSlide(fold, doom.parentOf(root)!.id, measure))

export const stamp = (file: string) => file.replace(/\.json\.gz$/u, "")

export function savedDecks(): readonly { readonly file: string; readonly saved: Saved }[] {
  return readdirSync(folder)
    .filter((file) => file.endsWith(".json.gz"))
    .sort()
    .map((file) => ({ file, saved: JSON.parse(gunzipSync(readFileSync(path.join(folder, file))).toString("utf8")) }))
}

export const wordsFor = (old: string) => `${newWords}${/[?.!:]$/u.exec(old.trim())?.[0] ?? ""}`

import {
  type Doom,
  type Node,
  type NodeId,
  type Props,
  type TreeNode,
  childrenOf,
  deckOf,
  descendantsOf,
  handOf,
  parentOf,
  propOf,
} from "@airdesign/doom"

import { drawnAt, roomOfLayer } from "./catalog/index.js"
import { BuildBudgetError, CallBudgetError } from "./tree/index.js"

export type StaleNumber = {
  readonly node: NodeId
  readonly code: "stale-number"
  readonly block: NodeId
  readonly kept: string
  readonly data: string
  readonly change?: { readonly path: string; readonly value: number }
}

type Origin = Props["origin"]
type Reading = { readonly value: number; readonly step: number }
type Figure = { readonly readings: readonly Reading[]; readonly percent: boolean }

const scales: Readonly<Record<string, number>> = { k: 1e3, K: 1e3, M: 1e6, B: 1e9, bn: 1e9, tn: 1e12 }
const figure = /([-+−]?)(\d[\d.,]*\d|\d)(?:\s?(bn|tn|[kKMB])(?![\p{L}]))?(\s?%)?/gu

function readings(digits: string): readonly { readonly value: number; readonly places: number }[] {
  if (!digits.includes(",") && !digits.includes(".")) return [{ value: Number(digits), places: 0 }]
  const read = (group: string, point: string) => {
    const [whole = "", part, ...rest] = digits.split(point)
    if (rest.length > 0) return []
    const groups = whole.split(group)
    if (groups.slice(1).some((each) => each.length !== 3) || (groups.length > 1 && groups[0]!.length > 3)) return []
    if (part !== undefined && (part === "" || part.includes(group))) return []
    return [{ value: Number(`${groups.join("")}.${part ?? "0"}`), places: part?.length ?? 0 }]
  }
  return [...read(",", "."), ...read(".", ",")].filter(({ value }) => Number.isFinite(value))
}

const figuresRead = 64

function figuresIn(words: string): readonly Figure[] {
  const out: Figure[] = []
  for (const found of words.matchAll(figure)) {
    if (out.length >= figuresRead) break
    const [whole, sign, digits, scale, percent] = found
    const by = scale === undefined ? 1 : scales[scale]!
    const bracketed = sign === "" && words[found.index - 1] === "(" && words[found.index + whole.length] === ")"
    const signs = sign === "-" || sign === "−" ? [-1] : bracketed ? [-1, 1] : [1]
    const read = readings(digits!)
    if (read.length === 0) continue
    const scaled = (times: number) =>
      signs.flatMap((signed) =>
        read.map(({ value, places }) => ({ value: signed * value * times, step: 10 ** -places * times })),
      )
    out.push({ readings: by === 1 ? scaled(1) : [...scaled(by), ...scaled(1)], percent: percent !== undefined })
  }
  return out
}

const near = (a: Reading, b: Reading) => Math.abs(a.value - b.value) <= (Math.max(a.step, b.step) / 2) * (1 + 1e-9)

function sameFigure(one: Figure, two: Figure): boolean {
  const [percent, share] = one.percent ? [one, two] : [two, one]
  const shares =
    one.percent === two.percent
      ? share.readings
      : [
          ...share.readings,
          ...share.readings.flatMap(({ value, step }) => (step < 1 ? [{ value: value * 100, step: step * 100 }] : [])),
        ]
  return percent.readings.some((a) => shares.some((b) => near(a, b)))
}

const unmatched = (from: readonly Figure[], against: readonly Figure[]) =>
  from.filter((each) => !against.some((other) => sameFigure(each, other)))

export function printsOtherNumber(kept: string, data: string): boolean {
  const [typed, drawn] = [figuresIn(kept), figuresIn(data)]
  return unmatched(drawn, typed).length > 0 && unmatched(typed, drawn).length > 0
}

const named = (words: string) => /\p{L}/u.test(words.replace(figure, "").replace(/\p{Sc}/gu, ""))

const plain = (words: string) => words.replace(/[*_`]/gu, "").replace(/\s+/gu, " ").trim()

function wordsIn(value: unknown, out: Set<string>): Set<string> {
  if (typeof value === "string" && named(value)) out.add(plain(value))
  else if (Array.isArray(value)) for (const each of value) wordsIn(each, out)
  else if (typeof value === "object" && value !== null) for (const each of Object.values(value)) wordsIn(each, out)
  return out
}

const charsOf = (node: TreeNode | undefined): string | undefined =>
  (node?.props as { readonly text?: { readonly chars: string } } | undefined)?.text?.chars

type Look = ReturnType<typeof deckOf>
type Room = ReturnType<typeof roomOfLayer>
type Change = StaleNumber["change"]
type Drawn = {
  readonly look: Look
  readonly w?: number
  readonly h?: number
  readonly tree: TreeNode | undefined
  readonly changes: Map<string, Change | null>
}
const drawings = new WeakMap<object, Drawn>()

export const drawsPerCheck = 8

type Check = { draws: number; readonly unchecked: Set<NodeId>; readonly undrawn: Set<NodeId> }

function draw(check: Check, origin: Origin, look: Look, room: Room): TreeNode | undefined | "spent" | "undrawn" {
  if (check.draws >= drawsPerCheck) return "spent"
  check.draws += 1
  try {
    return drawnAt(origin, look, room).tree
  } catch (error) {
    if (error instanceof CallBudgetError) return "spent"
    return error instanceof BuildBudgetError ? "undrawn" : undefined
  }
}

function drawingOf(check: Check, doom: Doom, root: Node, origin: Origin): Drawn | "spent" | "undrawn" {
  const look = deckOf(doom)
  const room = roomOfLayer(root)
  const held = drawings.get(origin)
  if (
    held !== undefined &&
    held.w === room.w &&
    held.h === room.h &&
    held.look.theme === look.theme &&
    held.look.size === look.size &&
    held.look.values === look.values
  )
    return held
  const tree = draw(check, origin, look, room)
  if (tree === "spent" || tree === "undrawn") return tree
  const made = { look, ...room, tree, changes: new Map<string, Change | null>() }
  drawings.set(origin, made)
  return made
}

function namesFrom(doom: Doom, root: NodeId, node: Node): readonly string[] | undefined {
  const names: string[] = []
  for (let at: Node | undefined = node; at !== undefined && at.id !== root;) {
    const name = propOf(at, "name")
    if (name === undefined) return undefined
    names.unshift(name)
    const up: NodeId | undefined = parentOf(at)?.id
    at = up === undefined ? undefined : doom.nodes.get(up)
  }
  return names
}

const layersIn = (node: TreeNode): readonly TreeNode[] =>
  (node.children ?? []).flatMap((child) => [child, ...layersIn(child)])

const sameNames = (one: readonly string[], two: readonly string[]) =>
  one.length === two.length && one.every((name, at) => name === two[at])

function drawnBy(tree: TreeNode | undefined, names: readonly string[]): TreeNode | undefined {
  let at = tree
  for (const name of names) at = at?.children?.find((child) => child.name === name)
  if (at !== undefined || tree === undefined) return at
  const layers = layersIn(tree)
  const older = layers.filter((layer) => layer.was?.some((place) => sameNames(place, names)) === true)
  const named = layers.filter((layer) => layer.name === names.at(-1))
  return older.length === 1 ? older[0] : named.length === 1 ? named[0] : undefined
}

type Leaf = { readonly path: string; readonly key: readonly (string | number)[]; readonly value: number }

function numbersIn(value: unknown, path: string, key: readonly (string | number)[], out: Leaf[]): Leaf[] {
  if (typeof value === "number") out.push({ path, key, value })
  else if (Array.isArray(value))
    value.forEach((each, at) => numbersIn(each, `${path}[${String(at)}]`, [...key, at], out))
  else if (typeof value === "object" && value !== null)
    for (const [name, each] of Object.entries(value))
      numbersIn(each, path === "" ? name : `${path}.${name}`, [...key, name], out)
  return out
}

function withLeaf(value: unknown, key: readonly (string | number)[], to: number): unknown {
  if (key.length === 0) return to
  const [first, ...rest] = key
  if (Array.isArray(value)) return value.map((each, at) => (at === first ? withLeaf(each, rest, to) : each))
  const held = value as Readonly<Record<string, unknown>>
  return { ...held, [first!]: withLeaf(held[first!], rest, to) }
}

const apart = (value: number, from: number) => Math.abs(value - from) / Math.max(Math.abs(from), Number.MIN_VALUE)

function searched(
  check: Check,
  doom: Doom,
  root: Node,
  origin: Origin,
  names: readonly string[],
  kept: string,
  data: string,
): Change | "spent" {
  const [typed, drawn] = [figuresIn(kept), figuresIn(data)]
  const was = unmatched(drawn, typed)
  const now = unmatched(typed, drawn)
  if (was.length !== 1 || now.length !== 1) return undefined
  const leaves = numbersIn(origin.props, "", [], []).filter(({ value }) =>
    sameFigure(was[0]!, { readings: [{ value, step: 0 }], percent: false }),
  )
  if (leaves.length !== 1) return undefined
  const leaf = leaves[0]!
  const value = now[0]!.readings
    .flatMap((reading) => [reading.value, reading.value / 100, reading.value / 1e3, reading.value / 1e6])
    .reduce((best, each) => (apart(each, leaf.value) < apart(best, leaf.value) ? each : best))
  const props = withLeaf(origin.props, leaf.key, value) as Origin["props"]
  const tree = draw(check, { ...origin, props }, deckOf(doom), roomOfLayer(root))
  if (tree === "spent") return "spent"
  if (tree === "undrawn") return undefined
  const words = charsOf(drawnBy(tree, names))
  if (words === undefined || printsOtherNumber(kept, words) || unmatched(typed, figuresIn(words)).length > 0)
    return undefined
  return { path: leaf.path, value }
}

function changeFor(
  check: Check,
  doom: Doom,
  root: Node,
  origin: Origin,
  drawn: Drawn,
  names: readonly string[],
  kept: string,
  data: string,
): Change {
  const key = `${names.join("\n")}\n${kept}`
  const held = drawn.changes.get(key)
  if (held !== undefined) return held ?? undefined
  const found = searched(check, doom, root, origin, names, kept, data)
  if (found === "spent") return undefined
  drawn.changes.set(key, found ?? null)
  return found
}

type Found = {
  readonly node: Node
  readonly root: Node
  readonly origin: Origin
  readonly drawn: Drawn
  readonly names: readonly string[]
  readonly kept: string
  readonly data: string
}

function staleIn(check: Check, slide: NodeId, doom: Doom, root: Node, origin: Origin): readonly Found[] {
  const marked = descendantsOf(doom, root.id).filter(
    (node) =>
      handOf(node)["text.chars"] === true &&
      propOf(node, "hidden") !== true &&
      figuresIn(propOf(node, "text")?.chars ?? "").length > 0,
  )
  if (marked.length === 0) return []
  const drawn = drawingOf(check, doom, root, origin)
  if (drawn === "spent") {
    check.unchecked.add(slide)
    return []
  }
  if (drawn === "undrawn") {
    check.undrawn.add(root.id)
    return []
  }
  if (drawn.tree === undefined) return []
  const own = wordsIn(origin.props, new Set())
  return marked.flatMap((node) => {
    const names = namesFrom(doom, root.id, node)
    const data = names === undefined ? undefined : charsOf(drawnBy(drawn.tree, names))
    const kept = propOf(node, "text")?.chars
    if (names === undefined || data === undefined || kept === undefined || own.has(plain(data))) return []
    return printsOtherNumber(kept, data) ? [{ node, root, origin, drawn, names, kept, data }] : []
  })
}

export type StaleNumbers = {
  readonly found: readonly StaleNumber[]
  readonly unchecked: readonly NodeId[]
  readonly undrawn: readonly NodeId[]
}

export function staleNumbers(doom: Doom, slides: readonly NodeId[]): StaleNumbers {
  const check: Check = { draws: 0, unchecked: new Set(), undrawn: new Set() }
  const found: Found[] = []
  const walk = (slide: NodeId, id: NodeId) => {
    for (const child of childrenOf(doom, id)) {
      const origin = propOf(child, "origin")
      if (origin === undefined) walk(slide, child.id)
      else if (!origin.block.startsWith("deck/")) found.push(...staleIn(check, slide, doom, child, origin))
    }
  }
  for (const slide of slides) walk(slide, slide)
  return {
    found: found.map(({ node, root, origin, drawn, names, kept, data }) => {
      const change = changeFor(check, doom, root, origin, drawn, names, kept, data)
      return {
        node: node.id,
        code: "stale-number" as const,
        block: root.id,
        kept: plain(kept),
        data: plain(data),
        ...(change === undefined ? {} : { change }),
      }
    }),
    unchecked: [...check.unchecked],
    undrawn: [...check.undrawn],
  }
}

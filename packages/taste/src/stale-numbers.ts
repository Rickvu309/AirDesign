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

export function figuresIn(words: string): readonly Figure[] {
  return [...words.matchAll(figure)].flatMap((found) => {
    const [whole, sign, digits, scale, percent] = found
    const by = scale === undefined ? 1 : scales[scale]!
    const bracketed = sign === "" && words[found.index - 1] === "(" && words[found.index + whole.length] === ")"
    const signs = sign === "-" || sign === "−" ? [-1] : bracketed ? [-1, 1] : [1]
    const read = readings(digits!)
    if (read.length === 0) return []
    const scaled = (times: number) =>
      signs.flatMap((signed) =>
        read.map(({ value, places }) => ({ value: signed * value * times, step: 10 ** -places * times })),
      )
    return [{ readings: by === 1 ? scaled(1) : [...scaled(by), ...scaled(1)], percent: percent !== undefined }]
  })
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
type Drawn = { readonly look: Look; readonly w?: number; readonly h?: number; readonly tree: TreeNode | undefined }
const drawings = new WeakMap<object, Drawn>()

function drawingOf(doom: Doom, root: Node, origin: Origin): TreeNode | undefined {
  const look = deckOf(doom)
  const room = roomOfLayer(root)
  const held = drawings.get(origin)
  const same =
    held !== undefined &&
    held.w === room.w &&
    held.h === room.h &&
    held.look.theme === look.theme &&
    held.look.size === look.size &&
    held.look.values === look.values
  if (same) return held.tree
  let tree: TreeNode | undefined
  try {
    tree = drawnAt(origin, look, room).tree
  } catch {
    tree = undefined
  }
  drawings.set(origin, { look, ...room, tree })
  return tree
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

function drawnBy(tree: TreeNode | undefined, names: readonly string[]): TreeNode | undefined {
  let at = tree
  for (const name of names) at = at?.children?.find((child) => child.name === name)
  return at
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

const triesAt = 12

function changeFor(
  doom: Doom,
  root: Node,
  origin: Origin,
  names: readonly string[],
  kept: string,
  data: string,
): StaleNumber["change"] {
  const [typed, drawn] = [figuresIn(kept), figuresIn(data)]
  const was = unmatched(drawn, typed)
  const now = unmatched(typed, drawn)
  if (was.length !== 1 || now.length !== 1) return undefined
  const wanted = now[0]!
  const leaves = numbersIn(origin.props, "", [], []).filter(({ value }) =>
    sameFigure(was[0]!, { readings: [{ value, step: 0 }], percent: false }),
  )
  const values = [...new Set(wanted.readings.flatMap(({ value }) => [value, value / 100, value / 1e3, value / 1e6]))]
  let tries = 0
  for (const leaf of leaves)
    for (const value of values) {
      if ((tries += 1) > triesAt) return undefined
      const props = withLeaf(origin.props, leaf.key, value) as Origin["props"]
      let words: string | undefined
      try {
        words = charsOf(drawnBy(drawnAt({ ...origin, props }, deckOf(doom), roomOfLayer(root)).tree, names))
      } catch {
        words = undefined
      }
      if (words !== undefined && !printsOtherNumber(kept, words) && unmatched(typed, figuresIn(words)).length === 0)
        return { path: leaf.path, value }
    }
  return undefined
}

function staleIn(doom: Doom, root: Node, origin: Origin): readonly StaleNumber[] {
  const marked = descendantsOf(doom, root.id).filter(
    (node) => handOf(node)["text.chars"] === true && propOf(node, "hidden") !== true,
  )
  if (marked.length === 0) return []
  const tree = drawingOf(doom, root, origin)
  if (tree === undefined) return []
  const own = wordsIn(origin.props, new Set())
  return marked.flatMap((node) => {
    const names = namesFrom(doom, root.id, node)
    const data = names === undefined ? undefined : charsOf(drawnBy(tree, names))
    const kept = propOf(node, "text")?.chars
    if (names === undefined || data === undefined || kept === undefined || own.has(plain(data))) return []
    if (!printsOtherNumber(kept, data)) return []
    const change = changeFor(doom, root, origin, names, kept, data)
    return [
      {
        node: node.id,
        code: "stale-number" as const,
        block: root.id,
        kept: plain(kept),
        data: plain(data),
        ...(change === undefined ? {} : { change }),
      },
    ]
  })
}

export function staleNumbers(doom: Doom, slides: readonly NodeId[]): readonly StaleNumber[] {
  const found: StaleNumber[] = []
  const walk = (id: NodeId) => {
    for (const child of childrenOf(doom, id)) {
      const origin = propOf(child, "origin")
      if (origin === undefined) walk(child.id)
      else if (!origin.block.startsWith("deck/")) found.push(...staleIn(doom, child, origin))
    }
  }
  slides.forEach(walk)
  return found
}

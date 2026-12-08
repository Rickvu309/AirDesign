import fc from "fast-check"
import { describe, expect, it } from "vitest"

import { type Definition, deckParts, expand, isInstanceFault, type Layer } from "../index.js"
import type { TreeNode } from "../history/index.js"
import { type Doom, type NodeId, type Write, applyEdit, isRefusal, rev } from "../index.js"
import { agentDeck, applyDefining, compiled, minter } from "../testing/index.js"
import { ids } from "../testing/sample-deck.js"

type Raw = Readonly<Record<string, unknown>>

const entry = "deck/p@1"
const box = (w: number, h: number) => ({ x: 0, y: 0, w, h, rotation: 0, flipH: false, flipV: false })
const text = (chars: unknown) => ({ chars, spans: [], paras: [{}], style: "body", resize: "height", alignV: "top" })

const rare = (usual: fc.Arbitrary<unknown>, ...odd: readonly fc.Arbitrary<unknown>[]): fc.Arbitrary<unknown> =>
  fc.oneof({ weight: 12, arbitrary: usual }, ...odd.map((arbitrary) => ({ weight: 1, arbitrary })))

const words = rare(
  fc.constantFrom("Fast", "Shared", "Safe", "Open", "Bold", "Clear", "Plain words for a card"),
  fc.constantFrom("a\u0001b", "a\ud800b", "\u0007", ""),
  fc.constantFrom("x".repeat(7_990), '"'.repeat(7_000), "k".repeat(201)),
)
const look = rare(
  fc.constantFrom(
    {},
    { box: box(400, 200) },
    { opacity: 0.5 },
    { fills: [{ kind: "solid", color: { var: "accent1" } }] },
    { text: text({ $slot: "title" }) },
    { layout: { mode: "column", gap: 8, padding: { t: 0, r: 0, b: 0, l: 0 }, align: "top-left" } },
    { layout: { mode: "grid", columns: 2, rows: 2, gap: 8, padding: { t: 0, r: 0, b: 0, l: 0 } } },
    { sizing: { w: "fill", h: "hug" } },
    { cell: { row: 1, col: 1 } },
    { absolute: true, box: box(10, 10) },
    { mask: true },
    { clip: true, hidden: true, locked: true },
    { radius: 12, strokes: [{ kind: "solid", color: { var: "text2" } }] },
    { link: { url: "https://example.com" } },
  ),
  fc.constantFrom({ opacity: 5 }, { box: box(-5, 10) }),
  fc.constant({
    layout: { mode: "column", gap: "{space.350}", padding: { t: 0, r: 0, b: 0, l: 0 }, align: "top-left" },
  }),
)
const rowName = rare(
  fc.constantFrom({ $format: "Row {key}" }, { $format: "{n}. {key}" }),
  fc.constantFrom("Row", { $item: "line" }),
)
const rowLook = rare(
  fc.constantFrom({}, { text: text({ $item: "line" }) }, { opacity: 0.25 }),
  fc.constant({ opacity: 2 }),
)
const type = rare(fc.constant("frame"), fc.constant("shape"))

const leaf = (at: number, inRow: boolean) =>
  fc.record({
    type: fc.constantFrom("frame", "shape"),
    name: rare(fc.constant(`L${String(at)}`), fc.constant("L0"), fc.constant({ $slot: "title" })),
    props: inRow ? rowLook : look,
  })

const node: fc.Memo<Raw> = fc.memo((depth: number) =>
  fc.nat(9).chain((at) =>
    depth <= 1
      ? leaf(at, false)
      : fc.oneof(
          leaf(at, false),
          fc.record({
            type,
            name: fc.constant(`N${String(at)}`),
            props: look,
            children: fc.array(node(depth - 1), { maxLength: 3 }),
          }),
          fc.record({
            $repeat: fc.constant("cards"),
            key: fc.constant("."),
            node: fc.record({
              type,
              name: rowName,
              props: rowLook,
              children: fc.array(leaf(at, true), { maxLength: 2 }),
            }),
          }),
        ),
  ),
)

const numbered = (children: readonly Raw[]) =>
  children.map((child, at) =>
    typeof child.name === "string" && child.name.startsWith("N") ? { ...child, name: `N${String(at)}` } : child,
  )

const definitionOf = fc.record({
  definition: fc.constant("deck/p"),
  kind: rare(fc.constant("block"), fc.constant("piece")),
  v: fc.constant(1),
  props: fc.record({
    title: fc.record({ type: fc.constant("text"), default: words }),
    extra: fc.record({ type: fc.constant("text"), default: words }),
    cards: fc.record({
      type: fc.constant("list"),
      of: fc.constant({ title: { type: "text", default: "Card" }, line: { type: "text", default: "" } }),
      key: fc.constant("title"),
      default: fc.constant([{ title: "Fast" }]),
      most: rare(fc.constant(6), fc.constant(1), fc.constant(5_000)),
    }),
  }),
  root: fc.record({
    type,
    name: fc.constant("Card"),
    props: look,
    children: fc.array(node(3), { maxLength: 4 }).map(numbered),
  }),
})

const cardList = fc.uniqueArray(fc.record({ title: words, line: words }), {
  maxLength: 6,
  selector: (card) => String(card.title).toLowerCase(),
})
const propsOf = fc.record(
  {
    title: words,
    extra: words,
    cards: rare(
      cardList,
      fc.constant([
        { title: "A", line: "same" },
        { title: "B", line: "same" },
      ]),
      fc.array(
        fc.nat(99_999).map((at) => ({ title: `t${String(at)}` })),
        { minLength: 4_000, maxLength: 4_999 },
      ),
    ),
  },
  { requiredKeys: [] },
)

function tree(layer: Layer, origin?: unknown): TreeNode {
  const props = { ...layer.props, ...(origin === undefined ? {} : { origin }) }
  return {
    type: layer.type,
    name: layer.name,
    ...(layer.key === undefined ? {} : { key: layer.key }),
    ...(Object.keys(props).length === 0 ? {} : { props: props as never }),
    ...(layer.children === undefined ? {} : { children: layer.children.map((child) => tree(child)) }),
  }
}

let edits = 0
const land = (doom: Doom, writes: readonly Write[], defines = false) => {
  const landed = {
    once: `e${String((edits += 1))}`,
    author: { kind: "person" as const, id: "p" },
    rev: rev(doom.rev + 1),
    writes,
  }
  return defines ? applyDefining(doom, landed) : applyEdit(doom, landed)
}

function placed(raw: Raw, layer: Layer, props: Raw): { readonly doom: Doom; readonly root: NodeId } {
  const held = land(agentDeck(), [{ node: ids.deck, prop: `definitions.${entry}` as never, value: raw }], true)
  if (isRefusal(held)) throw new Error(`the deck did not take the definition: ${JSON.stringify(held)}`)
  const writes: Write[] = []
  const mint = minter("placed")
  const place = (each: Layer, parent: NodeId, at: number, origin?: unknown): NodeId => {
    const id = mint()
    writes.push(
      { node: id, prop: "type", value: each.type },
      { node: id, prop: "parent", value: { id: parent, at: `a${String(at)}` } as never },
      { node: id, prop: "name", value: each.name },
      ...Object.entries({ ...each.props, ...(origin === undefined ? {} : { origin }) }).map(([prop, value]) => ({
        node: id,
        prop: prop as never,
        value,
      })),
    )
    each.children?.forEach((child, index) => place(child, id, index))
    return id
  }
  const kind = (raw as { readonly kind: string }).kind
  const root = place(layer, ids.slide, 9, kind === "block" ? { block: "deck/p", v: 1, props } : undefined)
  const doom = land(held, writes)
  if (isRefusal(doom)) throw new Error(`placing refused: ${JSON.stringify(doom)}`)
  return { doom, root }
}

function redrawn(doom: Doom, root: NodeId, found: Definition, props: Raw): void {
  const { parts } = deckParts({ [entry]: found } as never)
  const base = expand(found, props, parts)
  if (isInstanceFault(base)) throw new Error(`the base does not expand: ${JSON.stringify(base)}`)
  const next = expand(found, { ...base.props }, parts)
  if (isInstanceFault(next)) throw new Error(`the redraw does not expand: ${JSON.stringify(next)}`)
  const origin = { block: "deck/p", v: 1, props: base.props }
  const intent = {
    op: "rebuild" as const,
    target: root,
    base: tree(base.layer, origin),
    next: tree(next.layer, origin),
  }
  const after = land(doom, compiled(doom, intent, minter("r")))
  if (isRefusal(after)) throw new Error(`the redraw refused: ${JSON.stringify(after)}`)
}

function named(raw: unknown, path: string): boolean {
  let at: unknown = raw
  for (const step of path
    .replace(/\[(\d+)\]/gu, ".$1")
    .split(".")
    .filter(Boolean)) {
    if (typeof at !== "object" || at === null || !Object.hasOwn(at, step)) return false
    at = (at as Raw)[step]
  }
  return true
}

function checked(raw: Raw, props: Raw): "placed" | "refused" {
  const { definition, parts } = deckParts({ [entry]: raw } as never)
  const found = definition(entry)
  const drawn = isInstanceFault(found) ? found : expand(found, props, parts)
  if (isInstanceFault(drawn)) {
    const where = drawn.refused === "props" ? props : raw
    expect(drawn.field === "" || drawn.field === "root" || named(where, drawn.field), JSON.stringify(drawn)).toBe(true)
    return "refused"
  }
  const { doom, root } = placed(raw, drawn.layer, drawn.props)
  if ((raw as { readonly kind: string }).kind === "block") redrawn(doom, root, found as Definition, drawn.props)
  return "placed"
}

describe("whatever readDefinition and expand accept, the deck places and redraws; whatever they refuse, they name", () => {
  it("holds for generated definitions and props", () => {
    fc.assert(
      fc.property(definitionOf, propsOf, (raw, props) => {
        checked(JSON.parse(JSON.stringify(raw)) as Raw, JSON.parse(JSON.stringify(props)) as Raw)
      }),
      { numRuns: 400 },
    )
  })
})

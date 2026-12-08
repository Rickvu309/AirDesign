import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { BlockPropertyError } from "./tree/index.js"
import { linkedTree } from "./catalog/index.js"
import { placementRules, startRules, variablesOf } from "./index.js"
import { kitFor } from "./parts/index.js"
import { deck } from "./testing/laid-block.js"
import { dataBlock } from "./families/kit/index.js"

type Card = { readonly icon?: string; readonly title?: string; readonly line?: string }

const definition = {
  definition: "feature-cards",
  kind: "block",
  v: 1,
  block: {
    evidence: ["A small set of features or benefits"],
    purpose: "Show three to six features side by side, each with an icon, a title and a line.",
    layout: "grid",
    minimum: { w: "{sizing.statement.minimum.w}" },
  },
  props: {
    title: { type: "text", default: "Why teams switch", description: "A short line over the cards, or empty for none" },
    cards: {
      type: "list",
      description: "Three to six features, each named once",
      of: {
        icon: { type: "icon", default: "sparkles" },
        title: { type: "text", default: "Feature", required: true, description: "Two to four words" },
        line: { type: "text", default: "" },
      },
      key: "title",
      default: [
        { icon: "zap", title: "Fast", line: "Opens a 50-slide deck in under a second" },
        { icon: "users", title: "Shared", line: "Two people edit one deck at once" },
        { icon: "shield", title: "Safe", line: "Every change can be undone for seven days" },
      ],
      least: 3,
      most: 6,
    },
  },
  root: {
    type: "frame",
    name: "Feature cards",
    props: {
      box: { x: 0, y: 0, w: "{layout.region.statement.w}", h: 0, rotation: 0, flipH: false, flipV: false },
      sizing: { w: "fixed", h: "hug" },
      layout: { mode: "column", gap: "{space.350}", padding: { t: 0, r: 0, b: 0, l: 0 }, align: "top-left" },
    },
    children: [
      { $part: "header", $when: { present: "title" }, props: { name: "Title", text: { $slot: "title" } } },
      {
        type: "frame",
        name: "Cards",
        props: {
          sizing: { w: "fill", h: "hug" },
          layout: { mode: "row", gap: "{space.350}", padding: { t: 0, r: 0, b: 0, l: 0 }, align: "top-left" },
        },
        children: [
          {
            $repeat: "cards",
            key: ".",
            node: {
              $part: "card",
              props: { name: { $format: "Card {key}" } },
              place: {
                sizing: { w: "fill", h: "hug" },
                layout: {
                  mode: "column",
                  gap: "{space.200}",
                  padding: { t: "{space.350}", r: "{space.350}", b: "{space.350}", l: "{space.350}" },
                  align: "top-left",
                },
              },
              children: [
                { $part: "icon-badge", props: { name: { $format: "Icon {key}" }, icon: { $item: "icon" } } },
                {
                  $part: "header",
                  props: { name: { $format: "Title {key}" }, text: { $item: "title" }, size: "small" },
                },
                {
                  $part: "caption",
                  $when: { present: { $item: "line" } },
                  props: { name: { $format: "Line {key}" }, text: { $item: "line" } },
                },
              ],
            },
          },
        ],
      },
    ],
  },
} as const

let made: ReturnType<typeof dataBlock> | undefined
const cardsBlock = () => (made ??= dataBlock(definition))

const variables = variablesOf(deck.theme, deck.size)
const measure = doom.measureWith({})
const treeOf = (props: object) =>
  linkedTree(cardsBlock() as never, cardsBlock().build(props, kitFor(cardsBlock())), "default", variables)
const cardsIn = (tree: doom.TreeNode) => tree.children!.at(-1)!.children!
const cardsOf = (cards: readonly Card[]) => cardsIn(treeOf({ cards }))

const fast = { icon: "zap", title: "Fast", line: "Opens a 50-slide deck in under a second" }
const shared = { icon: "users", title: "Shared", line: "Two people edit one deck at once" }
const safe = { icon: "shield", title: "Safe", line: "Every change can be undone for seven days" }
const open = { icon: "globe", title: "Open", line: "Any agent edits it through MCP" }

describe("a block written as data with a list of records", () => {
  it("reads each field as taste's code blocks read the same prop types", () => {
    expect(cardsBlock().props.cards!.type).toBe(
      "a list of 3 to 6 items, each { icon?: a Lucide icon name, such as users or trending-up; title?: Two to four words; line?: text }. Three to six features, each named once",
    )
    expect(cardsBlock().props.title!.type).toBe("A short line over the cards, or empty for none")
    expect(cardsBlock().props.cards!.accepts([fast, shared, safe])).toBe(true)
    expect(cardsBlock().props.cards!.accepts([fast, shared, { ...safe, icon: "Not An Icon" }])).toBe(false)
    expect(() =>
      cardsBlock().build({ cards: [fast, shared, { ...safe, icon: "bad icon" }] }, kitFor(cardsBlock())),
    ).toThrow(BlockPropertyError)
  })

  it("refuses records the definition refuses, naming the field", () => {
    expect(() => treeOf({ cards: [fast, shared, { ...safe, title: "fast" }] })).toThrow(
      expect.objectContaining({ field: "cards[2].title" }),
    )
    expect(() => treeOf({ cards: [fast, shared, { icon: "zap" }] })).toThrow(
      expect.objectContaining({ field: "cards[2].title" }),
    )
  })

  it("refuses a title whose card would carry a layer name past Doom's 200 characters, naming the record", () => {
    expect(() => treeOf({ cards: [fast, shared, { ...safe, title: "k".repeat(189) }] })).not.toThrow()
    for (const length of [190, 195, 196, 200])
      expect(() => treeOf({ cards: [fast, shared, { ...safe, title: "k".repeat(length) }] })).toThrow(
        expect.objectContaining({
          field: "cards[2].title",
          message: "feature-cards: cards[2].title is refused (name)",
        }),
      )
  })

  it("keeps a list of text's least in taste's own words", () => {
    const listed = dataBlock({
      definition: "listed",
      kind: "block",
      v: 1,
      block: definition.block,
      props: {
        points: { type: "list", of: { type: "text", default: "" }, default: ["One", "Two"], least: 2, most: 4 },
      },
      root: { type: "frame", name: "Points" },
    })
    expect(listed.props.points!.type).toBe("a list of 2 to 4 items, each text")
    expect(listed.props.points!.accepts(["One"])).toBe(false)
    expect(listed.props.points!.accepts(["One", "Two"])).toBe(true)
  })

  it("draws one keyed card per record and gives the same tree twice", () => {
    const drawn = cardsOf([fast, shared, safe])
    expect(drawn.map((card) => [card.key, card.name])).toEqual([
      ["cards:Fast", "Card Fast"],
      ["cards:Shared", "Card Shared"],
      ["cards:Safe", "Card Safe"],
    ])
    expect(JSON.stringify(treeOf({ cards: [fast, shared, safe] }))).toBe(
      JSON.stringify(treeOf({ cards: [fast, shared, safe] })),
    )
  })

  it("changes only the card whose record changed", () => {
    const before = cardsOf([fast, shared, safe])
    const after = cardsOf([fast, { ...shared, line: "Ten people edit one deck at once" }, safe])
    expect(before.map((card, at) => JSON.stringify(card) === JSON.stringify(after[at]))).toEqual([true, false, true])
  })

  it("keeps each card's key and layers when the records are reordered", () => {
    const byKey = (cards: readonly Card[]) => new Map(cardsOf(cards).map((card) => [card.key, JSON.stringify(card)]))
    const after = byKey([safe, fast, shared])
    expect([...after.keys()]).toEqual(["cards:Safe", "cards:Fast", "cards:Shared"])
    expect(new Map([...after].sort())).toEqual(new Map([...byKey([fast, shared, safe])].sort()))
  })
})

const red = [{ kind: "solid" as const, color: { var: "accent3" as const } }]
let minted = 0
const by = (once: string): doom.LandBy => ({
  author: { kind: "person", id: "quan" },
  once,
  measure,
  starts: startRules,
  variables: variablesOf,
})

function landed(fold: doom.Doom, writes: readonly doom.Write[], once: string): doom.Doom {
  const landing = doom.land(fold, writes, by(once))
  if (doom.isRefusal(landing)) throw new Error(JSON.stringify(landing))
  return landing.after
}

const layersOf = (fold: doom.Doom, node: doom.Node): readonly doom.Node[] => [
  node,
  ...doom.childrenOf(fold, node.id).flatMap((child) => layersOf(fold, child)),
]

describe("redrawing a block written as data", () => {
  it("keeps a person's recolour on its card when a record is inserted above it", () => {
    const base = treeOf({ cards: [fast, shared, safe] })
    const fold = doom.doomFromTree({ ...deck, slides: [{ name: "Cards", children: [base] }] }).doom
    const root = doom.childrenOf(fold, doom.slidesOf(fold)[0]!.id)[0]!
    const card = (at: doom.Doom, name: string) => layersOf(at, root).find((node) => doom.propOf(node, "name") === name)!
    const recoloured = landed(fold, [{ node: card(fold, "Card Shared").id, prop: "fills", value: red }], "recolour")
    const next = treeOf({ cards: [open, fast, shared, safe] })
    const compiled = doom.intentWrites(recoloured, [{ op: "rebuild", target: root.id, base, next }], {
      mint: () => doom.nodeId(`rebuilt:${String((minted += 1))}`),
      placement: placementRules,
      starts: startRules,
      measure,
    })
    if (doom.isRefusal(compiled)) throw new Error(JSON.stringify(compiled))
    const after = landed(recoloured, compiled.writes, "redraw")
    const fills = (name: string) => doom.propOf(card(after, name), "fills")
    expect(card(after, "Card Shared").id).toBe(card(fold, "Card Shared").id)
    expect(fills("Card Shared")).toEqual(red)
    for (const name of ["Card Open", "Card Fast", "Card Safe"]) expect(fills(name)).not.toEqual(red)
  })
})

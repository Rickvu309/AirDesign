import { BlockPropertyError, items, keysOf, counts } from "../block-props.js"
import type { Child } from "../block-tree.js"
import { defineBlock } from "./define-block.js"
import { gridOf, ruledRows, shared, stacked } from "./table.js"

const rules = counts({ most: 5 })
const sides = ["Myth", "Fact"] as const
const flat = { t: 0, r: 0, b: 0, l: 0 } as const
const hugged = { sizing: { w: "fill", h: "hug" } } as const

export const mythAndFact = defineBlock({
  name: "myth-and-fact",
  need: "compare",
  purpose: "Correct common beliefs with the facts.",
  guidance:
    "One to five pairs, each a belief people hold, the fact that replaces it and the reason the belief is wrong: a cause, a figure or a source. The block flags every myth before its words and sets each fact beside it at the same size, so the correction is read last. State the myth once, briefly; write the fact as what is true, never only that the myth is false. Leave out a myth with no settled fact, or say in the fact that the evidence is mixed. Advice on what to do goes to do and don't, points for and against a choice to pros and cons.",
  layout: "grid",
  minimum: { w: "{sizing.mythAndFact.minimum.w}" },
  props: {
    pairs: items(
      ["myth", "fact", "reason"],
      [
        {
          myth: "The flu jab can give you flu",
          fact: "The jab cannot give you flu",
          reason: "The injected vaccine holds no live virus",
        },
        {
          myth: "Last year's jab still protects you",
          fact: "You need a new jab each autumn",
          reason: "Flu viruses change, and protection fades within months",
        },
        {
          myth: "Flu is just a heavy cold",
          fact: "Flu can be a serious illness",
          reason: "It can lead to pneumonia, most often in people over 65",
        },
        {
          myth: "Antibiotics clear up flu",
          fact: "Antibiotics do nothing for flu",
          reason: "Flu is a virus, and antibiotics only kill bacteria",
        },
      ],
      { min: 1, max: rules.most },
    ),
  },
  variants: [],
  build: ({ pairs }, kit) => {
    const half = pairs.findIndex(({ myth, fact }) => myth.trim() === "" || fact.trim() === "")
    if (half >= 0)
      throw new BlockPropertyError(
        "pairs",
        `myth-and-fact: pair ${String(half + 1)} lacks its myth or its fact. Never print a myth without its correction; where the evidence is mixed, say so in the fact.`,
      )
    const unexplained = pairs.findIndex(({ reason }) => reason.trim() === "")
    if (unexplained >= 0)
      throw new BlockPropertyError(
        "pairs",
        `myth-and-fact: pair ${String(unexplained + 1)} gives no reason. Give the cause, figure or source that shows why the myth is wrong.`,
      )
    const keys = keysOf(pairs.map(({ myth }) => myth))
    const grid = gridOf(shared([1, 1]), "{space.600}", (kind) => ({
      t: kind === "head" ? 0 : "{space.150}",
      r: 0,
      b: "{space.150}",
      l: 0,
    }))
    const factOf = (fact: string, reason: string): Child => ({
      type: "frame",
      name: sides[1],
      props: {
        sizing: { w: "fill", h: "hug" },
        layout: { mode: "column", gap: "{space.100}", padding: flat, align: "top-left" },
      },
      children: [
        kit.part("cell", { name: "Words", text: fact.trim(), weight: "bold" }, hugged),
        kit.part("cell", { name: "Reason", text: reason.trim() }, hugged),
      ],
    })
    return {
      type: "frame",
      name: "Myth and fact",
      props: {
        box: { x: 0, y: 0, w: "{layout.region.body.w}", h: 0, rotation: 0, flipH: false, flipV: false },
        sizing: { w: "fixed", h: "hug" },
        layout: stacked,
      },
      children: ruledRows(kit, {
        headingRule: "rule",
        header: sides.map((side) => kit.part("label", { name: side, text: side, size: "small" })),
        body: pairs.map(({ myth, fact, reason }) => [
          kit.part("cell", { name: sides[0], text: myth.trim() }),
          factOf(fact, reason),
        ]),
        rowNames: keys.map((key) => `Pair: ${key}`),
        total: false,
        grid,
      }),
    }
  },
  advice: "Keep the myths that matter on this slide and split the rest across slides by theme.",
})

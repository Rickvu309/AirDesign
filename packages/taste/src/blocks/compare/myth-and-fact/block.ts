import { advise, BlockPropertyError, gridMost, items, keysOf, counts, text } from "../../../tree/index.js"
import { type Child, columnFrame, noPadding, originBox } from "../../../tree/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { gridOf, ruledRows, shared } from "../../../families/tables/index.js"

const rules = counts({ most: 5 })
const sides = ["Myth", "Fact"] as const
const hugged = { sizing: { w: "fill", h: "hug" } } as const

export const mythAndFact = defineBlock({
  name: "myth-and-fact",
  evidence: ["Paired examples of behaviour or beliefs to correct"],
  purpose: "Correct common beliefs with the facts.",
  guidance:
    "One to five pairs, each a belief people hold, the fact that replaces it and the reason the belief is wrong: a cause, a figure or a source. The block flags every myth before its words and sets each fact beside it at the same size, so the correction is read last. State the myth once, briefly; write the fact as what is true, never only that the myth is false. Leave out a myth with no settled fact, or say in the fact that the evidence is mixed. Advice on what to do goes to do and don't, points for and against a choice to pros and cons.",
  layout: "grid",
  minimum: { w: "{sizing.mythAndFact.minimum.w}" },
  props: {
    title: text("", "an optional finding that introduces the facts"),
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
      { min: 1, max: gridMost.rows, best: "1 to 5" },
    ),
  },
  variants: [],
  build: ({ title, pairs }, kit) => {
    const half = pairs.findIndex(({ myth, fact }) => myth.trim() === "" || fact.trim() === "")
    if (half >= 0)
      throw new BlockPropertyError(
        "pairs",
        `myth-and-fact: pair ${String(half + 1)} lacks its myth or its fact. Never print a myth without its correction; where the evidence is mixed, say so in the fact.`,
      )
    const unexplained = pairs.findIndex(({ reason }) => reason.trim() === "")
    if (unexplained >= 0)
      advise(
        "pairs",
        "block-form",
        `pair ${String(unexplained + 1)} gives no reason, and a correction convinces best with one. Give the cause, figure or source that shows why the myth is wrong.`,
      )
    if (pairs.length > rules.most)
      advise(
        "pairs",
        "block-count",
        `${String(pairs.length)} pairs are more than the ${String(rules.most)} this block reads well with. Keep the myths that matter, or split them across slides by theme.`,
      )
    const keys = keysOf(pairs.map(({ myth }) => myth))
    const grid = gridOf(shared([1, 1]), "{space.300}", (kind) => ({
      t: kind === "head" ? 0 : "{space.125}",
      r: 0,
      b: kind === "head" ? "{space.150}" : "{space.125}",
      l: 0,
    }))
    const factOf = (fact: string, reason: string): Child =>
      columnFrame(sides[1], { sizing: { w: "fill", h: "hug" }, gap: "{space.050}" }, [
        kit.part("cell", { name: "Words", text: fact.trim(), weight: "bold" }, hugged),
        ...(reason.trim() === "" ? [] : [kit.part("cell", { name: "Reason", text: reason.trim() }, hugged)]),
      ])
    const finding = title.trim()
    return columnFrame(
      "Myth and fact",
      {
        box: originBox("{layout.region.mythAndFact.w}", 0),
        sizing: { w: "fixed", h: "hug" },
      },
      [
        ...(finding === ""
          ? []
          : [
              columnFrame("Title", { sizing: { w: "fill", h: "hug" }, padding: { ...noPadding, b: "{space.100}" } }, [
                kit.part("label", { name: "Finding", text: finding, size: "heading-compact" }),
              ]),
            ]),
        ...ruledRows(kit, {
          header: sides.map((side) => kit.part("label", { name: side, text: side, size: "small" })),
          body: pairs.map(({ myth, fact, reason }) => [
            kit.part("cell", { name: sides[0], text: myth.trim() }),
            factOf(fact, reason),
          ]),
          rowNames: keys.map((key) => `Pair: ${key}`),
          total: false,
          grid,
        }),
      ],
    )
  },
  advice: "Keep the myths that matter on this slide and split the rest across slides by theme.",
})

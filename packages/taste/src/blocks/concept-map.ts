import { items, text, counts } from "../block-props.js"
import type { Child } from "../block-tree.js"
import { defineBlock } from "./define-block.js"
import { flat, networkRules, rankNames } from "./network.js"

const rules = counts({ across: 3, most: 12, links: 16 })
const advice = "Keep one focus question and split deeper branches into separate concept maps."
const { refuse, named, joined, ranked } = networkRules("concept-map", advice)

export const conceptMap = defineBlock({
  name: "concept-map",
  need: "explain",
  purpose: "Explain a topic through propositions joining general and specific concepts.",
  guidance:
    'Ask one focus question. Give two to twelve short concept names, each with rank "1" through "4" from general to specific, up to three per rank. Label every link so source, phrase and target form a proposition. Use example for a specific instance. For a one-line definition, use definition.',
  advice,
  layout: "graph",
  minimum: { w: "{sizing.conceptMap.minimum.w}", h: "{sizing.conceptMap.minimum.h}" },
  props: {
    question: text("How does a town lower flood risk?"),
    concepts: items(
      ["name", "rank"],
      [
        { name: "Flood risk", rank: "1" },
        { name: "Flood storage", rank: "2" },
        { name: "Site defences", rank: "2" },
        { name: "Flood warnings", rank: "2" },
        { name: "Wetlands", rank: "3" },
        { name: "Flood barriers", rank: "3" },
        { name: "Evacuation", rank: "3" },
        { name: "Storm runoff", rank: "4", example: "runoff from car parks" },
        { name: "Critical sites", rank: "4" },
      ],
      { min: 2, max: rules.most },
      ["example"],
      advice,
    ),
    links: items(
      ["from", "to", "says"],
      [
        { from: "Flood risk", to: "Flood storage", says: "is reduced by" },
        { from: "Flood risk", to: "Site defences", says: "is reduced by" },
        { from: "Flood risk", to: "Flood warnings", says: "is reduced by" },
        { from: "Flood storage", to: "Wetlands", says: "uses" },
        { from: "Site defences", to: "Flood barriers", says: "use" },
        { from: "Flood warnings", to: "Evacuation", says: "prompt" },
        { from: "Wetlands", to: "Storm runoff", says: "absorb" },
        { from: "Flood barriers", to: "Critical sites", says: "protect" },
        { from: "Wetlands", to: "Flood barriers", says: "slow flow to" },
      ],
      { min: 1, max: rules.links },
      [],
      advice,
    ),
  },
  variants: [],
  build: ({ question, concepts, links }, kit) => {
    if (question.trim() === "") refuse("question", "ask the focus question")
    const byName = named("concepts", concepts)
    const rows = ranked("concepts", byName, rules.across)
    const edges = joined(links, byName)
    const singleRoot = rows[0]!.length === 1
    const reached = new Set([rows[0]![0]!.name])
    for (const node of byName.values()) {
      if (!edges.some(({ from, to }) => from === node.name || to === node.name))
        refuse("concepts", `connect "${node.name}" with a proposition`)
    }
    for (const _ of byName)
      for (const { from, to } of edges) {
        if (reached.has(from)) reached.add(to)
        if (reached.has(to)) reached.add(from)
      }
    if (reached.size !== byName.size) refuse("links", "connect all branches to the focus")
    const nodes = rows.flatMap((row, rank) =>
      row.map(({ key, name, example }): Child => {
        const placement = {
          sizing: { w: "fill", h: "hug", maxW: "{sizing.conceptMap.node}" },
          graph: { rank },
        } as const
        const node = kit.part(
          "node",
          { name: key, text: name, size: "detail", align: "center", tone: rank === 0 ? "light" : "quiet" },
          example?.trim() ? { sizing: { w: "fill", h: "hug" } } : placement,
        )
        if (!example?.trim()) return node
        return {
          type: "frame",
          name: `${key} with example`,
          props: {
            ...placement,
            layout: { mode: "column", gap: "{space.050}", padding: flat, align: "top-center" },
          },
          children: [
            node,
            kit.part("label", {
              name: `${key} example`,
              text: `e.g. ${example.trim()}`,
              size: "caption",
              align: "center",
              emphasis: "muted",
            }),
          ],
        }
      }),
    )
    const lines = edges.map(({ from, to, start, end, name, says }) => {
      if (says.trim() === "") refuse("links", `give "${from}" to "${to}" a linking phrase`)
      const one = byName.get(from)!
      const two = byName.get(to)!
      const rank = rankNames.findIndex((name) => name === one.rank)
      const step = rankNames.findIndex((name) => name === two.rank) - rank
      if (Math.abs(step) > 1) refuse("links", `keep "${from}" to "${to}" in the same or neighbouring ranks`)
      const direction =
        step === 0 ? (rows[rank]!.indexOf(one) < rows[rank]!.indexOf(two) ? "right" : "left") : step > 0 ? "down" : "up"
      return kit.part("connector", {
        route: "elbow",
        head: "triangle",
        name,
        from: start,
        to: end,
        label: says.trim(),
        direction,
        emphasis: "muted",
        ends: step === 0 && singleRoot ? "clear" : "touch",
      })
    })
    return {
      type: "frame",
      name: "Concept map",
      props: {
        box: {
          x: 0,
          y: 0,
          w: "{layout.region.body.w}",
          h: "{layout.region.conceptMap.h}",
          rotation: 0,
          flipH: false,
          flipV: false,
        },
        sizing: { w: "fixed", h: "hug" },
        layout: { mode: "column", gap: "{space.100}", padding: flat, align: "top-center" },
      },
      children: [
        kit.part("header", { name: "Focus question", text: question, size: "regular", align: "center" }),
        {
          type: "frame",
          name: "Concepts",
          props: {
            sizing: { w: "fill", h: "hug", maxW: "{sizing.conceptMap.width}" },
            layout: {
              mode: "graph",
              direction: "down",
              arrange: singleRoot ? "tree" : "ranks",
              rankGap: "{space.575}",
              gap: singleRoot ? "{space.900}" : "{space.2000}",
              padding: flat,
            },
          },
          children: [...nodes, ...lines],
        },
      ],
    }
  },
})

import { pastMost, advise, items, text, counts, quote } from "../../../tree/index.js"
import { type Child, columnFrame, originBox } from "../../../tree/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { flat, networkRules, rankNames } from "../../../families/graphs/index.js"

const rules = counts({ across: 3, most: 12, links: 16 })
const advice = "Keep one focus question and split deeper branches into separate concept maps."
const { refuse, named, joined, ranked } = networkRules("concept-map", advice)

export const conceptMap = defineBlock({
  name: "concept-map",
  evidence: ["Parent goals, hypotheses or connected concepts"],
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
        { name: "Storm runoff", rank: "4", example: "car parks" },
        { name: "Critical sites", rank: "4" },
      ],
      { min: 2, max: rules.most, deferMax: true },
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
        { from: "Site defences", to: "Flood barriers", says: "include" },
        { from: "Flood warnings", to: "Evacuation", says: "prompt" },
        { from: "Wetlands", to: "Storm runoff", says: "absorb" },
        { from: "Flood barriers", to: "Critical sites", says: "protect" },
        { from: "Wetlands", to: "Flood barriers", says: "slow flow to" },
      ],
      { min: 1, max: rules.links, deferMax: true },
      [],
      advice,
    ),
  },
  variants: [],
  build: ({ question, concepts, links }, kit) => {
    if (question.trim() === "") refuse("question", "ask the focus question")
    pastMost("concepts", concepts.length, rules.most, { things: "concepts", reads: "a concept map", fix: advice })
    pastMost("links", links.length, rules.links, { things: "links", reads: "a concept map", fix: advice })
    const byName = named("concepts", concepts)
    const rows = ranked("concepts", byName, rules.across)
    const edges = joined(links, byName)
    const singleRoot = rows[0]!.length === 1
    const reached = new Set([rows[0]![0]!.name])
    for (const node of byName.values()) {
      if (!edges.some(({ from, to }) => from === node.name || to === node.name))
        advise(
          "concepts",
          "block-form",
          `no link joins ${quote(node.name)} to the map. Connect it with a proposition, or leave it out.`,
        )
    }
    for (const _ of byName)
      for (const { from, to } of edges) {
        if (reached.has(from)) reached.add(to)
        if (reached.has(to)) reached.add(from)
      }
    const apart = [...byName.values()].find(
      ({ name }) => !reached.has(name) && edges.some(({ from, to }) => from === name || to === name),
    )
    if (apart !== undefined)
      advise(
        "links",
        "block-form",
        `the branch with ${quote(apart.name)} does not reach ${quote(rows[0]![0]!.name)}. Link every branch to the focus.`,
      )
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
      if (says.trim() === "") refuse("links", `give ${quote(from)} to ${quote(to)} a linking phrase`)
      const one = byName.get(from)!
      const two = byName.get(to)!
      const rank = rankNames.findIndex((name) => name === one.rank)
      const step = rankNames.findIndex((name) => name === two.rank) - rank
      if (Math.abs(step) > 1)
        advise(
          "links",
          "block-form",
          `${quote(from)} to ${quote(to)} skips a rank. Keep links in the same or neighbouring ranks.`,
        )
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
    return columnFrame(
      "Concept map",
      {
        box: originBox("{layout.region.body.w}", "{layout.region.conceptMap.h}"),
        sizing: { w: "fixed", h: "hug" },
        gap: "{space.250}",
        padding: flat,
        align: "top-center",
      },
      [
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
    )
  },
})

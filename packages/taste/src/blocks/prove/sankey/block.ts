import {
  advise,
  BlockPropertyError,
  filled,
  items,
  keysOf,
  names,
  text,
  type Item,
  counts,
} from "../../../tree/index.js"
import { fixedFacts } from "../../../tree/index.js"
import { flowTones } from "../../../parts/index.js"
import { drawBlock, type Child, plotFrame } from "../../../tree/index.js"
import { chartFrame, countValue, subtitleMeaning, titleMeaning } from "../../../families/charts/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { sourceProperty } from "../../../families/charts/index.js"

const middle = 1 / 2

function ribbon(
  {
    name,
    from,
    to,
    share,
    tone,
  }: { name: string; from: number; to: number; share: number; tone: (typeof flowTones)[number] },
  x: readonly [number, number],
) {
  const fromBottom = from + share
  const toBottom = to + share
  if (fromBottom > 1) throw new BlockPropertyError("from", "ribbon: the source band must end within the part's height")
  if (toBottom > 1) throw new BlockPropertyError("to", "ribbon: the destination band must end within the part's height")
  const d = [
    `M0 ${from}`,
    `C${middle} ${from} ${middle} ${to} 1 ${to}`,
    `L1 ${toBottom}`,
    `C${middle} ${toBottom} ${middle} ${fromBottom} 0 ${fromBottom}`,
    "Z",
  ].join(" ")
  return drawBlock({
    type: "shape",
    name,
    props: {
      geometry: { kind: "path", d },
      sizing: { w: "fill", h: "fill" },
      fills: [{ kind: "solid", color: { var: tone }, opacity: "{part.ribbon.opacity.emphasised}" }],
      plot: { x, y: [0, 1] },
    },
  })
}

const rules = counts({ stages: 4, mostStages: 6, smallNodes: 4, nodes: 6, mostNodes: 12, links: 96 })
const unit = { kind: "linear", min: 0, max: 1 } as const
const split = "Reorder the nodes or split the network."
const alternate = "Use a stock-and-flow diagram for feedback, or split the network."
const refuse = (field: string, fix: string): never => {
  throw new BlockPropertyError(field, `sankey: ${fix}`)
}

function network(
  stages: readonly string[],
  nodes: readonly Item<"name" | "stage">[],
  flows: readonly Item<"from" | "to" | "amount">[],
) {
  const byStage = stages.map((stage) => nodes.filter((node) => node.stage === stage))
  if (
    new Set(nodes.map(({ name }) => name)).size !== nodes.length ||
    nodes.some(({ name, stage }) => name.trim() === "" || !stages.includes(stage))
  )
    refuse("nodes", "Give each node a different name and place it in a listed stage.")
  if (byStage.some((each) => each.length === 0)) refuse("nodes", "Give each stage one node or more.")
  if (stages.length > rules.stages)
    advise(
      "stages",
      "block-count",
      `${String(stages.length)} stages are more than the ${String(rules.stages)} that read well. Split the network across slides.`,
    )
  const fullest = Math.max(...byStage.map((each) => each.length))
  if (fullest > rules.nodes)
    advise(
      "nodes",
      "block-count",
      `One stage has ${String(fullest)} nodes, more than the ${String(rules.nodes)} that read well. Combine the smallest nodes as Other or split the network.`,
    )

  const stageOf = new Map(byStage.flatMap((each, stage) => each.map(({ name }) => [name, stage] as const)))
  const rankOf = new Map(byStage.flatMap((each) => each.map(({ name }, rank) => [name, rank] as const)))
  const keys = keysOf(nodes.map(({ name }) => name))
  const seen = new Map<string, Set<string>>()
  const links = flows
    .map(({ from, to, amount }) => {
      const value = Number(amount)
      if (amount.trim() === "" || !Number.isFinite(value) || value <= 0)
        refuse("flows", `Give each flow a positive amount in the same unit. ${alternate}`)
      const stage = stageOf.get(from)
      if (stage === undefined || stageOf.get(to) !== stage + 1)
        return refuse("flows", `Join a named node to a named node in the next stage. ${alternate}`)
      const destinations = seen.get(from) ?? new Set<string>()
      if (destinations.has(to)) refuse("flows", "Combine repeated flows between the same pair into one amount.")
      destinations.add(to)
      seen.set(from, destinations)
      return { from, to, value, stage, start: rankOf.get(from)!, end: rankOf.get(to)! }
    })
    .toSorted((a, b) => a.stage - b.stage || a.start - b.start || a.end - b.end)

  if (links.some((a, at) => links.slice(at + 1).some((b) => a.stage === b.stage && a.start < b.start && a.end > b.end)))
    advise("flows", "block-form", `Some flows cross, which makes them hard to follow. ${split}`)

  const totals = new Map(
    nodes.map(({ name }, at) => {
      const incoming = links.filter((link) => link.to === name).reduce((sum, link) => sum + link.value, 0)
      const outgoing = links.filter((link) => link.from === name).reduce((sum, link) => sum + link.value, 0)
      const value = Math.max(incoming, outgoing)
      const stage = stageOf.get(name)!
      if (value === 0 || !Number.isFinite(value))
        refuse("flows", `Give ${name} a known, finite amount or leave that node out.`)
      if (
        stage > 0 &&
        stage < stages.length - 1 &&
        Math.abs(incoming - outgoing) > value * fixedFacts.sankeyFlowTolerance
      )
        refuse(
          "flows",
          `Balance the incoming and outgoing amounts at ${name}. Give any loss or other exit its own node.`,
        )
      return [name, { value, key: keys[at]! }] as const
    }),
  )

  return { byStage, links, totals }
}

export const sankey = defineBlock({
  name: "sankey",
  evidence: ["Volumes that drop off or move between stages", "Stage counts, drop-off or flows between stages"],
  purpose: "Trace a conserved quantity through stages from source to destination.",
  guidance:
    "Name two to four stages in process order. List one to six nodes in top-to-bottom order within each stage and link only to the next stage. Reorder nodes or split the exhibit if ribbons cross. Use one unit for every amount. Balance each transfer, name losses as separate destinations, and use three stages at most in 4:3.",
  layout: "graph",
  minimum: ({ stages, nodes }) => ({
    w: stages.length >= rules.stages ? "{sizing.sankey.minimum.wide.w}" : "{sizing.sankey.minimum.w}",
    h: stages.some((stage) => nodes.filter((node) => node.stage === stage).length > rules.smallNodes)
      ? "{sizing.sankey.minimum.tall.h}"
      : "{sizing.sankey.minimum.h}",
  }),
  props: {
    title: text("Space heating used most of the heat supplied", titleMeaning),
    subtitle: text("District heat supplied and delivered, East Wharf, winter 2025", subtitleMeaning),
    measureUnit: filled("megawatt-hours", "the shared unit of measure for every flow"),
    stages: names(
      ["Heat sources", "Distribution", "Heat destinations"],
      { min: 2, max: rules.mostStages },
      `different stage names in process order, 2 to ${String(rules.stages)} reading best. Split the network when it needs more stages`,
    ),
    nodes: items(
      ["stage", "name"],
      [
        { stage: "Heat sources", name: "Boilers" },
        { stage: "Heat sources", name: "Heat pumps" },
        { stage: "Distribution", name: "Heat loop" },
        { stage: "Heat destinations", name: "Space heating" },
        { stage: "Heat destinations", name: "Hot water" },
        { stage: "Heat destinations", name: "Pipe loss" },
      ],
      { min: 2, max: rules.mostStages * rules.mostNodes },
      [],
      split,
    ),
    flows: items(
      ["from", "to", "amount"],
      [
        { from: "Boilers", to: "Heat loop", amount: "70" },
        { from: "Heat pumps", to: "Heat loop", amount: "30" },
        { from: "Heat loop", to: "Space heating", amount: "65" },
        { from: "Heat loop", to: "Hot water", amount: "25" },
        { from: "Heat loop", to: "Pipe loss", amount: "10" },
      ],
      { min: 1, max: rules.links },
      [],
      alternate,
    ),
    source: sourceProperty,
  },
  variants: [],
  advice: split,
  build: ({ source, title, subtitle, measureUnit, stages, nodes, flows }, kit) => {
    const { byStage, links, totals } = network(stages, nodes, flows)
    const labelInset = kit.number("{layout.region.sankey.labelInsetShare}")
    const words = (name: string) => `${name}  **${countValue(totals.get(name)!.value)}**`
    const outside = stages.length > rules.stages || byStage.some((each) => each.length > rules.nodes)
    const ends = [...byStage[0]!, ...byStage.at(-1)!].map(({ name }) => kit.labelSize(words(name)).w)
    const margin = Math.max(
      kit.number("{layout.region.sankey.marginShare}"),
      outside
        ? Math.min(
            kit.number("{layout.region.sankey.widestMarginShare}"),
            Math.max(...ends) / kit.number("{sizing.sankey.minimum.w}") + 2 * labelInset,
          )
        : 0,
    )
    const bar = kit.number("{layout.region.sankey.barShare}")
    const top = kit.number("{layout.region.sankey.topShare}")
    const bottom = kit.number("{layout.region.sankey.bottomShare}")
    const flow = kit.number("{layout.region.sankey.flowShare}")
    const denseFlow = kit.number("{layout.region.sankey.denseFlowShare}")
    const width = 1 - 2 * margin
    const stageLeft = (at: number) => margin + ((width - bar) * at) / (stages.length - 1)
    const mass = Math.max(...byStage.map((each) => each.reduce((sum, { name }) => sum + totals.get(name)!.value, 0)))
    if (!Number.isFinite(mass)) refuse("flows", "Use a larger unit for these amounts.")
    const flowShare = byStage.some((each) => each.length >= rules.smallNodes) ? denseFlow : flow
    const thickness = (amount: number) => (amount / mass) * flowShare
    const bands = new Map(
      byStage.flatMap((each, stage) => {
        const filled = each.reduce((sum, { name }) => sum + thickness(totals.get(name)!.value), 0)
        const gap = (1 - top - bottom - filled) / (each.length + 1)
        let y = top + gap
        return each.map(({ name }) => {
          const total = totals.get(name)!
          const band = { ...total, x: stageLeft(stage), y, h: thickness(total.value) }
          y += band.h + gap
          return [name, band] as const
        })
      }),
    )
    const origins = new Map(byStage[0]!.map(({ name }, at) => [name, new Set([flowTones[at % flowTones.length]!])]))
    const toneOf = (name: string) => {
      const from = origins.get(name)
      return from?.size === 1 ? [...from][0]! : "accent1"
    }
    const sent = new Map<string, number>()
    const received = new Map<string, number>()
    const ribbons = links.map(({ from, to, value }) => {
      origins.set(to, new Set([...(origins.get(to) ?? []), ...(origins.get(from) ?? [])]))
      const source = bands.get(from)!
      const target = bands.get(to)!
      const before = sent.get(from) ?? 0
      const after = received.get(to) ?? 0
      const drawn = thickness(value)
      if (drawn === 0) refuse("flows", `Use a named residual for flows too small to draw. ${split}`)
      sent.set(from, before + drawn)
      received.set(to, after + drawn)
      const fromTop = source.y + before
      const toTop = target.y + after
      return ribbon(
        {
          name: `Flow: ${source.key} to ${target.key}`,
          from: fromTop,
          to: toTop,
          share: drawn,
          tone: toneOf(from),
        },
        [source.x + bar, target.x],
      )
    })
    const marks = nodes.flatMap(({ name }): readonly Child[] => {
      const { key, x, y, h } = bands.get(name)!
      const align = x === stageLeft(0) ? "left" : x === stageLeft(stages.length - 1) ? "right" : "center"
      const beside = outside && align !== "center"
      const labelAt =
        x + ((align === "left") !== beside ? bar + labelInset : align === "center" ? bar / 2 : -labelInset)
      return [
        kit.part(
          "node",
          { name: `Node: ${key}`, tone: "flow", flowTone: toneOf(name) },
          { plot: { x: [x, x + bar], y: [1 - y - h, 1 - y] }, sizing: { w: "fill", h: "fill" } },
        ),
        kit.part(
          "value-label",
          {
            name: `Node label: ${key}`,
            text: words(name),
            side: beside ? "none" : "above",
            fit: "wrap",
          },
          {
            plot: beside
              ? { x: labelAt, y: 1 - y - h / 2, align: align === "left" ? "center-right" : "center-left" }
              : { x: labelAt, y: 1 - y, align: `bottom-${align}` },
            sizing: { w: "hug", h: "hug" },
          },
        ),
      ]
    })
    return chartFrame(
      "Sankey",
      "{layout.region.body.w}",
      {
        title,
        source,
        subtitle: [subtitle, measureUnit].filter(Boolean).join(", "),
      },
      plotFrame("Exhibit", { sizing: { w: "fill", h: "fill" }, x: unit, y: unit }, [
        plotFrame("Flows", { sizing: { w: "fill", h: "fill" }, x: unit, y: unit }, ribbons),
        ...marks,
        ...stages.map((stage, at) =>
          kit.part(
            "label",
            {
              name: `Stage: ${stage}`,
              text: `**${stage}**`,
              size: "caption",
              emphasis: "muted",
              fit: "hug",
            },
            {
              plot: {
                x: stageLeft(at) + (at === 0 ? bar + labelInset : at === stages.length - 1 ? -labelInset : bar / 2),
                y: 1,
                align: at === 0 ? "top-left" : at === stages.length - 1 ? "top-right" : "top-center",
              },
            },
          ),
        ),
      ]),
      kit,
    )
  },
  fit: ({ drawn, variables }) => {
    const wide = Number(variables["sizing.sankey.minimum.wide.w"])
    if (drawn.box.w >= wide && Number(variables["layout.region.body.w"]) < wide)
      refuse("box", "A 4:3 slide fits three stages. Split a longer network across slides.")
  },
})

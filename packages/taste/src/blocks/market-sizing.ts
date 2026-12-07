import { BlockPropertyError, counts, keysOf, plottable, text, type Emphasis, type Property } from "../block-props.js"
import { columnFrame, plotFrame } from "../block-tree.js"
import type { Kit } from "../parts/define-part.js"
import { chartFrame, conciseValue, subtitleMeaning, titleMeaning } from "./chart.js"
import { defineBlock } from "./define-block.js"
import { sourceProperty } from "./source-line.js"

export const marketSizingRules = counts({ fewest: 2, most: 3 })
const fields = ["name", "value", "basis"]

export type Tier = { readonly name: string; readonly value: number; readonly basis: string }

const words = text("")
const isTier = (item: unknown): item is Tier =>
  typeof item === "object" &&
  item !== null &&
  !Array.isArray(item) &&
  Object.keys(item).every((key) => fields.includes(key)) &&
  words.accepts((item as Tier).name) &&
  words.accepts((item as Tier).basis) &&
  plottable((item as Tier).value)

const tierList: Property<readonly Tier[]> = {
  type: "a list of two or three tiers { name, value, basis }, largest first: the total, serviceable and obtainable market. value is the figure as a number in one unit; basis is one line saying how it was sized",
  default: [
    { name: "Total market (TAM)", value: 14, basis: "1.9M firms with 10+ staff × $7,400 a year each" },
    { name: "Serviceable market (SAM)", value: 4, basis: "Firms with 50 to 500 staff in our six countries" },
    { name: "Obtainable share (SOM)", value: 0.6, basis: "15% of SAM, our share in Germany today" },
  ],
  accepts: (value): value is readonly Tier[] => Array.isArray(value) && value.every(isTier),
}

export type MarketSizingProps = {
  readonly title: Property<string>
  readonly subtitle: Property<string>
  readonly tiers: Property<readonly Tier[]>
  readonly prefix: Property<string>
  readonly suffix: Property<string>
  readonly source: Property<string>
}

const props: MarketSizingProps = {
  title: text("We can win $0.6B a year of a $14B payroll software market by 2030", titleMeaning),
  subtitle: text("Annual payroll software spend, EU and UK, 2030 estimate", subtitleMeaning),
  tiers: tierList,
  prefix: text("$", "text before every figure, such as $"),
  suffix: text("B", "text after every figure, such as B for billions"),
  source: sourceProperty,
}

const refuse = (note: string): never => {
  throw new BlockPropertyError("tiers", `market-sizing: ${note}`)
}

function tiersOf(given: readonly Tier[], smallest: number): readonly Tier[] {
  if (given.length < marketSizingRules.fewest || given.length > marketSizingRules.most)
    refuse(
      "give two or three tiers, largest first: the total, serviceable and obtainable market. A single share of one whole is a share-box; more stages losing items along the way are a funnel.",
    )
  const tiers = given.map(({ name, value, basis }) => ({ name: name.trim(), value, basis: basis.trim() }))
  tiers.forEach(({ name, value, basis }, at) => {
    if (name === "") refuse("name every tier.")
    if (basis === "") refuse(`give ${JSON.stringify(name)} the basis of its figure, one line saying how it was sized.`)
    if (value <= 0) refuse(`${JSON.stringify(name)} needs a figure above zero.`)
    const outer = tiers[at - 1]
    if (outer !== undefined && value >= outer.value)
      refuse(
        `${JSON.stringify(name)} must be smaller than ${JSON.stringify(outer.name)}: each tier sits inside the one before it.`,
      )
  })
  if (tiers[tiers.length - 1]!.value / tiers[0]!.value < smallest)
    refuse(
      "the obtainable market is too small a share of the total to draw. Size it against the serviceable market in a share-box, or narrow the total.",
    )
  return tiers
}

const entry = (
  kit: Kit,
  key: string,
  { name, basis }: Tier,
  figure: string,
  emphasis: Emphasis,
  plot: { readonly x: readonly [number, number]; readonly y: number },
) =>
  columnFrame(
    `Tier: ${key}`,
    { sizing: { w: "fill", h: "hug" }, gap: "{space.100}", plot: { ...plot, align: "top-left" } },
    [
      kit.part("value-label", {
        name: "Figure",
        text: figure,
        size: "headline",
        side: "none",
        emphasis: emphasis === "emphasised" ? "emphasised" : "default",
        ink: emphasis === "emphasised" ? "accent" : "text",
      }),
      kit.part("label", { name: "Tier name", text: `**${name}**`, size: "body2" }),
      kit.part("note", { name: "Basis", text: basis, emphasis: "muted", size: "small" }),
    ],
  )

export const marketSizing = defineBlock({
  name: "market-sizing",
  need: "prove",
  purpose: "Size a market from the total to the share we can win, with the basis of each figure.",
  guidance:
    "Two or three tiers, largest first: the total market (TAM), the part we can serve (SAM) and the share we can win (SOM), each a figure in one unit with a one-line basis saying how it was sized. Each tier is drawn inside the one before it with its area in proportion, and the innermost is the one the title calls out. Prefix and suffix wrap every figure, such as $ and B. A single share of a whole goes to share-box, drop-off through stages to funnel.",
  layout: "plot",
  minimum: { w: "{sizing.marketSizing.minimum.w}" },
  props,
  variants: [],
  advice: "Give two or three tiers, each inside the one before it, with a short basis line for each.",
  build: ({ title, subtitle, tiers: given, prefix, suffix, source }, kit) => {
    const tiers = tiersOf(given, kit.number("{layout.region.marketSizing.smallestShare}"))
    const keys = keysOf(tiers.map(({ name }) => name))
    const boxShare = kit.number("{layout.region.marketSizing.boxShare}")
    const textFrom = boxShare + kit.number("{layout.region.marketSizing.gapShare}")
    const total = tiers[0]!.value
    const sides = tiers.map(({ value }) => Math.sqrt(value / total))
    const last = tiers.length - 1
    const tierEmphasis = tiers.map((_, at): Emphasis => (at === 0 ? "muted" : at === last ? "emphasised" : "default"))
    return chartFrame(
      "Market sizing",
      "{layout.region.body.w}",
      { title, subtitle, source },
      plotFrame(
        "Plot",
        {
          sizing: { w: "fill", h: "fill" },
          x: { kind: "linear", min: 0, max: 1 },
          y: { kind: "linear", min: 0, max: 1 },
        },
        [
          ...tiers.map((_, at) =>
            kit.part(
              "bar",
              { name: `Tier box: ${keys[at]!}`, treatment: "range", emphasis: tierEmphasis[at]! },
              { plot: { x: [0, boxShare * sides[at]!], y: [0, sides[at]!] } },
            ),
          ),
          ...tiers.map((tier, at) =>
            entry(kit, keys[at]!, tier, `${prefix}${conciseValue(tier.value)}${suffix}`, tierEmphasis[at]!, {
              x: [textFrom, 1],
              y: sides[at]!,
            }),
          ),
        ],
      ),
      kit,
    )
  },
})

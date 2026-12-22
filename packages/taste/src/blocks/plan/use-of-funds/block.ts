import { advise, BlockPropertyError, filled, keysOf, list, row, text, counts } from "../../../tree/index.js"
import { fixedFacts } from "../../../tree/index.js"
import { type LayoutFrame, columnFrame, plotFrame, rowFrame } from "../../../tree/index.js"
import { number } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { numberedSliceSeries } from "../../../parts/index.js"
import { defineBlock } from "../../../families/kit/index.js"

const rules = counts({ most: 6, inputLimit: 20, centreChars: 15 })
const origin = { x: 0, y: 0, w: 0, h: 0, rotation: 0, flipH: false, flipV: false } as const
const unit = { kind: "linear", min: -1, max: 1 } as const
const currencies = new Set(Intl.supportedValuesOf("currency"))
const terms =
  /\b(?:valuation|(?:pre|post)-?money|(?:valuation )?cap|term sheet|liquidation preference|equity stake)\b/iu
const remainder = "Unallocated"

type Allocation = { readonly name: string; readonly amount: number; readonly share: number }

function refuse(field: string, message: string): never {
  throw new BlockPropertyError(field, `use-of-funds: ${message}`)
}

function allocationOf(given: readonly (readonly [string, number])[], raiseAmount: number, currency: string) {
  if (given.length === 0) refuse("allocations", "Use the ask for an amount with no allocation.")
  if (!currencies.has(currency))
    refuse("currency", "Give a supported three-letter currency code such as USD, EUR or GBP.")
  const money = new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    currencyDisplay: "code",
    trailingZeroDisplay: "stripIfInteger",
  })
  const digits = money.resolvedOptions().maximumFractionDigits!
  const scale = fixedFacts.decimalBase ** digits
  const units = (major: number, field: string) => {
    const minor = Math.round(major * scale)
    if (major <= 0 || minor / scale !== major || !Number.isSafeInteger(minor))
      refuse(field, "Give a positive amount within the selected currency's precision.")
    return minor
  }
  const total = units(raiseAmount, "raiseAmount")
  let remaining = total
  const used = new Set<string>()
  const parts: Allocation[] = given.map(([label, value]) => {
    const name = label.trim()
    const key = name.toLowerCase()
    if (used.has(key)) refuse("allocations", "Give every use a different name.")
    used.add(key)
    const amount = units(value, "allocations")
    remaining -= amount
    if (remaining < 0)
      refuse(
        "allocations",
        "The uses exceed the raise. Reconcile the amounts or give each raise scenario its own slide.",
      )
    return { name, amount: amount / scale, share: amount / total }
  })
  if (remaining > 0) {
    if (used.has(remainder.toLowerCase()))
      refuse(
        "allocations",
        "Make the Unallocated row equal the full remainder, or leave it out to calculate it automatically.",
      )
    parts.push({ name: remainder, amount: remaining / scale, share: remaining / total })
  }
  if (parts.length < 2) refuse("allocations", "Use the ask when the full amount funds a single use.")
  if (parts.length > rules.most)
    advise(
      "allocations",
      "block-count",
      `${String(parts.length)} uses are more than the ${String(rules.most)} a raise reads well with. Combine related uses, or give each raise scenario its own slide.`,
    )
  return { money, parts }
}

const turn = Math.PI * 2

type Arc = { readonly from: number; readonly to: number; readonly index: number; readonly middle: number }

function arcsOf(parts: readonly Allocation[]): readonly Arc[] {
  let from = 0
  return parts.map(({ share }, index) => {
    const to = index === parts.length - 1 ? 1 : from + share
    const arc = { from, to, index, middle: (from + to) / 2 }
    from = to
    return arc
  })
}

function seriesAt(index: number, count: number) {
  const colors = numberedSliceSeries.length
  const closesOnFirst = index > 0 && index === count - 1 && index % colors === 0
  return numberedSliceSeries[closesOnFirst ? 1 : index % colors]!
}

function settled(wanted: readonly number[], edge: number, spacing: number): readonly number[] {
  const placed: number[] = []
  for (const y of wanted) placed.push(Math.min(y, placed.at(-1) === undefined ? 1 - edge : placed.at(-1)! - spacing))
  for (let at = placed.length - 1; at >= 0; at -= 1)
    placed[at] = Math.max(placed[at]!, at === placed.length - 1 ? edge - 1 : placed[at + 1]! + spacing)
  return placed
}

function names(
  side: readonly Arc[],
  beside: "left" | "right",
  words: readonly string[],
  keys: readonly string[],
  kit: Kit,
): LayoutFrame {
  const fromTop = side.toSorted((a, b) => Math.cos(b.middle * turn) - Math.cos(a.middle * turn))
  const ys = settled(
    fromTop.map(({ middle }) => Math.cos(middle * turn)),
    kit.number("{layout.region.useOfFunds.labelEdgeShare}"),
    kit.number("{layout.region.useOfFunds.labelSpacingShare}"),
  )
  return plotFrame(
    beside === "right" ? "Right names" : "Left names",
    {
      box: { ...origin, h: "{sizing.useOfFunds.donut}" },
      sizing: { w: "fill", h: "fixed" },
      x: { kind: "linear", min: 0, max: 1 },
      y: unit,
    },
    fromTop.map(({ index }, at) =>
      kit.part(
        "value-label",
        { name: `Name: ${keys[index]!}`, text: words[index]!, fit: "wrap", side: beside },
        { plot: { x: [0, 1], y: ys[at]! } },
      ),
    ),
  )
}

function donut(arcs: readonly Arc[], keys: readonly string[], centre: string, kit: Kit): LayoutFrame {
  const centreShare = kit.number("{layout.region.useOfFunds.centreShare}")
  const hole = kit.number("{layout.region.useOfFunds.holeShare}")
  return plotFrame(
    "Donut",
    {
      box: { ...origin, w: "{sizing.useOfFunds.donut}", h: "{sizing.useOfFunds.donut}" },
      sizing: { w: "fixed", h: "fixed" },
      x: unit,
      y: unit,
    },
    [
      ...arcs.map(({ from, to, index }) =>
        kit.part("slice", {
          name: `Slice: ${keys[index]!}`,
          from,
          to,
          hole,
          series: seriesAt(index, arcs.length),
        }),
      ),
      ...arcs.map(({ middle, index }): LayoutFrame => ({
        type: "frame",
        name: `Anchor: ${keys[index]!}`,
        props: {
          box: origin,
          sizing: { w: "fixed", h: "fixed" },
          plot: { x: Math.sin(middle * turn), y: Math.cos(middle * turn) },
        },
        children: [],
      })),
      kit.part(
        "big-number",
        { name: "Raise", text: centre, size: "donut-centre", align: "center" },
        { plot: { x: [-centreShare, centreShare], y: 0 } },
      ),
    ],
  )
}

function namedDonut(arcs: readonly Arc[], words: readonly string[], keys: readonly string[], centre: string, kit: Kit) {
  const right = arcs.filter(({ middle }) => middle <= 1 / 2)
  const left = arcs.filter(({ middle }) => middle > 1 / 2)
  return [
    names(left, "left", words, keys, kit),
    donut(arcs, keys, centre, kit),
    names(right, "right", words, keys, kit),
    ...arcs.map(({ middle, index }) =>
      kit.part("leader-line", {
        name: `Leader: ${keys[index]!}`,
        from: `Anchor: ${keys[index]!}`,
        to: `Name: ${keys[index]!}`,
        fromSite: "c",
        toSite: middle <= 1 / 2 ? "l" : "r",
      }),
    ),
  ]
}

export const useOfFunds = defineBlock({
  name: "use-of-funds",
  evidence: ["A funding request, costs or expected returns", "Exact figures, budgets or capacity by period"],
  purpose: "State the raise and show how the proceeds will be spent.",
  guidance:
    "Give one raise amount in a single currency, and two to six distinct uses as [name, amount] pairs in that currency. Say what each use buys. The remaining amount appears as Unallocated. Name the scenario in the heading when comparing separate raises. Leave valuation and deal terms out. Use the ask for an amount without an allocation.",
  layout: "plot",
  minimum: { w: "{sizing.useOfFunds.minimum.w}", h: "{sizing.useOfFunds.minimum.h}" },
  advice:
    "Shorten the use labels or give each raise scenario its own slide. Use the ask for an amount without an allocation.",
  props: {
    heading: text("Pilot plants and water testing take 75% of the raise"),
    raiseLabel: filled("Seed raise", "a short label for the raise, such as Seed raise"),
    raiseAmount: number(1_200_000, "a positive amount in the selected currency", (value) => value > 0),
    currency: text("USD", "a three-letter currency code such as USD, EUR or GBP"),
    allocations: list(
      row(["Pilot plants", 600_000]),
      [
        ["Install two pilot plants", 600_000],
        ["Run independent water tests", 300_000],
        ["Train field operators", 180_000],
        ["Buy spare pumps and filters", 120_000],
      ],
      rules.inputLimit,
    ),
  },
  variants: [],
  build: ({ heading, raiseLabel, raiseAmount, currency, allocations }, kit) => {
    if (terms.test([heading, raiseLabel, ...allocations.map(([name]) => name)].join(" ")))
      advise(
        "allocations",
        "block-form",
        "the words name a valuation or deal term, and this block shows how the money is spent. Keep valuation and deal terms on their own slide.",
      )
    const { money, parts } = allocationOf(allocations, raiseAmount, currency.trim().toUpperCase())
    const smallestSlice = kit.number("{layout.region.useOfFunds.smallestSliceShare}")
    const chart = parts.every(({ share }) => share >= smallestSlice)
    const keys = keysOf(parts.map(({ name }) => name))
    const percent = new Intl.NumberFormat("en-US", {
      style: "percent",
      maximumFractionDigits: fixedFacts.fundShareFractionDigits,
    })
    const fullAmount = money.format(raiseAmount)
    const currencyCode = money.resolvedOptions().currency!
    const centreAmount =
      fullAmount.length <= rules.centreChars
        ? fullAmount
        : new Intl.NumberFormat("en-US", {
            style: "currency",
            currency: currencyCode,
            currencyDisplay: "code",
            notation: "compact",
          }).format(raiseAmount)
    const amountOf = ({ amount, share }: Allocation) => `${money.format(amount)}, ${percent.format(share)}`
    return columnFrame(
      "Use of funds",
      {
        box: { ...origin, w: "{layout.region.useOfFunds.w}", h: "{layout.region.useOfFunds.h}" },
        sizing: { w: "fixed", h: "hug" },
        gap: "{gap.related}",
      },
      [
        ...(heading.trim() === ""
          ? []
          : [kit.part("header", { name: "Heading", text: heading, lastWords: "together" })]),
        ...(chart ? [] : [kit.part("label", { name: "Raise", text: raiseLabel, size: "caption" })]),
        rowFrame(
          "Allocation",
          {
            sizing: { w: "fill", h: "hug", maxW: "{sizing.useOfFunds.allocation}" },
            gap: "{gap.group}",
            align: "center-left",
          },
          chart
            ? namedDonut(
                arcsOf(parts),
                parts.map((part) => `${part.name}\n${amountOf(part)}`),
                keys,
                `**${centreAmount}**\n${raiseLabel}`,
                kit,
              )
            : [
                kit.part("legend", {
                  name: "Uses",
                  treatment: "allocations",
                  allocations: parts.map((part) => ({ label: part.name, amount: amountOf(part) })),
                  marker: "none",
                  total: `${fullAmount}, ${percent.format(1)}`,
                }),
              ],
        ),
      ],
    )
  },
})

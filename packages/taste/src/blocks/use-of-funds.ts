import { BlockPropertyError, filled, keysOf, list, row, text, counts } from "../block-props.js"
import { fixedFacts } from "../fixed-facts.js"
import type { Child, LayoutFrame } from "../block-tree.js"
import { number } from "../number-property.js"
import type { Kit } from "../parts/define-part.js"
import { numberedSliceSeries } from "../parts/slice.js"
import { defineBlock } from "./define-block.js"
import { donutCentre } from "./donut-centre.js"

const rules = counts({ most: 6, inputLimit: 20, centreChars: 15 })
const flat = { t: 0, r: 0, b: 0, l: 0 } as const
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
  if (given.length > rules.most)
    refuse(
      "allocations",
      "Keep up to six uses per raise. Combine related uses or give each raise scenario its own slide.",
    )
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
    if (parts.length === rules.most)
      refuse(
        "allocations",
        "Combine related uses to make room for an Unallocated row, or reconcile the uses to the raise.",
      )
    parts.push({ name: remainder, amount: remaining / scale, share: remaining / total })
  }
  if (parts.length < 2) refuse("allocations", "Use the ask when the full amount funds a single use.")
  return { money, parts }
}

function donut(parts: readonly Allocation[], keys: readonly string[], centre: string, kit: Kit): LayoutFrame {
  const hole = kit.number("{layout.region.useOfFunds.holeShare}")
  let from = 0
  const arcs = parts.map(({ share }, index) => {
    const to = index === parts.length - 1 ? 1 : from + share
    const arc = { from, to, index }
    from = to
    return arc
  })
  return {
    type: "frame",
    name: "Donut",
    props: {
      box: { ...origin, w: "{sizing.useOfFunds.donut}", h: "{sizing.useOfFunds.donut}" },
      sizing: { w: "fixed", h: "fixed" },
      layout: { mode: "plot", x: unit, y: unit, padding: flat },
    },
    children: [
      ...arcs.map(({ from, to, index }) =>
        kit.part("slice", {
          name: `Slice: ${keys[index]!}`,
          from,
          to,
          hole,
          series: numberedSliceSeries[index]!,
        }),
      ),
      donutCentre(kit, centre, kit.number("{layout.region.useOfFunds.centreShare}"), "Raise"),
      ...arcs.map(({ from, to, index }) => {
        const angle = (from + to) * Math.PI
        const distance = (1 + hole) / 2
        return kit.part(
          "value-label",
          { name: `Number: ${keys[index]!}`, text: String(index + 1), side: "inside", on: "accent" },
          { plot: { x: distance * Math.sin(angle), y: distance * Math.cos(angle) } },
        )
      }),
    ],
  }
}

export const useOfFunds = defineBlock({
  name: "use-of-funds",
  need: "plan",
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
      refuse("allocations", "Keep valuation and deal terms on their own slide.")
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
    const rowLayout = {
      sizing: { w: "fill", h: "hug" },
      layout: { mode: "row", gap: "{gap.related}", padding: flat, align: "top-left" },
    } as const
    const purposePlace = {
      box: { ...origin, w: "{sizing.useOfFunds.purpose}" },
      sizing: { w: "fixed", h: "hug" },
    } as const
    const figures = (amount: string, total = false): LayoutFrame => ({
      type: "frame",
      name: "Amount column",
      props: {
        sizing: { w: "fill", h: "hug" },
        layout: { mode: "row", gap: 0, padding: flat, align: "top-right" },
      },
      children: [
        kit.part("label", {
          name: "Amount and share",
          text: total ? `**${amount}**` : amount,
          align: "right",
          size: "caption",
          fit: "hug",
        }),
      ],
    })
    const useRows = parts.map(({ name, amount, share }, at): Child => ({
      type: "frame",
      name: `Use: ${keys[at]!}`,
      props: rowLayout,
      children: [
        ...(chart ? [kit.part("marker-number", { name: "Marker", number: at + 1 })] : []),
        kit.part("label", { name: "Purpose", text: name, size: "caption" }, purposePlace),
        figures(`${money.format(amount)} · ${percent.format(share)}`),
      ],
    }))
    return {
      type: "frame",
      name: "Use of funds",
      props: {
        box: { ...origin, w: "{layout.region.useOfFunds.w}", h: "{layout.region.useOfFunds.h}" },
        sizing: { w: "fixed", h: "hug" },
        layout: { mode: "column", gap: "{gap.related}", padding: flat, align: "top-left" },
      },
      children: [
        ...(heading.trim() === ""
          ? []
          : [kit.part("header", { name: "Heading", text: heading, lastWords: "together" })]),
        ...(chart ? [] : [kit.part("label", { name: "Raise", text: raiseLabel, size: "caption" })]),
        {
          type: "frame",
          name: "Allocation",
          props: {
            sizing: { w: "fill", h: "hug", maxW: "{sizing.useOfFunds.allocation}" },
            layout: { mode: "row", gap: "{gap.group}", padding: flat, align: "center-left" },
          },
          children: [
            ...(chart ? [donut(parts, keys, `**${centreAmount}**\n${raiseLabel}`, kit)] : []),
            {
              type: "frame",
              name: "Uses",
              props: {
                sizing: { w: "fill", h: "hug", maxW: "{sizing.useOfFunds.uses}" },
                layout: { mode: "column", gap: "{gap.related}", padding: flat, align: "top-left" },
              },
              children: [
                ...useRows,
                kit.part(
                  "rule",
                  { name: "Total rule" },
                  {
                    ...rowLayout,
                    layout: {
                      ...rowLayout.layout,
                      padding: { ...flat, t: "{gap.related}" },
                    },
                    children: [
                      ...(chart
                        ? [
                            {
                              type: "frame" as const,
                              name: "Marker space",
                              props: {
                                box: { ...origin, w: "{part.marker-number.size}" as const },
                                sizing: { w: "fixed" as const, h: "fixed" as const },
                              },
                              children: [],
                            },
                          ]
                        : []),
                      kit.part("label", { name: "Total", text: "**Total**", size: "caption" }, purposePlace),
                      figures(`${fullAmount} · ${percent.format(1)}`, true),
                    ],
                  },
                ),
              ],
            },
          ],
        },
      ],
    }
  },
})

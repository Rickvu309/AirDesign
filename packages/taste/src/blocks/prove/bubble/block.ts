import { advise, BlockPropertyError, filled, names, plotLimit, text, keysOf, counts } from "../../../tree/index.js"
import { sized, type Sized } from "../../../plotted-property.js"
import type { Child } from "../../../tree/index.js"
import { niceTicks } from "../../../tree/index.js"
import { digitsOf, shown, subtitleMeaning, titleMeaning } from "../../../families/charts/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { measuresChart, measuresPlot, type Placed } from "../../../families/plots/index.js"
import { sourceProperty } from "../../../families/charts/index.js"

const rules = counts({ least: 3, most: 500, named: 12, listed: 60 })

type Bubble = Placed & { readonly size: number | null }

export const bubble = defineBlock({
  name: "bubble",
  evidence: ["Two or three measures that position each item"],
  purpose: "Show three measures per item: two by position and the one that matters by bubble area.",
  guidance:
    "Give three items or more, each with two measures by position and a third, zero or more, by area. Say in the title what the size shows. Name in named only the items the message is about. A signed third measure goes on an axis; without a third measure use the scatter block.",
  layout: "plot",
  minimum: { w: "{sizing.bubble.minimum.w}", h: "{sizing.bubble.minimum.h}" },
  props: {
    title: text("Cloud grows fast; the next-largest line barely grows", titleMeaning),
    subtitle: text("Product lines by revenue growth, margin and revenue, FY25", subtitleMeaning),
    across: filled("Revenue growth, % a year", "the measure across, with its unit"),
    up: filled("Operating margin, %", "the measure up, with its unit"),
    size: filled("revenue, $M", "the measure shown by bubble area, with its unit"),
    items: {
      ...sized(
        [
          ["Cloud", 14, 22, 420],
          ["Devices", 2, 9, 380],
          ["Licences", 3.5, 34, 300],
          ["Analytics", 9, 18, 260],
          ["Consulting", 5, 12, 210],
          ["Security", 11, 31, 180],
          ["Payments", 6, 27, 140],
          ["Support", 7, 15, 120],
          ["Marketplace", 12, 5, 60],
          ["Training", 4, 8, 40],
        ],
        { min: 1, max: rules.most },
      ),
      type: `a list of up to ${String(rules.most)} [name, x, y, size] items with different names, ${String(rules.least)} or more reading best, numbers or null when unknown${plotLimit}`,
    },
    named: {
      ...names(["Cloud", "Devices"], { min: 0, max: rules.listed }),
      type: `a list of names of the items the message is about, drawn in colour and named beside their bubbles, up to ${String(rules.named)} reading best`,
    },
    peerLabels: {
      ...names([], { min: 0, max: rules.listed }),
      type: `a list of names to label without highlighting their bubbles, up to ${String(rules.named)} reading best`,
    },
    note: text(
      "",
      'text under the chart naming items left off or drawn hollow for a missing measure, such as "Training: revenue not yet reported"; needed when a value is null',
    ),
    source: sourceProperty,
  },
  variants: [],
  build: ({ source, title, subtitle, across, up, size, items, named, peerLabels, note }, kit) => {
    for (const [field, selected] of Object.entries({ named, peerLabels })) {
      const unknown = selected.find((name) => !items.some(([each]) => each === name))
      if (unknown !== undefined)
        throw new BlockPropertyError(field, `bubble: ${field} lists ${JSON.stringify(unknown)}, which is not an item`)
      if (selected.length > rules.named)
        advise(
          field,
          "block-count",
          `${String(selected.length)} labelled items are more than the ${String(rules.named)} a bubble chart reads well with. Name only the items the message is about.`,
        )
    }
    const [signed, , , below] = items.find(([, , , value]) => value !== null && value < 0) ?? []
    if (signed !== undefined)
      throw new BlockPropertyError(
        "items",
        `bubble: ${JSON.stringify(signed)} has a size of ${String(below)}, and area cannot show a signed measure. Put the signed measure on an axis, or use colour.`,
      )
    if (note === "" && items.some(([, x, y]) => x === null || y === null))
      throw new BlockPropertyError("note", "bubble: say in note which items are left off for a missing position")
    if (note === "" && items.some(([, , , value]) => value === null))
      advise(
        "note",
        "block-form",
        "an item with no size is drawn hollow without a reason. Say in note which measure is missing and why.",
      )
    const keys = keysOf(items.map(([name]) => name))
    const known: readonly Bubble[] = items.flatMap(([name, x, y, value]: Sized, at) =>
      x === null || y === null ? [] : [{ name, x, y, size: value, key: keys[at]! }],
    )
    if (known.length > 0 && known.length < rules.least)
      advise(
        "items",
        "block-count",
        `${String(known.length)} placed ${known.length === 1 ? "item is" : "items are"} fewer than the ${String(rules.least)} a pattern needs. Compare the items in the comparison block with the three measures as rows.`,
      )
    const sizes = known.flatMap(({ size: value }) => (value === null ? [] : [value]))
    const largest = Math.max(0, ...sizes)
    if (largest === 0)
      throw new BlockPropertyError(
        "items",
        "bubble: give at least one item both positions and a size above zero, or use the scatter block",
      )
    const ceiling = largest / kit.number("{layout.region.bubble.largestShare}")
    const leastShare = kit.number("{layout.region.bubble.leastShare}")
    const leadBelow = kit.number("{layout.region.bubble.leaderBelowShare}")
    const shareOf = (value: number) => Math.max(value, 0) / ceiling
    const xs = niceTicks(known.map(({ x }) => x))
    const ys = niceTicks(known.map(({ y }) => y))
    const lit = new Set(named)
    const light = (name: string) => (named.length === 0 || lit.has(name) ? "default" : "muted")
    const drawn = known.toSorted((a, b) => (b.size ?? 0) - (a.size ?? 0))
    const digits = digitsOf(sizes)
    const labelled = known.filter(({ name }) => lit.has(name))
    const labels = labelled.map((item) =>
      kit.part(
        "value-label",
        {
          name: `Name: ${item.key}`,
          text: item.size === null ? item.name : `${item.name} ${shown(item.size, digits, "")}`,
          side: "above",
          from: "bubble",
        },
        { plot: { x: item.x, y: item.y } },
      ),
    )
    const radius = kit.number("{sizing.bubble.largest}") / 2
    const smallestRadius = kit.number("{sizing.bubble.smallest}") / 2
    const topShare = kit.number("{layout.region.bubble.peerLabelTopShare}")
    const peers = known.flatMap(({ name, key, x, y, size: value }) => {
      if (!peerLabels.includes(name) || lit.has(name)) return []
      const edge =
        value === null
          ? smallestRadius
          : Math.max(smallestRadius, radius * Math.sqrt(Math.max(shareOf(value), leastShare)))
      const high = y > ys.high - (ys.high - ys.low) * topShare
      return [
        kit.part(
          "value-label",
          { name: `Name: ${key}`, text: name, side: high ? "below" : "above", emphasis: "muted" },
          { plot: { x, y, offset: { y: high ? edge : -edge } } },
        ),
      ]
    })
    const bubbles = drawn.map(({ name, x, y, size: value, key }) =>
      kit.part(
        "bubble",
        {
          name: `Bubble: ${key}`,
          share: value === null ? 1 : Math.max(shareOf(value), leastShare),
          size: value === null ? "unknown" : "known",
          emphasis: light(name),
        },
        { plot: { x, y } },
      ),
    )
    const leaders: readonly Child[] = labelled
      .filter(({ size: value }) => value === null || shareOf(value) < leadBelow)
      .map((item) =>
        kit.part("leader-line", {
          name: `Leader: ${item.key}`,
          from: `Bubble: ${item.key} circle`,
          to: `Name: ${item.key}`,
          fromSite: "t",
          toSite: "b",
        }),
      )
    const marks = [...labels, ...peers, ...bubbles, ...leaders]
    const plot = measuresPlot(xs, ys, () => marks, kit)
    const biggest = known.find(({ size: value }) => value === largest)!
    const key = kit.part("legend", {
      prose: `Bubble area shows ${size}; the largest, ${biggest.name}, is ${shown(largest, digits, "")}`,
      proseAlign: "right",
      emphasis: "muted",
    })
    return measuresChart(
      "Bubble chart",
      "{layout.region.bubble.w}",
      { title, subtitle, source },
      { across, up },
      plot,
      kit,
      {
        key,
        note,
      },
    )
  },
  advice: "Name fewer items, or move the third measure into the labels with the scatter block.",
})
